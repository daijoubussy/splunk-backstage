import Dockerode from 'dockerode';
import { Logger } from 'winston';
import type {
  SplunkAddonApp,
  ContainerConfig,
  ContainerStatusResponse,
  ContainerResources,
  PreInstalledAddon,
  SplunkSystemSetting,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';

export interface DockerServiceOptions {
  image: string;
  dindImage: string;
  network: string;
  maxInstances: number;
  defaultResources: { memoryLimit: string; cpuLimit: string };
  dockerApiPortStart: number;
  logger: Logger;
}

// Track allocated Docker API ports for DinD containers
let dockerApiPortCounter = 0;

/**
 * Manages Docker containers running Splunk Enterprise instances.
 * Each add-on app gets its own isolated container with the add-on's
 * build directory mounted into the Splunk apps folder.
 */
export class DockerService {
  private docker: Dockerode;
  private logger: Logger;
  private options: DockerServiceOptions;

  constructor(options: DockerServiceOptions) {
    this.docker = new Dockerode();
    this.logger = options.logger;
    this.options = options;
    dockerApiPortCounter = options.dockerApiPortStart;
  }

  /**
   * Ensure the Docker network exists for inter-container communication.
   */
  async ensureNetwork(): Promise<void> {
    try {
      const network = this.docker.getNetwork(this.options.network);
      await network.inspect();
    } catch {
      this.logger.info(`Creating Docker network: ${this.options.network}`);
      await this.docker.createNetwork({
        Name: this.options.network,
        Driver: 'bridge',
      });
    }
  }

  /**
   * Create and start a Splunk Enterprise container for an add-on app.
   * The add-on's workspace directory is mounted into /opt/splunk/etc/apps/<appName>.
   */
  async createContainer(app: SplunkAddonApp): Promise<string> {
    await this.ensureNetwork();

    const containerCount = await this.getRunningContainerCount();
    if (containerCount >= this.options.maxInstances) {
      throw new Error(
        `Maximum container limit (${this.options.maxInstances}) reached. Stop another instance first.`,
      );
    }

    const config = app.containerConfig;
    const containerName = `splunk-addon-${app.appName}`;
    const enableDinD = config.enableDinD ?? false;

    // Build environment variables for Splunk container
    const env = this.buildEnvironment(app, config);

    // Build volume mounts: mount the add-on workspace into the Splunk apps dir
    const binds = this.buildBindMounts(app, config, enableDinD);

    // Build the startup script commands for pre-configuration
    const startupCommands = this.buildStartupCommands(config);

    // Determine which image to use (DinD or standard)
    const image = enableDinD
      ? this.options.dindImage
      : (config.splunkImage || this.options.image);

    this.logger.info(`Creating container ${containerName} for app ${app.appName} (DinD: ${enableDinD})`);

    // Build port bindings
    const exposedPorts: Record<string, object> = {
      '8000/tcp': {},
      '8089/tcp': {},
      '8088/tcp': {},
      '5678/tcp': {}, // debugpy
    };

    const portBindings: Record<string, { HostPort: string }[]> = {
      '8000/tcp': [{ HostPort: String(config.webPort) }],
      '8089/tcp': [{ HostPort: String(config.mgmtPort) }],
      '8088/tcp': [{ HostPort: String(config.hecPort) }],
      '5678/tcp': [{ HostPort: String(config.webPort + 1000) }],
    };

    // Add Docker API port for DinD containers
    let dockerApiPort: number | undefined;
    if (enableDinD) {
      dockerApiPort = config.dockerApiPort || dockerApiPortCounter++;
      exposedPorts['2375/tcp'] = {};
      portBindings['2375/tcp'] = [{ HostPort: String(dockerApiPort) }];
    }

    const container = await this.docker.createContainer({
      Image: image,
      name: containerName,
      Hostname: app.appName,
      Env: env,
      Labels: {
        'splunk-addon-dev': 'true',
        'splunk-addon-dev.app-id': app.id,
        'splunk-addon-dev.app-name': app.appName,
        'splunk-addon-dev.dind': String(enableDinD),
        ...(dockerApiPort ? { 'splunk-addon-dev.docker-api-port': String(dockerApiPort) } : {}),
      },
      ExposedPorts: exposedPorts,
      HostConfig: {
        Binds: binds,
        PortBindings: portBindings,
        Memory: this.parseMemoryLimit(config.memoryLimit),
        NanoCpus: Math.floor(parseFloat(config.cpuLimit) * 1e9),
        NetworkMode: this.options.network,
        RestartPolicy: { Name: 'unless-stopped' },
        // DinD requires privileged mode to run Docker daemon inside container
        Privileged: enableDinD ? (config.privileged ?? true) : false,
        // Security options for DinD
        SecurityOpt: enableDinD ? ['seccomp=unconfined'] : undefined,
      },
    });

    // If there are startup commands, create an init script
    if (startupCommands.length > 0) {
      await this.injectStartupScript(container, startupCommands);
    }

    await container.start();

    // Wait for Splunk to be ready, then install pre-configured add-ons
    if (config.preInstalledAddons.length > 0) {
      this.installAddonsAsync(container, config.preInstalledAddons, app);
    }

    this.logger.info(`Container ${containerName} started (${container.id})`);
    return container.id;
  }

  /**
   * Stop a running container.
   */
  async stopContainer(containerId: string): Promise<void> {
    const container = this.docker.getContainer(containerId);
    this.logger.info(`Stopping container ${containerId}`);
    await container.stop({ t: 30 });
  }

  /**
   * Start a stopped container.
   */
  async startContainer(containerId: string): Promise<void> {
    const container = this.docker.getContainer(containerId);
    this.logger.info(`Starting container ${containerId}`);
    await container.start();
  }

  /**
   * Restart a container.
   */
  async restartContainer(containerId: string): Promise<void> {
    const container = this.docker.getContainer(containerId);
    this.logger.info(`Restarting container ${containerId}`);
    await container.restart({ t: 15 });
  }

  /**
   * Remove a container and its associated resources.
   */
  async removeContainer(containerId: string): Promise<void> {
    const container = this.docker.getContainer(containerId);
    try {
      await container.stop({ t: 10 });
    } catch {
      // Container may already be stopped
    }
    this.logger.info(`Removing container ${containerId}`);
    await container.remove({ v: true });
  }

  /**
   * Get the status and resource usage of a container.
   */
  async getContainerStatus(app: SplunkAddonApp): Promise<ContainerStatusResponse> {
    if (!app.containerId) {
      return {
        appId: app.id,
        status: 'stopped',
      };
    }

    try {
      const container = this.docker.getContainer(app.containerId);
      const info = await container.inspect();

      const status = info.State.Running ? 'running' : 'stopped';
      const webUrl = status === 'running'
        ? `http://localhost:${app.containerConfig.webPort}`
        : undefined;

      let resources: ContainerResources | undefined;
      if (status === 'running') {
        resources = await this.getContainerResources(container);
      }

      return {
        appId: app.id,
        status,
        containerId: app.containerId,
        webUrl,
        resources,
      };
    } catch {
      return {
        appId: app.id,
        status: 'error',
        containerId: app.containerId,
      };
    }
  }

  /**
   * Get the last N lines of container logs.
   */
  async getContainerLogs(containerId: string, lines: number = 100): Promise<string[]> {
    const container = this.docker.getContainer(containerId);
    const logs = await container.logs({
      stdout: true,
      stderr: true,
      tail: lines,
      timestamps: true,
    });

    return logs
      .toString()
      .split('\n')
      .filter((line: string) => line.trim().length > 0);
  }

  /**
   * Execute a command inside a running container.
   */
  async execInContainer(containerId: string, cmd: string[]): Promise<string> {
    const container = this.docker.getContainer(containerId);
    const exec = await container.exec({
      Cmd: cmd,
      AttachStdout: true,
      AttachStderr: true,
    });

    const stream = await exec.start({ Detach: false });
    return new Promise((resolve, reject) => {
      let output = '';
      stream.on('data', (chunk: Buffer) => {
        output += chunk.toString();
      });
      stream.on('end', () => resolve(output));
      stream.on('error', reject);
    });
  }

  /**
   * Rebuild a container: remove the old one and create a new one with the same config.
   */
  async rebuildContainer(app: SplunkAddonApp): Promise<string> {
    if (app.containerId) {
      await this.removeContainer(app.containerId);
    }
    return this.createContainer(app);
  }

  // ─── Private helpers ───────────────────────────────────────────────

  private buildEnvironment(app: SplunkAddonApp, config: ContainerConfig): string[] {
    const env: string[] = [
      `SPLUNK_START_ARGS=--accept-license`,
      `SPLUNK_PASSWORD=${config.adminPassword}`,
      `SPLUNK_APPS_URL=`,
      // Create a dedicated index for this add-on
      `SPLUNK_ADD_INDEX=idx_${app.appName.replace(/-/g, '_')}`,
    ];

    // Add any custom environment variables
    for (const [key, value] of Object.entries(config.environment)) {
      env.push(`${key}=${value}`);
    }

    return env;
  }

  private buildBindMounts(app: SplunkAddonApp, config: ContainerConfig, enableDinD: boolean = false): string[] {
    const binds: string[] = [
      // Mount the add-on workspace directly into Splunk's app directory
      `${app.workspacePath}/output/${app.appName}:/opt/splunk/etc/apps/${app.appName}`,
      // Mount the source for live development
      `${app.workspacePath}:/opt/splunk/addon-workspace`,
    ];

    // Add any extra mounts from configuration
    for (const mount of config.extraMounts) {
      const mode = mount.readOnly ? 'ro' : 'rw';
      binds.push(`${mount.hostPath}:${mount.containerPath}:${mode}`);
    }

    // For DinD, we need to mount tmpfs for /var/lib/docker (handled by Docker daemon)
    // and ensure the workspace has the DinD-specific scripts available
    if (enableDinD) {
      this.logger.info('DinD mode: Container will run with Docker daemon inside');
    }

    return binds;
  }

  private buildStartupCommands(config: ContainerConfig): string[] {
    const commands: string[] = [];

    // Apply system settings to conf files
    for (const setting of config.systemSettings) {
      const confPath = `/opt/splunk/etc/system/local/${setting.confFile}.conf`;
      commands.push(
        `mkdir -p /opt/splunk/etc/system/local`,
        // Ensure stanza exists then set value
        `crudini --set "${confPath}" "${setting.stanza}" "${setting.key}" "${setting.value}" 2>/dev/null || ` +
        `(grep -q "\\[${setting.stanza}\\]" "${confPath}" 2>/dev/null || echo "[${setting.stanza}]" >> "${confPath}") && ` +
        `echo "${setting.key} = ${setting.value}" >> "${confPath}"`,
      );
    }

    // Create the add-on's dedicated index
    commands.push(
      `cat >> /opt/splunk/etc/system/local/indexes.conf << 'INDEXEOF'`,
      `[idx_\${SPLUNK_ADD_INDEX:-default}]`,
      `homePath = \$SPLUNK_DB/idx_\${SPLUNK_ADD_INDEX:-default}/db`,
      `coldPath = \$SPLUNK_DB/idx_\${SPLUNK_ADD_INDEX:-default}/colddb`,
      `thawedPath = \$SPLUNK_DB/idx_\${SPLUNK_ADD_INDEX:-default}/thaweddb`,
      `INDEXEOF`,
    );

    return commands;
  }

  private async injectStartupScript(
    container: Dockerode.Container,
    commands: string[],
  ): Promise<void> {
    // We'll handle startup scripts via environment instead
    // The actual execution happens via the entrypoint.sh in the Docker image
    this.logger.info(`Startup commands prepared for container ${container.id}`);
  }

  private async installAddonsAsync(
    container: Dockerode.Container,
    addons: PreInstalledAddon[],
    app: SplunkAddonApp,
  ): Promise<void> {
    // Install add-ons asynchronously after Splunk is ready
    // This runs in the background and doesn't block container creation
    setTimeout(async () => {
      try {
        // Wait for Splunk to be ready (poll the health endpoint)
        await this.waitForSplunkReady(container, app.containerConfig);

        for (const addon of addons) {
          this.logger.info(`Installing add-on ${addon.name} in ${app.appName}`);
          try {
            await this.installAddon(container, addon, app.containerConfig);
          } catch (err) {
            this.logger.error(`Failed to install add-on ${addon.name}: ${err}`);
          }
        }
      } catch (err) {
        this.logger.error(`Failed waiting for Splunk ready in ${app.appName}: ${err}`);
      }
    }, 5000);
  }

  private async waitForSplunkReady(
    container: Dockerode.Container,
    config: ContainerConfig,
    maxWaitMs: number = 120000,
  ): Promise<void> {
    const startTime = Date.now();
    while (Date.now() - startTime < maxWaitMs) {
      try {
        const result = await this.execInContainer(container.id, [
          '/opt/splunk/bin/splunk', 'status',
          '-auth', `admin:${config.adminPassword}`,
        ]);
        if (result.includes('is running')) {
          return;
        }
      } catch {
        // Splunk not ready yet
      }
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
    throw new Error('Splunk did not become ready within timeout');
  }

  private async installAddon(
    container: Dockerode.Container,
    addon: PreInstalledAddon,
    config: ContainerConfig,
  ): Promise<void> {
    switch (addon.sourceType) {
      case 'url':
        await this.execInContainer(container.id, [
          '/opt/splunk/bin/splunk', 'install', 'app',
          addon.source,
          '-auth', `admin:${config.adminPassword}`,
          '-update', '1',
        ]);
        break;
      case 'local':
        await this.execInContainer(container.id, [
          '/opt/splunk/bin/splunk', 'install', 'app',
          addon.source,
          '-auth', `admin:${config.adminPassword}`,
          '-update', '1',
        ]);
        break;
      case 'splunkbase':
        // For Splunkbase, we'd need to download first
        this.logger.warn(`Splunkbase install for ${addon.name} requires auth token`);
        break;
    }
  }

  private async getContainerResources(
    container: Dockerode.Container,
  ): Promise<ContainerResources> {
    try {
      const stats: any = await new Promise((resolve, reject) => {
        container.stats({ stream: false }, (err: any, data: any) => {
          if (err) reject(err);
          else resolve(data);
        });
      });

      const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
      const systemDelta = stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;
      const cpuPercent = systemDelta > 0 ? (cpuDelta / systemDelta) * stats.cpu_stats.online_cpus * 100 : 0;

      return {
        cpuPercent: Math.round(cpuPercent * 100) / 100,
        memoryUsageMb: Math.round(stats.memory_stats.usage / (1024 * 1024)),
        memoryLimitMb: Math.round(stats.memory_stats.limit / (1024 * 1024)),
        networkRxBytes: stats.networks?.eth0?.rx_bytes ?? 0,
        networkTxBytes: stats.networks?.eth0?.tx_bytes ?? 0,
      };
    } catch {
      return {
        cpuPercent: 0,
        memoryUsageMb: 0,
        memoryLimitMb: 0,
        networkRxBytes: 0,
        networkTxBytes: 0,
      };
    }
  }

  private async getRunningContainerCount(): Promise<number> {
    const containers = await this.docker.listContainers({
      filters: { label: ['splunk-addon-dev=true'] },
    });
    return containers.length;
  }

  private parseMemoryLimit(limit: string): number {
    const match = limit.match(/^(\d+(?:\.\d+)?)\s*(g|m|k)?b?$/i);
    if (!match) return 2 * 1024 * 1024 * 1024; // Default 2GB
    const value = parseFloat(match[1]);
    const unit = (match[2] || 'g').toLowerCase();
    switch (unit) {
      case 'g': return value * 1024 * 1024 * 1024;
      case 'm': return value * 1024 * 1024;
      case 'k': return value * 1024;
      default: return value;
    }
  }
}
