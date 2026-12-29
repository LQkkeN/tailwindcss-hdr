import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { inflateSync } from 'node:zlib';
import { chromium, firefox, webkit } from 'playwright';
import { generate } from '../helpers.js';

// `hdr10` makes headless Chromium report an HDR screen; the others don't, but WebKit on a Mac
// reports the Mac's own screen.
const engines = {
  chromium: () => chromium.launch(),
  hdr10: () => chromium.launch({ args: ['--force-color-profile=hdr10'] }),
  hdr10AutoDark: () =>
    chromium.launch({
      args: ['--force-color-profile=hdr10', '--blink-settings=forceDarkModeEnabled=true'],
    }),
  webkit: () => webkit.launch(),
  firefox: () => firefox.launch(),
};
const launched = {};

export const browser = (engine) => (launched[engine] ??= engines[engine]());

// A reason to skip each test meant for a screen without HDR, when the engine sees this Mac's HDR
// screen; elsewhere, as in CI, such a screen still fails the test. On each test and not on its
// describe(), whose tests the runner would leave out of its count.
export async function skipOnHdrMac(engine) {
  if (process.platform !== 'darwin') return false;
  const tab = await (await browser(engine)).newPage();
  const hdr = await tab.evaluate(() => matchMedia('(dynamic-range: high)').matches);
  await tab.close();
  return hdr && `headless ${engine} shows this Mac's HDR screen; turn HDR off to run it`;
}

export async function closeBrowsers() {
  for (const running of Object.values(launched)) await (await running).close();
}

// Chromium antialiases rounded corners of layered backgrounds a level apart.
const TOLERANCE = 1;

export const CSP = `<meta http-equiv="Content-Security-Policy" content="img-src 'self'">`;

// A gradient, not an SVG: the CSP's img-src would block an SVG mask in both twins alike.
const ICON = 'linear-gradient(135deg, #000 50%, transparent 0)';

// `glow`: `brighter` or `plain`.
export const MEDIA_DARK = {
  name: '',
  variant: '',
  cases: [
    {
      id: 'dots',
      glow: 'brighter',
      html: '<span class="size-2 rounded-full bg-hdr-emerald-500"></span><span class="size-6 rounded-full bg-hdr-emerald-500"></span>',
    },
    {
      id: 'translucent',
      glow: 'plain',
      html: '<span class="size-6 rounded-full bg-hdr-emerald-500/50"></span>',
    },
    {
      id: 'see-through-variant',
      glow: 'plain',
      html: '<span class="size-6 rounded-full bg-hdr-emerald-500 dark:bg-hdr-emerald-500/20"></span>',
    },
    {
      id: 'own-alpha',
      glow: 'plain',
      html: '<span class="size-6 rounded-full bg-hdr-[#10b98180]"></span>',
    },
    {
      id: 'icon',
      glow: 'brighter',
      html: '<span class="size-6 bg-hdr-emerald-500 mask-(--icon) mask-contain mask-center mask-no-repeat"></span>',
    },
  ],
};

export const CLASS_DARK = {
  name: ', with a class-based dark variant',
  variant: '@custom-variant dark (&:where(.dark, .dark *));',
  cases: [
    {
      id: 'dot',
      glow: 'brighter',
      html: '<span class="size-6 rounded-full bg-hdr-emerald-500"></span>',
    },
    {
      id: 'after',
      glow: 'brighter',
      pseudo: '::after',
      html: `<span class="size-6 after:block after:size-6 after:rounded-full after:bg-hdr-emerald-500 after:content-['']"></span>`,
    },
  ],
};

// Here .dark itself is not dark, so every element has to carry dark mode for its pseudo-elements.
export const CLASS_DARK_DESCENDANTS = {
  ...CLASS_DARK,
  name: ', with a class-based dark variant for descendants only',
  variant: '@custom-variant dark (&:is(.dark *));',
};

// A light island inherits neither the dark mode around it nor the image of the element around it,
// which `contents` keeps from painting.
export const CLASS_DARK_ISLAND = {
  name: ', with a light island inside a class-based dark mode',
  variant: '@custom-variant dark (&:where(.dark, .dark *):not(.light, .light *));',
  cases: [
    ...CLASS_DARK.cases,
    {
      id: 'light-island',
      glow: 'plain',
      html: `<span class="contents bg-hdr-emerald-500"><span class="light flex gap-3">${CLASS_DARK.cases.map((c) => c.html).join('')}</span></span>`,
    },
  ],
};

// For glow-off.test.js only: there another background image stays as it is, at its own size.
export const OTHER_IMAGES = {
  name: ', with another background image',
  variant: '@layer components { .stripes { background-image: var(--icon); } }',
  cases: [
    { id: 'dot', html: '<span class="size-6 rounded-full bg-hdr-emerald-500"></span>' },
    {
      id: 'beside',
      html: '<span class="size-8 border-4 border-transparent bg-hdr-emerald-500 bg-(image:--icon)"></span>',
    },
    {
      id: 'under-a-variant',
      html: '<span class="size-8 border-4 border-transparent bg-(image:--icon) max-sm:bg-hdr-emerald-500"></span>',
    },
    {
      id: 'from-a-lower-layer',
      html: '<span class="stripes size-8 border-4 border-transparent bg-hdr-emerald-500"></span>',
    },
    {
      id: 'from-a-lower-layer-see-through',
      html: '<span class="stripes size-8 border-4 border-transparent bg-hdr-emerald-500/50"></span>',
    },
  ],
};

// Larger than the 8x8 tile, so drawn once only because the plugin stretches it.
export const LARGE = {
  name: ', larger than one tile',
  variant: '',
  cases: [
    { id: 'box', glow: 'brighter', html: '<span class="size-8 bg-hdr-emerald-500"></span>' },
    {
      id: 'fractional-bar',
      glow: 'brighter',
      html: '<span class="h-1.5 w-[87.5px] rounded-full bg-hdr-emerald-500"></span>',
    },
    {
      id: 'transparent-border',
      glow: 'brighter',
      html: '<span class="size-8 rounded-md border-4 border-transparent bg-hdr-emerald-500"></span>',
    },
  ],
};

export const AUTO_DARK = {
  name: ', with auto dark mode and the scheme declared',
  variant: '',
  root: 'dark:scheme-only-dark',
  cases: [
    {
      id: 'dark-grey',
      glow: 'brighter',
      html: '<span class="size-6 rounded-full bg-hdr-zinc-800"></span>',
    },
    {
      id: 'light-grey',
      glow: 'brighter',
      html: '<span class="size-6 rounded-full bg-hdr-zinc-400"></span>',
    },
    {
      id: 'pastel',
      glow: 'brighter',
      html: '<span class="size-6 rounded-full bg-hdr-pink-300"></span>',
    },
    {
      id: 'dark-grey-with-a-child',
      glow: 'brighter',
      html: '<span class="flex size-6 rounded-full bg-hdr-zinc-800"><span></span></span>',
    },
  ],
};

// Under a light system, only `only dark` keeps auto dark off a class-based dark theme.
export const AUTO_DARK_CLASS = {
  ...AUTO_DARK,
  name: ', with auto dark mode, a light system, a class-based dark variant and the scheme declared',
  variant: CLASS_DARK.variant,
  root: 'dark dark:scheme-only-dark',
};

const plainTwin = (html) => html.replaceAll('bg-hdr-', 'bg-');

const classesOf = (html) =>
  [...html.matchAll(/class="([^"]*)"/g)].flatMap((match) => match[1].split(/\s+/));

// One stylesheet for both twins, so they differ only in their class attributes.
export async function stylesheet({ name, variant, root = '', cases }) {
  const html = cases.map((c) => c.html).join('');
  const candidates = [...root.split(' '), ...classesOf(html + plainTwin(html))];
  const css = await generate(candidates, {
    css: `@import "tailwindcss/theme.css";\n@import "tailwindcss/preflight.css";\n${variant}`,
    raw: true,
    base: true,
  });
  return { name, root, cases, css };
}

export function ungate(sheet) {
  const css = sheet.css
    .replaceAll('screen and (dynamic-range: high) and (forced-colors: none)', 'all')
    .replaceAll('(dynamic-range-limit: no-limit)', '(display: block)');
  return { ...sheet, css };
}

const PAGE_CSS = `:root { --icon: ${ICON}; }
body { margin: 0; padding: 8px; background: #09090b; }
.case { display: flex; align-items: center; gap: 12px; width: 400px; height: 48px; padding: 0 8px; }`;

// The page's own theme follows the colour scheme, as a theme toggle that starts there would.
function page({ css, root = '', cases }, { plain = false, dark = false, head = '' } = {}) {
  const shown = cases.map(
    ({ id, html }) => `<div class="case" id="${id}">${plain ? plainTwin(html) : html}</div>`,
  );
  return `<!doctype html><html class="${dark ? 'dark' : ''} ${root}"><head><meta charset="utf-8">${head}<style>${css}\n${PAGE_CSS}</style></head><body>${shown.join('\n')}</body></html>`;
}

// Both twins, open for the tests of the describe() that calls it.
export function useTwins(engine, context, sheet, { head = '' } = {}) {
  let twins;
  before(async () => {
    twins = await openTwins(await browser(engine), context, sheet, { head });
  });
  after(() => twins.close());
  return () => twins;
}

async function openTwins(running, context, sheet, { head }) {
  const browserContext = await running.newContext({
    viewport: { width: 440, height: 720 },
    deviceScaleFactor: 1,
    ...context,
  });
  const messages = [];
  const twins = {};
  for (const name of ['plugin', 'plain']) {
    twins[name] = await browserContext.newPage();
    twins[name].on('console', (message) => messages.push(message.text()));
    const dark = context.colorScheme === 'dark';
    await show(twins[name], page(sheet, { plain: name === 'plain', dark, head }));
  }
  return { ...twins, messages, close: () => browserContext.close() };
}

async function show(tab, html) {
  await tab.setContent(html, { waitUntil: 'load' });
  await tab.evaluate(async () => {
    for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame);
  });
}

/**
 * @param {{ cases: any[] }} sheet
 * @param {() => any} twins
 * @param {(shots: any) => void} expect
 * @param {boolean | string} [skip]
 */
export function eachCase({ cases }, twins, expect, skip = false) {
  for (const entry of cases) {
    test(entry.id, { skip }, async () => {
      const selector = `#${entry.id}`;
      await expect({
        entry,
        glow: await shoot(twins().plugin, selector),
        plain: await shoot(twins().plain, selector),
      });
    });
  }
}

export async function shoot(tab, selector) {
  return decode(await tab.locator(selector).screenshot());
}

export function assertMatches(glow, plain) {
  if (glow.width !== plain.width || glow.height !== plain.height) {
    throw new Error('screenshots differ in size');
  }
  let maxDelta = 0;
  for (let y = 0; y < glow.height; y++) {
    for (let x = 0; x < glow.width; x++) {
      maxDelta = Math.max(maxDelta, delta(glow.pixel(x, y), plain.pixel(x, y)));
    }
  }
  assert.ok(maxDelta <= TOLERANCE, `differs from its plain twin by up to ${maxDelta} levels`);
}

export function peak(shot) {
  let brightest = 0;
  for (let y = 0; y < shot.height; y++) {
    for (let x = 0; x < shot.width; x++) {
      const [red, green, blue] = shot.pixel(x, y);
      brightest = Math.max(brightest, red + green + blue);
    }
  }
  return brightest;
}

function delta(a, b) {
  return Math.max(...[0, 1, 2].map((channel) => Math.abs(a[channel] - b[channel])));
}

// Decodes the 8-bit RGB or RGBA PNG a screenshot is.
function decode(png) {
  let header;
  const data = [];
  for (let offset = 8; offset < png.length; offset += 12 + png.readUInt32BE(offset)) {
    const type = png.toString('latin1', offset + 4, offset + 8);
    const chunk = png.subarray(offset + 8, offset + 8 + png.readUInt32BE(offset));
    if (type === 'IHDR') header = chunk;
    if (type === 'IDAT') data.push(chunk);
  }
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  const channels = { 2: 3, 6: 4 }[header[9]];
  if (header[8] !== 8 || header[12] !== 0 || !channels) throw new Error('unexpected PNG format');
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const pixels = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? pixels[y * stride + x - channels] : 0;
      const up = y > 0 ? pixels[(y - 1) * stride + x] : 0;
      const upLeft = x >= channels && y > 0 ? pixels[(y - 1) * stride + x - channels] : 0;
      const predictor = [0, left, up, (left + up) >> 1, paeth(left, up, upLeft)][filter];
      pixels[y * stride + x] = raw[y * (stride + 1) + 1 + x] + predictor;
    }
  }
  const pixel = (x, y) =>
    pixels.subarray((y * width + x) * channels, (y * width + x) * channels + 3);
  return { width, height, pixel };
}

function paeth(left, up, upLeft) {
  const estimate = left + up - upLeft;
  const [a, b, c] = [left, up, upLeft].map((value) => Math.abs(estimate - value));
  return a <= b && a <= c ? left : b <= c ? up : upLeft;
}
