// Prices of render jobs, in points.

import { assertObject, assertOptional, assertPositiveInteger } from './validate.js';

/** Points per second of video, by resolution. */
const RATES = new Map([['720p', 2n], ['1080p', 3n], ['4k', 6n]]);

/** The lowest price of any job, in points. */
const MINIMUM_PRICE = 50n;

/**
 * Returns the price of a render job in points: seconds times the rate of the
 * resolution (720p 2, 1080p 3, 4k 6), times 1.5 rounded up for a rush job,
 * and at least 50. Computed with BigInt, so it is exact for every length.
 * @param {{ seconds: number, resolution: '720p' | '1080p' | '4k', rush?: boolean }} job
 * @returns {number} a safe integer
 * @throws {TypeError} if `job` is not an object, or `rush` is neither a boolean nor omitted
 * @throws {RangeError} if `seconds` is not a positive safe integer, `resolution` is
 *   not one of the three, or the price would exceed Number.MAX_SAFE_INTEGER
 */
export function renderPrice(job) {
  assertObject(job, 'job');
  const { seconds, resolution, rush = false } = job;
  assertPositiveInteger(seconds, 'seconds');
  if (!RATES.has(resolution)) {
    throw new RangeError(`resolution must be one of ${[...RATES.keys()].join(', ')}`);
  }
  assertOptional(rush, 'boolean', 'rush');
  let price = BigInt(seconds) * RATES.get(resolution);
  if (rush) price = (price * 3n + 1n) / 2n; // ceil(price * 1.5)
  if (price < MINIMUM_PRICE) price = MINIMUM_PRICE;
  if (price > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('price would exceed Number.MAX_SAFE_INTEGER');
  }
  return Number(price);
}
