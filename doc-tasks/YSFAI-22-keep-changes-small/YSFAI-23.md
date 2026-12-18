<!-- devloop-doc story=YSFAI-22 task=YSFAI-23 -->
# YSFAI-23 · Add the "Keep changes small" section to AGENTS.md

Story: [YSFAI-22](README.md) · Jira: YSFAI-23

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `f94b470` |
| Fix rounds | 0 |
| Commits | [`6b29eb7...f94b470`](https://github.com/jedikim/cao-devloop-testbed/compare/6b29eb7bfaab3728ddf05bba6050d1005b94bbb9...f94b470363f8f3bb2fe3691a18f061cbecec02ff) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
Added the section "## Keep changes small" to `AGENTS.md`, word for word from the Story. It sits between the last "## Code" bullet and the `devloop-tools` section. It asks for only what a task needs, and tells reviewers that unused code is a blocker and a request for more than the task needs is not a finding.
Documentation only: no code, no tests, and the tool section is unchanged.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`f94b470`](https://github.com/jedikim/cao-devloop-testbed/commit/f94b470363f8f3bb2fe3691a18f061cbecec02ff) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-23 — PASS

Section "Keep changes small" added to AGENTS.md verbatim, right after "## Code" and before the devloop-tools marker, one blank line each side; only AGENTS.md changed (15 insertions, none in the markers).

Commits: 6b29eb7..f94b470  ·  Checks: npm test pass (164/164), npm run build pass, agent_tools check OK

#### Findings
none

### Round 1 · Review 2: YSFAI-23 — PASS

Only AGENTS.md changed. The section matches the Story wording exactly after joining wrapped lines. It follows the last Code bullet and precedes the tool marker with one blank line on each side.

#### Checks
- Compared 6b29eb7bfaab3728ddf05bba6050d1005b94bbb9..f94b470363f8f3bb2fe3691a18f061cbecec02ff and read review 1. Every byte outside the inserted section is unchanged. The longest added line is 100 characters.
- `git diff --check` passed for the range.
- `npm test` passed all 164 tests.
- `npm run build` checked and imported all eight source files.
- `agent_tools.py check --into . --ref HEAD` printed OK.

#### Findings
None.
