// A tiny points wallet. Agents extend this module one Jira task at a time.

/**
 * Throws a RangeError unless `value` is a non-negative safe integer.
 * @param {unknown} value
 * @param {string} name
 */
export function assertPoints(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative safe integer`);
  }
}

/**
 * Creates a wallet with an optional starting balance.
 * @param {number} [initial=0]
 */
export function createWallet(initial = 0) {
  assertPoints(initial, 'initial');
  return { balance: initial };
}

/**
 * Returns the current balance.
 * @param {{ balance: number }} wallet
 */
export function balanceOf(wallet) {
  return wallet.balance;
}
