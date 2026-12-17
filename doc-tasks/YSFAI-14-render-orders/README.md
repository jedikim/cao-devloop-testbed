<!-- devloop-doc story=YSFAI-14 pr=10 tasks=2 -->
# YSFAI-14 · Take render orders, refund failed ones and export the orders as CSV

| Item | Value |
|---|---|
| Jira | YSFAI-14 |
| Pull request | [#10](https://github.com/jedikim/cao-devloop-testbed/pull/10) |
| Branch | `story/YSFAI-14-render-orders` |
| Base commit | [`e7fd9ba`](https://github.com/jedikim/cao-devloop-testbed/commit/e7fd9bac9087568d6275a8b3ba3787f6389f9064) |
| Started | 2026-12-17 03:44:53 UTC |
| Work items | 2 |
| Team | Claude Fable 5.2 (conductor, final review) · Claude Opus 5.5 (developer) · Claude Sonnet 5.5 (review 1) · GPT-6.3-Astra (review 2, build and test) |

## Why

Customers should be able to order a render: the wallet, the price, the queue and the job log work together, and a customer gets the points back when the job finally fails.

## Acceptance criteria

- An order takes the customer's wallet, the video length, the resolution and rush, spends the price from the wallet and puts the job in the queue. Every order has a number, and its current state can be read.
- An order is rejected when the points are not enough or the price is above the spend limit, and the wallet and the queue stay as they were.
- When the job finally fails, the points of that order are returned automatically, only once, and the refund entry points to the spend entry of that order. Nothing is returned while the job waits for a retry.
- The refund also happens when the job finally fails because a worker did not finish it in time.
- The orders can be exported as CSV with the order number, the price, the state and the returned points, one line per order, with the existing CSV code.
- Every new error is in the README error table.
- Existing features are used, no code is written twice for the same job, no runtime dependency is added, and the change stays small.
- `npm test` and `npm run build` pass.

## Work items

| Key | Type | Summary | Done by | Last commit | Fix rounds | Review 1 | Review 2 |
|---|---|---|---|---|---|---|---|
| [YSFAI-15](YSFAI-15.md) | Task | Take render orders and refund an order whose job finally fails | AI | [`e38d52f`](https://github.com/jedikim/cao-devloop-testbed/commit/e38d52f62b3208857310a9aba376dc55a2437ae2) | 2 | PASS | PASS |
| [YSFAI-16](YSFAI-16.md) | Task | Export the render orders as CSV | AI | [`e60bec7`](https://github.com/jedikim/cao-devloop-testbed/commit/e60bec7b379e7f6bb3864c53a6c384c455982a54) | 0 | PASS | PASS |

## Found in review

| Where | Review | Severity | Finding | Outcome |
|---|---|---|---|---|
| [YSFAI-15](YSFAI-15.md) | Review 1 on `3bcf576` | blocker | README.md:82 — the acceptance requires JSDoc and README to say what happens in both special cases. The README covers only the refund that cannot be made; it never says that a spend refunded by hand before the final failure is not paid a second time and that `refunded` then shows the price (the JS... | fixed; both reviews passed on `e38d52f` |
| [YSFAI-15](YSFAI-15.md) | Review 1 on `3bcf576` | blocker | src/render-orders.js:74 with test/render-orders.test.js — "a caller's `log` still gets every entry" has no test that fails without it (AGENTS.md: every behaviour change comes with one). Verified: with the line changed to `if (entry.kind === 'failed') log?.record(entry);` all 133 tests still pass | fixed; both reviews passed on `e38d52f` |
| [YSFAI-15](YSFAI-15.md) | Review 1 on `3bcf576` | nit | README.md:83-84 and src/render-orders.js:31-32 — "shows `failed` with `refunded` 0 and can be refunded by hand" reads as if `refunded` follows that later refund, but the order is settled for good. Reproduced: after the overflow case, a successful `refund(wallet, order.ledgerIndex, 'by hand')` lea... | fixed; both reviews passed on `e38d52f` |
| [YSFAI-15](YSFAI-15.md) | Review 1 on `b94bfc3` | nit | src/render-orders.js:82 — the lookup `e.type === 'refund' && e.refundOf === ledgerIndex` is the same predicate refund() uses at src/wallet.js:205; the two must change together for `refunded` to stay right | noted; did not block |
| [YSFAI-15](YSFAI-15.md) | Review 2 on `b94bfc3` | blocker | test/render-orders.test.js:49-67 — Every successful automatic refund in the suite targets ledger index 0. Replacing the desk's refund index with 0 passes all eight tests, even though it can refund the wrong spend on a shared wallet | fixed; both reviews passed on `e38d52f` |
| [YSFAI-15](YSFAI-15.md) | Review 2 on `b94bfc3` | blocker | test/render-orders.test.js:111-114 — The test refunds by hand and only reads the order after final failure. Returning 0 whenever the state is not failed passes all eight tests, contrary to immediate visibility | fixed; both reviews passed on `e38d52f` |
| [YSFAI-15](YSFAI-15.md) | Review 2 on `b94bfc3` | blocker | test/render-orders.test.js:88-100 — The recorder's assert.throws is swallowed by the production log error handler. Moving the callback before settlement passes all eight tests. In that version the callback pays the refund itself, the assertion fails silently and the nested placement never runs. A... | fixed; both reviews passed on `e38d52f` |
| [YSFAI-15](YSFAI-15.md) | Review 2 on `b94bfc3` | nit | test/render-orders.test.js:25 — Relative order passes even with priorities 42 and -3 | fixed; both reviews passed on `e38d52f` |
| [YSFAI-15](YSFAI-15.md) | Review 2 on `b94bfc3` | nit | test/render-orders.test.js:36-46 — Bad resolution and rush are covered, but silently defaulting zero seconds to one passes the suite | fixed; both reviews passed on `e38d52f` |
| [YSFAI-15](YSFAI-15.md) | Review 2 on `b94bfc3` | nit | src/render-orders.js:32-35 and README.md:82-85 — The overflow instructions leave the state and required headroom implicit | fixed; both reviews passed on `e38d52f` |
| [YSFAI-15](YSFAI-15.md) | Review 2 on `e38d52f` | nit | src/wallet.js:191 — The new exported findRefund() promises a copy. The order tests only read its amount, so returning a live ledger entry would go undetected | noted; did not block |

## Pull request

The Codex build and test, the final review and the merge happen on the pull request after this page is written; their results are on the pull request and in Jira.
