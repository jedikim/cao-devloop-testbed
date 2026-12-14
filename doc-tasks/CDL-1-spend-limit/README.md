<!-- devloop-doc story=CDL-1 pr=5 tasks=4 -->
# CDL-1 · Limit how many points one spend can use

| Item | Value |
|---|---|
| Jira | CDL-1 |
| Pull request | [#5](https://github.com/jedikim/cao-devloop-testbed/pull/5) |
| Branch | `story/CDL-1-spend-limit` |
| Base commit | [`0499df3`](https://github.com/jedikim/cao-devloop-testbed/commit/0499df33782f211908cf0a84c4a52dfe1a4f1383) |
| Started | 2026-12-14 00:24:16 UTC |
| Sub-tasks | 4 |
| Team | Claude Fable 5.2 (conductor, final review) · Claude Opus 5.5 (developer) · Claude Sonnet 5.5 (review 1) · GPT-6.3-Astra (review 2, build and test) |

## Why

one mistaken or abusive spend can empty a whole wallet. Product wants a cap on each single spend.

## Acceptance criteria

- A wallet can be created with a spend limit. `spend()` with an amount above the limit throws a `SpendLimitError` carrying the limit and the requested amount, and leaves the wallet unchanged.
- A wallet created without a limit uses the default limit. The default value is a product decision: a person decides it before it is coded.
- `charge()`, `refund()`, `summary()` and `ledgerToCsv()` behave as before.
- After the release, a person tells the support team about the new limit.

## Sub-tasks

| Sub-task | Summary | Done by | Last commit | Fix rounds | Review 1 | Review 2 |
|---|---|---|---|---|---|---|
| [CDL-2](CDL-2.md) | Decide the default spend limit (product decision) | person | — | — | — | — |
| [CDL-3](CDL-3.md) | A wallet can be created with a spend limit; spend() above it throws SpendLimitError | AI | [`d35073f`](https://github.com/jedikim/cao-devloop-testbed/commit/d35073f1c34bf8398e57ea5ff3a79186d26cf1e0) | 0 | PASS | PASS |
| [CDL-4](CDL-4.md) | A wallet created without a limit uses the default spend limit; other functions behave as before | AI | [`ca177f1`](https://github.com/jedikim/cao-devloop-testbed/commit/ca177f106dc2f25305420a3931f6dd1d42aa7819) | 0 | PASS | PASS |
| [CDL-5](CDL-5.md) | Tell the support team about the new spend limit (after the release) | person, after merge | — | — | — | — |

## Found in review

The reviews found nothing to report.

## Pull request

The Codex build and test, the final review and the merge happen on the pull request after this page is written; their results are on the pull request and in Jira.
