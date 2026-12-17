<!-- devloop-doc story=YSFAI-9 pr=9 tasks=4 -->
# YSFAI-9 · Add render pricing, a job log and worker management

| Item | Value |
|---|---|
| Jira | YSFAI-9 |
| Pull request | [#9](https://github.com/jedikim/cao-devloop-testbed/pull/9) |
| Branch | `story/YSFAI-9-pricing-log-workers` |
| Base commit | [`3c36bf4`](https://github.com/jedikim/cao-devloop-testbed/commit/3c36bf46e3832416ebd395a403c92bb045aba94f) |
| Started | 2026-12-17 03:11:41 UTC |
| Work items | 4 |
| Team | Claude Fable 5.2 (conductor, final review) · Claude Opus 5.5 (developer) · Claude Sonnet 5.5 (review 1) · GPT-6.3-Astra (review 2, build and test) |

## Why

Video render jobs should be run like a real service: with a price, a record of what happened, and several workers that take jobs.

## Acceptance criteria

- The price in points comes from the video length (whole seconds, at least 1), the resolution (720p 2, 1080p 3, 4k 6 points per second) and rush (1.5 times, rounded up); a price below 50 points becomes 50. Tests cover rounding up, the minimum, all three resolutions and rush.
- A job log keeps what happened in the queue (added, started, completed, waiting for a retry, finally failed) in the order it happened, can be filtered by job id or kind, and drops the oldest entries above a maximum that can be set.
- Existing queue code that does not use the job log works without a change.
- Changing a value read from the log does not change the stored log.
- Several workers take jobs from the queue, each with its own limit of jobs at the same time; the current time can be passed in for tests.
- A job that is not reported finished in time waits again or finally fails, by the queue's existing retry rule, and a late completion is rejected with an error.
- Every new error is in the README error table.
- The existing rules and code are followed, no code is written twice for the same job, no runtime dependency is added, and the change stays small.
- `npm test` and `npm run build` pass.

## Work items

| Key | Type | Summary | Done by | Last commit | Fix rounds | Review 1 | Review 2 |
|---|---|---|---|---|---|---|---|
| [YSFAI-10](YSFAI-10.md) | Task | Refresh the tool section of AGENTS.md | AI | [`bf8c6a2`](https://github.com/jedikim/cao-devloop-testbed/commit/bf8c6a2e51b04a5e6138f2bf0a2a7ed30482b311) | 0 | PASS | PASS |
| [YSFAI-11](YSFAI-11.md) | Task | Add renderPrice() for the price of a render job | AI | [`3f247dd`](https://github.com/jedikim/cao-devloop-testbed/commit/3f247ddd069222090dd40b730d74cd73d3b48a24) | 0 | PASS | PASS |
| [YSFAI-12](YSFAI-12.md) | Task | Add a job log that records what happens in the render queue | AI | [`ed8b7a0`](https://github.com/jedikim/cao-devloop-testbed/commit/ed8b7a019e5d9f1040fbb1caab00c62aab30866f) | 0 | PASS | PASS |
| [YSFAI-13](YSFAI-13.md) | Task | Let several workers take jobs, with a limit and a time-out | AI | [`a18ade1`](https://github.com/jedikim/cao-devloop-testbed/commit/a18ade1b21b60ee856e58cb92b4f89f8af9c55d1) | 3 | PASS | PASS |

## Found in review

| Where | Review | Severity | Finding | Outcome |
|---|---|---|---|---|
| [YSFAI-12](YSFAI-12.md) | Review 1 on `ed8b7a0` | nit | README.md:68 (with src/render-queue.js:102) — "Every error is thrown before anything changes" holds with a log from createJobLog(), but the queue accepts any object with a `record` function, and if that function throws the call fails after the queue has changed (reproduced: a throwing record make... | noted; did not block |
| [YSFAI-12](YSFAI-12.md) | Review 2 on `ed8b7a0` | nit | test/job-log.test.js:76 — The callback timing test uses one attempt and only observes added, started and failed. Moving the retried or completed callback before its state update could go undetected. | noted; did not block |
| [YSFAI-13](YSFAI-13.md) | Review 1 on `963a3a7` | blocker | src/worker-pool.js:90 — expireAt() removes every overdue holding before it calls queue.fail() on any of them. If one queue.fail() throws (for example a custom log whose `record` throws, a case the README now documents), the later jobs are never failed and have no holding, against "several jobs ov... | fixed; both reviews passed on `a18ade1` |
| [YSFAI-13](YSFAI-13.md) | Review 1 on `963a3a7` | nit | src/worker-pool.js:35 — JobNotHeldError builds its message with JSON.stringify(jobId), so `pool.complete('w', { id: 1n, attempts: 1 })` throws "TypeError: Do not know how to serialize a BigInt" instead of JobNotHeldError | fixed; both reviews passed on `a18ade1` |
| [YSFAI-13](YSFAI-13.md) | Review 1 on `64b4577` | blocker | src/worker-pool.js:140 — take() adds the new holding without dropping an older holding of the same job id. A holding matches on its own stored attempts, and finish() and expireAt() then call the queue by id only, so the stale holding acts on the current attempt. Against "a late complete() or fail... | fixed; both reviews passed on `a18ade1` |
| [YSFAI-13](YSFAI-13.md) | Review 1 on `d39b515` | nit | src/worker-pool.js:35 — a Symbol `attempts` makes the message template throw: `pool.complete('w', { id: 'a', attempts: Symbol('x') })` gives "TypeError: Cannot convert a Symbol value to a string" instead of JobNotHeldError | noted; did not block |
| [YSFAI-13](YSFAI-13.md) | Review 1 on `d39b515` | nit | src/worker-pool.js:94 — expireAt() loops over a snapshot, so a custom log whose `record` calls back into the pool can time out a later holding first; the outer loop then calls queue.fail() on it again (reproduced: two overdue jobs, `record` calls pool.take() on the first `retried`, expire() throw... | noted; did not block |
| [YSFAI-13](YSFAI-13.md) | Review 1 on `d39b515` | nit | README.md:125 — the table lists JobNotRunningError only for queue.complete()/fail(), but by the direct-report rule pool.take(), complete(), fail() and expire() can pass it on to the caller | noted; did not block |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `d39b515` | blocker | src/worker-pool.js:140 — With a constant clock, worker w limited to one and a then b waiting, have log.record call pool.take('w') when a starts. The outer take has checked capacity but has yet to store a. The inner take returns b, the outer returns a, two jobs are running and w can complete both | fixed; both reviews passed on `a18ade1` |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `d39b515` | blocker | src/worker-pool.js:94-96 — Review 1's snapshot issue can silently fail a fresh attempt. Set maxAttempts to 2 and timeoutMs to 10. At time 0 let w1 (limit 2) take a, then add b at priority 1 and have w1 take b. At time 11 call expire(). On a's retried event have the recorder call pool.take('w2').... | fixed; both reviews passed on `a18ade1` |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `d39b515` | blocker | src/worker-pool.js:136,156-160 — Worker and job validation precede expiration despite the timeout-first rule and README.md:74-81. With maxAttempts 1, timeoutMs 1 and one job held from time 0, at time 2 each of take('missing'), take(''), complete('w', null) and fail('w', { id: '', attempts: 1 }) i... | fixed; both reviews passed on `a18ade1` |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `d39b515` | nit | README.md:81-82 and src/render-queue.js:84 — A recorder can persist an entry before throwing | fixed; both reviews passed on `a18ade1` |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `d39b515` | nit | README.md:101-103,125 — The queue must supply all three functions, and only complete and fail accept a job. The direct-report exception from Review 1 also allows a pool call including expire() to throw JobNotRunningError after changing holdings | fixed; both reviews passed on `a18ade1` |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `d39b515` | nit | src/validate.js:31 and src/worker-pool.js:129-134,170-179 — The assertOptional type omits 'function' used at line 67 and the pool methods omit the bad-clock RangeError from their JSDoc | fixed; both reviews passed on `a18ade1` |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `d39b515` | nit | src/worker-pool.js:35 — Review 1's Symbol example also applies to Object.create(null) as attempts | fixed; both reviews passed on `a18ade1` |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `d39b515` | nit | test/worker-pool.test.js:23-35 — No job waits immediately after completion and two slots have been released before the next successful take | fixed; both reviews passed on `a18ade1` |
| [YSFAI-13](YSFAI-13.md) | Review 1 on `a18ade1` | nit | test/pricing.test.js:9 — dropped in the merge (ed8b7a0 line 18): `renderPrice({ seconds: 51, resolution: '1080p' }) === 153`, the no-rush control for the 230 case | noted; did not block |
| [YSFAI-13](YSFAI-13.md) | Review 1 on `a18ade1` | nit | test/job-log.test.js:31 — the retry-to-failure case shrank from maxAttempts 3 (two retries, `retried x 2`, `failed x 3`; ed8b7a0 line 45) to one retry. YSFAI-12's "a retry to the final failure" is still covered | noted; did not block |
| [YSFAI-13](YSFAI-13.md) | Review 1 on `a18ade1` | nit | test/worker-pool.test.js:134 — `queue: null` is gone from the invalid-queue values (d39b515 line 140); it throws "queue must be an object", a different message from the row's | noted; did not block |
| [YSFAI-13](YSFAI-13.md) | Review 1 on `a18ade1` | nit | test/worker-pool.test.js:62 — a late report after the final failure is now tried only with complete(); d39b515 line 95 tried it with fail() | noted; did not block |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `a18ade1` | nit | test/worker-pool.test.js:226 — The recorder tests keep only the message and exercise nested take. An Error subclass with the same message would pass | noted; did not block |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `a18ade1` | nit | src/worker-pool.js:49 — The JSDoc says a nested pool call throws, which would include addWorker. The code and the decision guard only four methods | noted; did not block |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `a18ade1` | nit | README.md:80 — The unchanged-state guarantee needs a qualification for the direct-report misuse described at line 128. For instance, expire can retry an earlier job before encountering a stale holding and throwing JobNotRunningError | noted; did not block |
| [YSFAI-13](YSFAI-13.md) | Review 2 on `a18ade1` | nit | src/render-queue.js:111 — The catch comment still says the entry is lost even if the recorder saved it before throwing | noted; did not block |

## Pull request

The Codex build and test, the final review and the merge happen on the pull request after this page is written; their results are on the pull request and in Jira.
