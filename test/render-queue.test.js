import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import {
  createRenderQueue, DuplicateJobError, UnknownJobError, JobNotRunningError, JobNotWaitingError,
} from '../src/render-queue.js';

const EMPTY = { waiting: 0, running: 0, done: 0, failed: 0, cancelled: 0 };

/** Starts every waiting job and returns their ids in start order. */
function drain(queue) {
  const ids = [];
  for (let job = queue.next(); job !== null; job = queue.next()) ids.push(job.id);
  return ids;
}

test('a new queue is empty', () => {
  const queue = createRenderQueue();
  assert.deepEqual(queue.stats(), EMPTY);
  assert.equal(queue.next(), null);
});

test('createRenderQueue accepts positive safe integer maxAttempts', () => {
  for (const options of [undefined, {}, { maxAttempts: undefined }, { maxAttempts: 1 }, { maxAttempts: 5 },
    { maxAttempts: Number.MAX_SAFE_INTEGER }]) {
    assert.deepEqual(createRenderQueue(options).stats(), EMPTY, inspect(options));
  }
});

test('createRenderQueue rejects maxAttempts that is not a positive safe integer', () => {
  for (const bad of [0, -0, -1, 1.5, Number.NaN, Infinity, '3', null, 3n, true, 2 ** 53]) {
    assert.throws(() => createRenderQueue({ maxAttempts: bad }), RangeError, String(bad));
  }
});

test('createRenderQueue rejects options that are not an object', () => {
  for (const bad of [null, 3, '3', true]) {
    assert.throws(() => createRenderQueue(bad), TypeError, String(bad));
  }
});

test('add puts a job in the waiting state and returns it', () => {
  const queue = createRenderQueue();
  assert.deepEqual(queue.add({ id: 'intro', priority: 5 }), { id: 'intro', priority: 5, state: 'waiting', attempts: 0 });
  assert.deepEqual(queue.add({ id: 'outro' }), { id: 'outro', priority: 0, state: 'waiting', attempts: 0 });
  assert.deepEqual(queue.add({ id: 'b-roll', priority: -3 }), { id: 'b-roll', priority: -3, state: 'waiting', attempts: 0 });
  assert.deepEqual(queue.stats(), { ...EMPTY, waiting: 3 });
});

test('add accepts the safe integer limits as priority', () => {
  const queue = createRenderQueue();
  queue.add({ id: 'low', priority: Number.MIN_SAFE_INTEGER });
  queue.add({ id: 'high', priority: Number.MAX_SAFE_INTEGER });
  assert.deepEqual(drain(queue), ['high', 'low']);
});

test('add rejects invalid input and leaves the queue unchanged', () => {
  const queue = createRenderQueue();
  queue.add({ id: 'a', priority: 1 });
  queue.add({ id: 'b' });
  queue.next();
  const cases = [
    [undefined, TypeError], [null, TypeError], ['a', TypeError], [42, TypeError],
    [{}, TypeError], [{ id: '' }, TypeError], [{ id: 7 }, TypeError], [{ id: null }, TypeError],
    [{ id: ['x'] }, TypeError], [{ id: new String('x') }, TypeError],
    [{ id: 'x', priority: 1.5 }, RangeError], [{ id: 'x', priority: Number.NaN }, RangeError],
    [{ id: 'x', priority: Infinity }, RangeError], [{ id: 'x', priority: -Infinity }, RangeError],
    [{ id: 'x', priority: '1' }, RangeError], [{ id: 'x', priority: null }, RangeError],
    [{ id: 'x', priority: 1n }, RangeError], [{ id: 'x', priority: 2 ** 53 }, RangeError],
    [{ id: 'x', priority: -(2 ** 53) }, RangeError],
  ];
  for (const [input, error] of cases) {
    assert.throws(() => queue.add(input), error, inspect(input));
    assert.deepEqual(queue.stats(), { ...EMPTY, waiting: 1, running: 1 });
  }
  // nothing invalid was stored: 'x' is still free, and only 'b' then 'x' wait
  queue.add({ id: 'x' });
  assert.deepEqual(drain(queue), ['b', 'x']);
});

test('add rejects an id the queue already knows, waiting or running', () => {
  const queue = createRenderQueue();
  queue.add({ id: 'running' });
  queue.next();
  queue.add({ id: 'waiting', priority: 2 });
  for (const id of ['running', 'waiting']) {
    assert.throws(
      () => queue.add({ id, priority: 9 }),
      (err) => {
        assert.ok(err instanceof DuplicateJobError);
        assert.ok(err instanceof Error);
        assert.equal(err.name, 'DuplicateJobError');
        assert.equal(err.id, id);
        return true;
      },
    );
    assert.deepEqual(queue.stats(), { ...EMPTY, waiting: 1, running: 1 });
  }
  assert.deepEqual(queue.next(), { id: 'waiting', priority: 2, state: 'running', attempts: 1 });
  assert.equal(queue.next(), null);
});

test('next starts the waiting job with the highest priority', () => {
  const queue = createRenderQueue();
  queue.add({ id: 'low', priority: -1 });
  queue.add({ id: 'mid' });
  queue.add({ id: 'high', priority: 10 });
  assert.deepEqual(queue.next(), { id: 'high', priority: 10, state: 'running', attempts: 1 });
  assert.deepEqual(queue.stats(), { ...EMPTY, waiting: 2, running: 1 });
  assert.deepEqual(drain(queue), ['mid', 'low']);
  assert.deepEqual(queue.stats(), { ...EMPTY, running: 3 });
});

test('next takes equal priorities in the order they entered, not by id', () => {
  const queue = createRenderQueue();
  for (const id of ['c', 'a', 'b']) queue.add({ id, priority: 1 });
  queue.add({ id: 'z', priority: 2 });
  queue.add({ id: 'd', priority: 1 });
  assert.deepEqual(drain(queue), ['z', 'c', 'a', 'b', 'd']);
});

test('jobs added after a next() keep entry order within their priority', () => {
  const queue = createRenderQueue();
  queue.add({ id: 'first', priority: 1 });
  queue.add({ id: 'second', priority: 1 });
  assert.equal(queue.next().id, 'first');
  queue.add({ id: 'third', priority: 1 });
  queue.add({ id: 'urgent', priority: 3 });
  assert.deepEqual(drain(queue), ['urgent', 'second', 'third']);
});

test('next returns null when no job is waiting', () => {
  const queue = createRenderQueue();
  assert.equal(queue.next(), null);
  queue.add({ id: 'only' });
  queue.next();
  const before = queue.stats();
  assert.equal(queue.next(), null);
  assert.deepEqual(queue.stats(), before);
});

test('stats counts jobs in each state', () => {
  const queue = createRenderQueue();
  for (const id of ['a', 'b', 'c', 'd']) queue.add({ id });
  queue.next();
  queue.next();
  assert.deepEqual(queue.stats(), { waiting: 2, running: 2, done: 0, failed: 0, cancelled: 0 });
});

test('changing returned jobs, stats or the queue object does not change the queue', () => {
  const queue = createRenderQueue();
  const input = { id: 'a', priority: 1 };
  const added = queue.add(input);
  queue.add({ id: 'b', priority: 1 });

  input.id = 'changed';
  input.priority = 100;
  added.id = 'b';
  added.priority = 100;
  added.state = 'done';
  added.attempts = 99;

  const counts = queue.stats();
  counts.waiting = 0;
  counts.done = 5;
  assert.deepEqual(queue.stats(), { ...EMPTY, waiting: 2 });

  const started = queue.next();
  assert.deepEqual(started, { id: 'a', priority: 1, state: 'running', attempts: 1 });
  started.state = 'waiting';
  started.attempts = 0;
  started.priority = 100;
  assert.deepEqual(queue.stats(), { ...EMPTY, waiting: 1, running: 1 });
  assert.deepEqual(queue.next(), { id: 'b', priority: 1, state: 'running', attempts: 1 });
  assert.equal(queue.next(), null);

  assert.ok(Object.isFrozen(queue));
  assert.throws(() => { queue.next = () => ({ id: 'fake' }); }, TypeError);
  assert.throws(() => { queue.extra = true; }, TypeError);
  assert.deepEqual(Object.keys(queue).sort(), ['add', 'cancel', 'complete', 'fail', 'next', 'stats', 'toCsv']);
});

test('the input object is read once, so a getter cannot slip past validation', () => {
  const queue = createRenderQueue();
  let reads = 0;
  const tricky = {
    get id() { reads += 1; return reads === 1 ? 'ok' : ''; },
  };
  assert.deepEqual(queue.add(tricky), { id: 'ok', priority: 0, state: 'waiting', attempts: 0 });
  assert.equal(reads, 1);
});

/** Adds jobs given as [id, priority] pairs. */
function addAll(queue, pairs) {
  for (const [id, priority] of pairs) queue.add({ id, priority });
}

/** Starts the next job and checks it is `id`. */
function start(queue, id) {
  const job = queue.next();
  assert.equal(job?.id, id);
  return job;
}

test('complete makes a running job done', () => {
  const queue = createRenderQueue();
  addAll(queue, [['a', 0], ['b', 0]]);
  start(queue, 'a');
  assert.deepEqual(queue.complete('a'), { id: 'a', priority: 0, state: 'done', attempts: 1 });
  assert.deepEqual(queue.stats(), { waiting: 1, running: 0, done: 1, failed: 0, cancelled: 0 });
});

test('fail with attempts left puts the job back behind its own priority', () => {
  const queue = createRenderQueue({ maxAttempts: 3 });
  addAll(queue, [['a', 1], ['b', 1], ['c', 1], ['low', 0]]);
  start(queue, 'a');
  assert.deepEqual(queue.fail('a'), { id: 'a', priority: 1, state: 'waiting', attempts: 1 });
  assert.deepEqual(queue.stats(), { waiting: 4, running: 0, done: 0, failed: 0, cancelled: 0 });
  queue.add({ id: 'd', priority: 1 }); // enters after the retry
  queue.add({ id: 'high', priority: 2 });
  assert.deepEqual(drain(queue), ['high', 'b', 'c', 'a', 'd', 'low']);
});

test('a retried job is still ahead of lower priorities', () => {
  const queue = createRenderQueue();
  addAll(queue, [['a', 5], ['low', 4]]);
  start(queue, 'a');
  queue.fail('a');
  assert.deepEqual(queue.next(), { id: 'a', priority: 5, state: 'running', attempts: 2 });
});

test('with maxAttempts 3 the third failure makes the job failed', () => {
  const queue = createRenderQueue({ maxAttempts: 3 });
  queue.add({ id: 'a' });
  start(queue, 'a');
  assert.equal(queue.fail('a').state, 'waiting');
  start(queue, 'a');
  assert.deepEqual(queue.fail('a'), { id: 'a', priority: 0, state: 'waiting', attempts: 2 });
  start(queue, 'a');
  assert.deepEqual(queue.fail('a'), { id: 'a', priority: 0, state: 'failed', attempts: 3 });
  assert.deepEqual(queue.stats(), { waiting: 0, running: 0, done: 0, failed: 1, cancelled: 0 });
  assert.equal(queue.next(), null);
});

test('the default maxAttempts is 3', () => {
  const queue = createRenderQueue();
  queue.add({ id: 'a' });
  const states = [];
  for (let i = 0; i < 3; i += 1) {
    start(queue, 'a');
    states.push(queue.fail('a').state);
  }
  assert.deepEqual(states, ['waiting', 'waiting', 'failed']);
});

test('with maxAttempts 1 the first failure makes the job failed', () => {
  const queue = createRenderQueue({ maxAttempts: 1 });
  queue.add({ id: 'a' });
  start(queue, 'a');
  assert.deepEqual(queue.fail('a'), { id: 'a', priority: 0, state: 'failed', attempts: 1 });
  assert.equal(queue.next(), null);
});

test('a job can complete after a retry', () => {
  const queue = createRenderQueue({ maxAttempts: 2 });
  queue.add({ id: 'a' });
  start(queue, 'a');
  queue.fail('a');
  start(queue, 'a');
  assert.deepEqual(queue.complete('a'), { id: 'a', priority: 0, state: 'done', attempts: 2 });
});

/** A queue with jobs in every state: w and w2 waiting (same priority), r running, d done, f failed. */
function queueInEveryState() {
  const queue = createRenderQueue({ maxAttempts: 1 });
  addAll(queue, [['d', 3], ['f', 2], ['r', 1], ['w', 0], ['w2', 0]]);
  start(queue, 'd');
  queue.complete('d');
  start(queue, 'f');
  queue.fail('f');
  start(queue, 'r');
  return queue;
}

for (const method of ['complete', 'fail']) {
  test(`${method} on a job that is not running throws, queue unchanged`, () => {
    const queue = queueInEveryState();
    const before = queue.stats();
    for (const [id, state] of [['w', 'waiting'], ['d', 'done'], ['f', 'failed']]) {
      assert.throws(
        () => queue[method](id),
        (err) => {
          assert.ok(err instanceof JobNotRunningError);
          assert.equal(err.name, 'JobNotRunningError');
          assert.equal(err.id, id);
          assert.equal(err.state, state);
          return true;
        },
        id,
      );
      assert.deepEqual(queue.stats(), before);
    }
    // the running job can still finish, and the waiting ones keep their order
    assert.equal(queue.complete('r').state, 'done');
    assert.deepEqual(drain(queue), ['w', 'w2']);
  });

  test(`${method} on an unknown id throws, queue unchanged`, () => {
    const queue = queueInEveryState();
    const before = queue.stats();
    for (const id of ['nope', 'R', ' r']) {
      assert.throws(
        () => queue[method](id),
        (err) => {
          assert.ok(err instanceof UnknownJobError);
          assert.equal(err.name, 'UnknownJobError');
          assert.equal(err.id, id);
          return true;
        },
        id,
      );
      assert.deepEqual(queue.stats(), before);
    }
    assert.throws(() => createRenderQueue()[method]('x'), UnknownJobError);
  });

  test(`${method} rejects an id that is not a non-empty string, queue unchanged`, () => {
    const queue = queueInEveryState();
    const before = queue.stats();
    for (const bad of [undefined, null, '', 1, ['r'], { id: 'r' }, new String('r'), Symbol('r'), true]) {
      assert.throws(() => queue[method](bad), TypeError, inspect(bad));
      assert.deepEqual(queue.stats(), before);
    }
    assert.equal(queue[method]('r').id, 'r');
  });
}

test('done and failed jobs are never returned by next() and keep their ids taken', () => {
  const queue = createRenderQueue({ maxAttempts: 1 });
  addAll(queue, [['done', 9], ['failed', 9]]);
  start(queue, 'done');
  queue.complete('done');
  start(queue, 'failed');
  queue.fail('failed');
  assert.equal(queue.next(), null);
  for (const id of ['done', 'failed']) {
    assert.throws(() => queue.add({ id, priority: 99 }), DuplicateJobError, id);
  }
  queue.add({ id: 'new' });
  assert.deepEqual(drain(queue), ['new']);
  assert.deepEqual(queue.stats(), { waiting: 0, running: 1, done: 1, failed: 1, cancelled: 0 });
});

test('stats stay correct through every transition', () => {
  const queue = createRenderQueue({ maxAttempts: 2 });
  const steps = [
    [() => addAll(queue, [['a', 1], ['b', 1], ['c', 0]]), { waiting: 3, running: 0, done: 0, failed: 0, cancelled: 0 }],
    [() => start(queue, 'a'), { waiting: 2, running: 1, done: 0, failed: 0, cancelled: 0 }],
    [() => start(queue, 'b'), { waiting: 1, running: 2, done: 0, failed: 0, cancelled: 0 }],
    [() => queue.fail('a'), { waiting: 2, running: 1, done: 0, failed: 0, cancelled: 0 }],
    [() => queue.complete('b'), { waiting: 2, running: 0, done: 1, failed: 0, cancelled: 0 }],
    [() => start(queue, 'a'), { waiting: 1, running: 1, done: 1, failed: 0, cancelled: 0 }],
    [() => queue.fail('a'), { waiting: 1, running: 0, done: 1, failed: 1, cancelled: 0 }],
    [() => start(queue, 'c'), { waiting: 0, running: 1, done: 1, failed: 1, cancelled: 0 }],
    [() => assert.throws(() => queue.complete('a'), JobNotRunningError), { waiting: 0, running: 1, done: 1, failed: 1, cancelled: 0 }],
    [() => queue.complete('c'), { waiting: 0, running: 0, done: 2, failed: 1, cancelled: 0 }],
  ];
  for (const [step, expected] of steps) {
    step();
    assert.deepEqual(queue.stats(), expected);
  }
});

test('jobs returned by complete and fail are copies', () => {
  const queue = createRenderQueue();
  addAll(queue, [['a', 0], ['b', 0]]);
  start(queue, 'a');
  const retried = queue.fail('a');
  retried.state = 'done';
  retried.attempts = 99;
  start(queue, 'b');
  const done = queue.complete('b');
  done.state = 'running';
  assert.deepEqual(queue.stats(), { waiting: 1, running: 0, done: 1, failed: 0, cancelled: 0 });
  assert.deepEqual(queue.next(), { id: 'a', priority: 0, state: 'running', attempts: 2 });
  assert.throws(() => queue.complete('b'), JobNotRunningError);
});

const QUEUE_CSV_HEADER = 'id,priority,state,attempts';

test('toCsv of an empty queue is the header only', () => {
  assert.equal(createRenderQueue().toCsv(), QUEUE_CSV_HEADER);
});

test('toCsv lists jobs in all four states, CRLF between rows, no trailing line break', () => {
  const queue = queueInEveryState(); // added d, f, r, w, w2 with maxAttempts 1
  assert.equal(queue.toCsv(), [
    QUEUE_CSV_HEADER,
    'd,3,done,1',
    'f,2,failed,1',
    'r,1,running,1',
    'w,0,waiting,0',
    'w2,0,waiting,0',
  ].join('\r\n'));
});

test('toCsv keeps the order jobs first entered, across mixed priorities and retries', () => {
  const queue = createRenderQueue({ maxAttempts: 3 });
  addAll(queue, [['low', -1], ['a', 1], ['high', 9], ['b', 1]]);
  start(queue, 'high');
  start(queue, 'a');
  queue.fail('a'); // waits again, behind b in run order
  queue.complete('high');
  assert.equal(queue.toCsv(), [
    QUEUE_CSV_HEADER,
    'low,-1,waiting,0',
    'a,1,waiting,1',
    'high,9,done,1',
    'b,1,waiting,0',
  ].join('\r\n'));
  assert.deepEqual(drain(queue), ['b', 'a', 'low']);
  assert.equal(queue.toCsv(), [
    QUEUE_CSV_HEADER,
    'low,-1,running,1',
    'a,1,running,2',
    'high,9,done,1',
    'b,1,running,1',
  ].join('\r\n'));
});

test('toCsv quotes ids with comma, quote, CR or LF so each stays one cell', () => {
  const cases = [
    ['a,b', '"a,b"'],
    ['say "hi"', '"say ""hi"""'],
    ['"', '""""'],
    ['cr\rid', '"cr\rid"'],
    ['lf\nid', '"lf\nid"'],
    ['crlf\r\nid', '"crlf\r\nid"'],
    ["plain-id_1 =x 'y'", "plain-id_1 =x 'y'"],
  ];
  for (const [id, field] of cases) {
    const queue = createRenderQueue();
    queue.add({ id, priority: 2 });
    assert.equal(queue.toCsv(), `${QUEUE_CSV_HEADER}\r\n${field},2,waiting,0`, inspect(id));
  }
});

test('toCsv does not change stats, next() order or attempts', () => {
  const build = () => {
    const queue = createRenderQueue({ maxAttempts: 2 });
    addAll(queue, [['a', 1], ['b', 1], ['c', 0]]);
    start(queue, 'a');
    queue.fail('a');
    return queue;
  };
  const plain = build();
  const exported = build();
  const csv = exported.toCsv();
  assert.equal(exported.toCsv(), csv);
  assert.deepEqual(exported.stats(), plain.stats());
  const run = (queue) => {
    const jobs = [];
    for (let job = queue.next(); job !== null; job = queue.next()) {
      jobs.push(job);
      exported.toCsv();
    }
    return jobs;
  };
  assert.deepEqual(run(exported), run(plain));
  assert.deepEqual(exported.stats(), plain.stats());
});

test('cancel takes a waiting job out, also one waiting for a retry; its id stays taken', () => {
  const queue = createRenderQueue({ maxAttempts: 3 });
  addAll(queue, [['a', 2], ['b', 7], ['c', 2], ['d', 4]]);
  start(queue, 'b');
  queue.fail('b'); // b waits for a retry, attempts 1
  assert.deepEqual(queue.cancel('b'), { id: 'b', priority: 7, state: 'cancelled', attempts: 1 });
  assert.deepEqual(queue.cancel('c'), { id: 'c', priority: 2, state: 'cancelled', attempts: 0 });
  assert.deepEqual(queue.stats(), { ...EMPTY, waiting: 2, cancelled: 2 });
  assert.throws(() => queue.add({ id: 'b' }), DuplicateJobError);
  assert.throws(() => queue.add({ id: 'c', priority: 99 }), DuplicateJobError);
  assert.deepEqual(drain(queue), ['d', 'a']);
  assert.equal(queue.next(), null);
  assert.equal(queue.toCsv(), ['id,priority,state,attempts', 'a,2,running,1', 'b,7,cancelled,1', 'c,2,cancelled,0', 'd,4,running,1'].join('\r\n'));
  assert.deepEqual(queue.stats(), { ...EMPTY, running: 2, cancelled: 2 });
});

test('cancel refuses a running, done, failed or cancelled job and an unknown or invalid id, queue unchanged', () => {
  const queue = queueInEveryState();
  queue.cancel('w2');
  const before = [queue.stats(), queue.toCsv()];
  for (const [id, state] of [['r', 'running'], ['d', 'done'], ['f', 'failed'], ['w2', 'cancelled']]) {
    assert.throws(() => queue.cancel(id), (err) => err instanceof JobNotWaitingError && err.name === 'JobNotWaitingError'
      && err.id === id && err.state === state && err.message === `job "${id}" is ${state}, not waiting`, id);
  }
  assert.throws(() => queue.cancel('nope'), (err) => err instanceof UnknownJobError && err.id === 'nope');
  for (const bad of [undefined, '', 1, new String('w')]) assert.throws(() => queue.cancel(bad), TypeError, inspect(bad));
  assert.deepEqual([queue.stats(), queue.toCsv()], before);
  assert.equal(before[0].cancelled, 1);
  for (const method of ['complete', 'fail']) {
    assert.throws(() => queue[method]('w2'), (err) => err instanceof JobNotRunningError && err.state === 'cancelled');
  }
  assert.deepEqual(drain(queue), ['w']);
});
