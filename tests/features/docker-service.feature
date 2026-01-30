Feature: Docker Service
  As a Splunk add-on developer
  I want to manage Docker containers for Splunk instances
  So that I can test my add-ons in isolated environments

  Background:
    Given the Docker daemon is available
    And the Docker service is initialized

  # User Story: Network Management
  # As a developer, I need a dedicated network for add-on containers
  Scenario: Ensure network exists when not present
    Given the splunk-addon-dev network does not exist
    When the service ensures the network exists
    Then a new network "splunk-addon-dev-network" should be created

  Scenario: Ensure network exists when already present
    Given the splunk-addon-dev network already exists
    When the service ensures the network exists
    Then no new network should be created
    And the existing network should be used

  # User Story: Container Creation
  # As a developer, I want to create Splunk containers for testing
  Scenario: Create a standard Splunk container
    Given I have an app configuration:
      | field        | value               |
      | id           | test-app-001        |
      | name         | test_addon          |
      | splunkImage  | splunk/splunk:latest|
      | adminPassword| changeme123         |
      | webPort      | 8100                |
      | mgmtPort     | 8190                |
      | memoryLimit  | 2g                  |
    When I create a container for the app
    Then a container should be created with the correct image
    And the container should have the correct port bindings
    And the container should have the correct memory limit
    And the container should be connected to the network
    And the container ID should be returned

  Scenario: Create a Docker-in-Docker enabled container
    Given I have an app configuration with DinD enabled:
      | field        | value                         |
      | id           | dind-app-001                  |
      | name         | dind_test_addon               |
      | enableDinD   | true                          |
      | splunkImage  | splunk-addon-dev-dind:latest  |
    When I create a container for the app
    Then a privileged container should be created
    And the container should have Docker socket mounted
    And the container should use the DinD image

  Scenario: Create container with pre-installed add-ons
    Given I have an app configuration with pre-installed add-ons:
      | addon_name           | addon_path                      |
      | Splunk_TA_aws        | /opt/addons/Splunk_TA_aws       |
      | splunk-add-on-for-unix| /opt/addons/splunk-add-on-unix |
    When I create a container for the app
    Then the container should have volume mounts for each add-on
    And the add-ons should be mounted to the correct Splunk app directory

  Scenario: Create container with custom system settings
    Given I have an app configuration with system settings:
      | setting                        | value |
      | SPLUNK_START_ARGS              | --accept-license |
      | SPLUNK_LAUNCH_SERVER_DEBUG     | true  |
    When I create a container for the app
    Then the container should have the environment variables set

  # User Story: Container Lifecycle Management
  # As a developer, I want to control container state
  Scenario: Start a stopped container
    Given a container exists with status "created"
    When I start the container
    Then the container status should be "running"

  Scenario: Stop a running container
    Given a container exists with status "running"
    When I stop the container
    Then the container status should be "stopped"

  Scenario: Restart a running container
    Given a container exists with status "running"
    When I restart the container
    Then the container should stop and start again
    And the container status should be "running"

  Scenario: Remove a stopped container
    Given a container exists with status "stopped"
    When I remove the container
    Then the container should no longer exist

  Scenario: Force remove a running container
    Given a container exists with status "running"
    When I force remove the container
    Then the container should be stopped first
    And then the container should be removed

  # User Story: Container Status Monitoring
  # As a developer, I want to know the current state of my containers
  Scenario: Get status of a running container
    Given a container exists with status "running"
    When I request the container status
    Then I should receive status "running"
    And I should receive the container uptime
    And I should receive the port mappings

  Scenario: Get status of a non-existent container
    Given no container exists for the app
    When I request the container status
    Then I should receive status "not_found"

  Scenario: Get status of a container that crashed
    Given a container exists that has crashed
    When I request the container status
    Then I should receive status "error"
    And I should receive the exit code

  # User Story: Container Logs
  # As a developer, I want to see container logs for debugging
  Scenario: Get container logs with default line count
    Given a container exists with logs
    When I request container logs
    Then I should receive the last 100 lines of logs

  Scenario: Get container logs with custom line count
    Given a container exists with logs
    When I request container logs with limit 50
    Then I should receive exactly 50 lines of logs

  Scenario: Get logs from a container that never started
    Given a container exists that never started
    When I request container logs
    Then I should receive an empty log output

  # User Story: Execute Commands in Container
  # As a developer, I want to run commands inside the Splunk container
  Scenario: Execute a simple command
    Given a running container exists
    When I execute command "splunk version" in the container
    Then I should receive the command output
    And the exit code should be 0

  Scenario: Execute a command that fails
    Given a running container exists
    When I execute command "invalid-command" in the container
    Then I should receive an error
    And the exit code should be non-zero

  Scenario: Execute command in a stopped container
    Given a container exists with status "stopped"
    When I attempt to execute a command in the container
    Then I should receive an error indicating the container is not running

  # User Story: Container Rebuild
  # As a developer, I want to rebuild containers when configurations change
  Scenario: Rebuild a container preserves data volumes
    Given a running container exists with persistent data
    When I rebuild the container
    Then the old container should be removed
    And a new container should be created
    And the data volumes should be preserved

  # Edge Cases
  Scenario: Create container when Docker daemon is unavailable
    Given the Docker daemon is unavailable
    When I attempt to create a container
    Then I should receive a connection error

  Scenario: Handle Docker API timeout
    Given the Docker API is slow to respond
    When I attempt to get container status
    Then the request should timeout gracefully
    And I should receive an appropriate error message
