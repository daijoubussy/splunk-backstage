import * as fs from 'fs-extra';
import * as path from 'path';
import { spawn } from 'child_process';
import { Logger } from 'winston';
import type {
  SplunkAddonApp,
  CreateAppRequest,
  BuildRequest,
  BuildResponse,
  UCCValidateResult,
  UCCPackageResult,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';

/**
 * Result shape returned by the Python ucc_wrapper.py script.
 * All communication is via JSON on stdout.
 */
interface PythonResult {
  success: boolean;
  error?: string;
  details?: string;
  output?: string;
  stderr?: string;
  method?: string;
  packagePath?: string;
  addonDir?: string;
  message?: string;
  files?: string[];
  warnings?: string[];
  errors?: string[];
  meta?: Record<string, unknown>;
  configPath?: string;
  appName?: string;
  sizeMb?: number;
}

/**
 * Manages UCC (Universal Configuration Console) framework scaffolding
 * and build operations for Splunk add-ons.
 *
 * All heavy lifting is delegated to the Python ucc_wrapper.py script, which
 * can import and call the real `splunk-add-on-ucc-framework` package directly.
 * This keeps the TypeScript side as a thin orchestration layer while Python
 * owns the UCC logic.
 *
 * The wrapper supports three build strategies (tried in order):
 *   1. Direct Python import of splunk_add_on_ucc_framework.build
 *   2. CLI invocation of `ucc-gen build`
 *   3. Manual fallback that copies package/ and installs deps
 */
export class UCCService {
  private logger: Logger;
  private workspacePath: string;
  private uccVersion: string;
  private pythonVersion: string;
  private pythonBinary: string;
  private wrapperScript: string;

  constructor(options: {
    workspacePath: string;
    uccVersion: string;
    pythonVersion: string;
    pythonBinary?: string;
    logger: Logger;
  }) {
    this.workspacePath = options.workspacePath;
    this.uccVersion = options.uccVersion;
    this.pythonVersion = options.pythonVersion;
    this.pythonBinary = options.pythonBinary || 'python3';
    this.logger = options.logger;
    this.wrapperScript = path.resolve(__dirname, '../../../../scripts/ucc_wrapper.py');
  }

  // ─── Init: scaffold a new add-on project ──────────────────────────────────

  /**
   * Scaffold a new add-on project by calling into the Python wrapper's `init`
   * command. The Python side creates the full directory structure, generates
   * globalConfig.json, app.manifest, app.conf, and all Python source stubs.
   */
  async scaffoldAddon(request: CreateAppRequest): Promise<string> {
    const addonDir = path.join(this.workspacePath, request.appName);

    if (await fs.pathExists(addonDir)) {
      throw new Error(`Add-on directory already exists: ${addonDir}`);
    }

    this.logger.info(`Scaffolding add-on via Python wrapper: ${request.appName}`);

    // Write the config to a temp file so we don't hit arg-length limits
    const configPath = path.join(this.workspacePath, `.tmp-init-${request.appName}.json`);
    await fs.writeJson(configPath, request);

    try {
      const result = await this.runPython([
        'init',
        '--config-file', configPath,
        '--output', this.workspacePath,
      ]);

      if (!result.success) {
        throw new Error(result.error || 'UCC init failed');
      }

      this.logger.info(
        `Scaffolding complete: ${request.appName} (${result.files?.length ?? 0} files created)`,
      );
      return result.addonDir || addonDir;
    } finally {
      // Clean up temp config
      await fs.remove(configPath).catch(() => {});
    }
  }

  // ─── Build: compile the add-on package ────────────────────────────────────

  /**
   * Run the UCC build process by calling the Python wrapper's `build` command.
   *
   * The Python side will:
   *   1. Try to import splunk_add_on_ucc_framework and call build() directly
   *   2. Fall back to invoking `ucc-gen build` CLI
   *   3. Fall back to a manual build that copies package/ and installs deps
   *
   * The result includes which method was used, so the frontend can show
   * appropriate messaging about the build quality.
   */
  async buildAddon(app: SplunkAddonApp, request: BuildRequest): Promise<BuildResponse> {
    const addonDir = app.workspacePath;
    const sourceDir = path.join(addonDir, 'package');
    const outputDir = path.join(addonDir, 'output');

    this.logger.info(`Building add-on via Python wrapper: ${app.appName}`);

    try {
      const args = [
        'build',
        '--source', sourceDir,
        '--output', outputDir,
        '--python-binary', this.pythonBinary,
      ];

      if (app.version) {
        args.push('--ta-version', app.version);
      }

      const result = await this.runPython(args);

      const buildMethod = result.method || 'unknown';
      const warnings = result.warnings || [];

      if (buildMethod === 'manual_fallback') {
        warnings.unshift(
          'Built using manual fallback — install splunk-add-on-ucc-framework for full UCC build support',
        );
      }

      return {
        success: result.success,
        output: result.output || result.message || '',
        packagePath: result.packagePath || path.join(outputDir, app.appName),
        warnings,
        errors: result.errors || (result.error ? [result.error] : []),
        buildMethod,
      };
    } catch (err: any) {
      this.logger.error(`Build failed for ${app.appName}: ${err.message}`);
      return {
        success: false,
        output: err.message,
        errors: [err.message],
      };
    }
  }

  // ─── Validate: check globalConfig.json ────────────────────────────────────

  /**
   * Validate a globalConfig.json against the UCC schema.
   * Delegates to the Python wrapper which can use the framework's own validator.
   */
  async validateConfig(appOrPath: SplunkAddonApp | string): Promise<UCCValidateResult> {
    const configPath = typeof appOrPath === 'string'
      ? appOrPath
      : path.join(appOrPath.workspacePath, 'globalConfig.json');

    this.logger.info(`Validating globalConfig: ${configPath}`);

    const result = await this.runPython([
      'validate',
      '--config-path', configPath,
    ]);

    return {
      valid: result.success,
      errors: result.errors || [],
      warnings: result.warnings || [],
      configPath,
      meta: result.meta as Record<string, string> | undefined,
    };
  }

  // ─── Package: create distributable archive ────────────────────────────────

  /**
   * Create a .tar.gz / .spl distributable from build output.
   */
  async packageAddon(app: SplunkAddonApp, outputPath?: string): Promise<UCCPackageResult> {
    const buildDir = path.join(app.workspacePath, 'output');

    this.logger.info(`Packaging add-on: ${app.appName}`);

    const args = ['package', '--build-dir', buildDir];
    if (outputPath) {
      args.push('--output', outputPath);
    }

    const result = await this.runPython(args);

    return {
      success: result.success,
      packagePath: result.packagePath,
      appName: result.appName || app.appName,
      sizeMb: result.sizeMb,
      error: result.error,
    };
  }

  // ─── Ensure UCC framework is installed ────────────────────────────────────

  /**
   * Check whether the UCC framework Python package is installed, and
   * optionally install it. Returns the installed version or null.
   */
  async ensureUCCInstalled(install: boolean = false): Promise<string | null> {
    // Check current installation
    const checkResult = await this.runPythonRaw([
      '-c',
      'import splunk_add_on_ucc_framework; print(splunk_add_on_ucc_framework.__version__)',
    ]).catch(() => null);

    if (checkResult && checkResult.exitCode === 0) {
      const version = checkResult.stdout.trim();
      this.logger.info(`UCC framework installed: v${version}`);
      return version;
    }

    if (!install) {
      this.logger.warn('UCC framework not installed');
      return null;
    }

    // Install it
    this.logger.info(`Installing UCC framework v${this.uccVersion}...`);
    const installResult = await this.runPythonRaw([
      '-m', 'pip', 'install', '--quiet',
      `splunk-add-on-ucc-framework==${this.uccVersion}`,
    ]);

    if (installResult.exitCode !== 0) {
      this.logger.error(`Failed to install UCC framework: ${installResult.stderr}`);
      return null;
    }

    // Verify
    const verifyResult = await this.runPythonRaw([
      '-c',
      'import splunk_add_on_ucc_framework; print(splunk_add_on_ucc_framework.__version__)',
    ]).catch(() => null);

    return verifyResult?.exitCode === 0 ? verifyResult.stdout.trim() : null;
  }

  // ─── Python process execution ─────────────────────────────────────────────

  /**
   * Run the ucc_wrapper.py script with the given arguments.
   * Parses JSON from stdout and returns the structured result.
   */
  private async runPython(args: string[]): Promise<PythonResult> {
    const fullArgs = [this.wrapperScript, ...args];
    const raw = await this.runPythonRaw(fullArgs);

    // Parse JSON from stdout
    const stdout = raw.stdout.trim();
    if (!stdout) {
      if (raw.exitCode !== 0) {
        return {
          success: false,
          error: `Python process exited with code ${raw.exitCode}`,
          details: raw.stderr,
        };
      }
      return { success: true, output: '' };
    }

    try {
      return JSON.parse(stdout);
    } catch {
      // If we can't parse JSON, treat stdout as plain output
      return {
        success: raw.exitCode === 0,
        output: stdout,
        error: raw.exitCode !== 0 ? stdout : undefined,
        details: raw.stderr,
      };
    }
  }

  /**
   * Spawn a Python subprocess and capture its output.
   */
  private runPythonRaw(args: string[]): Promise<{
    exitCode: number;
    stdout: string;
    stderr: string;
  }> {
    return new Promise((resolve, reject) => {
      const proc = spawn(this.pythonBinary, args, {
        cwd: this.workspacePath,
        env: {
          ...process.env,
          PYTHONUNBUFFERED: '1',
        },
        timeout: 300_000, // 5 minute timeout
      });

      let stdout = '';
      let stderr = '';

      proc.stdout.on('data', (data: Buffer) => {
        stdout += data.toString();
      });

      proc.stderr.on('data', (data: Buffer) => {
        stderr += data.toString();
        // Log stderr lines in real time for debugging
        const lines = data.toString().split('\n').filter((l: string) => l.trim());
        for (const line of lines) {
          this.logger.debug(`[python] ${line}`);
        }
      });

      proc.on('error', (err) => {
        reject(new Error(`Failed to spawn Python: ${err.message}`));
      });

      proc.on('close', (code) => {
        resolve({
          exitCode: code ?? 1,
          stdout,
          stderr,
        });
      });
    });
  }
}
