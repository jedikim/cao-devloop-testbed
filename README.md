# cao-devloop-testbed

The end-to-end testbed for [cao-devloop-kit](https://github.com/jedikim/cao-devloop-kit).

The code in this repository is written by AI agents running under
[CLI Agent Orchestrator (CAO)](https://github.com/awslabs/cli-agent-orchestrator):

| Role | Agent | Model |
|---|---|---|
| Conductor: plans, final pull request review, merge gate | Claude Code | Claude Fable 5.2 |
| Developer: writes and fixes code | Claude Code | Claude Opus 5.5 |
| Task reviewer: first review of every task | Claude Code | Claude Sonnet 5.5 |
| Codex reviewer: second review of every task, pull request build and test | Codex CLI | GPT-6.3-Astra |

What to look at:
- **Commit statuses** `devloop/review-1` and `devloop/review-2` on each task's last commit: both
  reviews per task.
- **Check runs** `codex/build-test` and `fable/final-review` on each pull request.
- **Reviews** by the kit's GitHub App: the conductor's approval or change request.

The project itself has six small dependency-free features: a points wallet (`src/wallet.js`), a
render queue for video production jobs (`src/render-queue.js`), a job log for that queue
(`src/job-log.js`), a worker pool on top of it (`src/worker-pool.js`), render job prices
(`src/pricing.js`), and render orders that tie them together (`src/render-orders.js`). The wallet, the queue and the orders export CSV
through a shared helper (`src/csv.js`), and all of them share their argument checks
(`src/validate.js`). `renderPrice({ seconds, resolution, rush })`
charges 2, 3 or 6 points per second for 720p, 1080p or 4k, 1.5 times (rounded up) for a rush job,
then less an optional `discount` (an integer percent from 1 to 100, rounded up after the cut), and
at least 50 points, also at 100 percent. Example: 13 seconds of 1080p rush is 59 points, with a
discount of 8 it is 55.

## Wallet transfer example

`transfer(from, to, amount, memo)` moves `amount` points from the wallet `from` to the wallet `to`. It
records a `transfer-out` entry in the sender's ledger and a `transfer-in` entry in the receiver's,
each with that wallet's new balance and the same `memo`, and returns the two new balances as
`{ from, to }`. It changes both wallets or neither. The sender is held to its spend limit and
balance, as with `spend()`; the receiver's spend limit plays no part. A transfer cannot be refunded:
`refund()` refuses a `transfer-out` or `transfer-in` entry. Once a wallet's ledger holds a transfer,
`summary(wallet)` also reports the totals `transferredOut` and `transferredIn` (one may be 0); a
wallet without transfers has neither key.
Each `// →` comment is what that `console.log` prints (`test/readme.test.js` runs this
example and checks every one).

```js
import { createWallet, transfer, history } from './src/wallet.js';

const sender = createWallet(100);
const receiver = createWallet(20);
console.log(transfer(sender, receiver, 30, 'shared render')); // → { from: 70, to: 50 }
console.log(JSON.stringify(history(sender))); // → [{"type":"transfer-out","amount":30,"balance":70,"memo":"shared render"}]
console.log(JSON.stringify(history(receiver))); // → [{"type":"transfer-in","amount":30,"balance":50,"memo":"shared render"}]
```

## Render queue example

Jobs run highest priority first; equal priorities run in the order they entered the queue. A
failed job is retried at the end of its own priority until it has been started `maxAttempts`
times. `cancel(id)` takes a waiting job (also one waiting for a retry) out of the queue: its state
becomes `cancelled`, it is never started again and its id stays taken; a running, done, failed or
cancelled job cannot be cancelled. `toCsv()` lists every job in the order it was first added, for
opening in a spreadsheet.
Each `// →` comment is what that `console.log` prints (`test/readme.test.js` runs this
example and checks every one).

```js
import { createRenderQueue } from './src/render-queue.js';

const queue = createRenderQueue({ maxAttempts: 2 });
queue.add({ id: 'trailer', priority: 1 });
queue.add({ id: 'teaser', priority: 1 });
queue.add({ id: 'final-cut', priority: 5 });
queue.add({ id: 'promo', priority: 3 });
console.log(queue.cancel('promo')); // → { id: 'promo', priority: 3, state: 'cancelled', attempts: 0 }

console.log(queue.next().id); // → final-cut
queue.complete('final-cut');

console.log(queue.next().id); // → trailer
console.log(queue.fail('trailer')); // → { id: 'trailer', priority: 1, state: 'waiting', attempts: 1 }

console.log(queue.next().id); // → teaser
queue.complete('teaser');

console.log(queue.next()); // → { id: 'trailer', priority: 1, state: 'running', attempts: 2 }
queue.complete('trailer');

console.log(queue.stats()); // → { waiting: 0, running: 0, done: 3, failed: 0, cancelled: 1 }
console.log(JSON.stringify(queue.toCsv())); // → "id,priority,state,attempts\r\ntrailer,1,done,2\r\nteaser,1,done,1\r\nfinal-cut,5,done,1\r\npromo,3,cancelled,0"
```

To keep a history of the queue, create it with a log: `const log = createJobLog({ maxEntries: 1000 })`,
then `createRenderQueue({ log })`. Every successful `add`, `next`, `complete`, `fail` and `cancel` adds
one `{ kind, id, attempts }` entry (`added`, `started`, `completed`, `retried`, `failed` or
`cancelled`), and
`log.entries({ id, kind })` returns the matching ones, oldest first.

Several workers can share one queue through a pool: `createWorkerPool({ queue, timeoutMs })`, then
`pool.addWorker({ id, limit })`. `pool.take(workerId)` starts the next job for that worker, or gives
`null` when nothing waits or the worker already holds `limit` jobs. The worker reports the job it was
given with `pool.complete(workerId, job)` or `pool.fail(workerId, job)`. Once a queue has a pool,
its jobs are taken and reported only through the pool, never with `queue.next()`, `queue.complete()`
or `queue.fail()` directly.
A job a worker holds is `running` to the queue, also when it is overdue, so it cannot be cancelled
until the pool's `fail` or `expire` has put it back to waiting; a cancelled job is never handed out.
A job held for more than `timeoutMs` milliseconds is failed through `queue.fail()`, which decides
whether it waits again; a late report of it is rejected. A call with an invalid argument or an
unknown worker is rejected before anything happens; a valid `take`, `complete` or `fail` handles
time-outs first. To handle them without other calls, run `pool.expire()` regularly.

A customer orders a render through `const orders = createRenderOrders({ maxAttempts, log, coupons })`:
`orders.place({ wallet, seconds, resolution, rush, coupon })` spends the price from the wallet and
queues the job (rush first), and `orders.get(number)` returns `{ number, jobId, price, state, refunded,
ledgerIndex, coupon }`. `orders.toCsv()` lists the orders (`number,price,state,refunded,coupon`, oldest first, the coupon cell empty without one), while
`orders.queue.toCsv()` lists the queue's jobs. Workers run the jobs through `orders.queue`, which has no `add`. When a job finally
fails, the price is refunded to the wallet that paid, once: a spend already refunded by hand is not
paid a second time. If the refund cannot be made (the balance would pass `Number.MAX_SAFE_INTEGER`),
the order stays `failed` with `refunded` 0 until the wallet has room and somebody refunds it by hand
at `ledgerIndex`. `refunded` is read from the wallet,
so it shows the price in both cases, and 0 until a refund is made.
`orders.cancel(number)` cancels an order that has not started (`waiting`, also for a retry): it
refunds the price to the wallet that paid, then takes the job out of the queue with its `cancel`,
and the order's state becomes `cancelled`. A spend already refunded by hand is not paid a second
time. If the refund cannot be made, the error is passed on and nothing changes, so the cancel can be
tried again. `orders.queue` has no `cancel`: cancel through the orders.

Coupons: `createRenderOrders({ coupons: [{ code, percent, uses }] })` gives the desk its own coupons,
copied, each with a count of uses. `orders.place({ ..., coupon })` takes a code: the price is
`renderPrice()` with the coupon's `percent` as `discount` (a `discount` in the request is ignored),
and the order uses one of the coupon's uses once the spend succeeds; a rejected order uses none.
`orders.get(number)` shows the order's `coupon` (undefined without one), and
`orders.remainingUses(code)` reads how many uses a coupon has left. The use comes back once when the
order is cancelled or finally fails and its spend is refunded; if that refund could not be made, the
use comes back when the spend is refunded by hand, at the latest the next time the code is looked
up. Two desks never share counts.

## Errors

Every error is thrown before anything changes: the wallet, queue or pool is left as it was. One
exception: a valid pool `take`, `complete` or `fail` first fails the jobs that are over time, even
when the call is then rejected. An error thrown by a custom log's `record` is ignored by the queue:
that entry may be missing, the queue call still succeeds. `TypeError`
and `RangeError` are JavaScript's built-in errors; only the custom error classes are exported, each
from the module named in its "Thrown by" cell. An optional value that is omitted or `undefined`
uses its default (`initial` 0, `spendLimit` `DEFAULT_SPEND_LIMIT`, `maxAttempts` 3, `priority` 0,
`rush` false, `now` `Date.now`) or counts as omitted (`options`, `memo`, `log`, `maxEntries` keeps every entry,
`coupons` (no coupons), `coupon` and `discount` (no cut), and
the `filter` and its `id` and `kind`). Functions that take a wallet expect one made by
`createWallet()`.

| Error | Thrown by | When |
|---|---|---|
| `TypeError` | `createWallet(initial, options)` | `options` is given but is not an object |
| `TypeError` | `charge()`, `spend()`, `refund()`, `transfer()` | `memo` is neither a string nor omitted |
| `TypeError` | `createRenderQueue(options)` | `options` is given but is not an object |
| `TypeError` | `queue.add(job)` | `job` is not an object, or `job.id` is not a non-empty string |
| `TypeError` | `queue.complete(id)`, `queue.fail(id)`, `queue.cancel(id)` | `id` is not a non-empty string |
| `TypeError` | `createRenderQueue(options)` | `options.log` is given but is not a job log (has no `record` function) |
| `TypeError` | `createJobLog(options)` | `options` is given but is not an object |
| `TypeError` | `log.entries(filter)` | `filter` is given but is not an object, or `filter.id` is given but is not a non-empty string |
| `TypeError` | `log.record(entry)` | `entry` is not an object, or `entry.id` is not a non-empty string |
| `TypeError` | `createWorkerPool(options)` | `options` is not an object, `options.queue` lacks any of the functions `next`, `complete` and `fail`, or `options.now` is given but is not a function |
| `TypeError` | `pool.addWorker(worker)` | `worker` is not an object, or `worker.id` is not a non-empty string |
| `TypeError` | `pool.take(workerId)`, `pool.complete(workerId, job)`, `pool.fail(workerId, job)` | `workerId` is not a non-empty string; for `complete` and `fail` also: `job` is not an object, or `job.id` is not a non-empty string |
| `Error` | `pool.take()`, `pool.complete()`, `pool.fail()`, `pool.expire()` | called while another of these pool calls is running (from a log's `record`): "the pool is busy" |
| `TypeError` | `createRenderOrders(options)` | `options` is given but is not an object, or `options.log` is given but is not a job log |
| `TypeError` | `createRenderOrders(options)` | `options.coupons` is given but is not an array, an entry (or a hole) is not an object, or a coupon's `code` is not a non-empty string |
| `TypeError` | `orders.place(request)` | `request` is not an object; otherwise `place` passes on the errors of `renderPrice()` and `spend()` |
| `TypeError` | `orders.place(request)` | `request.coupon` is given but is not a non-empty string. Checked before the price |
| `TypeError` | `orders.remainingUses(code)` | `code` is not a non-empty string |
| `TypeError` | `renderPrice(job)` | `job` is not an object, or `job.rush` is neither a boolean nor omitted |
| `RangeError` | `assertPoints(value, name)` | `value` is not a non-negative safe integer |
| `RangeError` | `createWallet(initial, options)` | `initial`, or `options.spendLimit` when given, is not a non-negative safe integer |
| `RangeError` | `charge(wallet, amount, memo)` | `amount` is not a positive safe integer, or the new balance would exceed `Number.MAX_SAFE_INTEGER` |
| `RangeError` | `spend(wallet, amount, memo)` | `amount` is not a positive safe integer |
| `RangeError` | `transfer(from, to, amount, memo)` | `amount` is not a positive safe integer, `to` is the same wallet as `from`, or the receiver's new balance would exceed `Number.MAX_SAFE_INTEGER` |
| `RangeError` | `refund(wallet, index, memo)` | the ledger is empty, `index` is not an integer position in the ledger, or the new balance would exceed `Number.MAX_SAFE_INTEGER` |
| `RangeError` | `summary(wallet)` | the charged, spent, refunded, transferredOut or transferredIn total would exceed `Number.MAX_SAFE_INTEGER` |
| `RangeError` | `createRenderQueue(options)` | `options.maxAttempts` is not a positive safe integer |
| `RangeError` | `queue.add(job)` | `job.priority` is not a safe integer |
| `RangeError` | `createJobLog(options)` | `options.maxEntries` is given but is not a positive safe integer |
| `RangeError` | `log.entries(filter)` | `filter.kind` is given but is not `added`, `started`, `completed`, `retried`, `failed` or `cancelled` |
| `RangeError` | `log.record(entry)` | `entry.kind` is not one of those six, or `entry.attempts` is not a non-negative safe integer |
| `RangeError` | `createWorkerPool(options)` | `options.timeoutMs` is not a positive safe integer |
| `RangeError` | `pool.addWorker(worker)` | `worker.limit` is not a positive safe integer |
| `RangeError` | `pool.complete(workerId, job)`, `pool.fail(workerId, job)` | `job.attempts` is not a positive safe integer |
| `RangeError` | `pool.take()`, `pool.complete()`, `pool.fail()`, `pool.expire()` | the clock (`now`, default `Date.now`) returns something other than a non-negative safe integer |
| `RangeError` | `createRenderOrders(options)` | `options.maxAttempts` is not a positive safe integer |
| `RangeError` | `createRenderOrders(options)` | a coupon's `percent` is not an integer from 1 to 100, its `uses` are not a positive safe integer, or a `code` is given twice |
| `RangeError` | `orders.get(number)`, `orders.cancel(number)` | `number` is not a positive safe integer |
| `RangeError` | `orders.cancel(number)` | the refund would take the wallet's balance past `Number.MAX_SAFE_INTEGER`; nothing changes. `cancel` passes on every error of `refund()` except `ALREADY_REFUNDED` |
| `RangeError` | `renderPrice(job)` | `job.seconds` is not a positive safe integer, `job.resolution` is not `'720p'`, `'1080p'` or `'4k'` (other names such as `toString` included), or the price would exceed `Number.MAX_SAFE_INTEGER` |
| `RangeError` | `renderPrice(job)` | `job.discount` is given but is not an integer from 1 to 100 |
| `SpendLimitError` | `spend()`, `transfer()` (`src/wallet.js`) | `amount` is above the wallet's spend limit (for `transfer()` the sender's): its own, or `DEFAULT_SPEND_LIMIT` (10000). Carries `limit` and `requested`. Checked before the balance |
| `InsufficientPointsError` | `spend()`, `transfer()` (`src/wallet.js`) | `amount` is above the balance (for `transfer()` the sender's). Carries `available` and `requested` |
| `RefundError` | `refund()` (`src/wallet.js`) | `code: 'NOT_A_SPEND'`: the entry at `index` is a charge, a refund, a `transfer-out` or a `transfer-in`. `code: 'ALREADY_REFUNDED'`: that spend was refunded before. Carries `code` and `index` |
| `DuplicateJobError` | `queue.add(job)` (`src/render-queue.js`) | the queue already knows `job.id`, whatever the job's state. Carries `id` |
| `UnknownJobError` | `queue.complete(id)`, `queue.fail(id)`, `queue.cancel(id)` (`src/render-queue.js`) | the queue knows no job with `id`. Carries `id` |
| `JobNotRunningError` | `queue.complete(id)`, `queue.fail(id)` (`src/render-queue.js`) | the job is waiting, done, failed or cancelled. Carries `id` and `state`. Also from a pool call after a held job was reported to the queue directly |
| `JobNotWaitingError` | `queue.cancel(id)` (`src/render-queue.js`) | the job is running (also held by a worker and overdue), done, failed or already cancelled. Carries `id` and `state` |
| `DuplicateWorkerError` | `pool.addWorker(worker)` (`src/worker-pool.js`) | the pool already has a worker with `worker.id`. Carries `id` |
| `UnknownWorkerError` | `pool.take(workerId)`, `pool.complete()`, `pool.fail()` (`src/worker-pool.js`) | the pool has no worker with `workerId`. Carries `id` |
| `JobNotHeldError` | `pool.complete(workerId, job)`, `pool.fail(workerId, job)` (`src/worker-pool.js`) | that worker does not hold that attempt of the job: it timed out, was already reported, is held by another worker or again by the same one, or was never taken. Carries `workerId`, `jobId` and `attempts` |
| `UnknownOrderError` | `orders.get(number)`, `orders.cancel(number)` (`src/render-orders.js`) | there is no order with `number`. Carries `number` |
| `UnknownCouponError` | `orders.place(request)`, `orders.remainingUses(code)` (`src/render-orders.js`) | the desk has no coupon with that code (exact string; `toString` and the like included). Checked before the price. Carries `code` |
| `CouponUsedUpError` | `orders.place(request)` (`src/render-orders.js`) | the coupon has no uses left. Checked before the price. Carries `code` |
| `OrderNotWaitingError` | `orders.cancel(number)` (`src/render-orders.js`) | the order is running, done, failed or already cancelled. Checked before the wallet is touched. Carries `number` and `state` |

## Checks

```sh
npm test
npm run build
```

Licensed under the Apache License 2.0.
