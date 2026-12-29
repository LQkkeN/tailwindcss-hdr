import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseColor } from '../src/color.js';
import { NAMED_COLORS } from '../src/named-colors.js';
import { hdrImage } from '../src/tile.js';
import { generate } from './helpers.js';

const SEED = 20261225;
const RUNS = 20_000;

const FUNCTIONS = ['rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch'];
const SPACES = [
  'srgb',
  'srgb-linear',
  'display-p3',
  'display-p3-linear',
  'a98-rgb',
  'prophoto-rgb',
  'xyz',
  'xyz-d50',
  'xyz-d65',
];
const UNREAD_FUNCTIONS = ['var', 'calc', 'color-mix', 'light-dark', 'device-cmyk', 'x', ''];
const UNREAD_SPACES = ['rec2020', 'rec2100-pq', 'xyz-d60', 'constructor', ''];
const NUMBERS = [
  ...['0', '1', '-1', '.5', '1.', '50', '100', '255', '300', '-20', '360', '00'],
  ...['1e3', '1e-3', '1E2', '+.5e+2', '1e300', '-1e300', '1e999', '9'.repeat(400)],
  ...['NaN', 'Infinity', '0x10', '1..2', '--1', '+', '.', 'e', ''],
];
const UNITS = ['', '', '', '%', '%', 'deg', 'rad', 'grad', 'turn', 'px', 'e', '%%'];
const SEPARATORS = [' ', ',', ', ', ' ,', '\t', '\n', '  ', ''];
const SLASHES = [' / ', '/', ', ', ' / / ', ' /'];
const NOISE = ' \t\n()[]{},/%#.+-_e0123456789abcdefnoxyz\\\'"`;:!*  \u{1f600}';

function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

// Colours of every syntax, some broken by a typo, between text that is no colour at all.
function* inputs(seed, runs) {
  const random = seededRandom(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const chance = (share) => random() < share;
  const noise = (length) => Array.from({ length }, () => pick([...NOISE])).join('');
  const ordinary = () => `${Math.floor(random() * 101)}${pick(['', '.5', '%'])}`;
  const token = () =>
    chance(0.1) ? 'none' : chance(0.5) ? ordinary() : pick(NUMBERS) + pick(UNITS);

  const call = () => {
    const name = chance(0.9) ? pick([...FUNCTIONS, 'color']) : pick(UNREAD_FUNCTIONS);
    const space = name === 'color' ? [chance(0.9) ? pick(SPACES) : pick(UNREAD_SPACES)] : [];
    const tokens = Array.from({ length: chance(0.8) ? 3 : Math.floor(random() * 6) }, token);
    const separator = chance(0.6) ? ' ' : pick(SEPARATORS);
    const alpha = chance(0.3) ? pick(SLASHES) + token() : '';
    return `${name}(${[...space, ...tokens].join(separator)}${alpha})`;
  };
  const hex = () => `#${noise(Math.floor(random() * 10)).replace(/[^\w]/g, 'f')}`;
  const named = () => pick([...NAMED_COLORS.keys(), 'transparent', 'currentcolor', 'inherit']);
  const typo = (text) => {
    const at = Math.floor(random() * (text.length + 1));
    return (
      text.slice(0, at) + noise(Math.floor(random() * 3)) + text.slice(at + (chance(0.5) ? 1 : 0))
    );
  };
  const casing = (text) => (chance(0.1) ? text.toUpperCase() : text);
  const padding = () => (chance(0.1) ? pick(SEPARATORS) : '');

  for (let run = 0; run < runs; run++) {
    const roll = random();
    let text = roll < 0.6 ? call() : roll < 0.75 ? hex() : roll < 0.85 ? named() : noise(24);
    if (chance(0.25)) text = typo(text);
    yield padding() + casing(text) + padding();
  }
}

function assertReadOrNull(input) {
  const color = parseColor(input);
  if (color !== null) {
    assert.equal(color.rgb.length, 3);
    assert.ok(color.rgb.every(Number.isFinite), `channels ${color.rgb}`);
    assert.ok(color.alpha >= 0 && color.alpha <= 1, `alpha ${color.alpha}`);
  }

  const tile = hdrImage(input);
  const opaque = color !== null && color.alpha === 1;
  const read = color ? `alpha ${color.alpha}` : 'an unread colour';
  assert.equal(tile !== null, opaque, `${tile ? 'a tile' : 'no tile'} for ${read}`);
  if (tile !== null) {
    const uri = /^url\("(data:image\/png;base64,[A-Za-z0-9+/]+=*)"\)$/.exec(tile)?.[1];
    assert.ok(uri && uri.length < 200, `tile ${tile}`);
  }
  return color;
}

// The colour function or color() space an input is written in, else `hex` or `named`.
function syntaxOf(input) {
  const text = input.trim().toLowerCase();
  const [, name, space] = /^([a-z-]+)\(\s*([a-z0-9-]+)?/.exec(text) ?? [];
  if (name === 'color') return `color(${space})`;
  return name ?? (text.startsWith('#') ? 'hex' : 'named');
}

// CPU time, so a busy machine pausing the process cannot fail a bound.
async function cpuMilliseconds(work) {
  const before = process.cpuUsage();
  const result = await work();
  const { user, system } = process.cpuUsage(before);
  return { ms: (user + system) / 1000, result };
}

test('any text is read as finite channels or not at all, never throws, and only an opaque colour gets a tile under 200 bytes', () => {
  const read = new Set();
  let unread = 0;
  for (const input of inputs(SEED, RUNS)) {
    try {
      if (assertReadOrNull(input)) read.add(syntaxOf(input));
      else unread++;
    } catch (error) {
      assert.fail(`seed ${SEED}, input ${JSON.stringify(input)}: ${error.message}`);
    }
  }

  // Else the inputs never reach the syntaxes the parser reads.
  const syntaxes = [...FUNCTIONS, ...SPACES.map((space) => `color(${space})`), 'hex', 'named'];
  for (const syntax of syntaxes) assert.ok(read.has(syntax), `no input read as ${syntax}`);
  assert.ok(unread > RUNS / 10, `only ${unread} inputs not read`);
});

test('a long colour takes linear time, in the parser and through the plugin', async () => {
  const n = 50_000;
  for (const input of [
    `rgb(1${' '.repeat(n)}2,3,4)`,
    `rgb(1,${' '.repeat(n)}2 3,4)`,
    `rgb(${' '.repeat(n)})`,
    `rgb(${'1 '.repeat(n)})`,
    `rgb(${','.repeat(n)})`,
    `rgb(${'1'.repeat(n)}x 0 0)`,
    `hsl(${'1'.repeat(n)}x 0 0)`,
    `lab(1e${'1'.repeat(n)} 0 0)`,
    `color(srgb ${'1.'.repeat(n)} 0 0)`,
    `${'a-'.repeat(n)}(`,
    '('.repeat(n),
    `#${'f'.repeat(n)}`,
  ]) {
    const { ms } = await cpuMilliseconds(() => hdrImage(input));
    assert.ok(ms < 100, `${Math.round(ms)} ms for ${JSON.stringify(input.slice(0, 20))}...`);
  }

  // The trailing _x keeps the alias regex from matching, so it backtracks over the whole fallback.
  const candidate = `bg-hdr-[var(--color-red-500,${'_'.repeat(4 * n)}x)_x]`;
  const { ms, result: css } = await cpuMilliseconds(() => generate([candidate]));
  assert.match(
    css,
    /background-image: var\(--tw-hdr-none, revert-rule\)/,
    'the long alias never reached the plugin',
  );
  assert.ok(ms < 1000, `${Math.round(ms)} ms for a theme alias with a long fallback`);
});
