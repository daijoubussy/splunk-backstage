/**
 * Global test setup for jest-cucumber BDD tests.
 * Ensures deterministic behavior across all test scenarios.
 */

import { jest } from '@jest/globals';

// Use fake timers for deterministic time-based tests
beforeAll(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-01-15T10:00:00.000Z'));
});

afterAll(() => {
  jest.useRealTimers();
});

// Reset all mocks between tests
beforeEach(() => {
  jest.clearAllMocks();
});

// Global error handler to prevent unhandled promise rejections from failing silently
process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
  throw reason;
});

// Increase test timeout for complex scenarios
jest.setTimeout(10000);

// Suppress console output during tests unless DEBUG is set
if (!process.env.DEBUG) {
  global.console = {
    ...console,
    log: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    // Keep error for debugging failed tests
    error: console.error,
  };
}
