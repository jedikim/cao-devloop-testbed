<!-- devloop-doc story=YSFAI-5 task=YSFAI-7 -->
# YSFAI-7 · Export the render queue's jobs as CSV with toCsv()

Story: [YSFAI-5](README.md) · Jira: YSFAI-7

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `ebefd55` |
| Fix rounds | 0 |
| Commits | [`9293a62...ebefd55`](https://github.com/jedikim/cao-devloop-testbed/compare/9293a62bb6ad6ddb7cc2669c66cf7af24db26560...ebefd556306ec1da7d480fd36b4d0e85d614b281) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- New `src/csv.js` holds `csvField()` (moved unchanged from `src/wallet.js`) and `formatCsv(header, rows)`: CRLF between rows, no trailing line break. `ledgerToCsv()` uses it with the same output.
- `queue.toCsv()` in `src/render-queue.js` writes `id,priority,state,attempts` with one row per job in any state. Rows follow the queue's Map insertion order, the order jobs were first added, so a retried job keeps its place. It is on the frozen object and in the `RenderQueue` typedef.
- Tests are in `test/render-queue.test.js`. The existing test listing the queue's exact keys now includes `toCsv`. The README example prints `toCsv()`, and `test/readme.test.js` requires it.
- Ids starting with `=`, `+`, `-` or `@` are written as they are, like the wallet's memos. Review 2's two nits (CSV checked before draining, no module count in the README) were fixed in YSFAI-8 (`7e4eeae`).
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`ebefd55`](https://github.com/jedikim/cao-devloop-testbed/commit/ebefd556306ec1da7d480fd36b4d0e85d614b281) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-7 — PASS

toCsv() meets every acceptance point; the CSV quoting moved unchanged into src/csv.js and is shared by ledgerToCsv() and the queue.

Commits: 9293a62..ebefd55  ·  Checks: npm test PASS (90/90), npm run build PASS

#### Findings
- [nit] src/render-queue.js:228 — ids beginning with = + - @ are exported as they are, so a spreadsheet may evaluate one as a formula; this matches the required "same format" and the earlier KAN-39 behaviour, so nothing to change here — if job ids can come from untrusted input, decide on a formula guard in src/csv.js as a separate task.

Checked: header-only empty queue; all four states; first-entry order across priorities and a retry; quoting of comma, quote, CR, LF; no effect on stats, next() order or attempts; frozen object, typedef and JSDoc. csvField is identical to the old one and formatCsv produces the old ledger header and rows; no second copy of the quoting remains in src/. The only changed existing queue assertion is the keys list; readme.test.js gains `.toCsv(`; the README output is run by that test and its prose is true. No dependency added; AGENTS.md is still true.

### Round 1 · Review 2: YSFAI-7 — PASS

Queue exports preserve original insertion order and retry counts. Both exporters share the same quoting and row formatting, and the wallet output matched the base commit byte for byte.

Reviewed `9293a62bb6ad6ddb7cc2669c66cf7af24db26560` through `ebefd556306ec1da7d480fd36b4d0e85d614b281`.

#### Checks
- `npm test` passed all 90 tests, including the README example. `npm run build` checked and imported all three source files. `git diff --check` passed and the working tree was clean.
- Compared seven queue snapshots with Python's strict CSV reader and writer using 521 job IDs, including mixed quotes, CR, LF, commas, Unicode and numeric-looking IDs. Retried jobs retained their positions while waiting and on subsequent starts.
- Ran the same operations against the base queue without exports. Job selection, attempts, transitions and counts matched. Wallet CSV, history and summary matched the base across 1,563 ledger entries.
- Verified the frozen queue, typedef, JSDoc, shared formatter, unchanged dependencies and the requested test updates. The README example calls `toCsv()` and its printed output matches the comment.

#### Findings
- [nit] test/render-queue.test.js:414 — The ordering test drains the queue before comparing CSV, so an incorrect row for a retry still waiting could pass. — Assert the CSV immediately before draining, including `a,1,waiting,1` in its original position ahead of high and b.
- [nit] README.md:21 — The opening count of two modules is ambiguous now that the shared helper is a third ES module. — Describe the wallet and queue as the two features sharing the CSV helper, without counting source modules.
