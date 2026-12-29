import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = async (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
// Prose read as one line, so a phrase wrapped by Prettier or by hand still matches.
const readProse = async (path) => (await read(path)).replaceAll(/\s+/g, ' ');
const pkg = JSON.parse(await read('package.json'));
const ci = await read('.github/workflows/ci.yml');

// The value a pattern captures, or a failure naming what no longer matches.
function captured(pattern, text, what) {
  return pattern.exec(text)?.[1] ?? assert.fail(`${what} no longer matches ${pattern}`);
}

const NODE = captured(/^>=([\d.]+)$/, pkg.engines.node, 'package.json engines.node');
const TAILWIND = captured(
  /^>=([\d.]+)$/,
  pkg.peerDependencies.tailwindcss,
  'package.json peerDependencies.tailwindcss',
);

// Every `key: [...]` matrix of the CI workflow, as lists of versions.
function matrices(key) {
  return [...ci.matchAll(new RegExp(`^\\s+${key}: \\[(.*)\\]`, 'gm'))].map((match) =>
    match[1].split(',').map((value) => value.trim().replaceAll("'", '')),
  );
}

function oldest(versions) {
  const numbered = versions.filter((version) => version !== 'latest');
  return numbered.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))[0];
}

test('CI runs the oldest Node.js that engines allows', () => {
  assert.deepEqual(matrices('node').map(oldest), [NODE]);
});

test('CI tests the oldest Tailwind CSS the peer dependency allows, and the latest', () => {
  const tailwinds = matrices('tailwind');
  assert.deepEqual(tailwinds.map(oldest), [TAILWIND, TAILWIND], 'the unit and integration jobs');
  for (const versions of tailwinds) assert.ok(versions.includes('latest'));
});

test('the README and CONTRIBUTING name the same oldest Tailwind CSS', async () => {
  for (const path of ['README.md', 'CONTRIBUTING.md']) {
    const named = [...(await readProse(path)).matchAll(/Tailwind(?: CSS)? (\d+\.\d+\.\d+)/g)];
    assert.ok(named.length > 0, `${path} names no Tailwind CSS version`);
    for (const [, version] of named) assert.equal(version, TAILWIND, path);
  }
  const example = captured(
    /TAILWIND_VERSION=(\S+)/,
    await read('CONTRIBUTING.md'),
    'CONTRIBUTING.md',
  );
  assert.equal(example, TAILWIND, 'CONTRIBUTING.md');
});

test('CONTRIBUTING lists the Node.js versions CI runs', async () => {
  const pattern = /the site build on Node(?:\.js)? ((?:[\d.]+(?:, | and ))*[\d.]+)/;
  const nodes = captured(pattern, await readProse('CONTRIBUTING.md'), 'CONTRIBUTING.md');
  assert.deepEqual(nodes.split(/, | and /), matrices('node')[0], 'CONTRIBUTING.md');
});
