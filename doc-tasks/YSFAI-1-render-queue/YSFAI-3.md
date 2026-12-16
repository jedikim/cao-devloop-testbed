<!-- devloop-doc story=YSFAI-1 task=YSFAI-3 -->
# YSFAI-3 · Finish jobs and retry them: complete and fail

Story: [YSFAI-1](README.md) · Jira: YSFAI-3

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `f2edf24` |
| Fix rounds | 0 |
| Commits | [`aee0ea3...f2edf24`](https://github.com/jedikim/cao-devloop-testbed/compare/aee0ea3215aadb90e51fcb7d78f759b77ffe15f6...f2edf24af76e828aa8524b7d2744a500571bfbe1) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- `src/render-queue.js` adds `complete(id)` (running → done) and `fail(id)`, plus `UnknownJobError` and `JobNotRunningError`.
- `fail(id)` sends a job back to waiting with a new entry stamp (behind its own priority, ahead of lower ones) while `attempts < maxAttempts`. Otherwise the job becomes failed, so with `maxAttempts` 3 the third failure is final. Done and failed jobs are never started again, and their ids stay taken.
- Both functions check the id as `add()` does (`TypeError`), then throw for an unknown id or a job that is not running, before changing anything.
- The queue has no peek, so the "queue unchanged" tests compare `stats()` and then check the waiting order by draining the queue.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`f2edf24`](https://github.com/jedikim/cao-devloop-testbed/commit/f2edf24af76e828aa8524b7d2744a500571bfbe1) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-3 — PASS

complete() and fail() meet every acceptance point: retries re-enter at the back of their own priority, maxAttempts counts total starts, and invalid, unknown and not-running calls throw before any state change.

Commits: aee0ea3..f2edf24  ·  Checks: npm test PASS (82/82), npm run build PASS

#### Findings
None. Checked: retry ordering against same, later-added, higher and lower priorities; failure boundaries at maxAttempts 3, the default and 1; complete/fail on waiting, done, failed, unknown and non-string ids; done/failed ids stay taken; stats through each transition; returned jobs are copies. The only changed existing assertion is the frozen-keys list, extended with complete and fail. No dependency added; src/wallet.js untouched.

### Round 1 · Review 2: YSFAI-3 — PASS

Retries join the back of their priority group and stop at the configured number of starts. Rejected transitions preserve queue state, and terminal IDs stay reserved.

Reviewed `aee0ea3215aadb90e51fcb7d78f759b77ffe15f6` through `f2edf24af76e828aa8524b7d2744a500571bfbe1`.

#### Checks
- `npm test` passed all 82 tests. `npm run build` checked and imported both source files.
- `git diff --check` passed. Only the queue module and its tests changed. Wallet and dependency files were unchanged. The working tree was clean.
- A reference model using stable priority sorting matched 2,755 count checks and 304 retries across limits of 1, 2, the default, 4 and Number.MAX_SAFE_INTEGER. Jobs finished in reverse start order within batches. Rejected calls and mutations to returned copies left subsequent start order, attempts and counts intact.
- Confirmed the exported error types and their ID and state fields. The committed tests check counts after rejections and drain the queue for non-running jobs. The supplemental checks also verified subsequent ordering after unknown and invalid IDs.

#### Findings
None.
