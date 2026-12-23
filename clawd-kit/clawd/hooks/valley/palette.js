// The colours a mod's drawing area really shows. Claude Code 2.1.356 rounds each channel there to 16 steps (multiples of
// 17; measured 2026-12-22, not in its docs), which turns warm darks grey. Picking the closest of those colours by eye,
// hue before brightness, keeps the night warm, and the README's pictures show exactly what the terminal will.

export const NIGHTS = { orange: 0x211812, blue: 0x0f1724 }
export let NIGHT = NIGHTS.orange // the window colour the art is drawn against; shown exactly, as the terminal's own colour
const STEP = 17
const HUE = 1.7 // how much more a change of hue counts than a change of brightness

const linear = Float64Array.from({ length: 256 }, (_, v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4))
const eye = (r, g, b) => {
  // OKLab: distances that match what people see
  const R = linear[r]
  const G = linear[g]
  const B = linear[b]
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B)
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B)
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    (1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s) * HUE,
    (0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s) * HUE,
  ]
}
const seen = new Map()
let home = eye(NIGHT >> 16, (NIGHT >> 8) & 255, NIGHT & 255)

/** The closest colour the terminal shows; plain night stays night when `air` says the cell may be see-through. */
export function snap(colour, air = false) {
  const key = air ? colour + 0x1000000 : colour
  const known = seen.get(key)
  if (known !== undefined) return known
  const r = colour >> 16
  const g = (colour >> 8) & 255
  const b = colour & 255
  const want = eye(r, g, b)
  // a warm glow never turns olive on its way down, and moonlight stays plain grey instead of red
  const warm = air && r - g > 3 && r > b
  const plain = air && Math.max(r, g, b) - Math.min(r, g, b) < 14
  let best = 0
  let low = Infinity
  for (let i = 0; i < 8; i++) {
    const R = Math.min(15, Math.floor(r / STEP) + (i & 1)) * STEP
    const G = Math.min(15, Math.floor(g / STEP) + ((i >> 1) & 1)) * STEP
    const B = Math.min(15, Math.floor(b / STEP) + (i >> 2)) * STEP
    if (plain ? R !== G || G !== B : warm && R <= G) continue
    const e = eye(R, G, B)
    const d = (e[0] - want[0]) ** 2 + (e[1] - want[1]) ** 2 + (e[2] - want[2]) ** 2
    if (d < low) {
      low = d
      best = (R << 16) | (G << 8) | B
    }
  }
  if (air && (home[0] - want[0]) ** 2 + (home[1] - want[1]) ** 2 + (home[2] - want[2]) ** 2 <= low) best = NIGHT
  seen.set(key, best)
  return best
}

// Sixteen steps a channel leave a glow in three flat patches (2026-12-22). A shade character mixes its ink into its paper
// by 25, 37 or 62 percent, and mintty draws that as one even colour, so a flat cell can sit between two of
// the steps. Elsewhere the same characters are a pattern of dots: there the player turns them back into plain cells.
const DEFAULT = 0x01000000
export const SHARE = { 0x2591: 0.25, 0x2592: 0.37, 0x2593: 0.62 }
export const isShade = code => code >= 0x2591 && code <= 0x2593
/** The one colour a shade cell shows. */
export function flat(code, ink, paper) {
  const k = SHARE[code]
  const a = ink >= DEFAULT ? NIGHT : ink
  const b = paper >= DEFAULT ? NIGHT : paper
  const one = s => Math.round(((b >> s) & 255) + (((a >> s) & 255) - ((b >> s) & 255)) * k) << s
  return one(16) | one(8) | one(0)
}
const apart = (e, w) => (e[0] - w[0]) ** 2 + (e[1] - w[1]) ** 2 + (e[2] - w[2]) ** 2
const mixes = new Map()
/** The cell that comes closest to one flat colour: [character, ink, paper, how far off]. Night itself is the window's own. */
export function mix(colour) {
  let best = mixes.get(colour)
  if (best) return best
  const want = eye(colour >> 16, (colour >> 8) & 255, colour & 255)
  const near = []
  for (let i = 0; i < 8; i++) {
    const one = (s, bit) => Math.min(15, Math.floor(((colour >> s) & 255) / STEP) + bit) * STEP
    near.push((one(16, i & 1) << 16) | (one(8, (i >> 1) & 1) << 8) | one(0, i >> 2))
  }
  best = [0x20, DEFAULT, DEFAULT, apart(home, want)]
  const papers = [DEFAULT, ...near]
  for (const paper of near) {
    const d = apart(eye(paper >> 16, (paper >> 8) & 255, paper & 255), want)
    if (d < best[3]) best = [0x20, paper, paper, d]
  }
  for (const ink of near)
    for (const paper of papers)
      if (ink !== paper)
        for (const code of [0x2591, 0x2592, 0x2593]) {
          const v = flat(code, ink, paper)
          const d = apart(eye(v >> 16, (v >> 8) & 255, v & 255), want)
          if (d < best[3] - 1e-9) best = [code, ink, paper, d]
        }
  mixes.set(colour, best)
  return best
}
/** Changes the night everything is seen against: brown for the orange Clawd, navy for the blue one. */
export function nightfall(colour) {
  if (NIGHT === NIGHTS[colour]) return
  NIGHT = NIGHTS[colour]
  home = eye(NIGHT >> 16, (NIGHT >> 8) & 255, NIGHT & 255)
  seen.clear()
  mixes.clear()
}
/** How far two colours are apart to the eye. */
export const gap = (a, b) => apart(eye(a >> 16, (a >> 8) & 255, a & 255), eye(b >> 16, (b >> 8) & 255, b & 255))

/** Columns of scenery packed on each side of the 78 the show is staged in: 418 in all, a maximized window on a wide screen. */
export const WING = 170
