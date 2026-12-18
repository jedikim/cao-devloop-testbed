import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWallet, balanceOf, assertPoints, charge, spend, history, InsufficientPointsError, refund, RefundError, summary, ledgerToCsv, SpendLimitError, DEFAULT_SPEND_LIMIT, transfer } from '../src/wallet.js';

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

test('history of a new wallet is empty', () => {
  assert.deepEqual(history(createWallet()), []);
  assert.deepEqual(history(createWallet(50)), []);
});

test('history lists charges and spends oldest first, without failed ones', () => {
  const wallet = createWallet(10);
  charge(wallet, 5, 'bonus');
  assert.throws(() => charge(wallet, 0, 'bad charge'), RangeError);
  assert.throws(() => charge(wallet, Number.MAX_SAFE_INTEGER, 'overflow'), RangeError);
  spend(wallet, 12, 'gift');
  assert.throws(() => spend(wallet, 4, 'too much'), InsufficientPointsError);
  assert.throws(() => spend(wallet, -1, 'bad spend'), RangeError);
  charge(wallet, 7);
  spend(wallet, 10, 'all');
  assert.deepEqual(history(wallet), [
    { type: 'charge', amount: 5, balance: 15, memo: 'bonus' },
    { type: 'spend', amount: 12, balance: 3, memo: 'gift' },
    { type: 'charge', amount: 7, balance: 10, memo: undefined },
    { type: 'spend', amount: 10, balance: 0, memo: 'all' },
  ]);
});

test('history returns a copy that callers cannot use to change the wallet', () => {
  const wallet = createWallet(10);
  charge(wallet, 5, 'bonus');
  spend(wallet, 3, 'coffee');
  const expected = history(wallet);
  const before = snapshot(wallet);

  const list = history(wallet);
  list.push({ type: 'charge', amount: 1, balance: 1, memo: 'fake' });
  list.splice(0, 1);
  list[0].amount = 999;
  list[0].balance = 999;
  list[0].type = 'charge';
  list[0].memo = 'changed';
  list[0].extra = true;

  const again = history(wallet);
  again[1].amount = 42;
  delete again[0].memo;

  assert.deepEqual(history(wallet), expected);
  assert.deepEqual(wallet, before);
  assert.equal(balanceOf(wallet), 12);
});

const NON_STRING_MEMOS = [
  { tags: ['x'] }, ['x'], 1, 0, Number.NaN, null, true, false,
  () => 'memo', Symbol('memo'), 1n, new String('boxed'),
];

for (const [name, op] of [['charge', charge], ['spend', spend]]) {
  test(`${name} rejects non-string memos with TypeError, wallet unchanged`, () => {
    const wallet = createWallet(10);
    charge(wallet, 2, 'first');
    const before = snapshot(wallet);
    for (const bad of NON_STRING_MEMOS) {
      assert.throws(() => op(wallet, 1, bad), TypeError, typeof bad);
      assert.deepEqual(wallet, before);
    }
  });

  test(`${name} accepts string, empty and omitted memos`, () => {
    const wallet = createWallet(10);
    op(wallet, 1, 'note');
    op(wallet, 1, '');
    op(wallet, 1);
    op(wallet, 1, undefined);
    assert.deepEqual(history(wallet).map((e) => e.memo), ['note', '', undefined, undefined]);
  });
}

test('mutating everything reachable from history() leaves the wallet intact', () => {
  const wallet = createWallet(10);
  charge(wallet, 5, 'bonus');
  spend(wallet, 3, 'coffee');
  charge(wallet, 1);
  const before = structuredClone(wallet);

  const list = history(wallet);
  for (const entry of list) {
    for (const key of Object.keys(entry)) {
      if (entry[key] !== null && typeof entry[key] === 'object') {
        assert.fail(`entry field ${key} is a shared object`);
      }
      entry[key] = 'changed';
    }
    entry.extra = { nested: true };
    delete entry.memo;
  }
  list.reverse();
  list.push({ type: 'charge', amount: 1, balance: 1, memo: 'fake' });
  list.length = 1;

  assert.deepEqual(wallet, before);
  assert.deepEqual(history(wallet), before.ledger);
});

/** A wallet with ledger: 0 charge 5, 1 spend 4, 2 spend 6 (balance 5). */
function walletWithSpends() {
  const wallet = createWallet(10);
  charge(wallet, 5, 'bonus');
  spend(wallet, 4, 'coffee');
  spend(wallet, 6, 'book');
  return wallet;
}

test('refund adds the spend back and records a refund entry naming it', () => {
  const wallet = walletWithSpends();
  assert.equal(refund(wallet, 1, 'cold coffee'), 9);
  assert.equal(balanceOf(wallet), 9);
  assert.equal(refund(wallet, 2), 15);
  assert.deepEqual(history(wallet).slice(3), [
    { type: 'refund', amount: 4, balance: 9, memo: 'cold coffee', refundOf: 1 },
    { type: 'refund', amount: 6, balance: 15, memo: undefined, refundOf: 2 },
  ]);
});

test('refund at index 0 and -0 both name index 0', () => {
  for (const index of [0, -0]) {
    const wallet = createWallet(3);
    spend(wallet, 3);
    assert.equal(refund(wallet, index), 3);
    assert.ok(Object.is(history(wallet)[1].refundOf, 0));
    assert.throws(() => refund(wallet, 0), RefundError);
  }
});

test('refund of an entry that is not a spend throws, wallet unchanged', () => {
  const wallet = walletWithSpends();
  refund(wallet, 1);
  const before = snapshot(wallet);
  for (const index of [0, 3]) { // a charge, then a refund entry
    assert.throws(
      () => refund(wallet, index, 'nope'),
      (err) => {
        assert.ok(err instanceof RefundError);
        assert.equal(err.name, 'RefundError');
        assert.equal(err.code, 'NOT_A_SPEND');
        assert.equal(err.index, index);
        return true;
      },
    );
    assert.deepEqual(wallet, before);
  }
});

test('refund of a transfer-out or transfer-in entry throws RefundError, both wallets unchanged', () => {
  const from = createWallet(20);
  const to = createWallet(7);
  spend(from, 3);
  transfer(from, to, 5, 'gift');
  const before = snapshot({ from, to });
  for (const [wallet, index, type] of [[from, 1, 'transfer-out'], [to, 0, 'transfer-in']]) {
    assert.equal(wallet.ledger[index].type, type);
    assert.throws(
      () => refund(wallet, index, 'nope'),
      (err) => {
        assert.ok(err instanceof RefundError);
        assert.equal(err.code, 'NOT_A_SPEND');
        assert.equal(err.index, index);
        return true;
      },
      type,
    );
    assert.deepEqual({ from, to }, before);
  }
});

test('refund with an out-of-range or non-integer index throws RangeError, wallet unchanged', () => {
  const wallet = walletWithSpends();
  const before = snapshot(wallet);
  for (const bad of [3, 4, -1, 1.5, Number.NaN, Infinity, -Infinity, '1', null, undefined, 1n, [1], 2 ** 53]) {
    assert.throws(() => refund(wallet, bad, 'bad'), RangeError, String(bad));
    assert.deepEqual(wallet, before);
  }
  assert.throws(() => refund(createWallet(), 0), { name: 'RangeError', message: 'ledger is empty' });
});

test('refunding the same spend twice throws, wallet unchanged', () => {
  const wallet = walletWithSpends();
  refund(wallet, 2, 'first');
  charge(wallet, 1);
  const before = snapshot(wallet);
  assert.throws(
    () => refund(wallet, 2, 'second'),
    (err) => {
      assert.ok(err instanceof RefundError);
      assert.equal(err.code, 'ALREADY_REFUNDED');
      assert.equal(err.index, 2);
      return true;
    },
  );
  assert.deepEqual(wallet, before);
  assert.equal(refund(wallet, 1), balanceOf(before) + 4);
});

test('refund rejects non-string memos with TypeError, wallet unchanged', () => {
  const wallet = walletWithSpends();
  const before = snapshot(wallet);
  for (const bad of NON_STRING_MEMOS) {
    assert.throws(() => refund(wallet, 1, bad), TypeError, typeof bad);
    assert.deepEqual(wallet, before);
  }
  assert.equal(refund(wallet, 1, ''), 9);
});

test('refund rejects a resulting balance above MAX_SAFE_INTEGER, wallet unchanged', () => {
  const wallet = createWallet(10);
  spend(wallet, 10);
  charge(wallet, Number.MAX_SAFE_INTEGER - 5);
  const before = snapshot(wallet);
  assert.throws(() => refund(wallet, 0), RangeError);
  assert.deepEqual(wallet, before);
});

test('summary of an empty wallet is all zero except the starting balance', () => {
  assert.deepEqual(summary(createWallet()), { charged: 0, spent: 0, refunded: 0, balance: 0 });
  const wallet = createWallet(50);
  const before = snapshot(wallet);
  assert.deepEqual(summary(wallet), { charged: 0, spent: 0, refunded: 0, balance: 50 });
  assert.deepEqual(wallet, before);
});

test('summary totals charges, spends and refunds without changing the wallet', () => {
  const wallet = createWallet(10);
  charge(wallet, 5, 'bonus');
  charge(wallet, 8);
  spend(wallet, 4, 'coffee');
  spend(wallet, 6, 'book');
  spend(wallet, 2);
  refund(wallet, 3, 'returned book');
  assert.throws(() => spend(wallet, 1000), InsufficientPointsError);
  const before = snapshot(wallet);
  assert.deepEqual(summary(wallet), { charged: 13, spent: 12, refunded: 6, balance: 17 });
  assert.deepEqual(wallet, before);
  summary(wallet).charged = 999;
  assert.deepEqual(summary(wallet), { charged: 13, spent: 12, refunded: 6, balance: 17 });
});

const MAX = Number.MAX_SAFE_INTEGER;

test('summary totals may reach exactly MAX_SAFE_INTEGER', () => {
  const charged = createWallet();
  charge(charged, MAX);
  assert.deepEqual(summary(charged), { charged: MAX, spent: 0, refunded: 0, balance: MAX });

  const spentAndRefunded = createWallet(MAX, { spendLimit: MAX });
  spend(spentAndRefunded, MAX);
  refund(spentAndRefunded, 0);
  assert.deepEqual(summary(spentAndRefunded), { charged: 0, spent: MAX, refunded: MAX, balance: MAX });
});

test('summary throws RangeError when a total would pass MAX_SAFE_INTEGER, wallet unchanged', () => {
  const chargedOver = createWallet();
  charge(chargedOver, MAX);
  spend(chargedOver, 2);
  charge(chargedOver, 2);

  const spentOver = createWallet(MAX, { spendLimit: MAX });
  spend(spentOver, MAX);
  charge(spentOver, 1);
  spend(spentOver, 1);

  // refunded never exceeds spent (each spend is refunded at most once), so
  // spent always overflows first and covers the refunded case.
  for (const [wallet, key] of [[chargedOver, 'charged'], [spentOver, 'spent']]) {
    const before = snapshot(wallet);
    assert.throws(() => summary(wallet), { name: 'RangeError', message: new RegExp(`^${key} `) }, key);
    assert.deepEqual(wallet, before);
  }
});

test('summary of a wallet with transfers in both directions reports both transfer totals', () => {
  const wallet = createWallet(40);
  const other = createWallet(100);
  charge(wallet, 9);
  spend(wallet, 4);
  refund(wallet, 1);
  transfer(wallet, other, 6);
  transfer(other, wallet, 11);
  transfer(wallet, other, 2);
  const before = snapshot(wallet);
  assert.deepEqual(summary(wallet), {
    charged: 9, spent: 4, refunded: 4, transferredOut: 8, transferredIn: 11, balance: 52,
  });
  assert.deepEqual(wallet, before);
  assert.deepEqual(summary(other), {
    charged: 0, spent: 0, refunded: 0, transferredOut: 11, transferredIn: 8, balance: 97,
  });
});

test('summary of a wallet with transfers in one direction reports the other as 0', () => {
  const from = createWallet(30);
  const to = createWallet(5);
  transfer(from, to, 12);
  transfer(from, to, 3);
  assert.deepEqual(summary(from), {
    charged: 0, spent: 0, refunded: 0, transferredOut: 15, transferredIn: 0, balance: 15,
  });
  assert.deepEqual(summary(to), {
    charged: 0, spent: 0, refunded: 0, transferredOut: 0, transferredIn: 15, balance: 20,
  });
});

test('summary throws RangeError when a transfer total would pass MAX_SAFE_INTEGER, wallet unchanged', () => {
  const outOver = createWallet(MAX, { spendLimit: MAX });
  transfer(outOver, createWallet(), MAX);
  charge(outOver, 1);
  transfer(outOver, createWallet(), 1);

  const inOver = createWallet();
  transfer(createWallet(MAX, { spendLimit: MAX }), inOver, MAX);
  spend(inOver, 2);
  transfer(createWallet(2), inOver, 2);

  for (const [wallet, key] of [[outOver, 'transferredOut'], [inOver, 'transferredIn']]) {
    const before = snapshot(wallet);
    assert.throws(() => summary(wallet), { name: 'RangeError', message: new RegExp(`^${key} `) }, key);
    assert.deepEqual(wallet, before);
  }
});

const CSV_HEADER = 'index,type,amount,balance,memo,refund_of';

test('ledgerToCsv of an empty ledger is the header row only', () => {
  assert.equal(ledgerToCsv(createWallet()), CSV_HEADER);
  assert.equal(ledgerToCsv(createWallet(50)), CSV_HEADER);
});

test('ledgerToCsv writes one CRLF-joined row per entry, oldest first', () => {
  const wallet = createWallet(10);
  charge(wallet, 5, 'bonus');
  spend(wallet, 4);
  spend(wallet, 6, '');
  refund(wallet, 1, 'returned');
  assert.throws(() => spend(wallet, 1000), InsufficientPointsError);
  assert.equal(ledgerToCsv(wallet), [
    CSV_HEADER,
    '0,charge,5,15,bonus,',
    '1,spend,4,11,,',
    '2,spend,6,5,,',
    '3,refund,4,9,returned,1',
  ].join('\r\n'));
});

test('ledgerToCsv writes refund_of 0 for a refund of the first entry', () => {
  const wallet = createWallet(3);
  spend(wallet, 3, 'x');
  refund(wallet, 0);
  assert.equal(ledgerToCsv(wallet), `${CSV_HEADER}\r\n0,spend,3,0,x,\r\n1,refund,3,3,,0`);
});

test('ledgerToCsv writes transfer-out and transfer-in rows with an empty refund_of', () => {
  const from = createWallet(20);
  const to = createWallet(7);
  charge(from, 4);
  transfer(from, to, 9, 'gift');
  transfer(to, from, 3);
  assert.equal(ledgerToCsv(from), [
    CSV_HEADER,
    '0,charge,4,24,,',
    '1,transfer-out,9,15,gift,',
    '2,transfer-in,3,18,,',
  ].join('\r\n'));
  assert.equal(ledgerToCsv(to), `${CSV_HEADER}\r\n0,transfer-in,9,16,gift,\r\n1,transfer-out,3,13,,`);
});

test('ledgerToCsv quotes memos with comma, quote, CR or LF and doubles quotes', () => {
  const cases = [
    ['a,b', '"a,b"'],
    ['say "hi"', '"say ""hi"""'],
    ['"', '""""'],
    ['line1\rline2', '"line1\rline2"'],
    ['line1\nline2', '"line1\nline2"'],
    ['a\r\nb', '"a\r\nb"'],
    ["it's plain; =1+1 \t ok", "it's plain; =1+1 \t ok"],
    [' padded ', ' padded '],
    ['=SUM(A1)', '=SUM(A1)'],
    ['+1', '+1'],
    ['-1', '-1'],
    ['@cmd', '@cmd'],
  ];
  for (const [memo, field] of cases) {
    const wallet = createWallet();
    charge(wallet, 1, memo);
    assert.equal(ledgerToCsv(wallet), `${CSV_HEADER}\r\n0,charge,1,1,${field},`, JSON.stringify(memo));
  }
});

test('ledgerToCsv does not change the wallet', () => {
  const wallet = createWallet(10);
  charge(wallet, 5, 'a,"b"');
  spend(wallet, 3);
  refund(wallet, 1, 'back');
  const before = snapshot(wallet);
  const csv = ledgerToCsv(wallet);
  assert.deepEqual(wallet, before);
  assert.equal(ledgerToCsv(wallet), csv);
});

test('a wallet can be created with a spend limit', () => {
  const wallet = createWallet(100, { spendLimit: 30 });
  assert.equal(wallet.spendLimit, 30);
  assert.equal(balanceOf(wallet), 100);
  assert.deepEqual(wallet.ledger, []);
  assert.equal(createWallet(0, { spendLimit: 0 }).spendLimit, 0);
});

test('the default spend limit is 10000 points', () => {
  assert.equal(DEFAULT_SPEND_LIMIT, 10000);
});

test('a wallet created without a limit uses the default limit', () => {
  const wallets = [
    createWallet(), createWallet(50), createWallet(50, {}), createWallet(50, undefined),
    createWallet(50, { spendLimit: undefined }),
  ];
  for (const wallet of wallets) {
    assert.equal(wallet.spendLimit, DEFAULT_SPEND_LIMIT);
  }
});

test('without its own limit, a spend above 10000 throws SpendLimitError, wallet unchanged', () => {
  const wallet = createWallet(50000);
  spend(wallet, 1, 'first');
  const before = snapshot(wallet);
  assert.throws(
    () => spend(wallet, 10001, 'too much'),
    (err) => {
      assert.ok(err instanceof SpendLimitError);
      assert.equal(err.limit, 10000);
      assert.equal(err.requested, 10001);
      return true;
    },
  );
  assert.deepEqual(wallet, before);
  assert.throws(() => spend(createWallet(), 10001), SpendLimitError);
});

test('without its own limit, a spend of exactly 10000 is allowed', () => {
  const wallet = createWallet(10000);
  assert.equal(spend(wallet, 10000, 'all'), 0);
  assert.deepEqual(history(wallet), [{ type: 'spend', amount: 10000, balance: 0, memo: 'all' }]);
});

test('a wallet keeps its own limit, below or above the default', () => {
  const below = createWallet(50000, { spendLimit: 500 });
  assert.equal(below.spendLimit, 500);
  assert.throws(() => spend(below, 501), { name: 'SpendLimitError', limit: 500, requested: 501 });
  assert.equal(spend(below, 500), 49500);

  const above = createWallet(50000, { spendLimit: 20000 });
  assert.equal(above.spendLimit, 20000);
  assert.equal(spend(above, 20000), 30000);
  assert.throws(() => spend(above, 20001), { name: 'SpendLimitError', limit: 20000, requested: 20001 });

  const max = createWallet(Number.MAX_SAFE_INTEGER, { spendLimit: Number.MAX_SAFE_INTEGER });
  assert.equal(spend(max, Number.MAX_SAFE_INTEGER), 0);
});

test('charge, refund, summary and ledgerToCsv are unaffected by the spend limit', () => {
  for (const options of [undefined, { spendLimit: 0 }, { spendLimit: 100 }, { spendLimit: 50000 }]) {
    const wallet = createWallet(0, options);
    const label = JSON.stringify(options);
    // charges above any limit are allowed
    assert.equal(charge(wallet, 60000, 'top-up'), 60000, label);
    if (wallet.spendLimit >= 100) {
      spend(wallet, 100, 'coffee');
      // a refund is not a spend: it is never checked against the limit
      assert.equal(refund(wallet, 1, 'back'), 60000, label);
      assert.deepEqual(summary(wallet), { charged: 60000, spent: 100, refunded: 100, balance: 60000 }, label);
      assert.equal(ledgerToCsv(wallet), [
        CSV_HEADER,
        '0,charge,60000,60000,top-up,',
        '1,spend,100,59900,coffee,',
        '2,refund,100,60000,back,1',
      ].join('\r\n'), label);
    } else {
      assert.deepEqual(summary(wallet), { charged: 60000, spent: 0, refunded: 0, balance: 60000 }, label);
      assert.equal(ledgerToCsv(wallet), `${CSV_HEADER}\r\n0,charge,60000,60000,top-up,`, label);
    }
  }
});

test('a refund of a spend above the default limit is allowed', () => {
  const wallet = createWallet(50000, { spendLimit: 30000 });
  spend(wallet, 25000);
  assert.equal(refund(wallet, 0), 50000);
  assert.deepEqual(summary(wallet), { charged: 0, spent: 25000, refunded: 25000, balance: 50000 });
});

test('invalid spend limits and options are rejected', () => {
  for (const bad of [-1, 1.5, Number.NaN, Infinity, '10', null, 10n, 2 ** 53]) {
    assert.throws(() => createWallet(10, { spendLimit: bad }), RangeError, String(bad));
  }
  for (const bad of [null, 5, '5', true]) {
    assert.throws(() => createWallet(10, bad), TypeError, String(bad));
  }
});

test('spend above the limit throws SpendLimitError, wallet unchanged', () => {
  const wallet = createWallet(100, { spendLimit: 30 });
  spend(wallet, 10, 'first');
  const before = snapshot(wallet);
  assert.throws(
    () => spend(wallet, 31, 'too much'),
    (err) => {
      assert.ok(err instanceof SpendLimitError);
      assert.ok(err instanceof Error);
      assert.equal(err.name, 'SpendLimitError');
      assert.equal(err.limit, 30);
      assert.equal(err.requested, 31);
      return true;
    },
  );
  assert.deepEqual(wallet, before);
});

test('the spend limit is checked before the balance', () => {
  const wallet = createWallet(5, { spendLimit: 10 });
  const before = snapshot(wallet);
  assert.throws(() => spend(wallet, 11), SpendLimitError);
  assert.throws(() => spend(wallet, 6), InsufficientPointsError);
  assert.deepEqual(wallet, before);
});

test('a spend of exactly the limit is allowed', () => {
  const wallet = createWallet(100, { spendLimit: 30 });
  assert.equal(spend(wallet, 30, 'max'), 70);
  assert.equal(spend(wallet, 30), 40);
  assert.deepEqual(history(wallet), [
    { type: 'spend', amount: 30, balance: 70, memo: 'max' },
    { type: 'spend', amount: 30, balance: 40, memo: undefined },
  ]);
});

test('a spend limit of 0 blocks every spend', () => {
  const wallet = createWallet(10, { spendLimit: 0 });
  assert.throws(() => spend(wallet, 1), SpendLimitError);
  assert.equal(balanceOf(wallet), 10);
});

/**
 * A sender (balance 25, limit 30) and a receiver (balance 19), each with one
 * transfer entry already in its ledger.
 */
function senderAndReceiver() {
  const from = createWallet(35, { spendLimit: 30 });
  const to = createWallet(4);
  transfer(from, to, 10, 'first');
  charge(to, 5);
  return { from, to };
}

test('transfer moves the amount, returns both new balances and records an entry on each wallet', () => {
  const from = createWallet(50);
  const to = createWallet(7);
  charge(from, 3, 'top-up');
  assert.deepEqual(transfer(from, to, 20, 'rent'), { from: 33, to: 27 });
  assert.deepEqual(transfer(from, to, 4), { from: 29, to: 31 });
  assert.equal(balanceOf(from), 29);
  assert.equal(balanceOf(to), 31);
  assert.deepEqual(history(from), [
    { type: 'charge', amount: 3, balance: 53, memo: 'top-up' },
    { type: 'transfer-out', amount: 20, balance: 33, memo: 'rent' },
    { type: 'transfer-out', amount: 4, balance: 29, memo: undefined },
  ]);
  assert.deepEqual(history(to), [
    { type: 'transfer-in', amount: 20, balance: 27, memo: 'rent' },
    { type: 'transfer-in', amount: 4, balance: 31, memo: undefined },
  ]);
});

test('a transfer may take exactly the balance or the limit and fill the receiver to MAX_SAFE_INTEGER', () => {
  const to = createWallet(MAX - 70, { spendLimit: 0 });
  const exactBalance = createWallet(25);
  assert.deepEqual(transfer(exactBalance, to, 25), { from: 0, to: MAX - 45 });
  const exactLimit = createWallet(100, { spendLimit: 45 });
  assert.deepEqual(transfer(exactLimit, to, 45, 'fill'), { from: 55, to: MAX });
  assert.deepEqual(history(to), [
    { type: 'transfer-in', amount: 25, balance: MAX - 45, memo: undefined },
    { type: 'transfer-in', amount: 45, balance: MAX, memo: 'fill' },
  ]);
});

test('transfer rejects amounts that are not positive safe integers, both wallets unchanged', () => {
  const { from, to } = senderAndReceiver();
  const before = snapshot({ from, to });
  for (const bad of [0, -0, -1, 1.5, Number.NaN, Infinity, -Infinity, '5', null, undefined, 5n, 2 ** 53]) {
    assert.throws(() => transfer(from, to, bad, 'bad'), RangeError, String(bad));
    assert.deepEqual({ from, to }, before);
  }
});

test('transfer rejects non-string memos with TypeError, both wallets unchanged', () => {
  const { from, to } = senderAndReceiver();
  const before = snapshot({ from, to });
  for (const bad of NON_STRING_MEMOS) {
    assert.throws(() => transfer(from, to, 1, bad), TypeError, typeof bad);
    assert.deepEqual({ from, to }, before);
  }
});

test('a transfer to the same wallet throws RangeError after the memo check, wallet unchanged', () => {
  const { from: wallet } = senderAndReceiver();
  const before = snapshot(wallet);
  assert.throws(() => transfer(wallet, wallet, 3, 'self'), RangeError);
  assert.throws(() => transfer(wallet, wallet, 31, 'above limit and balance'), RangeError);
  assert.throws(() => transfer(wallet, wallet, 1, null), TypeError);
  assert.deepEqual(wallet, before);
});

test('a transfer above the sender\'s limit throws SpendLimitError even when the sender has the points, both wallets unchanged', () => {
  const { from, to } = senderAndReceiver();
  charge(from, 10); // balance 35: 31 is above the limit of 30 but within the balance
  const before = snapshot({ from, to });
  assert.throws(
    () => transfer(from, to, 31, 'too much'),
    (err) => err instanceof SpendLimitError && err.limit === 30 && err.requested === 31,
  );
  assert.deepEqual({ from, to }, before);
});

test('a transfer above the sender\'s balance throws InsufficientPointsError, both wallets unchanged', () => {
  const { from, to } = senderAndReceiver();
  const before = snapshot({ from, to });
  assert.throws(
    () => transfer(from, to, 26, 'too much'),
    (err) => err instanceof InsufficientPointsError && err.available === 25 && err.requested === 26,
  );
  assert.deepEqual({ from, to }, before);
});

test('transfer checks the sender\'s limit before its balance', () => {
  const from = createWallet(5, { spendLimit: 10 });
  const to = createWallet(3);
  const before = snapshot({ from, to });
  assert.throws(() => transfer(from, to, 11), SpendLimitError);
  assert.throws(() => transfer(from, to, 6), InsufficientPointsError);
  assert.deepEqual({ from, to }, before);
});

test('a transfer that would take the receiver past MAX_SAFE_INTEGER throws RangeError, both wallets unchanged', () => {
  const { from, to } = senderAndReceiver();
  charge(to, MAX - balanceOf(to) - 4);
  const before = snapshot({ from, to });
  assert.throws(() => transfer(from, to, 5, 'overflow'), RangeError);
  assert.deepEqual({ from, to }, before);
});
