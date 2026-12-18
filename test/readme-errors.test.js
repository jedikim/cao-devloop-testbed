import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const README = readFileSync(join(ROOT, 'README.md'), 'utf8');
const TABLE_HEADER = ['Error', 'Thrown by', 'When'];

/**
 * Returns every .js file under `dir`, recursively.
 * @param {string} dir
 * @returns {string[]}
 */
function jsFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return jsFiles(path);
    return entry.name.endsWith('.js') ? [path] : [];
  });
}

/**
 * Imports every .js file under src/ and returns each exported subclass of
 * Error as { name, file }, `file` being the path from the repository root.
 * @returns {Promise<Array<{ name: string, file: string }>>}
 */
async function exportedErrorClasses() {
  const found = [];
  for (const path of jsFiles(join(ROOT, 'src'))) {
    const module = await import(pathToFileURL(path).href);
    for (const [name, value] of Object.entries(module)) {
      if (typeof value === 'function' && value.prototype instanceof Error) {
        found.push({ name, file: relative(ROOT, path).split(sep).join('/') });
      }
    }
  }
  return found;
}

/**
 * Returns the lines of `markdown` with fenced code blocks (``` or ~~~) left out.
 * @param {string} markdown
 * @returns {string[]}
 */
function linesOutsideFences(markdown) {
  const kept = [];
  let fence = null;
  for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (fence === null && marker) {
      fence = marker;
    } else if (fence !== null) {
      if (marker && marker[0] === fence[0] && marker.length >= fence.length && line.trim() === marker) fence = null;
    } else {
      kept.push(line);
    }
  }
  return kept;
}

/**
 * Splits a Markdown table line into trimmed cells.
 * @param {string} line
 * @returns {string[]}
 */
function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

/**
 * Parses the error table of a README: the table under "## Errors", outside
 * fenced code, with the header `| Error | Thrown by | When |` followed by a
 * valid delimiter row. Returns null when there is no such table.
 * @param {string} markdown the README text
 * @returns {Array<{ error: string, thrownBy: string, when: string }> | null}
 */
function parseErrorTable(markdown) {
  const lines = linesOutsideFences(markdown);
  const heading = lines.findIndex((line) => /^## Errors\s*$/.test(line));
  if (heading === -1) return null;
  const end = lines.findIndex((line, i) => i > heading && /^#{1,2} /.test(line));
  const section = lines.slice(heading + 1, end === -1 ? undefined : end);
  for (let i = 0; i + 1 < section.length; i += 1) {
    if (!section[i].trim().startsWith('|')) continue;
    if (cells(section[i]).join('|') !== TABLE_HEADER.join('|')) continue;
    const delimiter = cells(section[i + 1]);
    if (delimiter.length !== TABLE_HEADER.length || !delimiter.every((cell) => /^:?-+:?$/.test(cell))) continue;
    const rows = [];
    for (const line of section.slice(i + 2)) {
      if (!line.trim().startsWith('|')) break;
      const [error = '', thrownBy = '', when = ''] = cells(line);
      rows.push({ error: error.replaceAll('`', '').trim(), thrownBy, when });
    }
    return rows;
  }
  return null;
}

/**
 * Returns the classes that have no row of their own: a row whose whole first
 * cell is the class name and whose "Thrown by" cell names the class's module
 * in backticks. Each row serves at most one class.
 * @param {Array<{ error: string, thrownBy: string }>} rows
 * @param {Array<{ name: string, file: string }>} classes
 * @returns {string[]} `name (file)` for each class without a row
 */
function classesWithoutRow(rows, classes) {
  const used = new Set();
  const missing = [];
  for (const { name, file } of classes) {
    const row = rows.find((r) => !used.has(r) && r.error === name && r.thrownBy.includes(`\`${file}\``));
    if (row) used.add(row);
    else missing.push(`${name} (${file})`);
  }
  return missing;
}

test('the README has an error table', () => {
  const rows = parseErrorTable(README);
  assert.ok(rows, 'README.md has no rendered "Error | Thrown by | When" table under "## Errors"');
  assert.ok(rows.length > 0, 'the error table has no rows');
});

test('every exported error class in src/ has its own row in the README error table', async () => {
  const classes = await exportedErrorClasses();
  assert.ok(classes.length > 0, 'no exported Error subclasses found under src/');
  const rows = parseErrorTable(README) ?? [];
  assert.ok(rows.length > 0, 'no error table rows');
  const missing = classesWithoutRow(rows, classes);
  assert.deepEqual(missing, [], `missing from the README error table: ${missing.join(', ')}`);
});

test('the README error table also lists the built-in TypeError and RangeError', () => {
  const rows = parseErrorTable(README) ?? [];
  for (const name of ['TypeError', 'RangeError']) {
    assert.ok(rows.some((row) => row.error === name), name);
  }
});

/**
 * Returns whether the README error table has a row for `error` whose "Thrown by"
 * cell names `call` in backticks and whose "When" cell has every one of `words`.
 * @param {string} error
 * @param {string} call
 * @param {string[]} words
 * @returns {boolean}
 */
function hasRow(error, call, words) {
  return (parseErrorTable(README) ?? []).some((r) => r.error === error && r.thrownBy.includes(`\`${call}\``)
    && words.every((w) => r.when.includes(w)));
}

test('the README error table has the built-in error rows of both cancel calls', () => {
  const has = hasRow;
  assert.ok(has('TypeError', 'queue.cancel(id)', ['`id` is not a non-empty string']), 'TypeError queue.cancel(id)');
  assert.ok(has('RangeError', 'orders.cancel(number)', ['`number` is not a positive safe integer']), 'RangeError orders.cancel bad number');
  assert.ok(has('RangeError', 'orders.cancel(number)', ['Number.MAX_SAFE_INTEGER', 'nothing changes']), 'RangeError orders.cancel overflow');
});

test('the README describes orders.cancel and the cancelled log kind', () => {
  const text = linesOutsideFences(README).join('\n').replace(/\s+/g, ' ');
  assert.match(text, /`orders\.cancel\(number\)` cancels an order that has not started/);
  assert.match(text, /`orders\.queue` has no `cancel`/);
  assert.match(text, /one `\{ kind, id, attempts \}` entry \([^)]*`cancelled`\)/);
});

test('the README error table has the built-in error rows of coupons and discounts', () => {
  const rows = [
    ['TypeError', 'createRenderOrders(options)', ['`options.coupons` is given but is not an array', 'hole', '`code` is not a non-empty string']],
    ['TypeError', 'orders.place(request)', ['`request.coupon` is given but is not a non-empty string', 'before the price']],
    ['TypeError', 'orders.remainingUses(code)', ['`code` is not a non-empty string']],
    ['RangeError', 'createRenderOrders(options)', ['`percent` is not an integer from 1 to 100', '`uses` are not a positive safe integer', 'given twice']],
    ['RangeError', 'renderPrice(job)', ['`job.discount` is given but is not an integer from 1 to 100']],
    ['UnknownCouponError', 'orders.place(request)', ['no coupon with that code', 'Carries `code`']],
    ['UnknownCouponError', 'orders.remainingUses(code)', ['no coupon with that code']],
    ['CouponUsedUpError', 'orders.place(request)', ['no uses left', 'Carries `code`']],
  ];
  for (const [error, call, words] of rows) assert.ok(hasRow(error, call, words), `${error} ${call}`);
});

test('the README describes coupons with the orders and the discount with the prices', () => {
  const text = linesOutsideFences(README).join('\n').replace(/\s+/g, ' ');
  assert.match(text, /less an optional `discount` \(an integer percent from 1 to 100, rounded up after the cut\), and at least 50 points, also at 100 percent/);
  assert.match(text, /13 seconds of 1080p rush is 59 points, with a discount of 8 it is 55/);
  assert.match(text, /`createRenderOrders\(\{ coupons: \[\{ code, percent, uses \}\] \}\)` gives the desk its own coupons/);
  assert.match(text, /`orders\.place\(\{ \.\.\., coupon \}\)` takes a code/);
  assert.match(text, /a rejected order uses none/);
  assert.match(text, /`orders\.remainingUses\(code\)` reads how many uses a coupon has left/);
  assert.match(text, /The use comes back once when the order is cancelled or finally fails and its spend is refunded/);
  assert.match(text, /at the latest the next time the code is looked up/);
  assert.match(text, /Two desks never share counts/);
  assert.match(text, /`orders\.toCsv\(\)` lists the orders \(`number,price,state,refunded,coupon`, oldest first, the coupon cell empty without one\)/);
});

test('the README error table describes both RefundError codes', () => {
  const row = (parseErrorTable(README) ?? []).find((r) => r.error === 'RefundError');
  assert.ok(row, 'no RefundError row');
  for (const code of ['NOT_A_SPEND', 'ALREADY_REFUNDED']) assert.ok(row.when.includes(code), code);
});

test('the README error table lists what transfer() throws', () => {
  const rows = [
    ['TypeError', 'transfer()', ['`memo`']],
    ['RangeError', 'transfer(from, to, amount, memo)', ['`amount` is not a positive safe integer', 'same wallet', 'Number.MAX_SAFE_INTEGER']],
    ['SpendLimitError', 'transfer()', ['sender']],
    ['InsufficientPointsError', 'transfer()', ['sender']],
  ];
  for (const [error, call, words] of rows) assert.ok(hasRow(error, call, words), `${error} ${call}`);
  const refundRow = (parseErrorTable(README) ?? []).find((r) => r.error === 'RefundError');
  assert.ok(/NOT_A_SPEND.*`transfer-out`.*`transfer-in`/.test(refundRow?.when ?? ''), 'RefundError transfer entries');
});

test('the README describes transfer()', () => {
  const text = linesOutsideFences(README).join('\n').replace(/\s+/g, ' ');
  assert.match(text, /`transfer\(from, to, amount, memo\)` moves `amount` points from the wallet `from` to the wallet `to`/);
  assert.match(text, /records a `transfer-out` entry in the sender's ledger and a `transfer-in` entry in the receiver's/);
  assert.match(text, /returns the two new balances as `\{ from, to \}`/);
  assert.match(text, /It changes both wallets or neither/);
  assert.match(text, /A transfer cannot be refunded: `refund\(\)` refuses a `transfer-out` or `transfer-in` entry/);
  assert.match(text, /Once a wallet's ledger holds a transfer, `summary\(wallet\)` also reports the totals `transferredOut` and `transferredIn` \(one may be 0\); a wallet without transfers has neither key/);
});

test('the README summary() row covers the transfer totals', () => {
  assert.ok(hasRow('RangeError', 'summary(wallet)', ['transferredOut', 'transferredIn']));
});

// Regression cases for the checks themselves, on small README texts.

const CLASSES = [{ name: 'UnknownJobError', file: 'src/render-queue.js' }];

/** Builds a README text whose "## Errors" section holds `table`. */
const readme = (table) => `# x\n\n## Errors\n\nIntro.\n\n${table}\n\n## Checks\n`;

const VALID = [
  '| Error | Thrown by | When |',
  '|---|:--|--:|',
  '| `UnknownJobError` | `fail()` (`src/render-queue.js`) | no such job |',
].join('\n');

test('check: a valid table is parsed and the class is found', () => {
  const rows = parseErrorTable(readme(VALID));
  assert.equal(rows.length, 1);
  assert.deepEqual(classesWithoutRow(rows, CLASSES), []);
  assert.equal(parseErrorTable(readme(VALID).replaceAll('\n', '\r\n')).length, 1);
});

test('check: a table without a delimiter row is not a table', () => {
  const lines = VALID.split('\n');
  assert.equal(parseErrorTable(readme([lines[0], lines[2]].join('\n'))), null);
  assert.equal(parseErrorTable(readme([lines[0], '| x | y | z |', lines[2]].join('\n'))), null);
  assert.equal(parseErrorTable(readme([lines[0], '|---|---|', lines[2]].join('\n'))), null);
});

test('check: a table inside fenced code is not a table', () => {
  assert.equal(parseErrorTable(readme(`\`\`\`md\n${VALID}\n\`\`\``)), null);
  assert.equal(parseErrorTable(readme(`~~~\n${VALID}\n~~~`)), null);
  assert.equal(parseErrorTable(`# x\n\n\`\`\`\n## Errors\n\n${VALID}\n\`\`\`\n`), null);
});

test('check: the whole first cell must be the class name', () => {
  for (const cell of ['`UnknownJobError$V2`', '`UnknownJobErrorV2`', '`UnknownJobError` (old)', 'Unknown']) {
    const rows = parseErrorTable(readme(VALID.replace('`UnknownJobError`', cell)));
    assert.deepEqual(classesWithoutRow(rows, CLASSES), ['UnknownJobError (src/render-queue.js)'], cell);
  }
});

test('check: two classes of the same name in different files need a row each', () => {
  const classes = [...CLASSES, { name: 'UnknownJobError', file: 'src/jobs/legacy.js' }];
  assert.deepEqual(
    classesWithoutRow(parseErrorTable(readme(VALID)), classes),
    ['UnknownJobError (src/jobs/legacy.js)'],
  );
  const both = `${VALID}\n| \`UnknownJobError\` | \`load()\` (\`src/jobs/legacy.js\`) | no such job |`;
  assert.deepEqual(classesWithoutRow(parseErrorTable(readme(both)), classes), []);
  const shared = VALID.replace('(`src/render-queue.js`)', '(`src/render-queue.js`, `src/jobs/legacy.js`)');
  assert.equal(classesWithoutRow(parseErrorTable(readme(shared)), classes).length, 1);
});
