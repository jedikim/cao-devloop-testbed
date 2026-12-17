// Workers that take jobs from one render queue, each up to a limit, with a time-out.

import {
  assertNonEmptyString, assertNonNegativeInteger, assertObject, assertOptional, assertPositiveInteger,
} from './validate.js';

/** Thrown by addWorker() when the pool already has a worker with the id. */
export class DuplicateWorkerError extends Error {
  /** @param {string} id the id that is already in use */
  constructor(id) {
    super(`worker ${JSON.stringify(id)} already exists`);
    this.name = 'DuplicateWorkerError';
    this.id = id;
  }
}

/** Thrown by take(), complete() and fail() when the pool has no worker with the id. */
export class UnknownWorkerError extends Error {
  /** @param {string} id the id that was asked for */
  constructor(id) {
    super(`worker ${JSON.stringify(id)} does not exist`);
    this.name = 'UnknownWorkerError';
    this.id = id;
  }
}

/** Thrown by complete() and fail() when the worker does not hold that attempt of the job. */
export class JobNotHeldError extends Error {
  /**
   * @param {string} workerId the reporting worker
   * @param {string} jobId the reported job
   * @param {number} attempts the reported attempt
   */
  constructor(workerId, jobId, attempts) {
    super(`worker ${JSON.stringify(workerId)} does not hold job ${JSON.stringify(jobId)} at attempt ${attempts}`);
    this.name = 'JobNotHeldError';
    this.workerId = workerId;
    this.jobId = jobId;
    this.attempts = attempts;
  }
}

/**
 * Creates a pool of workers on top of a render queue. A job held for MORE
 * than `timeoutMs` counts as failed: the pool reports it with queue.fail(),
 * which decides whether it waits again. take(), complete() and fail() reject
 * an invalid argument or unknown worker before anything happens; a valid call
 * handles time-outs first. To handle them without other calls, run expire()
 * regularly. A pool call made while another is running (from a log's
 * `record`) throws Error "the pool is busy".
 * Once a queue has a pool, its jobs are taken (queue.next()) and reported
 * (queue.complete(), queue.fail()) only through the pool; the pool keeps its
 * holdings right only for jobs that go through it.
 * @param {{ queue: { next: Function, complete: Function, fail: Function }, timeoutMs: number,
 *   now?: () => number }} options `now` returns milliseconds (default Date.now)
 * @returns {{ addWorker: Function, take: Function, complete: Function, fail: Function,
 *   expire: Function }} a frozen object; every job it returns is a copy
 * @throws {TypeError} if `options` is not an object, `queue` lacks next, complete
 *   or fail, or `now` is given but is not a function
 * @throws {RangeError} if `timeoutMs` is not a positive safe integer
 */
export function createWorkerPool(options) {
  assertObject(options, 'options');
  const { queue, timeoutMs, now = Date.now } = options;
  assertObject(queue, 'queue');
  if (!['next', 'complete', 'fail'].every((name) => typeof queue[name] === 'function')) {
    throw new TypeError('queue must have next, complete and fail functions');
  }
  assertPositiveInteger(timeoutMs, 'timeoutMs');
  assertOptional(now, 'function', 'now');

  /** True while take, complete, fail or expire runs. */
  let busy = false;

  /**
   * Wraps a pool operation so that it cannot run inside another one.
   * @param {string} name
   * @param {Function} operation
   * @returns {Function}
   */
  function guarded(name, operation) {
    return (...args) => {
      if (busy) throw new Error(`the pool is busy: ${name}() was called during another pool call`);
      busy = true;
      try {
        return operation(...args);
      } finally {
        busy = false;
      }
    };
  }

  /** Limit of each worker, by id. */
  const workers = new Map();
  /** Jobs held by workers, oldest take first: { workerId, id, attempts, since }. */
  let holdings = [];

  /**
   * Reads the clock.
   * @returns {number}
   * @throws {RangeError} if the clock value is not a non-negative safe integer
   */
  function clock() {
    const time = now();
    assertNonNegativeInteger(time, 'clock value');
    return time;
  }

  /**
   * Fails every holding taken more than `timeoutMs` before `time`, oldest
   * first. Each holding is removed just before its own queue.fail(), so if
   * one call throws, the later ones stay held for the next call.
   * @param {number} time
   * @returns {object[]} the jobs as the queue returned them from fail()
   */
  function expireAt(time) {
    const over = holdings.filter((h) => time - h.since > timeoutMs);
    return over.map((h) => {
      holdings = holdings.filter((other) => other !== h);
      return queue.fail(h.id);
    });
  }

  /**
   * Throws unless `workerId` names a worker of the pool.
   * @param {unknown} workerId
   * @throws {TypeError} if `workerId` is not a non-empty string
   * @throws {UnknownWorkerError} if the pool has no such worker
   */
  function assertWorker(workerId) {
    assertNonEmptyString(workerId, 'workerId');
    if (!workers.has(workerId)) throw new UnknownWorkerError(workerId);
  }

  /**
   * Adds a worker that holds at most `limit` jobs at once.
   * @param {{ id: string, limit: number }} worker
   * @returns {{ id: string, limit: number }} a copy
   * @throws {TypeError} if `worker` is not an object or `id` is not a non-empty string
   * @throws {RangeError} if `limit` is not a positive safe integer
   * @throws {DuplicateWorkerError} if the pool already has a worker with this id
   */
  function addWorker(worker) {
    assertObject(worker, 'worker');
    const { id, limit } = worker;
    assertNonEmptyString(id, 'id');
    assertPositiveInteger(limit, 'limit');
    if (workers.has(id)) throw new DuplicateWorkerError(id);
    workers.set(id, limit);
    return { id, limit };
  }

  /**
   * Handles time-outs, then starts the queue's next job for the worker.
   * @param {string} workerId
   * @returns {object | null} a copy of the job, or null when nothing waits or
   *   the worker already holds `limit` jobs
   * @throws {RangeError} if the clock value is not a non-negative safe integer
   */
  function take(workerId) {
    assertWorker(workerId);
    const time = clock();
    expireAt(time);
    if (holdings.filter((h) => h.workerId === workerId).length >= workers.get(workerId)) return null;
    const job = queue.next();
    if (job === null) return null;
    // the job was waiting, so any holding of its id is stale (reported to the queue directly)
    holdings = holdings.filter((h) => h.id !== job.id);
    holdings.push({ workerId, id: job.id, attempts: job.attempts, since: time });
    return { ...job };
  }

  /**
   * Handles time-outs, then removes the worker's holding of `job` and reports it
   * to the queue with `report` ('complete' or 'fail').
   * @param {string} workerId
   * @param {{ id: string, attempts: number }} job what take() returned
   * @param {'complete' | 'fail'} report
   */
  function finish(workerId, job, report) {
    assertWorker(workerId);
    assertObject(job, 'job');
    const { id, attempts } = job;
    assertNonEmptyString(id, 'job.id');
    assertPositiveInteger(attempts, 'job.attempts');
    expireAt(clock());
    const held = holdings.find((h) => h.workerId === workerId && h.id === id && h.attempts === attempts);
    if (held === undefined) throw new JobNotHeldError(workerId, id, attempts);
    holdings = holdings.filter((h) => h !== held);
    return queue[report](id);
  }

  return Object.freeze({
    addWorker,
    take: guarded('take', take),
    /**
     * Reports a held job done. Time-outs are handled first.
     * @throws {TypeError|RangeError|UnknownWorkerError|JobNotHeldError} for an invalid
     *   argument or clock value, an unknown worker, or a job this worker does not hold at
     *   that attempt (late, repeated or never taken)
     */
    complete: guarded('complete', (workerId, job) => finish(workerId, job, 'complete')),
    /**
     * Reports a held job failed; queue.fail() decides if it waits again. Time-outs first.
     * @throws {TypeError|RangeError|UnknownWorkerError|JobNotHeldError} as complete()
     */
    fail: guarded('fail', (workerId, job) => finish(workerId, job, 'fail')),
    /**
     * Fails every job held for more than `timeoutMs`, oldest first.
     * @returns {object[]} copies of the jobs as the queue now has them
     * @throws {RangeError} if the clock value is not a non-negative safe integer
     */
    expire: guarded('expire', () => expireAt(clock())),
  });
}
