<!-- devloop-doc story=YSFAI-9 task=YSFAI-12 -->
# YSFAI-12 · Add a job log that records what happens in the render queue

Story: [YSFAI-9](README.md) · Jira: YSFAI-12

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `ed8b7a0` |
| Fix rounds | 0 |
| Commits | [`3f247dd...ed8b7a0`](https://github.com/jedikim/cao-devloop-testbed/compare/3f247ddd069222090dd40b730d74cd73d3b48a24...ed8b7a019e5d9f1040fbb1caab00c62aab30866f) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- New `src/job-log.js` `createJobLog({ maxEntries })`. `createRenderQueue({ log })` records `{ kind, id, attempts }` after each successful change. The queue's id check and the wallet's non-negative check moved to `src/validate.js`.
- After review: `note()` ignores an error from a custom log's `record`, so the entry may be missing but the queue call succeeds.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`ed8b7a0`](https://github.com/jedikim/cao-devloop-testbed/commit/ed8b7a019e5d9f1040fbb1caab00c62aab30866f) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-12 — PASS

The queue records exactly one entry after each successful add, next, complete and fail, and createJobLog() meets the filter, limit, copy and validation rules.

Commits: 3f247dd..ed8b7a0  ·  Checks: npm test PASS (123/123), npm run build PASS

#### Findings
- [nit] README.md:68 (with src/render-queue.js:102) — "Every error is thrown before anything changes" holds with a log from createJobLog(), but the queue accepts any object with a `record` function, and if that function throws the call fails after the queue has changed (reproduced: a throwing record makes add() throw while stats() shows waiting 1) — add one sentence, "An error thrown by a log's own `record` reaches the caller after the queue has changed", or catch inside note().

Checked: all five kinds, including retry to final failure; no entry for rejected calls, empty next(), stats() or toCsv(); maxEntries below, at and above the count, over all jobs; returned entries and arrays are copies; invalid options, filter, id, kind and log; validators shared through src/validate.js with unchanged messages; existing tests unchanged (validate.test.js only gains cases); README error rows match the throws. No dependency; AGENTS.md is still true.

### Round 1 · Review 2: YSFAI-12 — PASS

The built-in job log records successful transitions in order, preserves attempt counts and isolates stored entries from caller mutations. The existing queue API is unchanged.

Reviewed `3f247ddd069222090dd40b730d74cd73d3b48a24` through `ed8b7a019e5d9f1040fbb1caab00c62aab30866f`.

#### Checks
- `npm test` passed all 123 tests. `npm run build` checked and imported all six source files. `git diff --check` passed and the working tree was clean.
- Compared 56 recorded events with the base queue's stats and CSV at callback time. All five event kinds reflected the completed state change. Rejected calls, empty starts, stats and CSV added nothing.
- Verified 2,520 filtered snapshots across seven retention settings, including one entry, the safe integer maximum and no limit. Mutating returned entries, arrays and jobs did not affect subsequent reads.
- Compared 70 wallet and queue calls with the base implementation. Results and error names and messages matched. Existing test cases remain intact, with three additional validation cases. No dependency changes.
- The README documents the built-in log and error cases. Review 1's caveat about exceptions from custom recorders still applies.

#### Findings
- [nit] test/job-log.test.js:76 — The callback timing test uses one attempt and only observes added, started and failed. Moving the retried or completed callback before its state update could go undetected. — Add a two-attempt scenario that observes waiting at retry and done at completion from inside the recorder.
