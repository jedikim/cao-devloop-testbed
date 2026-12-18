<!-- devloop-doc story=YSFAI-24 task=YSFAI-27 -->
# YSFAI-27 · README: describe transfer() and its errors

Story: [YSFAI-24](README.md) · Jira: YSFAI-27

| Item | Value |
|---|---|
| Type | Task |
| Result | done, the reviews passed on `7aa669b` |
| Fix rounds | 1 |
| Commits | [`405822e...7aa669b`](https://github.com/jedikim/cao-devloop-testbed/compare/405822e49149a2afa21feec96166b1d52acb4804...7aa669bc0cde9c2b35a9b80833e7c4dd1311d3e0) |
| Lane | normal |
| Developer | Claude Opus 5.5 medium |
| Review | GPT-6.3-Astra medium |
| Filter | Claude Sonnet 5.5 low |

## What changed

<!-- what-changed:start -->
`README.md` has a new "Wallet transfer example" section: what `transfer()` does, that it changes both wallets or neither, that a transfer cannot be refunded, and the `summary()` transfer totals. It includes an example whose printed results `test/readme.test.js` checks. The README test helper now finds an example by a marker (`exampleUsing`), so both examples share it.
The Errors table lists what `transfer()` throws, and the `RefundError` and `summary()` rows cover transfer entries. `test/readme-errors.test.js` checks those rows. A test of the README prose on transfers was added after review.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review | Filter |
|---|---|---|---|
| 1 | [`4185abe`](https://github.com/jedikim/cao-devloop-testbed/commit/4185abe3b850c5e34f45d535ba82cdd3bb3e8f8c) | FAIL | FAIL |
| 2 | [`7aa669b`](https://github.com/jedikim/cao-devloop-testbed/commit/7aa669bc0cde9c2b35a9b80833e7c4dd1311d3e0) | PASS | PASS |

## Review reports

### Round 1 · Review: YSFAI-27 — FAIL

The README matches the wallet implementation and the example prints all three expected lines. The required prose has no regression coverage.

Commits: 405822e..4185abe  ·  Checks: npm test 181 passed, npm run build passed (8 files)

#### Findings
- [blocker] test/readme-errors.test.js:215 — Delete README.md lines 34–41 in a copy and run npm test. All 181 tests still pass even though the README no longer states that both wallets change or neither does, or that both transfer totals appear only for wallets with transfers. Add a focused prose test using the existing linesOutsideFences(README) pattern to check those guarantees outside the example and table.

In a temporary copy, changing the printed sender balance and removing transferredIn from the summary error row each failed the corresponding test.

### Round 1 · Filter: YSFAI-27 — FAIL

kept 1, dropped 0

Commits: 405822e..4185abe  ·  Review: FAIL

#### Findings
- [blocker] test/readme-errors.test.js:215 — the README prose on transfer() (both wallets or neither; transferredOut/transferredIn only for a wallet with transfers; refund refused) is an acceptance point no test notices if deleted; existing tests at lines 163 and 184 check README prose with linesOutsideFences(README) — add one such test for those statements.

### Round 2 · Review: YSFAI-27 — PASS

The README describes transfers, refunds, summary totals and errors accurately. The runnable example prints all three expected results.

Commits: 405822e..7aa669b  ·  Checks: npm test 182 passed, npm run build passed (8 files)

#### Findings
No outstanding findings. The previous blocker is fixed at test/readme-errors.test.js:215. In a temporary copy, deleting README.md lines 34–41, changing the both-wallets guarantee, and changing the summary key condition each failed the new prose test independently. Changing the printed sender balance failed the example test.

### Round 2 · Filter: YSFAI-27 — PASS

kept 0, dropped 0

Commits: 405822e..7aa669b  ·  Review: PASS

#### Findings
None.
