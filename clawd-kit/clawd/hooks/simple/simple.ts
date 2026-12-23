// The simple strip: Clawd in falling snow. He runs and hops what comes his way while Claude works, wanders while you wait,
// naps after three quiet minutes, jumps when pressed. Orange (trees.ts) and blue (peaks.ts) are two looks of it.
// It knows nothing of Claude Code: register.tsx tells it what the session is doing and draws it.

export const ROWS = 6
export const GROUND = 5 // the ground line
export const FEET = 4 // the row his legs stand on
export const TICK_MS = 90
const HOME = 4 // his column while he runs
// After three quiet minutes he curls up asleep and the snow keeps falling at a quarter of the pace
// (one redraw in four). Before 0.3.0 the scene held still instead, which read as frozen.
const SETTLE_TICKS = Math.round(180_000 / TICK_MS)
const SLOW_EVERY = 4
// A little happy hop when a turn ends: crouch, up one row, down.
const HAPPY = [0, 1, 1, 0]
const LAND_TICKS = 2 // he squashes on landing
const BOB_EVERY = 10 // idle breathing: crouched for the last two ticks of every ten
// Ticks of turning around: when work starts with him off to the right he walks back facing left, then
// turns (eyes to the front) before he runs, rather than back-pedalling.
const TURN_TICKS = 2

export const DEFAULT = 0x01000000 // the terminal's own colour
const SNOW = 0xeef3f8
const FLAKES = ['✻', '✽', '✶', '✢', '*', '·', '·', '.']
const PUFF = '·'
const PUFF_TICKS = 3
const HEART = '♥'
const HEART_TICKS = 8
const HEART_COLOR = 0xff8fb1
const BANG = '!'
const BANG_TICKS = 8
const BANG_COLOR = 0xffd27c
const ZZZ = ['z', 'z', 'Z']
const EYE = 0x000000 // as on the welcome screen; left as holes they showed the window through

export type Part = { text: string; left: number; eyes: number[] } // eyes: the characters with one in them
export type Pose = 'stand' | 'step' | 'tuck' | 'apex' | 'crouch'
export type Eyes = 'open' | 'left' | 'right' | 'shut'
export type Cell = { dx: number; dy: number; glyph: string; fg: number; bg: number } // dy: rows above FEET
// big: it reaches his head's row, so he tucks his feet in to clear it
export type Thing = { cells: Cell[]; width: number; big: boolean; id: string; green: number }
export type Look = {
  ink: number // his colour
  width: number // his widest row
  top: number // the row of his top part, standing
  hop: number[] // lift per tick of a jump
  jumpAt: number[] // columns before a thing at which he takes off
  heartEvery: number // ticks a heart takes to rise a row
  far: number // the far snow, the ground, the score, the z
  ground: number
  score: number
  zzz: number
  sprite: (pose: Pose, eyes: Eyes) => Part[]
  pick: (strip: Simple, last: Thing | undefined) => Thing // the next thing in his way
}

type Flake = { x: number; y: number; v: number; glyph: string; color: number }

export const rand = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1))

// Clawd as pixels, turned into quadrant glyphs (2 x 2 pixels a cell).
export const GLYPH = ' ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█'
export const pxRow = (px: number, on: (i: number) => boolean) => Array.from({ length: px }, (_, i) => (on(i) ? '#' : '.')).join('')
/** A row of his pixels with his eyes in it, at these two places. */
export const withEyes = (row: string, ...at: number[]) => [...row].map((p, i) => (at.includes(i) ? 'o' : p)).join('')
/** Rows of pixels, two to a cell each way: # his coat, o an eye, . nothing. All else in an eye's cell is his coat, so black can go behind it. */
export function glyphRows(px: string[]): Part[] {
  const parts: Part[] = []
  for (let r = 0; r < px.length; r += 2) {
    let text = ''
    const eyes: number[] = []
    for (let c = 0; c < (px[r]?.length ?? 0); c += 2) {
      if (`${px[r]?.slice(c, c + 2)}${px[r + 1]?.slice(c, c + 2)}`.includes('o')) eyes.push(c / 2)
      const on = (y: number, x: number) => px[y]?.[x] === '#'
      text += GLYPH[(on(r, c) ? 1 : 0) | (on(r, c + 1) ? 2 : 0) | (on(r + 1, c) ? 4 : 0) | (on(r + 1, c + 1) ? 8 : 0)]
    }
    const left = text.length - text.trimStart().length
    parts.push({ text: text.trim(), left, eyes: eyes.map(c => c - left) })
  }
  return parts
}

// Gaps at fixed, uneven places along the ground, so it visibly moves while he runs.
const gapAt = (n: number) => (Math.imul(n, 2654435761) >>> 0) % 19 === 0

export class Simple {
  width = 0
  working = false
  x = HOME
  best = 0
  untilTall = 2 // trees until the next tall one: every 2 to 4
  private flakes: Flake[] = []
  private things: { x: number; passed: boolean; shape: Thing }[] = []
  private nextGap = 40
  private groundShift = 0
  private target = HOME
  private hop = -1 // index into hopSeq; -1 on the ground
  private hopSeq: number[]
  private tuckFeet = false // this jump clears a big tree: his feet tuck in at the top
  private step = 0
  private blink = 0
  private gaze = 0 // -1 looking left, 1 right
  private gazeTicks = 0
  private turning = 0
  private landing = 0
  private puff = 0
  private heart = 0
  private heartX = 0
  private bang = 0
  private asleep = false
  private zzz = 0
  private rest = 40 // ticks until he next wanders off
  private quiet = 0 // ticks since the last turn or press
  private score = 0

  constructor(public look: Look) {
    this.hopSeq = look.hop
  }

  /** Puts on the other look, where he is. */
  dress(look: Look) {
    if (look === this.look) return
    this.look = look
    this.things = []
    this.hop = -1
    if (this.width > 0) this.resize(this.width) // before the first draw there is no width to keep him inside
  }

  resize(columns: number) {
    this.width = columns
    this.flakes = Array.from({ length: Math.max(4, Math.floor(columns / 7)) }, () => this.newFlake(Math.random() * GROUND))
    this.things = this.things.filter(t => t.x < columns)
    this.x = Math.min(this.x, Math.max(0, columns - this.look.width))
    this.target = Math.min(this.target, Math.max(0, columns - this.look.width))
  }

  // What the session tells him.

  turnStart() {
    this.score = 0
    this.quiet = 0
  }
  turnEnd() {
    this.quiet = 0
    this.rest = rand(20, 60)
  }
  /** Brought back by /clawd, he is awake. */
  wake() {
    this.quiet = 0
  }
  /** Is Claude working? He notices the work start, and is pleased when it ends. */
  work(on: boolean) {
    if (on && !this.working) {
      this.bang = BANG_TICKS
      this.quiet = 0
      this.asleep = false
    } else if (!on && this.working && this.hop < 0) this.jump(HAPPY)
    this.working = on
  }
  press() {
    this.jump(this.look.hop)
    this.heart = HEART_TICKS
    this.heartX = this.x + this.look.width + 1
  }

  // `wake`: a press or work wakes him; his own idle hops must not, or he never falls asleep.
  // `tuck`: only a jump over a big tree tucks his feet in; the rest keep the legs out.
  private jump(seq: number[], wake = true, tuck = false) {
    if (this.hop < 0) {
      this.hop = 0
      this.hopSeq = seq
      this.tuckFeet = tuck
    }
    if (wake) {
      this.quiet = 0
      this.asleep = false
    }
  }

  private newFlake(y: number): Flake {
    const near = Math.random() < 0.6
    return {
      x: rand(0, Math.max(0, this.width - 1)),
      y,
      v: near ? 0.25 + Math.random() * 0.2 : 0.1 + Math.random() * 0.1,
      glyph: FLAKES[rand(0, FLAKES.length - 1)] ?? '*',
      color: near ? SNOW : this.look.far,
    }
  }

  private fall() {
    for (const [i, f] of this.flakes.entries()) {
      f.y += f.v
      if (Math.random() < 0.04) f.x = (f.x + (Math.random() < 0.5 ? -1 : 1) + this.width) % this.width
      if (f.y >= GROUND) this.flakes[i] = this.newFlake(0)
    }
  }

  /** Moves the scene on one tick; true when the band should redraw. */
  advance(): boolean {
    if (this.width === 0) return false
    const { hop: HOP, width: WIDTH, jumpAt } = this.look
    this.quiet = this.working ? 0 : this.quiet + 1
    const walking = this.x !== this.target
    this.asleep = !this.working && this.quiet > SETTLE_TICKS && this.hop < 0 && !walking
    if (this.asleep) {
      // He sleeps where he is, z drifting up; a press, /clawd or the next turn wakes him.
      this.blink = this.landing = this.puff = 0 // or the blink or landing he dozed off in would last the whole nap
      this.step += 1
      if (this.step % SLOW_EVERY !== 0) return false
      this.zzz += 1
      this.fall()
      return true
    }

    this.puff = Math.max(0, this.puff - 1)
    this.heart = Math.max(0, this.heart - 1)
    this.bang = Math.max(0, this.bang - 1)
    this.landing = Math.max(0, this.landing - 1)
    if (this.hop >= 0) {
      this.hop += 1
      if (this.hop >= this.hopSeq.length) {
        if (this.hopSeq === HOP) {
          this.landing = LAND_TICKS
          this.puff = PUFF_TICKS
        }
        this.hop = -1
      }
    }

    // Snow falls at half speed while you wait.
    if (this.working || this.quiet % 2 === 0) this.fall()

    if (this.working) {
      this.target = HOME
      if (this.x !== this.target)
        this.gaze = this.target > this.x ? 1 : -1 // he faces the way he walks
      else if (this.gaze < 0) {
        this.gaze = 0 // arrived facing left: turn around
        this.turning = TURN_TICKS
      } else if (this.turning > 0) {
        this.turning -= 1
        if (this.turning === 0) this.gaze = 1
      } else this.gaze = 1 // he runs to the right
      if (this.x === HOME && this.turning === 0 && this.gaze === 1) {
        this.groundShift += 2
        for (const t of this.things) {
          t.x -= 2
          if (!t.passed && t.x + t.shape.width < this.x) {
            t.passed = true
            this.score += 1
            this.best = Math.max(this.best, this.score)
          }
        }
        this.things = this.things.filter(t => t.x + t.shape.width > 0)
        const last = this.things[this.things.length - 1]
        if (last === undefined || last.x < this.width - this.nextGap) {
          this.things.push({ x: this.width, passed: false, shape: this.look.pick(this, last?.shape) })
          this.nextGap = rand(32, 70)
        }
        const next = this.things.find(t => jumpAt.includes(t.x - (this.x + WIDTH - 1)))
        if (this.hop < 0 && next !== undefined) this.jump(HOP, true, next.shape.big)
      }
    } else {
      this.things = []
      if (!walking && this.hop < 0) {
        this.rest -= 1
        if (this.rest <= 0) {
          this.rest = rand(60, 180)
          if (Math.random() < 0.25) this.jump(HOP, false)
          else this.target = rand(0, Math.max(0, this.width - WIDTH))
        }
        // now and then he looks around
        if (this.gazeTicks > 0) this.gazeTicks -= 1
        else if (this.gaze !== 0) this.gaze = 0
        else if (Math.random() < 0.01) {
          this.gaze = Math.random() < 0.5 ? -1 : 1
          this.gazeTicks = rand(15, 40)
        }
      } else if (walking) this.gaze = this.target > this.x ? 1 : -1
      if (this.hop < 0 && this.blink === 0 && Math.random() < 0.015) this.blink = 2
    }

    if (this.x !== this.target) this.x += this.x < this.target ? 1 : -1
    if (this.blink > 0) this.blink -= 1
    this.step += 1
    return true
  }

  /** Rows he is off the ground. */
  lift() {
    return this.hop >= 0 ? (this.hopSeq[this.hop] ?? 0) : 0
  }

  /** The strip as it goes on screen: the scene, and him laid over it. */
  draw(): Uint32Array {
    const words = this.scene()
    for (const { x, y, text, eyes } of this.body())
      for (const [i, glyph] of [...text].entries()) {
        if (y < 0 || y >= ROWS || x + i < 0 || x + i >= this.width) continue
        words.set([glyph.codePointAt(0) ?? 0x20, this.look.ink, eyes.includes(i) ? EYE : DEFAULT], (y * this.width + x + i) * 3)
      }
    return words
  }

  /** Is this cell part of him? */
  hits(x: number, y: number) {
    return this.body().some(row => row.y === y && x >= row.x && x < row.x + [...row.text].length)
  }

  /** His rows, where they are in the strip; a crouch or a jump's top leaves one empty. */
  private body() {
    return this.clawd().map(({ left, text, eyes }, r) => ({ x: this.x + left, y: this.look.top + r - this.lift(), text, eyes }))
  }

  /** Everything but him, three words a cell: glyph, colour, background. */
  scene(): Uint32Array {
    const { look, width, x } = this
    const words = new Uint32Array(width * ROWS * 3)
    for (let i = 0; i < width * ROWS; i += 1) {
      words[i * 3] = 0x20
      words[i * 3 + 1] = DEFAULT
      words[i * 3 + 2] = DEFAULT
    }
    const put = (cx: number, cy: number, glyph: string, color: number, back = DEFAULT) => {
      if (cx < 0 || cx >= width || cy < 0 || cy >= ROWS) return
      const i = (cy * width + cx) * 3
      words[i] = glyph.codePointAt(0) ?? 0x20
      words[i + 1] = color
      words[i + 2] = back
    }

    for (let cx = 0; cx < width; cx += 1) put(cx, GROUND, gapAt(cx + this.groundShift) ? ' ' : '▔', look.ground)
    for (const f of this.flakes) put(f.x, Math.floor(f.y), f.glyph, f.color)
    for (const t of this.things) for (const c of t.shape.cells) put(t.x + c.dx, FEET - c.dy, c.glyph, c.fg, c.bg)
    if (this.puff > 0) {
      put(x - 1, FEET, PUFF, look.ground)
      put(x + look.width, FEET, PUFF, look.ground)
    }
    if (this.heart > 0) put(this.heartX, look.top - Math.floor((HEART_TICKS - this.heart) / look.heartEvery), HEART, HEART_COLOR)
    if (this.bang > 0) put(x + Math.floor(look.width / 2), look.top - 1 - this.lift(), BANG, BANG_COLOR)
    if (this.asleep) {
      const i = this.zzz % ZZZ.length
      // drifting up to his right, or to his left when he naps against the right edge
      put(x + look.width + 2 < width ? x + look.width + i : x - 1 - i, FEET - 2 - i, ZZZ[i] ?? 'z', look.zzz)
    }
    if (this.best > 0 && width >= 40) {
      const pad = (n: number) => String(n).padStart(5, '0')
      const line = `HI ${pad(this.best)}  ${pad(this.score)}`
      for (const [i, ch] of [...line].entries()) put(width - line.length - 1 + i, 0, ch, look.score)
    }
    return words
  }

  /** Him, a part for each row. */
  clawd(): Part[] {
    const { sprite } = this.look
    const eyes: Eyes = this.asleep || this.blink > 0 ? 'shut' : this.gaze < 0 ? 'left' : this.gaze > 0 ? 'right' : 'open'
    if (this.asleep) return sprite('crouch', 'shut') // curled up
    const crouched =
      (this.hop >= 0 && this.lift() === 0) || // ready to spring, or the end of a happy hop
      this.landing > 0 ||
      (this.hop < 0 && !this.working && this.x === this.target && this.step % BOB_EVERY >= BOB_EVERY - 2) // breathing
    if (crouched) return sprite('crouch', eyes)
    if (this.hop >= 0) return sprite(this.lift() >= 2 && this.tuckFeet ? 'apex' : 'tuck', eyes) // in the air; over a big tree, feet in at the top
    const moving = (this.working && this.turning === 0) || this.x !== this.target // still while he turns
    return sprite(moving && this.step % 4 < 2 ? 'step' : 'stand', eyes)
  }
}
