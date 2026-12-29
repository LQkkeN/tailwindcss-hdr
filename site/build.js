// Builds dist/site with the Tailwind CLI against the working copy of the plugin.
import { execFileSync } from 'node:child_process';
import { appendFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { hdrImage } from '../src/tile.js';

const root = new URL('../', import.meta.url);
const out = new URL('dist/site/', root);
const read = (name) => readFile(new URL(name, import.meta.url), 'utf8');

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const script = await read('site.js');

const html = (await read('index.html')).replace(
  '<!-- script -->',
  () => `<script>${script}</script>`,
);
await writeFile(new URL('index.html', out), html);

execFileSync(
  'node_modules/.bin/tailwindcss',
  ['-i', 'site/site.css', '-o', 'dist/site/site.css', '--minify'],
  {
    stdio: 'inherit',
    cwd: root,
  },
);
if (!(await readFile(new URL('site.css', out), 'utf8')).includes('data:image/png;base64')) {
  throw new Error('dist/site/site.css has no HDR image: the plugin did not run');
}

const levels = Array.from({ length: 17 }, (_, index) => 1 + index / 4);
const roomTiles = levels.map(
  (level) => `--room-${Math.round(level * 100)}:${hdrImage('#fff', { brightness: level })}`,
);
await appendFile(new URL('site.css', out), `:root{${roomTiles.join(';')}}`);
console.log(`Built ${out.pathname}`);
