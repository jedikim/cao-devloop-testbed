import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createRenderOrders, CouponUsedUpError, OrderNotWaitingError, UnknownCouponError, UnknownOrderError,
} from '../src/render-orders.js';
import { createJobLog } from '../src/job-log.js';
import { createWorkerPool } from '../src/worker-pool.js';
import { charge, createWallet, findRefund, history, refund, spend, balanceOf } from '../src/wallet.js';
import { rejectsAll } from './rejects.js';

const short = { seconds: 10, resolution: '720p' }; // price 50

/** Runs the next job and fails it `times` times. */
function failNext(orders, times) {
  for (let i = 0; i < times; i += 1) orders.queue.fail(orders.queue.next().id);
}

test('place spends the price, queues the job and returns the order; rush goes first', () => {
  const orders = createRenderOrders();
  const wallet = createWallet(1000);
  charge(wallet, 1, 'gift');
  assert.deepEqual(orders.place({ wallet, seconds: 100, resolution: '1080p' }),
    { number: 1, jobId: 'order-1', price: 300, state: 'waiting', refunded: 0, ledgerIndex: 1, coupon: undefined });
  assert.equal(orders.place({ wallet, seconds: 30, resolution: '720p', rush: true }).number, 2); // 60 * 1.5
  assert.deepEqual(history(wallet).map((e) => [e.type, e.amount, e.memo]),
    [['charge', 1, 'gift'], ['spend', 300, 'render order 1'], ['spend', 90, 'render order 2']]);
  assert.deepEqual(orders.queue.toCsv().split('\r\n').slice(1), ['order-1,0,waiting,0', 'order-2,1,waiting,0']);
  assert.equal(orders.queue.next().id, 'order-2');
  assert.equal(orders.get(2).state, 'running');
  orders.queue.complete('order-2');
  assert.deepEqual([orders.get(2).state, orders.get(1).state, balanceOf(wallet)], ['done', 'waiting', 611]);
});

test('a rejected order changes nothing: wallet, queue, log and the next number', () => {
  const log = createJobLog();
  const orders = createRenderOrders({ log });
  const wallet = createWallet(40, { spendLimit: 60 });
  const before = JSON.stringify(wallet);
  rejectsAll([
    [(seconds) => orders.place({ wallet, seconds, resolution: '720p' }), [25], 'InsufficientPointsError', 'insufficient points: available 40, requested 50'],
    [(rush) => orders.place({ wallet, seconds: 30, resolution: '720p', rush }), [true], 'SpendLimitError', 'spend limit exceeded: limit 60, requested 90'],
    [(resolution) => orders.place({ wallet, seconds: 1, resolution }), ['8k'], 'RangeError', 'resolution must be one of 720p, 1080p, 4k'],
    [(rush) => orders.place({ wallet, ...short, rush }), ['yes'], 'TypeError', 'rush must be a boolean or omitted'],
    [(request) => orders.place(request), [null], 'TypeError', 'request must be an object'],
    [(seconds) => orders.place({ wallet, seconds, resolution: '720p' }), [0], 'RangeError', 'seconds must be a positive safe integer'],
    [(seconds) => orders.place({ wallet, seconds, resolution: '4k' }), [Number.MAX_SAFE_INTEGER], 'RangeError', 'price would exceed Number.MAX_SAFE_INTEGER'],
  ]);
  assert.throws(() => orders.place({ wallet: null, ...short }), TypeError);
  assert.deepEqual([JSON.stringify(wallet), orders.queue.stats().waiting, log.entries()], [before, 0, []]);
  charge(wallet, 10);
  assert.equal(orders.place({ wallet, ...short }).number, 1);
});

test('a final failure refunds the order once, to the wallet that paid; a retry refunds nothing', () => {
  const orders = createRenderOrders({ maxAttempts: 2 });
  const w1 = createWallet(500);
  const w2 = createWallet(500);
  orders.place({ wallet: w1, ...short }); // 1
  orders.place({ wallet: w2, ...short }); // 2
  orders.place({ wallet: w1, seconds: 50, resolution: '720p' }); // 3, price 100
  charge(w1, 7); // other entries since
  spend(w1, 3);
  failNext(orders, 1);
  assert.deepEqual([orders.get(1).state, orders.get(1).refunded, balanceOf(w1)], ['waiting', 0, 354]);
  failNext(orders, 4); // 2, 3, 1 (final), 2 (final)
  assert.deepEqual([1, 2, 3].map((n) => [orders.get(n).state, orders.get(n).refunded]),
    [['failed', 50], ['failed', 50], ['waiting', 0]]);
  assert.deepEqual([balanceOf(w1), balanceOf(w2)], [404, 500]);
  failNext(orders, 1); // order 3, later on w1 with a different price, fails finally too
  assert.deepEqual(history(w1).slice(-2), [
    { type: 'refund', amount: 50, balance: 404, memo: 'refund of render order 1', refundOf: 0 },
    { type: 'refund', amount: 100, balance: 504, memo: 'refund of render order 3', refundOf: 1 },
  ]);
  assert.deepEqual([1, 3].map((n) => [orders.get(n).state, orders.get(n).refunded]), [['failed', 50], ['failed', 100]]);
});

test('a worker pool time-out that fails the job for the last time refunds it', () => {
  const clock = { time: 0 };
  const orders = createRenderOrders({ maxAttempts: 1 });
  const pool = createWorkerPool({ queue: orders.queue, timeoutMs: 10, now: () => clock.time });
  pool.addWorker({ id: 'w', limit: 1 });
  const wallet = createWallet(50);
  orders.place({ wallet, ...short });
  pool.take('w');
  clock.time = 11;
  assert.deepEqual(pool.expire().map((job) => job.state), ['failed']);
  assert.deepEqual([orders.get(1).refunded, balanceOf(wallet)], [50, 50]);
});

test('a caller log that throws, calls orders and the wallet, or fills the wallet neither stops nor doubles the refund', () => {
  const run = (onFailed) => {
    const wallet = createWallet(100);
    const orders = createRenderOrders({ maxAttempts: 1, log: { record: (e) => e.kind === 'failed' && onFailed(orders, wallet) } });
    orders.place({ wallet, ...short });
    failNext(orders, 1);
    return { orders, wallet, refunds: history(wallet).filter((e) => e.type === 'refund').length };
  };
  const thrown = run(() => { throw new Error('log down'); });
  assert.deepEqual([thrown.orders.get(1).refunded, thrown.refunds], [50, 1]);
  const seen = {};
  const back = run((orders, wallet) => {
    Object.assign(seen, { state: orders.get(1).state, refunded: orders.get(1).refunded });
    try { refund(wallet, orders.get(1).ledgerIndex); } catch (e) { seen.code = e.code; }
    seen.nested = orders.place({ wallet, ...short }).number;
  });
  assert.deepEqual([seen, back.orders.get(1).refunded, back.refunds], [{ state: 'failed', refunded: 50, code: 'ALREADY_REFUNDED', nested: 2 }, 50, 1]);
  const full = run((orders, wallet) => charge(wallet, Number.MAX_SAFE_INTEGER - balanceOf(wallet)));
  assert.deepEqual([full.orders.get(1).refunded, balanceOf(full.wallet)], [50, Number.MAX_SAFE_INTEGER]);
});

test('a refund that cannot be made shows refunded 0 until made by hand; a refund made by hand is not paid twice', () => {
  const orders = createRenderOrders({ maxAttempts: 1 });
  const full = createWallet(100, { spendLimit: Number.MAX_SAFE_INTEGER });
  orders.place({ wallet: full, ...short });
  charge(full, Number.MAX_SAFE_INTEGER - 60); // a refund of 50 would pass MAX_SAFE_INTEGER
  const byHand = createWallet(100);
  const order = orders.place({ wallet: byHand, ...short });
  refund(byHand, order.ledgerIndex, 'by hand');
  assert.deepEqual([orders.get(2).state, orders.get(2).refunded], ['waiting', 50]);
  failNext(orders, 2);
  assert.deepEqual([orders.get(1).state, orders.get(1).refunded, balanceOf(full)], ['failed', 0, Number.MAX_SAFE_INTEGER - 10]);
  assert.deepEqual([orders.get(2).refunded, balanceOf(byHand)], [50, 100]);
  spend(full, 100); // make room, then refund by hand after the final failure
  refund(full, orders.get(1).ledgerIndex, 'by hand');
  assert.deepEqual([orders.get(1).state, orders.get(1).refunded], ['failed', 50]);
});

test('a job log passed as log gets every entry, in order', () => {
  const log = createJobLog();
  const orders = createRenderOrders({ maxAttempts: 2, log });
  const wallet = createWallet(200);
  orders.place({ wallet, ...short });
  failNext(orders, 2); // a retry, then the final failure
  orders.place({ wallet, ...short });
  orders.queue.complete(orders.queue.next().id);
  assert.deepEqual(log.entries().map(({ kind, id, attempts }) => `${kind} ${id} ${attempts}`), [
    'added order-1 0', 'started order-1 1', 'retried order-1 1', 'started order-1 2', 'failed order-1 2',
    'added order-2 0', 'started order-2 1', 'completed order-2 1',
  ]);
});

test('orders are copies; the queue has no add; unknown and invalid numbers and options are rejected', () => {
  const orders = createRenderOrders();
  const placed = orders.place({ wallet: createWallet(100), ...short });
  placed.price = 1;
  orders.get(1).state = 'done';
  assert.deepEqual([orders.get(1).price, orders.get(1).state], [50, 'waiting']);
  assert.ok(Object.isFrozen(orders) && Object.isFrozen(orders.queue));
  assert.deepEqual(Object.keys(orders.queue).sort(), ['complete', 'fail', 'next', 'stats', 'toCsv']);
  assert.throws(() => orders.get(2), (e) => e instanceof UnknownOrderError && e.number === 2 && e.message === 'order 2 does not exist');
  rejectsAll([
    [(n) => orders.get(n), [0, 1.5, '1', undefined], 'RangeError', 'number must be a positive safe integer'],
    [createRenderOrders, [null, 5], 'TypeError', 'options must be an object'],
    [(log) => createRenderOrders({ log }), [null, {}], 'TypeError', 'log must be a job log'],
    [(maxAttempts) => createRenderOrders({ maxAttempts }), [0], 'RangeError', 'maxAttempts must be a positive safe integer'],
  ]);
});

test('orders.toCsv lists every order as get() shows it, oldest first, and changes nothing', () => {
  const MAX = Number.MAX_SAFE_INTEGER;
  const log = createJobLog();
  const orders = createRenderOrders({ maxAttempts: 1, log });
  assert.equal(orders.toCsv(), 'number,price,state,refunded,coupon');
  const wallet = createWallet(400);
  const full = createWallet(100, { spendLimit: MAX });
  orders.place({ wallet, ...short }); // 1: done
  orders.place({ wallet: full, ...short }); // 2: failed, refund cannot be made
  charge(full, MAX - 60);
  orders.place({ wallet, ...short }); // 3: failed, refunded
  assert.throws(() => orders.place({ wallet, seconds: 1000, resolution: '4k' }), { name: 'InsufficientPointsError' });
  orders.place({ wallet, seconds: 30, resolution: '720p', rush: true }); // 4: running
  orders.place({ wallet, seconds: 50, resolution: '720p' }); // 5: waiting
  orders.queue.next(); // 4
  for (const report of ['complete', 'fail', 'fail']) orders.queue[report](orders.queue.next().id);
  const lines = ['number,price,state,refunded,coupon', '1,50,done,0,', '2,50,failed,0,', '3,50,failed,50,', '4,90,running,0,', '5,100,waiting,0,'];
  assert.equal(orders.toCsv(), lines.join('\r\n'));
  spend(full, 100); // make room, then refund by hand
  refund(full, orders.get(2).ledgerIndex);
  refund(wallet, orders.get(5).ledgerIndex);
  const state = () => JSON.stringify([wallet, full, log.entries(), orders.queue.toCsv(), [1, 2, 3, 4, 5].map(orders.get)]);
  const before = state();
  const csv = orders.toCsv();
  assert.equal(csv, [...lines.slice(0, 2), '2,50,failed,50,', ...lines.slice(3, 5), '5,100,waiting,100,'].join('\r\n'));
  assert.deepEqual(csv.split('\r\n').slice(1), [1, 2, 3, 4, 5].map(orders.get).map((o) => [o.number, o.price, o.state, o.refunded, ''].join(',')));
  assert.equal(state(), before);
  assert.equal(orders.queue.toCsv().split('\r\n')[0], 'id,priority,state,attempts');
});

test('findRefund returns a copy of the refund entry of a spend, or undefined', () => {
  const wallet = createWallet(100);
  spend(wallet, 30);
  assert.equal(findRefund(wallet, 0), undefined);
  refund(wallet, 0, 'back');
  const found = findRefund(wallet, 0);
  assert.deepEqual(found, { type: 'refund', amount: 30, balance: 100, memo: 'back', refundOf: 0 });
  found.amount = 1;
  assert.deepEqual([history(wallet)[1].amount, findRefund(wallet, 0).amount], [30, 30]);
});

/** Everything a cancel could change: the wallets, the orders, the queue and the log. */
const snapshot = (orders, log, ...wallets) => JSON.stringify([wallets, orders.toCsv(), orders.queue.toCsv(), orders.queue.stats(), log.entries()]);

test('cancel refunds a waiting order once, also one waiting for a retry, and takes its job out of the queue', () => {
  const log = createJobLog();
  const orders = createRenderOrders({ maxAttempts: 3, log });
  const wallet = createWallet(1000);
  const other = createWallet(500);
  orders.place({ wallet: other, ...short }); // 1, price 50
  charge(wallet, 9);
  orders.place({ wallet, seconds: 50, resolution: '720p' }); // 2, price 100, ledger 1
  orders.place({ wallet, seconds: 30, resolution: '720p', rush: true }); // 3, price 90, ledger 2
  failNext(orders, 1); // order 3 waits for a retry
  assert.deepEqual(orders.cancel(2), { number: 2, jobId: 'order-2', price: 100, state: 'cancelled', refunded: 100, ledgerIndex: 1, coupon: undefined });
  assert.deepEqual(orders.cancel(3), { number: 3, jobId: 'order-3', price: 90, state: 'cancelled', refunded: 90, ledgerIndex: 2, coupon: undefined });
  assert.deepEqual(history(wallet).slice(3).map((e) => [e.type, e.amount, e.refundOf]), [['refund', 100, 1], ['refund', 90, 2]]);
  assert.deepEqual([balanceOf(wallet), balanceOf(other)], [1009, 450]);
  const before = snapshot(orders, log, wallet, other);
  assert.throws(() => orders.cancel(2), (e) => e instanceof OrderNotWaitingError && e.name === 'OrderNotWaitingError'
    && e.number === 2 && e.state === 'cancelled' && e.message === 'order 2 is cancelled, not waiting');
  assert.equal(snapshot(orders, log, wallet, other), before);
  assert.deepEqual(log.entries({ kind: 'cancelled' }).map((e) => `${e.id} ${e.attempts}`), ['order-2 0', 'order-3 1']);
  assert.deepEqual(orders.queue.stats(), { waiting: 1, running: 0, done: 0, failed: 0, cancelled: 2 });
  assert.equal(orders.queue.next().id, 'order-1');
  assert.equal(orders.queue.next(), null);
  assert.equal(orders.toCsv(), ['number,price,state,refunded,coupon', '1,50,running,0,', '2,100,cancelled,100,', '3,90,cancelled,90,'].join('\r\n'));
  assert.deepEqual(orders.queue.toCsv().split('\r\n').slice(1), ['order-1,0,running,1', 'order-2,0,cancelled,0', 'order-3,1,cancelled,1']);
});

test('cancel refuses a running, done or failed order before the wallet is touched; nothing changes', () => {
  const log = createJobLog();
  const orders = createRenderOrders({ maxAttempts: 1, log });
  const wallet = createWallet(500, { spendLimit: Number.MAX_SAFE_INTEGER });
  for (let i = 0; i < 4; i += 1) orders.place({ wallet, ...short });
  orders.queue.complete(orders.queue.next().id); // 1 done
  failNext(orders, 1); // 2 failed, refunded
  orders.queue.next(); // 3 running
  charge(wallet, Number.MAX_SAFE_INTEGER - balanceOf(wallet)); // a refund now would overflow
  const before = snapshot(orders, log, wallet);
  for (const [number, state] of [[1, 'done'], [2, 'failed'], [3, 'running']]) {
    assert.throws(() => orders.cancel(number), (e) => e instanceof OrderNotWaitingError && e.number === number && e.state === state, state);
  }
  assert.throws(() => orders.cancel(9), (e) => e instanceof UnknownOrderError && e.number === 9);
  rejectsAll([[(n) => orders.cancel(n), [0, 1.5, '4', undefined, 99.5], 'RangeError', 'number must be a positive safe integer']]);
  assert.equal(snapshot(orders, log, wallet), before);
  assert.deepEqual(Object.keys(orders.queue).sort(), ['complete', 'fail', 'next', 'stats', 'toCsv']);
});

test('cancel refunds, then cancels the job, and only then the caller log hears of it, with the state already set', () => {
  const seen = [];
  const wallet = createWallet(300);
  const orders = createRenderOrders({
    log: {
      record(entry) {
        if (entry.kind !== 'cancelled') return;
        const order = orders.get(1);
        seen.push([order.state, order.refunded, balanceOf(wallet), orders.queue.stats().cancelled, orders.queue.toCsv().split('\r\n')[1]]);
        throw new Error('log down');
      },
    },
  });
  orders.place({ wallet, seconds: 40, resolution: '720p' }); // price 80
  assert.equal(orders.cancel(1).state, 'cancelled');
  assert.deepEqual(seen, [['cancelled', 80, 300, 1, 'order-1,0,cancelled,0']]);
  assert.equal(history(wallet).filter((e) => e.type === 'refund').length, 1);
});

test('a refund that would overflow is passed on and changes nothing; the cancel works once there is room', () => {
  const MAX = Number.MAX_SAFE_INTEGER;
  const log = createJobLog();
  const orders = createRenderOrders({ log });
  const full = createWallet(100, { spendLimit: MAX });
  orders.place({ wallet: full, ...short }); // 1, price 50
  orders.place({ wallet: createWallet(100), ...short }); // 2, same priority, behind 1
  charge(full, MAX - 60);
  const before = snapshot(orders, log, full);
  assert.throws(() => orders.cancel(1), { name: 'RangeError', message: 'balance would exceed Number.MAX_SAFE_INTEGER' });
  assert.equal(snapshot(orders, log, full), before);
  assert.deepEqual([orders.get(1).state, orders.get(1).refunded], ['waiting', 0]);
  spend(full, 77);
  assert.deepEqual([orders.cancel(1).state, orders.get(1).refunded, balanceOf(full)], ['cancelled', 50, MAX - 37]);
  assert.equal(orders.queue.next().id, 'order-2');
});

test('after a cancel refused for overflow, next() still starts the order ahead of an equal-priority later one', () => {
  const MAX = Number.MAX_SAFE_INTEGER;
  const orders = createRenderOrders();
  const full = createWallet(300, { spendLimit: MAX });
  orders.place({ wallet: createWallet(200), seconds: 40, resolution: '720p', rush: true }); // 1, priority 1
  orders.place({ wallet: full, seconds: 30, resolution: '1080p' }); // 2, price 90, priority 0
  orders.place({ wallet: createWallet(200), seconds: 35, resolution: '720p' }); // 3, priority 0, behind 2
  charge(full, MAX - balanceOf(full) - 89);
  assert.throws(() => orders.cancel(2), { name: 'RangeError' });
  assert.deepEqual([1, 2, 3].map(() => orders.queue.next()?.id), ['order-1', 'order-2', 'order-3']);
});

test('a spend refunded by hand is not paid again on cancel; any other refund failure is passed on with nothing changed', () => {
  const log = createJobLog();
  const orders = createRenderOrders({ log });
  const wallet = createWallet(400);
  orders.place({ wallet, ...short }); // 1, ledger 0
  orders.place({ wallet, seconds: 35, resolution: '720p' }); // 2, price 70, ledger 1
  refund(wallet, 0, 'by hand');
  assert.deepEqual([orders.cancel(1).state, orders.get(1).refunded, balanceOf(wallet)], ['cancelled', 50, 330]);
  assert.deepEqual(history(wallet).filter((e) => e.type === 'refund').map((e) => [e.refundOf, e.memo]), [[0, 'by hand']]);
  wallet.ledger[1].type = 'charge'; // a wallet changed behind refund()'s back: NOT_A_SPEND
  const before = snapshot(orders, log, wallet);
  assert.throws(() => orders.cancel(2), { name: 'RefundError', code: 'NOT_A_SPEND', index: 1 });
  assert.equal(snapshot(orders, log, wallet), before);
  wallet.ledger[1].type = 'spend';
  assert.equal(orders.cancel(2).refunded, 70);
});

test('an order a worker holds, also overdue, cannot be cancelled until the pool puts it back; then no worker gets it', () => {
  const clock = { time: 0 };
  const log = createJobLog();
  const orders = createRenderOrders({ maxAttempts: 2, log });
  const pool = createWorkerPool({ queue: orders.queue, timeoutMs: 10, now: () => clock.time });
  pool.addWorker({ id: 'w', limit: 2 });
  const wallet = createWallet(200);
  orders.place({ wallet, ...short });
  const job = pool.take('w');
  clock.time = 50;
  const before = snapshot(orders, log, wallet);
  assert.throws(() => orders.cancel(1), { name: 'OrderNotWaitingError', state: 'running' });
  assert.equal(snapshot(orders, log, wallet), before);
  pool.expire(); // back to waiting for a retry
  assert.deepEqual([orders.cancel(1).state, balanceOf(wallet)], ['cancelled', 200]);
  assert.equal(pool.take('w'), null);
  assert.throws(() => pool.complete('w', job), { name: 'JobNotHeldError' });
  assert.deepEqual(log.entries({ id: 'order-1' }).map((e) => `${e.kind} ${e.attempts}`), ['added 0', 'started 1', 'retried 1', 'cancelled 1']);
});

/** 100 seconds of 720p: 200 points before a discount. */
const long = { seconds: 100, resolution: '720p' };

/** Everything a rejected place() could change, and the next order number. */
const placeState = (orders, wallet, codes) => JSON.stringify([wallet, orders.toCsv(), orders.queue.toCsv(),
  codes.map((code) => orders.remainingUses(code))]);

test('place with a coupon charges the discounted price, counts one use and get() shows the code', () => {
  const orders = createRenderOrders({ coupons: [{ code: 'SAVE25', percent: 25, uses: 3 }, { code: 'HALF', percent: 50, uses: 7 }] });
  const wallet = createWallet(2000);
  assert.deepEqual(orders.place({ wallet, ...long, coupon: 'SAVE25' }),
    { number: 1, jobId: 'order-1', price: 150, state: 'waiting', refunded: 0, ledgerIndex: 0, coupon: 'SAVE25' });
  assert.equal(orders.place({ wallet, seconds: 13, resolution: '1080p', rush: true, coupon: 'HALF' }).price, 50); // 59 / 2 = 29.5 -> 30, lifted to 50
  assert.equal(orders.place({ wallet, seconds: 200, resolution: '1080p', rush: true, coupon: 'HALF' }).price, 450); // 900 / 2
  assert.deepEqual(orders.place({ wallet, ...long, discount: 90, percent: 90 }), // no coupon: request discounts are ignored
    { number: 4, jobId: 'order-4', price: 200, state: 'waiting', refunded: 0, ledgerIndex: 3, coupon: undefined });
  assert.equal(orders.place({ wallet, ...long, coupon: 'SAVE25', discount: 90, percent: 90 }).price, 150);
  assert.deepEqual([orders.remainingUses('SAVE25'), orders.remainingUses('HALF')], [1, 5]);
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => orders.get(n).coupon), ['SAVE25', 'HALF', 'HALF', undefined, 'SAVE25']);
  assert.equal(balanceOf(wallet), 2000 - 150 - 50 - 450 - 200 - 150);
  assert.equal(orders.toCsv().split('\r\n')[0], 'number,price,state,refunded,coupon');
});

test('a bad, unknown or used-up coupon is rejected before the price is computed; nothing changes', () => {
  const log = createJobLog();
  const orders = createRenderOrders({ log, coupons: [{ code: 'ONE', percent: 10, uses: 1 }, { code: '__proto__', percent: 20, uses: 2 }] });
  const wallet = createWallet(500);
  assert.equal(orders.place({ wallet, ...long, coupon: 'ONE' }).price, 180);
  const before = placeState(orders, wallet, ['ONE', '__proto__']);
  const entries = log.entries().length;
  const bad = { wallet, seconds: 0, resolution: '8k' }; // renderPrice() would throw a RangeError
  rejectsAll([
    [(coupon) => orders.place({ ...bad, coupon }), ['', null, 5, false, new String('ONE'), ['ONE'], {}], 'TypeError', 'coupon must be a non-empty string'],
  ]);
  for (const code of ['NOPE', 'one', 'ONE ', 'toString', 'constructor', 'hasOwnProperty']) {
    assert.throws(() => orders.place({ ...bad, coupon: code }), (e) => e instanceof UnknownCouponError && e.name === 'UnknownCouponError'
      && e.code === code && e.message === `coupon ${JSON.stringify(code)} does not exist`, code);
  }
  assert.throws(() => orders.place({ ...bad, coupon: 'ONE' }), (e) => e instanceof CouponUsedUpError && e.name === 'CouponUsedUpError'
    && e.code === 'ONE' && e.message === 'coupon "ONE" has no uses left');
  assert.equal(placeState(orders, wallet, ['ONE', '__proto__']), before);
  assert.equal(log.entries().length, entries);
  assert.deepEqual([orders.place({ wallet, ...long, coupon: '__proto__' }).number, orders.remainingUses('__proto__')], [2, 1]);
});

test('an order rejected by renderPrice() or spend() uses no coupon use and no order number', () => {
  const orders = createRenderOrders({ coupons: [{ code: 'TEN', percent: 10, uses: 2 }] });
  const wallet = createWallet(300, { spendLimit: 250 });
  const before = placeState(orders, wallet, ['TEN']);
  for (const [request, name] of [
    [{ seconds: 0, resolution: '720p' }, 'RangeError'], [{ seconds: 10, resolution: '480p' }, 'RangeError'],
    [{ seconds: 10, resolution: '720p', rush: 'yes' }, 'TypeError'],
    [{ seconds: 200, resolution: '720p' }, 'SpendLimitError'], // 400 * 0.9 = 360 > 250
  ]) assert.throws(() => orders.place({ wallet, ...request, coupon: 'TEN' }), { name }, JSON.stringify(request));
  orders.place({ wallet, seconds: 130, resolution: '720p', coupon: 'TEN' }); // 234, balance 66
  const after = placeState(orders, wallet, ['TEN']);
  assert.notEqual(after, before);
  assert.throws(() => orders.place({ wallet, seconds: 50, resolution: '720p', coupon: 'TEN' }), { name: 'InsufficientPointsError' });
  assert.equal(placeState(orders, wallet, ['TEN']), after);
  assert.deepEqual([orders.remainingUses('TEN'), orders.place({ wallet, ...short, coupon: 'TEN' }).number], [1, 2]);
  assert.equal(orders.remainingUses('TEN'), 0);
});

test('the use is counted and the order registered before the job is added; a log on added may place and cancel again', () => {
  const seen = [];
  let orders;
  const wallet = createWallet(1000);
  orders = createRenderOrders({
    coupons: [{ code: 'C', percent: 20, uses: 3 }],
    log: {
      record(entry) {
        if (entry.kind !== 'added' || entry.id !== 'order-1') return;
        seen.push([orders.get(1).coupon, orders.get(1).state, orders.remainingUses('C')]);
        orders.place({ wallet, ...long, coupon: 'C' }); // 2
        seen.push(orders.remainingUses('C'));
        orders.cancel(1);
        seen.push(orders.remainingUses('C'));
      },
    },
  });
  const placed = orders.place({ wallet, ...long, coupon: 'C' });
  assert.deepEqual(seen, [['C', 'waiting', 2], 1, 2]);
  assert.deepEqual([placed.number, placed.state, placed.refunded], [1, 'cancelled', 160]);
  assert.deepEqual([orders.get(2).state, orders.remainingUses('C'), balanceOf(wallet)], ['waiting', 2, 840]);
  assert.deepEqual(orders.queue.toCsv().split('\r\n').slice(1), ['order-1,0,cancelled,0', 'order-2,0,waiting,0']);
});

test('the use comes back once on cancel and on final failure, before the caller log, never on retry, completion or refused cancel', () => {
  const seen = [];
  let orders;
  const wallet = createWallet(3000);
  orders = createRenderOrders({
    maxAttempts: 2,
    coupons: [{ code: 'ONE', percent: 10, uses: 1 }, { code: 'TWO', percent: 30, uses: 1 }],
    log: {
      record(entry) {
        if (entry.kind !== 'cancelled' && entry.kind !== 'failed') return;
        const code = orders.get(Number(entry.id.slice(6))).coupon;
        seen.push(`${entry.kind} ${code} ${orders.remainingUses(code)}`);
        seen.push(orders.place({ wallet, ...short, coupon: code }).number); // the code works again at once
      },
    },
  });
  orders.place({ wallet, ...long, coupon: 'ONE' }); // 1
  orders.place({ wallet, ...long, coupon: 'TWO' }); // 2
  orders.queue.fail(orders.queue.next().id); // 1 waits for a retry
  assert.equal(orders.remainingUses('ONE'), 0);
  orders.cancel(1); // ONE back, callback places 3 with ONE
  orders.queue.fail(orders.queue.next().id); // 2 retried
  orders.queue.complete(orders.queue.next().id); // 3 done
  orders.queue.fail(orders.queue.next().id); // 2 failed for the last time: TWO back, callback places 4 with TWO
  assert.deepEqual(seen, ['cancelled ONE 1', 3, 'failed TWO 1', 4]);
  assert.deepEqual([orders.remainingUses('ONE'), orders.remainingUses('TWO')], [0, 0]);
  refund(wallet, orders.get(3).ledgerIndex, 'by hand'); // done order refunded by hand: no use back
  for (const n of [1, 2, 3]) assert.throws(() => orders.cancel(n), { name: 'OrderNotWaitingError' });
  orders.queue.next(); // 4 running
  assert.throws(() => orders.cancel(4), { name: 'OrderNotWaitingError' });
  assert.deepEqual([orders.remainingUses('ONE'), orders.remainingUses('TWO'), orders.remainingUses('ONE')], [0, 0, 0]);
  assert.deepEqual([1, 2, 3, 4].map((n) => orders.get(n).refunded), [180, 140, 50, 0]);
});

test('a spend refunded by hand before the cancel gives the use back once, at the cancel', () => {
  const orders = createRenderOrders({ coupons: [{ code: 'ONE', percent: 10, uses: 1 }] });
  const wallet = createWallet(500);
  orders.place({ wallet, ...long, coupon: 'ONE' });
  refund(wallet, 0, 'by hand');
  assert.equal(orders.remainingUses('ONE'), 0); // still waiting: the use stays spent
  assert.throws(() => orders.place({ wallet, ...long, coupon: 'ONE' }), CouponUsedUpError);
  orders.cancel(1);
  assert.deepEqual([orders.remainingUses('ONE'), orders.remainingUses('ONE')], [1, 1]);
  assert.equal(history(wallet).filter((e) => e.type === 'refund').length, 1);
  orders.place({ wallet, ...long, coupon: 'ONE' });
  assert.equal(orders.remainingUses('ONE'), 0);
});

test('a final failure whose refund overflows keeps the use; a later refund by hand gives it back once, at the next lookup', () => {
  const MAX = Number.MAX_SAFE_INTEGER;
  for (const lookup of ['place', 'remainingUses']) {
    const orders = createRenderOrders({ maxAttempts: 1, coupons: [{ code: 'ONE', percent: 10, uses: 1 }, { code: 'X', percent: 5, uses: 9 }] });
    const full = createWallet(500, { spendLimit: MAX });
    const other = createWallet(1000);
    orders.place({ wallet: full, ...long, coupon: 'ONE' }); // 180
    orders.place({ wallet: other, ...long, coupon: 'X' });
    charge(full, MAX - balanceOf(full) - 100);
    failNext(orders, 1);
    assert.deepEqual([orders.get(1).state, orders.get(1).refunded], ['failed', 0]);
    assert.throws(() => orders.place({ wallet: other, ...short, coupon: 'ONE' }), CouponUsedUpError);
    assert.equal(orders.remainingUses('ONE'), 0);
    spend(full, 500);
    refund(full, 0, 'by hand'); // nobody calls get() or toCsv() after this
    failNext(orders, 1); // order 2 fails finally: its own code X gets its use back, ONE does not
    if (lookup === 'place') {
      assert.equal(orders.place({ wallet: other, ...short, coupon: 'ONE' }).coupon, 'ONE', lookup);
      assert.equal(orders.remainingUses('ONE'), 0, lookup);
    } else {
      assert.deepEqual([orders.remainingUses('ONE'), orders.remainingUses('ONE')], [1, 1], lookup);
    }
    assert.equal(orders.remainingUses('X'), 9, lookup);
  }
});

test('the coupons option is checked, copied into the desk, and matched as exact strings', () => {
  rejectsAll([
    [(coupons) => createRenderOrders({ coupons }), [null, 'A', 5, {}, { length: 1, 0: { code: 'A', percent: 1, uses: 1 } }], 'TypeError', 'coupons must be an array or omitted'],
    [(coupons) => createRenderOrders({ coupons }), [[null], [undefined], [5], ['A'], new Array(1)], 'TypeError', 'coupons[0] must be an object'],
    [(code) => createRenderOrders({ coupons: [{ code, percent: 1, uses: 1 }] }), [undefined, '', 5, null, new String('A')], 'TypeError', 'coupons[0].code must be a non-empty string'],
    [(percent) => createRenderOrders({ coupons: [{ code: 'A', percent, uses: 1 }] }), [undefined, 0, 101, 1.5, '5', null], 'RangeError', 'coupons[0].percent must be an integer from 1 to 100'],
    [(uses) => createRenderOrders({ coupons: [{ code: 'A', percent: 1, uses }] }), [undefined, 0, -1, 1.5, '2', null, Number.MAX_SAFE_INTEGER + 1], 'RangeError', 'coupons[0].uses must be a positive safe integer'],
    [(code) => createRenderOrders({ coupons: [{ code: 'A', percent: 5, uses: 1 }, { code, percent: 6, uses: 2 }] }), ['A'], 'RangeError', 'coupon "A" is given twice'],
  ]);
  const hole = [{ code: 'A', percent: 5, uses: 1 }];
  hole[2] = { code: 'B', percent: 5, uses: 1 };
  assert.throws(() => createRenderOrders({ coupons: hole }), { name: 'TypeError', message: 'coupons[1] must be an object' });
  const inherited = Object.setPrototypeOf(new Array(1), [{ code: 'X', percent: 100, uses: 1 }]);
  assert.throws(() => createRenderOrders({ coupons: inherited }), { name: 'TypeError', message: 'coupons[0] must be an object' });
  let reads = 0;
  const once = [];
  Object.defineProperty(once, 0, { enumerable: true, get: () => (reads += 1) === 1 ? { code: 'G', percent: 10, uses: 1 } : undefined });
  assert.equal(createRenderOrders({ coupons: once }).remainingUses('G'), 1);
  assert.equal(reads, 1);
  assert.throws(() => createRenderOrders().place({ wallet: createWallet(100), ...short, coupon: 'A' }), UnknownCouponError);
  assert.equal(createRenderOrders({ coupons: undefined }).place({ wallet: createWallet(100), ...short }).coupon, undefined);
  const list = [{ code: 'A', percent: 50, uses: 1 }, { code: 'toString', percent: 10, uses: 2 }];
  const orders = createRenderOrders({ coupons: list });
  list[0].percent = 1;
  list[0].uses = 50;
  list[1].code = 'B';
  list.push({ code: 'C', percent: 1, uses: 1 });
  const wallet = createWallet(1000);
  assert.equal(orders.place({ wallet, ...long, coupon: 'A' }).price, 100);
  assert.throws(() => orders.place({ wallet, ...long, coupon: 'A' }), CouponUsedUpError);
  for (const code of ['B', 'C', 'a', '__proto__', 'valueOf']) assert.throws(() => orders.remainingUses(code), (e) => e instanceof UnknownCouponError && e.code === code, code);
  assert.equal(orders.remainingUses('toString'), 2);
  rejectsAll([[(code) => orders.remainingUses(code), [undefined, '', 5, null], 'TypeError', 'code must be a non-empty string']]);
});

test('two desks made from the same coupons do not share counts', () => {
  const coupons = [{ code: 'ONE', percent: 10, uses: 1 }];
  const a = createRenderOrders({ coupons });
  const b = createRenderOrders({ coupons });
  a.place({ wallet: createWallet(500), ...long, coupon: 'ONE' });
  assert.deepEqual([a.remainingUses('ONE'), b.remainingUses('ONE')], [0, 1]);
  assert.equal(b.place({ wallet: createWallet(500), ...long, coupon: 'ONE' }).price, 180);
  a.cancel(1);
  assert.deepEqual([a.remainingUses('ONE'), b.remainingUses('ONE')], [1, 0]);
});

test('orders.toCsv ends each row with the coupon code, quoted by csv.js when needed, in every state', () => {
  const MAX = Number.MAX_SAFE_INTEGER;
  const coupons = [{ code: 'A,B', percent: 10, uses: 5 }, { code: 'say "hi"', percent: 50, uses: 5 }, { code: 'L\r\nF', percent: 20, uses: 5 }, { code: 'PLAIN', percent: 25, uses: 5 }];
  const orders = createRenderOrders({ maxAttempts: 1, coupons });
  const wallet = createWallet(5000);
  const full = createWallet(500, { spendLimit: MAX });
  orders.place({ wallet, ...long, coupon: 'PLAIN' }); // 1: done, 150
  orders.place({ wallet, ...long, coupon: 'A,B' }); // 2: failed, refunded, use back, 180
  orders.place({ wallet: full, ...long, coupon: 'say "hi"' }); // 3: failed, refund overflowed, 100
  orders.place({ wallet, ...long, coupon: 'L\r\nF' }); // 4: running, 160
  orders.place({ wallet, ...long, coupon: 'A,B' }); // 5: cancelled, use back
  orders.place({ wallet, ...long }); // 6: waiting, no coupon, 200
  orders.place({ wallet, ...long, coupon: 'PLAIN' }); // 7: waiting
  charge(full, MAX - balanceOf(full) - 50);
  orders.queue.complete(orders.queue.next().id);
  failNext(orders, 2);
  orders.queue.next();
  orders.cancel(5);
  assert.deepEqual([orders.remainingUses('A,B'), orders.remainingUses('PLAIN')], [5, 3]);
  const queueCsv = orders.queue.toCsv();
  assert.equal(orders.toCsv(), [
    'number,price,state,refunded,coupon', '1,150,done,0,PLAIN', '2,180,failed,180,"A,B"', '3,100,failed,0,"say ""hi"""',
    '4,160,running,0,"L\r\nF"', '5,180,cancelled,180,"A,B"', '6,200,waiting,0,', '7,150,waiting,0,PLAIN',
  ].join('\r\n'));
  assert.equal(queueCsv, ['id,priority,state,attempts', 'order-1,0,done,1', 'order-2,0,failed,1', 'order-3,0,failed,1',
    'order-4,0,running,1', 'order-5,0,cancelled,0', 'order-6,0,waiting,0', 'order-7,0,waiting,0'].join('\r\n'));
  assert.equal(orders.queue.toCsv(), queueCsv);
});
