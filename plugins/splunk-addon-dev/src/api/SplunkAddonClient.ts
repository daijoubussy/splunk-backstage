import { DiscoveryApi, FetchApi } from '@backstage/core-plugin-api';
import type {
  SplunkAddonDevApi,
  SplunkAddonApp,
  CreateAppRequest,
  CreateAppResponse,
  ContainerActionRequest,
  ContainerStatusResponse,
  BuildRequest,
  BuildResponse,
  FileNode,
  FileContent,
  FileSaveRequest,
  DebugSession,
  DebugStartRequest,
  DebugControlRequest,
  DebugEvent,
  GitStatus,
  GitCommitRequest,
  GitPushRequest,
  GitPullRequest,
  UCCValidateResult,
  UCCPackageResult,
  UCCStatus,
  AppTemplate,
  TemplateCategory,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';

/**
 * Frontend API client for the Splunk Add-on Dev Studio plugin.
 * Communicates with the backend plugin via the Backstage proxy.
 */
export class SplunkAddonClient implements SplunkAddonDevApi {
  private readonly discoveryApi: DiscoveryApi;
  private readonly fetchApi: FetchApi;

  constructor(options: { discoveryApi: DiscoveryApi; fetchApi: FetchApi }) {
    this.discoveryApi = options.discoveryApi;
    this.fetchApi = options.fetchApi;
  }

  private async baseUrl(): Promise<string> {
    return this.discoveryApi.getBaseUrl('splunk-addon-dev');
  }

  private async request<T>(
    path: string,
    options?: RequestInit,
  ): Promise<T> {
    const base = await this.baseUrl();
    const url = `${base}${path}`;

    const response = await this.fetchApi.fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error || `Request failed: ${response.status} ${response.statusText}`);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    return response.json();
  }

  // ─── App Management ────────────────────────────────────────────

  async listApps(): Promise<SplunkAddonApp[]> {
    return this.request('/apps');
  }

  async getApp(appId: string): Promise<SplunkAddonApp> {
    return this.request(`/apps/${appId}`);
  }

  async createApp(request: CreateAppRequest): Promise<CreateAppResponse> {
    return this.request('/apps', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  async updateApp(
    appId: string,
    updates: Partial<SplunkAddonApp>,
  ): Promise<SplunkAddonApp> {
    return this.request(`/apps/${appId}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  }

  async deleteApp(appId: string): Promise<void> {
    return this.request(`/apps/${appId}`, { method: 'DELETE' });
  }

  // ─── Container Management ──────────────────────────────────────

  async containerAction(
    request: ContainerActionRequest,
  ): Promise<ContainerStatusResponse> {
    return this.request(`/apps/${request.appId}/container`, {
      method: 'POST',
      body: JSON.stringify({ action: request.action }),
    });
  }

  async getContainerStatus(appId: string): Promise<ContainerStatusResponse> {
    return this.request(`/apps/${appId}/container`);
  }

  async getContainerLogs(appId: string, lines?: number): Promise<string[]> {
    const params = lines ? `?lines=${lines}` : '';
    const result = await this.request<{ logs: string[] }>(
      `/apps/${appId}/logs${params}`,
    );
    return result.logs;
  }

  // ─── Build ─────────────────────────────────────────────────────

  async buildAddon(request: BuildRequest): Promise<BuildResponse> {
    return this.request(`/apps/${request.appId}/build`, {
      method: 'POST',
      body: JSON.stringify({
        uccBuild: request.uccBuild,
        installAfterBuild: request.installAfterBuild,
      }),
    });
  }

  // ─── File System / Editor ──────────────────────────────────────

  async getFileTree(appId: string): Promise<FileNode> {
    return this.request(`/apps/${appId}/files`);
  }

  async getFileContent(appId: string, filePath: string): Promise<FileContent> {
    return this.request(`/apps/${appId}/files/${filePath}`);
  }

  async saveFile(request: FileSaveRequest): Promise<void> {
    return this.request(`/apps/${request.appId}/files/${request.path}`, {
      method: 'PUT',
      body: JSON.stringify({ content: request.content }),
    });
  }

  async createFile(
    appId: string,
    filePath: string,
    content?: string,
  ): Promise<void> {
    return this.request(`/apps/${appId}/files/${filePath}`, {
      method: 'POST',
      body: JSON.stringify({ content: content || '' }),
    });
  }

  async deleteFile(appId: string, filePath: string): Promise<void> {
    return this.request(`/apps/${appId}/files/${filePath}`, {
      method: 'DELETE',
    });
  }

  // ─── Debug ─────────────────────────────────────────────────────

  async startDebugSession(request: DebugStartRequest): Promise<DebugSession> {
    return this.request('/debug/start', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  async controlDebugSession(request: DebugControlRequest): Promise<void> {
    return this.request('/debug/control', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  async getDebugSession(sessionId: string): Promise<DebugSession> {
    return this.request(`/debug/${sessionId}`);
  }

  async stopDebugSession(sessionId: string): Promise<void> {
    return this.request(`/debug/${sessionId}`, { method: 'DELETE' });
  }

  /**
   * Subscribe to debug events via Server-Sent Events.
   * Returns an unsubscribe function.
   */
  onDebugEvent(
    sessionId: string,
    callback: (event: DebugEvent) => void,
  ): () => void {
    let eventSource: EventSource | null = null;

    // Set up SSE connection asynchronously
    this.baseUrl().then(base => {
      const url = `${base}/debug/${sessionId}/events`;
      eventSource = new EventSource(url);

      eventSource.onmessage = (event) => {
        try {
          const debugEvent: DebugEvent = JSON.parse(event.data);
          callback(debugEvent);
        } catch {
          // Ignore malformed events
        }
      };

      eventSource.onerror = () => {
        // Reconnection is handled automatically by EventSource
      };
    });

    // Return unsubscribe function
    return () => {
      if (eventSource) {
        eventSource.close();
      }
    };
  }

  // ─── Git / GitHub ──────────────────────────────────────────────

  async getGitStatus(appId: string): Promise<GitStatus> {
    return this.request(`/apps/${appId}/git/status`);
  }

  async gitCommit(request: GitCommitRequest): Promise<void> {
    return this.request(`/apps/${request.appId}/git/commit`, {
      method: 'POST',
      body: JSON.stringify({
        message: request.message,
        files: request.files,
      }),
    });
  }

  async gitPush(request: GitPushRequest): Promise<void> {
    return this.request(`/apps/${request.appId}/git/push`, {
      method: 'POST',
      body: JSON.stringify({
        branch: request.branch,
        force: request.force,
      }),
    });
  }

  async gitPull(request: GitPullRequest): Promise<void> {
    return this.request(`/apps/${request.appId}/git/pull`, {
      method: 'POST',
      body: JSON.stringify({ branch: request.branch }),
    });
  }

  // ─── UCC Framework ───────────────────────────────────────────

  async validateConfig(appId: string): Promise<UCCValidateResult> {
    return this.request(`/apps/${appId}/ucc/validate`, {
      method: 'POST',
    });
  }

  async packageAddon(
    appId: string,
    outputPath?: string,
  ): Promise<UCCPackageResult> {
    return this.request(`/apps/${appId}/ucc/package`, {
      method: 'POST',
      body: JSON.stringify({ outputPath }),
    });
  }

  async getUCCStatus(): Promise<UCCStatus> {
    return this.request('/ucc/status');
  }

  async installUCC(): Promise<UCCStatus> {
    return this.request('/ucc/install', { method: 'POST' });
  }

  // ─── Templates ────────────────────────────────────────────────

  async listTemplates(category?: TemplateCategory): Promise<AppTemplate[]> {
    const params = category ? `?category=${category}` : '';
    return this.request(`/templates${params}`);
  }

  async getTemplate(templateId: string): Promise<AppTemplate> {
    return this.request(`/templates/${templateId}`);
  }

  async createFromTemplate(
    templateId: string,
    overrides: Partial<CreateAppRequest>,
  ): Promise<CreateAppResponse> {
    return this.request(`/templates/${templateId}/create`, {
      method: 'POST',
      body: JSON.stringify(overrides),
    });
  }

  // ─── Real-time Log Streaming ──────────────────────────────────

  /**
   * Subscribe to container logs via Server-Sent Events.
   * Returns an unsubscribe function.
   */
  onLogStream(
    appId: string,
    callback: (log: string) => void,
    onError?: (error: string) => void,
  ): () => void {
    let eventSource: EventSource | null = null;

    this.baseUrl().then(base => {
      const url = `${base}/apps/${appId}/logs/stream`;
      eventSource = new EventSource(url);

      eventSource.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'log') {
            callback(data.line);
          } else if (data.type === 'error' && onError) {
            onError(data.message);
          }
        } catch {
          // Ignore malformed events
        }
      };

      eventSource.onerror = () => {
        if (onError) {
          onError('Connection lost');
        }
      };
    });

    return () => {
      if (eventSource) {
        eventSource.close();
      }
    };
  }
}
