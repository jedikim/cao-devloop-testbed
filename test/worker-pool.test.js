import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRenderQueue } from '../src/render-queue.js';
import { createJobLog } from '../src/job-log.js';
import {
  createWorkerPool, DuplicateWorkerError, UnknownWorkerError, JobNotHeldError,
} from '../src/worker-pool.js';
import { rejectsAll } from './rejects.js';

/** A queue with jobs `ids` (default a, b, c), a log, a fake clock and a pool with workers w1 (limit 2) and w2 (limit 1). */
function setup({ maxAttempts = 2, timeoutMs = 100, ids = ['a', 'b', 'c'] } = {}) {
  const clock = { time: 1000 };
  const log = createJobLog();
  const queue = createRenderQueue({ maxAttempts, log });
  for (const id of ids) queue.add({ id });
  const pool = createWorkerPool({ queue, timeoutMs, now: () => clock.time });
  pool.addWorker({ id: 'w1', limit: 2 });
  pool.addWorker({ id: 'w2', limit: 1 });
  return { clock, log, queue, pool };
}

const notHeld = { name: 'JobNotHeldError' };

test('workers take jobs up to their limit; a finished or failed job frees its place', () => {
  const { pool, queue } = setup();
  const a = pool.take('w1');
  const b = pool.take('w1');
  assert.deepEqual([a.id, b.id], ['a', 'b']);
  assert.equal(pool.take('w1'), null); // at its limit
  assert.equal(pool.take('w2').id, 'c');
  assert.equal(pool.take('w2'), null);
  assert.equal(pool.complete('w1', a).state, 'done');
  assert.equal(pool.take('w1'), null); // place free, but nothing waits
  assert.equal(pool.fail('w1', b).state, 'waiting');
  assert.deepEqual(pool.take('w1'), { id: 'b', priority: 0, state: 'running', attempts: 2 });
  assert.deepEqual(queue.stats(), { waiting: 0, running: 2, done: 1, failed: 0, cancelled: 0 });
});

test('a report at exactly timeoutMs counts; one millisecond later the job has timed out', () => {
  const { pool, clock } = setup();
  const a = pool.take('w1');
  clock.time += 100;
  assert.equal(pool.complete('w1', a).state, 'done');
  const b = pool.take('w1');
  clock.time += 101;
  assert.throws(() => pool.complete('w1', b), notHeld);
});

test('expire fails several jobs at once, oldest first, through queue.fail()', () => {
  const { pool, clock, log, queue } = setup({ maxAttempts: 2, ids: ['a', 'b'] });
  const a = pool.take('w1');
  clock.time += 10;
  pool.take('w2'); // b
  pool.fail('w1', a); // a waits again, attempt 1 used
  const a2 = pool.take('w1'); // a, attempt 2
  clock.time += 150;
  assert.deepEqual(pool.expire(), [
    { id: 'b', priority: 0, state: 'waiting', attempts: 1 },
    { id: 'a', priority: 0, state: 'failed', attempts: 2 },
  ]);
  assert.deepEqual(pool.expire(), []);
  assert.throws(() => pool.complete('w1', a2), notHeld); // late report after the final failure
  assert.deepEqual(log.entries({ kind: 'retried' }).map((e) => e.id), ['a', 'b']);
  assert.deepEqual(log.entries({ kind: 'failed' }), [{ kind: 'failed', id: 'a', attempts: 2 }]);
  assert.deepEqual(queue.stats(), { waiting: 1, running: 0, done: 0, failed: 1, cancelled: 0 });
  assert.equal(pool.take('w2').id, 'b'); // the place of the timed-out job is free
});

test('late, repeated and foreign reports are rejected and leave the new attempt alone', () => {
  const { pool, clock, queue } = setup({ maxAttempts: 3, ids: ['a'] });
  const a = pool.take('w1');
  clock.time += 101;
  assert.throws(() => pool.complete('w1', a), notHeld); // timed out: a waits again
  assert.deepEqual(queue.stats(), { waiting: 1, running: 0, done: 0, failed: 0, cancelled: 0 });
  const again = pool.take('w1'); // the same worker takes a again
  assert.deepEqual([again.id, again.attempts], ['a', 2]);
  assert.throws(() => pool.fail('w1', a), notHeld); // attempt 1 is gone
  assert.throws(() => pool.complete('w2', again), notHeld); // held by w1, not w2
  assert.throws(() => pool.complete('w1', { id: 'c', attempts: 1 }), notHeld); // never held
  assert.equal(pool.complete('w1', again).state, 'done');
  assert.throws(() => pool.complete('w1', again), notHeld); // second report
  queue.add({ id: 'b' });
  const b = pool.take('w2');
  clock.time += 101;
  pool.expire();
  const b2 = pool.take('w1'); // another worker holds b now
  assert.throws(() => pool.fail('w2', b), notHeld);
  assert.deepEqual(queue.stats(), { waiting: 0, running: 1, done: 1, failed: 0, cancelled: 0 });
  assert.equal(pool.complete('w1', b2).state, 'done');
});

test('changing a returned job does not change the holding; the pool is frozen, the queue unchanged', () => {
  const { pool, clock, queue } = setup();
  assert.ok(Object.isFrozen(pool));
  assert.deepEqual(Object.keys(queue).sort(), ['add', 'cancel', 'complete', 'fail', 'next', 'stats', 'toCsv']);
  const a = pool.take('w1');
  const copy = { ...a };
  a.attempts = 9;
  a.id = 'b';
  assert.throws(() => pool.complete('w1', a), notHeld);
  clock.time += 101;
  const [expired] = pool.expire();
  expired.state = 'done';
  assert.throws(() => pool.complete('w1', copy), notHeld);
  assert.equal(pool.take('w1').id, 'b');
});

test('invalid workers, jobs, pool options and a broken clock are rejected', () => {
  const { pool } = setup();
  assert.throws(() => pool.addWorker({ id: 'w1', limit: 1 }), (e) => e instanceof DuplicateWorkerError && e.id === 'w1');
  for (const call of [() => pool.take('x'), () => pool.complete('x', {}), () => pool.fail('x', {})]) {
    assert.throws(call, (e) => e instanceof UnknownWorkerError && e.id === 'x');
  }
  assert.throws(() => pool.complete('w1', { id: 'a', attempts: 1 }), (e) =>
    e instanceof JobNotHeldError && e.workerId === 'w1' && e.jobId === 'a' && e.attempts === 1);
  const ok = { queue: createRenderQueue(), timeoutMs: 10 };
  const brokenClock = (time) => {
    const p = createWorkerPool({ ...ok, now: () => time });
    p.addWorker({ id: 'w', limit: 1 });
    return p;
  };
  const clockMessage = 'clock value must be a non-negative safe integer';
  const badTimes = [Number.NaN, -1, 1.5, undefined, '5', 2 ** 53];
  rejectsAll([
    [(id) => pool.take(id), ['', 5], 'TypeError', 'workerId must be a non-empty string'],
    [(job) => pool.complete('w1', job), [null, 'a'], 'TypeError', 'job must be an object'],
    [(id) => pool.fail('w1', { id, attempts: 1 }), [1n, 1, '', undefined], 'TypeError', 'job.id must be a non-empty string'],
    [(attempts) => pool.complete('w1', { id: 'a', attempts }), [0, 1.5, '1', Symbol('x'), Object.create(null), undefined],
      'RangeError', 'job.attempts must be a positive safe integer'],
    [(worker) => pool.addWorker(worker), [null], 'TypeError', 'worker must be an object'],
    [(id) => pool.addWorker({ id, limit: 1 }), [''], 'TypeError', 'id must be a non-empty string'],
    [(limit) => pool.addWorker({ id: 'w3', limit }), [0, -1, 1.5, '1', undefined], 'RangeError', 'limit must be a positive safe integer'],
    [createWorkerPool, [null], 'TypeError', 'options must be an object'],
    [(queue) => createWorkerPool({ ...ok, queue }), [{}, { next() {}, complete() {} }],
      'TypeError', 'queue must have next, complete and fail functions'],
    [(timeoutMs) => createWorkerPool({ ...ok, timeoutMs }), [0, -1, 1.5, '10', undefined],
      'RangeError', 'timeoutMs must be a positive safe integer'],
    [(now) => createWorkerPool({ ...ok, now }), [5], 'TypeError', 'now must be a function or omitted'],
    [(time) => brokenClock(time).take('w'), badTimes, 'RangeError', clockMessage],
    [(time) => brokenClock(time).expire(), badTimes, 'RangeError', clockMessage],
  ]);
  assert.deepEqual(createWorkerPool(ok).expire(), []); // default clock: Date.now
});

test('a log that always throws leaves the same queue state as no log', () => {
  const run = (log) => {
    const clock = { time: 0 };
    const queue = createRenderQueue({ maxAttempts: 2, log });
    const pool = createWorkerPool({ queue, timeoutMs: 10, now: () => clock.time });
    pool.addWorker({ id: 'w', limit: 3 });
    for (const id of ['a', 'b', 'c', 'd']) queue.add({ id });
    const a = pool.take('w');
    const b = pool.take('w');
    pool.take('w');
    const results = [pool.complete('w', a), pool.fail('w', b), pool.take('w'), pool.take('w')];
    clock.time = 11;
    results.push(pool.expire(), pool.take('w'));
    return { results, stats: queue.stats(), csv: queue.toCsv() };
  };
  const broken = { record() { throw new Error('log down'); } };
  const expected = run(undefined);
  assert.equal(expected.results[4].length, 3); // several jobs timed out at once
  assert.deepEqual(run(broken), expected);
});

test('when one expired job was reported directly to the queue, the next expire() handles the rest', () => {
  const { pool, clock, queue } = setup({ maxAttempts: 2, ids: ['a', 'b', 'c'] });
  pool.addWorker({ id: 'w3', limit: 3 });
  for (let i = 0; i < 3; i += 1) pool.take('w3');
  queue.complete('a'); // bypasses the pool
  clock.time += 101;
  assert.throws(() => pool.expire(), { name: 'JobNotRunningError' });
  assert.deepEqual(pool.expire().map((job) => [job.id, job.state]), [['b', 'waiting'], ['c', 'waiting']]);
  assert.deepEqual(queue.stats(), { waiting: 2, running: 0, done: 1, failed: 0, cancelled: 0 });
  assert.deepEqual(pool.expire(), []);
});

test('after a direct queue.fail(), a new take by another worker makes the old holding stale', () => {
  const scenario = () => {
    const { pool, clock, queue } = setup({ maxAttempts: 2, ids: ['a'] });
    const old = pool.take('w1'); // attempt 1
    queue.fail('a'); // reported directly, a waits again
    clock.time += 50;
    const current = pool.take('w2'); // attempt 2
    return { pool, clock, queue, old, current };
  };
  for (const report of ['complete', 'fail']) {
    const { pool, queue, old, current } = scenario();
    assert.throws(() => pool[report]('w1', old), notHeld, report);
    assert.deepEqual(queue.stats(), { waiting: 0, running: 1, done: 0, failed: 0, cancelled: 0 });
    assert.equal(pool.complete('w2', current).state, 'done');
  }
  const { pool, clock, old, current } = scenario();
  clock.time += 51; // past w1's old limit, within w2's
  assert.deepEqual(pool.expire(), []);
  assert.throws(() => pool.complete('w1', old), notHeld);
  assert.deepEqual(pool.complete('w2', current), { id: 'a', priority: 0, state: 'done', attempts: 2 });
  assert.equal(pool.take('w1'), null); // w1's place is free again; nothing waits
});

test('limit 1: complete, fail and a time-out (handled by take itself) each free the place', () => {
  for (const free of ['complete', 'fail', 'timeout']) {
    const { pool, clock, log } = setup();
    const a = pool.take('w2'); // limit 1, b and c wait
    assert.equal(pool.take('w2'), null, free);
    if (free === 'timeout') clock.time += 101;
    else pool[free]('w2', a);
    assert.equal(pool.take('w2').id, 'b', free);
    assert.equal(log.entries({ id: 'a', kind: 'retried' }).length, free === 'complete' ? 0 : 1, free);
  }
});

test('a rejected call leaves an overdue job alone; the next valid call handles it', () => {
  const { pool, clock, log, queue } = setup({ maxAttempts: 1 });
  pool.take('w1');
  clock.time += 101;
  assert.throws(() => pool.take('missing'), UnknownWorkerError);
  assert.throws(() => pool.complete('w1', null), TypeError);
  assert.deepEqual([queue.stats().running, log.entries({ kind: 'failed' })], [1, []]);
  assert.deepEqual(pool.expire().map((job) => job.state), ['failed']);
});

/** A pool whose log runs `hooks.record(entry)` and keeps the messages of what it throws. */
function hooked() {
  const hooks = { record() {}, errors: [] };
  const log = { record(entry) { try { hooks.record(entry); } catch (e) { hooks.errors.push(e.message); } } };
  const clock = { time: 0 };
  const queue = createRenderQueue({ maxAttempts: 2, log });
  const pool = createWorkerPool({ queue, timeoutMs: 10, now: () => clock.time });
  pool.addWorker({ id: 'w1', limit: 1 });
  pool.addWorker({ id: 'w2', limit: 2 });
  return { hooks, clock, queue, pool };
}

const busy = 'the pool is busy: take() was called during another pool call';

test('a take from inside a log record during take is refused, so only one job starts', () => {
  const { hooks, queue, pool } = hooked();
  queue.add({ id: 'a' });
  queue.add({ id: 'b' });
  hooks.record = (entry) => entry.kind === 'started' && pool.take('w1');
  const a = pool.take('w1');
  hooks.record = () => {};
  assert.deepEqual([hooks.errors, queue.stats()], [[busy], { waiting: 1, running: 1, done: 0, failed: 0, cancelled: 0 }]);
  assert.equal(pool.take('w1'), null);
  assert.equal(pool.complete('w1', a).state, 'done');
  assert.equal(pool.take('w1').id, 'b');
});

test('a take from inside a log record during expire cannot start an attempt that the expire then fails', () => {
  const { hooks, clock, queue, pool } = hooked();
  queue.add({ id: 'a' });
  pool.take('w2');
  queue.add({ id: 'b', priority: 1 });
  pool.take('w2');
  clock.time = 11;
  hooks.record = (entry) => entry.kind === 'retried' && entry.id === 'a' && pool.take('w1');
  assert.deepEqual(pool.expire().map((job) => [job.id, job.state, job.attempts]), [['a', 'waiting', 1], ['b', 'waiting', 1]]);
  hooks.record = () => {};
  assert.deepEqual([hooks.errors, queue.stats().running], [[busy], 0]);
  assert.throws(() => pool.fail('w1', { id: 'x', attempts: 1 }), notHeld); // a call that throws releases the pool
  const b = pool.take('w1');
  assert.deepEqual([b.id, b.attempts], ['b', 2]);
  assert.equal(pool.complete('w1', b).state, 'done');
});

test('a held job, also overdue, cannot be cancelled; once failed back to waiting and cancelled, it is never handed out', () => {
  const { pool, clock, queue, log } = setup({ maxAttempts: 3, ids: ['a', 'b'] });
  const a = pool.take('w2');
  clock.time += 500; // overdue, not yet expired
  assert.throws(() => queue.cancel('a'), { name: 'JobNotWaitingError', state: 'running' });
  assert.deepEqual(pool.expire().map((j) => [j.id, j.state]), [['a', 'waiting']]);
  assert.deepEqual(queue.cancel('a'), { id: 'a', priority: 0, state: 'cancelled', attempts: 1 });
  assert.throws(() => pool.complete('w2', a), notHeld);
  assert.throws(() => pool.fail('w2', a), notHeld);
  const b = pool.take('w1');
  assert.equal(b.id, 'b');
  pool.fail('w1', b); // b back to waiting
  queue.cancel('b');
  assert.equal(pool.take('w1'), null);
  assert.equal(pool.take('w2'), null);
  assert.deepEqual(queue.stats(), { waiting: 0, running: 0, done: 0, failed: 0, cancelled: 2 });
  assert.deepEqual(log.entries({ kind: 'cancelled' }).map((e) => `${e.id} ${e.attempts}`), ['a 1', 'b 1']);
});
