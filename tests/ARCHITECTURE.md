# Test Architecture

## Overview

This testing framework uses Behavior-Driven Development (BDD) with Gherkin syntax to ensure all tests are:
- **Deterministic**: 100% reproducible results via comprehensive mocking
- **Readable**: User stories in plain English
- **Maintainable**: Step definitions that map directly to business requirements

## Framework Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| Test Runner | Jest | Fast, parallel execution |
| BDD Framework | jest-cucumber | Gherkin syntax support |
| Mocking | Jest mocks + custom factories | Deterministic behavior |
| API Testing | Supertest | HTTP endpoint testing |
| Assertions | Jest expect | Consistent assertions |

## Directory Structure

```
tests/
├── ARCHITECTURE.md          # This file
├── features/                # Gherkin feature files (.feature)
│   ├── template-service.feature
│   ├── docker-service.feature
│   ├── ucc-service.feature
│   ├── instance-service.feature
│   ├── github-service.feature
│   ├── debug-service.feature
│   └── api-routes.feature
├── step-definitions/        # Step implementation files (.steps.ts)
│   ├── template-service.steps.ts
│   ├── docker-service.steps.ts
│   └── ...
├── mocks/                   # Mock implementations
│   ├── docker.mock.ts       # Dockerode mock
│   ├── octokit.mock.ts      # GitHub API mock
│   ├── filesystem.mock.ts   # fs-extra mock
│   ├── child-process.mock.ts # spawn/exec mock
│   └── factories.ts         # Test data factories
├── fixtures/                # Static test data
│   ├── globalConfig.json
│   ├── app-templates.json
│   └── ...
└── support/                 # Test utilities
    ├── setup.ts             # Global test setup
    ├── world.ts             # Shared test context
    └── helpers.ts           # Utility functions
```

## Determinism Strategy

### 1. External Service Mocking

| Dependency | Mock Strategy | Determinism Guarantee |
|------------|---------------|----------------------|
| Docker (Dockerode) | Full API mock | Predictable container IDs, states |
| GitHub (Octokit) | Full API mock | Predictable repo URLs, git operations |
| File System (fs-extra) | memfs in-memory FS | Isolated, reproducible |
| Child Process (spawn/exec) | Mock with canned output | Predictable command results |
| UUID generation | Deterministic sequence | test-uuid-001, test-uuid-002... |
| Timestamps | Jest fake timers | Fixed time progression |

### 2. Mock Factories

```typescript
// Example: createMockApp() always returns predictable data
const app = createMockApp({
  id: 'test-app-001',
  name: 'my_test_addon'
});
// Result is always identical given same input
```

### 3. Test Isolation

- Each test scenario runs in complete isolation
- State is reset between scenarios via `beforeEach` hooks
- No shared mutable state between tests
- In-memory file system is cleared before each test

## User Story Format

All features follow this format:

```gherkin
Feature: [Service/Component Name]
  As a [role]
  I want [capability]
  So that [benefit]

  Background:
    Given [common preconditions]

  Scenario: [Specific behavior]
    Given [initial state]
    When [action taken]
    Then [expected outcome]
    And [additional outcomes]
```

## Test Categories

### 1. Service Unit Tests
Test individual service methods in isolation with mocked dependencies.

### 2. Integration Tests
Test service interactions (e.g., InstanceService using DockerService).

### 3. API Route Tests
Test HTTP endpoints with supertest against mocked services.

### 4. Contract Tests
Verify API request/response schemas match TypeScript types.

## Running Tests

```bash
# Run all tests
npm test

# Run specific feature
npm test -- --testPathPattern="template-service"

# Run with coverage
npm test -- --coverage

# Watch mode for development
npm test -- --watch
```

## Coverage Targets

| Category | Target |
|----------|--------|
| Statements | 80% |
| Branches | 75% |
| Functions | 80% |
| Lines | 80% |

## Continuous Integration

Tests run on every PR and must pass before merge. The CI pipeline:
1. Installs dependencies
2. Runs linting
3. Runs all BDD tests
4. Reports coverage
5. Fails if coverage drops below targets
