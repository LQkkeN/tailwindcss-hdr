// Each named colour is the hex the browsers give it.
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { NAMED_COLORS } from '../../src/named-colors.js';
import { browser, closeBrowsers } from './helpers.js';

after(closeBrowsers);

for (const engine of ['chromium', 'webkit', 'firefox']) {
  test(`${engine} paints every named colour as its hex`, async () => {
    const page = await (await browser(engine)).newPage();
    /** @type {string[][]} */
    const painted = await page.evaluate(
      (entries) => {
        const element = document.body;
        // What the body shows for a name the browser does not know: no named colour.
        document.documentElement.style.color = '#010203';
        const computed = (color) => {
          element.style.color = '';
          element.style.color = color;
          return getComputedStyle(element).color;
        };
        return entries.map(([name, hex]) => [name, computed(name), computed(`#${hex}`)]);
      },
      [...NAMED_COLORS],
    );
    await page.close();
    assert.equal(painted.length, NAMED_COLORS.size);
    assert.deepEqual(
      painted.filter(([, named, written]) => named !== written),
      [],
    );
  });
}
