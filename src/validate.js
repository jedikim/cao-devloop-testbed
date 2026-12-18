// Argument checks shared by the modules in src/. Each throws the built-in
// error the repository uses for that kind of mistake.

/**
 * Throws a RangeError unless `value` is a positive safe integer.
 * @param {unknown} value
 * @param {string} name used in the message: `<name> must be a positive safe integer`
 */
export function assertPositiveInteger(value, name) {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive safe integer`);
  }
}

/**
 * Throws a TypeError unless `value` is a non-null object.
 * @param {unknown} value
 * @param {string} name used in the message: `<name> must be an object`
 * @param {boolean} [omittable=false] add " or omitted" to the message, for
 *   arguments that have a default
 */
export function assertObject(value, name, omittable = false) {
  if (value === null || typeof value !== 'object') {
    throw new TypeError(`${name} must be an object${omittable ? ' or omitted' : ''}`);
  }
}

/**
 * Throws a TypeError unless `value` is undefined or of the given `typeof`.
 * @param {unknown} value
 * @param {'string' | 'boolean' | 'function'} type
 * @param {string} name used in the message: `<name> must be a <type> or omitted`
 */
export function assertOptional(value, type, name) {
  if (value !== undefined && typeof value !== type) {
    throw new TypeError(`${name} must be a ${type} or omitted`);
  }
}

/**
 * Throws a RangeError unless `value` is a non-negative safe integer.
 * @param {unknown} value
 * @param {string} name used in the message: `<name> must be a non-negative safe integer`
 */
export function assertNonNegativeInteger(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative safe integer`);
  }
}

/**
 * Throws a RangeError unless `value` is an integer from 1 to 100: a percent.
 * @param {unknown} value
 * @param {string} name used in the message: `<name> must be an integer from 1 to 100`
 */
export function assertPercent(value, name) {
  if (!Number.isInteger(value) || value < 1 || value > 100) {
    throw new RangeError(`${name} must be an integer from 1 to 100`);
  }
}

/**
 * Throws a TypeError unless `value` is a non-empty string.
 * @param {unknown} value
 * @param {string} name used in the message: `<name> must be a non-empty string`
 */
export function assertNonEmptyString(value, name) {
  if (typeof value !== 'string' || value === '') {
    throw new TypeError(`${name} must be a non-empty string`);
  }
}

/**
 * Throws a TypeError unless `value` is undefined or a job log: an object with
 * a `record` function.
 * @param {unknown} value
 */
export function assertOptionalJobLog(value) {
  if (value !== undefined && (value === null || typeof value.record !== 'function')) {
    throw new TypeError('log must be a job log');
  }
}
