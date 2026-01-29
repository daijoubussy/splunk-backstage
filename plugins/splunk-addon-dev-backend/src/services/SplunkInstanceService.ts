import * as fs from 'fs-extra';
import * as path from 'path';
import { v4 as uuid } from 'uuid';
import { Logger } from 'winston';
import type {
  SplunkAddonApp,
  CreateAppRequest,
  CreateAppResponse,
  ContainerConfig,
  ContainerActionRequest,
  ContainerStatusResponse,
  BuildRequest,
  BuildResponse,
  FileNode,
  FileContent,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';
import { DockerService } from './DockerService';
import { UCCService } from './UCCService';
import { GitHubService } from './GitHubService';

/**
 * Central orchestration service for Splunk add-on app lifecycle management.
 * Coordinates between Docker, UCC, and GitHub services to manage the full
 * workflow from app creation to debugging.
 */
export class SplunkInstanceService {
  private logger: Logger;
  private dockerService: DockerService;
  private uccService: UCCService;
  private githubService: GitHubService;
  private workspacePath: string;
  private apps: Map<string, SplunkAddonApp> = new Map();
  private webPortCounter: number;
  private mgmtPortCounter: number;
  private hecPortCounter: number;
  private defaultConfig: {
    splunkImage: string;
    adminPassword: string;
    memoryLimit: string;
    cpuLimit: string;
  };

  constructor(options: {
    dockerService: DockerService;
    uccService: UCCService;
    githubService: GitHubService;
    workspacePath: string;
    webPortStart: number;
    mgmtPortStart: number;
    hecPortStart: number;
    defaultSplunkImage: string;
    defaultAdminPassword: string;
    defaultMemoryLimit: string;
    defaultCpuLimit: string;
    logger: Logger;
  }) {
    this.dockerService = options.dockerService;
    this.uccService = options.uccService;
    this.githubService = options.githubService;
    this.workspacePath = options.workspacePath;
    this.webPortCounter = options.webPortStart;
    this.mgmtPortCounter = options.mgmtPortStart;
    this.hecPortCounter = options.hecPortStart;
    this.defaultConfig = {
      splunkImage: options.defaultSplunkImage,
      adminPassword: options.defaultAdminPassword,
      memoryLimit: options.defaultMemoryLimit,
      cpuLimit: options.defaultCpuLimit,
    };
    this.logger = options.logger;
  }

  /**
   * Initialize the service, loading persisted state and ensuring workspace exists.
   */
  async initialize(): Promise<void> {
    await fs.ensureDir(this.workspacePath);

    // Load persisted app state
    const statePath = path.join(this.workspacePath, '.addon-dev-state.json');
    if (await fs.pathExists(statePath)) {
      try {
        const state = await fs.readJson(statePath);
        for (const app of state.apps || []) {
          this.apps.set(app.id, app);
        }
        this.logger.info(`Loaded ${this.apps.size} persisted apps`);
      } catch (err) {
        this.logger.warn(`Failed to load persisted state: ${err}`);
      }
    }
  }

  /**
   * Persist current app state to disk.
   */
  private async saveState(): Promise<void> {
    const statePath = path.join(this.workspacePath, '.addon-dev-state.json');
    const state = {
      apps: Array.from(this.apps.values()),
      savedAt: new Date().toISOString(),
    };
    await fs.writeJson(statePath, state, { spaces: 2 });
  }

  // ─── App Lifecycle ─────────────────────────────────────────────────

  /**
   * Create a new Splunk add-on app: scaffold, optionally create GitHub repo,
   * and provision a Docker container.
   */
  async createApp(request: CreateAppRequest): Promise<CreateAppResponse> {
    // Validate app name
    if (!/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(request.appName)) {
      throw new Error(
        'App name must start with a letter and contain only alphanumeric characters, hyphens, and underscores',
      );
    }

    // Check for duplicate
    for (const app of this.apps.values()) {
      if (app.appName === request.appName) {
        throw new Error(`App with name "${request.appName}" already exists`);
      }
    }

    const appId = uuid();
    const webPort = this.webPortCounter++;
    const mgmtPort = this.mgmtPortCounter++;
    const hecPort = this.hecPortCounter++;

    const containerConfig: ContainerConfig = {
      splunkImage: request.containerConfig?.splunkImage || this.defaultConfig.splunkImage,
      webPort,
      mgmtPort,
      hecPort,
      adminPassword: request.containerConfig?.adminPassword || this.defaultConfig.adminPassword,
      memoryLimit: request.containerConfig?.memoryLimit || this.defaultConfig.memoryLimit,
      cpuLimit: request.containerConfig?.cpuLimit || this.defaultConfig.cpuLimit,
      preInstalledAddons: request.containerConfig?.preInstalledAddons || [],
      systemSettings: request.containerConfig?.systemSettings || [],
      environment: request.containerConfig?.environment || {},
      extraMounts: request.containerConfig?.extraMounts || [],
    };

    const app: SplunkAddonApp = {
      id: appId,
      displayName: request.displayName,
      appName: request.appName,
      description: request.description,
      version: request.version,
      author: request.author,
      status: 'creating',
      workspacePath: path.join(this.workspacePath, request.appName),
      containerConfig,
      components: {
        modularInputs: request.components?.modularInputs || [],
        alertActions: request.components?.alertActions || [],
        searchCommands: request.components?.searchCommands || [],
        restEndpoints: request.components?.restEndpoints || [],
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    this.apps.set(appId, app);
    this.logger.info(`Creating app: ${app.appName} (${appId})`);

    try {
      // Step 1: Scaffold the add-on using UCC
      await this.uccService.scaffoldAddon(request);

      // Step 2: Create .gitignore
      await this.githubService.createGitIgnore(app.workspacePath);

      // Step 3: Create GitHub repo if requested
      let repoUrl: string | undefined;
      if (request.createRepo) {
        repoUrl = await this.githubService.createRepository(
          request.appName,
          request.description,
          request.repoOwner,
        );
        app.repoUrl = repoUrl;

        // Initialize git and push
        await this.githubService.initializeRepo(
          app.workspacePath,
          repoUrl,
          request.appName,
        );
        app.branch = 'main';
      }

      // Step 4: Run initial UCC build to create the output directory
      await this.uccService.buildAddon(app, {
        appId,
        uccBuild: true,
        installAfterBuild: false,
      });

      // Step 5: Create and start the Docker container
      const containerId = await this.dockerService.createContainer(app);
      app.containerId = containerId;
      app.status = 'running';

      app.updatedAt = new Date().toISOString();
      this.apps.set(appId, app);
      await this.saveState();

      return { app, repoUrl };
    } catch (err: any) {
      app.status = 'error';
      app.updatedAt = new Date().toISOString();
      this.apps.set(appId, app);
      await this.saveState();
      throw err;
    }
  }

  /**
   * List all managed apps.
   */
  async listApps(): Promise<SplunkAddonApp[]> {
    return Array.from(this.apps.values());
  }

  /**
   * Get a single app by ID.
   */
  async getApp(appId: string): Promise<SplunkAddonApp> {
    const app = this.apps.get(appId);
    if (!app) {
      throw new Error(`App not found: ${appId}`);
    }
    return app;
  }

  /**
   * Update app properties.
   */
  async updateApp(
    appId: string,
    updates: Partial<SplunkAddonApp>,
  ): Promise<SplunkAddonApp> {
    const app = await this.getApp(appId);
    const updatedApp = {
      ...app,
      ...updates,
      id: app.id, // Prevent ID change
      appName: app.appName, // Prevent name change
      updatedAt: new Date().toISOString(),
    };
    this.apps.set(appId, updatedApp);
    await this.saveState();
    return updatedApp;
  }

  /**
   * Delete an app: stop container, remove files, optionally delete repo.
   */
  async deleteApp(appId: string): Promise<void> {
    const app = await this.getApp(appId);

    // Stop and remove container
    if (app.containerId) {
      try {
        await this.dockerService.removeContainer(app.containerId);
      } catch (err) {
        this.logger.warn(`Failed to remove container for ${app.appName}: ${err}`);
      }
    }

    // Remove workspace files
    if (await fs.pathExists(app.workspacePath)) {
      await fs.remove(app.workspacePath);
    }

    this.apps.delete(appId);
    await this.saveState();
    this.logger.info(`Deleted app: ${app.appName} (${appId})`);
  }

  // ─── Container Operations ─────────────────────────────────────────

  /**
   * Perform a container action (start, stop, restart, rebuild).
   */
  async containerAction(
    request: ContainerActionRequest,
  ): Promise<ContainerStatusResponse> {
    const app = await this.getApp(request.appId);

    switch (request.action) {
      case 'start':
        if (app.containerId) {
          await this.dockerService.startContainer(app.containerId);
          app.status = 'running';
        } else {
          const containerId = await this.dockerService.createContainer(app);
          app.containerId = containerId;
          app.status = 'running';
        }
        break;

      case 'stop':
        if (app.containerId) {
          await this.dockerService.stopContainer(app.containerId);
          app.status = 'stopped';
        }
        break;

      case 'restart':
        if (app.containerId) {
          await this.dockerService.restartContainer(app.containerId);
          app.status = 'running';
        }
        break;

      case 'rebuild':
        app.status = 'building';
        this.apps.set(request.appId, app);
        const newContainerId = await this.dockerService.rebuildContainer(app);
        app.containerId = newContainerId;
        app.status = 'running';
        break;
    }

    app.updatedAt = new Date().toISOString();
    this.apps.set(request.appId, app);
    await this.saveState();

    return this.dockerService.getContainerStatus(app);
  }

  /**
   * Get container status for an app.
   */
  async getContainerStatus(appId: string): Promise<ContainerStatusResponse> {
    const app = await this.getApp(appId);
    return this.dockerService.getContainerStatus(app);
  }

  /**
   * Get container logs.
   */
  async getContainerLogs(appId: string, lines?: number): Promise<string[]> {
    const app = await this.getApp(appId);
    if (!app.containerId) {
      return [];
    }
    return this.dockerService.getContainerLogs(app.containerId, lines);
  }

  // ─── Build Operations ─────────────────────────────────────────────

  /**
   * Build the add-on and optionally install into the running Splunk instance.
   */
  async buildAddon(request: BuildRequest): Promise<BuildResponse> {
    const app = await this.getApp(request.appId);

    const previousStatus = app.status;
    app.status = 'building';
    this.apps.set(request.appId, app);

    try {
      const result = await this.uccService.buildAddon(app, request);

      // If build succeeded and install requested, restart Splunk to pick up changes
      if (result.success && request.installAfterBuild && app.containerId) {
        await this.dockerService.restartContainer(app.containerId);
      }

      app.status = app.containerId ? 'running' : 'stopped';
      app.updatedAt = new Date().toISOString();
      this.apps.set(request.appId, app);
      await this.saveState();

      return result;
    } catch (err: any) {
      app.status = previousStatus;
      this.apps.set(request.appId, app);
      throw err;
    }
  }

  // ─── File System Operations ────────────────────────────────────────

  /**
   * Get the file tree for an app's workspace.
   */
  async getFileTree(appId: string): Promise<FileNode> {
    const app = await this.getApp(appId);
    return this.buildFileTree(app.workspacePath, app.appName);
  }

  /**
   * Get the content of a file in the app's workspace.
   */
  async getFileContent(appId: string, filePath: string): Promise<FileContent> {
    const app = await this.getApp(appId);
    const fullPath = this.resolveFilePath(app.workspacePath, filePath);

    const content = await fs.readFile(fullPath, 'utf-8');
    const language = this.detectLanguage(filePath);

    return {
      path: filePath,
      content,
      language,
      encoding: 'utf-8',
    };
  }

  /**
   * Save a file in the app's workspace.
   */
  async saveFile(appId: string, filePath: string, content: string): Promise<void> {
    const app = await this.getApp(appId);
    const fullPath = this.resolveFilePath(app.workspacePath, filePath);

    await fs.ensureDir(path.dirname(fullPath));
    await fs.writeFile(fullPath, content, 'utf-8');
  }

  /**
   * Create a new file.
   */
  async createFile(
    appId: string,
    filePath: string,
    content: string = '',
  ): Promise<void> {
    const app = await this.getApp(appId);
    const fullPath = this.resolveFilePath(app.workspacePath, filePath);

    if (await fs.pathExists(fullPath)) {
      throw new Error(`File already exists: ${filePath}`);
    }

    await fs.ensureDir(path.dirname(fullPath));
    await fs.writeFile(fullPath, content, 'utf-8');
  }

  /**
   * Delete a file or directory.
   */
  async deleteFile(appId: string, filePath: string): Promise<void> {
    const app = await this.getApp(appId);
    const fullPath = this.resolveFilePath(app.workspacePath, filePath);
    await fs.remove(fullPath);
  }

  // ─── Private helpers ───────────────────────────────────────────────

  private async buildFileTree(dirPath: string, rootName: string): Promise<FileNode> {
    const stat = await fs.stat(dirPath);
    const node: FileNode = {
      name: rootName,
      path: '',
      type: 'directory',
      children: [],
    };

    if (!stat.isDirectory()) return node;

    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const sorted = entries
      .filter(e => !e.name.startsWith('.') && e.name !== 'node_modules' && e.name !== '__pycache__')
      .sort((a, b) => {
        // Directories first, then files, alphabetically
        if (a.isDirectory() && !b.isDirectory()) return -1;
        if (!a.isDirectory() && b.isDirectory()) return 1;
        return a.name.localeCompare(b.name);
      });

    for (const entry of sorted) {
      const entryPath = path.join(dirPath, entry.name);
      const relativePath = path.relative(this.workspacePath, entryPath);

      if (entry.isDirectory()) {
        const childNode = await this.buildFileTree(entryPath, entry.name);
        childNode.path = relativePath;
        node.children!.push(childNode);
      } else {
        const fileStat = await fs.stat(entryPath);
        node.children!.push({
          name: entry.name,
          path: relativePath,
          type: 'file',
          size: fileStat.size,
          modifiedAt: fileStat.mtime.toISOString(),
        });
      }
    }

    return node;
  }

  private resolveFilePath(workspacePath: string, filePath: string): string {
    // Prevent directory traversal
    const resolved = path.resolve(workspacePath, filePath);
    if (!resolved.startsWith(workspacePath)) {
      throw new Error('Invalid file path: directory traversal not allowed');
    }
    return resolved;
  }

  private detectLanguage(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    const languageMap: Record<string, string> = {
      '.py': 'python',
      '.js': 'javascript',
      '.ts': 'typescript',
      '.json': 'json',
      '.xml': 'xml',
      '.conf': 'ini',
      '.spec': 'ini',
      '.meta': 'ini',
      '.yml': 'yaml',
      '.yaml': 'yaml',
      '.md': 'markdown',
      '.html': 'html',
      '.css': 'css',
      '.sh': 'shell',
      '.bat': 'bat',
      '.ps1': 'powershell',
      '.txt': 'plaintext',
      '.csv': 'plaintext',
      '.log': 'plaintext',
    };
    return languageMap[ext] || 'plaintext';
  }
}
