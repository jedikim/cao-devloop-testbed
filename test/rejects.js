import assert from 'node:assert/strict';
import { inspect } from 'node:util';

/**
 * For each row [call, values, name, message], asserts that call(value) throws
 * an error with that name and message for every value.
 * @param {Array<[Function, unknown[], string, string]>} rows
 */
export function rejectsAll(rows) {
  for (const [call, values, name, message] of rows) {
    for (const value of values) assert.throws(() => call(value), { name, message }, inspect(value));
  }
}
