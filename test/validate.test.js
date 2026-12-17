import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWallet, charge, spend, refund } from '../src/wallet.js';
import { createRenderQueue } from '../src/render-queue.js';

// The checks moved to src/validate.js keep the exact errors of the functions that use them.
test('existing functions keep their error types and messages', () => {
  const wallet = createWallet(10);
  spend(wallet, 1);
  const cases = [
    [() => createWallet(0, null), TypeError, 'options must be an object or omitted'],
    [() => charge(wallet, 0), RangeError, 'amount must be a positive safe integer'],
    [() => spend(wallet, 1.5), RangeError, 'amount must be a positive safe integer'],
    [() => charge(wallet, 1, 5), TypeError, 'memo must be a string or omitted'],
    [() => spend(wallet, 1, 5), TypeError, 'memo must be a string or omitted'],
    [() => refund(wallet, 0, 5), TypeError, 'memo must be a string or omitted'],
    [() => createRenderQueue(null), TypeError, 'options must be an object'],
    [() => createRenderQueue({ maxAttempts: 0 }), RangeError, 'maxAttempts must be a positive safe integer'],
    [() => createRenderQueue().add(null), TypeError, 'job must be an object'],
    [() => createRenderQueue().add({ id: '' }), TypeError, 'id must be a non-empty string'],
    [() => createRenderQueue().complete(5), TypeError, 'id must be a non-empty string'],
    [() => createWallet(-1), RangeError, 'initial must be a non-negative safe integer'],
  ];
  for (const [call, type, message] of cases) {
    assert.throws(call, (err) => err.constructor === type && err.message === message, message);
  }
});
