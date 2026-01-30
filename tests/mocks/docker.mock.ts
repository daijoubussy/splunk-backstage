/**
 * Docker (Dockerode) Mock
 *
 * Provides deterministic mock responses for Docker API operations.
 * All operations return predictable results for testing.
 */

import { jest } from '@jest/globals';
import type { TestWorld } from '../support/world';
import { generateContainerId } from '../support/world';

export interface MockContainer {
  id: string;
  name: string;
  status: 'created' | 'running' | 'paused' | 'exited';
  state: {
    Running: boolean;
    Paused: boolean;
    Status: string;
    StartedAt: string;
    FinishedAt: string;
  };
  logs: string[];
}

/**
 * Creates a mock Dockerode instance.
 */
export function createMockDockerode(world: TestWorld) {
  const mockContainers = new Map<string, MockContainer>();

  const mockDocker = {
    // Network operations
    createNetwork: jest.fn().mockResolvedValue({
      id: 'test-network-001',
    }),

    listNetworks: jest.fn().mockResolvedValue([
      {
        Name: 'splunk-addon-dev-network',
        Id: 'test-network-001',
      },
    ]),

    getNetwork: jest.fn().mockReturnValue({
      inspect: jest.fn().mockResolvedValue({
        Name: 'splunk-addon-dev-network',
        Id: 'test-network-001',
      }),
    }),

    // Container operations
    createContainer: jest.fn().mockImplementation((options: any) => {
      const containerId = generateContainerId(world);
      const container: MockContainer = {
        id: containerId,
        name: options.name || `container-${world.idCounter}`,
        status: 'created',
        state: {
          Running: false,
          Paused: false,
          Status: 'created',
          StartedAt: '0001-01-01T00:00:00Z',
          FinishedAt: '0001-01-01T00:00:00Z',
        },
        logs: [],
      };
      mockContainers.set(containerId, container);
      world.containers.set(containerId, {
        id: containerId,
        status: 'created',
        name: container.name,
        logs: [],
      });

      return Promise.resolve({
        id: containerId,
        start: jest.fn().mockImplementation(() => {
          const c = mockContainers.get(containerId);
          if (c) {
            c.status = 'running';
            c.state.Running = true;
            c.state.Status = 'running';
            c.state.StartedAt = '2026-01-15T10:00:00.000Z';
            world.containers.get(containerId)!.status = 'running';
          }
          return Promise.resolve();
        }),
      });
    }),

    getContainer: jest.fn().mockImplementation((containerId: string) => {
      const container = mockContainers.get(containerId);

      return {
        id: containerId,

        inspect: jest.fn().mockImplementation(() => {
          if (!container) {
            return Promise.reject(new Error(`Container ${containerId} not found`));
          }
          return Promise.resolve({
            Id: containerId,
            Name: `/${container.name}`,
            State: container.state,
            Config: {
              Image: 'splunk/splunk:latest',
              Env: [],
            },
            NetworkSettings: {
              Ports: {
                '8000/tcp': [{ HostPort: '8100' }],
                '8089/tcp': [{ HostPort: '8190' }],
              },
            },
          });
        }),

        start: jest.fn().mockImplementation(() => {
          if (container) {
            container.status = 'running';
            container.state.Running = true;
            container.state.Status = 'running';
            world.containers.get(containerId)!.status = 'running';
          }
          return Promise.resolve();
        }),

        stop: jest.fn().mockImplementation(() => {
          if (container) {
            container.status = 'exited';
            container.state.Running = false;
            container.state.Status = 'exited';
            container.state.FinishedAt = '2026-01-15T10:05:00.000Z';
            world.containers.get(containerId)!.status = 'stopped';
          }
          return Promise.resolve();
        }),

        restart: jest.fn().mockImplementation(() => {
          if (container) {
            container.status = 'running';
            container.state.Running = true;
            container.state.Status = 'running';
            world.containers.get(containerId)!.status = 'running';
          }
          return Promise.resolve();
        }),

        remove: jest.fn().mockImplementation(() => {
          mockContainers.delete(containerId);
          world.containers.delete(containerId);
          return Promise.resolve();
        }),

        logs: jest.fn().mockImplementation((options: any) => {
          const logs = container?.logs || [
            'Ansible playbook complete',
            'Splunk has been successfully installed',
            'Starting splunkd...',
          ];
          // Return as a stream-like object
          return Promise.resolve({
            on: jest.fn().mockImplementation((event: string, callback: Function) => {
              if (event === 'data') {
                logs.forEach((line) => callback(Buffer.from(line + '\n')));
              }
              if (event === 'end') {
                setTimeout(() => callback(), 0);
              }
              return this;
            }),
            toString: () => logs.join('\n'),
          });
        }),

        exec: jest.fn().mockImplementation((options: any) => {
          return Promise.resolve({
            start: jest.fn().mockResolvedValue({
              output: '',
              inspect: jest.fn().mockResolvedValue({ ExitCode: 0 }),
            }),
          });
        }),
      };
    }),

    listContainers: jest.fn().mockImplementation(() => {
      const containers = Array.from(mockContainers.values()).map((c) => ({
        Id: c.id,
        Names: [`/${c.name}`],
        State: c.state.Status,
        Status: c.state.Running ? 'Up 5 minutes' : 'Exited (0) 1 minute ago',
      }));
      return Promise.resolve(containers);
    }),

    // Image operations
    pull: jest.fn().mockImplementation((image: string) => {
      return Promise.resolve({
        on: jest.fn().mockImplementation((event: string, callback: Function) => {
          if (event === 'end') {
            setTimeout(() => callback(), 0);
          }
          return this;
        }),
      });
    }),

    listImages: jest.fn().mockResolvedValue([
      {
        Id: 'sha256:splunkimage001',
        RepoTags: ['splunk/splunk:latest'],
      },
    ]),

    // Utility to access mock state
    _getMockContainers: () => mockContainers,
    _addMockContainer: (container: MockContainer) => {
      mockContainers.set(container.id, container);
      world.containers.set(container.id, {
        id: container.id,
        status: container.status === 'running' ? 'running' : 'stopped',
        name: container.name,
        logs: container.logs,
      });
    },
    _clearMockContainers: () => {
      mockContainers.clear();
      world.containers.clear();
    },
  };

  return mockDocker;
}

/**
 * Creates a pre-configured mock container.
 */
export function createPreExistingMockContainer(
  world: TestWorld,
  overrides: Partial<MockContainer> = {}
): MockContainer {
  const containerId = generateContainerId(world);
  return {
    id: containerId,
    name: `splunk-test-addon-${world.idCounter}`,
    status: 'running',
    state: {
      Running: true,
      Paused: false,
      Status: 'running',
      StartedAt: '2026-01-15T10:00:00.000Z',
      FinishedAt: '0001-01-01T00:00:00Z',
    },
    logs: [
      'Ansible playbook complete',
      'Splunk has been successfully installed',
      'Starting splunkd...',
      'Splunkd is ready',
    ],
    ...overrides,
  };
}
