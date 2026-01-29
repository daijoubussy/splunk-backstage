import { Logger } from 'winston';
import type {
  CreateAppRequest,
  ModularInputConfig,
  AlertActionConfig,
  SearchCommandConfig,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';

/**
 * A predefined template for quickly scaffolding common Splunk add-on types.
 */
export interface AppTemplate {
  id: string;
  name: string;
  description: string;
  category: 'data-collection' | 'alerting' | 'enrichment' | 'visualization' | 'infrastructure';
  icon?: string;
  /** Default configuration for the app */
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
    /** Dependencies to add to requirements.txt */
    pythonDependencies?: string[];
  };
}

/**
 * Built-in templates for common Splunk add-on patterns.
 */
const BUILT_IN_TEMPLATES: AppTemplate[] = [
  // ─── Data Collection Templates ──────────────────────────────────────────
  {
    id: 'rest-api-collector',
    name: 'REST API Collector',
    description: 'Collects data from REST APIs with authentication, pagination, and checkpointing.',
    category: 'data-collection',
    defaults: {
      components: {
        modularInputs: [
          {
            name: 'rest_api_input',
            title: 'REST API Input',
            description: 'Collects data from a REST API endpoint',
            inputType: 'modular',
            parameters: [
              { name: 'api_url', title: 'API URL', description: 'Base URL of the API', type: 'text', required: true },
              { name: 'api_key', title: 'API Key', description: 'API authentication key', type: 'password', required: false },
              { name: 'endpoint', title: 'Endpoint', description: 'API endpoint path', type: 'text', required: true, defaultValue: '/v1/data' },
              { name: 'page_size', title: 'Page Size', description: 'Number of records per request', type: 'text', required: false, defaultValue: '100' },
            ],
          },
        ],
        alertActions: [],
        searchCommands: [],
      },
      pythonDependencies: ['requests>=2.28.0', 'urllib3>=1.26.0'],
    },
  },
  {
    id: 'database-collector',
    name: 'Database Collector',
    description: 'Collects data from SQL databases (MySQL, PostgreSQL, MSSQL, Oracle).',
    category: 'data-collection',
    defaults: {
      components: {
        modularInputs: [
          {
            name: 'database_input',
            title: 'Database Input',
            description: 'Polls a SQL database for new records',
            inputType: 'modular',
            parameters: [
              { name: 'db_type', title: 'Database Type', description: 'Type of database', type: 'dropdown', required: true, options: [{ label: 'MySQL', value: 'mysql' }, { label: 'PostgreSQL', value: 'postgresql' }, { label: 'MSSQL', value: 'mssql' }] },
              { name: 'host', title: 'Host', description: 'Database server hostname', type: 'text', required: true },
              { name: 'port', title: 'Port', description: 'Database server port', type: 'text', required: true, defaultValue: '3306' },
              { name: 'database', title: 'Database', description: 'Database name', type: 'text', required: true },
              { name: 'query', title: 'SQL Query', description: 'SELECT query to execute', type: 'text', required: true },
              { name: 'checkpoint_column', title: 'Checkpoint Column', description: 'Column to use for incremental collection', type: 'text', required: false },
            ],
          },
        ],
        alertActions: [],
        searchCommands: [],
      },
      pythonDependencies: ['sqlalchemy>=2.0.0', 'pymysql>=1.0.0', 'psycopg2-binary>=2.9.0'],
    },
  },
  {
    id: 'cloud-metrics-collector',
    name: 'Cloud Metrics Collector',
    description: 'Collects metrics from cloud providers (AWS CloudWatch, Azure Monitor, GCP).',
    category: 'data-collection',
    defaults: {
      components: {
        modularInputs: [
          {
            name: 'cloud_metrics_input',
            title: 'Cloud Metrics Input',
            description: 'Collects metrics from cloud provider APIs',
            inputType: 'modular',
            parameters: [
              { name: 'cloud_provider', title: 'Cloud Provider', description: 'Cloud platform', type: 'dropdown', required: true, options: [{ label: 'AWS', value: 'aws' }, { label: 'Azure', value: 'azure' }, { label: 'GCP', value: 'gcp' }] },
              { name: 'region', title: 'Region', description: 'Cloud region', type: 'text', required: true },
              { name: 'namespace', title: 'Metric Namespace', description: 'Metric namespace to collect', type: 'text', required: true },
              { name: 'metric_names', title: 'Metric Names', description: 'Comma-separated list of metrics', type: 'text', required: true },
            ],
          },
        ],
        alertActions: [],
        searchCommands: [],
      },
      pythonDependencies: ['boto3>=1.28.0', 'azure-monitor-query>=1.0.0', 'google-cloud-monitoring>=2.0.0'],
    },
  },
  {
    id: 'syslog-receiver',
    name: 'Syslog Receiver',
    description: 'Receives syslog messages over UDP/TCP with parsing and enrichment.',
    category: 'data-collection',
    defaults: {
      components: {
        modularInputs: [
          {
            name: 'syslog_input',
            title: 'Syslog Input',
            description: 'Listens for syslog messages',
            inputType: 'modular',
            parameters: [
              { name: 'protocol', title: 'Protocol', description: 'Transport protocol', type: 'dropdown', required: true, options: [{ label: 'UDP', value: 'udp' }, { label: 'TCP', value: 'tcp' }, { label: 'TLS', value: 'tls' }], defaultValue: 'udp' },
              { name: 'port', title: 'Port', description: 'Listen port', type: 'text', required: true, defaultValue: '514' },
              { name: 'parse_rfc', title: 'RFC Format', description: 'Syslog RFC format', type: 'dropdown', required: true, options: [{ label: 'RFC 3164', value: 'rfc3164' }, { label: 'RFC 5424', value: 'rfc5424' }], defaultValue: 'rfc5424' },
            ],
          },
        ],
        alertActions: [],
        searchCommands: [],
      },
      pythonDependencies: ['syslog-rfc5424-parser>=0.3.0'],
    },
  },

  // ─── Alerting Templates ─────────────────────────────────────────────────
  {
    id: 'webhook-alert',
    name: 'Webhook Alert Action',
    description: 'Sends alert data to webhooks (Slack, Teams, PagerDuty, custom).',
    category: 'alerting',
    defaults: {
      components: {
        modularInputs: [],
        alertActions: [
          {
            name: 'send_to_webhook',
            label: 'Send to Webhook',
            description: 'Sends alert results to a configured webhook endpoint',
            parameters: [
              { name: 'webhook_url', title: 'Webhook URL', description: 'Target webhook URL', type: 'text', required: true },
              { name: 'http_method', title: 'HTTP Method', description: 'Request method', type: 'dropdown', required: true, options: [{ label: 'POST', value: 'POST' }, { label: 'PUT', value: 'PUT' }], defaultValue: 'POST' },
              { name: 'content_type', title: 'Content Type', description: 'Request content type', type: 'dropdown', required: true, options: [{ label: 'JSON', value: 'application/json' }, { label: 'Form', value: 'application/x-www-form-urlencoded' }], defaultValue: 'application/json' },
              { name: 'include_results', title: 'Include Results', description: 'Include search results in payload', type: 'checkbox', required: false, defaultValue: 'true' },
            ],
          },
        ],
        searchCommands: [],
      },
      pythonDependencies: ['requests>=2.28.0'],
    },
  },
  {
    id: 'ticketing-alert',
    name: 'Ticketing System Alert',
    description: 'Creates tickets in ServiceNow, Jira, or Zendesk from alert results.',
    category: 'alerting',
    defaults: {
      components: {
        modularInputs: [],
        alertActions: [
          {
            name: 'create_ticket',
            label: 'Create Ticket',
            description: 'Creates a ticket in the configured ticketing system',
            parameters: [
              { name: 'ticketing_system', title: 'Ticketing System', description: 'Target system', type: 'dropdown', required: true, options: [{ label: 'ServiceNow', value: 'servicenow' }, { label: 'Jira', value: 'jira' }, { label: 'Zendesk', value: 'zendesk' }] },
              { name: 'priority', title: 'Priority', description: 'Ticket priority', type: 'dropdown', required: true, options: [{ label: 'Critical', value: 'critical' }, { label: 'High', value: 'high' }, { label: 'Medium', value: 'medium' }, { label: 'Low', value: 'low' }], defaultValue: 'medium' },
              { name: 'assignee', title: 'Assignee', description: 'User or group to assign', type: 'text', required: false },
              { name: 'custom_fields', title: 'Custom Fields', description: 'JSON object of custom fields', type: 'text', required: false },
            ],
          },
        ],
        searchCommands: [],
      },
      pythonDependencies: ['requests>=2.28.0', 'jira>=3.0.0'],
    },
  },

  // ─── Enrichment Templates ───────────────────────────────────────────────
  {
    id: 'threat-intel-enrichment',
    name: 'Threat Intelligence Enrichment',
    description: 'Search commands for enriching events with threat intelligence data.',
    category: 'enrichment',
    defaults: {
      components: {
        modularInputs: [],
        alertActions: [],
        searchCommands: [
          {
            name: 'threatintel',
            description: 'Enriches IP addresses and domains with threat intelligence',
            commandType: 'streaming',
            arguments: [
              { name: 'field', description: 'Field containing the IOC to lookup', required: true },
              { name: 'sources', description: 'Comma-separated list of TI sources', required: false, defaultValue: 'all' },
              { name: 'timeout', description: 'Lookup timeout in seconds', required: false, defaultValue: '5' },
            ],
          },
        ],
      },
      pythonDependencies: ['requests>=2.28.0', 'dnspython>=2.0.0'],
    },
  },
  {
    id: 'geo-enrichment',
    name: 'Geolocation Enrichment',
    description: 'Search commands for adding geolocation data to IP addresses.',
    category: 'enrichment',
    defaults: {
      components: {
        modularInputs: [],
        alertActions: [],
        searchCommands: [
          {
            name: 'geoip',
            description: 'Adds geographic location data to IP addresses',
            commandType: 'streaming',
            arguments: [
              { name: 'field', description: 'Field containing IP address', required: true, defaultValue: 'src_ip' },
              { name: 'prefix', description: 'Prefix for output fields', required: false, defaultValue: 'geo_' },
              { name: 'include_asn', description: 'Include ASN information', required: false, defaultValue: 'true' },
            ],
          },
        ],
      },
      pythonDependencies: ['geoip2>=4.0.0', 'maxminddb>=2.0.0'],
    },
  },

  // ─── Infrastructure Templates ───────────────────────────────────────────
  {
    id: 'container-orchestration',
    name: 'Container Orchestration Add-on',
    description: 'Monitors Kubernetes/Docker containers with DinD support for testing.',
    category: 'infrastructure',
    defaults: {
      components: {
        modularInputs: [
          {
            name: 'kubernetes_input',
            title: 'Kubernetes Input',
            description: 'Collects events and metrics from Kubernetes clusters',
            inputType: 'modular',
            parameters: [
              { name: 'cluster_url', title: 'Cluster URL', description: 'Kubernetes API server URL', type: 'text', required: true },
              { name: 'namespace', title: 'Namespace', description: 'Namespace to monitor (blank for all)', type: 'text', required: false },
              { name: 'resource_types', title: 'Resource Types', description: 'Comma-separated resources to collect', type: 'text', required: true, defaultValue: 'pods,services,deployments,events' },
            ],
          },
        ],
        alertActions: [],
        searchCommands: [
          {
            name: 'k8slookup',
            description: 'Enriches events with Kubernetes resource metadata',
            commandType: 'streaming',
            arguments: [
              { name: 'pod', description: 'Pod name field', required: false },
              { name: 'namespace', description: 'Namespace field', required: false },
            ],
          },
        ],
      },
      containerConfig: {
        memoryLimit: '4g',
        cpuLimit: '2.0',
        enableDinD: true,
      },
      pythonDependencies: ['kubernetes>=28.0.0', 'docker>=6.0.0'],
    },
  },
];

/**
 * Service for managing and applying app templates.
 */
export class TemplateService {
  private logger: Logger;
  private templates: Map<string, AppTemplate> = new Map();

  constructor(options: { logger: Logger }) {
    this.logger = options.logger;

    // Load built-in templates
    for (const template of BUILT_IN_TEMPLATES) {
      this.templates.set(template.id, template);
    }

    this.logger.info(`Loaded ${this.templates.size} app templates`);
  }

  /**
   * Get all available templates.
   */
  listTemplates(): AppTemplate[] {
    return Array.from(this.templates.values());
  }

  /**
   * Get templates filtered by category.
   */
  getTemplatesByCategory(category: AppTemplate['category']): AppTemplate[] {
    return Array.from(this.templates.values()).filter(t => t.category === category);
  }

  /**
   * Get a specific template by ID.
   */
  getTemplate(templateId: string): AppTemplate | undefined {
    return this.templates.get(templateId);
  }

  /**
   * Apply a template to generate a CreateAppRequest.
   * Merges template defaults with user-provided overrides.
   */
  applyTemplate(
    templateId: string,
    overrides: Partial<CreateAppRequest>,
  ): CreateAppRequest {
    const template = this.templates.get(templateId);
    if (!template) {
      throw new Error(`Template not found: ${templateId}`);
    }

    const request: CreateAppRequest = {
      displayName: overrides.displayName || template.name,
      appName: overrides.appName || this.generateAppName(template.name),
      description: overrides.description || template.description,
      version: overrides.version || '1.0.0',
      author: overrides.author || '',
      createRepo: overrides.createRepo ?? false,
      repoOwner: overrides.repoOwner,
      containerConfig: {
        splunkImage: overrides.containerConfig?.splunkImage || 'splunk/splunk:latest',
        webPort: overrides.containerConfig?.webPort || 0,
        mgmtPort: overrides.containerConfig?.mgmtPort || 0,
        hecPort: overrides.containerConfig?.hecPort || 0,
        adminPassword: overrides.containerConfig?.adminPassword || 'changeme123',
        memoryLimit: overrides.containerConfig?.memoryLimit || template.defaults.containerConfig?.memoryLimit || '2g',
        cpuLimit: overrides.containerConfig?.cpuLimit || template.defaults.containerConfig?.cpuLimit || '2.0',
        preInstalledAddons: overrides.containerConfig?.preInstalledAddons || [],
        systemSettings: overrides.containerConfig?.systemSettings || [],
        environment: overrides.containerConfig?.environment || {},
        extraMounts: overrides.containerConfig?.extraMounts || [],
        enableDinD: overrides.containerConfig?.enableDinD ?? template.defaults.containerConfig?.enableDinD ?? false,
      },
      components: {
        modularInputs: overrides.components?.modularInputs || template.defaults.components.modularInputs,
        alertActions: overrides.components?.alertActions || template.defaults.components.alertActions,
        searchCommands: overrides.components?.searchCommands || template.defaults.components.searchCommands,
        restEndpoints: overrides.components?.restEndpoints || [],
      },
    };

    this.logger.info(`Applied template "${templateId}" to create request for "${request.appName}"`);
    return request;
  }

  /**
   * Get additional Python dependencies from a template.
   */
  getTemplateDependencies(templateId: string): string[] {
    const template = this.templates.get(templateId);
    return template?.defaults.pythonDependencies || [];
  }

  /**
   * Register a custom template.
   */
  registerTemplate(template: AppTemplate): void {
    if (this.templates.has(template.id)) {
      this.logger.warn(`Overwriting existing template: ${template.id}`);
    }
    this.templates.set(template.id, template);
    this.logger.info(`Registered template: ${template.id}`);
  }

  private generateAppName(name: string): string {
    return `TA-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`;
  }
}
