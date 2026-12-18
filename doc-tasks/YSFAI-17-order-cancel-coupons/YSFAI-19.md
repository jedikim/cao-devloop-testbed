<!-- devloop-doc story=YSFAI-17 task=YSFAI-19 -->
# YSFAI-19 · 주문 취소: 대기 중인 주문을 취소하고 포인트를 환불한다

Story: [YSFAI-17](README.md) · Jira: YSFAI-19

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `7c91dea` |
| Fix rounds | 1 |
| Commits | [`5bb6352...7c91dea`](https://github.com/jedikim/cao-devloop-testbed/compare/5bb63522e1fcb1b192bf046a1d491a79902945a8...7c91dead4597735f5ccc76475ceb9f8d544c9c14) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
`src/render-queue.js`: `cancel(id)` turns a waiting job into `cancelled` (id stays taken, never started again) and refuses any other state with `JobNotWaitingError`; `stats()` counts `cancelled`. `src/job-log.js` accepts the kind `cancelled`.
`src/render-orders.js`: `cancel(number)` checks the number, the order and its state (`OrderNotWaitingError`) before the wallet, then calls `refund()` itself and then the queue's cancel, so a refund error (overflow) is passed on with nothing changed. A spend already refunded by hand counts as the refund. `get()` and `cancel()` share one order lookup.
`orders.queue` has no `cancel`. A job held by a worker stays `running` until the pool puts it back to waiting.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`1ff9e2b`](https://github.com/jedikim/cao-devloop-testbed/commit/1ff9e2bf6addf5e4390133ad5f7563ed095b3b65) | PASS | FAIL |
| 2 | [`7c91dea`](https://github.com/jedikim/cao-devloop-testbed/commit/7c91dead4597735f5ccc76475ceb9f8d544c9c14) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-19 — PASS

cancel on queue and orders implemented as specified, reusing refund()/findRefund()/queue/log; all 12 points covered by tests.

Commits: 5bb6352..1ff9e2b  ·  Checks: npm test pass (146/146), npm run build pass

#### Findings
none. Mutations in a copy (drop refund, drop ALREADY_REFUNDED catch, drop state checks, drop log note, drop stats key, STATE_AFTER cancelled, queue.cancel before refund) each made tests fail.

### Round 1 · Review 2: YSFAI-19 — FAIL

Cancellation behaved correctly in the checks I ran. Two explicit requirements lack regression coverage under acceptance point 12.

#### Checks
- Reviewed 5bb63522e1fcb1b192bf046a1d491a79902945a8..1ff9e2bf6addf5e4390133ad5f7563ed095b3b65, the YSFAI-19 commit prefix and review 1. The dependency list is unchanged.
- `git diff --check` passed. `npm test` passed all 146 tests. `npm run build` checked and imported eight source files.
- Additional Node checks passed for FIFO after overflow, a manual refund at maximum balance, and cancellation during the retry callback inside pool.take(), including a throwing observer, a second cancel and a late report.
- With the three cancellation-specific TypeError and RangeError rows omitted from README reads in memory, all 12 README tests still passed. The checkout remained clean.

#### Findings
- [blocker] test/render-orders.test.js:275 — The overflow test cancels order 1 successfully before checking next(). A failed cancel that moved order 1 behind equal-priority order 2 would pass every assertion. The CSV shows insertion order and omits the entry used by next() for scheduling (src/render-queue.js:172,273). — For points 6 and 12, add a separate overflow case asserting next() still starts order 1 immediately after rejection. Keep the existing retry test.
- [blocker] test/readme-errors.test.js:135 — The built-in error test accepts unrelated rows. Removing all three cancellation-specific built-in rows leaves every README test green. The example test also covers only queue.cancel. — For points 11 and 12, use the existing parser to check queue.cancel(id) under TypeError and orders.cancel(number) under RangeError for invalid numbers and overflow. Check the orders.cancel description and cancelled log kind in the README text.
- [nit] src/render-orders.js:161 — The argument check, lookup and UnknownOrderError duplicate get() at lines 139–141. — Share a private lookup returning the internal order, as knownRecord does in the queue. Keep toOrder after the state check in cancel so refusing an order never reads its wallet.

### Round 2 · Review 1: YSFAI-19 — PASS

Round 2: fix commit only shares knownOrder() between get() and cancel() and adds tests; round-1 PASS stands, no blockers.

Commits: 5bb6352..7c91dea  ·  Checks: npm test pass (149/149), npm run build pass

#### Findings
none. Earlier round: no blockers.

### Round 2 · Review 2: YSFAI-19 — PASS

The full cancellation change meets the acceptance points. The second commit resolves both test gaps and shares the order lookup without reading the wallet before the state check.

#### Checks
- Reviewed 5bb63522e1fcb1b192bf046a1d491a79902945a8..7c91dead4597735f5ccc76475ceb9f8d544c9c14, both YSFAI-19 commit prefixes and the first review. Dependencies are unchanged.
- `git diff --check` passed. `npm test` passed all 149 tests. `npm run build` checked and imported all eight source files.
- The new scheduling test failed as expected when I simulated order 2 losing its place to equal-priority order 3 in memory.
- The new README tests failed as expected when I omitted each cancellation-specific built-in error row, the order cancellation description or the cancelled log kind individually in memory. The checkout remained clean.

#### Findings
None.
