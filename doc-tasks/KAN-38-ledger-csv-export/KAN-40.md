<!-- devloop-doc story=KAN-38 task=KAN-40 -->
# KAN-40 · AGENTS.md gains a "Task records" section

Story: [KAN-38](README.md) · Jira: KAN-40

| Item | Value |
|---|---|
| Result | done, both reviews passed on `2bcddc3` |
| Fix rounds | 0 |
| Commits | [`17ddc5e...2bcddc3`](https://github.com/jedikim/cao-devloop-testbed/compare/17ddc5e44045336ac8e7717b46af7a1840c4e53b...2bcddc3c793634aff582535e63e4b157cd007f92) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- `AGENTS.md` has a new "Task records" section. Each Story pull request adds `doc-tasks/<STORY>-<slug>/`, written by the kit's `bin/story_doc.py`. Only "What changed" is written by hand, between its markers. That one commit starts with the Story key (`KAN-12: task records`).
- The sub-task-key commit rule in "Branches, commits and pull requests" now points to that exception.
- `test/wallet.test.js` gets four memo cases (`=SUM(A1)`, `+1`, `-1`, `@cmd`) exported unchanged, for KAN-39 review 2's nit. No source change.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`2bcddc3`](https://github.com/jedikim/cao-devloop-testbed/commit/2bcddc3c793634aff582535e63e4b157cd007f92) | PASS | PASS |

## Review reports

### Round 1 · Review 1: KAN-40 — PASS

AGENTS.md gains a "Task records" section that states all required points and nothing beyond the kit's docs/doc-tasks.md and developer.md. The review-2 KAN-39 nit is answered by four test-only cases.

Commits: 17ddc5e..2bcddc3  ·  Checks: npm test PASS (38/38), npm run build PASS

#### Findings
None. Checked: no source changes (only AGENTS.md and test/wallet.test.js); doc-tasks/ is not created; no local paths in the section. Extra details (2-5 lines, what-changed markers, other Stories' folders, README refresh, write then check printing OK, same-commit rule) all match the kit's docs. The exception note in the commit-message rule is consistent with the new section. The four new memo cases (=SUM(A1), +1, -1, @cmd) are exported unchanged, as the code does.

### Round 1 · Review 2: KAN-40 — PASS

The Task records section matches the kit's workflow and explains the single Story-key commit exception. The four CSV memo cases resolve the KAN-39 nit.

Reviewed `17ddc5e44045336ac8e7717b46af7a1840c4e53b` through `2bcddc3c793634aff582535e63e4b157cd007f92`.

#### Checks
- `npm test` passed all 38 tests, including the table cases for leading `=`, `+`, `-` and `@`. `npm run build` checked and imported one source file successfully.
- Only `AGENTS.md` and `test/wallet.test.js` changed. No source changes or `doc-tasks/` directory. `git diff --check` passed and the working tree was clean.
- Cross-checked the folder layout, index refresh, generation inputs, handwritten section limits, markers, check output and commit convention against the kit's `docs/doc-tasks.md` and `playbooks/developer.md`. Confirmed the path, markers and success output in `bin/story_doc.py`.

#### Findings
None.
