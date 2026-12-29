// @ts-check
import { crc32, deflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const BIT_DEPTH = 16;
const RGB = 2;
const NO_FILTER = 0;

// cICP: Rec. 2020 primaries, PQ transfer, RGB (no matrix), full range.
const REC2020_PQ = Buffer.from([9, 16, 0, 1]);

/**
 * A square, single-colour PNG.
 * @param {object} tile
 * @param {number} tile.size
 * @param {number[]} tile.rgb Three PQ signals from 0 to 65535.
 * @param {number} tile.peak In cd/m².
 */
export function solidPng({ size, rgb, peak }) {
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header(size)),
    chunk('cICP', REC2020_PQ),
    chunk('cLLI', lightLevel(peak)),
    chunk('IDAT', deflateSync(pixels(size, rgb))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** @param {number} size */
function header(size) {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(size, 0);
  data.writeUInt32BE(size, 4);
  data[8] = BIT_DEPTH;
  data[9] = RGB;
  return data;
}

/**
 * MaxCLL and MaxFALL, in 0.0001 cd/m²; a flat tile's average is its peak.
 * @param {number} peak
 */
function lightLevel(peak) {
  const level = Math.round(peak * 10000);
  return Buffer.concat([uint32(level), uint32(level)]);
}

/**
 * @param {number} size
 * @param {number[]} rgb
 */
function pixels(size, rgb) {
  const pixel = Buffer.alloc(rgb.length * 2);
  rgb.forEach((value, index) => {
    pixel.writeUInt16BE(value, index * 2);
  });
  const row = Buffer.concat([Buffer.from([NO_FILTER]), ...repeat(pixel, size)]);
  return Buffer.concat(repeat(row, size));
}

/**
 * @param {string} type
 * @param {Buffer} data
 */
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([uint32(data.length), body, uint32(crc32(body))]);
}

/** @param {number} value */
function uint32(value) {
  const data = Buffer.alloc(4);
  data.writeUInt32BE(value);
  return data;
}

/**
 * @param {Buffer} data
 * @param {number} times
 */
function repeat(data, times) {
  return Array.from({ length: times }, () => data);
}
