// @ts-check
// Linear-light Rec. 2020 RGB, where 1 is SDR white, from the channels of each CSS colour space.

/** @typedef {[number, number, number]} Triple */
/** @typedef {[Triple, Triple, Triple]} Matrix */

// From the CSS Color 4 sample code, https://drafts.csswg.org/css-color-4/conversions.js
/** @type {Matrix} */
const SRGB_TO_XYZ = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
];
/** @type {Matrix} */
const P3_TO_XYZ = [
  [608311 / 1250200, 189793 / 714400, 198249 / 1000160],
  [35783 / 156275, 247089 / 357200, 198249 / 2500400],
  [0, 32229 / 714400, 5220557 / 5000800],
];
/** @type {Matrix} */
const A98_TO_XYZ = [
  [573536 / 994567, 263643 / 1420810, 187206 / 994567],
  [591459 / 1989134, 6239551 / 9945670, 374412 / 4972835],
  [53769 / 1989134, 351524 / 4972835, 4929758 / 4972835],
];
/** @type {Matrix} */
const PROPHOTO_TO_XYZ_D50 = [
  [0.7977666449006423, 0.13518129740053308, 0.0313477341283922],
  [0.2880748288194013, 0.711835234241873, 0.00008993693872564],
  [0, 0, 0.8251046025104602],
];
/** @type {Matrix} */
const D50_TO_D65 = [
  [0.955473421488075, -0.02309845494876471, 0.06325924320057072],
  [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323],
  [0.012314014864481998, -0.020507649298898964, 1.330365926242124],
];
// Its Y is 1.
const D50_WHITE = { x: 0.3457 / 0.3585, z: (1 - 0.3457 - 0.3585) / 0.3585 };
const LAB_KAPPA = 24389 / 27;
const LAB_DELTA = 6 / 29;
/** @type {Matrix} */
const XYZ_TO_REC2020 = [
  [30757411 / 17917100, -6372589 / 17917100, -4539589 / 17917100],
  [-19765991 / 29648200, 47925759 / 29648200, 467509 / 29648200],
  [792561 / 44930125, -1921689 / 44930125, 42328811 / 44930125],
];
/** @type {Matrix} */
const OKLAB_TO_LMS = [
  [1, 0.3963377773761749, 0.2158037573099136],
  [1, -0.1055613458156586, -0.0638541728258133],
  [1, -0.0894841775298119, -1.2914855480194092],
];
/** @type {Matrix} */
const LMS_TO_XYZ = [
  [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
  [-0.0405757452148008, 1.112286803280317, -0.0717110580655164],
  [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816],
];

// The spaces of color(), in a Map as an object also answers to `constructor`. Not rec2020:
// Chromium and Firefox use the BT.2020 curve, the spec and WebKit gamma 2.4.
/** @type {Map<string, (channels: Triple) => Triple>} */
export const SPACES = new Map([
  ['srgb', fromSrgb],
  ['srgb-linear', (rgb) => fromXyz(multiply(SRGB_TO_XYZ, rgb))],
  ['display-p3', (rgb) => fromXyz(multiply(P3_TO_XYZ, each(rgb, srgbToLinear)))],
  ['display-p3-linear', (rgb) => fromXyz(multiply(P3_TO_XYZ, rgb))],
  ['a98-rgb', (rgb) => fromXyz(multiply(A98_TO_XYZ, each(rgb, a98ToLinear)))],
  ['prophoto-rgb', (rgb) => fromXyzD50(multiply(PROPHOTO_TO_XYZ_D50, each(rgb, prophotoToLinear)))],
  ['xyz', fromXyz],
  ['xyz-d65', fromXyz],
  ['xyz-d50', fromXyzD50],
]);

/**
 * Channels from 0 to 255.
 * @param {Triple} rgb
 */
export function fromRgb(rgb) {
  return fromClippedSrgb(each(rgb, (value) => value / 255));
}

/** @param {Triple} hsl */
export function fromHsl([h, s, l]) {
  // Not over 100 % saturation: Chromium clamps it with commas, Firefox always, WebKit never.
  if (s > 100) {
    return null;
  }
  return fromClippedSrgb(hslToSrgb(h, Math.max(s, 0) / 100, l / 100));
}

/** @param {Triple} hwb */
export function fromHwb([h, w, b]) {
  // 0 to 100 %: Chromium clamps below, Tailwind's minifier above; WebKit and the spec don't.
  if (w < 0 || b < 0 || w > 100 || b > 100) {
    return null;
  }
  return fromSrgb(hwbToSrgb(h, w / 100, b / 100));
}

/** @param {Triple} lab */
export function fromLab([l, a, b]) {
  const fy = (clamp(l, 100) + 16) / 116;
  /** @param {number} value */
  const cube = (value) =>
    // Stryker disable next-line EqualityOperator: the two pieces meet at LAB_DELTA
    value > LAB_DELTA ? value ** 3 : (116 * value - 16) / LAB_KAPPA;
  return fromXyzD50([cube(fy + a / 500) * D50_WHITE.x, cube(fy), cube(fy - b / 200) * D50_WHITE.z]);
}

/** @param {Triple} lch */
export function fromLch([l, c, h]) {
  return fromLab([l, ...fromPolar(c, h)]);
}

/** @param {Triple} lab */
export function fromOklab([l, a, b]) {
  const lms = each(multiply(OKLAB_TO_LMS, [clamp(l, 1), a, b]), (value) => value ** 3);
  return fromXyz(multiply(LMS_TO_XYZ, lms));
}

/** @param {Triple} lch */
export function fromOklch([l, c, h]) {
  return fromOklab([l, ...fromPolar(c, h)]);
}

/** @param {Triple} rgb */
export function fromSrgb(rgb) {
  return fromXyz(multiply(SRGB_TO_XYZ, each(rgb, srgbToLinear)));
}

/**
 * Clipped, as every engine paints rgb(300 -20 0) and hsl(0 100% 150%).
 * @param {Triple} rgb
 */
function fromClippedSrgb(rgb) {
  return fromSrgb(each(rgb, (value) => clamp(value, 1)));
}

/** @param {Triple} xyz */
function fromXyzD50(xyz) {
  return fromXyz(multiply(D50_TO_D65, xyz));
}

/** @param {Triple} xyz */
function fromXyz(xyz) {
  return multiply(XYZ_TO_REC2020, xyz);
}

/**
 * @param {number} chroma
 * @param {number} hue
 * @returns {[number, number]}
 */
function fromPolar(chroma, hue) {
  const radius = Math.max(chroma, 0);
  const radians = (hue * Math.PI) / 180;
  return [radius * Math.cos(radians), radius * Math.sin(radians)];
}

/**
 * @param {number} hue
 * @param {number} saturation
 * @param {number} lightness
 * @returns {Triple}
 */
function hslToSrgb(hue, saturation, lightness) {
  const turned = ((hue % 360) + 360) % 360;
  const chroma = saturation * Math.min(lightness, 1 - lightness);
  /** @param {number} offset */
  const channel = (offset) => {
    const step = (offset + turned / 30) % 12;
    return lightness - chroma * Math.max(-1, Math.min(step - 3, 9 - step, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

/**
 * @param {number} hue
 * @param {number} white
 * @param {number} black
 * @returns {Triple}
 */
function hwbToSrgb(hue, white, black) {
  // Stryker disable next-line EqualityOperator: at exactly 100 % both branches give one grey
  if (white + black >= 1) {
    const grey = white / (white + black);
    return [grey, grey, grey];
  }
  return each(hslToSrgb(hue, 1, 0.5), (value) => value * (1 - white - black) + white);
}

/** @param {number} value */
function srgbToLinear(value) {
  const magnitude = Math.abs(value);
  if (magnitude <= 0.04045) {
    return value / 12.92;
  }
  return Math.sign(value) * ((magnitude + 0.055) / 1.055) ** 2.4;
}

/** @param {number} value */
function a98ToLinear(value) {
  return Math.sign(value) * Math.abs(value) ** (563 / 256);
}

/** @param {number} value */
function prophotoToLinear(value) {
  // Stryker disable next-line EqualityOperator: the two pieces meet at 1/32
  if (Math.abs(value) <= 16 / 512) {
    return value / 16;
  }
  return Math.sign(value) * Math.abs(value) ** 1.8;
}

/**
 * @param {Matrix} matrix
 * @param {Triple} vector
 * @returns {Triple}
 */
function multiply([first, second, third], vector) {
  return [dot(first, vector), dot(second, vector), dot(third, vector)];
}

/**
 * @param {Triple} row
 * @param {Triple} vector
 */
function dot(row, vector) {
  return row[0] * vector[0] + row[1] * vector[1] + row[2] * vector[2];
}

/**
 * @param {Triple} triple
 * @param {(value: number) => number} change
 * @returns {Triple}
 */
function each([first, second, third], change) {
  return [change(first), change(second), change(third)];
}

/**
 * @param {number} value
 * @param {number} max
 */
export function clamp(value, max) {
  return Math.min(Math.max(value, 0), max);
}
