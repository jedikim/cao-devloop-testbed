<!-- devloop-doc story=YSFAI-5 pr=8 tasks=3 -->
# YSFAI-5 · Export the render queue's jobs as CSV and list the library's errors

| Item | Value |
|---|---|
| Jira | YSFAI-5 |
| Pull request | [#8](https://github.com/jedikim/cao-devloop-testbed/pull/8) |
| Branch | `story/YSFAI-5-render-queue-csv` |
| Base commit | [`2910ee0`](https://github.com/jedikim/cao-devloop-testbed/commit/2910ee0d9de84761fe42703b49f2bdcab4607d6c) |
| Started | 2026-12-17 01:11:43 UTC |
| Work items | 3 |
| Team | Claude Fable 5.2 (conductor, final review) · Claude Opus 5.5 (developer) · Claude Sonnet 5.5 (review 1) · GPT-6.3-Astra (review 2, build and test) |

## Why

Operations staff need to see the state of the render jobs in a spreadsheet, and the README should list every error the library throws.

## Acceptance criteria

- The export has the header `id,priority,state,attempts` and one line per job, in the order the jobs first entered the queue.
- An id with a comma, a quote or a line break still opens as one cell in a spreadsheet.
- The export does not change the state of the queue.
- Existing features give the same results as before.
- The README error table lists every error class exported from `src/`, with which function throws it and when; a test fails if any class is missing.
- The existing rules and code of the repository are followed, no code is written twice for the same job, and no runtime dependency is added.
- `npm test` and `npm run build` pass.

## Work items

| Key | Type | Summary | Done by | Last commit | Fix rounds | Review 1 | Review 2 |
|---|---|---|---|---|---|---|---|
| [YSFAI-6](YSFAI-6.md) | Task | Refresh the tool section of AGENTS.md | AI | [`9293a62`](https://github.com/jedikim/cao-devloop-testbed/commit/9293a62bb6ad6ddb7cc2669c66cf7af24db26560) | 0 | PASS | PASS |
| [YSFAI-7](YSFAI-7.md) | Task | Export the render queue's jobs as CSV with toCsv() | AI | [`ebefd55`](https://github.com/jedikim/cao-devloop-testbed/commit/ebefd556306ec1da7d480fd36b4d0e85d614b281) | 0 | PASS | PASS |
| [YSFAI-8](YSFAI-8.md) | Task | List every error in the README and test that none is missing | AI | [`ac1d389`](https://github.com/jedikim/cao-devloop-testbed/commit/ac1d38963316a7a8efdd2b0da82cddca89d51676) | 1 | PASS | PASS |

## Found in review

| Where | Review | Severity | Finding | Outcome |
|---|---|---|---|---|
| [YSFAI-6](YSFAI-6.md) | Review 1 on `9293a62` | nit | AGENTS.md:14 — already stale before this change and outside this task: the rules and "Task records" (lines 14-15, 20-31) still speak of Jira sub-tasks, while work items are now Tasks and Bugs linked to the Story | noted; did not block |
| [YSFAI-6](YSFAI-6.md) | Review 2 on `9293a62` | nit | AGENTS.md:53 — The generated `semble find-related` example points to `src/queue.js`, which does not exist here. | noted; did not block |
| [YSFAI-7](YSFAI-7.md) | Review 1 on `ebefd55` | nit | src/render-queue.js:228 — ids beginning with = + - @ are exported as they are, so a spreadsheet may evaluate one as a formula; this matches the required "same format" and the earlier KAN-39 behaviour, so nothing to change here | noted; did not block |
| [YSFAI-7](YSFAI-7.md) | Review 2 on `ebefd55` | nit | test/render-queue.test.js:414 — The ordering test drains the queue before comparing CSV, so an incorrect row for a retry still waiting could pass. | noted; did not block |
| [YSFAI-7](YSFAI-7.md) | Review 2 on `ebefd55` | nit | README.md:21 — The opening count of two modules is ambiguous now that the shared helper is a third ES module. | noted; did not block |
| [YSFAI-8](YSFAI-8.md) | Review 2 on `7e4eeae` | blocker | test/readme-errors.test.js:52 — Deleting just the Markdown divider below the header, or wrapping the table in a fenced code block, leaves no rendered error table. All three tests still pass. | fixed; both reviews passed on `ac1d389` |
| [YSFAI-8](YSFAI-8.md) | Review 2 on `7e4eeae` | blocker | test/readme-errors.test.js:58 — Replacing the entire first cell `UnknownJobError` with `UnknownJobError$V2` still passes because only the initial word is compared. The name-only Set at line 67 also lets a distinct class exported as UnknownJobError from a nested file reuse the existing row. | fixed; both reviews passed on `ac1d389` |
| [YSFAI-8](YSFAI-8.md) | Review 2 on `7e4eeae` | nit | README.md:59 — The introduction implies the modules export TypeError and RangeError too. | fixed; both reviews passed on `ac1d389` |
| [YSFAI-8](YSFAI-8.md) | Review 2 on `7e4eeae` | nit | README.md:76 — The maxAttempts and priority rows omit the defaulting step. Both missing and explicitly undefined values are accepted, as are undefined memos. | fixed; both reviews passed on `ac1d389` |
| [YSFAI-8](YSFAI-8.md) | Review 1 on `ac1d389` | nit | test/readme-errors.test.js:83 — header and row lines are trimmed before matching, so a table indented by 4+ spaces (an indented code block, not rendered) would still be accepted; outside the four required inputs | noted; did not block |

## Pull request

The Codex build and test, the final review and the merge happen on the pull request after this page is written; their results are on the pull request and in Jira.
