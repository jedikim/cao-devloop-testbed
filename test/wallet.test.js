import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWallet, balanceOf, assertPoints, charge } from '../src/wallet.js';

test('a new wallet starts at zero', () => {
  assert.equal(balanceOf(createWallet()), 0);
});

test('a wallet can start with a balance', () => {
  assert.equal(balanceOf(createWallet(50)), 50);
});

test('invalid starting balances are rejected', () => {
  for (const bad of [-1, 1.5, Number.NaN, Infinity, '10', 2 ** 53]) {
    assert.throws(() => createWallet(bad), RangeError);
  }
});

test('assertPoints accepts zero and positive integers', () => {
  assert.doesNotThrow(() => assertPoints(0, 'x'));
  assert.doesNotThrow(() => assertPoints(7, 'x'));
});

/** Snapshot of a wallet's observable state, for "unchanged" checks. */
const snapshot = (wallet) => structuredClone(wallet);

test('a new wallet has an empty ledger, even with a starting balance', () => {
  assert.deepEqual(createWallet().ledger, []);
  assert.deepEqual(createWallet(50).ledger, []);
});

test('charge adds to the balance and returns the new balance', () => {
  const wallet = createWallet(10);
  assert.equal(charge(wallet, 5, 'bonus'), 15);
  assert.equal(balanceOf(wallet), 15);
  assert.equal(charge(wallet, 1), 16);
  assert.equal(balanceOf(wallet), 16);
});

test('charge rejects amounts that are not positive safe integers', () => {
  const wallet = createWallet(10);
  charge(wallet, 3, 'first');
  const before = snapshot(wallet);
  for (const bad of [0, -0, -1, 1.5, Number.NaN, Infinity, -Infinity, '10', null, undefined, 10n, 2 ** 53]) {
    assert.throws(() => charge(wallet, bad, 'bad'), RangeError, String(bad));
    assert.deepEqual(wallet, before);
  }
});

test('charge rejects a resulting balance above MAX_SAFE_INTEGER', () => {
  const wallet = createWallet(Number.MAX_SAFE_INTEGER - 1);
  const before = snapshot(wallet);
  assert.throws(() => charge(wallet, 2), RangeError);
  assert.deepEqual(wallet, before);
  assert.equal(charge(wallet, 1), Number.MAX_SAFE_INTEGER);
});

test('each successful charge records a ledger entry, oldest first', () => {
  const wallet = createWallet(100);
  charge(wallet, 20, 'signup');
  try { charge(wallet, 0, 'ignored'); } catch {}
  charge(wallet, 5);
  assert.deepEqual(wallet.ledger, [
    { type: 'charge', amount: 20, balance: 120, memo: 'signup' },
    { type: 'charge', amount: 5, balance: 125, memo: undefined },
  ]);
});
