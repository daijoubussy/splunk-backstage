Feature: UCC Service
  As a Splunk add-on developer
  I want to use the Splunk UCC Framework for scaffolding and building
  So that I can create compliant add-ons with standard configurations

  Background:
    Given the UCC service is initialized
    And Python 3.x is available

  # User Story: UCC Framework Detection
  # As a developer, I need to know if UCC is installed
  Scenario: Check UCC installation when installed
    Given the UCC framework is installed
    When I check the UCC installation status
    Then I should receive the installed version "5.50.0"
    And the status should indicate UCC is available

  Scenario: Check UCC installation when not installed
    Given the UCC framework is not installed
    When I check the UCC installation status
    Then I should receive null for the version
    And the status should indicate UCC is not available

  Scenario: Install UCC framework when not present
    Given the UCC framework is not installed
    When I request to install the UCC framework
    Then pip should install splunk-add-on-ucc-framework
    And the installation should succeed
    And I should be able to verify the installation

  # User Story: Scaffold New Add-on
  # As a developer, I want to create a new add-on skeleton
  Scenario: Scaffold a basic add-on
    Given I have a create app request:
      | field       | value                    |
      | name        | my_new_addon             |
      | displayName | My New Add-on            |
      | version     | 1.0.0                    |
      | author      | Test Developer           |
    When I scaffold the add-on
    Then ucc-gen init should be executed with correct parameters
    And a new add-on directory should be created
    And the globalConfig.json should be generated
    And the add-on structure should be valid

  Scenario: Scaffold add-on with modular inputs
    Given I have a create app request with modular inputs:
      | input_name  | input_title      | description            |
      | rest_input  | REST API Input   | Collects from REST API |
      | db_input    | Database Input   | Queries database       |
    When I scaffold the add-on
    Then the globalConfig.json should include the modular inputs
    And Python handler files should be created for each input
    And the inputs.conf should reference the handlers

  Scenario: Scaffold add-on with alert actions
    Given I have a create app request with alert actions:
      | action_name    | action_label      | description         |
      | send_webhook   | Send Webhook      | Sends data to URL   |
      | create_ticket  | Create Ticket     | Creates ITSM ticket |
    When I scaffold the add-on
    Then the globalConfig.json should include the alert actions
    And alert action script files should be created
    And the alert_actions.conf should be generated

  Scenario: Scaffold add-on with custom search commands
    Given I have a create app request with search commands:
      | command_name | command_type | description              |
      | enrich       | streaming    | Enriches events          |
      | lookup       | generating   | Generates lookup results |
    When I scaffold the add-on
    Then command Python files should be created
    And the commands.conf should be generated

  Scenario: Scaffold fails with invalid add-on name
    Given I have a create app request with invalid name "Invalid Name!"
    When I scaffold the add-on
    Then the operation should fail with a validation error
    And the error should indicate the naming convention

  # User Story: Build Add-on
  # As a developer, I want to build my add-on for deployment
  Scenario: Build an add-on successfully
    Given an add-on exists at the workspace path
    And the globalConfig.json is valid
    When I build the add-on
    Then ucc-gen build should be executed
    And the output directory should contain the built add-on
    And the build should complete successfully
    And the build duration should be recorded

  Scenario: Build with hot reload enabled
    Given an add-on exists with a running Splunk container
    When I build the add-on with hot reload enabled
    Then the build should execute normally
    And the add-on should be copied to the Splunk container
    And Splunk should be restarted to load the changes

  Scenario: Build fails due to invalid globalConfig
    Given an add-on exists with an invalid globalConfig.json
    When I build the add-on
    Then the build should fail
    And the error should indicate the configuration issue
    And the error details should include the line number

  Scenario: Build fails due to Python syntax errors
    Given an add-on exists with Python syntax errors
    When I build the add-on
    Then the build should fail
    And the error should indicate the Python file with errors

  # User Story: Validate Configuration
  # As a developer, I want to validate my globalConfig before building
  Scenario: Validate a correct globalConfig.json
    Given an add-on has a valid globalConfig.json
    When I validate the configuration
    Then the validation should pass
    And no errors should be returned
    And any warnings should be listed

  Scenario: Validate globalConfig with missing required fields
    Given an add-on has a globalConfig.json missing required fields:
      | missing_field |
      | meta.name     |
      | meta.version  |
    When I validate the configuration
    Then the validation should fail
    And errors should indicate the missing fields

  Scenario: Validate globalConfig with invalid field types
    Given an add-on has a globalConfig.json with invalid types:
      | field               | expected_type | actual_type |
      | meta.version        | string        | number      |
      | pages.inputs.title  | string        | array       |
    When I validate the configuration
    Then the validation should fail
    And errors should indicate the type mismatches

  Scenario: Validate globalConfig with deprecated options
    Given an add-on has a globalConfig.json with deprecated options
    When I validate the configuration
    Then the validation should pass
    But warnings should indicate the deprecated options

  # User Story: Package Add-on
  # As a developer, I want to package my add-on for distribution
  Scenario: Package add-on as tar.gz
    Given an add-on has been built successfully
    When I package the add-on
    Then a tar.gz file should be created
    And the package should contain the correct directory structure
    And the package filename should include the version

  Scenario: Package add-on to custom output path
    Given an add-on has been built successfully
    When I package the add-on to "/custom/output/path"
    Then the package should be created at the specified path

  Scenario: Package with excluded files
    Given an add-on has been built with test files
    When I package the add-on
    Then test files should be excluded from the package
    And __pycache__ directories should be excluded
    And .git directories should be excluded

  # Edge Cases
  Scenario: Handle UCC process timeout
    Given the UCC build process is taking too long
    When the build timeout is exceeded
    Then the UCC process should be terminated
    And an appropriate timeout error should be returned

  Scenario: Handle disk space exhaustion during build
    Given the workspace has limited disk space
    When I attempt to build a large add-on
    Then the build should fail with a disk space error

  Scenario: Concurrent builds for different add-ons
    Given two add-ons are being built simultaneously
    When both builds are in progress
    Then each build should have isolated working directories
    And neither build should affect the other
