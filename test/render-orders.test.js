import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRenderOrders, UnknownOrderError } from '../src/render-orders.js';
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
    { number: 1, jobId: 'order-1', price: 300, state: 'waiting', refunded: 0, ledgerIndex: 1 });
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
  assert.equal(orders.toCsv(), 'number,price,state,refunded');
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
  const lines = ['number,price,state,refunded', '1,50,done,0', '2,50,failed,0', '3,50,failed,50', '4,90,running,0', '5,100,waiting,0'];
  assert.equal(orders.toCsv(), lines.join('\r\n'));
  spend(full, 100); // make room, then refund by hand
  refund(full, orders.get(2).ledgerIndex);
  refund(wallet, orders.get(5).ledgerIndex);
  const state = () => JSON.stringify([wallet, full, log.entries(), orders.queue.toCsv(), [1, 2, 3, 4, 5].map(orders.get)]);
  const before = state();
  const csv = orders.toCsv();
  assert.equal(csv, [...lines.slice(0, 2), '2,50,failed,50', ...lines.slice(3, 5), '5,100,waiting,100'].join('\r\n'));
  assert.deepEqual(csv.split('\r\n').slice(1), [1, 2, 3, 4, 5].map(orders.get).map((o) => [o.number, o.price, o.state, o.refunded].join(',')));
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
