<!-- devloop-doc story=CDL-1 task=CDL-3 -->
# CDL-3 · A wallet can be created with a spend limit; spend() above it throws SpendLimitError

Story: [CDL-1](README.md) · Jira: CDL-3

| Item | Value |
|---|---|
| Result | done, both reviews passed on `d35073f` |
| Fix rounds | 0 |
| Commits | [`0499df3...d35073f`](https://github.com/jedikim/cao-devloop-testbed/compare/0499df33782f211908cf0a84c4a52dfe1a4f1383...d35073f1c34bf8398e57ea5ff3a79186d26cf1e0) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- `createWallet(initial, options)` in `src/wallet.js` accepts `{ spendLimit }`, a non-negative safe integer (else `RangeError`), and stores it as `wallet.spendLimit`. Options that are not an object throw `TypeError`, so `createWallet(10, 5)` is not silently ignored.
- `spend()` above the limit throws the new `SpendLimitError` (`limit`, `requested`) and leaves the wallet unchanged. Exactly the limit is allowed.
- The limit is checked after amount and memo validation and before the balance, so an over-limit spend with too little balance reports `SpendLimitError`.
- In this task a wallet without a limit had no cap. CDL-4 replaced that with the default limit. Tests are in `test/wallet.test.js`.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`d35073f`](https://github.com/jedikim/cao-devloop-testbed/commit/d35073f1c34bf8398e57ea5ff3a79186d26cf1e0) | PASS | PASS |

## Review reports

### Round 1 · Review 1: CDL-3 — PASS

createWallet(initial, { spendLimit }) works; spend() above the limit throws SpendLimitError (limit, requested) with the wallet unchanged; spending exactly the limit works; a wallet without a limit behaves as before.

Commits: 0499df3..d35073f  ·  Checks: npm test PASS (45/45), npm run build PASS

#### Findings
None. Developer's notes checked:
1. Limit after amount/memo validation and before the balance: correct, and tested ("checked before the balance").
2. The new `spendLimit` property: history(), summary() and ledgerToCsv() read only ledger/balance, so their output is unchanged; the existing equality tests pass.
3. createWallet(10, 5) throws TypeError and invalid limits throw RangeError; both are tested. createWallet(initial) callers are unaffected.

### Round 1 · Review 2: CDL-3 — PASS

Each spend is capped independently. Over-limit requests report the limit and requested amount without changing the wallet. Exact-limit spends succeed with sufficient funds.

Reviewed `0499df33782f211908cf0a84c4a52dfe1a4f1383` through `d35073f1c34bf8398e57ea5ff3a79186d26cf1e0`.

#### Checks
- `npm test` passed all 45 tests. `npm run build` checked and imported one source file successfully.
- `git diff --check` passed and the working tree was clean.
- Supplemental Node assertions passed for 840 combinations of balance, limit, amount and memo, including zero and the safe integer boundary. Amount and memo validation take precedence over the limit, which takes precedence over insufficient funds. Each rejection preserved the entire wallet.
- Confirmed that `createWallet(10, 5)` throws TypeError. The supported second argument is an options object. Changing that object after creation leaves the wallet's limit unchanged.
- A one-argument call creates an uncapped wallet with its own `spendLimit` property set to `undefined`. Equivalent transactions on capped and uncapped wallets produced identical history, summary and CSV output.

#### Findings
None.
