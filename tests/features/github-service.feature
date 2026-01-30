Feature: GitHub Service
  As a Splunk add-on developer
  I want to integrate with GitHub for version control
  So that I can track changes and collaborate on add-on development

  Background:
    Given the GitHub service is initialized
    And a valid GitHub token is configured

  # User Story: Create Repository
  # As a developer, I want to create a GitHub repo for my add-on
  Scenario: Create a new public repository
    Given I want to create a repository for add-on "my_addon"
    When I create a repository with description "My Splunk Add-on"
    Then a new repository should be created
    And the repository should be public
    And I should receive the repository URL

  Scenario: Create a private repository
    Given I want to create a private repository for add-on "secret_addon"
    When I create a private repository
    Then the repository should be created as private
    And the clone URL should be returned

  Scenario: Create repository in an organization
    Given I want to create a repository in organization "my-org"
    When I create a repository for add-on "org_addon"
    Then the repository should be created under the organization
    And the full name should be "my-org/org_addon"

  Scenario: Handle repository creation failure
    Given the GitHub API returns an error
    When I attempt to create a repository
    Then I should receive an appropriate error
    And the error should include the GitHub error message

  # User Story: Initialize Local Repository
  # As a developer, I want to initialize git in my workspace
  Scenario: Initialize a new git repository
    Given a workspace exists at "/workspace/my_addon"
    And the workspace is not a git repository
    When I initialize the repository with remote "https://github.com/user/my_addon.git"
    Then git init should be executed
    And the remote origin should be added
    And a .gitignore should be created
    And an initial commit should be made

  Scenario: Initialize with existing git repository
    Given a workspace exists that is already a git repository
    When I attempt to initialize the repository
    Then the existing repository should not be overwritten
    And the remote should be updated if different

  Scenario: Create appropriate .gitignore
    Given I initialize a new repository
    When the .gitignore is created
    Then it should exclude __pycache__
    And it should exclude *.pyc
    And it should exclude .env files
    And it should exclude local/ directory
    And it should exclude build output directories

  # User Story: Git Status
  # As a developer, I want to see the current state of my repository
  Scenario: Get status of clean repository
    Given a git repository with no changes
    When I request the git status
    Then the status should indicate the repository is clean
    And staged files should be empty
    And unstaged files should be empty
    And untracked files should be empty

  Scenario: Get status with staged changes
    Given a git repository with staged changes:
      | file            |
      | bin/input.py    |
      | default/app.conf|
    When I request the git status
    Then staged should contain the modified files
    And the repository should not be clean

  Scenario: Get status with unstaged changes
    Given a git repository with unstaged changes:
      | file            |
      | lib/helpers.py  |
    When I request the git status
    Then unstaged should contain the modified files

  Scenario: Get status with untracked files
    Given a git repository with untracked files:
      | file            |
      | new_file.py     |
      | another_file.txt|
    When I request the git status
    Then untracked should contain the new files

  Scenario: Get branch information
    Given a git repository on branch "feature-branch"
    And the branch is 2 commits ahead of remote
    And the branch is 1 commit behind remote
    When I request the git status
    Then the branch should be "feature-branch"
    And ahead should be 2
    And behind should be 1

  # User Story: Commit Changes
  # As a developer, I want to commit my changes
  Scenario: Commit all staged changes
    Given a git repository with staged changes
    When I commit with message "Add new input handler"
    Then git commit should be executed
    And the commit message should be set correctly
    And the repository should be clean after commit

  Scenario: Commit with file selection
    Given a git repository with multiple changed files
    When I commit only specific files:
      | file         |
      | bin/input.py |
    Then only the specified files should be committed
    And other changes should remain uncommitted

  Scenario: Commit fails with no staged changes
    Given a git repository with no staged changes
    When I attempt to commit
    Then the commit should fail
    And the error should indicate nothing to commit

  # User Story: Push Changes
  # As a developer, I want to push my commits to GitHub
  Scenario: Push to remote successfully
    Given a git repository with local commits
    When I push to origin
    Then git push should be executed
    And the push should succeed
    And local and remote should be in sync

  Scenario: Push to specific branch
    Given a git repository on branch "feature-branch"
    When I push to origin with branch "feature-branch"
    Then the push should target the correct branch

  Scenario: Push with upstream tracking
    Given a git repository with no upstream tracking
    When I push with set-upstream option
    Then the push should set up tracking
    And future pushes should not need branch specification

  Scenario: Push fails due to remote changes
    Given a git repository that is behind the remote
    When I attempt to push
    Then the push should fail
    And the error should indicate the need to pull first

  # User Story: Pull Changes
  # As a developer, I want to pull updates from GitHub
  Scenario: Pull from remote successfully
    Given a git repository that is behind the remote
    When I pull from origin
    Then git pull should be executed
    And local repository should be updated
    And the status should show up to date

  Scenario: Pull with no changes
    Given a git repository that is up to date
    When I pull from origin
    Then the pull should indicate already up to date

  Scenario: Pull creates merge conflict
    Given a git repository with conflicting local changes
    When I pull from origin
    Then the pull should indicate merge conflicts
    And the conflicting files should be listed

  # User Story: Create Branch
  # As a developer, I want to work on feature branches
  Scenario: Create a new branch
    Given a git repository on branch "main"
    When I create branch "feature/new-input"
    Then the new branch should be created
    And the repository should switch to the new branch

  Scenario: Create branch from specific commit
    Given a git repository with commit history
    When I create branch "hotfix/bug-fix" from commit "abc123"
    Then the branch should be created from that commit

  # User Story: Create Release
  # As a developer, I want to create GitHub releases for my add-on
  Scenario: Create a new release
    Given a GitHub repository exists for my add-on
    When I create a release with:
      | field    | value                      |
      | tag      | v1.0.0                     |
      | name     | Version 1.0.0              |
      | body     | Initial release of add-on  |
    Then a GitHub release should be created
    And the release URL should be returned

  Scenario: Create release with asset upload
    Given a GitHub repository exists
    And a packaged add-on file exists
    When I create a release and upload the package
    Then the release should be created
    And the package should be attached as an asset

  # Error Handling
  Scenario: Handle invalid GitHub token
    Given an invalid GitHub token is configured
    When I attempt any GitHub operation
    Then I should receive an authentication error

  Scenario: Handle network failure
    Given the GitHub API is unreachable
    When I attempt to push changes
    Then I should receive a network error
    And the error should be retryable
