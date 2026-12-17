import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SRC = join(ROOT, 'src');
const README = readFileSync(join(ROOT, 'README.md'), 'utf8').replace(/\r\n/g, '\n');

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
 * Error as { name, file }.
 * @returns {Promise<Array<{ name: string, file: string }>>}
 */
async function exportedErrorClasses() {
  const found = [];
  for (const file of jsFiles(SRC)) {
    const module = await import(pathToFileURL(file).href);
    for (const [name, value] of Object.entries(module)) {
      if (typeof value === 'function' && value.prototype instanceof Error) {
        found.push({ name, file: relative(ROOT, file) });
      }
    }
  }
  return found;
}

/**
 * Returns the error names in the first column of the README's error table:
 * the table under "## Errors" whose header starts with "| Error |".
 * @returns {string[]}
 */
function errorTableNames() {
  const section = README.split(/^## Errors$/m)[1];
  assert.ok(section !== undefined, 'README.md has no "## Errors" section');
  const body = section.split(/^## /m)[0];
  const lines = body.split('\n');
  const start = lines.findIndex((line) => /^\| *Error *\|/.test(line));
  assert.ok(start !== -1, 'the "## Errors" section has no table with an "Error" column');
  const rows = [];
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith('|')) break;
    const firstCell = line.split('|')[1].replaceAll('`', '').trim();
    rows.push(firstCell.match(/^\w+/)?.[0] ?? '');
  }
  assert.ok(rows.length > 0, 'the error table has no rows');
  return rows;
}

test('every exported error class in src/ has its own row in the README error table', async () => {
  const classes = await exportedErrorClasses();
  assert.ok(classes.length > 0, 'no exported Error subclasses found under src/');
  const names = new Set(errorTableNames());
  const missing = classes.filter(({ name }) => !names.has(name)).map(({ name, file }) => `${name} (${file})`);
  assert.deepEqual(missing, [], `missing from the README error table: ${missing.join(', ')}`);
});

test('the README error table also lists the built-in TypeError and RangeError', () => {
  const names = new Set(errorTableNames());
  for (const name of ['TypeError', 'RangeError']) assert.ok(names.has(name), name);
});

test('the README error table describes both RefundError codes', () => {
  const row = README.split('\n').find((line) => line.startsWith('| `RefundError`'));
  assert.ok(row, 'no RefundError row');
  for (const code of ['NOT_A_SPEND', 'ALREADY_REFUNDED']) assert.ok(row.includes(code), code);
});
