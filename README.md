# Splunk Add-on Dev Studio

A fully-featured Splunk add-on development environment powered by Backstage. Create, develop, debug, and package Splunk add-ons with Docker-in-Docker support for isolated testing.

## Quick Start

```bash
docker compose up -d
```

That's it! The API will be available at `http://localhost:7007`.

## Features

- **Template Gallery**: 8 pre-built templates for common add-on types (REST collectors, alert actions, custom commands)
- **UCC Framework Integration**: Full support for `ucc-gen init` scaffolding and build automation
- **Docker-in-Docker Support**: Each add-on gets its own isolated Splunk instance with full Docker capabilities
- **Live Debugging**: Attach debugpy/DAP debuggers to running Splunk instances
- **GitHub Integration**: Commit, push, and pull directly from the API
- **Real-time Logs**: SSE streaming of container logs and build output

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Docker Host                              │
│  ┌───────────────────────────────────────────────────────┐  │
│  │         Splunk Add-on Dev Studio (Port 7007)          │  │
│  │  ┌─────────────┬──────────────┬────────────────────┐  │  │
│  │  │ Template    │ Instance     │ Docker             │  │  │
│  │  │ Service     │ Service      │ Service            │  │  │
│  │  ├─────────────┼──────────────┼────────────────────┤  │  │
│  │  │ UCC         │ Debug        │ GitHub             │  │  │
│  │  │ Service     │ Service      │ Service            │  │  │
│  │  └─────────────┴──────────────┴────────────────────┘  │  │
│  └───────────────────────────────────────────────────────┘  │
│                              │                               │
│            Docker Socket Mount (/var/run/docker.sock)        │
│                              ▼                               │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────┐  │
│  │ Splunk Instance │  │ Splunk Instance │  │ ...         │  │
│  │ (DinD enabled)  │  │ (Standard)      │  │             │  │
│  │ Port: 8100+     │  │ Port: 8101+     │  │             │  │
│  └─────────────────┘  └─────────────────┘  └─────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `API_PORT` | `7007` | API server port |
| `LOG_LEVEL` | `info` | Log level (debug, info, warn, error) |
| `SPLUNK_IMAGE` | `splunk/splunk:latest` | Base Splunk Enterprise image |
| `SPLUNK_DIND_IMAGE` | `splunk-addon-dev-dind:latest` | DinD-enabled Splunk image |
| `SPLUNK_PASSWORD` | `changeme123` | Default Splunk admin password |
| `MAX_SPLUNK_INSTANCES` | `10` | Maximum concurrent Splunk instances |
| `SPLUNK_MEMORY_LIMIT` | `2g` | Memory limit per Splunk container |
| `SPLUNK_CPU_LIMIT` | `2.0` | CPU limit per Splunk container |
| `GITHUB_TOKEN` | (empty) | GitHub personal access token |
| `GITHUB_DEFAULT_OWNER` | (empty) | Default GitHub organization/user |

## API Endpoints

### Apps

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/splunk-addon-dev/apps` | List all apps |
| `GET` | `/api/splunk-addon-dev/apps/:id` | Get app details |
| `POST` | `/api/splunk-addon-dev/apps` | Create a new app |
| `PUT` | `/api/splunk-addon-dev/apps/:id` | Update app |
| `DELETE` | `/api/splunk-addon-dev/apps/:id` | Delete app |

### Templates

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/splunk-addon-dev/templates` | List all templates |
| `GET` | `/api/splunk-addon-dev/templates/:id` | Get template details |
| `POST` | `/api/splunk-addon-dev/templates/:id/create` | Create app from template |

### Container Management

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/splunk-addon-dev/apps/:id/container` | Start/stop/restart container |
| `GET` | `/api/splunk-addon-dev/apps/:id/container/status` | Get container status |
| `GET` | `/api/splunk-addon-dev/apps/:id/logs` | Get container logs |
| `GET` | `/api/splunk-addon-dev/apps/:id/logs/stream` | Stream logs via SSE |

### Build & Package

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/splunk-addon-dev/apps/:id/build` | Build add-on with UCC |
| `POST` | `/api/splunk-addon-dev/apps/:id/package` | Package as .tar.gz/.spl |
| `POST` | `/api/splunk-addon-dev/apps/:id/validate` | Validate globalConfig.json |

### Files

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/splunk-addon-dev/apps/:id/files` | Get file tree |
| `GET` | `/api/splunk-addon-dev/apps/:id/files/*` | Get file content |
| `PUT` | `/api/splunk-addon-dev/apps/:id/files` | Save file |
| `POST` | `/api/splunk-addon-dev/apps/:id/files` | Create file |
| `DELETE` | `/api/splunk-addon-dev/apps/:id/files/*` | Delete file |

### Debug

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/splunk-addon-dev/debug/start` | Start debug session |
| `POST` | `/api/splunk-addon-dev/debug/:id/control` | Step/continue/pause |
| `DELETE` | `/api/splunk-addon-dev/debug/:id` | Stop debug session |

### Git

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/splunk-addon-dev/apps/:id/git/status` | Get git status |
| `POST` | `/api/splunk-addon-dev/apps/:id/git/commit` | Commit changes |
| `POST` | `/api/splunk-addon-dev/apps/:id/git/push` | Push to remote |
| `POST` | `/api/splunk-addon-dev/apps/:id/git/pull` | Pull from remote |

### Health

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/api/splunk-addon-dev/health` | Health check |
| `GET` | `/api/splunk-addon-dev/ucc/status` | UCC framework status |

## Available Templates

### Data Collection
- **REST API Collector** - Collect data from REST APIs with authentication and pagination
- **Database Collector** - Connect to databases and collect data via SQL queries
- **Cloud Metrics Collector** - Collect metrics from cloud platforms (AWS, Azure, GCP)
- **Syslog Receiver** - Receive and parse syslog data

### Alert Actions
- **Webhook Alert Action** - Send alerts to external webhooks with customizable payloads
- **Ticketing System Alert** - Create tickets in JIRA, ServiceNow, or PagerDuty

### Custom Commands
- **Threat Intel Lookup** - Enrich events with threat intelligence data
- **Geo Enrichment** - Add geographic information based on IP addresses

### Visualization
- **Container Orchestration Dashboard** - Monitor Kubernetes/Docker environments

## Usage Examples

### Create an App from Template

```bash
curl -X POST http://localhost:7007/api/splunk-addon-dev/templates/rest-api-collector/create \
  -H "Content-Type: application/json" \
  -d '{
    "name": "my_rest_addon",
    "displayName": "My REST Add-on",
    "description": "Collects data from my REST API",
    "containerConfig": {
      "enableDinD": true
    }
  }'
```

### Start the Splunk Container

```bash
curl -X POST http://localhost:7007/api/splunk-addon-dev/apps/my_rest_addon/container \
  -H "Content-Type: application/json" \
  -d '{"action": "start"}'
```

### Build the Add-on

```bash
curl -X POST http://localhost:7007/api/splunk-addon-dev/apps/my_rest_addon/build \
  -H "Content-Type: application/json" \
  -d '{"hotReload": true}'
```

### Stream Container Logs

```bash
curl -N http://localhost:7007/api/splunk-addon-dev/apps/my_rest_addon/logs/stream
```

## Port Ranges

| Port Range | Purpose |
|------------|---------|
| `7007` | API Server |
| `8100-8109` | Splunk Web UI |
| `8190-8199` | Splunk Management |
| `8290-8299` | Splunk HEC (HTTP Event Collector) |
| `9678-9687` | Debug ports (debugpy) |

## Development

### Prerequisites

- Node.js 18+
- Python 3.9+ with pip
- Docker with compose v2

### Local Development

```bash
# Install dependencies
npm install --legacy-peer-deps

# Build all packages
npm run build

# Start the backend
npm start
```

### Project Structure

```
splunk-backstage/
├── docker/                    # Docker-in-Docker support files
│   ├── Dockerfile.dind-splunk
│   ├── entrypoint-dind.sh
│   └── supervisord-*.conf
├── packages/
│   └── backend/              # Standalone Express server
├── plugins/
│   ├── splunk-addon-dev/         # Frontend plugin (React)
│   ├── splunk-addon-dev-backend/ # Backend plugin (Express)
│   └── splunk-addon-dev-common/  # Shared types & API
├── docker-compose.yml
├── Dockerfile
└── app-config.production.yaml
```

## Troubleshooting

### Container won't start

Check Docker socket permissions:
```bash
ls -la /var/run/docker.sock
```

Ensure the user has access to the Docker socket.

### Build fails with UCC error

Verify UCC is installed:
```bash
curl http://localhost:7007/api/splunk-addon-dev/ucc/status
```

If not installed, the system will fall back to manual builds.

### Port conflicts

Change the port ranges in `.env`:
```bash
SPLUNK_WEB_PORT_START=8200
SPLUNK_MGMT_PORT_START=8290
SPLUNK_HEC_PORT_START=8390
```

## License

MIT
