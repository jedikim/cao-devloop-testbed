// "Build" for a dependency-free library: syntax-check every source file and
// import the package entry points, so a broken module fails the build.
import { readdirSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const sources = walk('src').filter((p) => ['.js', '.mjs'].includes(extname(p)));
for (const file of sources) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}
for (const file of sources) {
  await import(pathToFileURL(file).href);
}
console.log(`build ok: ${sources.length} source file(s) checked and imported`);
