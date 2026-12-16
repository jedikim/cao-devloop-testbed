<!-- devloop-doc story=YSFAI-1 task=YSFAI-2 -->
# YSFAI-2 · Create the render queue: add, next and stats with priority order

Story: [YSFAI-1](README.md) · Jira: YSFAI-2

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `aee0ea3` |
| Fix rounds | 0 |
| Commits | [`a64120d...aee0ea3`](https://github.com/jedikim/cao-devloop-testbed/compare/a64120d942dbadb68ea945e68eae57320009f9c2...aee0ea3215aadb90e51fcb7d78f759b77ffe15f6) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- New `src/render-queue.js` exports `createRenderQueue({ maxAttempts = 3 })` and `DuplicateJobError`. The queue is a frozen object, and the job copies `{ id, priority, state, attempts }` it returns cannot change it.
- `add()` checks everything before storing. A non-object job or an empty or non-string id throws `TypeError`. A priority that is not a safe integer throws `RangeError`; negatives are allowed. An id already known in any state throws `DuplicateJobError`. A `maxAttempts` that is not a positive safe integer throws `RangeError`.
- `next()` starts the highest-priority waiting job and adds 1 to its `attempts`. Equal priorities are ordered by an entry counter stamped when a job enters waiting, not by id, so a retry can go to the end. `stats()` returns new counts each call.
- Tests are in the new `test/render-queue.test.js`. `src/wallet.js` is unchanged.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`aee0ea3`](https://github.com/jedikim/cao-devloop-testbed/commit/aee0ea3215aadb90e51fcb7d78f759b77ffe15f6) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-2 — PASS

createRenderQueue() with add, next and stats meets every acceptance point; input is validated before any state change and callers receive only copies and a frozen queue object.

Commits: a64120d..aee0ea3  ·  Checks: npm test PASS (66/66), npm run build PASS

#### Findings
None. Checked: only src/render-queue.js and test/render-queue.test.js are added (no dependency, src/wallet.js untouched); maxAttempts and options validation; id/priority validation and duplicates for waiting and running (done/failed are unreachable until YSFAI-3, and the check is on all known ids); priority order with entry-order ties; null when nothing waits; attempts incremented on next(); each rule has a test.

### Round 1 · Review 2: YSFAI-2 — PASS

The queue validates inputs before insertion, starts the highest-priority waiting job in entry order for ties, and protects internal records from caller mutations.

Reviewed `a64120d942dbadb68ea945e68eae57320009f9c2` through `aee0ea3215aadb90e51fcb7d78f759b77ffe15f6`.

#### Checks
- `npm test` passed all 66 tests, including 15 queue tests. `npm run build` checked and imported both source files.
- `git diff --check` passed. Only the queue module and its tests were added. Wallet and dependency files were unchanged. The working tree was clean.
- Compared 3,000 interleaved operations on three independent queues against a reference model using stable priority sorting. Counts, duplicate rejection, invalid inputs, returned copies and drain order matched, including safe integer extremes and IDs such as `__proto__`.
- Verified that the internal entry counter breaks ties, each first start changes attempts from 0 to 1, and returned jobs contain only id, priority, state and attempts. The factory defaults maxAttempts to 3 and validates it. Enforcement on retries and terminal states belongs to YSFAI-3.

#### Findings
None.
