<!-- devloop-doc story=YSFAI-9 task=YSFAI-10 -->
# YSFAI-10 · Refresh the tool section of AGENTS.md

Story: [YSFAI-9](README.md) · Jira: YSFAI-10

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `bf8c6a2` |
| Fix rounds | 0 |
| Commits | [`3c36bf4...bf8c6a2`](https://github.com/jedikim/cao-devloop-testbed/compare/3c36bf46e3832416ebd395a403c92bb045aba94f...bf8c6a2e51b04a5e6138f2bf0a2a7ed30482b311) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- `agent_tools.py write` changed two generated lines in the `AGENTS.md` tool section: the semble example uses `FILE LINE` instead of a missing `src/queue.js`, and the ChunkHound range is `origin/main..HEAD`. Nothing was edited by hand.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`bf8c6a2`](https://github.com/jedikim/cao-devloop-testbed/commit/bf8c6a2e51b04a5e6138f2bf0a2a7ed30482b311) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-10 — PASS

Two lines inside the generated tool section of AGENTS.md are refreshed, and the kit's check confirms them at this commit.

Commits: 3c36bf4..bf8c6a2  ·  Checks: npm test PASS (99/99), npm run build PASS; agent_tools.py check --ref bf8c6a2 OK

#### Findings
None. Checked: only AGENTS.md changed, only inside the devloop-tools markers (the find-related example now uses FILE LINE, the commit range is origin/main..HEAD); no local path, machine name, secret or tool output file is committed.

### Round 1 · Review 2: YSFAI-10 — PASS

Only two generated command examples in AGENTS.md changed. Both match the kit's template.

Reviewed `3c36bf46e3832416ebd395a403c92bb045aba94f` through `bf8c6a2e51b04a5e6138f2bf0a2a7ed30482b311`.

#### Checks
- `agent_tools.py check` printed `OK` for the requested full head SHA.
- `npm test` passed all 99 tests. `npm run build` checked and imported all three source files.
- `git diff --check` passed. The working tree was clean. The complete diff contains no machine-specific details, secrets or tool artifacts.
- The example now uses `FILE LINE` in place of the nonexistent queue path. The commit range uses `origin/main..HEAD`, and `origin/main` matched the task base.

#### Findings
None.
