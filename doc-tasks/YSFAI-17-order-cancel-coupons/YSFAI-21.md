<!-- devloop-doc story=YSFAI-17 task=YSFAI-21 -->
# YSFAI-21 · 주문 내역 CSV에 쿠폰 코드 열을 추가한다

Story: [YSFAI-17](README.md) · Jira: YSFAI-21

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `3d3dd33` |
| Fix rounds | 0 |
| Commits | [`b1b9d54...3d3dd33`](https://github.com/jedikim/cao-devloop-testbed/compare/b1b9d54f4c7b69f397b67fd2b58a78b85e41c7b4...3d3dd33c78dea26104415392e87dc848648f9308) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
`orders.toCsv()` ends with a `coupon` column (`number,price,state,refunded,coupon`). An order without a coupon gets an empty cell, and quoting is left to `src/csv.js`.
The coupon shows in every state, also after its use was given back. `orders.queue.toCsv()` is unchanged.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`3d3dd33`](https://github.com/jedikim/cao-devloop-testbed/commit/3d3dd33c78dea26104415392e87dc848648f9308) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-21 — PASS

Orders CSV gets a last `coupon` column via the existing formatCsv(); empty without a coupon; all points tested.

Commits: b1b9d54..3d3dd33  ·  Checks: npm test pass (164/164), npm run build pass

#### Findings
none

### Round 1 · Review 2: YSFAI-21 — PASS

The orders export appends the coupon using the existing CSV formatter. The first four columns and the queue export remain unchanged. Tests cover every order state, including refunded orders after the coupon use returns.

#### Checks
- Reviewed b1b9d54f4c7b69f397b67fd2b58a78b85e41c7b4..3d3dd33c78dea26104415392e87dc848648f9308, the YSFAI-21 commit prefix and review 1.
- `git diff --check` passed. `npm test` passed all 164 tests. `npm run build` checked and imported all eight source files.
- Independently parsed both CSV exports with Python's strict CSV reader. Separate CR and LF, combined delimiters and quotes, whitespace, Unicode and an omitted coupon all round-tripped correctly, including cancellation after retry.
- Removing the coupon column from the README header in memory made the README test fail as required. The checkout remained clean.

#### Findings
None.
