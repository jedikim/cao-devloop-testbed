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
 * @typedef {{ type: 'charge' | 'spend', amount: number, balance: number, memo: unknown }} LedgerEntry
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
 * Thrown by spend() when the wallet holds fewer points than requested.
 */
export class InsufficientPointsError extends Error {
  /**
   * @param {number} available the balance at the time of the request
   * @param {number} requested the amount that was asked for
   */
  constructor(available, requested) {
    super(`insufficient points: available ${available}, requested ${requested}`);
    this.name = 'InsufficientPointsError';
    this.available = available;
    this.requested = requested;
  }
}

/**
 * Throws a RangeError unless `amount` is a positive safe integer.
 * @param {unknown} amount
 */
function assertPositiveAmount(amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new RangeError('amount must be a positive safe integer');
  }
}

/**
 * Adds `amount` points to the wallet and records a ledger entry (oldest first).
 * Invalid amounts and balance overflow leave the wallet unchanged.
 * @param {Wallet} wallet
 * @param {number} amount positive safe integer
 * @param {unknown} [memo]
 * @returns {number} the new balance
 * @throws {RangeError} if `amount` is not a positive safe integer, or the
 *   resulting balance would exceed Number.MAX_SAFE_INTEGER
 */
export function charge(wallet, amount, memo) {
  assertPositiveAmount(amount);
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

/**
 * Subtracts `amount` points from the wallet and records a ledger entry
 * (oldest first). Spending exactly the balance is allowed.
 * Invalid amounts and insufficient balance leave the wallet unchanged.
 * @param {Wallet} wallet
 * @param {number} amount positive safe integer
 * @param {unknown} [memo]
 * @returns {number} the new balance
 * @throws {RangeError} if `amount` is not a positive safe integer
 * @throws {InsufficientPointsError} if `amount` exceeds the balance
 */
export function spend(wallet, amount, memo) {
  assertPositiveAmount(amount);
  if (amount > wallet.balance) {
    throw new InsufficientPointsError(wallet.balance, amount);
  }
  const balance = wallet.balance - amount;
  wallet.ledger.push({ type: 'spend', amount, balance, memo });
  wallet.balance = balance;
  return balance;
}

/**
 * Returns the wallet's ledger entries, oldest first. The array and every
 * entry are fresh copies, so changing them does not affect the wallet.
 * A `memo` that is an object is not copied.
 * @param {Wallet} wallet
 * @returns {LedgerEntry[]}
 */
export function history(wallet) {
  return wallet.ledger.map((entry) => ({ ...entry }));
}
