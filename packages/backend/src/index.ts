/**
 * Standalone backend server for Splunk Add-on Dev Studio.
 *
 * This is a simplified Express server that runs the Splunk Add-on Dev plugin
 * without requiring the full Backstage framework.
 */

import express from 'express';
import cors from 'cors';
import { createLogger, format, transports } from 'winston';
import { createRouter } from '../../../plugins/splunk-addon-dev-backend/src/router';
import { DockerService } from '../../../plugins/splunk-addon-dev-backend/src/services/DockerService';
import { UCCService } from '../../../plugins/splunk-addon-dev-backend/src/services/UCCService';
import { GitHubService } from '../../../plugins/splunk-addon-dev-backend/src/services/GitHubService';
import { DebugService } from '../../../plugins/splunk-addon-dev-backend/src/services/DebugService';
import { SplunkInstanceService } from '../../../plugins/splunk-addon-dev-backend/src/services/SplunkInstanceService';
import { TemplateService } from '../../../plugins/splunk-addon-dev-backend/src/services/TemplateService';

// Create Winston logger
const logger = createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: format.combine(
    format.timestamp(),
    format.colorize(),
    format.printf(({ timestamp, level, message }) => {
      return `${timestamp} [${level}]: ${message}`;
    }),
  ),
  transports: [new transports.Console()],
});

async function main() {
  const app = express();

  // Middleware
  app.use(cors({
    origin: process.env.CORS_ORIGIN || '*',
    credentials: true,
  }));
  app.use(express.json({ limit: '50mb' }));

  // Configuration from environment
  const config = {
    docker: {
      image: process.env.SPLUNK_IMAGE || 'splunk/splunk:latest',
      dindImage: process.env.SPLUNK_DIND_IMAGE || 'splunk-addon-dev-dind:latest',
      network: process.env.DOCKER_NETWORK || 'splunk-addon-dev-network',
      maxInstances: parseInt(process.env.MAX_SPLUNK_INSTANCES || '10'),
      webPortStart: parseInt(process.env.SPLUNK_WEB_PORT_START || '8100'),
      mgmtPortStart: parseInt(process.env.SPLUNK_MGMT_PORT_START || '8190'),
      hecPortStart: parseInt(process.env.SPLUNK_HEC_PORT_START || '8290'),
      dockerApiPortStart: parseInt(process.env.DOCKER_API_PORT_START || '2375'),
      defaultPassword: process.env.SPLUNK_PASSWORD || 'changeme123',
      memoryLimit: process.env.SPLUNK_MEMORY_LIMIT || '2g',
      cpuLimit: process.env.SPLUNK_CPU_LIMIT || '2.0',
    },
    workspacePath: process.env.WORKSPACE_PATH || '/var/splunk-addon-dev/workspace',
    ucc: {
      version: process.env.UCC_VERSION || '5.35.0',
      pythonVersion: process.env.PYTHON_VERSION || '3.9',
    },
    github: {
      token: process.env.GITHUB_TOKEN || '',
      defaultOwner: process.env.GITHUB_DEFAULT_OWNER || '',
    },
    debug: {
      debugPortStart: parseInt(process.env.DEBUG_PORT_START || '5678'),
      maxDebugSessions: parseInt(process.env.MAX_DEBUG_SESSIONS || '5'),
    },
  };

  logger.info('Initializing Splunk Add-on Dev Studio...');
  logger.info(`Workspace path: ${config.workspacePath}`);
  logger.info(`Docker network: ${config.docker.network}`);

  // Initialize services
  const dockerService = new DockerService({
    image: config.docker.image,
    dindImage: config.docker.dindImage,
    network: config.docker.network,
    maxInstances: config.docker.maxInstances,
    defaultResources: {
      memoryLimit: config.docker.memoryLimit,
      cpuLimit: config.docker.cpuLimit,
    },
    dockerApiPortStart: config.docker.dockerApiPortStart,
    logger,
  });

  const uccService = new UCCService({
    workspacePath: config.workspacePath,
    uccVersion: config.ucc.version,
    pythonVersion: config.ucc.pythonVersion,
    logger,
  });

  const githubService = new GitHubService({
    token: config.github.token,
    defaultOwner: config.github.defaultOwner,
    logger,
  });

  const debugService = new DebugService({
    dockerService,
    maxSessions: config.debug.maxDebugSessions,
    debugPortStart: config.debug.debugPortStart,
    logger,
  });

  const instanceService = new SplunkInstanceService({
    dockerService,
    uccService,
    githubService,
    workspacePath: config.workspacePath,
    webPortStart: config.docker.webPortStart,
    mgmtPortStart: config.docker.mgmtPortStart,
    hecPortStart: config.docker.hecPortStart,
    defaultSplunkImage: config.docker.image,
    defaultAdminPassword: config.docker.defaultPassword,
    defaultMemoryLimit: config.docker.memoryLimit,
    defaultCpuLimit: config.docker.cpuLimit,
    logger,
  });

  const templateService = new TemplateService({
    logger,
  });

  // Initialize instance service (load persisted state)
  await instanceService.initialize();

  // Ensure Docker network exists
  await dockerService.ensureNetwork();

  // Check UCC framework status
  const uccInstalled = await uccService.ensureUCCInstalled(false);
  if (uccInstalled) {
    logger.info(`UCC framework v${uccInstalled} available`);
  } else {
    logger.warn('UCC framework not installed - builds will use manual fallback');
  }

  // Create and mount the API router
  const router = createRouter({
    instanceService,
    uccService,
    debugService,
    githubService,
    templateService,
    logger,
  });

  app.use('/api/splunk-addon-dev', router);

  // Root endpoint
  app.get('/', (_req, res) => {
    res.json({
      name: 'Splunk Add-on Dev Studio',
      version: '0.1.0',
      status: 'running',
      endpoints: {
        api: '/api/splunk-addon-dev',
        health: '/api/splunk-addon-dev/health',
        apps: '/api/splunk-addon-dev/apps',
        templates: '/api/splunk-addon-dev/templates',
      },
    });
  });

  // Start server
  const port = parseInt(process.env.PORT || '7007');
  const host = process.env.HOST || '0.0.0.0';

  app.listen(port, host, () => {
    logger.info(`Splunk Add-on Dev Studio running at http://${host}:${port}`);
    logger.info(`API available at http://${host}:${port}/api/splunk-addon-dev`);
  });
}

main().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
