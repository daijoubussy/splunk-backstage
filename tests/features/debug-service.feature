Feature: Debug Service
  As a Splunk add-on developer
  I want to debug my Python code running in Splunk
  So that I can find and fix issues in my add-on

  Background:
    Given the debug service is initialized
    And the Docker service is available

  # User Story: Start Debug Session
  # As a developer, I want to attach a debugger to my code
  Scenario: Start a new debug session
    Given an add-on exists with a running Splunk container
    And the container has debugpy installed
    When I start a debug session for file "bin/input.py"
    Then a new debug session should be created
    And the session should have a unique ID
    And the session status should be "connecting"
    And a debug port should be allocated

  Scenario: Start debug session with breakpoints
    Given an add-on exists with a running container
    When I start a debug session with breakpoints:
      | file          | line | condition       |
      | bin/input.py  | 42   |                 |
      | bin/input.py  | 58   | count > 10      |
      | lib/helper.py | 15   | error is not None|
    Then the session should be created
    And all breakpoints should be registered
    And conditional breakpoints should be configured

  Scenario: Start debug session installs debugpy if needed
    Given a container without debugpy installed
    When I start a debug session
    Then debugpy should be installed in the container
    And then the debug session should start

  Scenario: Start debug session fails for stopped container
    Given an add-on exists with a stopped container
    When I attempt to start a debug session
    Then the operation should fail
    And the error should indicate the container is not running

  Scenario: Prevent multiple debug sessions for same app
    Given an add-on already has an active debug session
    When I attempt to start another debug session
    Then the operation should fail
    And the error should indicate an existing session

  # User Story: Debug Session Control
  # As a developer, I want to control execution during debugging
  Scenario: Continue execution
    Given an active debug session paused at a breakpoint
    When I send control action "continue"
    Then execution should resume
    And the session status should be "running"

  Scenario: Step over a line
    Given an active debug session paused at line 42
    When I send control action "step_over"
    Then execution should advance to line 43
    And the current line should update
    And variables should be refreshed

  Scenario: Step into a function
    Given an active debug session paused at a function call
    When I send control action "step_into"
    Then execution should enter the function
    And the call stack should show the new frame

  Scenario: Step out of a function
    Given an active debug session inside a function
    When I send control action "step_out"
    Then execution should return to the caller
    And the call stack should show the return

  Scenario: Pause running execution
    Given an active debug session that is running
    When I send control action "pause"
    Then execution should pause
    And the current location should be reported

  # User Story: Breakpoint Management
  # As a developer, I want to manage breakpoints during debugging
  Scenario: Add breakpoint during session
    Given an active debug session
    When I add a breakpoint at file "bin/input.py" line 100
    Then the breakpoint should be added
    And the breakpoint list should be updated

  Scenario: Remove breakpoint during session
    Given an active debug session with breakpoints
    When I remove the breakpoint at file "bin/input.py" line 42
    Then the breakpoint should be removed
    And execution should no longer stop there

  Scenario: Toggle breakpoint enabled state
    Given an active debug session with an enabled breakpoint
    When I disable the breakpoint
    Then the breakpoint should remain but be disabled
    And execution should not stop at that location

  Scenario: Add conditional breakpoint
    Given an active debug session
    When I add a breakpoint with condition "len(events) > 100"
    Then the conditional breakpoint should be set
    And execution should only stop when condition is true

  # User Story: Variable Inspection
  # As a developer, I want to inspect variable values
  Scenario: View local variables when paused
    Given an active debug session paused at a breakpoint
    When I request the current variables
    Then I should receive the local scope variables
    And each variable should have name, value, and type

  Scenario: View nested object properties
    Given an active debug session with a complex object variable
    When I expand the variable "config"
    Then I should see the nested properties
    And each property should show its value

  Scenario: Evaluate expression in debug context
    Given an active debug session
    When I evaluate expression "len(events)"
    Then I should receive the evaluation result
    And the result should show the value

  # User Story: Call Stack Navigation
  # As a developer, I want to see and navigate the call stack
  Scenario: View call stack
    Given an active debug session deep in call hierarchy
    When I request the call stack
    Then I should receive the stack frames
    And each frame should have file, line, and function name

  Scenario: Navigate to different stack frame
    Given an active debug session with multiple stack frames
    When I select a different stack frame
    Then variables should update to that frame's context
    And the current location should reflect that frame

  # User Story: Stop Debug Session
  # As a developer, I want to stop debugging when finished
  Scenario: Stop debug session gracefully
    Given an active debug session
    When I stop the debug session
    Then the session should be terminated
    And the debug process should be cleaned up
    And the session should be removed from tracking

  Scenario: Session auto-stops when container stops
    Given an active debug session
    When the Splunk container stops
    Then the debug session should be automatically terminated
    And the session status should be "disconnected"

  # User Story: Debug Events via SSE
  # As a developer, I want real-time debug events
  Scenario: Receive breakpoint hit event
    Given a client is subscribed to debug events
    And an active debug session with breakpoints
    When execution hits a breakpoint
    Then the client should receive a "stopped" event
    And the event should include the stop location

  Scenario: Receive variable change event
    Given a client is subscribed to debug events
    And execution is paused
    When a watched variable changes
    Then the client should receive a variable update event

  Scenario: Receive session end event
    Given a client is subscribed to debug events
    When the debug session ends
    Then the client should receive a "terminated" event
    And the SSE connection should close

  # Edge Cases
  Scenario: Debug session survives brief network interruption
    Given an active debug session
    When there is a brief network interruption
    Then the session should remain active
    And reconnection should restore state

  Scenario: Handle debugpy crash
    Given an active debug session
    When the debugpy process crashes
    Then the session should be marked as "error"
    And an appropriate error event should be emitted

  Scenario: Debug port allocation handles conflicts
    Given multiple debug sessions need ports
    When ports are allocated
    Then each session should get a unique port
    And no port conflicts should occur
