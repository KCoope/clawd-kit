import { DEFAULT, FEET, glyphRows, pxRow, withEyes } from './simple'
import type { Cell, Look, Thing } from './simple'

// The blue look of the simple strip: a small Clawd hopping snow-capped mountains.

const CAP = 0xeaf2fb
const ROCK = 0x4a6c96
const ROCK_LOW = 0x34506f

// Clawd as pixels in quadrant glyphs (2 x 2 a cell): head; eyes with arms out; body; four legs.
// Crouch and squash are the whole sprite a pixel lower, legs tucked.
const PX = 14
const BLANK = pxRow(PX, () => false)
const HEAD_PX = pxRow(PX, i => i >= 2 && i <= 11)
const BODY_PX = HEAD_PX
const ARMS_PX = pxRow(PX, () => true)
const eyesPx = (gaze: number, shut: boolean) => (shut ? ARMS_PX : withEyes(ARMS_PX, 4 + gaze, 9 + gaze))
const LEGS_PX = pxRow(PX, i => [3, 5, 8, 10].includes(i))
const STEP_PX = pxRow(PX, i => [2, 4, 9, 11].includes(i))

const cells = (rows: [dx: number, dy: number, glyphs: string, color: number][]): Cell[] =>
  rows.flatMap(([dx, dy, glyphs, fg]) => [...glyphs].map((glyph, i) => ({ dx: dx + i, dy, glyph, fg, bg: DEFAULT })))
// A peak 3 rows high and 6 wide, and a hill 2 rows high and 4 wide.
const PEAK: Thing = {
  cells: cells([
    [2, 2, '▟▙', CAP],
    [1, 1, '▟██▙', ROCK],
    [0, 0, '▟████▙', ROCK_LOW],
  ]), // no snow streak down the face: as pixels it read as a rocket
  width: 6,
  big: false,
  id: 'peak',
  green: 0,
}
const HILL: Thing = {
  cells: cells([
    [1, 1, '▟▙', CAP],
    [0, 0, '▟██▙', ROCK_LOW],
  ]),
  width: 4,
  big: false,
  id: 'hill',
  green: 0,
}

export const PEAKS: Look = {
  ink: 0x7cc4ff,
  width: 7,
  top: FEET - 1,
  // A crouch, then up to three rows, which clears a peak. He takes off 3 or 4 columns before a mountain.
  hop: [0, 1, 2, 3, 3, 3, 3, 3, 3, 3, 2, 1],
  jumpAt: [3, 4],
  heartEvery: 2,
  far: 0x7f93ad,
  ground: 0xd9e4f0,
  score: 0x7fa6d6,
  zzz: 0x9ccbff,
  sprite: (pose, eyes) => {
    const face = eyesPx(eyes === 'left' ? -1 : eyes === 'right' ? 1 : 0, eyes === 'shut')
    if (pose === 'crouch') return glyphRows([BLANK, HEAD_PX, face, BODY_PX])
    return glyphRows([HEAD_PX, face, BODY_PX, pose === 'step' ? STEP_PX : LEGS_PX])
  },
  pick: () => (Math.random() < 0.6 ? PEAK : HILL),
}
