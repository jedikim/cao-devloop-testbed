import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rejectsAll } from './rejects.js';
import { createJobLog } from '../src/job-log.js';
import { createRenderQueue } from '../src/render-queue.js';

/** A queue with a fresh log; returns both. */
function logged(queueOptions = {}, logOptions = {}) {
  const log = createJobLog(logOptions);
  return { log, queue: createRenderQueue({ ...queueOptions, log }) };
}

/** The entries as "kind id attempts" strings, for short assertions. */
const short = (entries) => entries.map(({ kind, id, attempts }) => `${kind} ${id} ${attempts}`);

test('each successful add, next, complete and fail leaves one entry, in order, up to the final failure', () => {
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
  queue.add({ id: 'x' }); // a job that goes through a retry to the final failure
  for (let i = 0; i < 2; i += 1) {
    queue.next();
    queue.fail('x');
  }
  assert.deepEqual(short(log.entries({ id: 'x' })), ['added x 0', 'started x 1', 'retried x 1', 'started x 2', 'failed x 2']);
});

test('rejected calls, an empty next(), stats() and toCsv() leave no entry', () => {
  const { log, queue } = logged();
  assert.equal(queue.next(), null);
  queue.add({ id: 'a' });
  const before = log.entries();
  for (const call of [() => queue.add({ id: 'a' }), () => queue.add({ id: '' }), () => queue.add({ id: 'b', priority: 1.5 }),
    () => queue.complete('a'), () => queue.fail('nope'), () => queue.fail(5)]) assert.throws(call);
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
    ['added', { waiting: 1, running: 0, done: 0, failed: 0, cancelled: 0 }, 'a,0,waiting,0'],
    ['started', { waiting: 0, running: 1, done: 0, failed: 0, cancelled: 0 }, 'a,0,running,1'],
    ['retried', { waiting: 1, running: 0, done: 0, failed: 0, cancelled: 0 }, 'a,0,waiting,1'],
    ['started', { waiting: 0, running: 1, done: 0, failed: 0, cancelled: 0 }, 'a,0,running,2'],
    ['failed', { waiting: 0, running: 0, done: 0, failed: 1, cancelled: 0 }, 'a,0,failed,2'],
  ]);
  assert.deepEqual(seen.at(-1), ['completed', { waiting: 0, running: 0, done: 1, failed: 1, cancelled: 0 }, 'a,0,failed,2']);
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

test('entries filters by id, by kind, or both; an unknown id or a new log gives []', () => {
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
  assert.deepEqual(createJobLog().entries(), []); // a new log is empty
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

test('invalid input to the log is rejected; record copies only the three fields', () => {
  const log = createJobLog();
  const kinds = 'kind must be one of added, started, completed, retried, failed, cancelled';
  const entry = (fields) => log.record({ kind: 'added', id: 'a', attempts: 0, ...fields });
  rejectsAll([
    [createJobLog, [null, 5, 'x', true], 'TypeError', 'options must be an object'],
    [(bad) => createJobLog({ maxEntries: bad }), [0, -1, 1.5, Number.NaN, Infinity, '3', null, 3n, 2 ** 53],
      'RangeError', 'maxEntries must be a positive safe integer'],
    [(bad) => createRenderQueue({ log: bad }), [null, 5, 'log', {}, { record: 'x' }, [], () => {}],
      'TypeError', 'log must be a job log'],
    [(bad) => log.entries(bad), [null, 'a', 5], 'TypeError', 'filter must be an object'],
    [(bad) => log.entries({ id: bad }), ['', null, 5, ['a'], new String('a')], 'TypeError', 'id must be a non-empty string'],
    [(bad) => log.entries({ kind: bad }), ['complete', 'Added', 'fail', '', null, 'toString', 0], 'RangeError', kinds],
    [(bad) => log.record(bad), [null], 'TypeError', 'entry must be an object'],
    [(bad) => entry({ kind: bad }), ['nope'], 'RangeError', kinds],
    [(bad) => entry({ id: bad }), [''], 'TypeError', 'id must be a non-empty string'],
    [(bad) => entry({ attempts: bad }), [-1], 'RangeError', 'attempts must be a non-negative safe integer'],
  ]);
  assert.doesNotThrow(() => createRenderQueue({ log: undefined }));
  const fields = { kind: 'added', id: 'a', attempts: 0, extra: true };
  log.record(fields);
  fields.id = 'b';
  assert.deepEqual(log.entries(), [{ kind: 'added', id: 'a', attempts: 0 }]);
});

test('a cancel leaves one cancelled entry with the attempts as they are; a refused cancel leaves none', () => {
  const { log, queue } = logged({ maxAttempts: 3 });
  queue.add({ id: 'a' });
  queue.add({ id: 'b' });
  queue.next(); // a
  queue.fail('a');
  queue.next(); // b
  queue.next(); // a
  queue.fail('a');
  const before = log.entries().length;
  queue.cancel('a');
  for (const call of [() => queue.cancel('a'), () => queue.cancel('b'), () => queue.cancel('x')]) assert.throws(call);
  queue.add({ id: 'c' });
  queue.cancel('c');
  assert.deepEqual(short(log.entries().slice(before)), ['cancelled a 2', 'added c 0', 'cancelled c 0']);
  assert.deepEqual(short(log.entries({ kind: 'cancelled' })), ['cancelled a 2', 'cancelled c 0']);
  log.record({ kind: 'cancelled', id: 'z', attempts: 4 });
  assert.deepEqual(log.entries({ id: 'z', kind: 'cancelled' }), [{ kind: 'cancelled', id: 'z', attempts: 4 }]);
});
