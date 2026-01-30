/**
 * File System Mock
 *
 * Provides an in-memory file system for deterministic testing.
 * All file operations are isolated and reproducible.
 */

import { jest } from '@jest/globals';
import type { TestWorld } from '../support/world';

export interface MockStats {
  isFile: () => boolean;
  isDirectory: () => boolean;
  size: number;
  mtime: Date;
}

/**
 * Creates a mock fs-extra module.
 */
export function createMockFileSystem(world: TestWorld) {
  const mockFs = {
    // Read operations
    readFile: jest.fn().mockImplementation((filePath: string, encoding?: string) => {
      const content = world.fileSystem.get(filePath);
      if (content === undefined) {
        const error = new Error(`ENOENT: no such file or directory, open '${filePath}'`) as NodeJS.ErrnoException;
        error.code = 'ENOENT';
        return Promise.reject(error);
      }
      return Promise.resolve(encoding ? content : Buffer.from(content));
    }),

    readFileSync: jest.fn().mockImplementation((filePath: string, encoding?: string) => {
      const content = world.fileSystem.get(filePath);
      if (content === undefined) {
        const error = new Error(`ENOENT: no such file or directory, open '${filePath}'`) as NodeJS.ErrnoException;
        error.code = 'ENOENT';
        throw error;
      }
      return encoding ? content : Buffer.from(content);
    }),

    readJson: jest.fn().mockImplementation((filePath: string) => {
      const content = world.fileSystem.get(filePath);
      if (content === undefined) {
        const error = new Error(`ENOENT: no such file or directory, open '${filePath}'`) as NodeJS.ErrnoException;
        error.code = 'ENOENT';
        return Promise.reject(error);
      }
      try {
        return Promise.resolve(JSON.parse(content));
      } catch (e) {
        return Promise.reject(new Error(`Invalid JSON in ${filePath}`));
      }
    }),

    // Write operations
    writeFile: jest.fn().mockImplementation((filePath: string, content: string | Buffer) => {
      const stringContent = typeof content === 'string' ? content : content.toString();
      world.fileSystem.set(filePath, stringContent);
      return Promise.resolve();
    }),

    writeFileSync: jest.fn().mockImplementation((filePath: string, content: string | Buffer) => {
      const stringContent = typeof content === 'string' ? content : content.toString();
      world.fileSystem.set(filePath, stringContent);
    }),

    writeJson: jest.fn().mockImplementation((filePath: string, content: any, options?: any) => {
      const spaces = options?.spaces || 2;
      world.fileSystem.set(filePath, JSON.stringify(content, null, spaces));
      return Promise.resolve();
    }),

    outputFile: jest.fn().mockImplementation((filePath: string, content: string | Buffer) => {
      const stringContent = typeof content === 'string' ? content : content.toString();
      world.fileSystem.set(filePath, stringContent);
      return Promise.resolve();
    }),

    outputJson: jest.fn().mockImplementation((filePath: string, content: any, options?: any) => {
      const spaces = options?.spaces || 2;
      world.fileSystem.set(filePath, JSON.stringify(content, null, spaces));
      return Promise.resolve();
    }),

    // Directory operations
    mkdir: jest.fn().mockImplementation((dirPath: string, options?: any) => {
      // Mark directory existence with a special marker
      world.fileSystem.set(dirPath + '/__dir__', '');
      return Promise.resolve();
    }),

    mkdirSync: jest.fn().mockImplementation((dirPath: string, options?: any) => {
      world.fileSystem.set(dirPath + '/__dir__', '');
    }),

    ensureDir: jest.fn().mockImplementation((dirPath: string) => {
      world.fileSystem.set(dirPath + '/__dir__', '');
      return Promise.resolve();
    }),

    ensureDirSync: jest.fn().mockImplementation((dirPath: string) => {
      world.fileSystem.set(dirPath + '/__dir__', '');
    }),

    readdir: jest.fn().mockImplementation((dirPath: string) => {
      const entries: string[] = [];
      const prefix = dirPath.endsWith('/') ? dirPath : dirPath + '/';

      for (const path of world.fileSystem.keys()) {
        if (path.startsWith(prefix) && path !== prefix) {
          const relativePath = path.slice(prefix.length);
          const firstSegment = relativePath.split('/')[0];
          if (firstSegment && firstSegment !== '__dir__' && !entries.includes(firstSegment)) {
            entries.push(firstSegment);
          }
        }
      }
      return Promise.resolve(entries);
    }),

    readdirSync: jest.fn().mockImplementation((dirPath: string) => {
      const entries: string[] = [];
      const prefix = dirPath.endsWith('/') ? dirPath : dirPath + '/';

      for (const path of world.fileSystem.keys()) {
        if (path.startsWith(prefix) && path !== prefix) {
          const relativePath = path.slice(prefix.length);
          const firstSegment = relativePath.split('/')[0];
          if (firstSegment && firstSegment !== '__dir__' && !entries.includes(firstSegment)) {
            entries.push(firstSegment);
          }
        }
      }
      return entries;
    }),

    // Existence checks
    pathExists: jest.fn().mockImplementation((filePath: string) => {
      const exists =
        world.fileSystem.has(filePath) || world.fileSystem.has(filePath + '/__dir__');
      return Promise.resolve(exists);
    }),

    pathExistsSync: jest.fn().mockImplementation((filePath: string) => {
      return world.fileSystem.has(filePath) || world.fileSystem.has(filePath + '/__dir__');
    }),

    existsSync: jest.fn().mockImplementation((filePath: string) => {
      return world.fileSystem.has(filePath) || world.fileSystem.has(filePath + '/__dir__');
    }),

    // Stats
    stat: jest.fn().mockImplementation((filePath: string) => {
      if (world.fileSystem.has(filePath)) {
        return Promise.resolve({
          isFile: () => true,
          isDirectory: () => false,
          size: world.fileSystem.get(filePath)!.length,
          mtime: new Date('2026-01-15T10:00:00.000Z'),
        } as MockStats);
      }
      if (world.fileSystem.has(filePath + '/__dir__')) {
        return Promise.resolve({
          isFile: () => false,
          isDirectory: () => true,
          size: 0,
          mtime: new Date('2026-01-15T10:00:00.000Z'),
        } as MockStats);
      }
      const error = new Error(`ENOENT: no such file or directory, stat '${filePath}'`) as NodeJS.ErrnoException;
      error.code = 'ENOENT';
      return Promise.reject(error);
    }),

    statSync: jest.fn().mockImplementation((filePath: string) => {
      if (world.fileSystem.has(filePath)) {
        return {
          isFile: () => true,
          isDirectory: () => false,
          size: world.fileSystem.get(filePath)!.length,
          mtime: new Date('2026-01-15T10:00:00.000Z'),
        } as MockStats;
      }
      if (world.fileSystem.has(filePath + '/__dir__')) {
        return {
          isFile: () => false,
          isDirectory: () => true,
          size: 0,
          mtime: new Date('2026-01-15T10:00:00.000Z'),
        } as MockStats;
      }
      const error = new Error(`ENOENT: no such file or directory, stat '${filePath}'`) as NodeJS.ErrnoException;
      error.code = 'ENOENT';
      throw error;
    }),

    lstat: jest.fn().mockImplementation((filePath: string) => {
      return mockFs.stat(filePath);
    }),

    // Delete operations
    remove: jest.fn().mockImplementation((filePath: string) => {
      // Remove file and any children
      const keysToRemove = Array.from(world.fileSystem.keys()).filter(
        (key) => key === filePath || key.startsWith(filePath + '/')
      );
      keysToRemove.forEach((key) => world.fileSystem.delete(key));
      return Promise.resolve();
    }),

    removeSync: jest.fn().mockImplementation((filePath: string) => {
      const keysToRemove = Array.from(world.fileSystem.keys()).filter(
        (key) => key === filePath || key.startsWith(filePath + '/')
      );
      keysToRemove.forEach((key) => world.fileSystem.delete(key));
    }),

    unlink: jest.fn().mockImplementation((filePath: string) => {
      if (!world.fileSystem.has(filePath)) {
        const error = new Error(`ENOENT: no such file or directory, unlink '${filePath}'`) as NodeJS.ErrnoException;
        error.code = 'ENOENT';
        return Promise.reject(error);
      }
      world.fileSystem.delete(filePath);
      return Promise.resolve();
    }),

    rmdir: jest.fn().mockImplementation((dirPath: string) => {
      world.fileSystem.delete(dirPath + '/__dir__');
      return Promise.resolve();
    }),

    // Copy operations
    copy: jest.fn().mockImplementation((src: string, dest: string) => {
      const content = world.fileSystem.get(src);
      if (content !== undefined) {
        world.fileSystem.set(dest, content);
      }
      // Also copy any nested files
      for (const [path, fileContent] of world.fileSystem.entries()) {
        if (path.startsWith(src + '/')) {
          const newPath = dest + path.slice(src.length);
          world.fileSystem.set(newPath, fileContent);
        }
      }
      return Promise.resolve();
    }),

    copySync: jest.fn().mockImplementation((src: string, dest: string) => {
      const content = world.fileSystem.get(src);
      if (content !== undefined) {
        world.fileSystem.set(dest, content);
      }
      for (const [path, fileContent] of world.fileSystem.entries()) {
        if (path.startsWith(src + '/')) {
          const newPath = dest + path.slice(src.length);
          world.fileSystem.set(newPath, fileContent);
        }
      }
    }),

    // Move operations
    move: jest.fn().mockImplementation((src: string, dest: string) => {
      return mockFs.copy(src, dest).then(() => mockFs.remove(src));
    }),

    // Utility to access mock state
    _getFileSystem: () => world.fileSystem,
    _setFile: (path: string, content: string) => world.fileSystem.set(path, content),
    _clearFileSystem: () => world.fileSystem.clear(),
  };

  return mockFs;
}

/**
 * Populates the mock file system with a basic add-on structure.
 */
export function populateAddonStructure(world: TestWorld, basePath: string, addonName: string) {
  const files: Record<string, string> = {
    [`${basePath}/${addonName}/default/app.conf`]: `[install]
is_configured = 0

[ui]
is_visible = 1
label = ${addonName}

[launcher]
version = 1.0.0
`,
    [`${basePath}/${addonName}/default/inputs.conf`]: `# Default inputs configuration
`,
    [`${basePath}/${addonName}/bin/test_input.py`]: `#!/usr/bin/env python
# encoding = utf-8

import sys
import json

def run():
    print(json.dumps({"status": "ok"}))

if __name__ == "__main__":
    run()
`,
    [`${basePath}/${addonName}/globalConfig.json`]: JSON.stringify(
      {
        pages: {
          configuration: { tabs: [], title: 'Configuration', description: '' },
          inputs: { services: [], title: 'Inputs', description: '' },
        },
        meta: {
          name: addonName,
          displayName: addonName,
          version: '1.0.0',
          restRoot: addonName,
          apiVersion: '3.2.0',
        },
      },
      null,
      2
    ),
    [`${basePath}/${addonName}/README.md`]: `# ${addonName}\n\nA Splunk add-on.\n`,
  };

  for (const [path, content] of Object.entries(files)) {
    world.fileSystem.set(path, content);
  }

  // Mark directories
  world.fileSystem.set(`${basePath}/__dir__`, '');
  world.fileSystem.set(`${basePath}/${addonName}/__dir__`, '');
  world.fileSystem.set(`${basePath}/${addonName}/default/__dir__`, '');
  world.fileSystem.set(`${basePath}/${addonName}/bin/__dir__`, '');
}
