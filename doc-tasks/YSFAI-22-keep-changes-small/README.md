<!-- devloop-doc story=YSFAI-22 pr=12 tasks=1 -->
# YSFAI-22 · Add a "Keep changes small" section to AGENTS.md

| Item | Value |
|---|---|
| Jira | YSFAI-22 |
| Pull request | [#12](https://github.com/jedikim/cao-devloop-testbed/pull/12) |
| Branch | `story/YSFAI-22-keep-changes-small` |
| Base commit | [`6b29eb7`](https://github.com/jedikim/cao-devloop-testbed/commit/6b29eb7bfaab3728ddf05bba6050d1005b94bbb9) |
| Started | 2026-12-18 02:11:22 UTC |
| Work items | 1 |
| Team | Claude Fable 5.2 (conductor, final review) · Claude Opus 5.5 (developer) · Claude Sonnet 5.5 (review 1) · GPT-6.3-Astra (review 2, build and test) |

## Why

Every agent working in this repository reads AGENTS.md. One section there keeps each change as small as its task, so that nobody builds options, layers or abstractions that nothing uses, and reviewers stop asking for them.

## Acceptance criteria

- AGENTS.md has a section "## Keep changes small" right after "## Code" and before the devloop-tools markers, with the text from the instructions.
- Nothing else in the repository changes, apart from this Story's task records: the devloop-tools section, CLAUDE.md, the code and the tests stay as they are.
- npm test and npm run build still pass.

## Work items

| Key | Type | Summary | Done by | Last commit | Fix rounds | Review 1 | Review 2 |
|---|---|---|---|---|---|---|---|
| [YSFAI-23](YSFAI-23.md) | Task | Add the "Keep changes small" section to AGENTS.md | AI | [`f94b470`](https://github.com/jedikim/cao-devloop-testbed/commit/f94b470363f8f3bb2fe3691a18f061cbecec02ff) | 0 | PASS | PASS |

## Found in review

The reviews found nothing to report.

## Pull request

The Codex build and test, the final review and the merge happen on the pull request after this page is written; their results are on the pull request and in Jira.
