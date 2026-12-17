<!-- devloop-doc story=YSFAI-5 task=YSFAI-8 -->
# YSFAI-8 · List every error in the README and test that none is missing

Story: [YSFAI-5](README.md) · Jira: YSFAI-8

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `ac1d389` |
| Fix rounds | 1 |
| Commits | [`ebefd55...ac1d389`](https://github.com/jedikim/cao-devloop-testbed/compare/ebefd556306ec1da7d480fd36b4d0e85d614b281...ac1d38963316a7a8efdd2b0da82cddca89d51676) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- `README.md` has an "Errors" table (Error, Thrown by, When). It covers every `TypeError` and `RangeError` case found from each `throw` and assert helper in `src/`, and each custom error class with its fields and module path, including both `RefundError` codes. No change in `src/`.
- `test/readme-errors.test.js` imports every `.js` file under `src/` and keeps exports that subclass `Error`. Each class needs its own row: the whole first cell equals the name and "Thrown by" names its module. The test fails if no classes or no table are found.
- Review 2 fix (`ac1d389`): `parseErrorTable()` ignores fenced code and needs a valid delimiter row. All checks use its rows. Regression cases cover a missing delimiter row, a fenced table, `UnknownJobError$V2` and a same-named class in another file.
- Known and not fixed (review 1 nit, did not block): a table indented by 4 or more spaces, which Markdown shows as code, would still be accepted.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`7e4eeae`](https://github.com/jedikim/cao-devloop-testbed/commit/7e4eeaedbec4c3e7ec33cbd23f2acfc2a1c1a691) | PASS | FAIL |
| 2 | [`ac1d389`](https://github.com/jedikim/cao-devloop-testbed/commit/ac1d38963316a7a8efdd2b0da82cddca89d51676) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-8 — PASS

The README error table is true to the throws and assert helpers in src/, and the test discovers exported error classes itself and requires a row for each.

Commits: ebefd55..7e4eeae  ·  Checks: npm test PASS (93/93), npm run build PASS

#### Findings
None. Checked: every throw in src/wallet.js and src/render-queue.js has its case in the table, including those through assertPoints, assertPositiveAmount, assertMemo, assertLedgerIndex, assertId, assertObject and assertPositiveInteger; both RefundError codes are described; "thrown before anything changes" holds. The new test was run against altered copies and fails when a row is removed (with the name still mentioned elsewhere), when a new Error subclass is added in a nested file, when there is no table and when there are no classes. Both review-2 points from YSFAI-7 are fixed (README no longer counts modules; the CSV is asserted while the retried job waits). No src/ change, no dependency; AGENTS.md is still true.

### Round 1 · Review 2: YSFAI-8 — FAIL

The error coverage test can pass without a rendered table or without a distinct row for each exported error class.

Reviewed `ebefd556306ec1da7d480fd36b4d0e85d614b281` through `7e4eeaedbec4c3e7ec33cbd23f2acfc2a1c1a691`.

#### Checks
- `npm test` passed all 93 tests. `npm run build` checked and imported all three source files. `git diff --check` passed and the working tree was clean.
- No source or dependency changes. Both YSFAI-7 nits are fixed. Compared the table with throw sites and validators in both modules, including both RefundError codes and the spend limit check before the balance check.
- In-memory probes correctly failed for an absent table, zero discovered classes, a new uniquely named nested error, and a removed row with a prose mention elsewhere. The counterexamples below all passed unexpectedly.

#### Findings
- [blocker] test/readme-errors.test.js:52 — Deleting just the Markdown divider below the header, or wrapping the table in a fenced code block, leaves no rendered error table. All three tests still pass. — Ignore fenced content, require a valid header and matching delimiter row, and use the parsed table rows for all checks including RefundError codes. Add regression cases for both inputs.
- [blocker] test/readme-errors.test.js:58 — Replacing the entire first cell `UnknownJobError` with `UnknownJobError$V2` still passes because only the initial word is compared. The name-only Set at line 67 also lets a distinct class exported as UnknownJobError from a nested file reuse the existing row. — Compare the complete normalized first cell and require a distinct row per discovered class. Use the module path in the second column to distinguish collisions. Add regression cases for both.
- [nit] README.md:59 — The introduction implies the modules export TypeError and RangeError too. — Specify that only custom errors are exported, and that built-ins come from JavaScript.
- [nit] README.md:76 — The maxAttempts and priority rows omit the defaulting step. Both missing and explicitly undefined values are accepted, as are undefined memos. — Say that omitted or undefined optional values use their defaults before validation.

### Round 2 · Review 1: YSFAI-8 — PASS (round 2)

Both blockers from review 2 are fixed: the test accepts only a rendered-form table outside fenced code and requires a distinct row per discovered class.

Commits: ebefd55..ac1d389  ·  Checks: npm test PASS (99/99), npm run build PASS

#### Earlier findings (review 2, 7e4eeae)
- [blocker] missing delimiter row or fenced table passed — FIXED, with regression cases.
- [blocker] partial first-cell match and same-name classes sharing a row — FIXED (whole cell plus module path, one row per class), with regression cases.
- [nit] intro implied built-ins are exported — FIXED.
- [nit] defaulting of maxAttempts, priority and undefined values — FIXED in the text above the table.

#### Findings
- [nit] test/readme-errors.test.js:83 — header and row lines are trimmed before matching, so a table indented by 4+ spaces (an indented code block, not rendered) would still be accepted; outside the four required inputs — match `/^ {0,3}\|/` on the header line if this is touched again.

Checked: whole range; no src/ change, no dependency; regression cases use in-memory README texts and class lists, no probe files in src/. Against altered copies of the real repository the test fails for: delimiter removed, table fenced, suffixed first cell, same-name class in a nested file, removed row with a mention elsewhere, no table, no classes.

### Round 2 · Review 2: YSFAI-8 — PASS

The revised test rejects all four earlier counterexamples. The README distinguishes built-in and exported errors and explains defaults for omitted and undefined values.

Reviewed both commits from `ebefd556306ec1da7d480fd36b4d0e85d614b281` through `ac1d38963316a7a8efdd2b0da82cddca89d51676`.

#### Checks
- `npm test` passed all 99 tests. `npm run build` checked and imported all three source files. `git diff --check` passed and the working tree was clean.
- Compared the table and surrounding text with the wallet and queue throw sites, helper validation, defaults, error fields and both RefundError codes. No source or dependency changes. Both requested YSFAI-7 follow-ups are present.
- Independently replayed missing and malformed delimiters, backtick and tilde fences, a suffixed first cell and a same-name class in a nested module. Each caused the expected failure. Adding the nested class's own row restored success.
- The test also rejected an absent table, zero discovered classes, an undocumented new class, a removed row with the name in prose and a missing refund code. CRLF input passed. All probes ran in memory.

#### Findings
Both prior blockers and both documentation nits are resolved. No additional findings beyond Review 1's note about indented code blocks.
