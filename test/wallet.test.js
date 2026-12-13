import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWallet, balanceOf, assertPoints } from '../src/wallet.js';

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
