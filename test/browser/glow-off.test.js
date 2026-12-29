// Wherever the glow is off, every plugin class renders exactly as its plain twin.
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import {
  CLASS_DARK,
  CLASS_DARK_DESCENDANTS,
  LARGE,
  MEDIA_DARK,
  OTHER_IMAGES,
  assertMatches,
  closeBrowsers,
  eachCase,
  skipOnHdrMac,
  stylesheet,
  ungate,
  useTwins,
} from './helpers.js';

const GLOW_OFF = [
  { name: 'Chromium without an HDR screen', engine: 'chromium', context: { colorScheme: 'dark' } },
  {
    name: 'Chromium on an HDR screen in light mode',
    engine: 'hdr10',
    context: { colorScheme: 'light' },
    hdrScreen: true,
  },
  {
    name: 'Chromium on an HDR screen with forced colours',
    engine: 'hdr10',
    context: { colorScheme: 'dark', forcedColors: 'active' },
    hdrScreen: true,
  },
  { name: 'WebKit', engine: 'webkit', context: { colorScheme: 'dark' } },
  { name: 'Firefox', engine: 'firefox', context: { colorScheme: 'dark' } },
];

const sheets = [
  await stylesheet(MEDIA_DARK),
  await stylesheet(CLASS_DARK),
  await stylesheet(CLASS_DARK_DESCENDANTS),
  await stylesheet(OTHER_IMAGES),
  await stylesheet(LARGE),
];
after(closeBrowsers);

// Before any describe: the runner starts registered suites at the first await.
const skips = await Promise.all(
  GLOW_OFF.map(({ engine, hdrScreen }) => !hdrScreen && skipOnHdrMac(engine)),
);

for (const [index, { name, engine, context, hdrScreen = false }] of GLOW_OFF.entries()) {
  const skip = skips[index];
  for (const sheet of sheets) {
    describe(`${name}${sheet.name}`, () => {
      const twins = useTwins(engine, context, sheet);

      test('the screen is what the name says and the glow is off', { skip }, async () => {
        const facts = await twins().plugin.evaluate(
          (selector) => ({
            hdrScreen: matchMedia('(dynamic-range: high)').matches,
            image: getComputedStyle(document.querySelector(selector)).backgroundImage,
          }),
          `#${sheet.cases[0].id} > *`,
        );
        assert.deepEqual(facts, { hdrScreen, image: 'none' });
      });

      eachCase(sheet, twins, ({ glow, plain }) => assertMatches(glow, plain), skip);
    });
  }
}

// Forced open, as WebKit opens the gate only on an HDR screen, which CI lacks.
for (const sheet of sheets) {
  describe(`WebKit with the gate forced open, in light mode${sheet.name}`, () => {
    const twins = useTwins('webkit', { colorScheme: 'light' }, ungate(sheet));
    eachCase(sheet, twins, ({ glow, plain }) => assertMatches(glow, plain));
  });
}
