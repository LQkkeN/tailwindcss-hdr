// @ts-check
import flattenColorPalette from 'tailwindcss/lib/util/flattenColorPalette';
import plugin from 'tailwindcss/plugin';
import { NOT_ASCII_CSS } from './color.js';
import { hdrImage } from './tile.js';

/** @import { PluginAPI } from 'tailwindcss/plugin' */
/** @typedef {Parameters<PluginAPI['addBase']>[0]} CssInJs */
/** @typedef {Parameters<typeof flattenColorPalette>[0]} Colors */
/** @typedef {(path: string) => unknown} Lookup Tailwind's theme() or config(). */

// Up to 5x: WebKit decodes no tile brighter than about 4,93x.
const LEVELS = [2, 3, 4, 5];

const HDR_SCREEN = '@media screen and (dynamic-range: high) and (forced-colors: none)';

// Safari parses dynamic-range-limit only where it renders HDR images.
const HDR_IMAGES = '@supports (dynamic-range-limit: no-limit)';

// Set on each element in dark mode, for its pseudo-elements: no dark selector can follow ::after.
const DARK_VALUES = {
  '--tw-hdr-none': 'none',
  // A single tile over the border box gets dynamic-range-limit; 1px over absorbs WebKit's snapping.
  '--tw-hdr-size': 'calc(100% + 1px) calc(100% + 1px)',
  '--tw-hdr-origin': 'border-box',
};

export default plugin.withOptions(
  /** @param {{ brightness?: number }} [options] */
  ({ brightness = 2, ...others } = {}) => {
    const [unknown] = Object.keys(others);
    if (unknown !== undefined) {
      throw new Error(`tailwindcss-hdr: brightness is the only option, not ${unknown}`);
    }
    if (!LEVELS.includes(brightness)) {
      throw new Error(
        `tailwindcss-hdr: brightness must be 2, 3, 4 or 5, not ${JSON.stringify(brightness)}`,
      );
    }
    return (api) => {
      hdr(api, brightness);
    };
  },
);

/**
 * @param {PluginAPI} api
 * @param {number} brightness
 */
function hdr(api, brightness) {
  /** @type {Lookup} */
  const theme = (path) => api.theme(path);
  /** @type {Lookup} */
  const config = (path) => api.config(path);

  api.matchUtilities(
    {
      'bg-hdr': bgHdr(brightness, theme),
      ...Object.fromEntries(LEVELS.map((level) => [`bg-hdr-${level}x`, bgHdr(level, theme)])),
    },
    {
      values: themeColors(theme, config),
      // `color` applies `/50` as on bg-red-500; `any` keeps bg-hdr-[var(--brand)].
      type: ['color', 'any'],
      modifiers: withoutFunctions(theme('opacity')),
    },
  );

  // `initial` keeps a light island from inheriting the dark mode around it.
  const elsewhere = Object.fromEntries(Object.keys(DARK_VALUES).map((name) => [name, 'initial']));
  api.addBase(insideTheGate({ '*': { ...elsewhere, '@variant dark': DARK_VALUES } }));
  api.addVariant('hdr', insideTheGate('@slot'));
}

/**
 * @param {number} brightness
 * @param {Lookup} theme
 * @returns {(value: string, extra: { modifier: string | null }) => CssInJs}
 */
function bgHdr(brightness, theme) {
  return (value, { modifier }) => ({
    'background-color': value,
    ...insideTheGate(layers(glowOf(resolveAlias(value, theme), modifier, brightness))),
  });
}

/**
 * @param {string | null} glow
 * @returns {CssInJs}
 */
function layers(glow) {
  // `none` undoes a glow beneath, as hover:bg-hdr-red-500/50 over bg-hdr-red-500 needs.
  if (glow === null) {
    return { 'background-image': orRevert('--tw-hdr-none') };
  }
  return {
    '--tw-hdr-image': glow,
    'background-image': orRevert('--tw-hdr-image'),
    'background-size': orRevert('--tw-hdr-size'),
    'background-origin': orRevert('--tw-hdr-origin'),
  };
}

/**
 * theme() lets default colours beat a replaced palette; config() drops @theme's own.
 * @param {Lookup} theme
 * @param {Lookup} config
 * @returns {Record<string, string>}
 */
function themeColors(theme, config) {
  const colors = flatten(theme('colors'));
  // A backgroundColor of its own beats colors, as on bg-primary.
  const backgrounds = Object.entries(flatten(theme('backgroundColor'))).filter(
    ([name, value]) => typeof value === 'string' && value !== colors[name],
  );
  const palette = {
    ...colors,
    ...flatten(config('theme.colors')),
    ...Object.fromEntries(backgrounds),
  };
  return Object.fromEntries(
    Object.entries(palette).flatMap(([name, value]) => {
      // bg-red-500 reads --background-color-red-500 before --color-red-500.
      const color = theme(`--background-color-${name}`) ?? value;
      // `<alpha-value>` from a JavaScript config is 1, as on bg-red-500.
      return typeof color === 'string' ? [[name, color.replaceAll('<alpha-value>', '1')]] : [];
    }),
  );
}

/**
 * Tailwind gives --color-surface beside --color-surface--raised as surface: ['#18181b', { raised }].
 * @param {unknown} colors
 * @returns {Record<string, unknown>} Not only strings: a JavaScript config may hold a function.
 */
function flatten(colors) {
  /** @type {[string, unknown][]} */
  const bases = entriesOf(colors).map(([name, value]) => [
    name,
    Array.isArray(value) ? value[0] : value,
  ]);
  return flattenColorPalette(/** @type {Colors} */ (Object.fromEntries(bases)));
}

/**
 * Tailwind's __BARE_VALUE__ function would print as a modifier.
 * @param {unknown} modifiers
 */
function withoutFunctions(modifiers) {
  const values = entriesOf(modifiers).filter(([, value]) => typeof value !== 'function');
  // Tailwind takes a JavaScript config's numbers too, whatever its types say.
  return /** @type {Record<string, string>} */ (Object.fromEntries(values));
}

/**
 * @param {unknown} map
 * @returns {[string, unknown][]} None for a theme key a config sets to null.
 */
function entriesOf(map) {
  return Object.entries(map ?? {});
}

/** @param {CssInJs | string} rule */
function insideTheGate(rule) {
  return { [HDR_SCREEN]: { [HDR_IMAGES]: rule } };
}

/**
 * Unset outside dark mode, where revert-rule leaves what would apply without the class.
 * @param {string} property
 */
function orRevert(property) {
  return `var(${property}, revert-rule)`;
}

/**
 * A modifier never glows: the opaque tile would cover the see-through colour.
 * @param {string} color
 * @param {string | null} modifier
 * @param {number} brightness
 */
function glowOf(color, modifier, brightness) {
  const tile = modifier === null ? hdrImage(color, { brightness }) : null;
  // A none layer stops Chromium cross-fading glows; unset outside dark mode, and so is the image.
  return tile === null ? null : `${tile}, var(--tw-hdr-none)`;
}

/**
 * Theme aliases such as `--color-brand: var(--color-indigo-500)`.
 * @param {string} value
 * @param {Lookup} theme
 * @returns {string}
 */
function resolveAlias(value, theme, depth = 0) {
  const alias = /^var\(\s*(?<name>--color-[\w-]+)\s*(?:,(?<fallback>.+))?\)$/u.exec(value.trim());
  if (!alias || depth > 8 || NOT_ASCII_CSS.test(value)) {
    return value;
  }
  const { name, fallback } = /** @type {{ name: string, fallback?: string }} */ (alias.groups);
  const target = theme(name) ?? fallback;
  return typeof target === 'string' ? resolveAlias(target, theme, depth + 1) : value;
}
