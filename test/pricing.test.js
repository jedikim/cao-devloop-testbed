import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rejectsAll } from './rejects.js';
import { renderPrice } from '../src/pricing.js';

const MAX = Number.MAX_SAFE_INTEGER;

test('rates, rush rounded up, and the minimum of 50 applied after rush', () => {
  const cases = [
    // [seconds, resolution, rush, price, why]
    [100, '720p', undefined, 200, '2 per second'], [100, '1080p', undefined, 300, '3 per second'],
    [100, '4k', false, 600, '6 per second'], [100, '720p', true, 300, 'rush 200 * 1.5, no fraction'],
    [51, '1080p', true, 230, 'rush 153 * 1.5 = 229.5 rounded up'], [1, '720p', undefined, 50, '2 lifted to 50'],
    [24, '720p', undefined, 50, '48, just below'], [25, '720p', undefined, 50, 'exactly 50'],
    [17, '1080p', undefined, 51, 'just above'], [24, '720p', true, 72, 'rush lifts 48 over the minimum'],
    [10, '1080p', true, 50, 'rush leaves 30 * 1.5 = 45 under it'], [11, '1080p', true, 50, 'rush 49.5 rounds up to 50'],
    [17, '720p', true, 51, 'rush lifts 34 just over'],
  ];
  for (const [seconds, resolution, rush, price, why] of cases) {
    assert.equal(renderPrice({ seconds, resolution, rush }), price, why);
  }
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
  rejectsAll([[renderPrice, [
    { seconds: (MAX + 1) / 2, resolution: '720p' }, // 2 ** 53
    { seconds: 3002399751580331, resolution: '720p', rush: true }, // MAX + 2
    { seconds: MAX, resolution: '4k' },
  ], 'RangeError', 'price would exceed Number.MAX_SAFE_INTEGER']]);
});

test('renderPrice rejects invalid input', () => {
  const job = (fields) => () => renderPrice({ seconds: 100, resolution: '720p', ...fields });
  assert.equal(job({ rush: undefined })(), 200);
  rejectsAll([
    [(bad) => renderPrice(bad), [undefined, null, 10, '720p', true], 'TypeError', 'job must be an object'],
    [(bad) => job({ seconds: bad })(), [undefined, 0, -0, -1, 1.5, Number.NaN, Infinity, '10', null, 10n, true, MAX + 1],
      'RangeError', 'seconds must be a positive safe integer'],
    [(bad) => job({ resolution: bad })(), [undefined, null, '', '480p', '4K', '1080P', ' 4k', '1080', 1080, 720, 'toString',
      'constructor', '__proto__', 'hasOwnProperty', 'valueOf', 'size', 'get', ['4k'], new String('4k')],
    'RangeError', 'resolution must be one of 720p, 1080p, 4k'],
    [(bad) => job({ rush: bad })(), [null, 0, 1, 'true', 'false', '', {}, new Boolean(true)],
      'TypeError', 'rush must be a boolean or omitted'],
  ]);
});

test('a discount cuts the rush price, rounded up, before the minimum and the MAX_SAFE_INTEGER check', () => {
  const cases = [
    // [seconds, resolution, rush, discount, price, why]
    [13, '1080p', true, 8, 55, 'rush 58.5 -> 59, then 59 * 0.92 = 54.28 rounded up (discount first would give 54)'],
    [100, '720p', undefined, 25, 150, '200 less 25 percent, no fraction'],
    [101, '720p', false, 1, 200, '202 * 0.99 = 199.98 rounded up'],
    [100, '4k', true, 99, 50, '900 less 99 percent is 9, lifted to 50'],
    [20, '720p', undefined, 10, 50, '40 * 0.9 = 36 lifted to 50 (the minimum is not cut)'],
    [100, '720p', true, 100, 50, '100 percent: 0 lifted to 50'],
    [1, '720p', undefined, 100, 50, '100 percent of the smallest job'],
    [17, '1080p', undefined, 2, 50, '51 * 0.98 = 49.98 rounds up to exactly 50'],
    [26, '1080p', undefined, 35, 51, '78 * 0.65 = 50.7 rounds up to 51'],
  ];
  for (const [seconds, resolution, rush, discount, price, why] of cases) {
    assert.equal(renderPrice({ seconds, resolution, rush, discount }), price, why);
    assert.equal(renderPrice({ seconds, resolution, rush }) >= price, true, why);
  }
  assert.equal(renderPrice({ seconds: 13, resolution: '1080p', rush: true, discount: undefined }), 59);
});

test('a discount is exact for large prices, and the MAX_SAFE_INTEGER check comes after it', () => {
  const ceilCut = (price, discount) => Number((BigInt(price) * BigInt(100 - discount) + 99n) / 100n);
  assert.equal(renderPrice({ seconds: (MAX - 1) / 2, resolution: '720p', discount: 3 }), ceilCut(MAX - 1, 3));
  assert.equal(ceilCut(MAX - 1, 3), 8736983277098761); // 8736983277098760.3 rounded up
  assert.equal(renderPrice({ seconds: 1333333333333333, resolution: '1080p', rush: true, discount: 1 }), ceilCut(5999999999999999, 1));
  assert.equal(renderPrice({ seconds: MAX, resolution: '720p', discount: 60 }), ceilCut(2 * MAX, 60)); // over MAX before the cut
  assert.throws(() => renderPrice({ seconds: MAX, resolution: '720p', discount: 49 }), { name: 'RangeError', message: 'price would exceed Number.MAX_SAFE_INTEGER' });
});

test('renderPrice rejects a discount that is not an integer from 1 to 100', () => {
  rejectsAll([[(discount) => renderPrice({ seconds: 100, resolution: '720p', discount }),
    [0, -0, -1, 101, 1.5, 99.9, Number.NaN, Infinity, '8', null, 8n, true, {}, new Number(8)],
    'RangeError', 'discount must be an integer from 1 to 100']]);
});
