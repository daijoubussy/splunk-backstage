import {
  coreServices,
  createBackendPlugin,
} from '@backstage/backend-plugin-api';
import { createRouter } from './router';
import { DockerService } from './services/DockerService';
import { UCCService } from './services/UCCService';
import { GitHubService } from './services/GitHubService';
import { DebugService } from './services/DebugService';
import { SplunkInstanceService } from './services/SplunkInstanceService';
import { TemplateService } from './services/TemplateService';

/**
 * Backstage backend plugin for the Splunk Add-on Dev Studio.
 *
 * This plugin provides:
 * - Full lifecycle management of Splunk add-on apps
 * - Docker container provisioning for isolated Splunk Enterprise instances
 * - UCC framework scaffolding and build pipeline
 * - GitHub integration (repo creation, git operations)
 * - Python debugging via debugpy/DAP
 * - File system access for the built-in code editor
 */
export const splunkAddonDevPlugin = createBackendPlugin({
  pluginId: 'splunk-addon-dev',
  register(env) {
    env.registerInit({
      deps: {
        httpRouter: coreServices.httpRouter,
        logger: coreServices.logger,
        config: coreServices.rootConfig,
      },
      async init({ httpRouter, logger, config }) {
        // ─── Read configuration ────────────────────────────────────

        const pluginConfig = config.getOptionalConfig('splunkAddonDev');

        const dockerConfig = {
          image: pluginConfig?.getOptionalString('docker.image') ?? 'splunk/splunk:latest',
          dindImage: pluginConfig?.getOptionalString('docker.dindImage') ?? 'splunk-addon-dev/dind-splunk:latest',
          network: pluginConfig?.getOptionalString('docker.network') ?? 'splunk-addon-dev',
          maxInstances: pluginConfig?.getOptionalNumber('docker.maxInstances') ?? 10,
          memoryLimit: pluginConfig?.getOptionalString('docker.resources.memoryLimit') ?? '2g',
          cpuLimit: pluginConfig?.getOptionalString('docker.resources.cpuLimit') ?? '2.0',
          webPortStart: pluginConfig?.getOptionalNumber('docker.webPortStart') ?? 8100,
          mgmtPortStart: pluginConfig?.getOptionalNumber('docker.mgmtPortStart') ?? 8190,
          hecPortStart: pluginConfig?.getOptionalNumber('docker.hecPortStart') ?? 8290,
          dockerApiPortStart: pluginConfig?.getOptionalNumber('docker.dockerApiPortStart') ?? 2375,
          defaultPassword: pluginConfig?.getOptionalString('docker.defaultAdminPassword') ?? 'changeme123',
        };

        const workspacePath = pluginConfig?.getOptionalString('workspacePath')
          ?? '/var/splunk-addon-dev/workspace';

        const githubToken = pluginConfig?.getOptionalString('github.token') ?? '';
        const githubOwner = pluginConfig?.getOptionalString('github.defaultOwner') ?? '';

        const uccVersion = pluginConfig?.getOptionalString('ucc.version') ?? '5.35.0';
        const pythonVersion = pluginConfig?.getOptionalString('ucc.pythonVersion') ?? '3.9';

        const debugPortStart = pluginConfig?.getOptionalNumber('debug.debugPortStart') ?? 5678;
        const maxDebugSessions = pluginConfig?.getOptionalNumber('debug.maxDebugSessions') ?? 5;

        // ─── Initialize services ───────────────────────────────────

        const winstonLogger = logger as any;

        const dockerService = new DockerService({
          image: dockerConfig.image,
          dindImage: dockerConfig.dindImage,
          network: dockerConfig.network,
          maxInstances: dockerConfig.maxInstances,
          defaultResources: {
            memoryLimit: dockerConfig.memoryLimit,
            cpuLimit: dockerConfig.cpuLimit,
          },
          dockerApiPortStart: dockerConfig.dockerApiPortStart,
          logger: winstonLogger,
        });

        const uccService = new UCCService({
          workspacePath,
          uccVersion,
          pythonVersion,
          logger: winstonLogger,
        });

        const githubService = new GitHubService({
          token: githubToken,
          defaultOwner: githubOwner,
          logger: winstonLogger,
        });

        const debugService = new DebugService({
          dockerService,
          debugPortStart,
          maxSessions: maxDebugSessions,
          logger: winstonLogger,
        });

        const instanceService = new SplunkInstanceService({
          dockerService,
          uccService,
          githubService,
          workspacePath,
          webPortStart: dockerConfig.webPortStart,
          mgmtPortStart: dockerConfig.mgmtPortStart,
          hecPortStart: dockerConfig.hecPortStart,
          defaultSplunkImage: dockerConfig.image,
          defaultAdminPassword: dockerConfig.defaultPassword,
          defaultMemoryLimit: dockerConfig.memoryLimit,
          defaultCpuLimit: dockerConfig.cpuLimit,
          logger: winstonLogger,
        });

        const templateService = new TemplateService({
          logger: winstonLogger,
        });

        // Initialize service (load persisted state)
        await instanceService.initialize();

        // ─── Register routes ────────────────────────────────────────

        // Check UCC framework status on startup
        const uccInstalled = await uccService.ensureUCCInstalled(false);
        if (uccInstalled) {
          logger.info(`UCC framework v${uccInstalled} available — native builds enabled`);
        } else {
          logger.warn(
            'UCC framework not installed — builds will use manual fallback. ' +
            'Install via POST /ucc/install or: pip install splunk-add-on-ucc-framework',
          );
        }

        const router = createRouter({
          instanceService,
          uccService,
          debugService,
          githubService,
          templateService,
          logger: winstonLogger,
        });

        httpRouter.use(router);
        httpRouter.addAuthPolicy({
          path: '/health',
          allow: 'unauthenticated',
        });

        logger.info('Splunk Add-on Dev Studio backend plugin initialized');
      },
    });
  },
});
