import assert from 'node:assert/strict';
import { test } from 'node:test';
import { solidPng } from '../src/png.js';
import { readPng } from './helpers.js';

test('a tile is 16-bit RGB in Rec. 2020 with PQ', () => {
  const png = readPng(solidPng({ size: 8, rgb: [1000, 20000, 65535], peak: 204 }));

  assert.deepEqual(
    png.chunks.map((chunk) => chunk.type),
    ['IHDR', 'cICP', 'cLLI', 'IDAT', 'IEND'],
  );
  assert.deepEqual([...png.header], [0, 0, 0, 8, 0, 0, 0, 8, 16, 2, 0, 0, 0]);
  assert.deepEqual([...png.chunks[1].data], [9, 16, 0, 1]);
  assert.equal(png.chunks[4].data.length, 0);
});

test('cLLI declares the peak as MaxCLL and MaxFALL, in 0.0001 cd/m²', () => {
  const lightLevel = readPng(solidPng({ size: 2, rgb: [0, 0, 0], peak: 203.5 })).chunks[2];
  assert.equal(lightLevel.data.readUInt32BE(0), 2035000);
  assert.equal(lightLevel.data.readUInt32BE(4), 2035000);
});

test('every pixel of every row holds the colour, unfiltered', () => {
  const png = readPng(solidPng({ size: 8, rgb: [1000, 20000, 65535], peak: 204 }));

  assert.equal(png.rows.length, 8);
  for (const row of png.rows) {
    assert.equal(row.filter, 0);
    assert.deepEqual(row.samples, Array(8).fill([1000, 20000, 65535]).flat());
  }
});
