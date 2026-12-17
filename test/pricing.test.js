import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inspect } from 'node:util';
import { renderPrice } from '../src/pricing.js';

const MAX = Number.MAX_SAFE_INTEGER;

test('renderPrice charges 2, 3 and 6 points per second for 720p, 1080p and 4k', () => {
  assert.equal(renderPrice({ seconds: 100, resolution: '720p' }), 200);
  assert.equal(renderPrice({ seconds: 100, resolution: '1080p' }), 300);
  assert.equal(renderPrice({ seconds: 100, resolution: '4k' }), 600);
  assert.equal(renderPrice({ seconds: 100, resolution: '4k', rush: false }), 600);
});

test('rush is 1.5 times, rounded up', () => {
  assert.equal(renderPrice({ seconds: 100, resolution: '720p', rush: true }), 300); // 200 * 1.5, no fraction
  assert.equal(renderPrice({ seconds: 51, resolution: '1080p', rush: true }), 230); // 153 * 1.5 = 229.5
  assert.equal(renderPrice({ seconds: 51, resolution: '1080p' }), 153);
});

test('a price below 50 points becomes 50', () => {
  assert.equal(renderPrice({ seconds: 1, resolution: '720p' }), 50); // 2
  assert.equal(renderPrice({ seconds: 24, resolution: '720p' }), 50); // 48, just below
  assert.equal(renderPrice({ seconds: 25, resolution: '720p' }), 50); // exactly 50
  assert.equal(renderPrice({ seconds: 17, resolution: '1080p' }), 51); // just above
});

test('the minimum is applied after rush', () => {
  // rush lifts 48 over the minimum: 48 * 1.5 = 72
  assert.equal(renderPrice({ seconds: 24, resolution: '720p', rush: true }), 72);
  // rush leaves 30 under it: 30 * 1.5 = 45, then 50
  assert.equal(renderPrice({ seconds: 10, resolution: '1080p', rush: true }), 50);
  // rush lifts 33 to exactly 50 (49.5 rounded up)
  assert.equal(renderPrice({ seconds: 11, resolution: '1080p', rush: true }), 50);
  // rush lifts 34 just over: 51
  assert.equal(renderPrice({ seconds: 17, resolution: '720p', rush: true }), 51);
});

test('renderPrice is exact where floating point would round', () => {
  // 1080p, odd length: 3999999999999999 * 1.5 = 5999999999999998.5, rounded up.
  // As a Number product the .5 is lost above 2 ** 52, so Math.ceil would give ...998.
  assert.notEqual(Math.ceil(3999999999999999 * 1.5), 5999999999999999);
  assert.equal(renderPrice({ seconds: 1333333333333333, resolution: '1080p', rush: true }), 5999999999999999);
  assert.equal(renderPrice({ seconds: (MAX - 1) / 2, resolution: '720p' }), MAX - 1);
  assert.equal(renderPrice({ seconds: 3002399751580330, resolution: '720p', rush: true }), 9007199254740990);
});

test('a price above MAX_SAFE_INTEGER is a RangeError', () => {
  const over = [
    { seconds: (MAX + 1) / 2, resolution: '720p' }, // 2 ** 53
    { seconds: 3002399751580331, resolution: '720p', rush: true }, // MAX + 2
    { seconds: MAX, resolution: '4k' },
  ];
  for (const job of over) {
    assert.throws(() => renderPrice(job), { name: 'RangeError', message: 'price would exceed Number.MAX_SAFE_INTEGER' }, inspect(job));
  }
});

test('renderPrice rejects a job that is not an object with TypeError', () => {
  for (const bad of [undefined, null, 10, '720p', true]) {
    assert.throws(() => renderPrice(bad), { name: 'TypeError', message: 'job must be an object' }, inspect(bad));
  }
});

test('renderPrice rejects seconds that are not a positive safe integer with RangeError', () => {
  for (const bad of [undefined, 0, -0, -1, 1.5, Number.NaN, Infinity, '10', null, 10n, true, MAX + 1]) {
    assert.throws(
      () => renderPrice({ seconds: bad, resolution: '720p' }),
      { name: 'RangeError', message: 'seconds must be a positive safe integer' },
      inspect(bad),
    );
  }
});

test('renderPrice rejects any other resolution with RangeError, including inherited names', () => {
  const bad = [undefined, null, '', '480p', '4K', '1080P', ' 4k', '1080', 1080, 720,
    'toString', 'constructor', '__proto__', 'hasOwnProperty', 'valueOf', 'size', 'get', ['4k'], new String('4k')];
  for (const resolution of bad) {
    assert.throws(
      () => renderPrice({ seconds: 10, resolution }),
      { name: 'RangeError', message: 'resolution must be one of 720p, 1080p, 4k' },
      inspect(resolution),
    );
  }
});

test('renderPrice rejects rush that is neither a boolean nor omitted with TypeError', () => {
  assert.equal(renderPrice({ seconds: 100, resolution: '720p', rush: undefined }), 200);
  for (const bad of [null, 0, 1, 'true', 'false', '', {}, new Boolean(true)]) {
    assert.throws(
      () => renderPrice({ seconds: 100, resolution: '720p', rush: bad }),
      { name: 'TypeError', message: 'rush must be a boolean or omitted' },
      inspect(bad),
    );
  }
});
