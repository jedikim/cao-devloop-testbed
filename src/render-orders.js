// Render orders: a customer pays the price from a wallet, the job goes into a
// render queue, and the points come back when the job finally fails or the
// order is cancelled before it starts. A coupon cuts the price; its use comes
// back with the refund.

import { formatCsv } from './csv.js';
import { renderPrice } from './pricing.js';
import { createRenderQueue } from './render-queue.js';
import {
  assertNonEmptyString, assertObject, assertOptionalJobLog, assertPercent, assertPositiveInteger,
} from './validate.js';
import { findRefund, refund, RefundError, spend } from './wallet.js';

/**
 * @typedef {{ number: number, jobId: string, price: number,
 *   state: 'waiting' | 'running' | 'done' | 'failed' | 'cancelled', refunded: number, ledgerIndex: number,
 *   coupon: string | undefined }} Order
 */

/** Thrown by get() and cancel() when there is no order with the number. */
export class UnknownOrderError extends Error {
  /** @param {number} number the order number that was asked for */
  constructor(number) {
    super(`order ${number} does not exist`);
    this.name = 'UnknownOrderError';
    this.number = number;
  }
}

/** Thrown by cancel() when the order is not waiting: running, done, failed or cancelled. */
export class OrderNotWaitingError extends Error {
  /**
   * @param {number} number the order's number
   * @param {string} state the order's current state
   */
  constructor(number, state) {
    super(`order ${number} is ${state}, not waiting`);
    this.name = 'OrderNotWaitingError';
    this.number = number;
    this.state = state;
  }
}

/** Thrown by place() and remainingUses() when the desk has no coupon with the code. */
export class UnknownCouponError extends Error {
  /** @param {string} code the code that was asked for */
  constructor(code) {
    super(`coupon ${JSON.stringify(code)} does not exist`);
    this.name = 'UnknownCouponError';
    this.code = code;
  }
}

/** Thrown by place() when the coupon has no uses left. */
export class CouponUsedUpError extends Error {
  /** @param {string} code the coupon's code */
  constructor(code) {
    super(`coupon ${JSON.stringify(code)} has no uses left`);
    this.name = 'CouponUsedUpError';
    this.code = code;
  }
}

/**
 * Checks the `coupons` option and copies it into a Map of code to
 * `{ percent, remaining }`.
 * @param {unknown} coupons undefined, or an array of `{ code, percent, uses }`
 * @returns {Map<string, { percent: number, remaining: number }>}
 * @throws {TypeError} if `coupons` is given but is not an array, an entry (or a
 *   hole) is not an object, or a code is not a non-empty string
 * @throws {RangeError} if a percent is not an integer from 1 to 100, uses are not
 *   a positive safe integer, or a code is given twice
 */
function readCoupons(coupons) {
  const byCode = new Map();
  if (coupons === undefined) return byCode;
  if (!Array.isArray(coupons)) throw new TypeError('coupons must be an array or omitted');
  for (let i = 0; i < coupons.length; i += 1) {
    const entry = Object.hasOwn(coupons, i) ? coupons[i] : undefined; // a hole is never read through the prototype
    assertObject(entry, `coupons[${i}]`);
    const { code, percent, uses } = entry;
    assertNonEmptyString(code, `coupons[${i}].code`);
    assertPercent(percent, `coupons[${i}].percent`);
    assertPositiveInteger(uses, `coupons[${i}].uses`);
    if (byCode.has(code)) throw new RangeError(`coupon ${JSON.stringify(code)} is given twice`);
    byCode.set(code, { percent, remaining: uses });
  }
  return byCode;
}

/** Columns written by toCsv(). */
const ORDERS_CSV_HEADER = ['number', 'price', 'state', 'refunded', 'coupon'];

/** Order state after each kind of job log entry. */
const STATE_AFTER = {
  added: 'waiting', started: 'running', completed: 'done', retried: 'waiting', failed: 'failed', cancelled: 'cancelled',
};

/**
 * Creates an order desk with a render queue of its own. The queue reports to
 * a log of the desk, which follows each order's state and, when a job finally
 * fails, refunds the order's spend with refund(); refund() itself refuses a
 * second refund of the same spend. A spend already refunded by hand is not
 * paid a second time. If the refund cannot be made (the balance would exceed
 * Number.MAX_SAFE_INTEGER), the order stays `failed` with `refunded` 0 until
 * the wallet has room and somebody refunds it by hand at `ledgerIndex`.
 * `refunded` is read from the wallet's ledger, so it shows the price in both
 * cases, whenever the refund was made.
 * Coupons: each code has its own count of uses, kept by this desk. A use is
 * counted when an order is placed with the code, and comes back once when the
 * order is cancelled or finally failed and its spend's refund exists. Every
 * lookup of a code (place() with it, remainingUses()) first gives back the uses
 * that are due, so the count is right whenever it is read: also inside the
 * caller's log, and for a refund made by hand later.
 * @param {{ maxAttempts?: number, log?: { record: Function },
 *   coupons?: Array<{ code: string, percent: number, uses: number }> }} [options]
 *   `maxAttempts` as in createRenderQueue(); `log` gets every entry after the
 *   desk has handled it, and anything it throws is ignored; `coupons` are
 *   copied, so later changes to them change nothing
 * @returns {{ place: Function, get: Function, cancel: Function, remainingUses: Function,
 *   toCsv: Function, queue: object }} a frozen object.
 *   `toCsv()` exports the orders; `queue.toCsv()` stays the queue's export of its jobs.
 *   `queue` has the queue's next, complete, fail, stats and toCsv, but no add and no cancel.
 * @throws {TypeError} if `options` is given but is not an object, `log` is
 *   given but is not a job log, or `coupons` is not valid (see readCoupons)
 * @throws {RangeError} if `maxAttempts` is not a positive safe integer, or
 *   `coupons` is not valid (see readCoupons)
 */
export function createRenderOrders(options = {}) {
  assertObject(options, 'options');
  const { maxAttempts, log, coupons: couponList } = options;
  assertOptionalJobLog(log);
  const coupons = readCoupons(couponList);
  /** Every order by number, and by job id. */
  const orders = new Map();
  const byJob = new Map();

  /**
   * Gives an order's coupon use back, once, when the order is cancelled or
   * failed and its spend's refund exists. Called on each lookup of the code.
   * @param {object} order
   */
  function giveBackUse(order) {
    if (order.coupon === undefined || order.useGivenBack) return;
    if (order.state !== 'cancelled' && order.state !== 'failed') return;
    if (findRefund(order.wallet, order.ledgerIndex) === undefined) return;
    order.useGivenBack = true;
    coupons.get(order.coupon).remaining += 1;
  }

  /**
   * Returns the desk's coupon with `code`, after giving back the uses of its
   * orders refunded by hand since.
   * @param {unknown} code
   * @param {string} name used in the TypeError message
   * @returns {{ percent: number, remaining: number }}
   * @throws {TypeError} if `code` is not a non-empty string
   * @throws {UnknownCouponError} if the desk has no coupon with this code
   */
  function knownCoupon(code, name) {
    assertNonEmptyString(code, name);
    const coupon = coupons.get(code);
    if (coupon === undefined) throw new UnknownCouponError(code);
    for (const order of orders.values()) if (order.coupon === code) giveBackUse(order);
    return coupon;
  }

  const desk = {
    record(entry) {
      const order = byJob.get(entry.id);
      if (order !== undefined) {
        order.state = STATE_AFTER[entry.kind];
        if (entry.kind === 'failed') {
          try {
            refund(order.wallet, order.ledgerIndex, `refund of render order ${order.number}`);
          } catch {
            // already refunded by hand, or the balance would overflow: see `refunded`
          }
        }
      }
      try {
        log?.record(entry);
      } catch {
        // the caller's log must not stop the desk
      }
    },
  };
  const queue = createRenderQueue({ maxAttempts, log: desk });

  /**
   * Returns a copy of an order for callers, with `refunded` read from the
   * wallet: the amount of the refund entry of the order's spend, else 0.
   * @param {object} order
   * @returns {Order}
   */
  function toOrder({ number, jobId, price, state, ledgerIndex, wallet, coupon }) {
    return { number, jobId, price, state, refunded: findRefund(wallet, ledgerIndex)?.amount ?? 0, ledgerIndex, coupon };
  }

  /**
   * Places an order: the coupon is checked, then renderPrice() with the
   * coupon's percent as discount, then spend() from `wallet`; then the coupon
   * use is counted, the order registered, and the job goes into the queue
   * (priority 1 for rush, else 0). Any error comes before anything changes.
   * @param {{ wallet: object, seconds: number, resolution: string, rush?: boolean,
   *   coupon?: string }} request
   * @returns {Order} a copy
   * @throws {TypeError} if `request` is not an object, or `coupon` is given but is
   *   not a non-empty string; otherwise what renderPrice() or spend() throws
   * @throws {UnknownCouponError} if the desk has no coupon with the code
   * @throws {CouponUsedUpError} if the coupon has no uses left
   */
  function place(request) {
    assertObject(request, 'request');
    const { wallet, seconds, resolution, rush, coupon: code } = request;
    const coupon = code === undefined ? undefined : knownCoupon(code, 'coupon');
    if (coupon?.remaining === 0) throw new CouponUsedUpError(code);
    const price = renderPrice({ seconds, resolution, rush, discount: coupon?.percent });
    const number = orders.size + 1;
    spend(wallet, price, `render order ${number}`);
    if (coupon !== undefined) coupon.remaining -= 1;
    const order = {
      number, jobId: `order-${number}`, price, state: 'waiting', ledgerIndex: wallet.ledger.length - 1, wallet,
      coupon: code, useGivenBack: false,
    };
    orders.set(number, order);
    byJob.set(order.jobId, order);
    queue.add({ id: order.jobId, priority: rush === true ? 1 : 0 });
    return toOrder(order);
  }

  /**
   * Returns the internal record of an order. Reads no wallet.
   * @param {unknown} number
   * @returns {object}
   * @throws {RangeError} if `number` is not a positive safe integer
   * @throws {UnknownOrderError} if there is no order with this number
   */
  function knownOrder(number) {
    assertPositiveInteger(number, 'number');
    const order = orders.get(number);
    if (order === undefined) throw new UnknownOrderError(number);
    return order;
  }

  /**
   * Returns an order as it is now.
   * @param {number} number
   * @returns {Order} a copy
   * @throws {RangeError} if `number` is not a positive safe integer
   * @throws {UnknownOrderError} if there is no order with this number
   */
  function get(number) {
    return toOrder(knownOrder(number));
  }

  /**
   * Cancels an order that has not started: one that is waiting, also for a
   * retry. Refunds the order's spend with refund() first, then takes the job
   * out of the queue with its cancel(); the caller's log hears of it after
   * both. A spend already refunded by hand is not paid a second time. Any
   * other refund failure (such as a balance that would exceed
   * Number.MAX_SAFE_INTEGER) is passed on with nothing changed, so the cancel
   * can be tried again.
   * @param {number} number
   * @returns {Order} a copy, now cancelled
   * @throws {RangeError} if `number` is not a positive safe integer, or the
   *   refund would take the balance past Number.MAX_SAFE_INTEGER
   * @throws {UnknownOrderError} if there is no order with this number
   * @throws {OrderNotWaitingError} if the order is running, done, failed or cancelled
   */
  function cancel(number) {
    const order = knownOrder(number);
    if (order.state !== 'waiting') throw new OrderNotWaitingError(number, order.state);
    try {
      refund(order.wallet, order.ledgerIndex, `refund of cancelled render order ${number}`);
    } catch (error) {
      if (!(error instanceof RefundError && error.code === 'ALREADY_REFUNDED')) throw error;
    }
    queue.cancel(order.jobId);
    return toOrder(order);
  }

  /**
   * Returns how many uses a coupon has left, after giving back the uses of its
   * orders refunded by hand since.
   * @param {string} code
   * @returns {number}
   * @throws {TypeError} if `code` is not a non-empty string
   * @throws {UnknownCouponError} if the desk has no coupon with this code
   */
  function remainingUses(code) {
    return knownCoupon(code, 'code').remaining;
  }

  /**
   * Exports the orders as RFC 4180 CSV: the header `number,price,state,refunded,coupon`,
   * then one row per order in the order they were placed, with the values
   * get() shows now (no coupon: an empty cell); CRLF between rows, none at the end. Reads only.
   * @returns {string}
   */
  function toCsv() {
    const rows = [...orders.values()].map(toOrder).map(({ number, price, state, refunded, coupon }) => [number, price, state, refunded, coupon]);
    return formatCsv(ORDERS_CSV_HEADER, rows);
  }

  const { next, complete, fail, stats } = queue;
  return Object.freeze({ place, get, cancel, remainingUses, toCsv, queue: Object.freeze({ next, complete, fail, stats, toCsv: queue.toCsv }) });
}
