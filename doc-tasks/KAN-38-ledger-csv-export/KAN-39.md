<!-- devloop-doc story=KAN-38 task=KAN-39 -->
# KAN-39 · ledgerToCsv(wallet) returns the ledger as RFC 4180 CSV

Story: [KAN-38](README.md) · Jira: KAN-39

| Item | Value |
|---|---|
| Result | done, both reviews passed on `17ddc5e` |
| Fix rounds | 0 |
| Commits | [`6988c07...17ddc5e`](https://github.com/jedikim/cao-devloop-testbed/compare/6988c07a6304b8a01220827efa912de45b0c4ac7...17ddc5e44045336ac8e7717b46af7a1840c4e53b) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- Added `ledgerToCsv(wallet)` and a private `csvField()` helper in `src/wallet.js`, with tests in `test/wallet.test.js`.
- Output: the header `index,type,amount,balance,memo,refund_of`, then one row per ledger entry, oldest first, joined with CRLF. There is no trailing line break, since the criterion says "joined with".
- `refund_of` is set only on refund rows (0 included). An omitted memo is an empty field. A memo containing a comma, double quote, CR or LF is quoted, with quotes doubled. Everything else is written as it is.
- No spreadsheet formula guard: memos starting with `=`, `+`, `-` or `@` are exported unchanged, as the criterion asks. Review 2's nit about testing this was fixed in KAN-40 (`2bcddc3`).
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`17ddc5e`](https://github.com/jedikim/cao-devloop-testbed/commit/17ddc5e44045336ac8e7717b46af7a1840c4e53b) | PASS | PASS |

## Review reports

### Round 1 · Review 1: KAN-39 — PASS

ledgerToCsv() matches every rule: header, CRLF-joined rows oldest first, refund_of only on refunds (including 0), RFC 4180 quoting of memos, header-only for an empty ledger, and no mutation.

Commits: 6988c07..17ddc5e  ·  Checks: npm test PASS (38/38), npm run build PASS

#### Findings
None. Developer's notes checked: no trailing CRLF matches "joined with"; no formula guard matches "other values are written as they are". Both are tested.

### Round 1 · Review 2: KAN-39 — PASS

The export preserves ledger order and values, escapes memo fields correctly, and leaves the wallet unchanged.

Reviewed `6988c07a6304b8a01220827efa912de45b0c4ac7` through `17ddc5e44045336ac8e7717b46af7a1840c4e53b`.

#### Checks
- `npm test` passed all 38 tests on Node.js v24.24.0. `npm run build` checked and imported one source file successfully.
- `git diff --check` passed. The working tree was clean.
- A supplemental check exported 523 entries from a frozen wallet and matched every field using Python's strict CSV reader. The output also matched Python's CSV writer after removing its final CRLF. Cases included adjacent quotes, mixed CR and LF, commas, Unicode, maximum safe amounts, omitted memos, and refunds referencing zero and a later index.
- CRLF appears between records only, consistent with the requested join. Memos starting with `=`, `+`, `-`, and `@` passed through unchanged as requested. Consumers opening untrusted exports in spreadsheets should import memo fields as text.

#### Findings
- [nit] test/wallet.test.js:414 — The existing memo contains an equals sign mid-string, so the suite would miss a change that prefixes formula-like values. — Add literal cases starting with `=`, `+`, `-`, and `@` to the table to preserve the current behavior.
