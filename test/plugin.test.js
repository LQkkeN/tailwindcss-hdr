import assert from 'node:assert/strict';
import { test } from 'node:test';
import hdr from '../src/index.js';
import { hdrImage } from '../src/tile.js';
import { generate, tiles } from './helpers.js';
import { rules } from './integration/css.js';

const THEME = '@theme { --color-red-500: oklch(63.7% 0.237 25.331); }';

const ALIASES = `@theme {
  --color-red-500: oklch(63.7% 0.237 25.331);
  --color-brand: var(--color-red-500);
  --color-brand-alias: var(--color-brand);
  --color-spaced: var( --color-red-500 );
  --color-preferred: var(--color-red-500, #00f);
  --color-fallback: var(--color-missing, oklch(63.7% 0.237 25.331));
  --color-fallback-alias: var(--color-missing, var(--color-red-500));
  --color-ghost: var(--color-missing);
  --color-nbsp: var(\u00a0--color-red-500);
  --color-veil: color-mix(in oklab, var(--color-red-500, #f00) 50%, transparent);
}`;

const LEVELS = [2, 3, 4, 5];
const brightness = (value) => `@plugin "tailwindcss-hdr" { brightness: ${value}; }`;

const outsideTheGate = (css) =>
  css.replace(/\n  @media screen and \(dynamic-range: high\)[\s\S]*\n  \}\n\}$/, '\n}');

test('bg-hdr-* is the plain colour, and the glow on HDR screens in dark mode', async () => {
  assert.equal(
    await generate(['bg-hdr-red-500'], { css: THEME }),
    `.bg-hdr-red-500 {
  background-color: oklch(63.7% 0.237 25.331);
  @media screen and (dynamic-range: high) and (forced-colors: none) {
    @supports (dynamic-range-limit: no-limit) {
      --tw-hdr-image: url(<tile>), var(--tw-hdr-none);
      background-image: var(--tw-hdr-image, revert-rule);
      background-size: var(--tw-hdr-size, revert-rule);
      background-origin: var(--tw-hdr-origin, revert-rule);
    }
  }
}`,
  );
});

test('every element on an HDR screen says whether it is in dark mode', async () => {
  assert.equal(
    await generate([], { base: true }),
    `@layer base {
  @media screen and (dynamic-range: high) and (forced-colors: none) {
    @supports (dynamic-range-limit: no-limit) {
      * {
        --tw-hdr-none: initial;
        --tw-hdr-size: initial;
        --tw-hdr-origin: initial;
        @media (prefers-color-scheme: dark) {
          --tw-hdr-none: none;
          --tw-hdr-size: calc(100% + 1px) calc(100% + 1px);
          --tw-hdr-origin: border-box;
        }
      }
    }
  }
}`,
  );
});

test('bg-hdr-* sets the colour outside the gate and only the glow inside it', async () => {
  const candidates = [
    'bg-hdr-red-500',
    'hover:bg-hdr-red-500',
    '!bg-hdr-red-500',
    'bg-hdr-[#f008]',
  ];
  for (const dark of ['', '@custom-variant dark (&:is(.dark *));']) {
    const found = rules(await generate(candidates, { css: `${THEME}\n${dark}` }));
    assert.equal(found.length, candidates.length * 2);
    for (const { selector, atRules, declarations } of found) {
      const gated = atRules.some((atRule) => atRule.includes('dynamic-range:high'));
      const glow = ['--tw-hdr-image', 'background-image', 'background-size', 'background-origin'];
      const inside = selector.includes('f008') ? ['background-image'] : glow;
      assert.deepEqual(Object.keys(declarations), gated ? inside : ['background-color'], selector);
    }
  }
});

test('no colour scheme is set: it is inherited and changes form controls', async () => {
  const css = `${THEME}\n@theme { --color-zinc-800: oklch(27.4% 0.006 286.033); }`;
  const candidates = [
    'bg-hdr-zinc-800',
    'bg-hdr-[#27272a]',
    'bg-hdr-red-500',
    'hover:bg-hdr-red-500',
  ];
  for (const dark of ['', '@custom-variant dark (&:where(.dark, .dark *));']) {
    const found = rules(await generate(candidates, { css: `${css}\n${dark}` }));
    assert.ok(found.length > candidates.length);
    for (const { selector, declarations } of found) {
      assert.equal(declarations['color-scheme'], undefined, selector);
    }
  }
});

test('a see-through colour is the plain colour, and undoes a glow beneath it', async () => {
  assert.equal(
    await generate(['bg-hdr-[#f008]']),
    `.bg-hdr-\\[\\#f008\\] {
  background-color: #f008;
  @media screen and (dynamic-range: high) and (forced-colors: none) {
    @supports (dynamic-range-limit: no-limit) {
      background-image: var(--tw-hdr-none, revert-rule);
    }
  }
}`,
  );
});

test('an opacity modifier means what it means on bg-red-500', async () => {
  // Inline, so core prints the colour itself as the plugin does, not var(--color-red-500).
  const css = '@theme inline { --color-red-500: oklch(63.7% 0.237 25.331); --opacity-half: 50%; }';
  const numbers = ['50', '37', '2.5', '0.5', '100', '[0.5]', '[50%]', '[1]'];
  const others = ['[var(--a)]', '(--a)', 'half', 'tenth', 'abc', '__BARE_VALUE__'];
  const config = { theme: { extend: { opacity: { tenth: 0.1 } } } };
  for (const modifier of [...numbers, ...others]) {
    const plain = await generate([`bg-red-500/${modifier}`], { css, config, raw: true });
    const hdr = await generate([`bg-hdr-red-500/${modifier}`], { css, config, raw: true });
    assert.doesNotMatch(hdr, /data:image/, `/${modifier}`);
    assert.equal(outsideTheGate(hdr).replace('bg-hdr-', 'bg-'), plain, `/${modifier}`);
  }
});

test('arbitrary colours glow as a class writes them, but not color(rec2020)', async () => {
  const glowing = [
    '#ff0000',
    'tomato',
    'rgb(255,0,0)',
    'rgb(255_0_0/1)',
    'hwb(0_0%_0%)',
    'lab(50_40_30)',
    'color(xyz_0.4_0.2_0)',
  ];
  const css = await generate(glowing.map((color) => `bg-hdr-[${color}]`));
  assert.equal(css.match(/url\(<tile>\)/g)?.length, glowing.length);
  const unread = await generate(['bg-hdr-[color(rec2020_1_0_0)]']);
  assert.match(unread, /background-color: color\(rec2020 1 0 0\);/u);
  assert.doesNotMatch(unread, /<tile>/u);
});

test('a colour the plugin cannot read is the plain colour, with no glow', async () => {
  const candidates = [
    'bg-hdr-[var(--brand)]',
    'bg-hdr-ghost',
    'bg-hdr-nbsp',
    'bg-hdr-veil',
    'bg-hdr-[var(--color-red-500)_x]',
  ];
  const css = await generate(candidates, { css: ALIASES });
  assert.match(css, /background-color: var\(--brand\);/);
  assert.match(css, /background-color: var\(--color-missing\);/);
  assert.doesNotMatch(css, /<tile>/);
  const loop = await generate(['bg-hdr-loop'], {
    css: '@theme { --color-loop: var(--color-loop); }',
  });
  assert.match(loop, /background-color: var\(--color-loop\);/);
  assert.doesNotMatch(loop, /<tile>/);
});

test('theme aliases glow as the colour they point to, through a chain too', async () => {
  for (const [alias, target] of [
    ['brand', 'red-500'],
    ['brand-alias', 'red-500'],
    ['preferred', 'red-500'],
    ['spaced', 'red-500'],
    ['fallback', 'red-500'],
    ['fallback-alias', 'red-500'],
  ]) {
    const glow = tiles(await generate([`bg-hdr-${alias}`], { css: ALIASES, raw: true }));
    const expected = tiles(await generate([`bg-hdr-${target}`], { css: ALIASES, raw: true }));
    assert.equal(glow.length, 1, alias);
    assert.deepEqual(glow, expected, alias);
  }
});

test('an alias chain glows through nine links, and is the plain colour past them', async () => {
  const links = Array.from(
    { length: 10 },
    (_, i) => `--color-link-${i}: var(--color-link-${i + 1});`,
  );
  const css = `@theme { ${links.join(' ')} --color-link-10: #f00; }`;
  assert.equal(tiles(await generate(['bg-hdr-link-1'], { css, raw: true })).length, 1);
  const past = await generate(['bg-hdr-link-0'], { css });
  assert.match(past, /background-color: var\(--color-link-1\);/u);
  assert.doesNotMatch(past, /<tile>/u);
});

test('an arbitrary var() stays a var() in the plain colour', async () => {
  const css = await generate(['bg-hdr-[var(--color-brand)]'], { css: ALIASES });
  assert.match(css, /background-color: var\(--color-brand\);/);
  assert.equal(css.match(/url\(<tile>\)/g)?.length, 1);
});

test('only --color-* is an alias, so a prefixed or look-alike variable stays plain', async () => {
  const prefixed = `@import "tailwindcss" prefix(tw);
@theme { --color-brand: var(--tw-color-red-500); }`;
  const brand = await generate(['tw:bg-hdr-brand'], { css: prefixed });
  assert.match(brand, /background-color: var\(--tw-color-red-500\);/u);
  assert.doesNotMatch(brand, /<tile>/u);
  const lookalike = await generate(['bg-hdr-[var(--bg-color-red-500)]'], { css: THEME });
  assert.match(lookalike, /background-color: var\(--bg-color-red-500\);/u);
  assert.doesNotMatch(lookalike, /<tile>/u);
});

test('the glow follows a class-based dark mode', async () => {
  assert.match(
    await generate([], {
      css: `${THEME}\n@custom-variant dark (&:where(.dark, .dark *));`,
      base: true,
    }),
    /\* \{\n(\s+--tw-hdr-\w+: initial;\n){3}\s+&:where\(\.dark, \.dark \*\) \{\n\s+--tw-hdr-none: none;/,
  );
});

test('a pseudo-element inherits dark mode from its element, as no dark selector can follow it', async () => {
  const css = await generate(['after:bg-hdr-red-500'], {
    css: `${THEME}\n@custom-variant dark (&:is(.dark *));`,
  });
  const rule = rules(css).find(({ declarations }) => declarations['background-image']);
  assert.equal(rule.selector, String.raw`.after\:bg-hdr-red-500::after`);
  assert.match(rule.declarations['--tw-hdr-image'], /,var\(--tw-hdr-none\)$/);
});

test('a state class glows in that state when it is written in the hdr- form', async () => {
  const css = await generate(['hover:bg-hdr-red-500'], { css: THEME });
  assert.match(css, /:hover/);
  assert.equal(css.match(/url\(<tile>\)/g)?.length, 1);
});

test('! makes the glow important too', async () => {
  const css = await generate(['!bg-hdr-red-500'], { css: THEME });
  assert.match(css, /--tw-hdr-image: url\(<tile>\), var\(--tw-hdr-none\) !important;/);
  assert.match(css, /background-image: var\(--tw-hdr-image, revert-rule\) !important;/);
});

test('hdr: applies anything else on HDR screens', async () => {
  const css = await generate(['hdr:flex']);
  assert.match(css, /\.hdr\\:flex \{/);
  assert.match(
    css,
    /\(dynamic-range: high\) and \(forced-colors: none\) \{\s+@supports \(dynamic-range-limit: no-limit\) \{[^}]+display: flex;/,
  );
});

test('default theme colours glow', async () => {
  const names = ['red-500', 'slate-50', 'emerald-950', 'black', 'white', 'neutral-400'];
  const css = await generate(
    names.map((name) => `bg-hdr-${name}`),
    { css: '@import "tailwindcss/theme.css";' },
  );
  assert.equal(css.match(/url\(<tile>\)/g)?.length, names.length);
});

test('JS config colours: flattened, <alpha-value> as 1, odd values dropped', async () => {
  const colors = {
    brand: { DEFAULT: '#00f', soft: '#88f' },
    v3: 'rgb(255 0 0 / <alpha-value>)',
    odd: () => 'red',
  };
  const css = await generate(['bg-hdr-brand', 'bg-hdr-brand-soft', 'bg-hdr-v3', 'bg-hdr-odd'], {
    config: { theme: { extend: { colors, backgroundColor: { v3: () => 'blue' } } } },
  });
  assert.equal(css.match(/url\(<tile>\)/g)?.length, 3);
  assert.match(css, /background-color: rgb\(255 0 0 \/ 1\);/);
  assert.doesNotMatch(css, /bg-hdr-odd/);
});

test('a camelCase JS config key has the class name it has on bg-', async () => {
  const config = { theme: { extend: { colors: { brandBlue: '#00f' } } } };
  const hdr = await generate(['bg-hdr-brandBlue', 'bg-hdr-brand-blue'], { config, raw: true });
  const plain = await generate(['bg-brandBlue', 'bg-brand-blue'], { config, raw: true });
  assert.equal(tiles(hdr).length, 1);
  assert.equal(outsideTheGate(hdr).replace('bg-hdr-', 'bg-'), plain);
});

test('background-only theme colours are followed, as on bg-red-500', async () => {
  const plainTwin = async (name, options) => {
    const hdr = await generate([`bg-hdr-${name}`], { ...options, raw: true });
    const plain = await generate([`bg-${name}`], { ...options, raw: true });
    assert.equal(tiles(hdr).length, 1, name);
    assert.equal(outsideTheGate(hdr).replace('bg-hdr-', 'bg-'), plain, name);
  };
  await plainTwin('surface', { css: '@theme inline { --background-color-surface: #22c55e; }' });
  await plainTwin('shared', {
    css: '@theme inline { --color-shared: #f00; --background-color-shared: #22c55e; }',
  });
  await plainTwin('gray-2.5', {
    css: '@theme inline { --color-gray-2\\.5: #222222; --background-color-gray-2\\.5: #00ff00; }',
  });
  await plainTwin('primary', {
    css: '@import "tailwindcss/theme.css";',
    config: {
      theme: { extend: { colors: { primary: '#f00' }, backgroundColor: { primary: '#22c55e' } } },
    },
  });
  await plainTwin('red-500', {
    css: '@theme inline { --color-red-500: #f00; --background-color-red-500: #f00; }',
    config: { theme: { colors: { red: { 500: '#00f' } } } },
  });
});

test('an alias to a colour glows as that colour, not as its background colour', async () => {
  const css = `@theme inline {
    --color-shared: #f00;
    --background-color-shared: #22c55e;
    --color-alias: var(--color-shared);
  }`;
  const expected = tiles(await generate(['bg-hdr-[#f00]'], { raw: true }));
  for (const candidate of ['bg-hdr-alias', 'bg-hdr-[var(--color-shared)]'])
    assert.deepEqual(tiles(await generate([candidate], { css, raw: true })), expected, candidate);
});

test('a colour with a --nested name beside it keeps its class', async () => {
  const css = await generate(['bg-hdr-surface', 'bg-hdr-surface-0', 'bg-hdr-surface-1-raised'], {
    css: '@theme { --color-surface: #18181b; --color-surface--raised: #27272a; }',
  });
  assert.match(css, /\.bg-hdr-surface \{\n  background-color: #18181b;/);
  assert.equal(css.match(/url\(<tile>\)/g)?.length, 1);
  assert.doesNotMatch(css, /bg-hdr-surface-[01]/);
});

test('a JS config that replaces the colours is followed, as on bg-red-500', async () => {
  const config = { theme: { colors: { red: { 500: '#f00' } } } };
  const css = await generate(['bg-hdr-red-500', 'bg-hdr-brand'], {
    css: '@import "tailwindcss/theme.css";\n@theme { --color-brand: #0f0; }',
    config,
  });
  assert.match(css, /background-color: #f00;/);
  assert.match(css, /background-color: #0f0;/);
});

test('a JS config that replaces the colours keeps the default palette on bg-hdr- only', async () => {
  const config = { theme: { colors: { brand: '#f00' } } };
  const css = await generate(['bg-blue-500', 'bg-hdr-blue-500'], {
    css: '@import "tailwindcss";',
    config,
  });
  assert.match(css, /\.bg-hdr-blue-500 \{/);
  assert.doesNotMatch(css, /\.bg-blue-500 \{/);
});

test('a JS config theme key set to null builds, as it does without the plugin', async () => {
  const css = await generate(['bg-hdr-red-500'], {
    css: '@import "tailwindcss";',
    config: { theme: { opacity: null, colors: null } },
  });
  assert.match(css, /url\(<tile>\)/);
});

test('names that are not colours or levels give no class', async () => {
  const candidates = [
    'bg-hdr',
    'bg-hdr-nope',
    'bg-hdr-4x',
    'bg-hdr-1x-red-500',
    'bg-hdr-6x-red-500',
  ];
  assert.equal(await generate(candidates, { css: THEME }), '');
});

test('bg-hdr-2x-* to bg-hdr-5x-* are bg-hdr-* at that brightness, whatever the option says', async () => {
  const twin = await generate(['bg-hdr-red-500'], { css: THEME });
  for (const plugin of ['@plugin "tailwindcss-hdr";', brightness(5)]) {
    for (const level of LEVELS) {
      const name = `bg-hdr-${level}x-red-500`;
      const masked = await generate([name], { css: THEME, plugin });
      assert.equal(masked.replace(`${level}x-`, ''), twin, name);
      const raw = await generate([name], { css: THEME, plugin, raw: true });
      const expected = hdrImage('oklch(63.7% 0.237 25.331)', { brightness: level });
      assert.deepEqual(tiles(raw), tiles(expected), name);
    }
  }
  const seeThrough = await generate(['bg-hdr-5x-red-500/50'], { css: THEME });
  assert.equal(
    seeThrough.replace('5x-', ''),
    await generate(['bg-hdr-red-500/50'], { css: THEME }),
  );
});

test('brightness: 3 makes bg-hdr-* what bg-hdr-3x-* is, and so on', async () => {
  for (const level of LEVELS) {
    const configured = await generate(['bg-hdr-red-500'], {
      css: THEME,
      plugin: brightness(level),
      raw: true,
    });
    const explicit = await generate([`bg-hdr-${level}x-red-500`], { css: THEME, raw: true });
    assert.equal(configured, explicit.replace(`${level}x-`, ''), `brightness: ${level}`);
  }
});

test('a JS config sets the brightness by calling the plugin', async () => {
  const build = (plugins) =>
    generate(['bg-hdr-[#fff]'], { plugin: '', config: { plugins }, raw: true });
  assert.deepEqual(
    tiles(await build([hdr({ brightness: 3 })])),
    tiles(hdrImage('#fff', { brightness: 3 })),
  );
  assert.deepEqual(tiles(await build([hdr])), tiles(hdrImage('#fff')));
});

test('a brightness other than 2, 3, 4 or 5 stops the build, naming what it got', async () => {
  for (const [value, shown] of [
    ['1', '1'],
    ['6', '6'],
    ['2.5', '2.5'],
    ['200', '200'],
    ['4x', '"4x"'],
    ['"3"', '"3"'],
  ]) {
    await assert.rejects(generate(['bg-hdr-red-500'], { plugin: brightness(value) }), {
      message: `tailwindcss-hdr: brightness must be 2, 3, 4 or 5, not ${shown}`,
    });
  }
});

test('an option the plugin does not have stops the build, naming it', async () => {
  const plugin = '@plugin "tailwindcss-hdr" { brightness: 3; brightnes: 4; }';
  await assert.rejects(generate(['bg-hdr-red-500'], { plugin }), {
    message: 'tailwindcss-hdr: brightness is the only option, not brightnes',
  });
});
