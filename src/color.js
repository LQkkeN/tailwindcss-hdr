import { NAMED_COLORS } from './named-colors.js';

// From the CSS Color 4 sample code, https://drafts.csswg.org/css-color-4/conversions.js
const SRGB_TO_XYZ = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
];
const P3_TO_XYZ = [
  [608311 / 1250200, 189793 / 714400, 198249 / 1000160],
  [35783 / 156275, 247089 / 357200, 198249 / 2500400],
  [0, 32229 / 714400, 5220557 / 5000800],
];
const A98_TO_XYZ = [
  [573536 / 994567, 263643 / 1420810, 187206 / 994567],
  [591459 / 1989134, 6239551 / 9945670, 374412 / 4972835],
  [53769 / 1989134, 351524 / 4972835, 4929758 / 4972835],
];
const PROPHOTO_TO_XYZ_D50 = [
  [0.7977666449006423, 0.13518129740053308, 0.0313477341283922],
  [0.2880748288194013, 0.711835234241873, 0.00008993693872564],
  [0, 0, 0.8251046025104602],
];
const D50_TO_D65 = [
  [0.955473421488075, -0.02309845494876471, 0.06325924320057072],
  [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323],
  [0.012314014864481998, -0.020507649298898964, 1.330365926242124],
];
const D50_WHITE = [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585];
const LAB_KAPPA = 24389 / 27;
const LAB_DELTA = 6 / 29;
const XYZ_TO_REC2020 = [
  [30757411 / 17917100, -6372589 / 17917100, -4539589 / 17917100],
  [-19765991 / 29648200, 47925759 / 29648200, 467509 / 29648200],
  [792561 / 44930125, -1921689 / 44930125, 42328811 / 44930125],
];
const OKLAB_TO_LMS = [
  [1, 0.3963377773761749, 0.2158037573099136],
  [1, -0.1055613458156586, -0.0638541728258133],
  [1, -0.0894841775298119, -1.2914855480194092],
];
const LMS_TO_XYZ = [
  [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
  [-0.0405757452148008, 1.112286803280317, -0.0717110580655164],
  [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816],
];

const NUMBER = String.raw`([+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?)`;
const AMOUNT = new RegExp(`^${NUMBER}(%?)$`);
const ANGLE = new RegExp(`^${NUMBER}(deg|rad|grad|turn)?$`);
const DEGREES = { deg: 1, rad: 180 / Math.PI, grad: 0.9, turn: 360 };
// Every syntax read here is ASCII; JavaScript's \s, trim() and toLowerCase() also take U+00A0,
// \v, U+FEFF and the Kelvin sign, which CSS rejects.
export const NOT_ASCII_CSS = /[^\t\n\f\r\x20-\x7e]/;

// Linear-light Rec. 2020 RGB, where 1 is SDR white, or null for var() and anything unread.
export function parseColor(input) {
  if (NOT_ASCII_CSS.test(input)) return null;
  const text = input.trim().toLowerCase();
  const named = NAMED_COLORS.get(text);
  if (named) return fromHex(named);
  if (text.startsWith('#')) return fromHex(text.slice(1));

  const call = /^([a-z-]+)\(([^()]*)\)$/.exec(text);
  if (!call) return null;
  const [, name, body] = call;

  const legacy = body.includes(',');
  if (legacy && !['rgb', 'rgba', 'hsl', 'hsla'].includes(name)) return null;
  // The comma syntax has no `none`: every engine rejects rgb(none, 255, 0).
  if (legacy && body.includes('none')) return null;
  const [channels, alphaText = '1', extra] = legacy ? [body] : body.split('/');
  if (extra !== undefined) return null;
  const tokens = legacy
    ? channels.split(',').map((token) => token.trim())
    : channels.trim().split(/\s+/);
  const alpha = amount(legacy && tokens.length === 4 ? tokens.pop() : alphaText.trim(), 1);
  if (legacy && !legacyChannelsValid(name, tokens)) return null;

  const rgb = toRec2020(name, tokens);
  if (!rgb?.every(Number.isFinite) || alpha === null) return null;
  return { rgb, alpha: clamp(alpha, 1) };
}

// Commas: rgb() wants all numbers or all percentages, hsl() percentages; engines drop the rest.
function legacyChannelsValid(name, tokens) {
  const percent = tokens.map((token) => token.endsWith('%'));
  if (name.startsWith('rgb')) return percent.every(Boolean) || !percent.some(Boolean);
  return percent[1] && percent[2];
}

function toRec2020(name, tokens) {
  if (name === 'color') return fromColorFunction(tokens);
  if (tokens.length !== 3) return null;

  if (name === 'rgb' || name === 'rgba') {
    const values = tokens.map((token) => amount(token, 255));
    return values.includes(null) ? null : fromClippedSrgb(values.map((value) => value / 255));
  }
  if (name === 'hsl' || name === 'hsla') {
    const [h, s, l] = [angle(tokens[0]), amount(tokens[1], 100), amount(tokens[2], 100)];
    // Not over 100 % saturation: Chromium clamps it with commas, Firefox always, WebKit never.
    if ([h, s, l].includes(null) || s > 100) return null;
    return fromClippedSrgb(hslToSrgb(h, Math.max(s, 0) / 100, l / 100));
  }
  if (name === 'hwb') {
    const [h, w, b] = [angle(tokens[0]), amount(tokens[1], 100), amount(tokens[2], 100)];
    // 0 to 100 %: Chromium clamps below, Tailwind's minifier above; WebKit and the spec don't.
    if ([h, w, b].includes(null) || w < 0 || b < 0 || w > 100 || b > 100) return null;
    return fromSrgb(hwbToSrgb(h, w / 100, b / 100));
  }
  if (name === 'lab') {
    const [l, a, b] = [amount(tokens[0], 100), amount(tokens[1], 125), amount(tokens[2], 125)];
    return [l, a, b].includes(null) ? null : fromLab([clamp(l, 100), a, b]);
  }
  if (name === 'lch') {
    const [l, c, h] = [amount(tokens[0], 100), amount(tokens[1], 150), angle(tokens[2])];
    return [l, c, h].includes(null) ? null : fromLab([clamp(l, 100), ...fromPolar(c, h)]);
  }
  if (name === 'oklab') {
    const [l, a, b] = [amount(tokens[0], 1), amount(tokens[1], 0.4), amount(tokens[2], 0.4)];
    return [l, a, b].includes(null) ? null : fromOklab([clamp(l, 1), a, b]);
  }
  if (name === 'oklch') {
    const [l, c, h] = [amount(tokens[0], 1), amount(tokens[1], 0.4), angle(tokens[2])];
    return [l, c, h].includes(null) ? null : fromOklab([clamp(l, 1), ...fromPolar(c, h)]);
  }
  return null;
}

function fromColorFunction([space, ...tokens]) {
  const values = tokens.map((token) => amount(token, 1));
  if (values.length !== 3 || values.includes(null)) return null;

  if (space === 'srgb') return fromSrgb(values);
  if (space === 'srgb-linear') return fromXyz(multiply(SRGB_TO_XYZ, values));
  if (space === 'display-p3') return fromXyz(multiply(P3_TO_XYZ, values.map(srgbToLinear)));
  if (space === 'display-p3-linear') return fromXyz(multiply(P3_TO_XYZ, values));
  if (space === 'a98-rgb') return fromXyz(multiply(A98_TO_XYZ, values.map(a98ToLinear)));
  if (space === 'prophoto-rgb')
    return fromXyzD50(multiply(PROPHOTO_TO_XYZ_D50, values.map(prophotoToLinear)));
  if (space === 'xyz' || space === 'xyz-d65') return fromXyz(values);
  if (space === 'xyz-d50') return fromXyzD50(values);
  // Not rec2020: Chromium and Firefox use the BT.2020 curve, the spec and WebKit gamma 2.4.
  return null;
}

function fromHex(hex) {
  if (!/^[0-9a-f]+$/.test(hex) || ![3, 4, 6, 8].includes(hex.length)) return null;
  const pairs = hex.length <= 4 ? [...hex].map((digit) => digit + digit) : hex.match(/../g);
  const [r, g, b, a = 255] = pairs.map((pair) => parseInt(pair, 16));
  return { rgb: fromSrgb([r / 255, g / 255, b / 255]), alpha: a / 255 };
}

function amount(token, hundredPercent) {
  if (token === 'none') return 0;
  const match = AMOUNT.exec(token);
  const value = match && Number(match[1]);
  if (!Number.isFinite(value)) return null;
  return match[2] ? (value / 100) * hundredPercent : value;
}

function angle(token) {
  if (token === 'none') return 0;
  const match = ANGLE.exec(token);
  const value = match && Number(match[1]);
  return Number.isFinite(value) ? value * DEGREES[match[2] ?? 'deg'] : null;
}

function clamp(value, max) {
  return Math.min(Math.max(value, 0), max);
}

function fromPolar(chroma, hue) {
  const c = Math.max(chroma, 0);
  const radians = (hue * Math.PI) / 180;
  return [c * Math.cos(radians), c * Math.sin(radians)];
}

function hslToSrgb(hue, saturation, lightness) {
  const h = ((hue % 360) + 360) % 360;
  const chroma = saturation * Math.min(lightness, 1 - lightness);
  const channel = (n) => {
    const k = (n + h / 30) % 12;
    return lightness - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [channel(0), channel(8), channel(4)];
}

function hwbToSrgb(hue, white, black) {
  // Stryker disable next-line EqualityOperator: at exactly 100 % both branches give one grey
  if (white + black >= 1) return Array(3).fill(white / (white + black));
  return hslToSrgb(hue, 1, 0.5).map((value) => value * (1 - white - black) + white);
}

// Clipped, as every engine paints rgb(300 -20 0) and hsl(0 100% 150%).
function fromClippedSrgb(rgb) {
  return fromSrgb(rgb.map((value) => clamp(value, 1)));
}

function fromSrgb(rgb) {
  return fromXyz(multiply(SRGB_TO_XYZ, rgb.map(srgbToLinear)));
}

function fromLab([lightness, a, b]) {
  const fy = (lightness + 16) / 116;
  // Stryker disable next-line EqualityOperator: the two pieces meet at LAB_DELTA
  const cube = (f) => (f > LAB_DELTA ? f ** 3 : (116 * f - 16) / LAB_KAPPA);
  const xyz = [cube(fy + a / 500), cube(fy), cube(fy - b / 200)];
  return fromXyzD50(xyz.map((value, index) => value * D50_WHITE[index]));
}

function fromOklab(lab) {
  const lms = multiply(OKLAB_TO_LMS, lab).map((value) => value ** 3);
  return fromXyz(multiply(LMS_TO_XYZ, lms));
}

function fromXyzD50(xyz) {
  return fromXyz(multiply(D50_TO_D65, xyz));
}

function fromXyz(xyz) {
  return multiply(XYZ_TO_REC2020, xyz);
}

function srgbToLinear(value) {
  const magnitude = Math.abs(value);
  if (magnitude <= 0.04045) return value / 12.92;
  return Math.sign(value) * ((magnitude + 0.055) / 1.055) ** 2.4;
}

function a98ToLinear(value) {
  return Math.sign(value) * Math.abs(value) ** (563 / 256);
}

function prophotoToLinear(value) {
  // Stryker disable next-line EqualityOperator: the two pieces meet at 1/32
  if (Math.abs(value) <= 16 / 512) return value / 16;
  return Math.sign(value) * Math.abs(value) ** 1.8;
}

function multiply(matrix, vector) {
  return matrix.map((row) => row[0] * vector[0] + row[1] * vector[1] + row[2] * vector[2]);
}
