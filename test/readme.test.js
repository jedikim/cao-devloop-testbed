import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const README = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

/**
 * Returns the code of the only ```js block in README.md that contains `marker`.
 * @param {string} marker
 * @returns {string}
 */
function exampleUsing(marker) {
  const blocks = [...README.matchAll(/^```js\n([\s\S]*?)^```$/gm)]
    .map((match) => match[1])
    .filter((code) => code.includes(marker));
  assert.equal(blocks.length, 1, `README.md must have exactly one example that uses ${marker}`);
  return blocks[0];
}

/**
 * Returns the results the example claims: the text after `// → ` on each
 * console.log line, in order. Every console.log line must carry one.
 * @param {string} code
 * @returns {string[]}
 */
function claimedResults(code) {
  return code.split('\n')
    .filter((line) => line.includes('console.log('))
    .map((line) => {
      const match = line.match(/\/\/ → (.+)$/);
      assert.ok(match, `console.log line has no "// → " result: ${line}`);
      return match[1];
    });
}

/**
 * Runs `code` as an ES module from the repository root and returns its
 * stdout lines.
 * @param {string} code
 * @returns {string[]}
 */
function run(code) {
  const out = execFileSync(process.execPath, ['--input-type=module'], { input: code, cwd: ROOT, encoding: 'utf8' });
  return out.replace(/\n$/, '').split('\n');
}

test('the README render queue example uses every queue function', () => {
  const code = exampleUsing('createRenderQueue');
  for (const name of ['createRenderQueue(', '.add(', '.next(', '.complete(', '.fail(', '.cancel(', '.stats(', '.toCsv(']) {
    assert.ok(code.includes(name), `example does not use ${name}`);
  }
});

test('the README render queue example runs and prints exactly the results it shows', () => {
  const code = exampleUsing('createRenderQueue');
  const claimed = claimedResults(code);
  assert.ok(claimed.length > 0);
  assert.deepEqual(run(code), claimed);
});

test('the README transfer example runs and prints exactly the results it shows', () => {
  const code = exampleUsing('transfer(');
  const claimed = claimedResults(code);
  assert.ok(claimed.length > 0);
  assert.deepEqual(run(code), claimed);
});

test('the README names both modules', () => {
  assert.match(README, /`src\/wallet\.js`/);
  assert.match(README, /`src\/render-queue\.js`/);
});
