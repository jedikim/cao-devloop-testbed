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
 * @typedef {{ type: 'charge' | 'spend', amount: number, balance: number, memo: string | undefined }} ChargeOrSpendEntry
 * @typedef {{ type: 'refund', amount: number, balance: number, memo: string | undefined, refundOf: number }} RefundEntry
 * @typedef {ChargeOrSpendEntry | RefundEntry} LedgerEntry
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
 * Throws a TypeError unless `memo` is a string or undefined.
 * @param {unknown} memo
 */
function assertMemo(memo) {
  if (memo !== undefined && typeof memo !== 'string') {
    throw new TypeError('memo must be a string or omitted');
  }
}

/**
 * Adds `amount` points to the wallet and records a ledger entry (oldest first).
 * Invalid amounts, invalid memos and balance overflow leave the wallet unchanged.
 * @param {Wallet} wallet
 * @param {number} amount positive safe integer
 * @param {string} [memo] optional note stored in the ledger entry
 * @returns {number} the new balance
 * @throws {RangeError} if `amount` is not a positive safe integer, or the
 *   resulting balance would exceed Number.MAX_SAFE_INTEGER
 * @throws {TypeError} if `memo` is neither a string nor undefined
 */
export function charge(wallet, amount, memo) {
  assertPositiveAmount(amount);
  assertMemo(memo);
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
 * Invalid amounts, invalid memos and insufficient balance leave the wallet
 * unchanged.
 * @param {Wallet} wallet
 * @param {number} amount positive safe integer
 * @param {string} [memo] optional note stored in the ledger entry
 * @returns {number} the new balance
 * @throws {RangeError} if `amount` is not a positive safe integer
 * @throws {TypeError} if `memo` is neither a string nor undefined
 * @throws {InsufficientPointsError} if `amount` exceeds the balance
 */
export function spend(wallet, amount, memo) {
  assertPositiveAmount(amount);
  assertMemo(memo);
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
 * @param {Wallet} wallet
 * @returns {LedgerEntry[]}
 */
export function history(wallet) {
  return wallet.ledger.map((entry) => ({ ...entry }));
}

/**
 * Thrown by refund() when the ledger entry at the given index cannot be
 * refunded. `code` is 'NOT_A_SPEND' or 'ALREADY_REFUNDED'.
 */
export class RefundError extends Error {
  /**
   * @param {'NOT_A_SPEND' | 'ALREADY_REFUNDED'} code why the refund was refused
   * @param {number} index the ledger position that was asked for
   * @param {string} message
   */
  constructor(code, index, message) {
    super(message);
    this.name = 'RefundError';
    this.code = code;
    this.index = index;
  }
}

/**
 * Throws a RangeError unless `index` is an integer position in the ledger.
 * @param {Wallet} wallet
 * @param {unknown} index
 */
function assertLedgerIndex(wallet, index) {
  if (!Number.isInteger(index) || index < 0 || index >= wallet.ledger.length) {
    throw new RangeError(wallet.ledger.length === 0 ? 'ledger is empty' : `index must be an integer from 0 to ${wallet.ledger.length - 1}`);
  }
}

/**
 * Refunds the spend at ledger position `index`: adds its amount back to the
 * balance and records a `refund` entry whose `refundOf` is that index.
 * Each spend can be refunded once. Any failure leaves the wallet unchanged.
 * @param {Wallet} wallet
 * @param {number} index position of a spend entry in the ledger (0 = oldest)
 * @param {string} [memo] optional note stored in the refund entry
 * @returns {number} the new balance
 * @throws {RangeError} if `index` is not an integer within the ledger, or the
 *   resulting balance would exceed Number.MAX_SAFE_INTEGER
 * @throws {TypeError} if `memo` is neither a string nor undefined
 * @throws {RefundError} if the entry is not a spend or was already refunded
 */
export function refund(wallet, index, memo) {
  assertLedgerIndex(wallet, index);
  assertMemo(memo);
  const position = index + 0; // normalise -0 to 0
  const entry = wallet.ledger[position];
  if (entry.type !== 'spend') {
    throw new RefundError('NOT_A_SPEND', position, `ledger entry ${position} is a ${entry.type}, not a spend`);
  }
  if (wallet.ledger.some((e) => e.type === 'refund' && e.refundOf === position)) {
    throw new RefundError('ALREADY_REFUNDED', position, `spend at ledger entry ${position} was already refunded`);
  }
  const balance = wallet.balance + entry.amount;
  if (!Number.isSafeInteger(balance)) {
    throw new RangeError('balance would exceed Number.MAX_SAFE_INTEGER');
  }
  wallet.ledger.push({ type: 'refund', amount: entry.amount, balance, memo, refundOf: position });
  wallet.balance = balance;
  return balance;
}

/**
 * @typedef {{ charged: number, spent: number, refunded: number, balance: number }} Summary
 */

/**
 * Totals the wallet's ledger by entry type and reports the current balance.
 * Reads the wallet only; it is never changed.
 * @param {Wallet} wallet
 * @returns {Summary}
 * @throws {RangeError} if a total would exceed Number.MAX_SAFE_INTEGER
 */
export function summary(wallet) {
  const totals = { charged: 0, spent: 0, refunded: 0 };
  const field = { charge: 'charged', spend: 'spent', refund: 'refunded' };
  for (const entry of wallet.ledger) {
    const key = field[entry.type];
    totals[key] += entry.amount;
    assertPoints(totals[key], key);
  }
  return { ...totals, balance: wallet.balance };
}

/** Header row written by ledgerToCsv(). */
const CSV_HEADER = 'index,type,amount,balance,memo,refund_of';

/**
 * Formats one CSV field per RFC 4180: values containing a comma, a double
 * quote, CR or LF are quoted with inner quotes doubled; others are unchanged.
 * `undefined` becomes an empty field.
 * @param {string | number | undefined} value
 * @returns {string}
 */
function csvField(value) {
  const text = value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/**
 * Exports the ledger as RFC 4180 CSV: the header row
 * `index,type,amount,balance,memo,refund_of`, then one row per entry, oldest
 * first, joined with CRLF (no trailing line break). `refund_of` is set only on
 * refund rows; an omitted memo is empty. Reads the wallet only.
 * @param {Wallet} wallet
 * @returns {string}
 */
export function ledgerToCsv(wallet) {
  const rows = wallet.ledger.map((entry, index) =>
    [index, entry.type, entry.amount, entry.balance, entry.memo, entry.refundOf].map(csvField).join(','),
  );
  return [CSV_HEADER, ...rows].join('\r\n');
}
