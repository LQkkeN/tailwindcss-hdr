import { crc32, deflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const BIT_DEPTH = 16;
const RGB = 2;
const NO_FILTER = 0;

// cICP: Rec. 2020 primaries, PQ transfer, RGB (no matrix), full range.
const REC2020_PQ = Buffer.from([9, 16, 0, 1]);

// A square, single-colour PNG; rgb is three PQ signals from 0 to 65535, peak is in cd/m².
export function solidPng({ size, rgb, peak }) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = BIT_DEPTH;
  header[9] = RGB;

  const pixel = Buffer.alloc(rgb.length * 2);
  rgb.forEach((value, index) => pixel.writeUInt16BE(value, index * 2));
  const row = Buffer.concat([Buffer.from([NO_FILTER]), ...Array(size).fill(pixel)]);

  // MaxCLL and MaxFALL, in 0.0001 cd/m²; a flat tile's average is its peak.
  const level = Math.round(peak * 10000);
  const lightLevel = Buffer.alloc(8);
  lightLevel.writeUInt32BE(level, 0);
  lightLevel.writeUInt32BE(level, 4);

  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('cICP', REC2020_PQ),
    chunk('cLLI', lightLevel),
    chunk('IDAT', deflateSync(Buffer.concat(Array(size).fill(row)))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}
