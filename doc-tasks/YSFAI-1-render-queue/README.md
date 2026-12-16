<!-- devloop-doc story=YSFAI-1 pr=6 tasks=3 -->
# YSFAI-1 · Add a video render queue with priorities and retries

| Item | Value |
|---|---|
| Jira | YSFAI-1 |
| Pull request | [#6](https://github.com/jedikim/cao-devloop-testbed/pull/6) |
| Branch | `story/YSFAI-1-render-queue` |
| Base commit | [`a64120d`](https://github.com/jedikim/cao-devloop-testbed/commit/a64120d942dbadb68ea945e68eae57320009f9c2) |
| Started | 2026-12-16 23:43:41 UTC |
| Work items | 3 |
| Team | Claude Fable 5.2 (conductor, final review) · Claude Opus 5.5 (developer) · Claude Sonnet 5.5 (review 1) · GPT-6.3-Astra (review 2, build and test) |

## Why

Video production jobs need a queue that runs the most important job first and retries failed ones.

## Acceptance criteria

- A new file `src/render-queue.js` exports `createRenderQueue({ maxAttempts = 3 } = {})`. No runtime dependency is added and the wallet code (`src/wallet.js`) is not changed.
- `add({ id, priority = 0 })` puts a job in the waiting state. `id` is a non-empty string and cannot be a duplicate; `priority` is a safe integer.
- `next()` takes the waiting job with the highest priority and makes it running; with equal priority, the job that entered first goes first. It returns `null` when no job is waiting.
- `complete(id)` makes a running job done. `fail(id)` puts the job back at the end of its own priority while attempts are left, and makes it failed when they are used up.
- `stats()` returns the counts `{ waiting, running, done, failed }`.
- Every rule above has a test, including invalid input and calling `complete` or `fail` on a job that is not running.
- `npm test` and `npm run build` pass.
- The README has an example of using the queue.

## Work items

| Key | Type | Summary | Done by | Last commit | Fix rounds | Review 1 | Review 2 |
|---|---|---|---|---|---|---|---|
| [YSFAI-2](YSFAI-2.md) | Task | Create the render queue: add, next and stats with priority order | AI | [`aee0ea3`](https://github.com/jedikim/cao-devloop-testbed/commit/aee0ea3215aadb90e51fcb7d78f759b77ffe15f6) | 0 | PASS | PASS |
| [YSFAI-3](YSFAI-3.md) | Task | Finish jobs and retry them: complete and fail | AI | [`f2edf24`](https://github.com/jedikim/cao-devloop-testbed/commit/f2edf24af76e828aa8524b7d2744a500571bfbe1) | 0 | PASS | PASS |
| [YSFAI-4](YSFAI-4.md) | Task | Add a render queue example to the README | AI | [`dd57ba4`](https://github.com/jedikim/cao-devloop-testbed/commit/dd57ba48cb47291cbbc0f0e788b4e9c42b4ecd79) | 0 | PASS | PASS |

## Found in review

| Where | Review | Severity | Finding | Outcome |
|---|---|---|---|---|
| [YSFAI-4](YSFAI-4.md) | Review 2 on `dd57ba4` | nit | test/readme.test.js:15 — With CRLF input the opening fence fails to match and two README tests fail. Git does not pin README.md to LF. | noted; did not block |
| [YSFAI-4](YSFAI-4.md) | Review 2 on `dd57ba4` | nit | test/readme.test.js:45 — Running `FORCE_COLOR=1 node --test test/readme.test.js` adds ANSI codes to the child process's object output, causing a false mismatch. | noted; did not block |

## Pull request

The Codex build and test, the final review and the merge happen on the pull request after this page is written; their results are on the pull request and in Jira.
