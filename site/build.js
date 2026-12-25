// Builds dist/site with the Tailwind CLI against the working copy of the plugin.
import { execFileSync } from 'node:child_process'
import { appendFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { parseColor } from '../src/color.js'
import { hdrImage } from '../src/tile.js'

const root = new URL('../', import.meta.url)
const out = new URL('dist/site/', root)
const read = (name) => readFile(new URL(name, import.meta.url), 'utf8')

await rm(out, { recursive: true, force: true })
await mkdir(out, { recursive: true })
const script = await read('site.js')

const theme = await readFile(new URL('node_modules/tailwindcss/theme.css', root), 'utf8')
const themeRgb = (name) => parseColor(new RegExp(`--color-${name}: ([^;]+);`).exec(theme)[1]).rgb
const SIM_COLOURS = ['white', 'sky-400', 'rose-500', 'amber-400', 'violet-500', 'emerald-500']
const colours = Object.fromEntries(
  SIM_COLOURS.map((name) => [name, themeRgb(name).map((value) => Math.min(Math.max(value, 0), 1))]),
)
const data = `<script type="application/json" id="explainer-data">${JSON.stringify({ colours })}</script>`

const html = (await read('index.html'))
  .replace('<!-- script -->', () => `<script>${script}</script>`)
  .replace('<!-- explainer-data -->', () => data)
await writeFile(new URL('index.html', out), html)

execFileSync(
  'node_modules/.bin/tailwindcss',
  ['-i', 'site/site.css', '-o', 'dist/site/site.css', '--minify'],
  {
    stdio: 'inherit',
    cwd: root,
  },
)
if (!(await readFile(new URL('site.css', out), 'utf8')).includes('data:image/png;base64')) {
  throw new Error('dist/site/site.css has no HDR image: the plugin did not run')
}

const levels = Array.from({ length: 17 }, (_, index) => 1 + index / 4)
const roomTiles = levels.map(
  (level) => `--room-${Math.round(level * 100)}:${hdrImage('#fff', { brightness: level })}`,
)
await appendFile(new URL('site.css', out), `:root{${roomTiles.join(';')}}`)
console.log(`Built ${out.pathname}`)
