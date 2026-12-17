<!-- devloop-doc story=YSFAI-9 task=YSFAI-13 -->
# YSFAI-13 · Let several workers take jobs, with a limit and a time-out

Story: [YSFAI-9](README.md) · Jira: YSFAI-13

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `a18ade1` |
| Fix rounds | 3 |
| Commits | [`ed8b7a0...a18ade1`](https://github.com/jedikim/cao-devloop-testbed/compare/ed8b7a019e5d9f1040fbb1caab00c62aab30866f...a18ade1b21b60ee856e58cb92b4f89f8af9c55d1) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- New `src/worker-pool.js`. Holdings are worker + id + attempts. A job over `timeoutMs` is failed by `queue.fail()`, each holding removed just before its own call. `take()` drops a stale holding of the job it starts, and nested calls (from a log's `record`) throw "the pool is busy".
- Invalid arguments are rejected before time-outs are handled. Jobs are taken and reported only through the pool; after a direct queue report, a pool call may pass on `JobNotRunningError`. Tests were merged into tables (`test/rejects.js`) for the size limit.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`963a3a7`](https://github.com/jedikim/cao-devloop-testbed/commit/963a3a72a556c39ef13bbb7c6b4a85e17cca21a2) | FAIL | — |
| 2 | [`64b4577`](https://github.com/jedikim/cao-devloop-testbed/commit/64b4577f44f40e37dec1b3e5c1b93097d86bd06f) | FAIL | — |
| 3 | [`d39b515`](https://github.com/jedikim/cao-devloop-testbed/commit/d39b51518211d7197431b252816829b112c88c63) | PASS | FAIL |
| 4 | [`a18ade1`](https://github.com/jedikim/cao-devloop-testbed/commit/a18ade1b21b60ee856e58cb92b4f89f8af9c55d1) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-13 — FAIL

The pool meets the normal paths, but if queue.fail() throws while several jobs are over time, the remaining jobs are left running without a holding and are never expired.

Commits: ed8b7a0..963a3a7  ·  Checks: npm test PASS (132/132), npm run build PASS

#### Findings
- [blocker] src/worker-pool.js:90 — expireAt() removes every overdue holding before it calls queue.fail() on any of them. If one queue.fail() throws (for example a custom log whose `record` throws, a case the README now documents), the later jobs are never failed and have no holding, against "several jobs over time are all handled; no job is left running without a holding". Reproduced: jobs a, b, c taken by one worker, all over time, `record` throws once on the first `retried`; afterwards a is waiting, b and c are running, and every later expire() returns [] — drop each holding only when its own queue.fail() is attempted (loop over `over`, remove `h`, then call `queue.fail(h.id)`), so the unprocessed ones stay held for the next expire(); or process all of them and rethrow the first error at the end. Add a regression test with a log that throws once and at least two overdue jobs, asserting none stays running without a holding.
- [nit] src/worker-pool.js:35 — JobNotHeldError builds its message with JSON.stringify(jobId), so `pool.complete('w', { id: 1n, attempts: 1 })` throws "TypeError: Do not know how to serialize a BigInt" instead of JobNotHeldError — format the id with String(), or validate job.id with assertNonEmptyString before the lookup.

Checked and fine: retry versus final failure is decided only by queue.fail(); per-worker limit and freed places; the exact time limit; late, foreign, same-worker-again and repeated reports on the normal paths; copies; fake clock only; clock validation; README error rows; both YSFAI-12 points (README sentence, timing test observes retried and completed). No dependency; AGENTS.md is still true.

### Round 2 · Review 1: YSFAI-13 — FAIL (round 2)

The round 1 blocker and nit are fixed, but after a job is reported directly to the queue, the old worker's stale holding can complete or fail the new attempt that another worker holds.

Commits: ed8b7a0..64b4577  ·  Checks: npm test PASS (136/136), npm run build PASS

#### Earlier findings (963a3a7)
- [blocker] overdue jobs stranded when queue.fail() throws — FIXED: holdings are dropped one by one and the queue ignores a throwing log; the round 1 reproduction now leaves all three jobs waiting.
- [nit] BigInt job id threw from JSON.stringify — FIXED: job.id is checked with assertNonEmptyString, with a test.

#### Findings
- [blocker] src/worker-pool.js:140 — take() adds the new holding without dropping an older holding of the same job id. A holding matches on its own stored attempts, and finish() and expireAt() then call the queue by id only, so the stale holding acts on the current attempt. Against "a late complete() or fail() ... does not touch the job's new attempt: ... held by another worker". Reproduced: w1 takes a (attempt 1), `queue.fail('a')` is called directly, w2 takes a (attempt 2); then (1) `pool.complete('w1', attempt1)` returns a as done at attempt 2, (2) `pool.fail('w1', attempt1)` makes a finally failed at attempt 2, (3) with no report at all, w1's time-out fires 11 ms into w2's holding and makes a finally failed. In each case w2's own complete() then throws JobNotRunningError. — A job that next() returns was waiting, so any holding of its id is stale: before the push, `holdings = holdings.filter((h) => h.id !== job.id);`. Add regression tests for the three cases (w1's late complete and late fail throw JobNotHeldError, expire() returns [] and w2 can still complete).

Checked: whole range; the render-queue change is only the catch in note() and its JSDoc, with a test; README sentences on errors and the log match; no dependency; AGENTS.md is still true.

### Round 3 · Review 1: YSFAI-13 — PASS (round 3)

The stale-holding blocker is fixed and the pool meets the acceptance, including the rule for direct reports to the queue; three nits, none needing another round.

Commits: ed8b7a0..d39b515  ·  Checks: npm test PASS (137/137), npm run build PASS

#### Earlier findings
- [blocker, 963a3a7] overdue jobs stranded when queue.fail() throws — FIXED (in 64b4577).
- [blocker, 64b4577] a stale holding could complete, fail or time out another worker's new attempt — FIXED: take() drops older holdings of the job id, with a regression test for late complete, late fail and time-out.
- [nit, 963a3a7] BigInt job id — FIXED.

#### Findings
- [nit] src/worker-pool.js:35 — a Symbol `attempts` makes the message template throw: `pool.complete('w', { id: 'a', attempts: Symbol('x') })` gives "TypeError: Cannot convert a Symbol value to a string" instead of JobNotHeldError — use `${String(attempts)}`.
- [nit] src/worker-pool.js:94 — expireAt() loops over a snapshot, so a custom log whose `record` calls back into the pool can time out a later holding first; the outer loop then calls queue.fail() on it again (reproduced: two overdue jobs, `record` calls pool.take() on the first `retried`, expire() throws `JobNotRunningError: job "b" is waiting` with no direct report) — skip a holding that is no longer in `holdings`, or document that `record` must not call the pool.
- [nit] README.md:125 — the table lists JobNotRunningError only for queue.complete()/fail(), but by the direct-report rule pool.take(), complete(), fail() and expire() can pass it on to the caller — add "and from a pool call after a held job was reported to the queue directly".

#### How it was checked
Whole range read. In addition, a randomized run (40,000 sequences, 1.6M steps) with current and stale reports, time-outs, a randomly throwing log and direct reports on held jobs: no job left running without a holding, no attempt held by another pool worker touched, never more JobNotRunningErrors than direct reports. A second randomized run (640k takes) found no worker over its limit and no null while a place was free and a job waited. No dependency; AGENTS.md is still true.

### Round 3 · Review 2: YSFAI-13 — FAIL

A custom recorder calling the pool can exceed a worker's limit or fail another worker's fresh attempt. Invalid requests also skip the promised timeout processing.

#### Checks

- Reviewed ed8b7a019e5d9f1040fbb1caab00c62aab30866f..d39b51518211d7197431b252816829b112c88c63 and Review 1. Clean tree, git diff --check clean, no new dependency.
- npm test passed all 137 tests. npm run build checked and imported all seven source files.
- Independent fake-clock checks passed for the exact timeout, slot reuse and 216 direct-report scenarios including stale holdings and reassignment. The earlier direct-report fixes hold in those cases. Confirmed both YSFAI-12 follow-ups.
- Reproduced the three failures below in memory. Neither recorder case calls queue.next(), queue.complete() or queue.fail() directly.

#### Findings

- [blocker] src/worker-pool.js:140 — With a constant clock, worker w limited to one and a then b waiting, have log.record call pool.take('w') when a starts. The outer take has checked capacity but has yet to store a. The inner take returns b, the outer returns a, two jobs are running and w can complete both — Prevent nested calls during a pool operation and test that only one job starts.
- [blocker] src/worker-pool.js:94-96 — Review 1's snapshot issue can silently fail a fresh attempt. Set maxAttempts to 2 and timeoutMs to 10. At time 0 let w1 (limit 2) take a, then add b at priority 1 and have w1 take b. At time 11 call expire(). On a's retried event have the recorder call pool.take('w2'). That call expires b and starts b's second attempt for w2. The outer loop still fails b by id from the old snapshot. Attempt 2 is now finally failed at age zero and w2's complete throws JobNotRunningError — Prevent nested calls as above or recheck each holding by identity before failing it. Test that no new attempt can be expired from the old snapshot.
- [blocker] src/worker-pool.js:136,156-160 — Worker and job validation precede expiration despite the timeout-first rule and README.md:74-81. With maxAttempts 1, timeoutMs 1 and one job held from time 0, at time 2 each of take('missing'), take(''), complete('w', null) and fail('w', { id: '', attempts: 1 }) independently throws with the job still running — Read and validate the clock once, expire overdue holdings before validating the request, then reuse the sampled time for take. Test each rejected operation with an overdue job and assert the log and counts.
- [nit] README.md:81-82 and src/render-queue.js:84 — A recorder can persist an entry before throwing — Say the entry may be missing and the queue still succeeds.
- [nit] README.md:101-103,125 — The queue must supply all three functions, and only complete and fail accept a job. The direct-report exception from Review 1 also allows a pool call including expire() to throw JobNotRunningError after changing holdings — Clarify the individual conditions and scope the unchanged-state guarantee to supported pool use.
- [nit] src/validate.js:31 and src/worker-pool.js:129-134,170-179 — The assertOptional type omits 'function' used at line 67 and the pool methods omit the bad-clock RangeError from their JSDoc — Update both annotations.
- [nit] src/worker-pool.js:35 — Review 1's Symbol example also applies to Object.create(null) as attempts — Format only numeric attempts and use a fixed description for other values so error construction cannot mask JobNotHeldError.
- [nit] test/worker-pool.test.js:23-35 — No job waits immediately after completion and two slots have been released before the next successful take — Test complete and fail separately with limit 1 and another waiting job. Also exercise a take that itself expires the previous holding.

#### Suggested joint fix

A single per-pool busy flag around take, complete, fail and expire can address both recorder failures. Set it before calling the clock or queue and release it in finally, including on errors. Reject a nested operation with a documented built-in error. Keep queue.stats() and queue.toCsv() available to recorders. Test nested calls inside the recorder and assert the resulting queue state outside it, since the queue catches recorder exceptions. Verify a subsequent normal call still works after an exception. This needs no further queue behavior change.

### Round 4 · Review 1: YSFAI-13 — PASS (round 4)

Both recorder blockers from review 2 are fixed by the per-pool busy flag, and validation before time-outs follows the conductor's decision. The test merge dropped four assertions, none of them the only test of an acceptance point.

Commits: ed8b7a0..a18ade1  ·  Checks: npm test PASS (126/126), npm run build PASS

#### Earlier findings
- [blocker, review 2] nested take exceeds the worker's limit — FIXED, with a test.
- [blocker, review 2] nested take gets its fresh attempt failed by the outer expire — FIXED, with a test.
- [blocker, review 2] time-outs not handled before an invalid call — DECIDED by the conductor the other way; code, JSDoc, README and a test agree with the decision.
- [blockers, review 1 rounds 1-2] stranded overdue jobs; stale holding acting on another worker's attempt — still fixed.
- [nits, review 1 round 3] Symbol attempts, re-entrant log, JobNotRunningError in the README — FIXED.

#### Findings
- [nit] test/pricing.test.js:9 — dropped in the merge (ed8b7a0 line 18): `renderPrice({ seconds: 51, resolution: '1080p' }) === 153`, the no-rush control for the 230 case — add the row `[51, '1080p', undefined, 153, 'no rush']`.
- [nit] test/job-log.test.js:31 — the retry-to-failure case shrank from maxAttempts 3 (two retries, `retried x 2`, `failed x 3`; ed8b7a0 line 45) to one retry. YSFAI-12's "a retry to the final failure" is still covered — restore the third attempt if two consecutive retries should stay pinned.
- [nit] test/worker-pool.test.js:134 — `queue: null` is gone from the invalid-queue values (d39b515 line 140); it throws "queue must be an object", a different message from the row's — add `[(queue) => createWorkerPool({ ...ok, queue }), [null], 'TypeError', 'queue must be an object']`.
- [nit] test/worker-pool.test.js:62 — a late report after the final failure is now tried only with complete(); d39b515 line 95 tried it with fail() — add `assert.throws(() => pool.fail('w1', a2), notHeld);`.

#### How it was checked
Whole range read; test diffs compared with ed8b7a0 and d39b515. No test file from main is modified or deleted. The standalone "error from the log is ignored" test is gone but remains covered by "a log that always throws leaves the same queue state as no log". Differential run: 40,000 random sequences, once without a log and once with a log that calls take, complete, fail or expire from inside record and sometimes throws; all 394,821 nested calls were refused and no result or queue state differed. No dependency; AGENTS.md is still true.

### Round 4 · Review 2: YSFAI-13 — PASS

Both recorder failures are fixed. Invalid arguments and unknown workers leave overdue jobs untouched as specified in the revised design. No blockers remain.

#### Checks

- Reviewed the full diff from ed8b7a019e5d9f1040fbb1caab00c62aab30866f to a18ade1b21b60ee856e58cb92b4f89f8af9c55d1. The branch matched, the tree was clean and git diff --check passed. No runtime dependency or change to a test from main.
- npm test passed 126 with zero failures or skips. npm run build checked and imported seven source files.
- Ran all 36 earlier pricing, job-log and worker-pool tests from ed8b7a0 and d39b515 against the new implementation. All passed. The four reductions noted by Review 1 leave the acceptance points covered. The merged log test also accepts any exception for completing a waiting job, but the unchanged queue suite checks JobNotRunningError specifically.
- Checked all 32 combinations of outer and nested take, complete, fail and expire from the recorder and clock. Each nested call raised a plain Error, an independent pool remained usable and the original operation finished correctly. Replayed the higher-priority retry case and completed the fresh attempt successfully.
- Checked both report methods near Number.MAX_SAFE_INTEGER. Invalid requests never read the clock or changed the log. Exactly timeoutMs elapsed kept the holding, and one more millisecond triggered failure before the late report was rejected.
- Passed 216 direct-report scenarios and 72 checks of stale reports and changed return values. Later holdings survived an interrupted expiration, and reassigned attempts remained reportable. The queue still decides retries and records the transitions.

#### Findings

- [nit] test/worker-pool.test.js:226 — The recorder tests keep only the message and exercise nested take. An Error subclass with the same message would pass — Keep the caught object and check its constructor outside the recorder. A short loop can cover all four nested operations.
- [nit] src/worker-pool.js:49 — The JSDoc says a nested pool call throws, which would include addWorker. The code and the decision guard only four methods — Name those four and mention that a clock callback can also trigger this error.
- [nit] README.md:80 — The unchanged-state guarantee needs a qualification for the direct-report misuse described at line 128. For instance, expire can retry an earlier job before encountering a stale holding and throwing JobNotRunningError — Scope the guarantee to callers that take and report jobs only through the pool.
- [nit] src/render-queue.js:111 — The catch comment still says the entry is lost even if the recorder saved it before throwing — Use “may be missing” as in the updated JSDoc.
