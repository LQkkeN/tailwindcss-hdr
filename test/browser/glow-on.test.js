import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import {
  AUTO_DARK,
  AUTO_DARK_CLASS,
  CLASS_DARK,
  CLASS_DARK_DESCENDANTS,
  CLASS_DARK_ISLAND,
  CSP,
  LARGE,
  MEDIA_DARK,
  assertMatches,
  closeBrowsers,
  eachCase,
  peak,
  shoot,
  stylesheet,
  ungate,
  useTwins,
} from './helpers.js';

// Headless Chromium maps a glow drawn once to SDR: the brightest pixel gains 113 on emerald-500.
const GLOW_GAIN = 32;

const DARK = { colorScheme: 'dark' };
const sheets = [
  await stylesheet(MEDIA_DARK),
  await stylesheet(CLASS_DARK),
  await stylesheet(CLASS_DARK_DESCENDANTS),
  await stylesheet(CLASS_DARK_ISLAND),
];
const autoDark = [
  { sheet: await stylesheet(AUTO_DARK), context: DARK },
  { sheet: await stylesheet(AUTO_DARK_CLASS), context: { colorScheme: 'light' } },
];
const ENGINES = [
  {
    name: 'Chromium on an HDR screen in dark mode',
    engine: 'hdr10',
    open: (sheet) => sheet,
    shows: ['brighter', 'plain'],
  },
  {
    name: 'WebKit with the gate forced open',
    engine: 'webkit',
    open: ungate,
    // Headless WebKit tone-maps the tile, so no screenshot of it shows the brighter colour.
    shows: ['plain'],
  },
];
const LIMIT = '<style>html { dynamic-range-limit: standard; }</style>';
const large = await stylesheet(LARGE);
// The limit takes away only what exceeds SDR white: doubled sky-400 does, emerald-500 doesn't.
const largeSky = await stylesheet({
  ...LARGE,
  cases: LARGE.cases.map((entry) => ({
    ...entry,
    html: entry.html.replace('emerald-500', 'sky-400'),
  })),
});
after(closeBrowsers);

/**
 * In every engine, also where its screenshots can't show the brighter colour.
 * @param {{ cases: { id: string, glow?: string, pseudo?: string }[] }} sheet
 * @param {() => any} twins
 */
function testGlowIsOn({ cases }, twins) {
  test('the glow is on', async () => {
    const brighter = cases.filter(({ glow }) => glow === 'brighter');
    assert.notEqual(brighter.length, 0);
    for (const { id, pseudo = null } of brighter) {
      const image = await twins().plugin.evaluate(
        ([selector, pseudo]) =>
          getComputedStyle(document.querySelector(selector), pseudo).backgroundImage,
        [`#${id} > *`, pseudo],
      );
      assert.match(image, /^url\("data:image\/png/, id);
    }
  });
}

function assertGlows({ entry, glow, plain }) {
  if (entry.glow === 'plain') return assertMatches(glow, plain);
  const gain = peak(glow) - peak(plain);
  assert.ok(gain > GLOW_GAIN, `its brightest pixel gains ${gain}, not over ${GLOW_GAIN}`);
}

function assertBlocked(messages) {
  assert.ok(
    messages.some(
      (text) => text.includes('data:image/png') && /Content Security Policy|Refused/.test(text),
    ),
    `no CSP report for a tile among ${messages.length} console messages`,
  );
}

for (const sheet of sheets) {
  for (const { name, engine, open, shows } of ENGINES) {
    describe(`${name}${sheet.name}`, () => {
      const twins = useTwins(engine, DARK, open(sheet));
      testGlowIsOn(sheet, twins);
      const shown = sheet.cases.filter(({ glow }) => shows.includes(glow));
      eachCase({ cases: shown }, twins, assertGlows);
    });

    describe(`${name}${sheet.name}, with a CSP that blocks the tile`, () => {
      const twins = useTwins(engine, DARK, open(sheet), { head: CSP });
      test('the CSP blocked the tile', () => assertBlocked(twins().messages));
      eachCase(sheet, twins, ({ glow, plain }) => assertMatches(glow, plain));
    });
  }
}

describe(`Chromium on an HDR screen in dark mode${large.name}`, () => {
  const twins = useTwins('hdr10', DARK, large);
  eachCase(large, twins, assertGlows);
});

describe(`Chromium on an HDR screen in dark mode${large.name}, under dynamic-range-limit`, () => {
  const twins = useTwins('hdr10', DARK, largeSky, { head: LIMIT });
  // Headless has no headroom either, so only a repeated tile, which ignores both, fails here.
  eachCase(largeSky, twins, ({ glow, plain }) => {
    const gain = peak(glow) - peak(plain);
    assert.ok(gain < GLOW_GAIN, `its brightest pixel gains ${gain}: the limit was ignored`);
  });
});

for (const { sheet, context } of autoDark) {
  describe(`Chromium on an HDR screen in dark mode${sheet.name}`, () => {
    const twins = useTwins('hdr10AutoDark', context, sheet);
    test('auto dark mode is on', async () => {
      const tab = await twins().plugin.context().newPage();
      await tab.setContent('<div style="width: 24px; height: 24px; background: #fff"></div>');
      assert.ok(
        peak(await shoot(tab, 'div')) < 3 * 128,
        'a white box with no colour scheme stayed white',
      );
      await tab.close();
    });
    eachCase(sheet, twins, ({ glow, plain }) => {
      const [brightest, plainBrightest] = [peak(glow), peak(plain)];
      assert.ok(brightest - plainBrightest > GLOW_GAIN, `its brightest pixel gains too little`);
      assert.ok(brightest < 2 * plainBrightest, `inverted: ${brightest} against ${plainBrightest}`);
    });
  });
}
