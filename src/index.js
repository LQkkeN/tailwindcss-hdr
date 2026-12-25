import flattenColorPalette from 'tailwindcss/lib/util/flattenColorPalette'
import plugin from 'tailwindcss/plugin'
import { NOT_ASCII_CSS } from './color.js'
import { hdrImage } from './tile.js'

// Up to 5x: WebKit decodes no tile brighter than about 4,93x.
const LEVELS = [2, 3, 4, 5]

const HDR_SCREEN = '@media screen and (dynamic-range: high) and (forced-colors: none)'

// Safari parses dynamic-range-limit only where it renders HDR images.
const HDR_IMAGES = '@supports (dynamic-range-limit: no-limit)'

// Drawn once, as browsers apply dynamic-range-limit only then; 1px over absorbs WebKit's snapping.
const ONE_TILE = {
  'background-size': 'calc(100% + 1px) calc(100% + 1px)',
  'background-origin': 'border-box',
}

export default plugin.withOptions(({ brightness = 2 } = {}) => {
  if (!LEVELS.includes(brightness)) {
    throw new Error(
      `tailwindcss-hdr: brightness must be 2, 3, 4 or 5, not ${JSON.stringify(brightness)}`,
    )
  }
  return (api) => hdr(api, brightness)
})

function hdr({ matchUtilities, addVariant, theme, config }, brightness) {
  const colors = themeColors(theme, config)

  matchUtilities(
    {
      'bg-hdr': bgHdr(brightness, theme),
      ...Object.fromEntries(LEVELS.map((level) => [`bg-hdr-${level}x`, bgHdr(level, theme)])),
    },
    // `color` applies `/50` as on bg-red-500; `any` keeps bg-hdr-[var(--brand)].
    { values: colors, type: ['color', 'any'], modifiers: withoutFunctions(theme('opacity')) },
  )

  addVariant('hdr', { [HDR_SCREEN]: { [HDR_IMAGES]: '@slot' } })
}

function bgHdr(brightness, theme) {
  return (value, { modifier }) => {
    const color = resolveAlias(value, theme)
    const glow = glowOf(color, modifier, brightness)
    // `none` undoes a glow beneath, as hover:bg-hdr-red-500/50 over bg-hdr-red-500 needs.
    const declarations = glow
      ? { 'background-image': glow, ...ONE_TILE }
      : { 'background-image': 'none' }
    return { 'background-color': value, ...whereItGlows(declarations) }
  }
}

// theme() lets default colours beat a replaced palette; config() drops @theme's own.
function themeColors(theme, config) {
  const backgrounds = flatten(theme('backgroundColor'))
  const colors = flatten(theme('colors'))
  const palette = {
    ...colors,
    ...flatten(config('theme.colors')),
    // A backgroundColor of its own beats colors, as on bg-primary.
    ...Object.fromEntries(
      Object.entries(backgrounds).filter(
        ([name, value]) => typeof value === 'string' && value !== colors[name],
      ),
    ),
  }
  return Object.fromEntries(
    Object.entries(palette)
      // bg-red-500 reads --background-color-red-500 before --color-red-500.
      .map(([name, value]) => [name, theme(`--background-color-${name}`) ?? value])
      .filter(([, value]) => typeof value === 'string')
      // `<alpha-value>` from a JavaScript config is 1, as on bg-red-500.
      .map(([name, value]) => [name, value.replaceAll('<alpha-value>', '1')]),
  )
}

// @theme gives --color-surface beside --color-surface--raised as surface: ['#18181b', { raised }].
function flatten(colors) {
  const bases = Object.entries(colors ?? {}).map(([name, value]) => [
    name,
    Array.isArray(value) ? value[0] : value,
  ])
  return flattenColorPalette(Object.fromEntries(bases))
}

// Tailwind's __BARE_VALUE__ function would print as a modifier; a JS config may give numbers.
function withoutFunctions(map) {
  return Object.fromEntries(
    Object.entries(map ?? {}).filter(([, value]) => typeof value !== 'function'),
  )
}

function whereItGlows(declarations) {
  return { [HDR_SCREEN]: { [HDR_IMAGES]: { '@variant dark': declarations } } }
}

// A modifier never glows: the opaque tile would cover the see-through colour.
function glowOf(color, modifier, brightness) {
  if (modifier !== null) return null
  const tile = hdrImage(color, { brightness })
  // A none layer stops Chromium cross-fading two glows, which loses the HDR.
  return tile && `${tile}, none`
}

// Theme aliases such as `--color-brand: var(--color-indigo-500)`.
function resolveAlias(value, theme, depth = 0) {
  const alias = /^var\(\s*(--color-[\w-]+)\s*(?:,(.+))?\)$/.exec(value.trim())
  if (!alias || depth > 8 || NOT_ASCII_CSS.test(value)) return value
  const target = theme(alias[1]) ?? alias[2]
  return typeof target === 'string' ? resolveAlias(target, theme, depth + 1) : value
}
