<!-- devloop-doc story=YSFAI-5 task=YSFAI-6 -->
# YSFAI-6 · Refresh the tool section of AGENTS.md

Story: [YSFAI-5](README.md) · Jira: YSFAI-6

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `9293a62` |
| Fix rounds | 0 |
| Commits | [`2910ee0...9293a62`](https://github.com/jedikim/cao-devloop-testbed/compare/2910ee0d9de84761fe42703b49f2bdcab4607d6c...9293a62bb6ad6ddb7cc2669c66cf7af24db26560) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- Ran the kit's `agent_tools.py write`; nothing was edited by hand. `AGENTS.md` gained the generated "Finding code" section between the `devloop-tools` markers (semble 0.9.1, ChunkHound 6.2.0). `.gitignore` gained `.chunkhound/` and `.chunkhound.json`. `CLAUDE.md` was not touched.
- `agent_tools.py check --ref HEAD` prints OK. No index or tool files were committed.
- Known and not fixed (review nits, did not block): the rest of `AGENTS.md` still speaks of Jira sub-tasks. The generated `semble find-related` example names `src/queue.js`, which does not exist here; change it through the kit's settings, not by hand.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`9293a62`](https://github.com/jedikim/cao-devloop-testbed/commit/9293a62bb6ad6ddb7cc2669c66cf7af24db26560) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-6 — PASS

The tool section of AGENTS.md and two .gitignore entries are added, and the kit's check confirms them at this commit.

Commits: 2910ee0..9293a62  ·  Checks: npm test PASS (85/85), npm run build PASS; agent_tools.py check --ref 9293a62 OK

#### Findings
- [nit] AGENTS.md:14 — already stale before this change and outside this task: the rules and "Task records" (lines 14-15, 20-31) still speak of Jira sub-tasks, while work items are now Tasks and Bugs linked to the Story — reword to "task (a Jira Task or Bug)" in a separate task; do not fold it into this generated refresh.

Checked: only AGENTS.md (inside the devloop-tools markers) and .gitignore (.chunkhound/, .chunkhound.json) change; CLAUDE.md is untouched; no local path, machine name, secret or tool output file is committed.

### Round 1 · Review 2: YSFAI-6 — PASS

The committed tool instructions match the kit and the change is confined to the generated section and two ignore entries.

Reviewed `2910ee0d9de84761fe42703b49f2bdcab4607d6c` through `9293a62bb6ad6ddb7cc2669c66cf7af24db26560`.

#### Checks
- `agent_tools.py check` printed `OK` for the requested full head SHA.
- `npm test` passed all 85 tests. `npm run build` checked and imported both source files.
- `git diff --check` passed. The working tree was clean. Reviewed the entire diff and found no machine-specific details, secrets or tool artifacts. CLAUDE.md was untouched.
- `git check-ignore` confirmed both the ChunkHound directory and configuration file are ignored.

#### Findings
- [nit] AGENTS.md:53 — The generated `semble find-related` example points to `src/queue.js`, which does not exist here. — In a separate kit change, use an explicit file and line placeholder or a repository-specific example such as `src/render-queue.js 149`, then regenerate the section.
