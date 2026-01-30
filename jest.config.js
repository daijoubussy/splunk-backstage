/** @type {import('jest').Config} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.steps.ts'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', {
      tsconfig: 'tsconfig.test.json',
    }],
  },
  moduleNameMapper: {
    '^@splunk-backstage/plugin-splunk-addon-dev-common$': '<rootDir>/plugins/splunk-addon-dev-common/src',
    '^@splunk-backstage/plugin-splunk-addon-dev-backend$': '<rootDir>/plugins/splunk-addon-dev-backend/src',
    '^@splunk-backstage/plugin-splunk-addon-dev-backend/(.*)$': '<rootDir>/plugins/splunk-addon-dev-backend/src/$1',
  },
  setupFilesAfterEnv: ['<rootDir>/tests/support/setup.ts'],
  collectCoverageFrom: [
    'plugins/splunk-addon-dev-backend/src/**/*.ts',
    'plugins/splunk-addon-dev-common/src/**/*.ts',
    '!**/*.d.ts',
    '!**/index.ts',
  ],
  coverageThreshold: {
    global: {
      statements: 80,
      branches: 75,
      functions: 80,
      lines: 80,
    },
  },
  coverageReporters: ['text', 'lcov', 'html'],
  verbose: true,
  testTimeout: 10000,
  clearMocks: true,
  restoreMocks: true,
};
