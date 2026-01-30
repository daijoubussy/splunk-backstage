/**
 * Test Data Factories
 *
 * Creates deterministic test data for BDD scenarios.
 * All factories produce identical output given identical input.
 */

import type {
  SplunkAddonApp,
  AppTemplate,
  ContainerConfig,
  ModularInputConfig,
  AlertActionConfig,
  SearchCommandConfig,
  CreateAppRequest,
  DebugSession,
  Breakpoint,
  FileNode,
  GitStatus,
  BuildResponse,
} from '../../plugins/splunk-addon-dev-common/src/types';

/**
 * Creates a mock SplunkAddonApp with deterministic defaults.
 */
export function createMockApp(overrides: Partial<SplunkAddonApp> = {}): SplunkAddonApp {
  return {
    id: 'test-app-001',
    name: 'test_addon',
    displayName: 'Test Add-on',
    description: 'A test add-on for unit testing',
    version: '1.0.0',
    author: 'Test Author',
    status: 'stopped',
    workspacePath: '/var/splunk-addon-dev/workspace/test-app-001',
    components: {
      modularInputs: [],
      alertActions: [],
      searchCommands: [],
      restEndpoints: [],
    },
    containerConfig: createMockContainerConfig(),
    createdAt: '2026-01-15T10:00:00.000Z',
    updatedAt: '2026-01-15T10:00:00.000Z',
    ...overrides,
  };
}

/**
 * Creates a mock ContainerConfig with deterministic defaults.
 */
export function createMockContainerConfig(overrides: Partial<ContainerConfig> = {}): ContainerConfig {
  return {
    splunkImage: 'splunk/splunk:latest',
    adminPassword: 'testpassword123',
    webPort: 8100,
    mgmtPort: 8190,
    hecPort: 8290,
    memoryLimit: '2g',
    cpuLimit: '2.0',
    preInstalledAddons: [],
    systemSettings: [],
    enableDinD: false,
    ...overrides,
  };
}

/**
 * Creates a mock ModularInputConfig.
 */
export function createMockModularInput(overrides: Partial<ModularInputConfig> = {}): ModularInputConfig {
  return {
    name: 'test_input',
    title: 'Test Input',
    description: 'A test modular input',
    restHandlerModule: 'test_input_rh',
    restHandlerClass: 'TestInputRestHandler',
    parameters: [],
    ...overrides,
  };
}

/**
 * Creates a mock AlertActionConfig.
 */
export function createMockAlertAction(overrides: Partial<AlertActionConfig> = {}): AlertActionConfig {
  return {
    name: 'test_alert',
    label: 'Test Alert',
    description: 'A test alert action',
    iconPath: 'appIcon.png',
    parameters: [],
    ...overrides,
  };
}

/**
 * Creates a mock SearchCommandConfig.
 */
export function createMockSearchCommand(overrides: Partial<SearchCommandConfig> = {}): SearchCommandConfig {
  return {
    name: 'testcmd',
    syntax: 'testcmd [options]',
    description: 'A test search command',
    commandType: 'generating',
    filename: 'test_command.py',
    ...overrides,
  };
}

/**
 * Creates a mock CreateAppRequest.
 */
export function createMockCreateAppRequest(overrides: Partial<CreateAppRequest> = {}): CreateAppRequest {
  return {
    name: 'test_addon',
    displayName: 'Test Add-on',
    description: 'A test add-on for unit testing',
    version: '1.0.0',
    author: 'Test Author',
    ...overrides,
  };
}

/**
 * Creates a mock AppTemplate.
 */
export function createMockTemplate(overrides: Partial<AppTemplate> = {}): AppTemplate {
  return {
    id: 'test-template',
    name: 'Test Template',
    description: 'A template for testing',
    category: 'data-collection',
    icon: 'DataUsage',
    defaultConfig: createMockCreateAppRequest(),
    tags: ['test', 'mock'],
    ...overrides,
  };
}

/**
 * Creates a mock DebugSession.
 */
export function createMockDebugSession(overrides: Partial<DebugSession> = {}): DebugSession {
  return {
    id: 'test-debug-001',
    appId: 'test-app-001',
    status: 'connected',
    breakpoints: [],
    currentFile: undefined,
    currentLine: undefined,
    variables: [],
    callStack: [],
    debugPort: 9678,
    ...overrides,
  };
}

/**
 * Creates a mock Breakpoint.
 */
export function createMockBreakpoint(overrides: Partial<Breakpoint> = {}): Breakpoint {
  return {
    file: '/opt/splunk/etc/apps/test_addon/bin/test_input.py',
    line: 42,
    enabled: true,
    condition: undefined,
    ...overrides,
  };
}

/**
 * Creates a mock FileNode (file tree).
 */
export function createMockFileTree(): FileNode {
  return {
    name: 'test_addon',
    path: '/var/splunk-addon-dev/workspace/test-app-001/test_addon',
    type: 'directory',
    children: [
      {
        name: 'bin',
        path: '/var/splunk-addon-dev/workspace/test-app-001/test_addon/bin',
        type: 'directory',
        children: [
          {
            name: 'test_input.py',
            path: '/var/splunk-addon-dev/workspace/test-app-001/test_addon/bin/test_input.py',
            type: 'file',
          },
        ],
      },
      {
        name: 'default',
        path: '/var/splunk-addon-dev/workspace/test-app-001/test_addon/default',
        type: 'directory',
        children: [
          {
            name: 'app.conf',
            path: '/var/splunk-addon-dev/workspace/test-app-001/test_addon/default/app.conf',
            type: 'file',
          },
          {
            name: 'inputs.conf',
            path: '/var/splunk-addon-dev/workspace/test-app-001/test_addon/default/inputs.conf',
            type: 'file',
          },
        ],
      },
      {
        name: 'globalConfig.json',
        path: '/var/splunk-addon-dev/workspace/test-app-001/test_addon/globalConfig.json',
        type: 'file',
      },
    ],
  };
}

/**
 * Creates a mock GitStatus.
 */
export function createMockGitStatus(overrides: Partial<GitStatus> = {}): GitStatus {
  return {
    branch: 'main',
    isClean: true,
    staged: [],
    unstaged: [],
    untracked: [],
    ahead: 0,
    behind: 0,
    ...overrides,
  };
}

/**
 * Creates a mock BuildResponse.
 */
export function createMockBuildResponse(overrides: Partial<BuildResponse> = {}): BuildResponse {
  return {
    success: true,
    message: 'Build completed successfully',
    outputPath: '/var/splunk-addon-dev/workspace/test-app-001/output/test_addon',
    duration: 5432,
    warnings: [],
    ...overrides,
  };
}

/**
 * Creates a mock globalConfig.json content.
 */
export function createMockGlobalConfig(): object {
  return {
    pages: {
      configuration: {
        tabs: [
          {
            name: 'account',
            title: 'Account',
            table: {
              header: [
                { field: 'name', label: 'Name' },
                { field: 'username', label: 'Username' },
              ],
              actions: ['edit', 'delete', 'clone'],
            },
            entity: [
              {
                field: 'name',
                label: 'Name',
                type: 'text',
                required: true,
              },
              {
                field: 'username',
                label: 'Username',
                type: 'text',
                required: true,
              },
              {
                field: 'password',
                label: 'Password',
                type: 'text',
                encrypted: true,
                required: true,
              },
            ],
          },
        ],
        title: 'Configuration',
        description: 'Configure your add-on settings',
      },
      inputs: {
        services: [
          {
            name: 'test_input',
            title: 'Test Input',
            entity: [],
          },
        ],
        title: 'Inputs',
        description: 'Configure data inputs',
      },
    },
    meta: {
      name: 'test_addon',
      displayName: 'Test Add-on',
      version: '1.0.0',
      restRoot: 'test_addon',
      apiVersion: '3.2.0',
    },
  };
}
