import { DEFAULT, FEET, GLYPH, glyphRows, pxRow, rand } from './simple'
import type { Cell, Look, Thing } from './simple'

// The orange look of the simple strip: Clawd hopping pines. Six trees, young ones with no trunk, a tall one in every
// 2 to 4 a little taller than him; he stands on the snow and tucks his feet in at the top of a jump to clear them.

const PINE = 0x4f8f5a
const PINE_TOP = 0x7fb38a
const TRUNK = 0x8b5e3c

// Clawd as pixels: an 18 x 6 grid holding the original Clawd (` ▐▛███▜▌` / `▝▜█████▛▘` / `  ▘▘ ▝▝`). Standing, the
// grid puts him one pixel lower than the original rows, so his legs meet the snow the trees stand on. The same shape
// crouches with his legs hidden (before a jump, landing, breathing, asleep; the original two rows exactly), tucks his
// feet in at the top of a jump, and moves his eyes to look where he goes.
const PX = 18
const BLANK = pxRow(PX, () => false)
const HEAD_PX = pxRow(PX, i => i >= 3 && i <= 14)
const ARMS_PX = pxRow(PX, i => i >= 1 && i <= 16)
const BODY_PX = HEAD_PX
const eyesPx = (gaze: number, shut: boolean) =>
  pxRow(PX, i => i >= 3 && i <= 14 && (shut || (i !== 5 + gaze && i !== 12 + gaze)))
const LEGS_PX = pxRow(PX, i => [4, 6, 11, 13].includes(i))
const STEP_PX = pxRow(PX, i => [5, 7, 10, 12].includes(i))
const TUCK_PX = pxRow(PX, i => [5, 6, 11, 12].includes(i)) // on the way up and down

// Trees as pixels on the same 2 x 2 grid as Clawd, one letter a pixel: l lit upper branches,
// g lower branches, t trunk, . nothing. A cell shows at most two colours (its glyph's and its
// background), so a design needing three in one cell is refused at load (GOTCHAS 13): the light and
// dark tiers change on a cell row, and a trunk fills a whole cell in the middle of a tree an odd
// number of cells wide. Young trees keep their branches to the snow and show no trunk; bigger ones
// show more. The tall ones (6 pixels) stand a pixel taller than Clawd; 6 is the most a jump clears.
// Each tree takes one of three greens.
const GREENS: Record<string, number>[] = [
  { l: PINE_TOP, g: PINE }, // pine, the 0.3.0 colours
  { l: 0x6da693, g: 0x3b7560 }, // fir
  { l: 0x9dc27c, g: 0x5e934e }, // spring
]
const SHORT_TREES = [
  ['..ll..', '.gggg.', 'gggggg'], // tiny
  ['....ll....', '...llll...', '..gggggg..', '.gggggggg.'], // young
  ['....ll....', '...llll...', '..llllll..', '.gggggggg.', '....tt....'], // level with his head
]
const TALL_TREES = [
  ['..ll..', '.llll.', '.gggg.', 'gggggg', 'gggggg', '..tt..'], // slim
  ['....ll....', '...llll...', '..gggggg..', '...gggg...', '.gggggggg.', '....tt....'], // tiered
  ['....ll....', '...llll...', '..gggggg..', '.gggggggg.', '....tt....', '....tt....'], // bare trunk
]

function treeShape(design: string[], id: string, green: number): Thing {
  const palette: Record<string, number> = { ...GREENS[green], t: TRUNK }
  const width = (design[0]?.length ?? 0) / 2
  if (!Number.isInteger(width) || design.some(r => r.length !== width * 2) || design.length > 6) {
    throw new Error('a tree is an even number of pixels wide, every row the same, at most 6 tall')
  }
  const px = design.length % 2 === 0 ? design : ['.'.repeat(width * 2), ...design] // pairs rows from the top
  const rows = px.length / 2
  const cells: Cell[] = []
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < width; c += 1) {
      // upper left, upper right, lower left, lower right: the bit order of GLYPH
      const quad = [px[2 * r]?.[2 * c], px[2 * r]?.[2 * c + 1], px[2 * r + 1]?.[2 * c], px[2 * r + 1]?.[2 * c + 1]].map(p => p ?? '.')
      const colours = [...new Set(quad.filter(p => p !== '.'))]
      if (colours.length === 0) continue
      if (colours.length + (quad.includes('.') ? 1 : 0) > 2) throw new Error(`tree cell ${r},${c} needs three colours`)
      const front = colours[0] ?? 'g'
      const back = colours[1]
      const mask = quad.reduce((m, p, i) => (p === front ? m | (1 << i) : m), 0)
      cells.push({
        dx: c,
        dy: rows - 1 - r,
        glyph: GLYPH[mask] ?? ' ',
        fg: palette[front] ?? PINE,
        bg: back === undefined ? DEFAULT : palette[back] ?? PINE,
      })
    }
  }
  return { cells, width, big: design.length >= 5, id, green }
}
// every shape in every green: SHORT[shape][green]
const SHORT = SHORT_TREES.map((d, i) => GREENS.map((_, g) => treeShape(d, `short ${i}`, g)))
const TALL = TALL_TREES.map((d, i) => GREENS.map((_, g) => treeShape(d, `tall ${i}`, g)))

// A tree from the pool, never the same shape or the same green as the one before it.
function pickTree(pool: Thing[][], last: Thing | undefined): Thing {
  const shapes = pool.filter(s => s[0]?.id !== last?.id)
  const greens = (shapes[rand(0, shapes.length - 1)] ?? []).filter(s => s.green !== last?.green)
  const pick = greens[rand(0, greens.length - 1)]
  if (pick === undefined) throw new Error('a tree pool is empty')
  return pick
}

export const TREES: Look = {
  ink: '#d97757',
  width: 9,
  top: FEET - 2,
  // A crouch first (anticipation), then up two rows. Over a big tree his feet tuck in at the top, which clears it by a
  // hair. He crouches 4 or 5 columns before a tree: at lift 1 his arms reach the column in front of him, and the slim
  // tree's top row starts at its left edge, so 2 or 3 clipped it. The test checks every frame for an overlap.
  hop: [0, 1, 2, 2, 2, 2, 2, 2, 2, 1],
  jumpAt: [4, 5],
  heartEvery: 3,
  far: 0x8f9aa6,
  ground: 0xd9dfe6,
  score: 0xa87a5f,
  zzz: 0xf0a27e,
  sprite: (pose, eyes) => {
    const face = eyesPx(eyes === 'left' ? -1 : eyes === 'right' ? 1 : 0, eyes === 'shut')
    // crouch and apex leave one row empty: his top row or his legs row
    if (pose === 'crouch') return glyphRows([BLANK, BLANK, HEAD_PX, face, ARMS_PX, BODY_PX])
    if (pose === 'apex') return glyphRows([HEAD_PX, face, ARMS_PX, BODY_PX, BLANK, BLANK])
    const legs = pose === 'step' ? STEP_PX : pose === 'tuck' ? TUCK_PX : LEGS_PX
    return glyphRows([BLANK, HEAD_PX, face, ARMS_PX, BODY_PX, legs])
  },
  pick: (strip, last) => {
    strip.untilTall -= 1
    const tree = pickTree(strip.untilTall <= 0 ? TALL : SHORT, last)
    if (strip.untilTall <= 0) strip.untilTall = rand(2, 4)
    return tree
  },
}
