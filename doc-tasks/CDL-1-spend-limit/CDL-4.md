<!-- devloop-doc story=CDL-1 task=CDL-4 -->
# CDL-4 · A wallet created without a limit uses the default spend limit; other functions behave as before

Story: [CDL-1](README.md) · Jira: CDL-4

| Item | Value |
|---|---|
| Result | done, both reviews passed on `ca177f1` |
| Fix rounds | 0 |
| Commits | [`d35073f...ca177f1`](https://github.com/jedikim/cao-devloop-testbed/compare/d35073f1c34bf8398e57ea5ff3a79186d26cf1e0...ca177f106dc2f25305420a3931f6dd1d42aa7819) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- `src/wallet.js` exports `DEFAULT_SPEND_LIMIT = 10000`, the value decided on CDL-2. `createWallet()` uses it when `spendLimit` is omitted or `undefined`; a wallet's own limit, below or above it, is kept.
- `wallet.spendLimit` is now always a number, so `spend()` simply checks `amount > wallet.spendLimit`. `charge()`, `refund()`, `summary()` and `ledgerToCsv()` are unchanged, and tested with the default, 0, 100 and 50000 limits.
- In `test/wallet.test.js`, two summary tests that spend `MAX_SAFE_INTEGER` now create those wallets with `spendLimit: MAX_SAFE_INTEGER`; their assertions are unchanged. CDL-3's "no cap" test was replaced by the default-limit tests.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`ca177f1`](https://github.com/jedikim/cao-devloop-testbed/commit/ca177f106dc2f25305420a3931f6dd1d42aa7819) | PASS | PASS |

## Review reports

### Round 1 · Review 1: CDL-4 — PASS

Wallets without their own limit get DEFAULT_SPEND_LIMIT (exported, 10000); own limits (below or above) are kept; charge/refund/summary/ledgerToCsv are unaffected.

Commits: d35073f..ca177f1  ·  Checks: npm test PASS (51/51), npm run build PASS

#### Findings
None. Existing-test audit of the full test diff:
- The two summary MAX tests: only the wallet creation changed (adds { spendLimit: MAX }); every assertion is untouched.
- "a wallet created without a limit has no cap, as before": removed and replaced as expected; its MAX-spend case lives on in "a wallet keeps its own limit" with an explicit MAX limit.
- No other existing test changed. The only other test edit is the import line.
Notes: `spendLimit: undefined` now means the default; null, negative and non-integer limits are still rejected (existing invalid-limit test). The refund-above-limit and charge-above-limit cases are tested.

### Round 1 · Review 2: CDL-4 — PASS

Wallets default to the exported DEFAULT_SPEND_LIMIT of 10,000 points. Explicit limits from zero through Number.MAX_SAFE_INTEGER are preserved. Over-limit spends carry both error fields and leave the wallet unchanged.

Reviewed `d35073f1c34bf8398e57ea5ff3a79186d26cf1e0` through `ca177f106dc2f25305420a3931f6dd1d42aa7819`.

#### Checks
- `npm test` passed all 51 tests. `npm run build` checked and imported one source file successfully.
- `git diff --check` passed and the working tree was clean.
- Verified the default has one definition in source. Two consecutive spends of exactly 10,000 succeeded on a wallet starting at 20,000.
- Compared 60 cases with the base implementation. Charges, refunds, history, summary results and overflow errors, and CSV matched for equivalent transactions. Rejected spends preserved the wallet and reported the expected limit and request.

#### Existing tests
The two summary boundary tests change only the wallet setup to permit maximum-sized spends. Their assertions are intact. New default-limit tests replace the obsolete uncapped behavior and retain all previous creation forms. The maximum spend still runs with an explicit maximum limit.

#### Findings
None.
