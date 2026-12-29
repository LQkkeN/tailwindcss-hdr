// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hdrImage } from '../src/tile.js';
import { generate } from './helpers.js';

const LENGTH = 50_000;
const LONG_COLORS = [
  `rgb(1${' '.repeat(LENGTH)}2,3,4)`,
  `rgb(1,${' '.repeat(LENGTH)}2 3,4)`,
  `rgb(${' '.repeat(LENGTH)})`,
  `rgb(${'1 '.repeat(LENGTH)})`,
  `rgb(${','.repeat(LENGTH)})`,
  `rgb(${'1'.repeat(LENGTH)}x 0 0)`,
  `hsl(${'1'.repeat(LENGTH)}x 0 0)`,
  `lab(1e${'1'.repeat(LENGTH)} 0 0)`,
  `color(srgb ${'1.'.repeat(LENGTH)} 0 0)`,
  `${'a-'.repeat(LENGTH)}(`,
  '('.repeat(LENGTH),
  `#${'f'.repeat(LENGTH)}`,
];

for (const color of LONG_COLORS) {
  test(`${color.slice(0, 12).trim()}... at ${color.length} characters takes linear time`, () => {
    const start = process.cpuUsage();
    hdrImage(color);
    // A quadratic match over this length takes seconds, a linear one about a millisecond.
    assert.ok(millisecondsSince(start) < 100);
  });
}

test('a theme alias with a long fallback takes linear time', async () => {
  // The trailing _x keeps the alias regex from matching, so it backtracks over the whole fallback.
  const candidate = `bg-hdr-[var(--color-red-500,${'_'.repeat(4 * LENGTH)}x)_x]`;
  const start = process.cpuUsage();
  const css = await generate([candidate]);
  const milliseconds = millisecondsSince(start);
  assert.match(css, /background-image: var\(--tw-hdr-none, revert-rule\)/u);
  assert.ok(milliseconds < 1000);
});

/**
 * CPU time, so a busy machine pausing the process cannot fail a bound.
 * @param {NodeJS.CpuUsage} start
 */
function millisecondsSince(start) {
  const { user, system } = process.cpuUsage(start);
  return (user + system) / 1000;
}
