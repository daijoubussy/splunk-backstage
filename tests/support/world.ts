/**
 * Test World - Shared context for BDD scenarios.
 *
 * The World object holds state that persists across steps within a single scenario.
 * It is reset before each scenario to ensure test isolation.
 */

import type { SplunkAddonApp, AppTemplate, DebugSession } from '../../plugins/splunk-addon-dev-common/src/types';

export interface TestWorld {
  // Service instances (mocked)
  services: {
    docker?: any;
    ucc?: any;
    github?: any;
    template?: any;
    instance?: any;
    debug?: any;
  };

  // Current test state
  currentApp?: SplunkAddonApp;
  currentTemplate?: AppTemplate;
  currentSession?: DebugSession;
  currentContainerId?: string;

  // Response tracking
  lastResponse?: {
    status?: number;
    body?: any;
    error?: Error;
  };

  // File system state (for mocked fs)
  fileSystem: Map<string, string>;

  // Container state (for mocked Docker)
  containers: Map<string, {
    id: string;
    status: 'created' | 'running' | 'stopped' | 'removed';
    name: string;
    logs: string[];
  }>;

  // Counter for deterministic IDs
  idCounter: number;
}

/**
 * Creates a fresh TestWorld for each scenario.
 */
export function createTestWorld(): TestWorld {
  return {
    services: {},
    fileSystem: new Map(),
    containers: new Map(),
    idCounter: 0,
  };
}

/**
 * Generates a deterministic UUID for testing.
 * Format: test-uuid-{counter:03d}
 */
export function generateTestId(world: TestWorld, prefix = 'uuid'): string {
  world.idCounter++;
  return `test-${prefix}-${String(world.idCounter).padStart(3, '0')}`;
}

/**
 * Generates a deterministic container ID.
 * Format: sha256:test-container-{counter:03d}...
 */
export function generateContainerId(world: TestWorld): string {
  world.idCounter++;
  const num = String(world.idCounter).padStart(3, '0');
  return `sha256:testcontainer${num}${'a'.repeat(52)}`;
}

/**
 * Generates a deterministic timestamp.
 * Each call advances time by 1 second.
 */
export function generateTimestamp(world: TestWorld): string {
  const baseTime = new Date('2026-01-15T10:00:00.000Z');
  baseTime.setSeconds(baseTime.getSeconds() + world.idCounter);
  return baseTime.toISOString();
}
