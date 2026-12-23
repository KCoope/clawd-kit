// The arithmetic of terminal cells: what a block covers, how two colours mix, and what counts as air. A cell is three numbers:
// its character, its ink and its paper.
import { SHARE, WING, isShade } from './palette.js'

export const ROWS = 7 // the strip
export const DEFAULT = 0x01000000 // the terminal's own colour
export const SPACE = 0x20
export const UPPER = 0x2580
export const LOWER = 0x2584
export const VIEW = 78
export const WIDE = VIEW + WING * 2

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const ease = t => {
  const c = clamp(t, 0, 1)
  return c * c * (3 - 2 * c)
}
export const hash = n => {
  let t = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  t ^= t >>> 13
  t = Math.imul(t, 0xc2b2ae35)
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296
}
/** Which quarters of a cell its glyph fills, 0 to 1 each: upper left, upper right, lower left, lower right. */
export function fills(code) {
  if (code === 0x2588) return [1, 1, 1, 1]
  if (code === 0x2580) return [1, 1, 0, 0]
  if (code > 0x2580 && code < 0x2588) {
    const n = (code - 0x2580) / 4
    const low = Math.min(1, n)
    const high = Math.max(0, n - 1)
    return [high, high, low, low]
  }
  if (code > 0x2588 && code < 0x2590) {
    const n = (0x2590 - code) / 4
    const left = Math.min(1, n)
    const right = Math.max(0, n - 1)
    return [left, right, left, right]
  }
  if (code === 0x2590) return [0, 1, 0, 1]
  if (code >= 0x2596 && code <= 0x259f) {
    const m = [4, 8, 1, 13, 9, 7, 11, 2, 6, 14][code - 0x2596]
    return [m & 1, (m >> 1) & 1, (m >> 2) & 1, (m >> 3) & 1]
  }
  if (isShade(code)) return [0, 0, 0, 0].fill(SHARE[code])
  return [0, 0, 0, 0]
}
export const COVER = new Map()
export const cover = code => {
  let c = COVER.get(code)
  if (!c) COVER.set(code, (c = fills(code)))
  return c
}
/** a towards b by k, in steps of six so a fade doesn't use up the terminal's colours. */
export const blend = (a, b, k) => {
  const one = s => {
    const x = (a >> s) & 255
    const y = (b >> s) & 255
    return Math.min(255, Math.round((x + (y - x) * k) / 6) * 6) << s
  }
  return one(16) | one(8) | one(0)
}
export const lighter = (a, b) =>
  (Math.max(a >> 16, b >> 16) << 16) | (Math.max((a >> 8) & 255, (b >> 8) & 255) << 8) | Math.max(a & 255, b & 255)
export const AIR = 0x2800 // an empty braille cell: how a packed place marks lit air, against something solid
// each block glyph and the one that fills the rest of the cell
export const OTHER = new Map(
  [
    [0x2580, 0x2584],
    [0x258c, 0x2590],
    [0x2596, 0x259c],
    [0x2597, 0x259b],
    [0x2598, 0x259f],
    [0x259d, 0x2599],
    [0x259a, 0x259e],
  ].flatMap(([a, b]) => [
    [a, b],
    [b, a],
  ]),
)
// Git Bash's window (mintty) takes a block that fills the right of its cell for one too wide to fit, and repaints the row
// from there to whatever changed, on every draw. Three have a twin with the colours swapped; the others give their odd
// quarter to the other three. That is 10 to 25 cells a scene, and in a maximized window a draw costs a third as much.
export const TWIN = new Map([
  [0x2590, 0x258c],
  [0x259c, 0x2596],
  [0x259f, 0x2598],
])
export const SOFT = new Map([
  [0x2597, false],
  [0x259d, false],
  [0x2599, true],
  [0x259b, true],
  [0x259a, null],
  [0x259e, null],
]) // is it mostly ink
export const COAT = {
  orange: v => v < DEFAULT && v >> 16 > 120 && v >> 16 > ((v >> 8) & 255) * 1.4,
  blue: v => v < DEFAULT && (v & 255) > 150 && (v & 255) > (v >> 16) * 1.4,
} // is it his own colour
export const dim = v => (v >> 16) + ((v >> 8) & 255) + (v & 255) < 130
export const airy = (place, i, back) => (place[i] >= AIR && place[i] < 0x2900) || (place[i] === SPACE && place[i + 2] === back)
export const loose = code => code === SPACE || isShade(code) || code === UPPER || code === LOWER || (code >= 0x2800 && code < 0x2900) // what sky and glow are drawn with
/** Two halves of glowing air: at most two shades apart, which nothing solid is. */
export const hazy = (a, b) =>
  Math.abs((a >> 16) - (b >> 16)) <= 34 && Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) <= 34 && Math.abs((a & 255) - (b & 255)) <= 34
export const shown = v => ((v >> 4) & 0x0f0f0f) === (v & 0x0f0f0f) // already one of the terminal's colours
export const bright = v => v < DEFAULT && (v >> 16) + ((v >> 8) & 255) + (v & 255) > 340 // no glow is this strong
export const solid = (cells, i) => !loose(cells[i]) || (cells[i] < AIR && (bright(cells[i + 1]) || bright(cells[i + 2])))
export const bytes = text => (Uint8Array.fromBase64 ? Uint8Array.fromBase64(text) : Uint8Array.from(atob(text), c => c.charCodeAt(0)))
