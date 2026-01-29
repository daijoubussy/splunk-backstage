import { Octokit } from '@octokit/rest';
import { exec } from 'child_process';
import { promisify } from 'util';
import { Logger } from 'winston';
import type {
  GitStatus,
  GitCommitRequest,
  GitPushRequest,
  GitPullRequest,
} from '@splunk-backstage/plugin-splunk-addon-dev-common';

const execAsync = promisify(exec);

/**
 * Manages GitHub integration for Splunk add-on projects.
 * Handles repo creation, git operations, and syncing with remote.
 */
export class GitHubService {
  private octokit: Octokit;
  private logger: Logger;
  private defaultOwner: string;

  constructor(options: {
    token: string;
    defaultOwner: string;
    logger: Logger;
  }) {
    this.octokit = new Octokit({ auth: options.token });
    this.logger = options.logger;
    this.defaultOwner = options.defaultOwner;
  }

  /**
   * Create a new GitHub repository for an add-on.
   */
  async createRepository(
    appName: string,
    description: string,
    owner?: string,
    isPrivate: boolean = true,
  ): Promise<string> {
    const repoOwner = owner || this.defaultOwner;
    this.logger.info(`Creating GitHub repo: ${repoOwner}/${appName}`);

    try {
      // Try creating in an org first
      const { data } = await this.octokit.repos.createInOrg({
        org: repoOwner,
        name: appName,
        description,
        private: isPrivate,
        auto_init: false,
        has_issues: true,
        has_projects: true,
      });
      return data.clone_url;
    } catch {
      // Fall back to creating in user account
      const { data } = await this.octokit.repos.createForAuthenticatedUser({
        name: appName,
        description,
        private: isPrivate,
        auto_init: false,
      });
      return data.clone_url;
    }
  }

  /**
   * Initialize a local git repository and push to remote.
   */
  async initializeRepo(
    workspacePath: string,
    remoteUrl: string,
    appName: string,
  ): Promise<void> {
    this.logger.info(`Initializing git repo at ${workspacePath}`);

    const gitCommands = [
      'git init',
      'git add -A',
      `git commit -m "Initial scaffold for ${appName}"`,
      'git branch -M main',
      `git remote add origin ${remoteUrl}`,
      'git push -u origin main',
    ];

    for (const cmd of gitCommands) {
      await execAsync(cmd, { cwd: workspacePath });
    }
  }

  /**
   * Add a .gitignore file tailored for Splunk add-on development.
   */
  async createGitIgnore(workspacePath: string): Promise<string> {
    const gitignore = `# Python
__pycache__/
*.py[cod]
*$py.class
*.so
*.egg-info/
dist/
build/
eggs/
*.egg
.Python
venv/
.venv/

# Splunk
output/
local/
*.pyc
metadata/local.meta

# IDE
.vscode/
.idea/
*.swp
*.swo

# OS
.DS_Store
Thumbs.db

# Env
.env
.env.local

# Node (if using UCC build tools)
node_modules/

# Logs
*.log
`;
    const gitignorePath = `${workspacePath}/.gitignore`;
    const { writeFile } = await import('fs/promises');
    await writeFile(gitignorePath, gitignore);
    return gitignorePath;
  }

  /**
   * Get the current git status for a workspace.
   */
  async getGitStatus(workspacePath: string): Promise<GitStatus> {
    try {
      const { stdout: branchOut } = await execAsync(
        'git branch --show-current',
        { cwd: workspacePath },
      );

      const { stdout: statusOut } = await execAsync(
        'git status --porcelain',
        { cwd: workspacePath },
      );

      // Parse ahead/behind
      let ahead = 0;
      let behind = 0;
      try {
        const { stdout: trackingOut } = await execAsync(
          'git rev-list --left-right --count HEAD...@{upstream}',
          { cwd: workspacePath },
        );
        const [a, b] = trackingOut.trim().split(/\s+/).map(Number);
        ahead = a || 0;
        behind = b || 0;
      } catch {
        // No upstream configured
      }

      const staged: string[] = [];
      const modified: string[] = [];
      const untracked: string[] = [];

      for (const line of statusOut.split('\n').filter(l => l.trim())) {
        const indexStatus = line[0];
        const workStatus = line[1];
        const filePath = line.substring(3);

        if (indexStatus === '?' && workStatus === '?') {
          untracked.push(filePath);
        } else {
          if (indexStatus !== ' ' && indexStatus !== '?') {
            staged.push(filePath);
          }
          if (workStatus !== ' ' && workStatus !== '?') {
            modified.push(filePath);
          }
        }
      }

      return {
        branch: branchOut.trim(),
        ahead,
        behind,
        staged,
        modified,
        untracked,
      };
    } catch (err: any) {
      this.logger.error(`Failed to get git status: ${err.message}`);
      return {
        branch: 'unknown',
        ahead: 0,
        behind: 0,
        staged: [],
        modified: [],
        untracked: [],
      };
    }
  }

  /**
   * Commit changes to the local repository.
   */
  async commit(
    workspacePath: string,
    request: GitCommitRequest,
  ): Promise<void> {
    this.logger.info(`Committing changes in ${workspacePath}`);

    if (request.files && request.files.length > 0) {
      // Stage specific files
      for (const file of request.files) {
        await execAsync(`git add "${file}"`, { cwd: workspacePath });
      }
    } else {
      // Stage all changes
      await execAsync('git add -A', { cwd: workspacePath });
    }

    await execAsync(
      `git commit -m ${JSON.stringify(request.message)}`,
      { cwd: workspacePath },
    );
  }

  /**
   * Push commits to the remote repository.
   */
  async push(
    workspacePath: string,
    request: GitPushRequest,
  ): Promise<void> {
    const branch = request.branch || 'main';
    const forceFlag = request.force ? '--force' : '';

    this.logger.info(`Pushing to origin/${branch} from ${workspacePath}`);

    await execAsync(
      `git push ${forceFlag} origin ${branch}`,
      { cwd: workspacePath },
    );
  }

  /**
   * Pull changes from the remote repository.
   */
  async pull(
    workspacePath: string,
    request: GitPullRequest,
  ): Promise<void> {
    const branch = request.branch || 'main';

    this.logger.info(`Pulling from origin/${branch} in ${workspacePath}`);

    await execAsync(
      `git pull origin ${branch}`,
      { cwd: workspacePath },
    );
  }

  /**
   * Create a branch in the local repository.
   */
  async createBranch(
    workspacePath: string,
    branchName: string,
  ): Promise<void> {
    await execAsync(
      `git checkout -b ${branchName}`,
      { cwd: workspacePath },
    );
  }

  /**
   * Create a release tag.
   */
  async createRelease(
    owner: string,
    repo: string,
    tag: string,
    name: string,
    body: string,
  ): Promise<string> {
    const { data } = await this.octokit.repos.createRelease({
      owner,
      repo,
      tag_name: tag,
      name,
      body,
      draft: false,
      prerelease: false,
    });
    return data.html_url;
  }
}
