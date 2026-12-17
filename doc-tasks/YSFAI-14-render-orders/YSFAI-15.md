<!-- devloop-doc story=YSFAI-14 task=YSFAI-15 -->
# YSFAI-15 · Take render orders and refund an order whose job finally fails

Story: [YSFAI-14](README.md) · Jira: YSFAI-15

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `e38d52f` |
| Fix rounds | 2 |
| Commits | [`e7fd9ba...e38d52f`](https://github.com/jedikim/cao-devloop-testbed/compare/e7fd9bac9087568d6275a8b3ba3787f6389f9064...e38d52f62b3208857310a9aba376dc55a2437ae2) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- New `src/render-orders.js` `createRenderOrders()`: `place()` runs renderPrice, spend, then queue.add (rush priority 1). The desk's own log follows each order's state and tries `refund()` once on the final failure, then forwards the entry to the caller's log, ignoring its errors. `orders.queue` has no `add`.
- `refunded` is read from the ledger through the new `findRefund()` in `src/wallet.js`, also used by `refund()`. A refund that cannot be made stays visible as refunded 0. The queue's log check is shared as `assertOptionalJobLog()`. Review 2's last nit (a test of `findRefund()` itself) was done in YSFAI-16.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`3bcf576`](https://github.com/jedikim/cao-devloop-testbed/commit/3bcf57610ff1782133b9dbf4af794b7de614ec1a) | FAIL | — |
| 2 | [`b94bfc3`](https://github.com/jedikim/cao-devloop-testbed/commit/b94bfc39db6033b361cca3262c2ba0dccd5697f1) | PASS | FAIL |
| 3 | [`e38d52f`](https://github.com/jedikim/cao-devloop-testbed/commit/e38d52f62b3208857310a9aba376dc55a2437ae2) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-15 — FAIL

The orders and the refund logic work as specified; a required README sentence is missing, and nothing tests that the caller's log still gets every entry.

Commits: e7fd9ba..3bcf576  ·  Checks: npm test PASS (133/133), npm run build PASS

#### Findings
- [blocker] README.md:82 — the acceptance requires JSDoc and README to say what happens in both special cases. The README covers only the refund that cannot be made; it never says that a spend refunded by hand before the final failure is not paid a second time and that `refunded` then shows the price (the JSDoc does) — add after the "once" sentence: "If the spend was already refunded by hand, it is not paid a second time and `refunded` shows the price."
- [blocker] src/render-orders.js:74 with test/render-orders.test.js — "a caller's `log` still gets every entry" has no test that fails without it (AGENTS.md: every behaviour change comes with one). Verified: with the line changed to `if (entry.kind === 'failed') log?.record(entry);` all 133 tests still pass — add a test that passes a `createJobLog()` as `log`, runs add, next, fail with a retry, next, final fail, and a second order to completion, and asserts the whole `log.entries()` with all five kinds in order.
- [nit] README.md:83-84 and src/render-orders.js:31-32 — "shows `failed` with `refunded` 0 and can be refunded by hand" reads as if `refunded` follows that later refund, but the order is settled for good. Reproduced: after the overflow case, a successful `refund(wallet, order.ledgerIndex, 'by hand')` leaves `orders.get(1).refunded` at 0 — say in README and JSDoc that `refunded` stays 0 after a later refund by hand.

#### Checked and fine
Rejected orders leave wallet, queue, log and number unchanged; nothing after spend() can fail; refundOf is the order's spend entry; retry, pool time-out, several orders and several wallets; UnknownOrderError and the RangeError for an invalid number; the job log check is shared with an unchanged message and has no second copy in src/; no existing test changed; no dependency; AGENTS.md is still true. In addition, a randomized run (40,000 sequences with three wallets, retries, rush orders and a caller log that throws or charges wallets) found no order with a missing, extra or wrong refund.

### Round 2 · Review 1: YSFAI-15 — PASS (round 2)

Both blockers and the nit from round 1 are fixed, and `refunded` follows the wallet's ledger as the amended acceptance requires.

Commits: e7fd9ba..b94bfc3  ·  Checks: npm test PASS (134/134), npm run build PASS

#### Earlier findings (3bcf576)
- [blocker] README silent on a spend refunded by hand before — FIXED: README and JSDoc state both special cases.
- [blocker] no test that the caller's log gets every entry — FIXED: with forwarding cut down to `failed` entries, the suite now fails.
- [nit] `refunded` stayed 0 after a later refund by hand — FIXED in the code, with a test.

#### Findings
- [nit] src/render-orders.js:82 — the lookup `e.type === 'refund' && e.refundOf === ledgerIndex` is the same predicate refund() uses at src/wallet.js:205; the two must change together for `refunded` to stay right — export a small helper from src/wallet.js (for example `refundEntryOf(wallet, index)`) and use it in both places, now or when either is next touched.

#### Checked
Whole range read again, including the shared job log check in src/validate.js and src/render-queue.js. No existing test file is modified or deleted; no dependency; AGENTS.md is still true. Randomized run (40,000 sequences with three wallets, retries, rush orders, about 189,000 refunds by hand before and after the outcome, and a caller log that throws or charges wallets): every order had exactly the expected refund entries and `refunded` value.

### Round 2 · Review 2: YSFAI-15 — FAIL

The implementation passed independent checks. Three required refund behaviors lack effective regression coverage. All eight order tests passed with each of the three faults below introduced separately in memory.

#### Checks

- Reviewed e7fd9bac9087568d6275a8b3ba3787f6389f9064..b94bfc39db6033b361cca3262c2ba0dccd5697f1 and the first review. Clean tree, git diff --check passed, no existing test or dependency changes.
- npm test passed 134 with zero failures or skips. npm run build checked and imported eight source files.
- On the unchanged head, 46 queue and pool scenarios passed with one to three attempts, a throwing recorder, manual refunds at different stages and overflow recovery. Also checked nonzero spend indices, a 230-point rush order, exact priorities, callbacks that place another order or fill the wallet, and failed placement with an existing running order.
- Used an in-memory Node loader to check the order tests against individual regressions. No working tree files changed. The shared refund lookup from Review 1 is already scheduled for YSFAI-16.

#### Findings

- [blocker] test/render-orders.test.js:49-67 — Every successful automatic refund in the suite targets ledger index 0. Replacing the desk's refund index with 0 passes all eight tests, even though it can refund the wrong spend on a shared wallet — Finally fail a later order on the same wallet with an earlier unrelated spend or completed order. Use different prices and assert the exact refundOf, amount, balance and both orders' refunded values.
- [blocker] test/render-orders.test.js:111-114 — The test refunds by hand and only reads the order after final failure. Returning 0 whenever the state is not failed passes all eight tests, contrary to immediate visibility — Immediately after refund and before failNext, assert that get(order.number) shows waiting with refunded equal to order.price. Keep the subsequent no-double-payment check.
- [blocker] test/render-orders.test.js:88-100 — The recorder's assert.throws is swallowed by the production log error handler. Moving the callback before settlement passes all eight tests. In that version the callback pays the refund itself, the assertion fails silently and the nested placement never runs. A callback that fills the wallet could prevent the desk's refund — Capture the observed state, refunded amount, duplicate-refund error code and nested order number in the callback. Assert outside it that they are failed, 50, ALREADY_REFUNDED and 2. A separate callback charging the remaining headroom on failure can directly check that it cannot block settlement.
- [nit] test/render-orders.test.js:25 — Relative order passes even with priorities 42 and -3 — Assert the rush and ordinary job priorities are exactly 1 and 0.
- [nit] test/render-orders.test.js:36-46 — Bad resolution and rush are covered, but silently defaulting zero seconds to one passes the suite — Add zero seconds and a price overflow to the rejection table and retain the unchanged-state checks.
- [nit] src/render-orders.js:32-35 and README.md:82-85 — The overflow instructions leave the state and required headroom implicit — State that the job remains failed with refunded 0 until there is room for a manual refund at ledgerIndex.

### Round 3 · Review 1: YSFAI-15 — PASS (round 3)

All three coverage blockers and the nits from review 2 are fixed, and the refund lookup is now shared.

Commits: e7fd9ba..e38d52f  ·  Checks: npm test PASS (134/134), npm run build PASS

#### Earlier findings
- [blocker, review 2] refund index hardcoded to 0 passed the tests — FIXED: verified, that fault now fails a test.
- [blocker, review 2] hiding a refund by hand until `failed` passed the tests — FIXED: verified, that fault now fails a test.
- [blocker, review 2] running the caller's log before the refund passed the tests — FIXED: verified, that fault now fails a test; the callback's observations are asserted outside it.
- [nit, review 2] exact priorities; zero seconds and price overflow — FIXED: priorities 42/-3 and zero seconds defaulting to one each fail a test; the overflow row is in the rejection table.
- [nit, review 2] overflow instructions in README and JSDoc — FIXED.
- [nit, review 1 round 2] duplicated refund lookup — FIXED: findRefund() in src/wallet.js is used by refund() and the orders, with the same predicate as before and no change to refund()'s tests.
- [blockers, review 1 round 1] README sentence on a refund by hand; caller's log gets every entry — still fixed.

#### Findings
None.

#### Checked
Whole range. No existing test file is modified or deleted; no dependency; AGENTS.md is still true. Each fault named above was put into a temporary copy of the head and the full suite run against it.

### Round 3 · Review 2: YSFAI-15 — PASS

All three previous blockers are resolved. Both order reads and duplicate refund checks use findRefund(). The existing refund behavior matched the base commit.

#### Checks

- Reviewed the full diff from e7fd9bac9087568d6275a8b3ba3787f6389f9064 to e38d52f62b3208857310a9aba376dc55a2437ae2. Clean tree, git diff --check passed, no existing tests modified and no dependency change.
- npm test passed all 134 tests with zero failures or skips. npm run build checked and imported eight source files.
- Reintroduced each earlier regression separately in memory. Hardcoding refund index 0 failed the multiple-order test. Hiding a manual refund until final failure failed the waiting-state assertion. Forwarding to the caller before settlement failed the callback test. Its observations are now checked outside the callback, including the duplicate-refund code and nested order number. A separate callback fills the wallet after settlement.
- Four more independent changes each failed a test as expected. These changed the priorities, accepted zero seconds, masked price overflow or forwarded only final failures. README and JSDoc now explain the failed state, zero refunded amount and manual recovery after overflow.
- Compared 4,823 refund calls with the base, including 520 successes, duplicate spends, invalid indices and memos, negative zero and balance overflow. Return values, error names, classes, messages and fields, balances and ledgers matched. Mutating 78 returned refund copies left the source records intact. Compared 21 queue option cases with the base as well.
- Passed 40 additional direct queue and worker timeout scenarios using a throwing log, a nonzero spend index, rush pricing, retries, manual refunds and overflow recovery. Each order ended with exactly one matching refund after any required recovery.

#### Findings

- [nit] src/wallet.js:191 — The new exported findRefund() promises a copy. The order tests only read its amount, so returning a live ledger entry would go undetected — Add a test that observes undefined before refund, changes the returned copy after refund and verifies both the ledger and a second lookup remain unchanged.
