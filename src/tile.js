// @ts-check
import { parseColor } from './color.js';
import { solidPng } from './png.js';

// In cd/m², ITU-R BT.2408.
const REFERENCE_WHITE = 203;
const MAX = 65535;

// From Chromium 157 a declared peak of 203 cd/m² or less counts as SDR.
const MIN_PEAK = 204;

// Never 1: WebKit paints a 1x1 image as a flat 8-bit sRGB colour, which drops the HDR.
const SIZE = 8;

const PQ = {
  m1: 2610 / 16384,
  m2: (2523 / 4096) * 128,
  c1: 3424 / 4096,
  c2: (2413 / 4096) * 32,
  c3: (2392 / 4096) * 32,
};

/**
 * A CSS url() of the colour at `brightness` times its light, or null for an unread or see-through
 * colour.
 * @param {string} color
 * @param {{ brightness?: number }} [options]
 */
export function hdrImage(color, { brightness = 2 } = {}) {
  const parsed = parseColor(color);
  if (!parsed || parsed.alpha < 1) {
    return null;
  }

  const light = parsed.rgb.map((value) => Math.min(value, 1) * brightness * REFERENCE_WHITE);
  const rgb = light.map((nits) => Math.round(pq(nits) * MAX));
  // The true peak, so Chromium scales a colour the screen can't show down to fit, hue kept.
  const peak = Math.max(MIN_PEAK, ...light);
  const png = solidPng({ size: SIZE, rgb, peak });
  return `url("data:image/png;base64,${png.toString('base64')}")`;
}

/**
 * SMPTE ST 2084: light level in cd/m² to a signal from 0 to 1.
 * @param {number} nits
 */
export function pq(nits) {
  const power = Math.min(Math.max(nits / 10000, 0), 1) ** PQ.m1;
  return ((PQ.c1 + PQ.c2 * power) / (1 + PQ.c3 * power)) ** PQ.m2;
}
