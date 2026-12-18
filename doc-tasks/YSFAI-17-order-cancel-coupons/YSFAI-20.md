<!-- devloop-doc story=YSFAI-17 task=YSFAI-20 -->
# YSFAI-20 · 할인 쿠폰: 주문할 때 쿠폰으로 요금을 깎고 사용 횟수를 센다

Story: [YSFAI-17](README.md) · Jira: YSFAI-20

| Item | Value |
|---|---|
| Type | Task |
| Result | done, both reviews passed on `b1b9d54` |
| Fix rounds | 1 |
| Commits | [`7c91dea...b1b9d54`](https://github.com/jedikim/cao-devloop-testbed/compare/7c91dead4597735f5ccc76475ceb9f8d544c9c14...b1b9d54f4c7b69f397b67fd2b58a78b85e41c7b4) |
| Review 1 | Claude Sonnet 5.5 |
| Review 2 | GPT-6.3-Astra |

## What changed

<!-- what-changed:start -->
`src/pricing.js`: `renderPrice()` takes an optional `discount` (1-100, checked by the new `assertPercent()` in `src/validate.js`). It is applied after rush, rounded up, before the 50 minimum, in BigInt.
`src/render-orders.js`: the `coupons` option is checked and copied into a Map of the desk. A hole is read only as an own index. `place({ coupon })` checks the code before the price (`UnknownCouponError`, `CouponUsedUpError`) and counts the use after `spend()`, before `queue.add()`. `remainingUses(code)` reads the count.
A use comes back once per order when it is cancelled or failed and its spend's refund exists. This is settled on every lookup of the code, which also covers a refund made by hand after an overflow. Each lookup scans the desk's orders; the reviewers accepted that.
<!-- what-changed:end -->

## Review history

| Round | Commit | Review 1 | Review 2 |
|---|---|---|---|
| 1 | [`10dac50`](https://github.com/jedikim/cao-devloop-testbed/commit/10dac50678ff790c5b49e6efb7db174c70f6a8ac) | PASS | FAIL |
| 2 | [`b1b9d54`](https://github.com/jedikim/cao-devloop-testbed/commit/b1b9d54f4c7b69f397b67fd2b58a78b85e41c7b4) | PASS | PASS |

## Review reports

### Round 1 · Review 1: YSFAI-20 — PASS

Coupons implemented as specified: single renderPrice(), desk-owned counts, use given back once at lookup (callback, hand refund, overflow cases covered); README rows/text tested.

Commits: 7c91dea..10dac50  ·  Checks: npm test pass (163/163), npm run build pass

#### Findings
- [nit] src/render-orders.js knownCoupon: each lookup scans every order (O(orders)); fine for now, an index per code would avoid it.
Mutations (no ceil, no minimum, caller discount honoured, no give-back flag, no lookup give-back, no decrement, no used-up check, null coupon, duplicate codes, state guard, README row removed) each failed a test.

### Round 1 · Review 2: YSFAI-20 — FAIL

A missing coupon array element can register a usable discount through an inherited index, violating acceptance point 9.

#### Checks
- Reviewed 7c91dead4597735f5ccc76475ceb9f8d544c9c14..10dac50678ff790c5b49e6efb7db174c70f6a8ac, both commit prefixes and review 1. Dependencies are unchanged.
- `git diff --check` passed. `npm test` passed all 163 tests. `npm run build` checked and imported all eight source files.
- Compared 6,000 prices with an independent calculation, including the safe integer boundary. Checked manual refund before final failure, immediate placement in the failure callback, rejected cancellation on overflow and later manual refund across two wallets.
- Omitting each of the seven coupon-related error rows and the two main description lines separately in memory triggered a README test failure.

#### Findings
- [blocker] src/render-orders.js:79 — With `const coupons = Object.setPrototypeOf(new Array(1), [{ code: 'X', percent: 100, uses: 1 }])`, the array has length 1 and no own index 0. The desk follows the prototype and accepts X, charging 50 for a 200-point order. Point 9 requires TypeError for a hole. — Check `Object.hasOwn(coupons, i)` before reading each element. Pass undefined to the existing object check for a missing index and add a test with an inherited coupon.
- [nit] src/render-orders.js:80 — The array slot is read twice. A getter returning a valid definition on its first read and undefined on its second makes destructuring throw after validation. — Read each own element once into a local and validate and destructure that same value.

### Round 2 · Review 1: YSFAI-20 — PASS

Round 2: hole read through the prototype is now a TypeError (Object.hasOwn), each entry read once; both tested. Round-1 PASS stands.

Commits: 7c91dea..b1b9d54  ·  Checks: npm test pass (163/163), npm run build pass

#### Findings
none (lookup-scan nit skipped as decided).

### Round 2 · Review 2: YSFAI-20 — PASS

Both findings are resolved. The desk rejects missing array entries even when inherited, reads each own entry once and keeps the validated coupon values.

#### Checks
- Reviewed 7c91dead4597735f5ccc76475ceb9f8d544c9c14..b1b9d54f4c7b69f397b67fd2b58a78b85e41c7b4 against all 12 acceptance points and read review 1. All three commit messages begin with the task key. Dependencies are unchanged.
- `git diff --check` passed. `npm test` passed all 163 tests. `npm run build` checked and imported all eight source files. The working tree stayed clean.
- Independently verified that the desk never calls an inherited getter at index 1 and calls an own getter there once. A copied __proto__ coupon still charged 55 after its original percent changed. Following refund overflow and a later manual refund, the next placement reused that coupon exactly once.

#### Findings
None.
