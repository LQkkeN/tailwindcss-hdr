// @ts-check
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as fc from 'fast-check';
import { parseColor } from '../src/color.js';
import { hdrImage } from '../src/tile.js';

const ALPHA = fc.oneof(number(-1, 2), percentage(-100, 200));
const AMOUNT = fc.oneof(number(-1000, 1000), percentage(-1000, 1000), fc.constant('none'));
const ANGLE = fc.oneof(
  fc
    .tuple(number(-1000, 1000), fc.constantFrom('', 'deg', 'rad', 'grad', 'turn'))
    .map((parts) => parts.join('')),
  fc.constant('none'),
);
const UP_TO_100 = fc.oneof(number(-1000, 100), percentage(-1000, 100));
const FROM_0_TO_100 = fc.oneof(number(0, 100), percentage(0, 100));
const PERCENTAGE = percentage(-1000, 1000);
const NUMBER = number(-1000, 1000);

const NOISE = Array.from(' \t\n()/,%#.+-e019afnorgbxyz\\"\'`;:');
const SPACES = [
  ...['srgb', 'srgb-linear', 'display-p3', 'display-p3-linear', 'a98-rgb', 'prophoto-rgb'],
  ...['xyz', 'xyz-d50', 'xyz-d65'],
];
const SYNTAXES = [
  { opening: 'rgb(', separator: ' ', channels: [AMOUNT, AMOUNT, AMOUNT] },
  { opening: 'rgba(', separator: ', ', channels: [NUMBER, NUMBER, NUMBER] },
  { opening: 'rgb(', separator: ', ', channels: [PERCENTAGE, PERCENTAGE, PERCENTAGE] },
  { opening: 'hsla(', separator: ' ', channels: [ANGLE, UP_TO_100, AMOUNT] },
  { opening: 'hsl(', separator: ', ', channels: [NUMBER, percentage(-1000, 100), PERCENTAGE] },
  { opening: 'hwb(', separator: ' ', channels: [ANGLE, FROM_0_TO_100, FROM_0_TO_100] },
  { opening: 'lab(', separator: ' ', channels: [AMOUNT, AMOUNT, AMOUNT] },
  { opening: 'lch(', separator: ' ', channels: [AMOUNT, AMOUNT, ANGLE] },
  { opening: 'oklab(', separator: ' ', channels: [AMOUNT, AMOUNT, AMOUNT] },
  { opening: 'oklch(', separator: ' ', channels: [AMOUNT, AMOUNT, ANGLE] },
  ...SPACES.map((space) => ({
    opening: `color(${space} `,
    separator: ' ',
    channels: [AMOUNT, AMOUNT, AMOUNT],
  })),
];
// What no channel and no alpha may be.
const BROKEN = [
  ...['', 'x', '%', '1.', '1..2', '--1', '1px', '1%%', '0x10', 'NaN', 'Infinity', '1e999'],
  ...['1 1', '(1)', 'calc(1)', 'var(--a)', '\u00a01', '\u212a'],
];

for (const syntax of SYNTAXES) {
  const name = `${syntax.opening}${syntax.channels.map(() => '_').join(syntax.separator)})`;

  test(`reads every valid ${name}`, async () => {
    await fc.assert(fc.property(colorIn(syntax), assertRead), { numRuns: 500 });
  });

  test(`does not read ${name} with one part broken`, async () => {
    const parts = fc.tuple(...syntax.channels, ALPHA);
    const place = fc.nat({ max: syntax.channels.length });
    await fc.assert(
      fc.property(parts, place, fc.constantFrom(...BROKEN), (valid, index, broken) => {
        const all = valid.with(index, broken);
        const input = write(syntax, all.slice(0, -1), all.slice(-1));
        assert.equal(parseColor(input), null, input);
      }),
      { numRuns: 500 },
    );
  });
}

test('reads hex digits as the rgb() they stand for', async () => {
  const bytes = fc.array(fc.nat({ max: 255 }), { minLength: 3, maxLength: 4 });
  await fc.assert(
    fc.property(bytes, (values) => {
      const hex = values.map((value) => value.toString(16).padStart(2, '0')).join('');
      const [alpha = 255] = values.slice(3);
      const rgb = `rgb(${values.slice(0, 3).join(' ')} / ${alpha / 255})`;
      assert.deepEqual(parseColor(`#${hex}`), parseColor(rgb));
    }),
    { numRuns: 1000 },
  );
});

test('reads any other text as a colour or not at all, and never throws', async () => {
  const noise = fc.string({ unit: fc.constantFrom(...NOISE), maxLength: 24 });
  const color = fc.oneof(...SYNTAXES.map(colorIn), fc.constantFrom('#ff0000', '#f00', 'tomato'));
  const typo = fc
    .tuple(color, fc.nat(), fc.nat({ max: 1 }), noise)
    .map(([text, seed, removed, inserted]) => {
      const at = seed % text.length;
      return text.slice(0, at) + inserted.slice(0, 2) + text.slice(at + removed);
    });
  await fc.assert(
    fc.property(fc.oneof(noise, typo, fc.string({ unit: 'binary' })), (input) => {
      if (parseColor(input) === null) {
        assert.equal(hdrImage(input), null);
      } else {
        assertRead(input);
      }
    }),
    { numRuns: 10_000 },
  );
});

/**
 * @param {number} min
 * @param {number} max
 */
function number(min, max) {
  return fc
    .tuple(fc.double({ min, max, noNaN: true }), fc.constantFrom('', '+'))
    .map(([value, plus]) => (value < 0 ? `${value}` : `${plus}${value}`));
}

/**
 * @param {number} min
 * @param {number} max
 */
function percentage(min, max) {
  return number(min, max).map((value) => `${value}%`);
}

/** @param {(typeof SYNTAXES)[number]} syntax */
function colorIn(syntax) {
  return fc
    .tuple(fc.tuple(...syntax.channels), fc.array(ALPHA, { maxLength: 1 }))
    .map(([channels, alpha]) => write(syntax, channels, alpha));
}

/**
 * @param {{ opening: string, separator: string }} syntax
 * @param {string[]} channels
 * @param {string[]} alpha None, or one.
 */
function write({ opening, separator }, channels, alpha) {
  const beforeAlpha = separator === ' ' ? ' / ' : separator;
  return `${opening}${[channels.join(separator), ...alpha].join(beforeAlpha)})`;
}

/**
 * Three finite channels, an alpha from 0 to 1, and a tile under 200 bytes when it is opaque.
 * @param {string} input
 */
function assertRead(input) {
  const color = parseColor(input);
  assert.ok(color, `${input} is not read`);
  assert.equal(color.rgb.length, 3);
  for (const channel of color.rgb) {
    assert.ok(Number.isFinite(channel), `${input} has the channels ${color.rgb.join(' ')}`);
  }
  assert.ok(color.alpha >= 0 && color.alpha <= 1, `${input} has the alpha ${color.alpha}`);
  const tile = hdrImage(input);
  if (color.alpha < 1) {
    assert.equal(tile, null, `${input} has a tile`);
  } else {
    assert.match(tile ?? 'no tile', /^url\("data:image\/png;base64,[\w+/]{1,170}=*"\)$/u, input);
  }
}
