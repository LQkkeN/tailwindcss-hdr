import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { checkOutput } from './checks.js';
import { fixture, repo, run } from './harness.js';

// npm ships these whatever "files" says.
const ALWAYS_SHIPPED = ['package.json', 'README.md', 'LICENSE'];

const dir = await fixture('cli');
const cli = join(dir, 'node_modules/.bin/tailwindcss');

for (const { flags, output } of [
  { flags: [], output: 'out.css' },
  { flags: ['--minify'], output: 'out.min.css' },
]) {
  await run(cli, ['--input', 'style.css', '--output', output, ...flags], dir);
  const css = await readFile(join(dir, output), 'utf8');
  checkOutput(['@tailwindcss/cli', ...flags].join(' '), css, { dir, dark: 'media' });
}

test('the installed package is src/ and the top-level docs, byte for byte', async () => {
  const installed = join(dir, 'node_modules/tailwindcss-hdr');
  const expected = [...ALWAYS_SHIPPED, 'CHANGELOG.md', ...(await filesIn(repo, 'src'))].sort();
  const contents = await filesIn(installed, '.');
  assert.deepEqual(contents, expected);
  for (const file of contents) {
    const same = (await readFile(join(installed, file))).equals(await readFile(join(repo, file)));
    assert.ok(same, `the installed ${file} differs from the working copy`);
  }
});

// Files under root/path, relative to root; npm never packs .DS_Store.
async function filesIn(root, path) {
  const entries = await readdir(join(root, path), { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
    .sort();
}
