import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { after, before, describe, test } from 'node:test'
import { browser, closeBrowsers, skipOnHdrMac } from './helpers.js'

const page = new URL('../../dist/site/index.html', import.meta.url).href
const NO_HDR = 'No HDR on this screen or in this browser, so both swatches look the same.'

const ENGINES = [
  { name: 'Chromium on an HDR screen', engine: 'hdr10', glows: true },
  { name: 'Chromium', engine: 'chromium', glows: false },
  { name: 'WebKit', engine: 'webkit', glows: false },
  { name: 'Firefox', engine: 'firefox', glows: false },
]

// Elements drawing an HDR tile.
const tiles = (tab) =>
  tab.$$eval(
    '[class*="bg-hdr-"]',
    (elements) =>
      elements.filter((element) => getComputedStyle(element).backgroundImage.includes('data:image'))
        .length,
  )

before(() =>
  execFileSync('npm', ['run', 'site'], {
    cwd: new URL('../../', import.meta.url),
    stdio: 'ignore',
  }),
)
after(closeBrowsers)

// Before any describe: the runner starts registered suites at the first await.
const skips = await Promise.all(ENGINES.map(({ engine, glows }) => !glows && skipOnHdrMac(engine)))

for (const [index, { name, engine, glows }] of ENGINES.entries()) {
  describe(name, { skip: skips[index] }, () => {
    let context
    before(async () => {
      const running = await browser(engine)
      context = await running.newContext({
        colorScheme: 'dark',
        viewport: { width: 1280, height: 800 },
        deviceScaleFactor: 1,
      })
    })
    after(() => context.close())

    test(`the page has no console errors, loads only local files and ${glows ? 'draws' : 'says it has no'} HDR`, async () => {
      const tab = await context.newPage()
      const errors = []
      const requests = []
      tab.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text())
      })
      tab.on('pageerror', (error) => errors.push(error.message))
      tab.on('request', (request) => requests.push(request.url()))
      await tab.goto(page, { waitUntil: 'load' })

      assert.deepEqual(errors, [])
      assert.deepEqual(
        requests.filter((url) => !/^(file|data):/.test(url)),
        [],
      )
      assert.ok(await tab.getByRole('heading', { name: 'What 2x means' }).isVisible())
      assert.equal(await tiles(tab), glows ? 1 : 0)
      assert.equal(await tab.getByText(NO_HDR).isVisible(), !glows)
      await tab.close()
    })

    if (!glows) return

    test('forced colours draw no tile and say there is no HDR', async () => {
      const tab = await context.newPage()
      await tab.emulateMedia({ forcedColors: 'active' })
      await tab.goto(page, { waitUntil: 'load' })
      assert.equal(await tiles(tab), 0)
      assert.equal(await tab.getByText(NO_HDR).isVisible(), true)
      await tab.close()
    })

    test('What 2x means: the level slider swaps the tile, and the calculator and bars follow', async () => {
      const tab = await context.newPage()
      await tab.goto(page, { waitUntil: 'load' })
      const tile = () =>
        tab.$eval('#room-swatch', (swatch) => getComputedStyle(swatch).backgroundImage)
      const twice = await tile()
      assert.match(twice, /^url\("data:image\/png/)
      await tab.locator('#room-level').fill('3.5')
      assert.notEqual(await tile(), twice)
      assert.equal(await tab.textContent('#room-swatch'), '3,5x')
      assert.equal(await tab.textContent('#room-out'), '1,81 stops above white, asks for 711 nits')

      await tab.selectOption('#calc-screen', { label: 'DisplayHDR 400' })
      assert.equal(
        await tab.textContent('#calc-out'),
        'Room for 2x, 1 stop above white, to a 400-nit peak: 2x fits; 3x, 4x and 5x are brought down to the peak.',
      )
      await tab.getByLabel('Whole screen').check()
      assert.match(await tab.textContent('#calc-out'), /^Room for 1,6x/)

      const bars = () =>
        tab.$$eval('.ramp', (ramps) => ramps.map((ramp) => getComputedStyle(ramp).backgroundImage))
      assert.equal(new Set(await bars()).size, 3, 'clipped, scaled and rolled off look alike')
      await tab.locator('#sim-room').fill('5')
      assert.equal(new Set(await bars()).size, 1, '5x sky-400 fits in 5x, yet the bars differ')
      await tab.close()
    })
  })
}
