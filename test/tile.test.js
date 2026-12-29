import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hdrImage, pq } from '../src/tile.js';
import { readPng, tiles } from './helpers.js';

const decode = (image) => readPng(Buffer.from(tiles(image)[0], 'base64'));

test('PQ puts 0 at 0, SDR white at 58 % and 10,000 cd/m² at 1', () => {
  assert.ok(pq(0) < 1e-6);
  assert.ok(Math.abs(pq(203) - 0.5807) < 1e-4);
  assert.equal(pq(10000), 1);
  assert.equal(pq(20000), 1);
  assert.ok(pq(-1) < 1e-6);
});

test('white glows at twice SDR white, in an 8x8 RGB tile declaring its 406 cd/m²', () => {
  const png = decode(hdrImage('#fff'));
  const twiceWhite = 42871; // PQ(406 cd/m²) in 16 bits

  assert.equal(png.header.readUInt32BE(0), 8);
  assert.equal(png.header[9], 2);
  assert.deepEqual(png.rows[0].samples.slice(0, 3), [twiceWhite, twiceWhite, twiceWhite]);
  assert.equal(png.chunks[2].data.readUInt32BE(0), 4060000);
});

test('a mid-tone glows at twice its own light, channel by channel', () => {
  const twiceSteelblue = [29273, 32397, 37017]; // PQ(406 cd/m² x Rec. 2020 0.132, 0.215, 0.429)
  assert.deepEqual(decode(hdrImage('steelblue')).rows[0].samples.slice(0, 3), twiceSteelblue);
});

test('channels outside Rec. 2020 are clipped', () => {
  const blue = decode(hdrImage('color(display-p3 1 0 0)')).rows[0].samples[2];
  assert.equal(blue, 0);
  assert.equal(hdrImage('color(srgb 3 3 3)'), hdrImage('#fff'));
});

test('every level declares its brightest light, never under 204 cd/m²', () => {
  const declared = (color, brightness) =>
    decode(hdrImage(color, { brightness })).chunks[2].data.readUInt32BE(0);
  const white = (brightness) => decode(hdrImage('#fff', { brightness }));

  assert.deepEqual(white(3).rows[0].samples.slice(0, 3), [45737, 45737, 45737]); // PQ(609 cd/m²)
  assert.deepEqual(white(4).rows[0].samples.slice(0, 3), [47785, 47785, 47785]); // PQ(812 cd/m²)
  assert.equal(declared('#fff', 3), 6090000);
  assert.equal(declared('#fff', 5), 10150000);
  assert.equal(declared('red', 2), 2547260); // 406 cd/m² x Rec. 2020 red 0.627
  assert.equal(declared('steelblue', 3), 2615110); // 609 cd/m² x Rec. 2020 blue 0.429
  assert.equal(declared('steelblue', 2), 2040000);
  assert.equal(declared('#123', 5), 2040000);
});

test('a see-through colour has no tile', () => {
  assert.equal(hdrImage('rgb(255 255 255 / 99%)'), null);
  assert.equal(hdrImage('#fff0'), null);
});

test('a colour that cannot be read has no tile', () => {
  assert.equal(hdrImage('var(--brand)'), null);
});
