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
  `KAN-13: add charge()` (one exception: the task records commit, see below).
- The pull request title starts with the Story key: `KAN-12: points charge, spend and history`.
- Never force-push, rebase or amend a pushed commit. Fixes are new commits on top.
- Never merge. Merging is done by GitHub auto-merge after every gate passes.

## Task records
- Each Story's pull request adds `doc-tasks/<STORY>-<slug>/` (the Story branch name without
  `story/`): a Story page and one page per sub-task. It also refreshes the index
  `doc-tasks/README.md`.
- These pages are written by the kit's `bin/story_doc.py` (`write`, then `check`, which must print
  `OK`) from the conductor's Story record and the review reports.
- Only each sub-task's "What changed" is written by hand: 2-5 lines between the
  `<!-- what-changed:start -->` and `<!-- what-changed:end -->` markers. Do not edit anything
  else in the pages, or other Stories' folders.
- The records go in one commit whose message starts with the Story key instead of a sub-task
  key: `KAN-12: task records`.

## Code
- Points are non-negative safe integers; reject anything else with `RangeError`.
- Every behaviour change comes with a test in `test/` that fails without the change.
- Keep functions small and documented with JSDoc.
- Never commit secrets, `.env` files, local paths or machine names.
