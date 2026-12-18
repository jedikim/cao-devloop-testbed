<!-- devloop-doc story=YSFAI-24 pr=13 tasks=3 -->
# YSFAI-24 · Transfer points between two wallets

| Item | Value |
|---|---|
| Jira | YSFAI-24 |
| Pull request | [#13](https://github.com/jedikim/cao-devloop-testbed/pull/13) |
| Branch | `story/YSFAI-24-wallet-transfer` |
| Base commit | [`bea8fef`](https://github.com/jedikim/cao-devloop-testbed/commit/bea8fef686de296bb8a2f56dfaa3a8ad148d97e4) |
| Started | 2026-12-18 04:55:21 UTC |
| Work items | 3 |
| Team | conductor: Claude Fable 5.2 · developer: Claude Opus 5.5 medium · developer_hard: Claude Opus 5.5 xhigh · reviewer: GPT-6.3-Astra medium · reviewer_hard: GPT-6.3-Astra high · filter: Claude Sonnet 5.5 low · filter_hard: Claude Opus 5.5 medium |

## Why

Add transfer(from, to, amount, memo) to src/wallet.js: it moves amount points from one wallet to another. The sender follows the rules of spend(), the receiver the overflow rule of charge(). A transfer either changes both wallets or neither.

## Acceptance criteria

- transfer(from, to, amount, memo) takes exactly amount points from the sender and adds them to the receiver, returns the two new balances, and records a transfer-out entry on the sender and a transfer-in entry on the receiver (amount, balance, memo).
- When a transfer fails for any reason (invalid amount or memo, above the sender's spend limit, not enough points, the receiver's balance would exceed Number.MAX_SAFE_INTEGER, the same wallet on both sides), the balance and the ledger of both wallets are exactly as before.
- The existing error types are reused: SpendLimitError, InsufficientPointsError, RangeError, TypeError. Sending to the same wallet throws a RangeError.
- refund() refuses a transfer-out or transfer-in entry with a RefundError and changes nothing.
- summary() totals the two new types, and ledgerToCsv() exports them; wallets without transfers give the same output as before.
- The README describes transfer() with an example and lists its errors in the Errors table. npm test and npm run build pass.

## Work items

| Key | Type | Summary | Done by | Last commit | Fix rounds | Review | Filter |
|---|---|---|---|---|---|---|---|
| [YSFAI-25](YSFAI-25.md) | Task | Add transfer(from, to, amount, memo) to the wallet | AI, hard lane | [`1486872`](https://github.com/jedikim/cao-devloop-testbed/commit/1486872e8b34771718b1120e2b697a1c945e1ea9) | 1 | PASS | PASS |
| [YSFAI-26](YSFAI-26.md) | Task | refund(), summary() and ledgerToCsv() know transfer entries | AI, normal lane | [`405822e`](https://github.com/jedikim/cao-devloop-testbed/commit/405822e49149a2afa21feec96166b1d52acb4804) | 0 | PASS | PASS |
| [YSFAI-27](YSFAI-27.md) | Task | README: describe transfer() and its errors | AI, normal lane | [`7aa669b`](https://github.com/jedikim/cao-devloop-testbed/commit/7aa669bc0cde9c2b35a9b80833e7c4dd1311d3e0) | 1 | PASS | PASS |

## Found in review

| Where | Review | Severity | Finding | Outcome |
|---|---|---|---|---|
| [YSFAI-25](YSFAI-25.md) | Filter on `df12545` | blocker | test/wallet.test.js:651 — Acceptance point "the sender follows the spend limit (SpendLimitError)" is not guarded for a sender who has the points: every SpendLimitError test (lines 651 and 671) also asks for more than the sender's balance (31 > 25, 11 > 5). The reviewer's mutation (enforce the lim... | fixed; the reviews passed on `1486872` |
| [YSFAI-27](YSFAI-27.md) | Filter on `4185abe` | blocker | test/readme-errors.test.js:215 — the README prose on transfer() (both wallets or neither; transferredOut/transferredIn only for a wallet with transfers; refund refused) is an acceptance point no test notices if deleted; existing tests at lines 163 and 184 check README prose with linesOutsideFence... | fixed; the reviews passed on `7aa669b` |

## Pull request

The build and test, the acceptance review and the merge happen on the pull request after this page is written; their results are on the pull request and in Jira.
