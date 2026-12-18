<!-- devloop-doc story=YSFAI-17 task=YSFAI-18 -->
# YSFAI-18 · Refresh the tool section of AGENTS.md

Story: [YSFAI-17](README.md) · Jira: YSFAI-18

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `5bb6352` |
| Fix rounds | 0 |
| Commits | [`a66c009...5bb6352`](https://github.com/jedikim/cao-devloop-testbed/compare/a66c00946ff661035ed20ddbf7978de6e3221a92...5bb63522e1fcb1b192bf046a1d491a79902945a8) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
Rewrote the `devloop-tools` section of `AGENTS.md` with the kit's `bin/agent_tools.py write`, because the kit's check reported it outdated.
Only that section changed (semble 0.9.1, ChunkHound 6.2.0); `CLAUDE.md` and `.gitignore` were already in step.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`5bb6352`](https://github.com/jedikim/cao-devloop-testbed/commit/5bb63522e1fcb1b192bf046a1d491a79902945a8) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-18 — PASS

AGENTS.md tool section regenerated; only lines inside devloop-tools markers changed; kit check prints OK.

Commits: a66c009..5bb6352  ·  Checks: npm test pass (136/136), npm run build pass

#### Findings
none

### Round 1 · Review 2: YSFAI-18 — PASS

The tool section matches the kit settings. The single YSFAI-18 commit changes only text inside the devloop-tools markers in AGENTS.md.

#### Checks
- Reviewed a66c00946ff661035ed20ddbf7978de6e3221a92..5bb63522e1fcb1b192bf046a1d491a79902945a8 and verified the commit prefix and remote branch head.
- `agent_tools.py check --into . --ref origin/story/YSFAI-17-order-cancel-coupons` printed OK.
- `git diff --check` passed for the task range.
- `npm test` passed all 136 tests.
- `npm run build` checked and imported all eight source files.

#### Findings
None.
