// Render orders: a customer pays the price from a wallet, the job goes into a
// render queue, and the points come back when the job finally fails.

import { renderPrice } from './pricing.js';
import { createRenderQueue } from './render-queue.js';
import { assertObject, assertOptionalJobLog, assertPositiveInteger } from './validate.js';
import { refund, RefundError, spend } from './wallet.js';

/**
 * @typedef {{ number: number, jobId: string, price: number,
 *   state: 'waiting' | 'running' | 'done' | 'failed', refunded: number, ledgerIndex: number }} Order
 */

/** Thrown by get() when there is no order with the number. */
export class UnknownOrderError extends Error {
  /** @param {number} number the order number that was asked for */
  constructor(number) {
    super(`order ${number} does not exist`);
    this.name = 'UnknownOrderError';
    this.number = number;
  }
}

/** Order state after each kind of job log entry. */
const STATE_AFTER = { added: 'waiting', started: 'running', completed: 'done', retried: 'waiting', failed: 'failed' };

/**
 * Creates an order desk with a render queue of its own. The queue reports to
 * a log of the desk, which follows each order's state and, when a job finally
 * fails, refunds the order's spend once. If that refund cannot be made (the
 * balance would exceed Number.MAX_SAFE_INTEGER), the order stays `failed`
 * with `refunded` 0 so it can be refunded by hand with `ledgerIndex`; a spend
 * already refunded by hand is not paid again and shows `refunded` = price.
 * @param {{ maxAttempts?: number, log?: { record: Function } }} [options]
 *   `maxAttempts` as in createRenderQueue(); `log` gets every entry after the
 *   desk has handled it, and anything it throws is ignored
 * @returns {{ place: Function, get: Function, queue: object }} a frozen object.
 *   `queue` has the queue's next, complete, fail, stats and toCsv, but no add.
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

  /**
   * Refunds a finally failed order once; never throws.
   * @param {object} order
   */
  function settle(order) {
    if (order.settled) return;
    order.settled = true;
    try {
      refund(order.wallet, order.ledgerIndex, `refund of render order ${order.number}`);
      order.refunded = order.price;
    } catch (error) {
      if (error instanceof RefundError && error.code === 'ALREADY_REFUNDED') order.refunded = order.price;
    }
  }

  const desk = {
    record(entry) {
      const order = byJob.get(entry.id);
      if (order !== undefined) {
        order.state = STATE_AFTER[entry.kind];
        if (entry.kind === 'failed') settle(order);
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
   * Returns a copy of an order for callers.
   * @param {object} order
   * @returns {Order}
   */
  const toOrder = ({ number, jobId, price, state, refunded, ledgerIndex }) =>
    ({ number, jobId, price, state, refunded, ledgerIndex });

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
      number, jobId: `order-${number}`, price, state: 'waiting', refunded: 0,
      ledgerIndex: wallet.ledger.length - 1, wallet, settled: false,
    };
    orders.set(number, order);
    byJob.set(order.jobId, order);
    queue.add({ id: order.jobId, priority: rush === true ? 1 : 0 });
    return toOrder(order);
  }

  /**
   * Returns an order as it is now.
   * @param {number} number
   * @returns {Order} a copy
   * @throws {RangeError} if `number` is not a positive safe integer
   * @throws {UnknownOrderError} if there is no order with this number
   */
  function get(number) {
    assertPositiveInteger(number, 'number');
    const order = orders.get(number);
    if (order === undefined) throw new UnknownOrderError(number);
    return toOrder(order);
  }

  const { next, complete, fail, stats, toCsv } = queue;
  return Object.freeze({ place, get, queue: Object.freeze({ next, complete, fail, stats, toCsv }) });
}
