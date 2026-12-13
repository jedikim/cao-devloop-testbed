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
 * @typedef {{ type: 'charge', amount: number, balance: number, memo: unknown }} LedgerEntry
 * @typedef {{ balance: number, ledger: LedgerEntry[] }} Wallet
 */

/**
 * Creates a wallet with an optional starting balance and an empty ledger.
 * The starting balance is not recorded as a ledger entry.
 * @param {number} [initial=0]
 * @returns {Wallet}
 */
export function createWallet(initial = 0) {
  assertPoints(initial, 'initial');
  return { balance: initial, ledger: [] };
}

/**
 * Adds `amount` points to the wallet and records a ledger entry (oldest first).
 * On any error the wallet is left unchanged.
 * @param {Wallet} wallet
 * @param {number} amount positive safe integer
 * @param {unknown} [memo]
 * @returns {number} the new balance
 * @throws {RangeError} if `amount` is not a positive safe integer, or the
 *   resulting balance would exceed Number.MAX_SAFE_INTEGER
 */
export function charge(wallet, amount, memo) {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new RangeError('amount must be a positive safe integer');
  }
  const balance = wallet.balance + amount;
  if (!Number.isSafeInteger(balance)) {
    throw new RangeError('balance would exceed Number.MAX_SAFE_INTEGER');
  }
  wallet.ledger.push({ type: 'charge', amount, balance, memo });
  wallet.balance = balance;
  return balance;
}

/**
 * Returns the current balance.
 * @param {Wallet} wallet
 */
export function balanceOf(wallet) {
  return wallet.balance;
}
