import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, test } from 'node:test'
import { readPng, tiles } from '../helpers.js'
import { rules, tidy } from './css.js'

const HDR_GATE = [
  '@media screen and (dynamic-range: high) and (forced-colors: none)',
  '@supports (dynamic-range-limit: no-limit)',
]
const DARK = {
  media: { atRules: ['@media (prefers-color-scheme: dark)'], selector: '' },
  class: { atRules: [], selector: ':where(.dark, .dark *)' },
}
const HOVER = '@media (hover: hover)'

// The fixture's HTML, built by one tool, as the CSS a user of tailwindcss-hdr gets.
export function checkOutput(title, css, { dir, dark }) {
  const all = rules(css)
  const theme = readFileSync(join(dir, 'node_modules/tailwindcss/theme.css'), 'utf8')
  const color = (name) => tidy(new RegExp(`--color-${name}:([^;]+);`).exec(theme)[1])
  const glowGate = [...HDR_GATE, ...DARK[dark].atRules]
  const darkSelector = DARK[dark].selector

  describe(title, () => {
    test('bg-hdr- is the plain colour on every screen, and glows only inside the gate', () => {
      const name = '.bg-hdr-emerald-500'
      assert.deepEqual(placesOf(all, name), [place([], name), place(glowGate, name + darkSelector)])
      assert.deepEqual(declarationsAt(all, [], name), { 'background-color': color('emerald-500') })
      assertBackgroundGlow(declarationsAt(all, glowGate, name + darkSelector))
    })

    test('a see-through colour has no glow, and undoes one beneath it inside the gate', () => {
      const name = String.raw`.bg-hdr-sky-400\/50`
      assert.deepEqual(placesOf(all, name), [place([], name), place(glowGate, name + darkSelector)])
      assert.deepEqual(Object.keys(declarationsAt(all, [], name)), ['background-color'])
      assert.deepEqual(declarationsAt(all, glowGate, name + darkSelector), {
        'background-image': 'none',
      })
    })

    test('hover:bg-hdr- glows on hover, inside the gate', () => {
      const name = String.raw`.hover\:bg-hdr-rose-800`
      assert.deepEqual(placesOf(all, name), [
        place([HOVER], `${name}:hover`),
        place([HOVER, ...glowGate], `${name}:hover${darkSelector}`),
      ])
      assert.deepEqual(declarationsAt(all, [HOVER], `${name}:hover`), {
        'background-color': color('rose-800'),
      })
      assertBackgroundGlow(
        declarationsAt(all, [HOVER, ...glowGate], `${name}:hover${darkSelector}`),
      )
    })

    test('hdr: applies only inside the gate, without dark mode', () => {
      const name = String.raw`.hdr\:underline`
      assert.deepEqual(placesOf(all, name), [place(HDR_GATE, name)])
      assert.deepEqual(declarationsAt(all, HDR_GATE, name), { 'text-decoration-line': 'underline' })
    })
  })
}

// Where the class's rules sit, as `@media ... > @supports ... > .selector`, in output order.
function placesOf(all, name) {
  const base = tidy(name)
  return all
    .filter(({ selector }) => selector.startsWith(base))
    .map(({ atRules, selector }) => [...atRules, selector].join(' > '))
}

function place(atRules, selector) {
  return [...atRules, selector].map(tidy).join(' > ')
}

function declarationsAt(all, atRules, selector) {
  const wanted = place(atRules, selector)
  const rule = all.find((found) => [...found.atRules, found.selector].join(' > ') === wanted)
  assert.ok(rule, `no rule at ${wanted}`)
  return rule.declarations
}

function assertBackgroundGlow({ 'background-image': image, ...rest }) {
  const [tile] = tiles(image)
  assert.ok(tile, `no PNG data URI in background-image: ${image}`)
  assert.match(image, /,none$/, 'the tile has lost its none layer')
  const { chunks, header } = readPng(Buffer.from(tile, 'base64'))
  assert.equal(header[8], 16, 'the tile is not 16-bit')
  assert.equal(header[9], 2, 'the tile is not RGB')
  const cicp = chunks.find((chunk) => chunk.type === 'cICP')?.data
  assert.deepEqual([...(cicp ?? [])], [9, 16, 0, 1], 'the tile is not Rec. 2020 PQ (cICP 9/16/0/1)')
  assert.deepEqual(rest, {
    'background-size': tidy('calc(100% + 1px) calc(100% + 1px)'),
    'background-origin': 'border-box',
  })
}
