<!-- devloop-doc story=YSFAI-14 task=YSFAI-16 -->
# YSFAI-16 · Export the render orders as CSV

Story: [YSFAI-14](README.md) · Jira: YSFAI-16

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `e60bec7` |
| Fix rounds | 0 |
| Commits | [`e38d52f...e60bec7`](https://github.com/jedikim/cao-devloop-testbed/compare/e38d52f62b3208857310a9aba376dc55a2437ae2...e60bec7b379e7f6bb3864c53a6c384c455982a54) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- `orders.toCsv()` in `src/render-orders.js` writes `number,price,state,refunded` through the same `toOrder()` as `get()` and `formatCsv()`, oldest first. `orders.queue.toCsv()` stays the queue's export. The README names the orders among the CSV exports.
- Tests check the exact CSV in every state, including refunds by hand, and that an export changes nothing. There is also a test of `findRefund()`'s copy.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`e60bec7`](https://github.com/jedikim/cao-devloop-testbed/commit/e60bec7b379e7f6bb3864c53a6c384c455982a54) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-16 — PASS

orders.toCsv() meets every acceptance point, and findRefund() has the requested test.

Commits: e38d52f..e60bec7  ·  Checks: npm test PASS (136/136), npm run build PASS

#### Findings
None. Checked: header only without orders; rows in placing order with CRLF and no trailing break; all four states, `refunded` 0 and the price, including refunds by hand; values come from the same toOrder() as get(); a rejected order has no line; wallets, orders, queue and log are unchanged by the export; `orders.queue.toCsv()` is still the queue's export and the README tells the two apart; the README sentence naming the CSV exporters is true. All three exports use formatCsv(), with no second copy of the formatting. No existing assertion changed; no dependency; AGENTS.md is still true.

### Round 1 · Review 2: YSFAI-16 — PASS

The order CSV matches current order values in placement order, preserves the queue's separate export and leaves all observed state unchanged. The findRefund copy test closes the previous review nit.

#### Checks

- Reviewed e38d52f62b3208857310a9aba376dc55a2437ae2..e60bec7b379e7f6bb3864c53a6c384c455982a54. Existing assertions are unchanged. No dependency change. Clean working tree and git diff --check passed.
- npm test passed 136 with zero failures or skips. npm run build checked and imported eight source files.
- Compared two consecutive exports at each of 237 snapshots with exact CRLF text built from get(). Compared both wallets, order values, queue CSV, counts and log entries against a control running the base implementation without exports. Covered empty and rejected orders, rush scheduling, retries, completion, final failure and manual refunds.
- Verified exact decimal output for a price of 9007199254740990, an overflow preventing automatic refund and the subsequent manual refund.
- Ran the new tests against the base orders module and six individual faults in memory. They detected the missing export, a live refund entry, the wrong queue export, reversed rows, a trailing line break, a hidden manual refund and a wallet mutation.
- Confirmed that get() and toCsv() share toOrder(), all three CSV exports use formatCsv(), and README and JSDoc distinguish the order and queue exports.

#### Findings

None.
