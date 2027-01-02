import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseColor } from '../src/color.js';
import { NAMED_COLORS } from '../src/named-colors.js';
import { assertClose } from './helpers.js';

// How far a colour may be off: its expected channels are written to six decimals.
const SIX_DECIMALS = 1e-6;
// The same where the input is rounded to six decimals too, which its curve stretches.
const ROUNDED_INPUT = 1e-5;

const SRGB_RED = [0.627404, 0.069097, 0.016391];
// sRGB EOTF of 70/130/180 through the BT.2087 709->2020 matrix, computed by hand.
const STEELBLUE = [0.131697, 0.214693, 0.42941];

const REDS = [
  'red',
  ' RED ',
  '#f00',
  '#ff0000',
  '#FF0000FF',
  '  #f00f  ',
  'rgb(255 0 0)',
  'rgb(255, 0, 0)',
  'rgb(255  0  0)',
  'rgba(100%, 0%, 0%, 1)',
  'hsla(0, 100%, 50%, 1)',
  'RGB(255 0 0 / 100%)',
  'hsl(0 100% 50%)',
  'hsl(360deg, 100%, 50%)',
  'hsla(1turn 100 50 / 1)',
  'hsl(0rad 100% 50%)',
  'hsl(-400grad 100% 50%)',
  'hsl(720 100% 50%)',
  'hwb(0 0% 0%)',
  'hwb(0deg 0 0 / 1)',
  'lab(54.290539 80.804947 69.890961)',
  'lab(54.290539% 64.643958% 55.912769%)',
  'lch(54.290539 106.837196 40.857647)',
  'lch(54.290539% 71.224797% 40.857647deg)',
  'oklab(0.627955 0.224863 0.125846)',
  'oklab(62.7955% 56.2158% 31.4615%)',
  'oklch(62.7955% 0.257683 29.2338)',
  'oklch(62.7955% 64.42075% 29.2338)',
  'oklch(.627955 .257683 29.2338)',
  'color(srgb 1 0 0)',
  'color(srgb 100% 0% 0%)',
  'color(srgb 10e-1 0 0)',
  'color(srgb 1e00 0 0)',
  'color(srgb 1e+0 0 0)',
  'rgb(+255 0 0)',
  'rgb(255\t0\n0)',
  'hsl(+360 100% 50%)',
  'hsl(36e01 100% 50%)',
  'hsl(3600e-1 100% 50%)',
  'color(srgb-linear 1 0 0)',
  'color(display-p3-linear 0.822462 0.033194 0.017083)',
  'color(a98-rgb 0.858592 -0.000266 0.000065)',
  'color(prophoto-rgb 0.702248 0.275721 0.103548)',
  'color(xyz 0.412391 0.212639 0.019331)',
  'color(xyz-d65 0.412391 0.212639 0.019331)',
  'color(xyz-d50 0.436066 0.222493 0.013924)',
];
for (const input of REDS) {
  test(`${JSON.stringify(input)} is sRGB red`, () => {
    assertClose(parseColor(input).rgb, SRGB_RED, ROUNDED_INPUT);
  });
}

test('a mid-tone, written every way, is the same Rec. 2020 colour', () => {
  for (const input of [
    'steelblue',
    '#4682b4',
    'rgb(70 130 180)',
    'hsl(207.2727 44% 49.0196%)',
    'hwb(207.2727 27.451% 29.4118%)',
    'lab(51.986534 -8.361906 -32.832943)',
    'lch(51.986534 33.88102 255.711639)',
    'color(srgb 0.27451 0.509804 0.705882)',
    'color(srgb-linear 0.061246 0.223228 0.456411)',
    'color(display-p3 0.331837 0.504095 0.689212)',
    'color(display-p3-linear 0.090004 0.217851 0.432779)',
    'color(a98-rgb 0.362555 0.505675 0.693282)',
    'color(prophoto-rgb 0.373989 0.424475 0.619463)',
    'color(xyz 0.187454 0.205618 0.461625)',
    'color(xyz-d65 0.187454 0.205618 0.461625)',
    'color(xyz-d50 0.177986 0.201324 0.348447)',
  ]) {
    assertClose(parseColor(input).rgb, STEELBLUE, ROUNDED_INPUT);
  }
});

test('mid-tones and the other primaries land where BT.2087 puts them', () => {
  assertClose(parseColor('#808080').rgb, [0.215861, 0.215861, 0.215861], SIX_DECIMALS);
  assertClose(
    parseColor('color(display-p3 0.5 0.5 0.5)').rgb,
    [0.214041, 0.214041, 0.214041],
    SIX_DECIMALS,
  );
  assertClose(parseColor('#0f0').rgb, [0.329283, 0.91954, 0.088013], SIX_DECIMALS);
  assertClose(parseColor('hsl(120 100% 50%)').rgb, [0.329283, 0.91954, 0.088013], SIX_DECIMALS);
  assertClose(
    parseColor('hsl(2.0944rad 100% 50%)').rgb,
    [0.329283, 0.91954, 0.088013],
    SIX_DECIMALS,
  );
  assertClose(parseColor('hsl(-240 100% 50%)').rgb, [0.329283, 0.91954, 0.088013], SIX_DECIMALS);
  assertClose(
    parseColor('hsl(270 100% 75%)').rgb,
    parseColor('color(srgb 0.75 0.5 1)').rgb,
    SIX_DECIMALS,
  );
  assertClose(parseColor('#00f').rgb, [0.043313, 0.011362, 0.895595], SIX_DECIMALS);
  assertClose(
    parseColor('color(display-p3 0 1 0)').rgb,
    [0.198597, 0.941777, 0.017602],
    SIX_DECIMALS,
  );
});

test('white is 1 and black is 0 in every channel', () => {
  for (const white of [
    '#fff',
    'white',
    'hwb(0 100% 0%)',
    'lab(100 0 0)',
    'oklch(100% 0 0)',
    'oklch(1 0 none)',
    'color(xyz-d65 0.950456 1 1.089058)',
    'color(xyz-d50 0.964296 1 0.825105)',
  ]) {
    assertClose(parseColor(white).rgb, [1, 1, 1], SIX_DECIMALS);
  }
  for (const black of ['#000', 'black', 'hwb(0 0% 100%)', 'lab(0 0 0)', 'color(xyz 0 0 0)']) {
    assertClose(parseColor(black).rgb, [0, 0, 0], SIX_DECIMALS);
  }
});

test('the 148 CSS named colours are read, and only those', () => {
  assert.equal(NAMED_COLORS.size, 148);
  for (const [name, hex] of NAMED_COLORS) {
    assert.match(hex, /^[\da-f]{6}$/, name);
    assert.deepEqual(parseColor(name), parseColor(`#${hex}`), name);
  }
  assert.deepEqual(parseColor('tomato'), parseColor('#ff6347'));
  assert.deepEqual(parseColor(' RebeccaPurple '), parseColor('#663399'));
  assert.deepEqual(parseColor('grey'), parseColor('gray'));
  for (const name of ['transparent', 'currentcolor', 'canvastext', 'AccentColor', 'tomatoes']) {
    assert.equal(parseColor(name), null, name);
  }
  for (const name of ['constructor', '__proto__', 'toString']) {
    assert.equal(parseColor(name), null, name);
  }
});

test('wide-gamut colours keep their saturation', () => {
  assertClose(
    parseColor('color(display-p3 1 0 0)').rgb,
    [0.753833, 0.045744, -0.00121],
    SIX_DECIMALS,
  );
});

test('negative channels mirror positive ones in every curved RGB space', () => {
  for (const space of ['srgb', 'display-p3', 'a98-rgb', 'prophoto-rgb']) {
    for (const value of [0.5, 0.02]) {
      const positive = parseColor(`color(${space} ${value} 0 0)`).rgb;
      const negative = parseColor(`color(${space} -${value} 0 0)`).rgb;
      assertClose(
        negative,
        positive.map((channel) => -channel),
        SIX_DECIMALS,
      );
    }
  }
});

const PAINTED_DIFFERENTLY = [
  'color(rec2020 1 0 0)',
  'color(rec2020 0.5 0.5 0.5)',
  'hwb(0 100.1% 0%)',
  'hwb(0 0% 100.1%)',
  'hwb(0 -0.1% 0%)',
  'hwb(0 0% -0.1%)',
  'hsl(0 100.1% 50%)',
  'hwb(30 -100% -50%)',
  'hwb(120 -50% 30%)',
  'hwb(0 150% 50%)',
  'hwb(0 100% 300%)',
  'hwb(0 50% -50%)',
  'hsl(0 200% 30%)',
  'hsla(0, 300%, 120%, 1)',
  'hsl(30 400% -2%)',
];
for (const input of PAINTED_DIFFERENTLY) {
  test(`${input} is not read, as the browsers paint it differently`, () => {
    assert.equal(parseColor(input), null);
  });
}

test('a percentage means the same in every channel of rgb()', () => {
  assert.deepEqual(parseColor('rgb(20% 40% 60%)'), parseColor('rgb(51 102 153)'));
  assert.deepEqual(parseColor('rgb(20%, 40%, 60%)'), parseColor('rgb(51, 102, 153)'));
});

test('rgb() and hsl() out of range read as the browsers paint them', () => {
  assert.deepEqual(parseColor('rgb(300 -20 0)'), parseColor('rgb(255 0 0)'));
  assert.deepEqual(parseColor('hsl(0 -50% 50%)'), parseColor('color(srgb 0.5 0.5 0.5)'));
  assert.deepEqual(parseColor('hsl(0 100% 150%)'), parseColor('hsl(0 100% 100%)'));
  assert.deepEqual(parseColor('hsl(0 100% -50%)'), parseColor('hsl(0 100% 0%)'));
});

test('hwb() whose whiteness and blackness add up to 100 % or more is grey', () => {
  assert.deepEqual(parseColor('hwb(0 60% 60%)'), parseColor('color(srgb 0.5 0.5 0.5)'));
  assertClose(
    parseColor('hwb(30 70% 50%)').rgb,
    parseColor('color(srgb 0.583333 0.583333 0.583333)').rgb,
    SIX_DECIMALS,
  );
});

test('lab, lch, oklab and oklch clamp lightness and negative chroma, as CSS says', () => {
  assert.deepEqual(parseColor('lab(110% 0 0)'), parseColor('lab(100 0 0)'));
  assert.deepEqual(parseColor('lab(-5 0 0)'), parseColor('lab(0 0 0)'));
  assert.deepEqual(parseColor('lch(110 0 0)'), parseColor('lch(100 0 0)'));
  assert.deepEqual(parseColor('lch(50 -10 30)'), parseColor('lch(50 0 30)'));
  assert.deepEqual(parseColor('oklab(150% 0 0)'), parseColor('oklab(1 0 0)'));
  assert.deepEqual(parseColor('oklch(-1 0 0)'), parseColor('oklch(0 0 0)'));
  assert.deepEqual(parseColor('oklch(50% -0.1 0)'), parseColor('oklch(50% 0 0)'));
});

test('greys and near-blacks follow the curve of their colour space', () => {
  assertClose(parseColor('#0a0a0a').rgb, [0.003035, 0.003035, 0.003035], SIX_DECIMALS);
  assertClose(parseColor('#0c0c0c').rgb, [0.003677, 0.003677, 0.003677], SIX_DECIMALS);
  assert.deepEqual(
    parseColor('color(srgb 0.04045 0 0)'),
    parseColor(`color(srgb-linear ${0.04045 / 12.92} 0 0)`),
  );
  assertClose(
    parseColor('lab(50% 0 0)').rgb,
    parseColor('color(srgb 0.466327 0.466327 0.466327)').rgb,
    SIX_DECIMALS,
  );
  assertClose(
    parseColor('lab(5 0 0)').rgb,
    parseColor('color(xyz-d50 0.0053376 0.0055353 0.0045672)').rgb,
    SIX_DECIMALS,
  );
  // Just below and just above 8 and 1/32, where the curves change piece: worked out by hand.
  for (const [input, xyz] of [
    ['lab(7.5 0 0)', '0.008006473 0.008302923 0.006850781'],
    ['lab(8.5 0 0)', '0.0090852 0.009421592 0.007773799'],
    ['color(prophoto-rgb 0.031 0.031 0.031)', '0.001868323 0.0019375 0.00159864'],
    ['color(prophoto-rgb 0.032 0.032 0.032)', '0.001965532 0.002038309 0.001681818'],
  ]) {
    assertClose(parseColor(input).rgb, parseColor(`color(xyz-d50 ${xyz})`).rgb, SIX_DECIMALS);
  }
  assertClose(
    parseColor('color(prophoto-rgb 0.01 0.02 0.03)').rgb,
    parseColor('color(xyz-d65 0.000767 0.001093 0.002045)').rgb,
    SIX_DECIMALS,
  );
});

test('alpha comes from a slash, a fourth legacy value or the hex digits', () => {
  assert.equal(parseColor('#ff000080').alpha, 128 / 255);
  assert.equal(parseColor('#f008').alpha, 136 / 255);
  assert.equal(parseColor('rgba(255, 0, 0, 0.25)').alpha, 0.25);
  assert.equal(parseColor('oklch(63.7% 0.237 25.331 / 50%)').alpha, 0.5);
  assert.equal(parseColor('lab(50% 0 0 / 50%)').alpha, 0.5);
  assert.equal(parseColor('hwb(30deg 10% 20% / 0.25)').alpha, 0.25);
  assert.equal(parseColor('color(display-p3 1 0 0 / 0.5)').alpha, 0.5);
  assert.equal(parseColor('rgb(0 0 0 / none)').alpha, 0);
  assert.equal(parseColor('rgb(0 0 0)').alpha, 1);
  assert.equal(parseColor('red').alpha, 1);
});

test('alpha is clamped to 0 to 1', () => {
  assert.equal(parseColor('rgb(0 0 0 / 150%)').alpha, 1);
  assert.equal(parseColor('rgb(0 0 0 / -1)').alpha, 0);
});

test('none is zero', () => {
  assertClose(parseColor('oklch(50% none none)').rgb, [0.125, 0.125, 0.125], SIX_DECIMALS);
  assertClose(parseColor('rgb(none 0 0)').rgb, [0, 0, 0], SIX_DECIMALS);
  assert.deepEqual(parseColor('lch(50 30 none)'), parseColor('lch(50 30 0)'));
});

test('every colour of the default Tailwind palette is read', async () => {
  const theme = await readFile(new URL(import.meta.resolve('tailwindcss/theme.css')), 'utf8');
  const colors = [...theme.matchAll(/--color-[\w-]+:\s*([^;]+);/g)].map((match) => match[1]);

  assert.ok(colors.length > 200);
  for (const color of colors) assert.ok(parseColor(color), color);
});

test('a colour the page works out, or anything not a colour, is not read', () => {
  for (const input of [
    'var(--color-red-500)',
    'color-mix(in srgb, rgb(255 0 0), blue)',
    'light-dark(rgb(255 0 0), rgb(0 0 255))',
    'rgb(calc(255) 0 0)',
    'rgb(from red r g b)',
    'jzazbz(0.5 0 0)',
    'color(rec2100-pq 0.5 0.5 0.5)',
    'color(xyz-d60 1 1 1)',
    'color(constructor 1 0 0)',
    'color(display-p3 1 0)',
    'color(display-p3 1 0 x)',
    'color(srgb 1 0 0 0)',
    'rgb(1 2)',
    'rgb(1 2 3 4 5)',
    'rgb(1 2 3 / 4 / 5)',
    'rgb(1 2 3 / x)',
    'rgb(a b c)',
    'hsl(1 2 x)',
    'hsl(1em 2% 3%)',
    'hwb(1 2% x)',
    'lab(1 x 0)',
    'lab(1 2)',
    'lch(1 1 x)',
    'oklab(1 x 0)',
    'oklch(1 1 x)',
    'oklch(1 1)',
    'rgb(1e999 0 0)',
    'hsl(1e999 0% 0%)',
    'rgb(1. 0 0)',
    'rgb(255 0, 0)',
    'rgb(255, 0, 0 / 0.5)',
    'rgba(255, 0, 0, 0.5, 1)',
    'rgb(none, 255, 0)',
    'hsl(none, 100%, 50%)',
    'rgba(255, 0, 0, none)',
    'rgb(255, 50%, 0)',
    'rgb(100%, 0, 0)',
    'rgba(255, 0%, 0, 1)',
    'hsl(0, 100, 50)',
    'hsl(0, 100, 50%)',
    'hsl(0, 100%, 50)',
    'hsla(120, 50, 50, 0.5)',
    'hwb(0, 0%, 0%)',
    'lab(50, 0, 0)',
    'oklch(1, 0, 0)',
    'color(srgb 1, 0, 0)',
    '#12',
    '#12345',
    '#ggg',
    '#ff0g00',
    'rgb 255 0 0',
    'rgb(255 0 0) blue',
    'rgb(255\u00a00 0)',
    'rgb(255\u20280 0)',
    'rgb(255\v0 0)',
    '\ufeffred',
    '\u212ahaki',
    'o\u212alch(70% 0.1 30)',
  ]) {
    assert.equal(parseColor(input), null, input);
  }
});

test('a colour too bright to compute is not read', () => {
  for (const input of [
    'color(srgb 1e300 0 0)',
    'lab(50 1e300 0)',
    'oklab(1 1e200 0)',
    'color(xyz 1.5e308 0 0)',
  ]) {
    assert.equal(parseColor(input), null, input);
  }
});
