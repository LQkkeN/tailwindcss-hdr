import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, before, describe, test } from 'node:test';
import { browser, closeBrowsers, skipOnHdrMac } from './helpers.js';

const page = new URL('../../dist/site/index.html', import.meta.url).href;
const OUTSIDE = 'https://outside.invalid/';
const OFF = 'HDR is switched off: every colour shows plain, as on a screen without HDR.';

// The answers to HDR screen, HDR images in this browser and forced colours off.
const ENGINES = [
  { name: 'Chromium on an HDR screen', engine: 'hdr10', glows: true, checks: 'Yes Yes Yes' },
  { name: 'Chromium', engine: 'chromium', glows: false, checks: 'No Yes Yes' },
  // Playwright's WebKit has dynamic-range-limit on a Mac but not on Linux, as in CI.
  {
    name: 'WebKit',
    engine: 'webkit',
    glows: false,
    checks: process.platform === 'darwin' ? 'No Yes Yes' : 'No No Yes',
  },
  { name: 'Firefox', engine: 'firefox', glows: false, checks: 'No No Yes' },
];

// The first word of each shown answer, so a row showing both or neither fails.
const checks = (tab) =>
  tab.$$eval('.checks dd', (answers) =>
    answers
      .flatMap((answer) => [...answer.children].filter((span) => span.checkVisibility()))
      .map((span) => span.textContent.trim().split(/\W/)[0])
      .join(' '),
  );

// Visible elements still drawing an HDR tile.
const bright = (tab) =>
  tab.$$eval(
    '[class*="bg-hdr-"]',
    (elements) =>
      elements.filter((element) => {
        const style = getComputedStyle(element);
        return element.checkVisibility() && style.backgroundImage.includes('data:image/png');
      }).length,
  );

before(() =>
  execFileSync('npm', ['run', 'site'], {
    cwd: new URL('../../', import.meta.url),
    stdio: 'ignore',
  }),
);
after(closeBrowsers);

// Before any describe: the runner starts registered suites at the first await.
const skips = await Promise.all(ENGINES.map(({ engine, glows }) => !glows && skipOnHdrMac(engine)));

for (const [index, { name, engine, glows, checks: answers }] of ENGINES.entries()) {
  const skip = skips[index];
  describe(name, () => {
    let context;
    before(async () => {
      const running = await browser(engine);
      context = await running.newContext({
        colorScheme: 'dark',
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: 1,
      });
    });
    after(() => context.close());

    test(
      `the page has no console errors, loads only local files and answers ${answers}`,
      { skip },
      async () => {
        /** @type {import('playwright').Page} */
        const tab = await context.newPage();
        /** @type {string[]} */
        const errors = [];
        /** @type {string[]} */
        const requests = [];
        tab.on('console', (message) => {
          if (message.type() === 'error') errors.push(message.text());
        });
        tab.on('pageerror', (error) => errors.push(error.message));
        tab.on('request', (request) => requests.push(request.url()));

        // Before the page loads, each list hears what it is there for, so that empty means none.
        await tab.route(OUTSIDE, async (route) =>
          route.fulfill({ headers: { 'access-control-allow-origin': '*' } }),
        );
        const thrown = tab.waitForEvent('pageerror');
        await tab.evaluate(async (url) => {
          // eslint-disable-next-line no-console -- what the list has to hear
          console.error('logged');
          setTimeout(() => {
            throw new Error('thrown');
          });
          await fetch(url);
        }, OUTSIDE);
        await thrown;
        assert.deepEqual(errors.splice(0), ['logged', 'thrown']);
        assert.deepEqual(requests.splice(0), [OUTSIDE]);

        await tab.goto(page, { waitUntil: 'load' });
        assert.deepEqual(errors, []);
        assert.deepEqual(
          requests.filter((url) => !/^(file|data):/.test(url)),
          [],
        );
        assert.ok(await tab.getByRole('heading', { name: 'This browser and screen' }).isVisible());
        assert.equal(await checks(tab), answers);
        await tab.close();
      },
    );

    test('a Yes answer is the text colour, not green', { skip }, async () => {
      const tab = await context.newPage();
      await tab.goto(page, { waitUntil: 'load' });
      const colours = await tab.$$eval('.checks .yes', (answers) =>
        answers.flatMap((answer) => {
          const icon = getComputedStyle(answer.querySelector('svg'));
          return [getComputedStyle(answer).color, icon.color, icon.fill];
        }),
      );
      const text = await tab.evaluate(() => getComputedStyle(document.body).color);
      assert.equal(colours.length, 9);
      assert.deepEqual(new Set(colours), new Set([text]));
      await tab.close();
    });

    if (!glows) return;

    test('forced colours answer no and keep every colour plain', async () => {
      const tab = await context.newPage();
      await tab.emulateMedia({ forcedColors: 'active' });
      await tab.goto(page, { waitUntil: 'load' });
      assert.equal(await checks(tab), 'Yes Yes No');
      /** @type {string[]} */
      const images = await tab.$$eval('[class*="bg-hdr-"]', (elements) =>
        elements.map((element) => getComputedStyle(element).backgroundImage),
      );
      assert.deepEqual(new Set(images), new Set(['none']));
      await tab.close();
    });

    test('each Good to know row adds to its right-hand dot only what the row names', async () => {
      const tab = await context.newPage();
      await tab.goto(page, { waitUntil: 'load' });
      const rows = await tab.$$eval('.good-to-know tbody tr', (rows) =>
        rows.map((row) =>
          [...row.querySelectorAll('td > span')].map((dot) => {
            const style = getComputedStyle(dot);
            return `${style.filter} ${style.dynamicRangeLimit}`;
          }),
        ),
      );
      assert.deepEqual(rows, [
        ['none no-limit', 'brightness(1.1) no-limit'],
        ['none no-limit', 'none standard'],
      ]);
      await tab.close();
    });

    test('the HDR switch turns every brighter colour plain, shows it, and stays off after a reload', async () => {
      const tab = await context.newPage();
      await tab.goto(page, { waitUntil: 'load' });
      const lit = await bright(tab);
      assert.notEqual(lit, 0);
      assert.equal(lit, await tab.locator('[class*="bg-hdr-"]').count());

      const button = tab.getByRole('button', { name: /HDR/ });
      const track = () =>
        tab.$eval('[data-toggle="glow"] > span', (track) => {
          const style = getComputedStyle(track);
          return `${style.backgroundColor} ${style.justifyContent}`;
        });
      const on = await track();
      await button.click();
      assert.equal(await button.getAttribute('aria-pressed'), 'false');
      assert.notEqual(await track(), on, 'the switch looks the same on and off');
      assert.equal(await bright(tab), 0);
      assert.equal(await tab.getByText(OFF).isVisible(), true);

      await tab.reload({ waitUntil: 'load' });
      assert.equal(await bright(tab), 0);
      await button.click();
      assert.equal(await bright(tab), lit);
      await tab.close();
    });

    test('What 2x means: the level slider swaps the tile and its readout follows', async () => {
      const tab = await context.newPage();
      await tab.goto(page, { waitUntil: 'load' });
      const tile = () =>
        tab.$eval('#room-swatch', (swatch) => getComputedStyle(swatch).backgroundImage);
      const twice = await tile();
      assert.match(twice, /^url\("data:image\/png/);
      await tab.locator('#room-level').fill('3.5');
      assert.notEqual(await tile(), twice);
      assert.equal(await tab.textContent('#room-swatch'), '3,5x');
      assert.equal(
        await tab.textContent('#room-out'),
        '1,81 stops above white, 711 nits in the file',
      );
      await tab.close();
    });
  });
}
