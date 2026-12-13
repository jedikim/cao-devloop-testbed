# Rules for agents working in this repository

This repository is the testbed of [cao-devloop-kit](https://github.com/jedikim/cao-devloop-kit).
Every change is planned by the conductor, written by the developer agent, reviewed task by task
by two reviewers, and verified again as a pull request before it merges.

## Project
- Node.js 22+ ES modules, no runtime dependencies.
- `npm test` runs `node --test`; `npm run build` syntax-checks and imports every file in `src/`.
- Both must pass before any commit is reported as ready.

## Branches, commits and pull requests
- One Jira Story = one branch `story/<STORY-KEY>-<short-slug>` = one pull request into `main`.
- One Jira sub-task = one or more commits. Every commit message starts with the sub-task key:
  `KAN-13: add charge()`.
- The pull request title starts with the Story key: `KAN-12: points charge, spend and history`.
- Never force-push, rebase or amend a pushed commit. Fixes are new commits on top.
- Never merge. Merging is done by GitHub auto-merge after every gate passes.

## Code
- Points are non-negative safe integers; reject anything else with `RangeError`.
- Every behaviour change comes with a test in `test/` that fails without the change.
- Keep functions small and documented with JSDoc.
- Never commit secrets, `.env` files, local paths or machine names.
