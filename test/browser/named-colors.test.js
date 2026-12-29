// Each named colour is the hex the browsers give it.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { NAMED_COLORS } from '../../src/named-colors.js';
import { browser, closeBrowsers } from './helpers.js';

after(closeBrowsers);

for (const engine of ['chromium', 'webkit', 'firefox']) {
  test(`${engine} paints every named colour as its hex`, async () => {
    const page = await (await browser(engine)).newPage();
    const mismatches = await page.evaluate(
      (entries) => {
        const element = document.body;
        const computed = (color) => {
          element.style.color = '';
          element.style.color = color;
          return getComputedStyle(element).color;
        };
        return entries
          .map(([name, hex]) => [name, computed(name), computed(`#${hex}`)])
          .filter(([, named, written]) => named !== written);
      },
      [...NAMED_COLORS],
    );
    await page.close();
    assert.deepEqual(mismatches, []);
  });
}
