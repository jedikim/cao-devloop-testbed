import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { createJobLog } from '../src/job-log.js';
import { createRenderQueue, JobNotRunningError } from '../src/render-queue.js';

/** A queue with a fresh log; returns both. */
function logged(queueOptions = {}, logOptions = {}) {
  const log = createJobLog(logOptions);
  return { log, queue: createRenderQueue({ ...queueOptions, log }) };
}

/** The entries as "kind id attempts" strings, for short assertions. */
const short = (entries) => entries.map(({ kind, id, attempts }) => `${kind} ${id} ${attempts}`);

test('a new log is empty', () => {
  assert.deepEqual(createJobLog().entries(), []);
});

test('each successful add, next, complete and fail leaves one entry, in order', () => {
  const { log, queue } = logged({ maxAttempts: 2 });
  queue.add({ id: 'a' });
  queue.add({ id: 'b', priority: 1 });
  queue.next(); // b
  queue.next(); // a
  queue.complete('b');
  queue.fail('a');
  queue.next(); // a again
  queue.complete('a');
  assert.deepEqual(short(log.entries()), [
    'added a 0', 'added b 0', 'started b 1', 'started a 1', 'completed b 1',
    'retried a 1', 'started a 2', 'completed a 2',
  ]);
  assert.deepEqual(log.entries()[0], { kind: 'added', id: 'a', attempts: 0 });
});

test('a job that goes through a retry to the final failure', () => {
  const { log, queue } = logged({ maxAttempts: 3 });
  queue.add({ id: 'x' });
  for (let i = 0; i < 3; i += 1) {
    queue.next();
    queue.fail('x');
  }
  assert.deepEqual(short(log.entries({ id: 'x' })), [
    'added x 0', 'started x 1', 'retried x 1', 'started x 2', 'retried x 2', 'started x 3', 'failed x 3',
  ]);
  assert.equal(queue.stats().failed, 1);
});

test('rejected calls, an empty next(), stats() and toCsv() leave no entry', () => {
  const { log, queue } = logged();
  assert.equal(queue.next(), null);
  queue.add({ id: 'a' });
  const before = log.entries();
  assert.throws(() => queue.add({ id: 'a' }));
  assert.throws(() => queue.add({ id: '' }));
  assert.throws(() => queue.add({ id: 'b', priority: 1.5 }));
  assert.throws(() => queue.complete('a'), JobNotRunningError);
  assert.throws(() => queue.fail('nope'));
  assert.throws(() => queue.fail(5));
  queue.stats();
  queue.toCsv();
  queue.next();
  assert.equal(queue.next(), null);
  assert.deepEqual(short(log.entries()), [...short(before), 'started a 1']);
});

test('the entry is recorded after the queue has changed', () => {
  const seen = [];
  let queue;
  const spy = {
    record(entry) {
      seen.push([entry.kind, queue.stats(), queue.toCsv().split('\r\n')[1]]);
    },
  };
  queue = createRenderQueue({ log: spy, maxAttempts: 2 });
  queue.add({ id: 'a' });
  queue.next();
  queue.fail('a');
  queue.next();
  queue.fail('a');
  queue.add({ id: 'b' });
  queue.next();
  queue.complete('b');
  assert.deepEqual(seen.slice(0, 5), [
    ['added', { waiting: 1, running: 0, done: 0, failed: 0 }, 'a,0,waiting,0'],
    ['started', { waiting: 0, running: 1, done: 0, failed: 0 }, 'a,0,running,1'],
    ['retried', { waiting: 1, running: 0, done: 0, failed: 0 }, 'a,0,waiting,1'],
    ['started', { waiting: 0, running: 1, done: 0, failed: 0 }, 'a,0,running,2'],
    ['failed', { waiting: 0, running: 0, done: 0, failed: 1 }, 'a,0,failed,2'],
  ]);
  assert.deepEqual(seen.at(-1), ['completed', { waiting: 0, running: 0, done: 1, failed: 1 }, 'a,0,failed,2']);
});

test('without a log the queue records nothing and behaves as before', () => {
  const plain = createRenderQueue({ maxAttempts: 2 });
  const { queue } = logged({ maxAttempts: 2 });
  for (const q of [plain, queue]) {
    q.add({ id: 'a' });
    q.add({ id: 'b', priority: 2 });
    q.next();
    q.fail('b');
  }
  assert.deepEqual(queue.toCsv(), plain.toCsv());
  assert.deepEqual(queue.next(), plain.next());
  assert.deepEqual(Object.keys(queue).sort(), Object.keys(plain).sort());
  assert.ok(Object.isFrozen(createJobLog()));
});

test('entries filters by id, by kind, or both; an unknown id gives []', () => {
  const { log, queue } = logged({ maxAttempts: 2 });
  queue.add({ id: 'a' });
  queue.add({ id: 'b' });
  queue.next();
  queue.fail('a');
  queue.next();
  assert.deepEqual(short(log.entries({ id: 'a' })), ['added a 0', 'started a 1', 'retried a 1']);
  assert.deepEqual(short(log.entries({ kind: 'started' })), ['started a 1', 'started b 1']);
  assert.deepEqual(short(log.entries({ id: 'b', kind: 'started' })), ['started b 1']);
  assert.deepEqual(log.entries({ id: 'a', kind: 'completed' }), []);
  assert.deepEqual(log.entries({ id: 'never' }), []);
  assert.deepEqual(log.entries({}), log.entries());
  assert.deepEqual(log.entries({ id: undefined, kind: undefined }), log.entries());
});

test('maxEntries keeps the newest entries, counted over all jobs', () => {
  const run = (maxEntries) => {
    const { log, queue } = logged({}, { maxEntries });
    queue.add({ id: 'a' });
    queue.add({ id: 'b' });
    queue.next(); // a
    return short(log.entries());
  };
  const all = ['added a 0', 'added b 0', 'started a 1'];
  assert.deepEqual(run(undefined), all);
  assert.deepEqual(run(4), all); // above the count
  assert.deepEqual(run(3), all); // at the count
  assert.deepEqual(run(2), all.slice(1)); // below: the oldest went first
  assert.deepEqual(run(1), ['started a 1']);
});

test('changing returned entries or arrays does not change the log', () => {
  const { log, queue } = logged();
  const job = queue.add({ id: 'a' });
  job.attempts = 9;
  job.id = 'z';
  const list = log.entries();
  list[0].kind = 'failed';
  list[0].attempts = 7;
  list.push({ kind: 'added', id: 'fake', attempts: 0 });
  log.entries({ id: 'a' })[0].id = 'b';
  assert.deepEqual(log.entries(), [{ kind: 'added', id: 'a', attempts: 0 }]);
  assert.throws(() => { log.extra = 1; }, TypeError);
});

test('invalid log options are rejected', () => {
  for (const bad of [null, 5, 'x', true]) {
    assert.throws(() => createJobLog(bad), { name: 'TypeError', message: 'options must be an object' }, inspect(bad));
  }
  for (const bad of [0, -1, 1.5, Number.NaN, Infinity, '3', null, 3n, 2 ** 53]) {
    assert.throws(() => createJobLog({ maxEntries: bad }),
      { name: 'RangeError', message: 'maxEntries must be a positive safe integer' }, inspect(bad));
  }
});

test('a log that is not a job log is rejected when the queue is created', () => {
  for (const bad of [null, 5, 'log', {}, { record: 'x' }, [], () => {}]) {
    assert.throws(() => createRenderQueue({ log: bad }),
      { name: 'TypeError', message: 'log must be a job log' }, inspect(bad));
  }
  assert.doesNotThrow(() => createRenderQueue({ log: undefined }));
});

test('invalid filters are rejected', () => {
  const log = createJobLog();
  for (const bad of [null, 'a', 5]) {
    assert.throws(() => log.entries(bad), { name: 'TypeError', message: 'filter must be an object' }, inspect(bad));
  }
  for (const bad of ['', null, 5, ['a'], new String('a')]) {
    assert.throws(() => log.entries({ id: bad }),
      { name: 'TypeError', message: 'id must be a non-empty string' }, inspect(bad));
  }
  for (const bad of ['complete', 'Added', 'fail', '', null, 'toString', 0]) {
    assert.throws(() => log.entries({ kind: bad }),
      { name: 'RangeError', message: 'kind must be one of added, started, completed, retried, failed' }, inspect(bad));
  }
});

test('record rejects malformed entries and copies only the three fields', () => {
  const log = createJobLog();
  assert.throws(() => log.record(null), TypeError);
  assert.throws(() => log.record({ kind: 'nope', id: 'a', attempts: 0 }), RangeError);
  assert.throws(() => log.record({ kind: 'added', id: '', attempts: 0 }), TypeError);
  assert.throws(() => log.record({ kind: 'added', id: 'a', attempts: -1 }), RangeError);
  const entry = { kind: 'added', id: 'a', attempts: 0, extra: true };
  log.record(entry);
  entry.id = 'b';
  assert.deepEqual(log.entries(), [{ kind: 'added', id: 'a', attempts: 0 }]);
});

test('an error from the log is ignored and the queue call succeeds', () => {
  const calls = [];
  const queue = createRenderQueue({ log: { record(e) { calls.push(e.kind); throw new Error('down'); } } });
  assert.equal(queue.add({ id: 'a' }).state, 'waiting');
  assert.equal(queue.next().state, 'running');
  assert.equal(queue.complete('a').state, 'done');
  assert.deepEqual(calls, ['added', 'started', 'completed']);
});
