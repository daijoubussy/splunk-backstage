Feature: API Routes
  As a Splunk add-on development platform consumer
  I want well-defined REST API endpoints
  So that I can integrate with the platform programmatically

  Background:
    Given the API server is running
    And all services are initialized

  # Health Check
  Scenario: Health check returns OK
    When I send GET request to "/api/splunk-addon-dev/health"
    Then the response status should be 200
    And the response should indicate healthy status

  # App CRUD Operations
  Scenario: Create a new app via API
    When I send POST request to "/api/splunk-addon-dev/apps" with body:
      """
      {
        "name": "api_test_addon",
        "displayName": "API Test Add-on",
        "version": "1.0.0",
        "author": "API Tester"
      }
      """
    Then the response status should be 201
    And the response should contain the created app
    And the app should have an assigned ID

  Scenario: Create app with missing required fields
    When I send POST request to "/api/splunk-addon-dev/apps" with body:
      """
      {
        "displayName": "Missing Name"
      }
      """
    Then the response status should be 400
    And the response should indicate validation error

  Scenario: List all apps
    Given apps exist in the system:
      | name      | status  |
      | addon_one | running |
      | addon_two | stopped |
    When I send GET request to "/api/splunk-addon-dev/apps"
    Then the response status should be 200
    And the response should contain 2 apps

  Scenario: Get a specific app by ID
    Given an app exists with ID "app-123"
    When I send GET request to "/api/splunk-addon-dev/apps/app-123"
    Then the response status should be 200
    And the response should contain the app details

  Scenario: Get non-existent app
    When I send GET request to "/api/splunk-addon-dev/apps/non-existent"
    Then the response status should be 404
    And the response should indicate app not found

  Scenario: Update an existing app
    Given an app exists with ID "app-123"
    When I send PUT request to "/api/splunk-addon-dev/apps/app-123" with body:
      """
      {
        "displayName": "Updated Display Name",
        "version": "1.1.0"
      }
      """
    Then the response status should be 200
    And the response should contain the updated app

  Scenario: Delete an app
    Given an app exists with ID "app-to-delete"
    When I send DELETE request to "/api/splunk-addon-dev/apps/app-to-delete"
    Then the response status should be 204
    And the app should no longer exist

  # Container Management
  Scenario: Start a container
    Given an app exists with a stopped container
    When I send POST request to "/api/splunk-addon-dev/apps/app-123/container" with body:
      """
      {"action": "start"}
      """
    Then the response status should be 200
    And the response should indicate the container is starting

  Scenario: Stop a container
    Given an app exists with a running container
    When I send POST request to "/api/splunk-addon-dev/apps/app-123/container" with body:
      """
      {"action": "stop"}
      """
    Then the response status should be 200
    And the response should indicate the container is stopped

  Scenario: Get container status
    Given an app exists with a running container
    When I send GET request to "/api/splunk-addon-dev/apps/app-123/container"
    Then the response status should be 200
    And the response should contain container status
    And the response should contain port mappings

  Scenario: Get container logs
    Given an app exists with a container that has logs
    When I send GET request to "/api/splunk-addon-dev/apps/app-123/logs"
    Then the response status should be 200
    And the response should contain log lines

  Scenario: Get container logs with limit
    Given an app exists with a container that has many logs
    When I send GET request to "/api/splunk-addon-dev/apps/app-123/logs?lines=50"
    Then the response status should be 200
    And the response should contain at most 50 lines

  # Build Operations
  Scenario: Build an app
    Given an app exists with valid source code
    When I send POST request to "/api/splunk-addon-dev/apps/app-123/build" with body:
      """
      {"hotReload": false}
      """
    Then the response status should be 200
    And the response should contain build results
    And the response should include build duration

  Scenario: Build with hot reload
    Given an app exists with a running container
    When I send POST request to "/api/splunk-addon-dev/apps/app-123/build" with body:
      """
      {"hotReload": true}
      """
    Then the response status should be 200
    And the add-on should be synced to the container

  # File Operations
  Scenario: Get file tree
    Given an app exists with file structure
    When I send GET request to "/api/splunk-addon-dev/apps/app-123/files"
    Then the response status should be 200
    And the response should contain a nested file tree

  Scenario: Get file content
    Given an app exists with file "bin/input.py"
    When I send GET request to "/api/splunk-addon-dev/apps/app-123/files/bin/input.py"
    Then the response status should be 200
    And the response should contain the file content
    And the response should indicate the file path

  Scenario: Save file content
    Given an app exists
    When I send PUT request to "/api/splunk-addon-dev/apps/app-123/files" with body:
      """
      {
        "path": "bin/input.py",
        "content": "# Updated content"
      }
      """
    Then the response status should be 200
    And the file should be saved

  Scenario: Create new file
    Given an app exists
    When I send POST request to "/api/splunk-addon-dev/apps/app-123/files" with body:
      """
      {
        "path": "lib/new_module.py",
        "content": "# New module"
      }
      """
    Then the response status should be 201
    And the file should be created

  Scenario: Delete a file
    Given an app exists with file "lib/temp.py"
    When I send DELETE request to "/api/splunk-addon-dev/apps/app-123/files/lib/temp.py"
    Then the response status should be 204
    And the file should be deleted

  # Template Operations
  Scenario: List all templates
    When I send GET request to "/api/splunk-addon-dev/templates"
    Then the response status should be 200
    And the response should contain available templates

  Scenario: List templates by category
    When I send GET request to "/api/splunk-addon-dev/templates?category=data-collection"
    Then the response status should be 200
    And all templates should be in the data-collection category

  Scenario: Get a specific template
    When I send GET request to "/api/splunk-addon-dev/templates/rest-api-collector"
    Then the response status should be 200
    And the response should contain the template details

  Scenario: Create app from template
    When I send POST request to "/api/splunk-addon-dev/templates/rest-api-collector/create" with body:
      """
      {
        "name": "my_rest_addon",
        "displayName": "My REST Add-on"
      }
      """
    Then the response status should be 201
    And the response should contain the created app
    And the app should have template components

  # Git Operations
  Scenario: Get git status
    Given an app exists with git initialized
    When I send GET request to "/api/splunk-addon-dev/apps/app-123/git/status"
    Then the response status should be 200
    And the response should contain git status information

  Scenario: Commit changes
    Given an app exists with uncommitted changes
    When I send POST request to "/api/splunk-addon-dev/apps/app-123/git/commit" with body:
      """
      {
        "message": "Update input handler",
        "files": ["bin/input.py"]
      }
      """
    Then the response status should be 200
    And the changes should be committed

  Scenario: Push to remote
    Given an app exists with local commits
    When I send POST request to "/api/splunk-addon-dev/apps/app-123/git/push" with body:
      """
      {}
      """
    Then the response status should be 200
    And the commits should be pushed

  Scenario: Pull from remote
    Given an app exists with a configured remote
    When I send POST request to "/api/splunk-addon-dev/apps/app-123/git/pull" with body:
      """
      {}
      """
    Then the response status should be 200

  # UCC Operations
  Scenario: Check UCC status
    When I send GET request to "/api/splunk-addon-dev/ucc/status"
    Then the response status should be 200
    And the response should indicate UCC availability

  Scenario: Validate globalConfig
    Given an app exists with globalConfig.json
    When I send POST request to "/api/splunk-addon-dev/apps/app-123/ucc/validate"
    Then the response status should be 200
    And the response should contain validation results

  Scenario: Package add-on
    Given an app exists with a built add-on
    When I send POST request to "/api/splunk-addon-dev/apps/app-123/ucc/package"
    Then the response status should be 200
    And the response should contain the package path

  # Debug Operations
  Scenario: Start debug session
    Given an app exists with a running container
    When I send POST request to "/api/splunk-addon-dev/debug/start" with body:
      """
      {
        "appId": "app-123",
        "file": "bin/input.py",
        "breakpoints": [{"file": "bin/input.py", "line": 42}]
      }
      """
    Then the response status should be 200
    And the response should contain the debug session

  Scenario: Control debug session
    Given an active debug session exists
    When I send POST request to "/api/splunk-addon-dev/debug/session-123/control" with body:
      """
      {"action": "continue"}
      """
    Then the response status should be 200

  Scenario: Stop debug session
    Given an active debug session exists
    When I send DELETE request to "/api/splunk-addon-dev/debug/session-123"
    Then the response status should be 200
    And the session should be terminated

  # Error Handling
  Scenario: Invalid JSON in request body
    When I send POST request to "/api/splunk-addon-dev/apps" with invalid JSON
    Then the response status should be 400
    And the response should indicate JSON parse error

  Scenario: Method not allowed
    When I send PATCH request to "/api/splunk-addon-dev/apps"
    Then the response status should be 405

  Scenario: Internal server error is handled gracefully
    Given the instance service throws an unexpected error
    When I send GET request to "/api/splunk-addon-dev/apps"
    Then the response status should be 500
    And the response should contain an error message
    And sensitive details should not be exposed

  # SSE Streaming
  Scenario: Subscribe to log stream
    Given an app exists with a running container
    When I subscribe to "/api/splunk-addon-dev/apps/app-123/logs/stream"
    Then I should receive an SSE connection
    And I should receive log events as they occur

  Scenario: Debug event stream
    Given an active debug session exists
    When I subscribe to "/api/splunk-addon-dev/debug/session-123/events"
    Then I should receive an SSE connection
    And I should receive debug events
