import { Router } from 'express';
import { Logger } from 'winston';
import type { SplunkInstanceService } from './services/SplunkInstanceService';
import type { DebugService } from './services/DebugService';
import type { GitHubService } from './services/GitHubService';
import type { UCCService } from './services/UCCService';
import type { TemplateService } from './services/TemplateService';
import type {
  CreateAppRequest,
  ContainerActionRequest,
  BuildRequest,
  DebugStartRequest,
  DebugControlRequest,
  GitCommitRequest,
  GitPushRequest,
  GitPullRequest,
  CreateFromTemplateRequest,
  TemplateCategory,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';

export interface RouterOptions {
  instanceService: SplunkInstanceService;
  uccService: UCCService;
  debugService: DebugService;
  githubService: GitHubService;
  templateService: TemplateService;
  logger: Logger;
}

/**
 * Creates the Express router for the Splunk Add-on Dev Studio backend API.
 *
 * API routes:
 *   POST   /apps              - Create a new add-on app
 *   GET    /apps              - List all apps
 *   GET    /apps/:id          - Get app details
 *   PUT    /apps/:id          - Update app
 *   DELETE /apps/:id          - Delete app
 *   POST   /apps/:id/container  - Container action (start/stop/restart/rebuild)
 *   GET    /apps/:id/container  - Get container status
 *   GET    /apps/:id/logs       - Get container logs
 *   POST   /apps/:id/build     - Build the add-on
 *   GET    /apps/:id/files      - Get file tree
 *   GET    /apps/:id/files/*    - Get file content
 *   PUT    /apps/:id/files/*    - Save file content
 *   POST   /apps/:id/files/*    - Create file
 *   DELETE /apps/:id/files/*    - Delete file
 *   POST   /debug/start       - Start debug session
 *   POST   /debug/control     - Control debug session
 *   GET    /debug/:sessionId  - Get debug session
 *   DELETE /debug/:sessionId  - Stop debug session
 *   GET    /debug/:sessionId/events - SSE stream of debug events
 *   GET    /apps/:id/git/status - Get git status
 *   POST   /apps/:id/git/commit - Commit changes
 *   POST   /apps/:id/git/push   - Push to remote
 *   POST   /apps/:id/git/pull   - Pull from remote
 *   POST   /apps/:id/ucc/validate  - Validate globalConfig.json
 *   POST   /apps/:id/ucc/package   - Create distributable .tar.gz/.spl
 *   GET    /ucc/status              - Check UCC framework installation
 *   POST   /ucc/install             - Install/upgrade UCC framework
 */
export function createRouter(options: RouterOptions): Router {
  const { instanceService, uccService, debugService, githubService, templateService, logger } = options;
  const router = Router();

  // ─── Middleware ──────────────────────────────────────────────────

  router.use((req, _res, next) => {
    logger.info(`${req.method} ${req.path}`);
    next();
  });

  // ─── App CRUD ───────────────────────────────────────────────────

  router.post('/apps', async (req, res) => {
    try {
      const request: CreateAppRequest = req.body;
      const result = await instanceService.createApp(request);
      res.status(201).json(result);
    } catch (err: any) {
      logger.error(`Failed to create app: ${err.message}`);
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/apps', async (_req, res) => {
    try {
      const apps = await instanceService.listApps();
      res.json(apps);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  router.get('/apps/:id', async (req, res) => {
    try {
      const app = await instanceService.getApp(req.params.id);
      res.json(app);
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  router.put('/apps/:id', async (req, res) => {
    try {
      const app = await instanceService.updateApp(req.params.id, req.body);
      res.json(app);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.delete('/apps/:id', async (req, res) => {
    try {
      await instanceService.deleteApp(req.params.id);
      res.status(204).end();
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  // ─── Container Management ──────────────────────────────────────

  router.post('/apps/:id/container', async (req, res) => {
    try {
      const request: ContainerActionRequest = {
        appId: req.params.id,
        action: req.body.action,
      };
      const status = await instanceService.containerAction(request);
      res.json(status);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/apps/:id/container', async (req, res) => {
    try {
      const status = await instanceService.getContainerStatus(req.params.id);
      res.json(status);
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  router.get('/apps/:id/logs', async (req, res) => {
    try {
      const lines = parseInt(req.query.lines as string) || 100;
      const logs = await instanceService.getContainerLogs(req.params.id, lines);
      res.json({ logs });
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  // ─── Build ─────────────────────────────────────────────────────

  router.post('/apps/:id/build', async (req, res) => {
    try {
      const request: BuildRequest = {
        appId: req.params.id,
        uccBuild: req.body.uccBuild ?? true,
        installAfterBuild: req.body.installAfterBuild ?? true,
      };
      const result = await instanceService.buildAddon(request);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // ─── File System / Editor ──────────────────────────────────────

  router.get('/apps/:id/files', async (req, res) => {
    try {
      const tree = await instanceService.getFileTree(req.params.id);
      res.json(tree);
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  router.get('/apps/:id/files/*', async (req, res) => {
    try {
      const filePath = (req.params as Record<string, string>)[0];
      const content = await instanceService.getFileContent(req.params.id, filePath);
      res.json(content);
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  router.put('/apps/:id/files/*', async (req, res) => {
    try {
      const filePath = (req.params as Record<string, string>)[0];
      await instanceService.saveFile(req.params.id, filePath, req.body.content);
      res.status(204).end();
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/apps/:id/files/*', async (req, res) => {
    try {
      const filePath = (req.params as Record<string, string>)[0];
      await instanceService.createFile(req.params.id, filePath, req.body.content);
      res.status(201).end();
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.delete('/apps/:id/files/*', async (req, res) => {
    try {
      const filePath = (req.params as Record<string, string>)[0];
      await instanceService.deleteFile(req.params.id, filePath);
      res.status(204).end();
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  // ─── Debug ─────────────────────────────────────────────────────

  router.post('/debug/start', async (req, res) => {
    try {
      const request: DebugStartRequest = req.body;
      const app = await instanceService.getApp(request.appId);
      if (!app.containerId) {
        throw new Error('App container is not running');
      }
      const session = await debugService.startSession(request, app.containerId);
      res.status(201).json(session);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/debug/control', async (req, res) => {
    try {
      const request: DebugControlRequest = req.body;
      await debugService.controlSession(request);
      res.status(204).end();
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.get('/debug/:sessionId', async (req, res) => {
    try {
      const session = debugService.getSession(req.params.sessionId);
      if (!session) {
        res.status(404).json({ error: 'Debug session not found' });
        return;
      }
      res.json(session);
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  router.delete('/debug/:sessionId', async (req, res) => {
    try {
      await debugService.stopSession(req.params.sessionId);
      res.status(204).end();
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  /**
   * Server-Sent Events (SSE) endpoint for real-time debug events.
   * The frontend connects to this to receive breakpoint hits, output, etc.
   */
  router.get('/debug/:sessionId/events', (req, res) => {
    const sessionId = req.params.sessionId;
    const session = debugService.getSession(sessionId);

    if (!session) {
      res.status(404).json({ error: 'Debug session not found' });
      return;
    }

    // Set up SSE headers
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });

    // Send initial state
    res.write(`data: ${JSON.stringify({ type: 'connected', sessionId })}\n\n`);

    // Subscribe to debug events
    const unsubscribe = debugService.onEvent(sessionId, (event) => {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    });

    // Clean up on client disconnect
    req.on('close', () => {
      unsubscribe();
    });
  });

  // ─── Git / GitHub ──────────────────────────────────────────────

  router.get('/apps/:id/git/status', async (req, res) => {
    try {
      const app = await instanceService.getApp(req.params.id);
      const status = await githubService.getGitStatus(app.workspacePath);
      res.json(status);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/apps/:id/git/commit', async (req, res) => {
    try {
      const app = await instanceService.getApp(req.params.id);
      const request: GitCommitRequest = {
        appId: req.params.id,
        message: req.body.message,
        files: req.body.files,
      };
      await githubService.commit(app.workspacePath, request);
      res.status(204).end();
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/apps/:id/git/push', async (req, res) => {
    try {
      const app = await instanceService.getApp(req.params.id);
      const request: GitPushRequest = {
        appId: req.params.id,
        branch: req.body.branch,
        force: req.body.force,
      };
      await githubService.push(app.workspacePath, request);
      res.status(204).end();
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post('/apps/:id/git/pull', async (req, res) => {
    try {
      const app = await instanceService.getApp(req.params.id);
      const request: GitPullRequest = {
        appId: req.params.id,
        branch: req.body.branch,
      };
      await githubService.pull(app.workspacePath, request);
      res.status(204).end();
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  // ─── UCC Framework ───────────────────────────────────────────

  /**
   * Validate an app's globalConfig.json against the UCC schema.
   * Uses the Python wrapper which can call the framework's own validator
   * if installed, or falls back to structural validation.
   */
  router.post('/apps/:id/ucc/validate', async (req, res) => {
    try {
      const app = await instanceService.getApp(req.params.id);
      const result = await uccService.validateConfig(app);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  /**
   * Package a built add-on into a distributable .tar.gz / .spl archive.
   */
  router.post('/apps/:id/ucc/package', async (req, res) => {
    try {
      const app = await instanceService.getApp(req.params.id);
      const result = await uccService.packageAddon(app, req.body.outputPath);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err.message });
    }
  });

  /**
   * Check whether the UCC framework Python package is installed.
   */
  router.get('/ucc/status', async (_req, res) => {
    try {
      const version = await uccService.ensureUCCInstalled(false);
      res.json({
        installed: version !== null,
        version: version || undefined,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  /**
   * Install or upgrade the UCC framework Python package.
   */
  router.post('/ucc/install', async (_req, res) => {
    try {
      const version = await uccService.ensureUCCInstalled(true);
      if (version) {
        res.json({ installed: true, version });
      } else {
        res.status(500).json({
          error: 'Failed to install UCC framework',
          installed: false,
        });
      }
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // ─── Templates ───────────────────────────────────────────────

  /**
   * List all available templates, optionally filtered by category.
   */
  router.get('/templates', (_req, res) => {
    try {
      const category = _req.query.category as TemplateCategory | undefined;
      const templates = category
        ? templateService.getTemplatesByCategory(category)
        : templateService.listTemplates();
      res.json(templates);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  /**
   * Get a specific template by ID.
   */
  router.get('/templates/:id', (req, res) => {
    try {
      const template = templateService.getTemplate(req.params.id);
      if (!template) {
        res.status(404).json({ error: 'Template not found' });
        return;
      }
      res.json(template);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  /**
   * Create a new app from a template.
   */
  router.post('/templates/:id/create', async (req, res) => {
    try {
      const request: CreateFromTemplateRequest = {
        templateId: req.params.id,
        overrides: req.body,
      };
      const createRequest = templateService.applyTemplate(
        request.templateId,
        request.overrides,
      );
      const result = await instanceService.createApp(createRequest);
      res.status(201).json(result);
    } catch (err: any) {
      logger.error(`Failed to create app from template: ${err.message}`);
      res.status(400).json({ error: err.message });
    }
  });

  // ─── Real-time Log Streaming ────────────────────────────────────

  /**
   * Server-Sent Events (SSE) endpoint for real-time container logs.
   * The frontend connects to this for live log streaming.
   */
  router.get('/apps/:id/logs/stream', async (req, res) => {
    const appId = req.params.id;

    try {
      const app = await instanceService.getApp(appId);
      if (!app.containerId) {
        res.status(400).json({ error: 'Container not running' });
        return;
      }

      // Set up SSE headers
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      });

      // Send initial message
      res.write(`data: ${JSON.stringify({ type: 'connected', appId })}\n\n`);

      // Stream logs using polling (every 2 seconds)
      let lastLineCount = 0;
      const pollInterval = setInterval(async () => {
        try {
          const logs = await instanceService.getContainerLogs(appId, 100);
          if (logs.length > lastLineCount) {
            const newLines = logs.slice(lastLineCount);
            for (const line of newLines) {
              res.write(`data: ${JSON.stringify({ type: 'log', line })}\n\n`);
            }
            lastLineCount = logs.length;
          }
        } catch {
          // Container may have stopped
          res.write(`data: ${JSON.stringify({ type: 'error', message: 'Container stopped' })}\n\n`);
          clearInterval(pollInterval);
        }
      }, 2000);

      // Clean up on client disconnect
      req.on('close', () => {
        clearInterval(pollInterval);
      });
    } catch (err: any) {
      res.status(404).json({ error: err.message });
    }
  });

  // ─── Health ────────────────────────────────────────────────────

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', plugin: 'splunk-addon-dev' });
  });

  return router;
}
