<!-- devloop-doc story=YSFAI-1 task=YSFAI-4 -->
# YSFAI-4 · Add a render queue example to the README

Story: [YSFAI-1](README.md) · Jira: YSFAI-4

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `dd57ba4` |
| Fix rounds | 0 |
| Commits | [`f2edf24...dd57ba4`](https://github.com/jedikim/cao-devloop-testbed/compare/f2edf24af76e828aa8524b7d2744a500571bfbe1...dd57ba48cb47291cbbc0f0e788b4e9c42b4ecd79) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- `README.md` names both modules and has a "Render queue example" section. One `js` code block (`maxAttempts` 2) shows priority order, entry order and one retry, with each `console.log` result as a `// →` comment. The existing npm commands now sit under a "Checks" heading.
- New `test/readme.test.js` reads that block from `README.md` and runs it from the repository root. It checks that every printed line equals its comment, so the example cannot drift from the code.
- Known and not fixed (review 2 nits, did not block): the test fails if `README.md` is checked out with CRLF line endings. It also fails under `FORCE_COLOR=1`, because coloured child output no longer matches the comments.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`dd57ba4`](https://github.com/jedikim/cao-devloop-testbed/commit/dd57ba48cb47291cbbc0f0e788b4e9c42b4ecd79) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-4 — PASS

The README example uses all six functions, shows priority order and one retry, and a test reads it from README.md, runs it and compares every printed result.

Commits: f2edf24..dd57ba4  ·  Checks: npm test PASS (85/85), npm run build PASS

#### Findings
None. Checked: only README.md and test/readme.test.js changed (no src/ change, no dependency); the README names both modules. The test resolves README.md and the child's cwd from import.meta.url, runs the current Node binary and imports only repository files; it also passes when run from a directory outside the repository. The "## Checks" heading is a reasonable part of this README change.

### Round 1 · Review 2: YSFAI-4 — PASS

The README names both modules and demonstrates all six queue operations. The example runs as written, shows priority ordering and one retry, and matches all six expected outputs.

Reviewed `f2edf24af76e828aa8524b7d2744a500571bfbe1` through `dd57ba48cb47291cbbc0f0e788b4e9c42b4ecd79`.

#### Checks
- `npm test` passed all 85 tests. `npm run build` checked and imported both source files.
- `git diff --check` passed. Only README.md and test/readme.test.js changed. The working tree was clean.
- Independently ran the extracted JavaScript block from the repository root. The higher-priority final-cut ran first, teaser preceded the trailer retry, and all three jobs finished.
- In-memory changes to one expected result and removal of one result comment each caused the README test to fail as intended.

#### Findings
- [nit] test/readme.test.js:15 — With CRLF input the opening fence fails to match and two README tests fail. Git does not pin README.md to LF. — Normalize CRLF to LF when reading the README before extracting the block and comments.
- [nit] test/readme.test.js:45 — Running `FORCE_COLOR=1 node --test test/readme.test.js` adds ANSI codes to the child process's object output, causing a false mismatch. — Set `FORCE_COLOR: '0'` in the child's environment while retaining the other environment variables.
