import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWallet, balanceOf, assertPoints, charge, spend, InsufficientPointsError } from '../src/wallet.js';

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

test('spend subtracts from the balance and returns the new balance', () => {
  const wallet = createWallet(10);
  assert.equal(spend(wallet, 3, 'coffee'), 7);
  assert.equal(balanceOf(wallet), 7);
});

test('spending exactly the balance is allowed', () => {
  const wallet = createWallet(10);
  assert.equal(spend(wallet, 10), 0);
  assert.equal(balanceOf(wallet), 0);
});

test('spend rejects amounts that are not positive safe integers', () => {
  const wallet = createWallet(10);
  spend(wallet, 1, 'first');
  const before = snapshot(wallet);
  for (const bad of [0, -0, -1, 1.5, Number.NaN, Infinity, -Infinity, '5', null, undefined, 5n, 2 ** 53]) {
    assert.throws(() => spend(wallet, bad, 'bad'), RangeError, String(bad));
    assert.deepEqual(wallet, before);
  }
});

test('spending more than the balance throws InsufficientPointsError', () => {
  const wallet = createWallet(10);
  charge(wallet, 5, 'top-up');
  const before = snapshot(wallet);
  assert.throws(
    () => spend(wallet, 16, 'too much'),
    (err) => {
      assert.ok(err instanceof InsufficientPointsError);
      assert.ok(err instanceof Error);
      assert.equal(err.name, 'InsufficientPointsError');
      assert.equal(err.available, 15);
      assert.equal(err.requested, 16);
      return true;
    },
  );
  assert.deepEqual(wallet, before);
  assert.throws(() => spend(createWallet(), 1), InsufficientPointsError);
});

test('spends and charges share one ledger, oldest first', () => {
  const wallet = createWallet(10);
  charge(wallet, 5, 'bonus');
  spend(wallet, 12, 'gift');
  try { spend(wallet, 100, 'ignored'); } catch {}
  spend(wallet, 3);
  assert.deepEqual(wallet.ledger, [
    { type: 'charge', amount: 5, balance: 15, memo: 'bonus' },
    { type: 'spend', amount: 12, balance: 3, memo: 'gift' },
    { type: 'spend', amount: 3, balance: 0, memo: undefined },
  ]);
});
