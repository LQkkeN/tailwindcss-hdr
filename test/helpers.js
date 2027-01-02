import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { crc32, inflateSync } from 'node:zlib';
import { compile } from 'tailwindcss';
import hdr from '../src/index.js';

/**
 * The CSS Tailwind generates for the candidates, every tile shown as `url(<tile>)` unless `raw`,
 * without the plugin's base rule unless `base`.
 * @param {string[]} candidates
 * @param {{ css?: string, plugin?: string, config?: object, raw?: boolean, base?: boolean }} [options]
 * @returns {Promise<string>}
 */
export async function generate(
  candidates,
  { css = '', plugin = '@plugin "tailwindcss-hdr";', config, raw = false, base = false } = {},
) {
  const input = `${css}\n${plugin}\n${config ? '@config "config";\n' : ''}@tailwind utilities;`;
  const compiler = await compile(input, {
    base: '/',
    loadModule: async (id) => ({ module: id === 'config' ? config : hdr, base: '/', path: id }),
    loadStylesheet: async (id) => {
      const path = new URL(
        import.meta.resolve(id === 'tailwindcss' ? 'tailwindcss/index.css' : id),
      );
      return { content: await readFile(path, 'utf8'), base: '/', path: path.pathname };
    },
  });
  const built = compiler.build(candidates).replace(/^\/\*! tailwindcss .*\*\/\n?/, '');
  const output = base ? built : built.replace(BASE_RULE, '');
  if (!base) assert.doesNotMatch(output, /--tw-hdr-\w+: initial/, 'BASE_RULE missed the base rule');
  return (raw ? output : withoutTiles(output)).trim();
}

// The plugin's own @layer block, known by its selector and first property, to its closing brace.
const BASE_RULE =
  /^@layer base \{\n {2}@media screen and \(dynamic-range: high\)[^{]*\{\n {4}@supports [^{]*\{\n {6}\* \{\n {8}--tw-hdr-none: initial;\n[\s\S]*?^\}\n?/m;

function withoutTiles(css) {
  return css.replaceAll(/url\("data:image\/png;base64,[A-Za-z0-9+/=]+"\)/g, 'url(<tile>)');
}

export function tiles(css) {
  return [...css.matchAll(/data:image\/png;base64,([A-Za-z0-9+/=]+)/g)].map((match) => match[1]);
}

// Chunks of a PNG, with every CRC checked, and its pixels as 16-bit RGB samples per row.
export function readPng(png) {
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunks = [];
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    const end = offset + 8 + length;
    assert.equal(png.readUInt32BE(end), crc32(png.subarray(offset + 4, end)));
    chunks.push({
      type: png.toString('latin1', offset + 4, offset + 8),
      data: png.subarray(offset + 8, end),
    });
    offset = end + 4;
  }

  const header = chunks.find((chunk) => chunk.type === 'IHDR').data;
  const width = header.readUInt32BE(0);
  const image = inflateSync(
    Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data)),
  );
  const stride = 1 + width * 3 * 2;
  assert.equal(image.length, header.readUInt32BE(4) * stride, 'IDAT does not hold 16-bit RGB rows');
  const rows = [];
  for (let offset = 0; offset < image.length; offset += stride) {
    const samples = [];
    for (let byte = offset + 1; byte < offset + stride; byte += 2)
      samples.push(image.readUInt16BE(byte));
    rows.push({ filter: image[offset], samples });
  }
  return { chunks, header, rows };
}

/**
 * @param {number[]} actual
 * @param {number[]} expected
 * @param {number} tolerance
 */
export function assertClose(actual, expected, tolerance) {
  assert.equal(actual.length, expected.length);
  for (const [index, value] of actual.entries()) {
    assert.ok(
      Math.abs(value - expected[index]) <= tolerance,
      `channel ${index}: ${value} is not within ${tolerance} of ${expected[index]}`,
    );
  }
}
