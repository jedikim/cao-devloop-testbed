// A render queue for video production jobs: jobs wait, run, and end done or failed.

import { formatCsv } from './csv.js';
import {
  assertNonEmptyString, assertObject, assertOptionalJobLog, assertPositiveInteger,
} from './validate.js';

/**
 * @typedef {'waiting' | 'running' | 'done' | 'failed' | 'cancelled'} JobState
 * @typedef {{ id: string, priority: number, state: JobState, attempts: number }} Job
 *   `attempts` counts how many times the job has been started.
 * @typedef {{ waiting: number, running: number, done: number, failed: number, cancelled: number }} QueueStats
 * @typedef {{
 *   add: (job: { id: string, priority?: number }) => Job,
 *   next: () => Job | null,
 *   complete: (id: string) => Job,
 *   fail: (id: string) => Job,
 *   cancel: (id: string) => Job,
 *   stats: () => QueueStats,
 *   toCsv: () => string,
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
 * Thrown by complete(), fail() and cancel() when the queue knows no job with the id.
 */
export class UnknownJobError extends Error {
  /**
   * @param {string} id the id that was asked for
   */
  constructor(id) {
    super(`job ${JSON.stringify(id)} does not exist`);
    this.name = 'UnknownJobError';
    this.id = id;
  }
}

/**
 * Thrown by complete() and fail() when the job is not running.
 */
export class JobNotRunningError extends Error {
  /**
   * @param {string} id the job's id
   * @param {JobState} state the job's current state
   */
  constructor(id, state) {
    super(`job ${JSON.stringify(id)} is ${state}, not running`);
    this.name = 'JobNotRunningError';
    this.id = id;
    this.state = state;
  }
}

/**
 * Thrown by cancel() when the job is not waiting.
 */
export class JobNotWaitingError extends Error {
  /**
   * @param {string} id the job's id
   * @param {JobState} state the job's current state
   */
  constructor(id, state) {
    super(`job ${JSON.stringify(id)} is ${state}, not waiting`);
    this.name = 'JobNotWaitingError';
    this.id = id;
    this.state = state;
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

/** Columns written by toCsv(). */
const QUEUE_CSV_HEADER = ['id', 'priority', 'state', 'attempts'];

/**
 * Creates an empty render queue.
 * @param {{ maxAttempts?: number, log?: { record: Function } }} [options]
 *   `maxAttempts`: the total number of times a job may be started (a positive
 *   safe integer, default 3); `log`: a job log from createJobLog() that gets
 *   one entry per successful add, next, complete, fail and cancel, recorded after the
 *   queue has changed (omit it to record nothing). An error thrown by the
 *   log's `record` is caught and ignored: the entry may be missing, the queue
 *   call still succeeds
 * @returns {RenderQueue} a frozen object; every job it returns is a copy
 * @throws {TypeError} if `options` is given but is not an object, or `log` is
 *   given but has no `record` function
 * @throws {RangeError} if `maxAttempts` is not a positive safe integer
 */
export function createRenderQueue(options = {}) {
  assertObject(options, 'options');
  const { maxAttempts = 3, log } = options;
  assertPositiveInteger(maxAttempts, 'maxAttempts');
  assertOptionalJobLog(log);

  /**
   * Adds an entry for `record` to the log, if there is one. A broken log
   * must not break a queue call that has already changed the queue, so an
   * error from its `record` is ignored.
   * @param {string} kind
   * @param {{ id: string, attempts: number }} record
   */
  function note(kind, record) {
    if (log === undefined) return;
    try {
      log.record({ kind, id: record.id, attempts: record.attempts });
    } catch {
      // the entry is lost; the queue has changed and the call succeeds
    }
  }

  /** Every job the queue knows, in any state, by id; Map order is the order jobs were first added. */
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
    assertNonEmptyString(id, 'id');
    if (!Number.isSafeInteger(priority)) {
      throw new RangeError('priority must be a safe integer');
    }
    if (jobs.has(id)) {
      throw new DuplicateJobError(id);
    }
    const record = { id, priority, state: 'waiting', attempts: 0, entry: entries++ };
    jobs.set(id, record);
    note('added', record);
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
    note('started', best);
    return toJob(best);
  }

  /**
   * Returns the internal record of a known job.
   * @param {unknown} id
   * @throws {TypeError} if `id` is not a non-empty string
   * @throws {UnknownJobError} if the queue knows no job with this id
   */
  function knownRecord(id) {
    assertNonEmptyString(id, 'id');
    const record = jobs.get(id);
    if (record === undefined) throw new UnknownJobError(id);
    return record;
  }

  /**
   * Returns the internal record of a running job.
   * @param {unknown} id
   * @throws {TypeError} if `id` is not a non-empty string
   * @throws {UnknownJobError} if the queue knows no job with this id
   * @throws {JobNotRunningError} if the job is not running
   */
  function runningRecord(id) {
    const record = knownRecord(id);
    if (record.state !== 'running') throw new JobNotRunningError(id, record.state);
    return record;
  }

  /**
   * Takes a waiting job out of the queue: it becomes cancelled, is never
   * started again, and its id stays taken. A job held by a worker is running
   * and cannot be cancelled.
   * @param {string} id
   * @returns {Job} a copy of the job, now cancelled, with its attempts as they were
   * @throws {TypeError} if `id` is not a non-empty string
   * @throws {UnknownJobError} if the queue knows no job with this id
   * @throws {JobNotWaitingError} if the job is running, done, failed or cancelled
   */
  function cancel(id) {
    const record = knownRecord(id);
    if (record.state !== 'waiting') throw new JobNotWaitingError(id, record.state);
    record.state = 'cancelled';
    note('cancelled', record);
    return toJob(record);
  }

  /**
   * Marks a running job done. Its id stays taken.
   * @param {string} id
   * @returns {Job} a copy of the job, now done
   * @throws {TypeError} if `id` is not a non-empty string
   * @throws {UnknownJobError} if the queue knows no job with this id
   * @throws {JobNotRunningError} if the job is not running
   */
  function complete(id) {
    const record = runningRecord(id);
    record.state = 'done';
    note('completed', record);
    return toJob(record);
  }

  /**
   * Records a failed run. If the job has been started fewer than
   * `maxAttempts` times, it waits again behind every waiting job of the same
   * priority; otherwise it becomes failed and its id stays taken.
   * @param {string} id
   * @returns {Job} a copy of the job, now waiting or failed
   * @throws {TypeError} if `id` is not a non-empty string
   * @throws {UnknownJobError} if the queue knows no job with this id
   * @throws {JobNotRunningError} if the job is not running
   */
  function fail(id) {
    const record = runningRecord(id);
    if (record.attempts < maxAttempts) {
      record.state = 'waiting';
      record.entry = entries++;
      note('retried', record);
    } else {
      record.state = 'failed';
      note('failed', record);
    }
    return toJob(record);
  }

  /**
   * Exports every job, in any state, as RFC 4180 CSV: the header
   * `id,priority,state,attempts`, then one row per job in the order jobs were
   * first added (a retried job keeps its place), joined with CRLF and no
   * trailing line break. Reads the queue only.
   * @returns {string}
   */
  function toCsv() {
    const rows = [...jobs.values()].map(({ id, priority, state, attempts }) => [id, priority, state, attempts]);
    return formatCsv(QUEUE_CSV_HEADER, rows);
  }

  /**
   * Counts the jobs in each state.
   * @returns {QueueStats} a new object on every call
   */
  function stats() {
    const counts = { waiting: 0, running: 0, done: 0, failed: 0, cancelled: 0 };
    for (const record of jobs.values()) counts[record.state] += 1;
    return counts;
  }

  return Object.freeze({ add, next, complete, fail, cancel, stats, toCsv });
}
