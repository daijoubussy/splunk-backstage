Feature: Splunk Instance Service
  As a Splunk add-on developer
  I want to manage complete add-on development instances
  So that I can develop, test, and iterate on my add-ons efficiently

  Background:
    Given the instance service is initialized
    And the Docker service is available
    And the UCC service is available
    And the workspace directory exists

  # User Story: Create New Add-on Instance
  # As a developer, I want to create a new add-on project with a Splunk container
  Scenario: Create a new add-on instance
    Given I have a valid create app request:
      | field       | value             |
      | name        | my_addon          |
      | displayName | My Add-on         |
      | version     | 1.0.0             |
      | author      | Developer         |
    When I create a new app instance
    Then a unique app ID should be generated
    And the UCC scaffold should be created
    And a workspace directory should be created
    And the app should be registered in the state file
    And the app status should be "stopped"

  Scenario: Create add-on from template
    Given I want to create an app from the "rest-api-collector" template
    When I create the app with custom name "my_rest_addon"
    Then the template configuration should be applied
    And the add-on should have REST input components
    And the workspace should be initialized

  Scenario: Create add-on with GitHub repository
    Given I have a create app request with GitHub enabled:
      | field      | value           |
      | name       | github_addon    |
      | createRepo | true            |
      | repoOwner  | my-organization |
    When I create a new app instance
    Then a GitHub repository should be created
    And the local workspace should be initialized as a git repo
    And the remote should be configured

  Scenario: Prevent duplicate add-on names
    Given an add-on with name "existing_addon" already exists
    When I attempt to create an add-on with name "existing_addon"
    Then the creation should fail
    And the error should indicate the name conflict

  # User Story: List and Retrieve Add-ons
  # As a developer, I want to see all my add-on projects
  Scenario: List all add-on instances
    Given multiple add-ons exist in the workspace:
      | name        | status   |
      | addon_one   | running  |
      | addon_two   | stopped  |
      | addon_three | building |
    When I list all apps
    Then I should receive all 3 add-ons
    And each add-on should include its current status

  Scenario: Get a specific add-on by ID
    Given an add-on exists with ID "app-123"
    When I request the add-on with ID "app-123"
    Then I should receive the complete add-on details
    And the response should include the workspace path
    And the response should include the container configuration

  Scenario: Request non-existent add-on
    When I request an add-on with ID "non-existent"
    Then I should receive a not found error

  # User Story: Update Add-on Configuration
  # As a developer, I want to modify add-on settings
  Scenario: Update add-on display name
    Given an add-on exists with display name "Old Name"
    When I update the display name to "New Name"
    Then the add-on should have the new display name
    And the update timestamp should be refreshed

  Scenario: Update container configuration
    Given an add-on exists with default container settings
    When I update the container configuration:
      | field       | value |
      | memoryLimit | 4g    |
      | cpuLimit    | 4.0   |
    Then the container settings should be updated
    And the container should need to be rebuilt

  Scenario: Update add-on version
    Given an add-on exists at version "1.0.0"
    When I update the version to "1.1.0"
    Then the add-on version should be "1.1.0"
    And the globalConfig.json should reflect the new version

  # User Story: Delete Add-on Instance
  # As a developer, I want to remove add-on projects I no longer need
  Scenario: Delete a stopped add-on
    Given a stopped add-on exists with ID "delete-me"
    When I delete the add-on
    Then the container should be removed if it exists
    And the workspace directory should be deleted
    And the add-on should be removed from the state file

  Scenario: Delete a running add-on
    Given a running add-on exists with ID "running-addon"
    When I delete the add-on
    Then the container should be stopped first
    And then the container should be removed
    And the workspace should be deleted

  Scenario: Delete preserves external resources
    Given an add-on exists with a linked GitHub repository
    When I delete the add-on
    Then the GitHub repository should NOT be deleted
    And only local resources should be removed

  # User Story: Container Actions
  # As a developer, I want to control my Splunk containers
  Scenario: Start a stopped container
    Given an add-on exists with a stopped container
    When I request container action "start"
    Then the container should start
    And the app status should change to "starting"
    And eventually the status should be "running"

  Scenario: Stop a running container
    Given an add-on exists with a running container
    When I request container action "stop"
    Then the container should stop
    And the app status should change to "stopped"

  Scenario: Restart a running container
    Given an add-on exists with a running container
    When I request container action "restart"
    Then the container should restart
    And the app status should be "running" after restart

  Scenario: Start container for first time
    Given an add-on exists without any container
    When I request container action "start"
    Then a new container should be created
    And the container should be started
    And the app should store the container ID

  # User Story: Build Add-on
  # As a developer, I want to build my add-on for testing
  Scenario: Build add-on with hot reload
    Given an add-on exists with a running container
    When I build the add-on with hot reload
    Then the UCC build should execute
    And the built add-on should be synced to the container
    And Splunk should reload the add-on

  Scenario: Build add-on without hot reload
    Given an add-on exists
    When I build the add-on without hot reload
    Then the UCC build should execute
    And the output should be in the workspace
    And no container sync should occur

  Scenario: Build status tracked during build
    Given an add-on exists with status "stopped"
    When a build is in progress
    Then the app status should be "building"
    And after completion the status should return to "stopped"

  # User Story: File Management
  # As a developer, I want to edit my add-on source files
  Scenario: Get file tree for add-on
    Given an add-on exists with standard file structure
    When I request the file tree
    Then I should receive a nested tree structure
    And the tree should include bin, default, and metadata folders
    And each node should have name, path, and type

  Scenario: Read a file from the add-on
    Given an add-on exists with file "bin/input.py"
    When I read the file "bin/input.py"
    Then I should receive the file content
    And the content should include the file path

  Scenario: Save changes to a file
    Given an add-on exists with file "bin/input.py"
    And the file has original content
    When I save new content to "bin/input.py"
    Then the file should be updated
    And reading the file should return the new content

  Scenario: Create a new file
    Given an add-on exists
    When I create a new file "lib/helpers.py" with content
    Then the file should be created
    And the file should contain the provided content

  Scenario: Delete a file
    Given an add-on exists with file "lib/temp.py"
    When I delete the file "lib/temp.py"
    Then the file should no longer exist

  Scenario: Prevent directory traversal attacks
    Given an add-on exists
    When I attempt to read file "../../etc/passwd"
    Then the operation should fail
    And the error should indicate path traversal is not allowed

  # User Story: Container Logs
  # As a developer, I want to view Splunk container logs
  Scenario: Get logs from running container
    Given an add-on has a running container with logs
    When I request the container logs
    Then I should receive the recent log entries
    And the logs should be returned as an array of strings

  Scenario: Get logs with line limit
    Given an add-on has a container with many log entries
    When I request logs with limit 50
    Then I should receive at most 50 log lines

  # State Persistence
  Scenario: State survives service restart
    Given multiple add-ons exist in the state file
    When the instance service is restarted
    Then all add-ons should be reloaded from state
    And add-on data should be intact

  Scenario: Automatic state cleanup for orphaned entries
    Given the state file references a deleted workspace
    When the service initializes
    Then orphaned entries should be cleaned up
    And valid entries should remain
