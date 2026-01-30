/**
 * Child Process Mock
 *
 * Provides deterministic mock responses for spawn/exec operations.
 * Used for testing Python/UCC commands and git operations.
 */

import { jest } from '@jest/globals';
import { EventEmitter } from 'events';
import type { TestWorld } from '../support/world';

export interface MockCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface MockCommandDefinition {
  pattern: RegExp | string;
  result: MockCommandResult | ((args: string[]) => MockCommandResult);
}

/**
 * Default command responses for common operations.
 */
export const defaultCommandResponses: MockCommandDefinition[] = [
  // UCC version check
  {
    pattern: /ucc-gen\s+--version/,
    result: { stdout: '5.50.0', stderr: '', exitCode: 0 },
  },
  // UCC init
  {
    pattern: /ucc-gen\s+init/,
    result: {
      stdout: JSON.stringify({
        success: true,
        output_dir: '/tmp/ucc-output',
        addon_name: 'test_addon',
      }),
      stderr: '',
      exitCode: 0,
    },
  },
  // UCC build
  {
    pattern: /ucc-gen\s+build/,
    result: {
      stdout: JSON.stringify({
        success: true,
        output_dir: '/var/splunk-addon-dev/workspace/test-app-001/output',
        duration: 5432,
        warnings: [],
      }),
      stderr: '',
      exitCode: 0,
    },
  },
  // Python version
  {
    pattern: /python3?\s+--version/,
    result: { stdout: 'Python 3.11.0', stderr: '', exitCode: 0 },
  },
  // pip install
  {
    pattern: /pip3?\s+install/,
    result: { stdout: 'Successfully installed splunk-add-on-ucc-framework-5.50.0', stderr: '', exitCode: 0 },
  },
  // Git status
  {
    pattern: /git\s+status/,
    result: {
      stdout: 'On branch main\nnothing to commit, working tree clean',
      stderr: '',
      exitCode: 0,
    },
  },
  // Git init
  {
    pattern: /git\s+init/,
    result: { stdout: 'Initialized empty Git repository in /test/.git/', stderr: '', exitCode: 0 },
  },
  // Git add
  {
    pattern: /git\s+add/,
    result: { stdout: '', stderr: '', exitCode: 0 },
  },
  // Git commit
  {
    pattern: /git\s+commit/,
    result: {
      stdout: '[main abc1234] Test commit\n 1 file changed, 1 insertion(+)',
      stderr: '',
      exitCode: 0,
    },
  },
  // Git push
  {
    pattern: /git\s+push/,
    result: { stdout: 'Everything up-to-date', stderr: '', exitCode: 0 },
  },
  // Git pull
  {
    pattern: /git\s+pull/,
    result: { stdout: 'Already up to date.', stderr: '', exitCode: 0 },
  },
  // Git remote add
  {
    pattern: /git\s+remote\s+add/,
    result: { stdout: '', stderr: '', exitCode: 0 },
  },
  // Git branch
  {
    pattern: /git\s+branch/,
    result: { stdout: '* main', stderr: '', exitCode: 0 },
  },
  // Git rev-parse (for branch detection)
  {
    pattern: /git\s+rev-parse/,
    result: { stdout: 'main', stderr: '', exitCode: 0 },
  },
  // Git diff
  {
    pattern: /git\s+diff/,
    result: { stdout: '', stderr: '', exitCode: 0 },
  },
  // tar (packaging)
  {
    pattern: /tar\s+-czf/,
    result: { stdout: '', stderr: '', exitCode: 0 },
  },
];

/**
 * Creates a mock child process module.
 */
export function createMockChildProcess(world: TestWorld) {
  const customResponses: MockCommandDefinition[] = [];

  /**
   * Find matching response for a command.
   */
  function findResponse(command: string, args: string[] = []): MockCommandResult {
    const fullCommand = [command, ...args].join(' ');

    // Check custom responses first
    for (const def of customResponses) {
      const pattern = typeof def.pattern === 'string' ? new RegExp(def.pattern) : def.pattern;
      if (pattern.test(fullCommand)) {
        return typeof def.result === 'function' ? def.result(args) : def.result;
      }
    }

    // Then check default responses
    for (const def of defaultCommandResponses) {
      const pattern = typeof def.pattern === 'string' ? new RegExp(def.pattern) : def.pattern;
      if (pattern.test(fullCommand)) {
        return typeof def.result === 'function' ? def.result(args) : def.result;
      }
    }

    // Default: command not found
    return {
      stdout: '',
      stderr: `Command not found: ${fullCommand}`,
      exitCode: 127,
    };
  }

  /**
   * Creates a mock ChildProcess event emitter.
   */
  function createMockProcess(result: MockCommandResult): EventEmitter & {
    stdout: EventEmitter;
    stderr: EventEmitter;
    stdin: { write: jest.Mock; end: jest.Mock };
  } {
    const proc = new EventEmitter() as any;
    proc.stdout = new EventEmitter();
    proc.stderr = new EventEmitter();
    proc.stdin = {
      write: jest.fn(),
      end: jest.fn(),
    };

    // Emit data and close events asynchronously
    setImmediate(() => {
      if (result.stdout) {
        proc.stdout.emit('data', Buffer.from(result.stdout));
      }
      if (result.stderr) {
        proc.stderr.emit('data', Buffer.from(result.stderr));
      }
      proc.emit('close', result.exitCode);
      proc.emit('exit', result.exitCode);
    });

    return proc;
  }

  const mockChildProcess = {
    spawn: jest.fn().mockImplementation((command: string, args: string[] = [], options?: any) => {
      const result = findResponse(command, args);
      return createMockProcess(result);
    }),

    exec: jest.fn().mockImplementation((command: string, options?: any, callback?: Function) => {
      const cb = typeof options === 'function' ? options : callback;
      const result = findResponse(command);

      setImmediate(() => {
        if (cb) {
          if (result.exitCode !== 0) {
            const error = new Error(result.stderr) as NodeJS.ErrnoException;
            error.code = String(result.exitCode);
            cb(error, result.stdout, result.stderr);
          } else {
            cb(null, result.stdout, result.stderr);
          }
        }
      });

      return createMockProcess(result);
    }),

    execSync: jest.fn().mockImplementation((command: string, options?: any) => {
      const result = findResponse(command);
      if (result.exitCode !== 0) {
        throw new Error(result.stderr);
      }
      return Buffer.from(result.stdout);
    }),

    // Promisified exec
    execAsync: jest.fn().mockImplementation((command: string, options?: any) => {
      const result = findResponse(command);
      if (result.exitCode !== 0) {
        return Promise.reject(new Error(result.stderr));
      }
      return Promise.resolve({ stdout: result.stdout, stderr: result.stderr });
    }),

    // Utility to add custom responses
    _addResponse: (definition: MockCommandDefinition) => {
      customResponses.unshift(definition); // Add at beginning for priority
    },

    _clearCustomResponses: () => {
      customResponses.length = 0;
    },

    _getCustomResponses: () => customResponses,
  };

  return mockChildProcess;
}

/**
 * Creates a mock util.promisify(exec) function.
 */
export function createMockExecAsync(world: TestWorld) {
  const childProcess = createMockChildProcess(world);
  return childProcess.execAsync;
}
