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

## Keep changes small

Build what the task and its acceptance criteria ask for, in the plainest way this repository already
does such things, and nothing more.

- No option, setting, parameter, interface, layer or abstraction that nothing in the task uses.
- No new dependency unless the task cannot be done without it; say why in your report.
- No refactoring, renaming or tidying of code the task does not need to touch.
- No code or tests for inputs that the documented use cannot produce.
- Before writing something new, use what the repository already has.

Reviewers: code that nothing in the task uses is a blocker. A request for more than the task needs
(generality for later, an option nobody uses, protection against misuse the documentation rules out)
is not a finding.

<!-- devloop-tools:start semble=0.9.1 chunkhound=6.2.0 -->
## Finding code

Written by cao-devloop-kit (`bin/agent_tools.py write`). Do not edit this section: change the kit's
settings. Notes of your own go outside it.

Each tool has one job. For an exact name, or for every place a string occurs, `rg` or `grep` is still
the right one. What a tool returns is a hint: read the file before you rely on it. If a command is
missing or fails, go on without it; do not install or repair it.

### semble: is there something like this already?

```sh
semble search "retry a failed job" . --max-snippet-lines 10    # also: --content docs, config or all
semble find-related FILE LINE .                                # code that resembles that line
```

- Writing code: once for each function or check you are about to add, before you write it. Use what
  is there, or share it.
- Reviewing: once for each function or check the change adds. Code that does the same a second time,
  or another place that needed the same change, is a finding.

It runs on this machine in a second or two and follows the files by itself. Go straight to the file
and line it names; do not search for the same thing a second time.

### ChunkHound: how do these parts work together? (the developer)

```sh
chunkhound index .                                             # first: bring the index up to date
chunkhound research --path-filter SOURCE/ "How does a job get from waiting to done?" .
chunkhound search "points limit" . --commit-range origin/main..HEAD   # only what this branch changed
```

One question, when the task has a `MAP` line, or when the parts it joins are too much to read in a few
minutes; never for a single lookup, and not in a small repository: there semble and reading are faster.
`SOURCE/` is the folder that holds the code: without it, old documents and task records push the code
itself out of the answer. Then read the places it names.

It takes about a minute, sends code to the model providers set on this machine and costs money. When
`index` reports errors, the index has gaps, and "not found" proves nothing. A later run neither fills
nor mentions them: only `chunkhound index . --force-reindex` does.
<!-- devloop-tools:end -->
