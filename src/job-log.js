// A log of what happens to the jobs of a render queue, oldest first.

import {
  assertNonEmptyString, assertNonNegativeInteger, assertObject, assertPositiveInteger,
} from './validate.js';

/**
 * @typedef {'added' | 'started' | 'completed' | 'retried' | 'failed' | 'cancelled'} LogKind
 *   `retried`: the job failed and waits again; `failed`: it failed for the last time;
 *   `cancelled`: it was taken out of the queue while waiting.
 * @typedef {{ kind: LogKind, id: string, attempts: number }} LogEntry
 *   `attempts` is the job's attempts at that moment.
 * @typedef {{
 *   record: (entry: LogEntry) => void,
 *   entries: (filter?: { id?: string, kind?: LogKind }) => LogEntry[],
 * }} JobLog
 */

/** Every kind of entry, in the order a job can reach them. */
const KINDS = ['added', 'started', 'completed', 'retried', 'failed', 'cancelled'];

/**
 * Throws a RangeError unless `kind` is one of KINDS.
 * @param {unknown} kind
 */
function assertKind(kind) {
  if (!KINDS.includes(kind)) {
    throw new RangeError(`kind must be one of ${KINDS.join(', ')}`);
  }
}

/**
 * Creates an empty job log. Pass it to createRenderQueue({ log }).
 * @param {{ maxEntries?: number }} [options] `maxEntries`: how many entries to
 *   keep (a positive safe integer); above it the oldest go first. Omitted
 *   keeps every entry.
 * @returns {JobLog} a frozen object; every entry it returns is a copy
 * @throws {TypeError} if `options` is given but is not an object
 * @throws {RangeError} if `maxEntries` is given but is not a positive safe integer
 */
export function createJobLog(options = {}) {
  assertObject(options, 'options');
  const { maxEntries } = options;
  if (maxEntries !== undefined) assertPositiveInteger(maxEntries, 'maxEntries');
  /** @type {LogEntry[]} */
  const stored = [];

  /**
   * Appends an entry, dropping the oldest one when the log is full. The
   * render queue calls this; the entry's fields are copied.
   * @param {LogEntry} entry
   * @throws {TypeError} if `entry` is not an object or its `id` is not a non-empty string
   * @throws {RangeError} if its `kind` is not one of the six or its `attempts`
   *   is not a non-negative safe integer
   */
  function record(entry) {
    assertObject(entry, 'entry');
    const { kind, id, attempts } = entry;
    assertKind(kind);
    assertNonEmptyString(id, 'id');
    assertNonNegativeInteger(attempts, 'attempts');
    stored.push({ kind, id, attempts });
    if (maxEntries !== undefined && stored.length > maxEntries) stored.shift();
  }

  /**
   * Returns copies of the entries that match every given filter, oldest first.
   * An id that was never logged gives an empty array.
   * @param {{ id?: string, kind?: LogKind }} [filter]
   * @returns {LogEntry[]}
   * @throws {TypeError} if `filter` is given but is not an object, or its `id`
   *   is given but is not a non-empty string
   * @throws {RangeError} if its `kind` is given but is not one of the six
   */
  function entries(filter = {}) {
    assertObject(filter, 'filter');
    const { id, kind } = filter;
    if (id !== undefined) assertNonEmptyString(id, 'id');
    if (kind !== undefined) assertKind(kind);
    return stored
      .filter((e) => (id === undefined || e.id === id) && (kind === undefined || e.kind === kind))
      .map((e) => ({ ...e }));
  }

  return Object.freeze({ record, entries });
}
