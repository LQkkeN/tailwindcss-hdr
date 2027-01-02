import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { checkOutput } from './checks.js';
import { fixture, run } from './harness.js';

const dir = await fixture('vite');
await run(join(dir, 'node_modules/.bin/vite'), ['build', '--logLevel', 'warn'], dir);

const assets = join(dir, 'dist/assets');
const stylesheets = (await readdir(assets)).filter((name) => name.endsWith('.css'));
assert.equal(stylesheets.length, 1, `vite build wrote ${stylesheets.length} stylesheets`);
const css = await readFile(join(assets, stylesheets[0]), 'utf8');
checkOutput('@tailwindcss/vite, with a class-based dark variant', css, { dir, dark: 'class' });
