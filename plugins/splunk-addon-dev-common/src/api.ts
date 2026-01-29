import { createApiRef } from '@backstage/core-plugin-api';
import type {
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
} from './types';

/**
 * API interface for the Splunk Add-on Dev Studio plugin.
 */
export interface SplunkAddonDevApi {
  // ─── App Management ─────────────────────────────────────────────────
  listApps(): Promise<SplunkAddonApp[]>;
  getApp(appId: string): Promise<SplunkAddonApp>;
  createApp(request: CreateAppRequest): Promise<CreateAppResponse>;
  updateApp(appId: string, updates: Partial<SplunkAddonApp>): Promise<SplunkAddonApp>;
  deleteApp(appId: string): Promise<void>;

  // ─── Container Management ──────────────────────────────────────────
  containerAction(request: ContainerActionRequest): Promise<ContainerStatusResponse>;
  getContainerStatus(appId: string): Promise<ContainerStatusResponse>;
  getContainerLogs(appId: string, lines?: number): Promise<string[]>;

  // ─── Build ─────────────────────────────────────────────────────────
  buildAddon(request: BuildRequest): Promise<BuildResponse>;

  // ─── File System / Editor ──────────────────────────────────────────
  getFileTree(appId: string): Promise<FileNode>;
  getFileContent(appId: string, filePath: string): Promise<FileContent>;
  saveFile(request: FileSaveRequest): Promise<void>;
  createFile(appId: string, filePath: string, content?: string): Promise<void>;
  deleteFile(appId: string, filePath: string): Promise<void>;

  // ─── Debug ─────────────────────────────────────────────────────────
  startDebugSession(request: DebugStartRequest): Promise<DebugSession>;
  controlDebugSession(request: DebugControlRequest): Promise<void>;
  getDebugSession(sessionId: string): Promise<DebugSession>;
  stopDebugSession(sessionId: string): Promise<void>;
  /** Subscribe to debug events via SSE */
  onDebugEvent(sessionId: string, callback: (event: DebugEvent) => void): () => void;

  // ─── Git / GitHub ──────────────────────────────────────────────────
  getGitStatus(appId: string): Promise<GitStatus>;
  gitCommit(request: GitCommitRequest): Promise<void>;
  gitPush(request: GitPushRequest): Promise<void>;
  gitPull(request: GitPullRequest): Promise<void>;
}

/**
 * ApiRef for the Splunk Add-on Dev API.
 * Used by frontend components to access the API via Backstage's API system.
 */
export const splunkAddonDevApiRef = createApiRef<SplunkAddonDevApi>({
  id: 'plugin.splunk-addon-dev.api',
});
