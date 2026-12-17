// Render orders: a customer pays the price from a wallet, the job goes into a
// render queue, and the points come back when the job finally fails or the
// order is cancelled before it starts.

import { formatCsv } from './csv.js';
import { renderPrice } from './pricing.js';
import { createRenderQueue } from './render-queue.js';
import { assertObject, assertOptionalJobLog, assertPositiveInteger } from './validate.js';
import { findRefund, refund, RefundError, spend } from './wallet.js';

/**
 * @typedef {{ number: number, jobId: string, price: number,
 *   state: 'waiting' | 'running' | 'done' | 'failed' | 'cancelled', refunded: number, ledgerIndex: number }} Order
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

/** Columns written by toCsv(). */
const ORDERS_CSV_HEADER = ['number', 'price', 'state', 'refunded'];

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
 * @param {{ maxAttempts?: number, log?: { record: Function } }} [options]
 *   `maxAttempts` as in createRenderQueue(); `log` gets every entry after the
 *   desk has handled it, and anything it throws is ignored
 * @returns {{ place: Function, get: Function, cancel: Function, toCsv: Function, queue: object }} a frozen object.
 *   `toCsv()` exports the orders; `queue.toCsv()` stays the queue's export of its jobs.
 *   `queue` has the queue's next, complete, fail, stats and toCsv, but no add and no cancel.
 * @throws {TypeError} if `options` is given but is not an object, or `log` is
 *   given but is not a job log
 * @throws {RangeError} if `maxAttempts` is not a positive safe integer
 */
export function createRenderOrders(options = {}) {
  assertObject(options, 'options');
  const { maxAttempts, log } = options;
  assertOptionalJobLog(log);
  /** Every order by number, and by job id. */
  const orders = new Map();
  const byJob = new Map();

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
  function toOrder({ number, jobId, price, state, ledgerIndex, wallet }) {
    return { number, jobId, price, state, refunded: findRefund(wallet, ledgerIndex)?.amount ?? 0, ledgerIndex };
  }

  /**
   * Places an order: renderPrice(), then spend() from `wallet`, then the job
   * goes into the queue (priority 1 for rush, else 0). Any error comes from
   * renderPrice() or spend() before anything changes.
   * @param {{ wallet: object, seconds: number, resolution: string, rush?: boolean }} request
   * @returns {Order} a copy
   * @throws {TypeError} if `request` is not an object; otherwise what renderPrice() or spend() throws
   */
  function place(request) {
    assertObject(request, 'request');
    const { wallet, seconds, resolution, rush } = request;
    const price = renderPrice({ seconds, resolution, rush });
    const number = orders.size + 1;
    spend(wallet, price, `render order ${number}`);
    const order = {
      number, jobId: `order-${number}`, price, state: 'waiting', ledgerIndex: wallet.ledger.length - 1, wallet,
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
   * Exports the orders as RFC 4180 CSV: the header `number,price,state,refunded`,
   * then one row per order in the order they were placed, with the values
   * get() shows now; CRLF between rows, none at the end. Reads only.
   * @returns {string}
   */
  function toCsv() {
    const rows = [...orders.values()].map(toOrder).map(({ number, price, state, refunded }) => [number, price, state, refunded]);
    return formatCsv(ORDERS_CSV_HEADER, rows);
  }

  const { next, complete, fail, stats } = queue;
  return Object.freeze({ place, get, cancel, toCsv, queue: Object.freeze({ next, complete, fail, stats, toCsv: queue.toCsv }) });
}
