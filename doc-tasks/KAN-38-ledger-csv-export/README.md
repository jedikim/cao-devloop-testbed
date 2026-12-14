<!-- devloop-doc story=KAN-38 pr=4 tasks=2 -->
# KAN-38 · Export the ledger as CSV

| Item | Value |
|---|---|
| Jira | KAN-38 |
| Pull request | [#4](https://github.com/jedikim/cao-devloop-testbed/pull/4) |
| Branch | `story/KAN-38-ledger-csv-export` |
| Base commit | [`6988c07`](https://github.com/jedikim/cao-devloop-testbed/commit/6988c07a6304b8a01220827efa912de45b0c4ac7) |
| Started | 2026-12-14 00:07:52 UTC |
| Sub-tasks | 2 |
| Team | Claude Fable 5.2 (conductor, final review) · Claude Opus 5.5 (developer) · Claude Sonnet 5.5 (review 1) · GPT-6.3-Astra (review 2, build and test) |

## Why

players and support staff can open a wallet's history in a spreadsheet, and the repository's own rules should say how its task records are kept.

## Acceptance criteria

- ledgerToCsv(wallet) returns RFC 4180 CSV: a header row `index,type,amount,balance,memo,refund_of` and one row per ledger entry, oldest first, lines joined with CRLF. `refund_of` is the refunded entry's index for a refund and empty otherwise; an omitted memo is empty.
- Memo values containing a comma, a double quote, CR or LF are quoted, with quotes doubled; other values are written as they are. An empty ledger gives the header row only.
- ledgerToCsv does not change the wallet.
- AGENTS.md gains a "Task records" section: each Story's pull request adds doc-tasks/<STORY>-<slug>/, written by the kit's story_doc.py; only each sub-task's "What changed" is written by hand; that one commit's message starts with the Story key (`KAN-12: task records`) instead of a sub-task key.
- Tests cover every CSV rule above; `npm test` and `npm run build` pass.

## Sub-tasks

| Sub-task | Summary | Last commit | Fix rounds | Review 1 | Review 2 |
|---|---|---|---|---|---|
| [KAN-39](KAN-39.md) | ledgerToCsv(wallet) returns the ledger as RFC 4180 CSV | [`17ddc5e`](https://github.com/jedikim/cao-devloop-testbed/commit/17ddc5e44045336ac8e7717b46af7a1840c4e53b) | 0 | PASS | PASS |
| [KAN-40](KAN-40.md) | AGENTS.md gains a "Task records" section | [`2bcddc3`](https://github.com/jedikim/cao-devloop-testbed/commit/2bcddc3c793634aff582535e63e4b157cd007f92) | 0 | PASS | PASS |

## Found in review

| Where | Review | Severity | Finding | Outcome |
|---|---|---|---|---|
| [KAN-39](KAN-39.md) | Review 2 on `17ddc5e` | nit | test/wallet.test.js:414 — The existing memo contains an equals sign mid-string, so the suite would miss a change that prefixes formula-like values. | noted; did not block |

## Pull request

The Codex build and test, the final review and the merge happen on the pull request after this page is written; their results are on the pull request and in Jira.
