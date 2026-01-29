/**
 * Represents a Splunk add-on application managed by the dev studio.
 * Each app is namespaced with its own Splunk instance, index, and build directory.
 */
export interface SplunkAddonApp {
  /** Unique identifier for the app */
  id: string;
  /** Human-readable display name */
  displayName: string;
  /**
   * Technical name used for namespacing (e.g., "TA-my-addon").
   * This becomes the Splunk app folder name, index prefix, etc.
   */
  appName: string;
  /** Description of the add-on's purpose */
  description: string;
  /** Splunk add-on version (semver) */
  version: string;
  /** Author/owner of the add-on */
  author: string;
  /** Current lifecycle status */
  status: AppStatus;
  /** Docker container ID when running */
  containerId?: string;
  /** GitHub repository URL */
  repoUrl?: string;
  /** GitHub branch being worked on */
  branch?: string;
  /** Filesystem path to the add-on source */
  workspacePath: string;
  /** Container configuration */
  containerConfig: ContainerConfig;
  /** Add-on type components included */
  components: AddonComponents;
  /** ISO timestamp of creation */
  createdAt: string;
  /** ISO timestamp of last update */
  updatedAt: string;
}

export type AppStatus =
  | 'creating'
  | 'stopped'
  | 'starting'
  | 'running'
  | 'error'
  | 'building'
  | 'debugging';

/**
 * Docker container configuration for a Splunk Enterprise instance.
 */
export interface ContainerConfig {
  /** Splunk Enterprise image tag */
  splunkImage: string;
  /** Exposed Splunk Web port */
  webPort: number;
  /** Exposed Splunk management port */
  mgmtPort: number;
  /** Exposed HEC port */
  hecPort: number;
  /** Admin password for the instance */
  adminPassword: string;
  /** Memory limit (e.g., "2g") */
  memoryLimit: string;
  /** CPU limit (e.g., "2.0") */
  cpuLimit: string;
  /** Additional Splunk add-ons to pre-install */
  preInstalledAddons: PreInstalledAddon[];
  /** Splunk system configuration overrides applied before first start */
  systemSettings: SplunkSystemSetting[];
  /** Additional environment variables */
  environment: Record<string, string>;
  /** Additional volume mounts */
  extraMounts: VolumeMount[];
  /** Enable Docker-in-Docker support for nested containers */
  enableDinD?: boolean;
  /** Exposed Docker API port (when DinD is enabled) */
  dockerApiPort?: number;
  /** Run container in privileged mode (required for DinD) */
  privileged?: boolean;
}

/**
 * A Splunk add-on to pre-install in the container.
 */
export interface PreInstalledAddon {
  /** Display name */
  name: string;
  /** Splunkbase app ID or URL to .tgz */
  source: string;
  /** Source type: splunkbase download or local file */
  sourceType: 'splunkbase' | 'url' | 'local';
  /** Splunkbase auth token (if downloading from Splunkbase) */
  authToken?: string;
}

/**
 * A Splunk system configuration setting (server.conf, inputs.conf, etc.).
 */
export interface SplunkSystemSetting {
  /** Configuration file name without .conf extension */
  confFile: string;
  /** Stanza name (e.g., "[default]", "[tcpout]") */
  stanza: string;
  /** Setting key */
  key: string;
  /** Setting value */
  value: string;
}

export interface VolumeMount {
  /** Host path */
  hostPath: string;
  /** Container path */
  containerPath: string;
  /** Read-only flag */
  readOnly: boolean;
}

/**
 * Add-on component types that can be included.
 */
export interface AddonComponents {
  /** Modular inputs */
  modularInputs: ModularInputConfig[];
  /** Alert actions */
  alertActions: AlertActionConfig[];
  /** Custom search commands */
  searchCommands: SearchCommandConfig[];
  /** Custom REST endpoints */
  restEndpoints: RestEndpointConfig[];
}

export interface ModularInputConfig {
  name: string;
  title: string;
  description: string;
  /** Input type: scripted or modular */
  inputType: 'scripted' | 'modular';
  /** Parameters/arguments the input accepts */
  parameters: InputParameter[];
}

export interface AlertActionConfig {
  name: string;
  label: string;
  description: string;
  iconPath?: string;
  parameters: InputParameter[];
}

export interface SearchCommandConfig {
  name: string;
  description: string;
  /** Command type */
  commandType: 'streaming' | 'generating' | 'reporting' | 'eventing' | 'dataset';
  /** Fields the command accepts */
  arguments: CommandArgument[];
}

export interface RestEndpointConfig {
  name: string;
  /** REST path relative to /servicesNS/ */
  restPath: string;
  methods: ('GET' | 'POST' | 'PUT' | 'DELETE')[];
}

export interface InputParameter {
  name: string;
  title: string;
  description: string;
  type: 'text' | 'password' | 'checkbox' | 'dropdown' | 'multi_dropdown' | 'radio';
  required: boolean;
  defaultValue?: string;
  options?: { label: string; value: string }[];
}

export interface CommandArgument {
  name: string;
  description: string;
  required: boolean;
  defaultValue?: string;
}

// ─── Request/Response types for API ───────────────────────────────────────────

export interface CreateAppRequest {
  displayName: string;
  appName: string;
  description: string;
  version: string;
  author: string;
  /** Whether to create a GitHub repo */
  createRepo: boolean;
  /** GitHub org/owner for the repo */
  repoOwner?: string;
  /** Container configuration overrides */
  containerConfig?: Partial<ContainerConfig>;
  /** Initial components to scaffold */
  components?: Partial<AddonComponents>;
}

export interface CreateAppResponse {
  app: SplunkAddonApp;
  /** URL of the created GitHub repo (if createRepo was true) */
  repoUrl?: string;
}

export interface ContainerActionRequest {
  appId: string;
  action: 'start' | 'stop' | 'restart' | 'rebuild';
}

export interface ContainerStatusResponse {
  appId: string;
  status: AppStatus;
  containerId?: string;
  /** Splunk Web URL */
  webUrl?: string;
  /** Container logs (last N lines) */
  logs?: string[];
  /** Container resource usage */
  resources?: ContainerResources;
}

export interface ContainerResources {
  cpuPercent: number;
  memoryUsageMb: number;
  memoryLimitMb: number;
  networkRxBytes: number;
  networkTxBytes: number;
}

export interface BuildRequest {
  appId: string;
  /** Run UCC build to generate the output package */
  uccBuild: boolean;
  /** Install into the running Splunk instance after build */
  installAfterBuild: boolean;
}

export interface BuildResponse {
  success: boolean;
  /** Build output log */
  output: string;
  /** Path to built package */
  packagePath?: string;
  errors?: string[];
  warnings?: string[];
  /**
   * Which build strategy was used:
   *   - "framework_import": Direct import of splunk_add_on_ucc_framework.build
   *   - "framework_main": Called ucc_main() via sys.argv
   *   - "cli": Invoked `ucc-gen build` as a subprocess
   *   - "manual_fallback": Copied package/ and pip-installed deps (no UCC framework)
   */
  buildMethod?: string;
}

// ─── UCC-specific result types ──────────────────────────────────────────────

/**
 * Result returned by the Python-side `ucc_wrapper.py init` command.
 */
export interface UCCInitResult {
  success: boolean;
  addonDir?: string;
  message?: string;
  files?: string[];
  error?: string;
  details?: string;
}

/**
 * Result of validating a globalConfig.json against the UCC schema.
 */
export interface UCCValidateResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  configPath: string;
  meta?: Record<string, string>;
}

/**
 * Result of packaging a built add-on into a distributable archive.
 */
export interface UCCPackageResult {
  success: boolean;
  packagePath?: string;
  appName?: string;
  sizeMb?: number;
  error?: string;
}

/**
 * Request to validate an add-on's globalConfig.json.
 */
export interface UCCValidateRequest {
  appId: string;
}

/**
 * Request to package a built add-on into a distributable archive.
 */
export interface UCCPackageRequest {
  appId: string;
  outputPath?: string;
}

/**
 * Status of the UCC framework installation on the host.
 */
export interface UCCStatus {
  installed: boolean;
  version?: string;
  pythonBinary: string;
}

// ─── File system / editor types ──────────────────────────────────────────────

export interface FileNode {
  name: string;
  path: string;
  type: 'file' | 'directory';
  children?: FileNode[];
  /** File size in bytes (files only) */
  size?: number;
  /** Last modified ISO timestamp */
  modifiedAt?: string;
}

export interface FileContent {
  path: string;
  content: string;
  language: string;
  encoding: 'utf-8' | 'base64';
}

export interface FileSaveRequest {
  appId: string;
  path: string;
  content: string;
}

// ─── Debug types ─────────────────────────────────────────────────────────────

export interface DebugSession {
  id: string;
  appId: string;
  /** The Python script being debugged */
  scriptPath: string;
  /** Script type determines how it's launched */
  scriptType: 'modular_input' | 'alert_action' | 'search_command' | 'custom_script';
  /** DAP server port */
  debugPort: number;
  /** Current debug state */
  state: DebugState;
  /** Breakpoints set in this session */
  breakpoints: Breakpoint[];
}

export type DebugState =
  | 'initializing'
  | 'running'
  | 'paused'
  | 'stopped'
  | 'error';

export interface Breakpoint {
  id: number;
  filePath: string;
  line: number;
  condition?: string;
  hitCount?: number;
  enabled: boolean;
  verified: boolean;
}

export interface DebugStartRequest {
  appId: string;
  scriptPath: string;
  scriptType: DebugSession['scriptType'];
  /** Breakpoints to set before starting */
  breakpoints?: Omit<Breakpoint, 'id' | 'verified'>[];
  /** Environment variables for the debug run */
  environment?: Record<string, string>;
  /** Arguments to pass to the script */
  args?: string[];
}

export interface DebugControlRequest {
  sessionId: string;
  action: 'continue' | 'step_over' | 'step_into' | 'step_out' | 'pause' | 'stop';
}

export interface StackFrame {
  id: number;
  name: string;
  filePath: string;
  line: number;
  column: number;
  /** Local variables in this frame */
  locals: Variable[];
}

export interface Variable {
  name: string;
  value: string;
  type: string;
  /** For complex types, child variables */
  children?: Variable[];
  /** Whether the variable can be modified */
  editable: boolean;
}

export interface DebugEvent {
  type: 'stopped' | 'continued' | 'exited' | 'output' | 'breakpoint';
  sessionId: string;
  /** Reason for stopping (breakpoint, step, exception, etc.) */
  reason?: string;
  /** Stack frames when stopped */
  stackFrames?: StackFrame[];
  /** Console/log output */
  output?: string;
  /** Output category */
  outputCategory?: 'console' | 'stdout' | 'stderr' | 'telemetry';
}

// ─── GitHub types ────────────────────────────────────────────────────────────

export interface GitStatus {
  branch: string;
  ahead: number;
  behind: number;
  staged: string[];
  modified: string[];
  untracked: string[];
}

export interface GitCommitRequest {
  appId: string;
  message: string;
  files?: string[];
}

export interface GitPushRequest {
  appId: string;
  branch?: string;
  force?: boolean;
}

export interface GitPullRequest {
  appId: string;
  branch?: string;
}

// ─── Template types ─────────────────────────────────────────────────────────

/**
 * Category for app templates.
 */
export type TemplateCategory = 'data-collection' | 'alerting' | 'enrichment' | 'visualization' | 'infrastructure';

/**
 * A predefined template for quickly scaffolding common Splunk add-on types.
 */
export interface AppTemplate {
  id: string;
  name: string;
  description: string;
  category: TemplateCategory;
  icon?: string;
  defaults: {
    components: {
      modularInputs: ModularInputConfig[];
      alertActions: AlertActionConfig[];
      searchCommands: SearchCommandConfig[];
    };
    containerConfig?: {
      memoryLimit?: string;
      cpuLimit?: string;
      enableDinD?: boolean;
    };
    pythonDependencies?: string[];
  };
}

/**
 * Request to create an app from a template.
 */
export interface CreateFromTemplateRequest {
  templateId: string;
  overrides: Partial<CreateAppRequest>;
}
