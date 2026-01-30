/**
 * Octokit (GitHub API) Mock
 *
 * Provides deterministic mock responses for GitHub API operations.
 * All operations return predictable results for testing.
 */

import { jest } from '@jest/globals';
import type { TestWorld } from '../support/world';
import { generateTestId } from '../support/world';

export interface MockRepository {
  id: number;
  name: string;
  full_name: string;
  html_url: string;
  clone_url: string;
  private: boolean;
  owner: { login: string };
}

export interface MockRelease {
  id: number;
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  upload_url: string;
}

/**
 * Creates a mock Octokit instance.
 */
export function createMockOctokit(world: TestWorld) {
  const mockRepos = new Map<string, MockRepository>();
  const mockReleases = new Map<string, MockRelease[]>();

  const mockOctokit = {
    rest: {
      repos: {
        createForAuthenticatedUser: jest.fn().mockImplementation(({ name, description, private: isPrivate }) => {
          const repoId = world.idCounter++;
          const repo: MockRepository = {
            id: repoId,
            name,
            full_name: `test-user/${name}`,
            html_url: `https://github.com/test-user/${name}`,
            clone_url: `https://github.com/test-user/${name}.git`,
            private: isPrivate || false,
            owner: { login: 'test-user' },
          };
          mockRepos.set(repo.full_name, repo);
          return Promise.resolve({ data: repo });
        }),

        createInOrg: jest.fn().mockImplementation(({ org, name, description, private: isPrivate }) => {
          const repoId = world.idCounter++;
          const repo: MockRepository = {
            id: repoId,
            name,
            full_name: `${org}/${name}`,
            html_url: `https://github.com/${org}/${name}`,
            clone_url: `https://github.com/${org}/${name}.git`,
            private: isPrivate || false,
            owner: { login: org },
          };
          mockRepos.set(repo.full_name, repo);
          return Promise.resolve({ data: repo });
        }),

        get: jest.fn().mockImplementation(({ owner, repo }) => {
          const fullName = `${owner}/${repo}`;
          const repository = mockRepos.get(fullName);
          if (!repository) {
            const error = new Error('Not Found') as any;
            error.status = 404;
            return Promise.reject(error);
          }
          return Promise.resolve({ data: repository });
        }),

        listForAuthenticatedUser: jest.fn().mockImplementation(() => {
          const repos = Array.from(mockRepos.values());
          return Promise.resolve({ data: repos });
        }),

        listForOrg: jest.fn().mockImplementation(({ org }) => {
          const repos = Array.from(mockRepos.values()).filter(
            (r) => r.owner.login === org
          );
          return Promise.resolve({ data: repos });
        }),

        createRelease: jest.fn().mockImplementation(({ owner, repo, tag_name, name, body }) => {
          const releaseId = world.idCounter++;
          const fullName = `${owner}/${repo}`;
          const release: MockRelease = {
            id: releaseId,
            tag_name,
            name: name || tag_name,
            body: body || '',
            html_url: `https://github.com/${fullName}/releases/tag/${tag_name}`,
            upload_url: `https://uploads.github.com/repos/${fullName}/releases/${releaseId}/assets{?name,label}`,
          };

          const releases = mockReleases.get(fullName) || [];
          releases.push(release);
          mockReleases.set(fullName, releases);

          return Promise.resolve({ data: release });
        }),

        listReleases: jest.fn().mockImplementation(({ owner, repo }) => {
          const fullName = `${owner}/${repo}`;
          const releases = mockReleases.get(fullName) || [];
          return Promise.resolve({ data: releases });
        }),

        getLatestRelease: jest.fn().mockImplementation(({ owner, repo }) => {
          const fullName = `${owner}/${repo}`;
          const releases = mockReleases.get(fullName) || [];
          if (releases.length === 0) {
            const error = new Error('Not Found') as any;
            error.status = 404;
            return Promise.reject(error);
          }
          return Promise.resolve({ data: releases[releases.length - 1] });
        }),

        uploadReleaseAsset: jest.fn().mockImplementation(({ owner, repo, release_id, name, data }) => {
          return Promise.resolve({
            data: {
              id: world.idCounter++,
              name,
              size: data.length,
              download_count: 0,
              browser_download_url: `https://github.com/${owner}/${repo}/releases/download/v1.0.0/${name}`,
            },
          });
        }),
      },

      users: {
        getAuthenticated: jest.fn().mockResolvedValue({
          data: {
            login: 'test-user',
            id: 12345,
            name: 'Test User',
            email: 'test@example.com',
          },
        }),
      },

      orgs: {
        listForAuthenticatedUser: jest.fn().mockResolvedValue({
          data: [
            { login: 'test-org', id: 54321 },
          ],
        }),

        get: jest.fn().mockImplementation(({ org }) => {
          return Promise.resolve({
            data: { login: org, id: 54321, name: org },
          });
        }),
      },

      git: {
        getRef: jest.fn().mockImplementation(({ owner, repo, ref }) => {
          return Promise.resolve({
            data: {
              ref: `refs/${ref}`,
              object: {
                sha: 'abc123def456789',
                type: 'commit',
              },
            },
          });
        }),

        createRef: jest.fn().mockImplementation(({ owner, repo, ref, sha }) => {
          return Promise.resolve({
            data: {
              ref,
              object: { sha, type: 'commit' },
            },
          });
        }),

        createTag: jest.fn().mockImplementation(({ owner, repo, tag, message, object, type }) => {
          return Promise.resolve({
            data: {
              tag,
              sha: generateTestId(world, 'sha'),
              message,
              object: { sha: object },
            },
          });
        }),
      },

      pulls: {
        create: jest.fn().mockImplementation(({ owner, repo, title, body, head, base }) => {
          return Promise.resolve({
            data: {
              id: world.idCounter++,
              number: world.idCounter,
              title,
              body,
              html_url: `https://github.com/${owner}/${repo}/pull/${world.idCounter}`,
              state: 'open',
              head: { ref: head },
              base: { ref: base },
            },
          });
        }),

        list: jest.fn().mockResolvedValue({ data: [] }),
      },

      issues: {
        create: jest.fn().mockImplementation(({ owner, repo, title, body }) => {
          return Promise.resolve({
            data: {
              id: world.idCounter++,
              number: world.idCounter,
              title,
              body,
              html_url: `https://github.com/${owner}/${repo}/issues/${world.idCounter}`,
              state: 'open',
            },
          });
        }),

        list: jest.fn().mockResolvedValue({ data: [] }),
      },
    },

    // Utility methods for test setup
    _addMockRepo: (repo: MockRepository) => {
      mockRepos.set(repo.full_name, repo);
    },

    _getMockRepos: () => mockRepos,

    _clearMockData: () => {
      mockRepos.clear();
      mockReleases.clear();
    },
  };

  return mockOctokit;
}

/**
 * Creates a pre-existing mock repository.
 */
export function createMockRepository(
  world: TestWorld,
  overrides: Partial<MockRepository> = {}
): MockRepository {
  const id = world.idCounter++;
  return {
    id,
    name: 'test-repo',
    full_name: 'test-user/test-repo',
    html_url: 'https://github.com/test-user/test-repo',
    clone_url: 'https://github.com/test-user/test-repo.git',
    private: false,
    owner: { login: 'test-user' },
    ...overrides,
  };
}
