Feature: Template Service
  As a Splunk add-on developer
  I want to browse and use pre-built templates
  So that I can quickly scaffold new add-ons with best practices

  Background:
    Given the template service is initialized

  # User Story: Browse Available Templates
  # As a developer, I want to see all available templates so I can choose one
  Scenario: List all available templates
    When I request all templates
    Then I should receive a list of 9 templates
    And each template should have an id, name, description, and category

  Scenario: Filter templates by data collection category
    When I request templates in the "data-collection" category
    Then I should receive only data collection templates
    And the templates should include "REST API Collector"
    And the templates should include "Database Collector"

  Scenario: Filter templates by alerting category
    When I request templates in the "alerting" category
    Then I should receive only alerting templates
    And the templates should include "Webhook Alert Action"
    And the templates should include "Ticketing System Alert"

  Scenario: Filter templates by enrichment category
    When I request templates in the "enrichment" category
    Then I should receive only enrichment templates
    And the templates should include "Threat Intelligence Enrichment"

  Scenario: Filter templates by infrastructure category
    When I request templates in the "infrastructure" category
    Then I should receive only infrastructure templates

  # User Story: Get Template Details
  # As a developer, I want to see detailed information about a template
  Scenario: Get a specific template by ID
    When I request the template with id "rest-api-collector"
    Then I should receive the REST API Collector template
    And the template should have a defaults configuration
    And the template should have Python dependencies

  Scenario: Request a non-existent template
    When I request the template with id "non-existent-template"
    Then I should receive an undefined result

  # User Story: Create Add-on from Template
  # As a developer, I want to create a new add-on based on a template
  Scenario: Apply template with default configuration
    When I apply the template "rest-api-collector" with no overrides
    Then I should receive a create app request
    And the request should have the template's default display name
    And the request should have the template's default description

  Scenario: Apply template with custom display name override
    When I apply the template "rest-api-collector" with displayName "My Custom Add-on"
    Then I should receive a create app request
    And the request displayName should be "My Custom Add-on"
    And the request should retain the template's default description

  Scenario: Apply template with multiple overrides
    When I apply the template "database-collector" with overrides:
      | field       | value                    |
      | displayName | My Database Add-on       |
      | version     | 2.0.0                    |
      | author      | Custom Author            |
    Then I should receive a create app request
    And the request should reflect all provided overrides
    And the request should have components from the template

  Scenario: Apply non-existent template
    When I apply the template "non-existent-template" with no overrides
    Then I should receive an error indicating the template was not found

  # User Story: Get Template Dependencies
  # As a developer, I want to know what Python packages a template requires
  Scenario: Get dependencies for REST API template
    When I request dependencies for template "rest-api-collector"
    Then I should receive a list of required Python packages
    And the list should include requests package

  Scenario: Get dependencies for database template
    When I request dependencies for template "database-collector"
    Then I should receive a list of required Python packages
    And the list should include database connector packages

  # User Story: Register Custom Templates
  # As an administrator, I want to add custom templates to the gallery
  Scenario: Register a new custom template
    Given I have a custom template definition:
      | field       | value                           |
      | id          | custom-siem-connector           |
      | name        | Custom SIEM Connector           |
      | category    | data-collection                 |
      | description | Connect to custom SIEM platform |
    When I register the custom template
    Then the template should be available in the gallery
    And I should be able to retrieve it by id "custom-siem-connector"

  Scenario: Attempt to register a template with duplicate ID
    Given a template with id "rest-api-collector" already exists
    When I attempt to register a template with id "rest-api-collector"
    Then the original template should be replaced

  # Edge Cases and Validation
  Scenario: Filter by invalid category
    When I request templates in the "invalid-category" category
    Then I should receive an empty list

  Scenario: Template preserves modular input configurations
    Given the "rest-api-collector" template has predefined modular inputs
    When I apply the template "rest-api-collector" with no overrides
    Then the resulting request should include the modular input configurations

  Scenario: Template preserves alert action configurations
    Given the "webhook-alert" template has predefined alert actions
    When I apply the template "webhook-alert" with no overrides
    Then the resulting request should include the alert action configurations
