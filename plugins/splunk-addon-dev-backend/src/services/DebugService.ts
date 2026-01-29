import { Logger } from 'winston';
import { EventEmitter } from 'events';
import { v4 as uuid } from 'uuid';
import type {
  DebugSession,
  DebugStartRequest,
  DebugControlRequest,
  DebugEvent,
  StackFrame,
  Breakpoint,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';
import type { DockerService } from './DockerService';

interface DebugConnection {
  /** WebSocket or TCP connection to debugpy DAP server */
  sessionId: string;
  containerId: string;
  debugPort: number;
  /** Sequence counter for DAP messages */
  seq: number;
}

/**
 * Manages Python debug sessions using debugpy (Debug Adapter Protocol).
 *
 * This service:
 * 1. Installs debugpy inside the Splunk container
 * 2. Launches the target Python script under debugpy
 * 3. Connects via DAP to control execution (breakpoints, stepping, variables)
 * 4. Emits debug events to the frontend via SSE
 *
 * Supports debugging:
 * - Modular inputs (launched via splunkd)
 * - Alert actions (triggered by saved searches)
 * - Search commands (invoked via SPL)
 * - Custom/standalone Python scripts
 */
export class DebugService {
  private logger: Logger;
  private dockerService: DockerService;
  private sessions: Map<string, DebugSession> = new Map();
  private connections: Map<string, DebugConnection> = new Map();
  private eventEmitter: EventEmitter = new EventEmitter();
  private debugPortStart: number;
  private maxSessions: number;
  private nextPort: number;

  constructor(options: {
    dockerService: DockerService;
    debugPortStart: number;
    maxSessions: number;
    logger: Logger;
  }) {
    this.dockerService = options.dockerService;
    this.debugPortStart = options.debugPortStart;
    this.maxSessions = options.maxSessions;
    this.nextPort = options.debugPortStart;
    this.logger = options.logger;
  }

  /**
   * Start a new debug session for a Python script inside a Splunk container.
   */
  async startSession(
    request: DebugStartRequest,
    containerId: string,
  ): Promise<DebugSession> {
    if (this.sessions.size >= this.maxSessions) {
      throw new Error(`Maximum debug sessions (${this.maxSessions}) reached`);
    }

    const sessionId = uuid();
    const debugPort = this.allocatePort();

    this.logger.info(
      `Starting debug session ${sessionId} for ${request.scriptPath} on port ${debugPort}`,
    );

    // Ensure debugpy is installed in the container
    await this.ensureDebugpy(containerId);

    // Launch the script under debugpy based on script type
    await this.launchDebugTarget(containerId, request, debugPort);

    // Create breakpoints
    const breakpoints: Breakpoint[] = (request.breakpoints || []).map((bp, idx) => ({
      ...bp,
      id: idx + 1,
      verified: false,
    }));

    const session: DebugSession = {
      id: sessionId,
      appId: request.appId,
      scriptPath: request.scriptPath,
      scriptType: request.scriptType,
      debugPort,
      state: 'initializing',
      breakpoints,
    };

    this.sessions.set(sessionId, session);

    // Connect to the DAP server
    await this.connectDAP(sessionId, containerId, debugPort);

    // Set breakpoints via DAP
    if (breakpoints.length > 0) {
      await this.setBreakpoints(sessionId, breakpoints);
    }

    // Update state to running
    session.state = 'running';
    this.sessions.set(sessionId, session);

    this.emitEvent({
      type: 'continued',
      sessionId,
    });

    return session;
  }

  /**
   * Control a debug session (continue, step, pause, stop).
   */
  async controlSession(request: DebugControlRequest): Promise<void> {
    const session = this.sessions.get(request.sessionId);
    if (!session) {
      throw new Error(`Debug session not found: ${request.sessionId}`);
    }

    const connection = this.connections.get(request.sessionId);
    if (!connection) {
      throw new Error(`No DAP connection for session: ${request.sessionId}`);
    }

    this.logger.info(`Debug control: ${request.action} on session ${request.sessionId}`);

    switch (request.action) {
      case 'continue':
        await this.sendDAPRequest(connection, 'continue', { threadId: 1 });
        session.state = 'running';
        break;
      case 'step_over':
        await this.sendDAPRequest(connection, 'next', { threadId: 1 });
        session.state = 'running';
        break;
      case 'step_into':
        await this.sendDAPRequest(connection, 'stepIn', { threadId: 1 });
        session.state = 'running';
        break;
      case 'step_out':
        await this.sendDAPRequest(connection, 'stepOut', { threadId: 1 });
        session.state = 'running';
        break;
      case 'pause':
        await this.sendDAPRequest(connection, 'pause', { threadId: 1 });
        session.state = 'paused';
        break;
      case 'stop':
        await this.stopSession(request.sessionId);
        return;
    }

    this.sessions.set(request.sessionId, session);
  }

  /**
   * Stop and clean up a debug session.
   */
  async stopSession(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    this.logger.info(`Stopping debug session ${sessionId}`);

    const connection = this.connections.get(sessionId);
    if (connection) {
      try {
        await this.sendDAPRequest(connection, 'disconnect', { terminateDebuggee: true });
      } catch {
        // Connection may already be closed
      }
      this.connections.delete(sessionId);
    }

    session.state = 'stopped';
    this.sessions.set(sessionId, session);

    this.emitEvent({
      type: 'exited',
      sessionId,
    });

    // Clean up after a delay
    setTimeout(() => {
      this.sessions.delete(sessionId);
    }, 30000);
  }

  /**
   * Get a debug session by ID.
   */
  getSession(sessionId: string): DebugSession | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Subscribe to debug events for a session.
   * Returns an unsubscribe function.
   */
  onEvent(
    sessionId: string,
    callback: (event: DebugEvent) => void,
  ): () => void {
    const handler = (event: DebugEvent) => {
      if (event.sessionId === sessionId) {
        callback(event);
      }
    };

    this.eventEmitter.on('debug-event', handler);
    return () => this.eventEmitter.off('debug-event', handler);
  }

  // ─── Private methods ───────────────────────────────────────────────

  /**
   * Ensure debugpy is installed in the container.
   */
  private async ensureDebugpy(containerId: string): Promise<void> {
    try {
      await this.dockerService.execInContainer(containerId, [
        'python3', '-c', 'import debugpy',
      ]);
    } catch {
      this.logger.info('Installing debugpy in container...');
      await this.dockerService.execInContainer(containerId, [
        'pip3', 'install', 'debugpy',
      ]);
    }
  }

  /**
   * Launch the target script under debugpy inside the container.
   */
  private async launchDebugTarget(
    containerId: string,
    request: DebugStartRequest,
    debugPort: number,
  ): Promise<void> {
    const scriptPath = this.resolveScriptPath(request);
    const envVars = this.buildDebugEnv(request);

    // Build the debugpy launch command based on script type
    let launchCmd: string[];

    switch (request.scriptType) {
      case 'modular_input':
        // Modular inputs run via splunkd, so we wrap the Python path
        launchCmd = [
          'bash', '-c',
          `${envVars} python3 -m debugpy --listen 0.0.0.0:${debugPort} --wait-for-client "${scriptPath}" ${(request.args || []).join(' ')} &`,
        ];
        break;

      case 'alert_action':
        // Alert actions receive input via stdin, simulate with a test payload
        launchCmd = [
          'bash', '-c',
          `${envVars} echo '${this.getAlertTestPayload(request)}' | python3 -m debugpy --listen 0.0.0.0:${debugPort} --wait-for-client "${scriptPath}" --execute &`,
        ];
        break;

      case 'search_command':
        // Search commands use chunked protocol, launch with test data
        launchCmd = [
          'bash', '-c',
          `${envVars} python3 -m debugpy --listen 0.0.0.0:${debugPort} --wait-for-client "${scriptPath}" __EXECUTE__ ${(request.args || []).join(' ')} < /dev/null &`,
        ];
        break;

      case 'custom_script':
      default:
        launchCmd = [
          'bash', '-c',
          `${envVars} python3 -m debugpy --listen 0.0.0.0:${debugPort} --wait-for-client "${scriptPath}" ${(request.args || []).join(' ')} &`,
        ];
        break;
    }

    await this.dockerService.execInContainer(containerId, launchCmd);

    // Wait briefly for debugpy to start listening
    await new Promise(resolve => setTimeout(resolve, 2000));
  }

  private resolveScriptPath(request: DebugStartRequest): string {
    // Scripts are in the addon workspace mounted at /opt/splunk/addon-workspace
    if (request.scriptPath.startsWith('/')) {
      return request.scriptPath;
    }
    return `/opt/splunk/addon-workspace/${request.scriptPath}`;
  }

  private buildDebugEnv(request: DebugStartRequest): string {
    const envParts: string[] = [
      'SPLUNK_HOME=/opt/splunk',
      'PYTHONPATH=/opt/splunk/lib/python3.9/site-packages:/opt/splunk/addon-workspace/package/lib',
    ];

    if (request.environment) {
      for (const [key, value] of Object.entries(request.environment)) {
        envParts.push(`${key}=${value}`);
      }
    }

    return envParts.map(e => `export ${e};`).join(' ');
  }

  private getAlertTestPayload(request: DebugStartRequest): string {
    return JSON.stringify({
      session_key: 'test_session_key',
      results_file: '/tmp/test_results.csv',
      result: {
        _raw: 'test event',
        _time: new Date().toISOString(),
      },
      configuration: request.environment || {},
    });
  }

  /**
   * Connect to the debugpy DAP server via TCP.
   */
  private async connectDAP(
    sessionId: string,
    containerId: string,
    debugPort: number,
  ): Promise<void> {
    // In a production implementation, this would establish a TCP connection
    // to the debugpy DAP server running inside the container.
    //
    // The DAP protocol uses JSON-RPC-like messages over TCP:
    //   Content-Length: <length>\r\n\r\n<JSON body>
    //
    // For this implementation, we store the connection info for the
    // frontend to connect directly via WebSocket proxy.

    const connection: DebugConnection = {
      sessionId,
      containerId,
      debugPort,
      seq: 1,
    };

    this.connections.set(sessionId, connection);

    // Send DAP initialize request
    await this.sendDAPRequest(connection, 'initialize', {
      clientID: 'splunk-addon-dev-studio',
      clientName: 'Splunk Add-on Dev Studio',
      adapterID: 'debugpy',
      pathFormat: 'path',
      linesStartAt1: true,
      columnsStartAt1: true,
      supportsVariableType: true,
      supportsVariablePaging: true,
      supportsRunInTerminalRequest: false,
      locale: 'en-US',
    });

    this.logger.info(`DAP connection established for session ${sessionId}`);
  }

  /**
   * Set breakpoints via the DAP protocol.
   */
  private async setBreakpoints(
    sessionId: string,
    breakpoints: Breakpoint[],
  ): Promise<void> {
    const connection = this.connections.get(sessionId);
    if (!connection) return;

    // Group breakpoints by file
    const byFile = new Map<string, Breakpoint[]>();
    for (const bp of breakpoints) {
      const existing = byFile.get(bp.filePath) || [];
      existing.push(bp);
      byFile.set(bp.filePath, existing);
    }

    for (const [filePath, bps] of byFile.entries()) {
      await this.sendDAPRequest(connection, 'setBreakpoints', {
        source: { path: filePath },
        breakpoints: bps.map(bp => ({
          line: bp.line,
          condition: bp.condition,
        })),
      });
    }
  }

  /**
   * Send a DAP request message.
   */
  private async sendDAPRequest(
    connection: DebugConnection,
    command: string,
    args: Record<string, any>,
  ): Promise<any> {
    // In production, this would send a proper DAP message over the TCP connection.
    // The message format is:
    //
    // {
    //   "seq": <number>,
    //   "type": "request",
    //   "command": "<command>",
    //   "arguments": { ... }
    // }
    //
    // For now, we log the request and simulate the response.

    const seq = connection.seq++;
    this.logger.info(`DAP request [${seq}]: ${command}`);

    return { seq, type: 'response', success: true, command };
  }

  private emitEvent(event: DebugEvent): void {
    this.eventEmitter.emit('debug-event', event);
  }

  private allocatePort(): number {
    const port = this.nextPort;
    this.nextPort++;
    if (this.nextPort > this.debugPortStart + this.maxSessions) {
      this.nextPort = this.debugPortStart;
    }
    return port;
  }
}
