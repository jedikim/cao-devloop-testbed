<!-- devloop-doc story=YSFAI-9 task=YSFAI-11 -->
# YSFAI-11 · Add renderPrice() for the price of a render job

Story: [YSFAI-9](README.md) · Jira: YSFAI-11

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `3f247dd` |
| Fix rounds | 0 |
| Commits | [`bf8c6a2...3f247dd`](https://github.com/jedikim/cao-devloop-testbed/compare/bf8c6a2e51b04a5e6138f2bf0a2a7ed30482b311...3f247ddd069222090dd40b730d74cd73d3b48a24) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
- New `src/pricing.js` `renderPrice()`: the rates are in a `Map`, the price is computed in BigInt (rush `(3p+1)/2`, minimum 50), and a price above MAX_SAFE_INTEGER is a RangeError.
- New `src/validate.js` holds the shared checks that replaced private copies in `src/wallet.js` and `src/render-queue.js`, with the same messages. `test/validate.test.js` pins those messages.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`3f247dd`](https://github.com/jedikim/cao-devloop-testbed/commit/3f247ddd069222090dd40b730d74cd73d3b48a24) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-11 — PASS

renderPrice() meets every pricing and validation rule, and the existing argument checks moved into src/validate.js without changing any error type or message.

Commits: bf8c6a2..3f247dd  ·  Checks: npm test PASS (110/110), npm run build PASS

#### Findings
None. Checked: rates, rush rounded up before the 50-point minimum, BigInt arithmetic and the MAX_SAFE_INTEGER bound; resolution lookup uses a Map, so inherited names are rejected; the private copies of the object, positive-integer and memo checks are gone from wallet.js and render-queue.js, and each call site keeps its old message; every listed test case is present; no existing test file changed; the README error rows and prose match the code. No dependency, no new error class; AGENTS.md is still true.

### Round 1 · Review 2: YSFAI-11 — PASS

Render prices are exact across all three rates. Rush rounding precedes the minimum, unsafe prices throw RangeError, and the shared validators preserve existing behavior.

Reviewed `bf8c6a2e51b04a5e6138f2bf0a2a7ed30482b311` through `3f247ddd069222090dd40b730d74cd73d3b48a24`.

#### Checks
- `npm test` passed all 110 tests. `npm run build` checked and imported all five source files. `git diff --check` passed and the working tree was clean.
- Compared 2,625 pricing cases with an independent integer calculation that adds the rounded-up half of the base price for rush jobs. All results matched, including 334 expected overflows. Checked both sides of the maximum accepted length for each resolution and rush setting.
- Confirmed that inherited names, symbols and objects coercible to valid resolution strings are rejected.
- Compared 198 wallet and queue calls against the base commit. Success or rejection, error classes and exact messages matched across all affected validation paths.
- Verified the README rates, defaults and error rows, shared validators and unchanged existing tests. No runtime dependency or error class was added.

#### Findings
None.
