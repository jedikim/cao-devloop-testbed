<!-- devloop-doc story=YSFAI-17 pr=11 tasks=4 -->
# YSFAI-17 · 렌더 주문 취소와 할인 쿠폰

| Item | Value |
|---|---|
| Jira | YSFAI-17 |
| Pull request | [#11](https://github.com/jedikim/cao-devloop-testbed/pull/11) |
| Branch | `story/YSFAI-17-order-cancel-coupons` |
| Base commit | [`a66c009`](https://github.com/jedikim/cao-devloop-testbed/commit/a66c00946ff661035ed20ddbf7978de6e3221a92) |
| Started | 2026-12-17 23:43:47 UTC |
| Work items | 4 |
| Team | Claude Fable 5.2 (conductor, final review) · Claude Opus 5.5 (developer) · Claude Sonnet 5.5 (review 1) · GPT-6.3-Astra (review 2, build and test) |

## Why

렌더 주문을 이어서 두 가지 기능을 추가한다: 고객의 주문 취소(포인트 환불, 대기열에서 제거)와 주문 시 할인 쿠폰(정수 비율 할인, 올림, 최소 요금 50포인트, 사용 횟수 제한). 주문 내역 CSV에 쿠폰 코드 열을 추가하고 취소한 주문은 상태로 구분한다. 이미 있는 기능을 이어 쓰고, 런타임 의존성은 추가하지 않고, 변경은 작게 유지한다.

## Acceptance criteria

- 취소한 주문은 한 번만 환불되고, 환불 내역은 그 주문의 사용 내역을 가리킨다.
- 실행 중이거나 끝난 주문을 취소하면 오류로 거절되고 지갑과 대기열은 그대로다.
- 취소한 주문의 작업은 작업자가 가져가지 못한다.
- 쿠폰을 쓴 주문의 요금은 올림과 최소 요금을 지킨다.
- 없는 쿠폰이나 횟수를 다 쓴 쿠폰으로 주문하면 거절되고 지갑, 대기열, 쿠폰 횟수는 그대로다.
- 취소나 최종 실패로 환불된 주문이 쓴 쿠폰 횟수는 한 번만 되돌아온다.
- 쉼표나 따옴표가 든 쿠폰 코드도 주문 내역 CSV에서 한 칸으로 열린다.
- 새로 생긴 오류는 README의 오류 표에 있다.
- npm test와 npm run build가 통과한다.

## Work items

| Key | Type | Summary | Done by | Last commit | Fix rounds | Review 1 | Review 2 |
|---|---|---|---|---|---|---|---|
| [YSFAI-18](YSFAI-18.md) | Task | Refresh the tool section of AGENTS.md | AI | [`5bb6352`](https://github.com/jedikim/cao-devloop-testbed/commit/5bb63522e1fcb1b192bf046a1d491a79902945a8) | 0 | PASS | PASS |
| [YSFAI-19](YSFAI-19.md) | Task | 주문 취소: 대기 중인 주문을 취소하고 포인트를 환불한다 | AI | [`7c91dea`](https://github.com/jedikim/cao-devloop-testbed/commit/7c91dead4597735f5ccc76475ceb9f8d544c9c14) | 1 | PASS | PASS |
| [YSFAI-20](YSFAI-20.md) | Task | 할인 쿠폰: 주문할 때 쿠폰으로 요금을 깎고 사용 횟수를 센다 | AI | [`b1b9d54`](https://github.com/jedikim/cao-devloop-testbed/commit/b1b9d54f4c7b69f397b67fd2b58a78b85e41c7b4) | 1 | PASS | PASS |
| [YSFAI-21](YSFAI-21.md) | Task | 주문 내역 CSV에 쿠폰 코드 열을 추가한다 | AI | [`3d3dd33`](https://github.com/jedikim/cao-devloop-testbed/commit/3d3dd33c78dea26104415392e87dc848648f9308) | 0 | PASS | PASS |

## Found in review

| Where | Review | Severity | Finding | Outcome |
|---|---|---|---|---|
| [YSFAI-19](YSFAI-19.md) | Review 2 on `1ff9e2b` | blocker | test/render-orders.test.js:275 — The overflow test cancels order 1 successfully before checking next(). A failed cancel that moved order 1 behind equal-priority order 2 would pass every assertion. The CSV shows insertion order and omits the entry used by next() for scheduling (src/render-queue.js... | fixed; both reviews passed on `7c91dea` |
| [YSFAI-19](YSFAI-19.md) | Review 2 on `1ff9e2b` | blocker | test/readme-errors.test.js:135 — The built-in error test accepts unrelated rows. Removing all three cancellation-specific built-in rows leaves every README test green. The example test also covers only queue.cancel. | fixed; both reviews passed on `7c91dea` |
| [YSFAI-19](YSFAI-19.md) | Review 2 on `1ff9e2b` | nit | src/render-orders.js:161 — The argument check, lookup and UnknownOrderError duplicate get() at lines 139–141. | fixed; both reviews passed on `7c91dea` |
| [YSFAI-20](YSFAI-20.md) | Review 1 on `10dac50` | nit | src/render-orders.js knownCoupon: each lookup scans every order (O(orders)); fine for now, an index per code would avoid it. | noted; did not block |
| [YSFAI-20](YSFAI-20.md) | Review 2 on `10dac50` | blocker | src/render-orders.js:79 — With `const coupons = Object.setPrototypeOf(new Array(1), [{ code: 'X', percent: 100, uses: 1 }])`, the array has length 1 and no own index 0. The desk follows the prototype and accepts X, charging 50 for a 200-point order. Point 9 requires TypeError for a hole. | fixed; both reviews passed on `b1b9d54` |
| [YSFAI-20](YSFAI-20.md) | Review 2 on `10dac50` | nit | src/render-orders.js:80 — The array slot is read twice. A getter returning a valid definition on its first read and undefined on its second makes destructuring throw after validation. | fixed; both reviews passed on `b1b9d54` |

## Pull request

The Codex build and test, the final review and the merge happen on the pull request after this page is written; their results are on the pull request and in Jira.
