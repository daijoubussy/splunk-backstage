/**
 * Step Definitions for Template Service
 *
 * Tests the TemplateService which manages pre-built add-on templates.
 * This service has no external dependencies, making it ideal for pure unit testing.
 */

import { loadFeature, defineFeature } from 'jest-cucumber';
import { TemplateService, AppTemplate } from '../../plugins/splunk-addon-dev-backend/src/services/TemplateService';
import type { CreateAppRequest } from '../../plugins/splunk-addon-dev-common/src/types';
import { createTestWorld, TestWorld } from '../support/world';

const feature = loadFeature('./tests/features/template-service.feature');

// Template category type based on actual service
type TemplateCategory = 'data-collection' | 'alerting' | 'enrichment' | 'visualization' | 'infrastructure';

defineFeature(feature, (test) => {
  let world: TestWorld;
  let templateService: TemplateService;
  let result: any;
  let error: Error | null;

  // Mock logger
  const mockLogger = {
    info: jest.fn(),
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    child: jest.fn().mockReturnThis(),
  };

  beforeEach(() => {
    world = createTestWorld();
    templateService = new TemplateService({ logger: mockLogger as any });
    result = null;
    error = null;
    jest.clearAllMocks();
  });

  // Background step
  const givenTemplateServiceInitialized = (given: Function) => {
    given('the template service is initialized', () => {
      // Already initialized in beforeEach
      expect(templateService).toBeDefined();
    });
  };

  // ============================================
  // Scenario: List all available templates
  // ============================================
  test('List all available templates', ({ given, when, then, and }) => {
    givenTemplateServiceInitialized(given);

    when('I request all templates', () => {
      result = templateService.listTemplates();
    });

    then(/^I should receive a list of (\d+) templates$/, (count: string) => {
      expect(result).toHaveLength(parseInt(count, 10));
    });

    and('each template should have an id, name, description, and category', () => {
      for (const template of result) {
        expect(template).toHaveProperty('id');
        expect(template).toHaveProperty('name');
        expect(template).toHaveProperty('description');
        expect(template).toHaveProperty('category');
        expect(typeof template.id).toBe('string');
        expect(typeof template.name).toBe('string');
      }
    });
  });

  // ============================================
  // Scenario: Filter templates by data collection category
  // ============================================
  test('Filter templates by data collection category', ({ given, when, then, and }) => {
    givenTemplateServiceInitialized(given);

    when('I request templates in the "data-collection" category', () => {
      result = templateService.getTemplatesByCategory('data-collection');
    });

    then('I should receive only data collection templates', () => {
      expect(result.length).toBeGreaterThan(0);
      for (const template of result) {
        expect(template.category).toBe('data-collection');
      }
    });

    and('the templates should include "REST API Collector"', () => {
      const names = result.map((t: AppTemplate) => t.name);
      expect(names).toContain('REST API Collector');
    });

    and('the templates should include "Database Collector"', () => {
      const names = result.map((t: AppTemplate) => t.name);
      expect(names).toContain('Database Collector');
    });
  });

  // ============================================
  // Scenario: Filter templates by alerting category
  // ============================================
  test('Filter templates by alerting category', ({ given, when, then, and }) => {
    givenTemplateServiceInitialized(given);

    when('I request templates in the "alerting" category', () => {
      result = templateService.getTemplatesByCategory('alerting');
    });

    then('I should receive only alerting templates', () => {
      expect(result.length).toBeGreaterThan(0);
      for (const template of result) {
        expect(template.category).toBe('alerting');
      }
    });

    and('the templates should include "Webhook Alert Action"', () => {
      const names = result.map((t: AppTemplate) => t.name);
      expect(names).toContain('Webhook Alert Action');
    });

    and('the templates should include "Ticketing System Alert"', () => {
      const names = result.map((t: AppTemplate) => t.name);
      expect(names).toContain('Ticketing System Alert');
    });
  });

  // ============================================
  // Scenario: Filter templates by enrichment category
  // ============================================
  test('Filter templates by enrichment category', ({ given, when, then, and }) => {
    givenTemplateServiceInitialized(given);

    when('I request templates in the "enrichment" category', () => {
      result = templateService.getTemplatesByCategory('enrichment');
    });

    then('I should receive only enrichment templates', () => {
      expect(result.length).toBeGreaterThan(0);
      for (const template of result) {
        expect(template.category).toBe('enrichment');
      }
    });

    and('the templates should include "Threat Intelligence Enrichment"', () => {
      const names = result.map((t: AppTemplate) => t.name);
      expect(names).toContain('Threat Intelligence Enrichment');
    });
  });

  // ============================================
  // Scenario: Filter templates by infrastructure category
  // ============================================
  test('Filter templates by infrastructure category', ({ given, when, then }) => {
    givenTemplateServiceInitialized(given);

    when('I request templates in the "infrastructure" category', () => {
      result = templateService.getTemplatesByCategory('infrastructure');
    });

    then('I should receive only infrastructure templates', () => {
      for (const template of result) {
        expect(template.category).toBe('infrastructure');
      }
    });
  });

  // ============================================
  // Scenario: Get a specific template by ID
  // ============================================
  test('Get a specific template by ID', ({ given, when, then, and }) => {
    givenTemplateServiceInitialized(given);

    when('I request the template with id "rest-api-collector"', () => {
      result = templateService.getTemplate('rest-api-collector');
    });

    then('I should receive the REST API Collector template', () => {
      expect(result).toBeDefined();
      expect(result.name).toBe('REST API Collector');
    });

    and('the template should have a defaults configuration', () => {
      expect(result.defaults).toBeDefined();
      expect(result.defaults.components).toBeDefined();
    });

    and('the template should have Python dependencies', () => {
      expect(result.defaults.pythonDependencies).toBeDefined();
      expect(Array.isArray(result.defaults.pythonDependencies)).toBe(true);
    });
  });

  // ============================================
  // Scenario: Request a non-existent template
  // ============================================
  test('Request a non-existent template', ({ given, when, then }) => {
    givenTemplateServiceInitialized(given);

    when('I request the template with id "non-existent-template"', () => {
      result = templateService.getTemplate('non-existent-template');
    });

    then('I should receive an undefined result', () => {
      expect(result).toBeUndefined();
    });
  });

  // ============================================
  // Scenario: Apply template with default configuration
  // ============================================
  test('Apply template with default configuration', ({ given, when, then, and }) => {
    givenTemplateServiceInitialized(given);

    when('I apply the template "rest-api-collector" with no overrides', () => {
      result = templateService.applyTemplate('rest-api-collector', {});
    });

    then('I should receive a create app request', () => {
      expect(result).toBeDefined();
      expect(result).toHaveProperty('displayName');
    });

    and("the request should have the template's default display name", () => {
      const template = templateService.getTemplate('rest-api-collector');
      expect(result.displayName).toBe(template?.name);
    });

    and("the request should have the template's default description", () => {
      const template = templateService.getTemplate('rest-api-collector');
      expect(result.description).toBe(template?.description);
    });
  });

  // ============================================
  // Scenario: Apply template with custom display name override
  // ============================================
  test('Apply template with custom display name override', ({ given, when, then, and }) => {
    givenTemplateServiceInitialized(given);

    when('I apply the template "rest-api-collector" with displayName "My Custom Add-on"', () => {
      result = templateService.applyTemplate('rest-api-collector', { displayName: 'My Custom Add-on' });
    });

    then('I should receive a create app request', () => {
      expect(result).toBeDefined();
    });

    and('the request displayName should be "My Custom Add-on"', () => {
      expect(result.displayName).toBe('My Custom Add-on');
    });

    and("the request should retain the template's default description", () => {
      const template = templateService.getTemplate('rest-api-collector');
      expect(result.description).toBe(template?.description);
    });
  });

  // ============================================
  // Scenario: Apply template with multiple overrides
  // ============================================
  test('Apply template with multiple overrides', ({ given, when, then, and }) => {
    givenTemplateServiceInitialized(given);

    when('I apply the template "database-collector" with overrides:', (table: any[]) => {
      const overrides: Partial<CreateAppRequest> = {};
      for (const row of table) {
        (overrides as any)[row.field] = row.value;
      }
      result = templateService.applyTemplate('database-collector', overrides);
    });

    then('I should receive a create app request', () => {
      expect(result).toBeDefined();
    });

    and('the request should reflect all provided overrides', () => {
      expect(result.displayName).toBe('My Database Add-on');
      expect(result.version).toBe('2.0.0');
      expect(result.author).toBe('Custom Author');
    });

    and('the request should have components from the template', () => {
      expect(result.components).toBeDefined();
      expect(result.components.modularInputs).toBeDefined();
    });
  });

  // ============================================
  // Scenario: Apply non-existent template
  // ============================================
  test('Apply non-existent template', ({ given, when, then }) => {
    givenTemplateServiceInitialized(given);

    when('I apply the template "non-existent-template" with no overrides', () => {
      try {
        result = templateService.applyTemplate('non-existent-template', {});
      } catch (e) {
        error = e as Error;
      }
    });

    then('I should receive an error indicating the template was not found', () => {
      expect(error).toBeDefined();
      expect(error?.message).toContain('not found');
    });
  });

  // ============================================
  // Scenario: Get dependencies for REST API template
  // ============================================
  test('Get dependencies for REST API template', ({ given, when, then, and }) => {
    givenTemplateServiceInitialized(given);

    when('I request dependencies for template "rest-api-collector"', () => {
      result = templateService.getTemplateDependencies('rest-api-collector');
    });

    then('I should receive a list of required Python packages', () => {
      expect(Array.isArray(result)).toBe(true);
    });

    and('the list should include requests package', () => {
      const hasRequests = result.some((dep: string) => dep.includes('requests'));
      expect(hasRequests).toBe(true);
    });
  });

  // ============================================
  // Scenario: Get dependencies for database template
  // ============================================
  test('Get dependencies for database template', ({ given, when, then, and }) => {
    givenTemplateServiceInitialized(given);

    when('I request dependencies for template "database-collector"', () => {
      result = templateService.getTemplateDependencies('database-collector');
    });

    then('I should receive a list of required Python packages', () => {
      expect(Array.isArray(result)).toBe(true);
    });

    and('the list should include database connector packages', () => {
      // Database collectors typically need sqlalchemy or similar
      expect(result.length).toBeGreaterThan(0);
      const hasSqlAlchemy = result.some((dep: string) => dep.includes('sqlalchemy'));
      expect(hasSqlAlchemy).toBe(true);
    });
  });

  // ============================================
  // Scenario: Register a new custom template
  // ============================================
  test('Register a new custom template', ({ given, when, then, and }) => {
    givenTemplateServiceInitialized(given);
    let customTemplate: AppTemplate;

    given('I have a custom template definition:', (table: any[]) => {
      customTemplate = {
        id: table.find((r) => r.field === 'id').value,
        name: table.find((r) => r.field === 'name').value,
        category: table.find((r) => r.field === 'category').value as TemplateCategory,
        description: table.find((r) => r.field === 'description').value,
        defaults: {
          components: {
            modularInputs: [],
            alertActions: [],
            searchCommands: [],
          },
          pythonDependencies: [],
        },
      };
    });

    when('I register the custom template', () => {
      templateService.registerTemplate(customTemplate);
    });

    then('the template should be available in the gallery', () => {
      const all = templateService.listTemplates();
      const found = all.find((t) => t.id === 'custom-siem-connector');
      expect(found).toBeDefined();
    });

    and('I should be able to retrieve it by id "custom-siem-connector"', () => {
      result = templateService.getTemplate('custom-siem-connector');
      expect(result).toBeDefined();
      expect(result.name).toBe('Custom SIEM Connector');
    });
  });

  // ============================================
  // Scenario: Attempt to register a template with duplicate ID
  // ============================================
  test('Attempt to register a template with duplicate ID', ({ given, when, then }) => {
    givenTemplateServiceInitialized(given);
    let originalTemplate: AppTemplate | undefined;

    given('a template with id "rest-api-collector" already exists', () => {
      originalTemplate = templateService.getTemplate('rest-api-collector');
      expect(originalTemplate).toBeDefined();
    });

    when('I attempt to register a template with id "rest-api-collector"', () => {
      const duplicate: AppTemplate = {
        id: 'rest-api-collector',
        name: 'Duplicate Template',
        category: 'data-collection',
        description: 'This is a duplicate',
        defaults: {
          components: {
            modularInputs: [],
            alertActions: [],
            searchCommands: [],
          },
        },
      };
      templateService.registerTemplate(duplicate);
    });

    then('the original template should be replaced', () => {
      result = templateService.getTemplate('rest-api-collector');
      expect(result.name).toBe('Duplicate Template');
    });
  });

  // ============================================
  // Scenario: Filter by invalid category
  // ============================================
  test('Filter by invalid category', ({ given, when, then }) => {
    givenTemplateServiceInitialized(given);

    when('I request templates in the "invalid-category" category', () => {
      result = templateService.getTemplatesByCategory('invalid-category' as TemplateCategory);
    });

    then('I should receive an empty list', () => {
      expect(result).toHaveLength(0);
    });
  });

  // ============================================
  // Scenario: Template preserves modular input configurations
  // ============================================
  test('Template preserves modular input configurations', ({ given, when, then }) => {
    givenTemplateServiceInitialized(given);

    given('the "rest-api-collector" template has predefined modular inputs', () => {
      const template = templateService.getTemplate('rest-api-collector');
      expect(template?.defaults.components.modularInputs.length).toBeGreaterThan(0);
    });

    when('I apply the template "rest-api-collector" with no overrides', () => {
      result = templateService.applyTemplate('rest-api-collector', {});
    });

    then('the resulting request should include the modular input configurations', () => {
      expect(result.components).toBeDefined();
      expect(result.components.modularInputs).toBeDefined();
      expect(result.components.modularInputs.length).toBeGreaterThan(0);
    });
  });

  // ============================================
  // Scenario: Template preserves alert action configurations
  // ============================================
  test('Template preserves alert action configurations', ({ given, when, then }) => {
    givenTemplateServiceInitialized(given);

    given('the "webhook-alert" template has predefined alert actions', () => {
      const template = templateService.getTemplate('webhook-alert');
      expect(template?.defaults.components.alertActions.length).toBeGreaterThan(0);
    });

    when('I apply the template "webhook-alert" with no overrides', () => {
      result = templateService.applyTemplate('webhook-alert', {});
    });

    then('the resulting request should include the alert action configurations', () => {
      expect(result.components).toBeDefined();
      expect(result.components.alertActions).toBeDefined();
      expect(result.components.alertActions.length).toBeGreaterThan(0);
    });
  });
});
