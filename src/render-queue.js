// A render queue for video production jobs: jobs wait, run, and end done or failed.

/**
 * @typedef {'waiting' | 'running' | 'done' | 'failed'} JobState
 * @typedef {{ id: string, priority: number, state: JobState, attempts: number }} Job
 *   `attempts` counts how many times the job has been started.
 * @typedef {{ waiting: number, running: number, done: number, failed: number }} QueueStats
 * @typedef {{
 *   add: (job: { id: string, priority?: number }) => Job,
 *   next: () => Job | null,
 *   stats: () => QueueStats,
 * }} RenderQueue
 */

/**
 * Thrown by add() when the queue already knows a job with the same id.
 */
export class DuplicateJobError extends Error {
  /**
   * @param {string} id the id that is already in use
   */
  constructor(id) {
    super(`job ${JSON.stringify(id)} already exists`);
    this.name = 'DuplicateJobError';
    this.id = id;
  }
}

/**
 * Throws a RangeError unless `value` is a positive safe integer.
 * @param {unknown} value
 * @param {string} name
 */
function assertPositiveInteger(value, name) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive safe integer`);
  }
}

/**
 * Throws a TypeError unless `value` is a non-null object.
 * @param {unknown} value
 * @param {string} name
 */
function assertObject(value, name) {
  if (value === null || typeof value !== 'object') {
    throw new TypeError(`${name} must be an object`);
  }
}

/**
 * Returns a copy of an internal job record that callers may keep or change.
 * @param {{ id: string, priority: number, state: JobState, attempts: number }} record
 * @returns {Job}
 */
function toJob({ id, priority, state, attempts }) {
  return { id, priority, state, attempts };
}

/**
 * Creates an empty render queue.
 * @param {{ maxAttempts?: number }} [options] `maxAttempts`: the total number of
 *   times a job may be started (a positive safe integer, default 3)
 * @returns {RenderQueue} a frozen object; every job it returns is a copy
 * @throws {TypeError} if `options` is given but is not an object
 * @throws {RangeError} if `maxAttempts` is not a positive safe integer
 */
export function createRenderQueue(options = {}) {
  assertObject(options, 'options');
  const { maxAttempts = 3 } = options;
  assertPositiveInteger(maxAttempts, 'maxAttempts');

  /** Every job the queue knows, in any state, by id. */
  const jobs = new Map();
  /** Increases each time a job enters the waiting state; orders equal priorities. */
  let entries = 0;

  /**
   * Puts a new job in the waiting state.
   * @param {{ id: string, priority?: number }} job `id`: a non-empty string not
   *   used by any job the queue knows; `priority`: a safe integer, higher runs first
   * @returns {Job} a copy of the new job
   * @throws {TypeError} if `job` is not an object or `id` is not a non-empty string
   * @throws {RangeError} if `priority` is not a safe integer
   * @throws {DuplicateJobError} if the queue already knows a job with this id
   */
  function add(job) {
    assertObject(job, 'job');
    const { id, priority = 0 } = job;
    if (typeof id !== 'string' || id === '') {
      throw new TypeError('id must be a non-empty string');
    }
    if (!Number.isSafeInteger(priority)) {
      throw new RangeError('priority must be a safe integer');
    }
    if (jobs.has(id)) {
      throw new DuplicateJobError(id);
    }
    const record = { id, priority, state: 'waiting', attempts: 0, entry: entries++ };
    jobs.set(id, record);
    return toJob(record);
  }

  /**
   * Starts the waiting job with the highest priority; among equal priorities,
   * the one that entered the waiting state first.
   * @returns {Job | null} a copy of the started job, or null if none is waiting
   */
  function next() {
    let best = null;
    for (const record of jobs.values()) {
      if (record.state !== 'waiting') continue;
      if (best === null || record.priority > best.priority
        || (record.priority === best.priority && record.entry < best.entry)) {
        best = record;
      }
    }
    if (best === null) return null;
    best.state = 'running';
    best.attempts += 1;
    return toJob(best);
  }

  /**
   * Counts the jobs in each state.
   * @returns {QueueStats} a new object on every call
   */
  function stats() {
    const counts = { waiting: 0, running: 0, done: 0, failed: 0 };
    for (const record of jobs.values()) counts[record.state] += 1;
    return counts;
  }

  return Object.freeze({ add, next, stats });
}
