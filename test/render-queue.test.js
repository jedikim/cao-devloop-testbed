import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { createRenderQueue, DuplicateJobError } from '../src/render-queue.js';

const EMPTY = { waiting: 0, running: 0, done: 0, failed: 0 };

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
  assert.deepEqual(queue.stats(), { waiting: 2, running: 2, done: 0, failed: 0 });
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
  assert.deepEqual(Object.keys(queue).sort(), ['add', 'next', 'stats']);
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
