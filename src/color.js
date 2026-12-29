// @ts-check
import { NAMED_COLORS } from './named-colors.js';
import * as rec2020 from './rec2020.js';

/** @import { Triple } from './rec2020.js' */

const AMOUNT = /^(?<number>[+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?)%?$/u;
const ANGLE = /^(?<number>[+-]?(?:\d*\.\d+|\d+)(?:e[+-]?\d+)?)(?<unit>deg|rad|grad|turn)?$/u;
const DEGREES = { deg: 1, rad: 180 / Math.PI, grad: 0.9, turn: 360 };
// Every syntax read here is ASCII; JavaScript's \s, trim() and toLowerCase() also take U+00A0,
// \v, U+FEFF and the Kelvin sign, which CSS rejects.
export const NOT_ASCII_CSS = /[^\t\n\f\r\x20-\x7e]/u;

/**
 * @typedef {object} Reader
 * @property {((token: string) => number | null)[]} channels
 * @property {(channels: Triple) => Triple | null} toRec2020 Null where the engines disagree.
 * @property {(tokens: string[]) => boolean} [takesCommas] Without it, no commas at all.
 */

/** @type {Reader} */
const RGB = {
  channels: [amountOf(255), amountOf(255), amountOf(255)],
  toRec2020: rec2020.fromRgb,
  // All numbers or all percentages; engines drop a mix.
  takesCommas: (tokens) => new Set(tokens.map(isPercentage)).size === 1,
};
/** @type {Reader} */
const HSL = {
  channels: [angle, amountOf(100), amountOf(100)],
  toRec2020: rec2020.fromHsl,
  takesCommas: (tokens) => tokens.slice(1).every(isPercentage),
};
/** @type {Map<string, Reader>} */
const FUNCTIONS = new Map([
  ['rgb', RGB],
  ['rgba', RGB],
  ['hsl', HSL],
  ['hsla', HSL],
  ['hwb', { channels: [angle, amountOf(100), amountOf(100)], toRec2020: rec2020.fromHwb }],
  ['lab', { channels: [amountOf(100), amountOf(125), amountOf(125)], toRec2020: rec2020.fromLab }],
  ['lch', { channels: [amountOf(100), amountOf(150), angle], toRec2020: rec2020.fromLch }],
  [
    'oklab',
    { channels: [amountOf(1), amountOf(0.4), amountOf(0.4)], toRec2020: rec2020.fromOklab },
  ],
  ['oklch', { channels: [amountOf(1), amountOf(0.4), angle], toRec2020: rec2020.fromOklch }],
]);

/**
 * Linear-light Rec. 2020 RGB, where 1 is SDR white, or null for var() and anything unread.
 * @param {string} input
 */
export function parseColor(input) {
  if (NOT_ASCII_CSS.test(input)) {
    return null;
  }
  const text = input.trim().toLowerCase();
  const hex = text.startsWith('#') ? text.slice(1) : NAMED_COLORS.get(text);
  return hex === undefined ? fromCall(text) : fromHex(hex);
}

/** @param {string} hex */
function fromHex(hex) {
  if (!/^(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/u.test(hex)) {
    return null;
  }
  const pairs = hex.length <= 4 ? hex.replaceAll(/./gu, '$&$&') : hex;
  /** @param {number} start */
  const channel = (start) =>
    // eslint-disable-next-line no-restricted-globals -- the digits are matched above
    parseInt(pairs.slice(start, start + 2), 16) / 255;
  return {
    rgb: rec2020.fromSrgb([channel(0), channel(2), channel(4)]),
    alpha: pairs.length === 8 ? channel(6) : 1,
  };
}

/** @param {string} text */
function fromCall(text) {
  const call = splitCall(text);
  if (!call) {
    return null;
  }
  const { name, tokens } = call;
  const rgb = name === 'color' ? fromSpace(tokens) : fromFunction(name, tokens);
  const alpha = amount(call.alpha, 1);
  if (!rgb || !rgb.every(Number.isFinite) || alpha === null) {
    return null;
  }
  return { rgb, alpha: rec2020.clamp(alpha, 1) };
}

/** @param {string} text */
function splitCall(text) {
  const match = /^(?<name>[a-z-]+)\((?<body>[^()]*)\)$/u.exec(text);
  if (!match) {
    return null;
  }
  const { name, body } = /** @type {{ name: string, body: string }} */ (match.groups);
  const parts = body.includes(',') ? splitAtCommas(name, body) : splitAtSpaces(body);
  return parts && { name, ...parts };
}

/**
 * @param {string} name
 * @param {string} body
 */
function splitAtCommas(name, body) {
  const all = body.split(',').map((token) => token.trim());
  const tokens = all.slice(0, 3);
  const [alpha = '1', ...extra] = all.slice(3);
  // The comma syntax has no `none`: every engine rejects rgb(none, 255, 0).
  if (extra.length > 0 || all.includes('none')) {
    return null;
  }
  return FUNCTIONS.get(name)?.takesCommas?.(tokens) === true ? { tokens, alpha } : null;
}

/** @param {string} body */
function splitAtSpaces(body) {
  // split() gives one part or more.
  const [channels, alpha = '1', ...extra] = /** @type {[string, ...string[]]} */ (body.split('/'));
  if (extra.length > 0) {
    return null;
  }
  return { tokens: channels.trim().split(/\s+/u), alpha: alpha.trim() };
}

/**
 * @param {string} name
 * @param {string[]} tokens
 */
function fromFunction(name, tokens) {
  const reader = FUNCTIONS.get(name);
  if (!reader) {
    return null;
  }
  const channels = tokens.map((token, index) => reader.channels[index]?.(token) ?? null);
  return isTriple(channels) ? reader.toRec2020(channels) : null;
}

/** @param {string[]} tokens */
function fromSpace(tokens) {
  // split() gives one token or more.
  const [space, ...amounts] = /** @type {[string, ...string[]]} */ (tokens);
  const toRec2020 = rec2020.SPACES.get(space);
  const channels = amounts.map(amountOf(1));
  return toRec2020 && isTriple(channels) ? toRec2020(channels) : null;
}

/**
 * @param {(number | null)[]} channels
 * @returns {channels is Triple}
 */
function isTriple(channels) {
  return channels.length === 3 && !channels.includes(null);
}

/** @param {string} token */
function isPercentage(token) {
  return token.endsWith('%');
}

/** @param {number} hundredPercent */
function amountOf(hundredPercent) {
  /** @param {string} token */
  return (token) => amount(token, hundredPercent);
}

/**
 * @param {string} token
 * @param {number} hundredPercent
 */
function amount(token, hundredPercent) {
  if (token === 'none') {
    return 0;
  }
  // eslint-disable-next-line no-restricted-syntax -- AMOUNT matches the digits, or this is NaN
  const value = Number(AMOUNT.exec(token)?.[1]);
  if (!Number.isFinite(value)) {
    return null;
  }
  return isPercentage(token) ? (value / 100) * hundredPercent : value;
}

/** @param {string} token */
function angle(token) {
  if (token === 'none') {
    return 0;
  }
  const match = ANGLE.exec(token);
  // eslint-disable-next-line no-restricted-syntax -- ANGLE matches the digits, or this is NaN
  const value = Number(match?.[1]);
  const unit = /** @type {keyof typeof DEGREES} */ (match?.[2] ?? 'deg');
  return Number.isFinite(value) ? value * DEGREES[unit] : null;
}
