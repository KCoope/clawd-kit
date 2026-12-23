// Clawd's valley: plays the packed frames, decides which show is on, and lays the snow, stars and helpers over it.
// It knows nothing of Claude Code: register.tsx tells it what the session is doing, and the README's pictures are recorded from it too.
import * as blue from './clips/blue/index.js'
import * as orange from './clips/orange/index.js'
import { NIGHT, SHARE, WING, flat, isShade, mix, nightfall, snap } from './palette.js'

const PACKS = { orange, blue }

export const ROWS = 7 // the strip
export const RUN_ROWS = 24 // the big run opens it up to this
export const RUN_NEEDS = 14 // rows the big run needs, or it is skipped; fullscreen mode gives a band about two fifths of the window
export const LEAST_COLUMNS = 40
const DEFAULT = 0x01000000 // the terminal's own colour
const SPACE = 0x20
const UPPER = 0x2580
const LOWER = 0x2584
const DUSK = 0x333344 // the mountains in one colour, and their snow
const CAP = 0xaabbdd
const VIEW = 78
const WIDE = VIEW + WING * 2
const HOLD = 5 // seconds a working scene stays before another may take over
const LINGER = 4 // seconds a tool's scene outlasts the tool, so quick calls don't flicker
const IDEA_AFTER = 4 // seconds of thinking that earn the light bulb
const NAP_AFTER = 180
const ASK_FOR = 90 // seconds he waves after a turn that ended on a question
const DOTS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80]
const HEART = 0x2665
const HEART_COLOUR = 0xff8fb1
const SLEEP_COLOUR = { orange: 0xf0a27e, blue: 0x9ccbff }
const DOOR = 16 // the cabin's door and the edge of the woods, in columns of the view
const WOODS = 65

/** Which scene a tool gets. Making a new file is magic; everything that changes or runs something is the anvil. */
export function sceneFor(tool) {
  if (/^(Read|Grep|Glob|LS|LSP|NotebookRead|ToolSearch)$/.test(tool)) return 'search'
  if (/^Web(Search|Fetch)$/.test(tool)) return 'web'
  if (tool === 'Write') return 'magic'
  if (/^(Agent|Task|Workflow)$/.test(tool)) return 'helpers'
  return 'forge'
}
/** The fire's size, 0 to 4, from the share of the usage limit still left. */
export const fireFor = left => (left > 80 ? 4 : left > 60 ? 3 : left > 35 ? 2 : left > 10 ? 1 : 0)

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
const ease = t => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c) }
const hash = n => { let t = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); t ^= t >>> 13; t = Math.imul(t, 0xc2b2ae35); return ((t ^ (t >>> 16)) >>> 0) / 4294967296 }
/** Which quarters of a cell its glyph fills, 0 to 1 each: upper left, upper right, lower left, lower right. */
function fills(code) {
  if (code === 0x2588) return [1, 1, 1, 1]
  if (code === 0x2580) return [1, 1, 0, 0]
  if (code > 0x2580 && code < 0x2588) { const n = (code - 0x2580) / 4, low = Math.min(1, n), high = Math.max(0, n - 1); return [high, high, low, low] }
  if (code > 0x2588 && code < 0x2590) { const n = (0x2590 - code) / 4, left = Math.min(1, n), right = Math.max(0, n - 1); return [left, right, left, right] }
  if (code === 0x2590) return [0, 1, 0, 1]
  if (code >= 0x2596 && code <= 0x259f) { const m = [4, 8, 1, 13, 9, 7, 11, 2, 6, 14][code - 0x2596]; return [m & 1, (m >> 1) & 1, (m >> 2) & 1, (m >> 3) & 1] }
  if (isShade(code)) return [0, 0, 0, 0].fill(SHARE[code])
  return [0, 0, 0, 0]
}
const COVER = new Map()
const cover = code => { let c = COVER.get(code); if (!c) COVER.set(code, (c = fills(code))); return c }
/** a towards b by k, in steps of six so a fade doesn't use up the terminal's colours. */
const blend = (a, b, k) => {
  const one = s => { const x = (a >> s) & 255, y = (b >> s) & 255; return Math.min(255, Math.round((x + (y - x) * k) / 6) * 6) << s }
  return one(16) | one(8) | one(0)
}
const lighter = (a, b) => (Math.max(a >> 16, b >> 16) << 16) | (Math.max((a >> 8) & 255, (b >> 8) & 255) << 8) | Math.max(a & 255, b & 255)
const AIR = 0x2800 // an empty braille cell: how a packed place marks lit air, against something solid
// each block glyph and the one that fills the rest of the cell
const OTHER = new Map([[0x2580, 0x2584], [0x258c, 0x2590], [0x2596, 0x259c], [0x2597, 0x259b], [0x2598, 0x259f], [0x259d, 0x2599], [0x259a, 0x259e]].flatMap(([a, b]) => [[a, b], [b, a]]))
// Git Bash's window (mintty) takes a block that fills the right of its cell for one too wide to fit, and repaints the row
// from there to whatever changed, on every draw. Three have a twin with the colours swapped; the others give their odd
// quarter to the other three. That is 10 to 25 cells a scene, and in a maximized window a draw costs a third as much.
const TWIN = new Map([[0x2590, 0x258c], [0x259c, 0x2596], [0x259f, 0x2598]])
const SOFT = new Map([[0x2597, false], [0x259d, false], [0x2599, true], [0x259b, true], [0x259a, null], [0x259e, null]]) // is it mostly ink
const COAT = { orange: v => v < DEFAULT && v >> 16 > 120 && v >> 16 > ((v >> 8) & 255) * 1.4, blue: v => v < DEFAULT && (v & 255) > 150 && (v & 255) > (v >> 16) * 1.4 } // is it his own colour
const dim = v => (v >> 16) + ((v >> 8) & 255) + (v & 255) < 130
const airy = (place, i, back) => (place[i] >= AIR && place[i] < 0x2900) || (place[i] === SPACE && place[i + 2] === back)
const loose = code => code === SPACE || isShade(code) || code === UPPER || code === LOWER || (code >= 0x2800 && code < 0x2900) // what sky and glow are drawn with
/** Two halves of glowing air: at most two shades apart, which nothing solid is. */
const hazy = (a, b) => Math.abs((a >> 16) - (b >> 16)) <= 34 && Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)) <= 34 && Math.abs((a & 255) - (b & 255)) <= 34
const shown = v => ((v >> 4) & 0x0f0f0f) === (v & 0x0f0f0f) // already one of the terminal's colours
const bright = v => v < DEFAULT && (v >> 16) + ((v >> 8) & 255) + (v & 255) > 340 // no glow is this strong
const solid = (cells, i) => !loose(cells[i]) || (cells[i] < AIR && (bright(cells[i + 1]) || bright(cells[i + 2])))
const bytes = text => (Uint8Array.fromBase64 ? Uint8Array.fromBase64(text) : Uint8Array.from(atob(text), c => c.charCodeAt(0)))

/** Shades back to plain cells, for terminals that draw them as dots. */
function unshade(cells) {
  for (let i = 0; i < cells.length; i += 3) if (isShade(cells[i])) { cells[i + 1] = cells[i + 2] = snap(flat(cells[i], cells[i + 1], cells[i + 2])); cells[i] = SPACE }
  return cells
}

/** One clip's frames, unpacked one at a time. */
class Reel {
  constructor(clip, back, shades) {
    this.shades = shades
    this.clip = clip
    this.back = back
    this.table = null
  }
  open() {
    if (this.table) return this
    const { clip, back } = this, raw = bytes(clip.hues), hues = new Uint32Array(raw.length / 4), dict = bytes(clip.dict), table = new Uint32Array(clip.kinds * 3)
    for (let i = 0; i < hues.length; i++) { const v = ((raw[i * 4] << 24) | (raw[i * 4 + 1] << 16) | (raw[i * 4 + 2] << 8) | raw[i * 4 + 3]) >>> 0; hues[i] = v === DEFAULT ? back : v }
    for (let i = 0, p = 0; i < table.length; i++) { let v = 0, s = 0, b; do { b = dict[p++]; v |= (b & 127) << s; s += 7 } while (b > 127); table[i] = i % 3 ? hues[v] : v }
    if (!this.shades) unshade(table)
    this.table = table
    this.data = bytes(clip.data)
    this.cells = new Uint32Array(WIDE * clip.rows * 3)
    this.blank = new Uint32Array(this.cells.length)
    for (let i = 0; i < this.blank.length; i += 3) { this.blank[i] = SPACE; this.blank[i + 1] = back; this.blank[i + 2] = back }
    this.rewind()
    this.home = this.hero
    return this
  }
  rewind() {
    this.cells.set(this.blank)
    this.at = 0
    this.frame = -1
    this.ended = false
    this.next()
  }
  next() {
    const { clip } = this
    if (this.frame === clip.n - 1) {
      if (clip.loop < 0) { this.ended = true; return }
      this.read() // the step from the last frame back to where the loop starts
      this.frame = clip.loop
      this.at = this.loopAt
      return
    }
    this.read()
    this.frame++
    if (this.frame === clip.loop) this.loopAt = this.at
  }
  read() {
    const { data, table, cells } = this
    let p = this.at, o = 0
    const num = () => { let v = 0, s = 0, b; do { b = data[p++]; v |= (b & 127) << s; s += 7 } while (b > 127); return v }
    this.hero = num()
    for (let n = num(); n > 0; n--) {
      o += num() * 3
      for (let k = num(); k > 0; k--) {
        let b = data[p++], v = b & 127
        for (let s = 7; b > 127; s += 7) { b = data[p++]; v |= (b & 127) << s }
        v *= 3
        cells[o] = table[v]; cells[o + 1] = table[v + 1]; cells[o + 2] = table[v + 2]
        o += 3
      }
    }
    this.at = p
  }
  /** The place without him: its last seven rows, for travelling through. */
  plate() {
    if (this.scene) return this.scene
    this.open()
    const data = bytes(this.clip.plate), cells = new Uint32Array(WIDE * this.clip.rows * 3)
    for (let p = 0, o = 0; p < data.length;) {
      let n = 0, v = 0, s = 0, b
      do { b = data[p++]; n |= (b & 127) << s; s += 7 } while (b > 127)
      s = 0
      do { b = data[p++]; v |= (b & 127) << s; s += 7 } while (b > 127)
      for (; n > 0; n--) { cells[o++] = this.table[v * 3]; cells[o++] = this.table[v * 3 + 1]; cells[o++] = this.table[v * 3 + 2] }
    }
    return (this.scene = cells.subarray(WIDE * (this.clip.rows - ROWS) * 3))
  }
}

export class Valley {
  /** colour: his, and the night's; one at a time, as the palette is shared. clear: the window itself is the art's night colour, so blank cells may show it. plain: leave out the blocks mintty keeps repainting. */
  constructor({ colour = 'orange', columns = VIEW, maxRows = 30, clear = false, shades = false, bulbs = 0, left = 100, plain = false } = {}) {
    nightfall(colour)
    const { clips, sprites } = PACKS[colour]
    this.colour = colour
    this.easy = plain
    this.shades = shades && clear // mixing with the window's own night needs the window to be night
    this.back = clear ? DEFAULT : snap(NIGHT)
    this.reels = new Map(clips.map(c => [c.id, new Reel(c, this.back, this.shades)]))
    this.figures = {}
    for (const [name, s] of Object.entries(sprites)) this.figures[name] = { ...s, frames: null }
    this.land = bytes(sprites.sky.land)
    this.now = 0
    this.bulbs = clamp(Math.floor(bulbs) || 0, 0, 8)
    this.left = left
    this.maxRows = maxRows
    this.front = true
    this.working = false
    this.busy = 0
    this.mood = null
    this.moodAt = -99
    this.did = 0
    this.waiting = false
    this.askedAt = -999
    this.packing = false
    this.helpers = 0
    this.minis = []
    this.queue = []
    this.quietAt = 0
    this.typedAt = -99
    this.heartAt = -99
    this.trip = null
    this.rows = ROWS
    this.resize(columns)
    this.cut('camp' + fireFor(left))
  }

  // What the session tells him.

  turnStart() { this.working = true; this.busy = 0; this.mood = null; this.did = 0; this.askedAt = -999; this.queue = this.queue.filter(q => q !== 'run'); this.wake() }
  toolStart(tool) { this.mood = sceneFor(tool); this.moodAt = this.now; this.busy++; this.did++ }
  toolEnd() { this.busy = Math.max(0, this.busy - 1); this.moodAt = this.now }
  toolFailed() { this.toolEnd(); if (this.reel.clip.id !== 'fail' && !this.queue.includes('fail')) this.queue.push('fail') }
  wait(on) { this.waiting = on; this.wake() }
  pack(on) { this.packing = on; this.wake() }
  /** The chat has been packed down: he carries off the brick. */
  packed() { this.packing = false; if (!this.queue.includes('brick')) this.queue.unshift('brick'); this.wake() }
  helperOut() { this.minis.push({ out: true, hue: this.helpers % 4, t: null }); this.helpers++ }
  helperBack() { this.helpers = Math.max(0, this.helpers - 1); this.minis.push({ out: false, hue: this.helpers % 4, t: null }) }
  usage(left) { this.left = left }
  typed() { this.typedAt = this.now; this.wake() }
  /** A press: a heart, and by the fire a jump for joy. */
  press() { this.heartAt = this.now; this.wake(); if (this.reel.clip.place === 'camp' && !this.trip) this.cut('hello' + fireFor(this.left)) }
  /** The turn is over. A finished job lights a bulb; the ninth sets off the big run. Gives the bulbs now lit. */
  turnEnd({ ok = true, asks = false } = {}) {
    const worked = this.did > 0
    this.working = false
    this.busy = 0
    this.mood = null
    this.queue = this.queue.filter(q => q === 'brick')
    this.wake()
    if (asks) this.askedAt = this.now
    else if (ok && worked) { this.bulbs++; this.queue.push('lights' + this.bulbs); if (this.bulbs === 9) { this.queue.push('run'); this.bulbs = 0 } }
    return this.bulbs
  }
  wake() { this.quietAt = this.now }
  /** Back on screen after a menu or a question covered him: straight to what is going on now. */
  arrive() { const id = this.want(); if (this.trip || id !== this.reel.clip.id) this.cut(id) }
  /** No helper is running any more, reported or not. */
  helpersGone() { this.helpers = 0; this.minis = this.minis.filter(m => m.t !== null || (!m.out && this.reel.clip.id === 'helpers')) }
  /** The big run is on or about to be, so typing matters. */
  minding() { return this.queue.includes('run') || this.reel.clip.id === 'run' }
  /** Was that press on him? */
  hits(x, y) { return Math.abs(x - this.heroColumn()) <= 7 && y >= this.rows - 6 }

  // What to show.

  want() {
    if (this.waiting || this.now - this.askedAt < ASK_FOR) return 'needs'
    if (this.packing) return 'full'
    while (this.queue[0] === 'run' && this.reel.clip.id !== 'run' && (this.maxRows < RUN_NEEDS || this.now - this.typedAt < 2)) this.queue.shift()
    if (this.queue.length) return this.queue[0]
    if (this.working && this.mood && (this.busy > 0 || this.now - this.moodAt < LINGER)) return this.mood
    if (this.helpers > 0 || this.minis.some(m => !m.out && (m.t !== null || this.reel.clip.id === 'helpers'))) return 'helpers' // the last one still has to walk home
    if (this.working) return 'think'
    return (this.now - this.quietAt > NAP_AFTER ? 'nap' : 'camp') + fireFor(this.left)
  }
  choose() {
    const { clip, ended, frame } = this.reel, held = this.now - this.since
    if (clip.id === 'run' && (this.now - this.typedAt < 0.2 || this.waiting || this.working)) { this.queue = this.queue.filter(q => q !== 'run'); this.rows = ROWS; this.go(this.want()); return } // never while he types or is needed
    if (ended && this.queue[0] === clip.id) this.queue.shift()
    const target = this.want(), kind = clip.id.slice(0, -1)
    if (target === clip.id) return
    if (kind === 'nap' && !target.startsWith('nap')) { this.cut('wake' + clip.id.slice(-1)); return } // up before anything else
    if (kind === 'camp' && target.startsWith('nap')) { this.cut('doze' + target.slice(-1)); return }
    if (clip.id === 'idea' && ended && target === 'think') { this.cut('cloud'); return }
    if (target !== 'needs') {
      if (clip.loop < 0 && !ended) return
      if (clip.id === 'back' && target === 'needs') return
      if (clip.id === 'full' && frame !== clip.loop) return // finish the shove first
      const working = clip.loop >= 0 && clip.place !== 'camp' && clip.place !== 'full' && clip.id !== 'needs'
      if (working && held < (this.queue.length || !this.working ? 1 : HOLD)) return
      if (clip.id === 'needs' && frame / clip.fps > 1) { this.cut('back'); return } // he steps back from the glass first
      if (clip.id === 'think' && held >= IDEA_AFTER && target !== 'full') { this.cut('idea'); return }
    }
    this.go(target)
  }
  go(id) {
    if (this.queue[0] === this.reel.clip.id) this.queue.shift() // cut short: don't play it again later
    const from = this.reel, to = this.reels.get(id).open()
    if (from.clip.place === to.clip.place) { this.cut(id); return }
    to.rewind()
    const last = reel => reel.cells.slice(WIDE * (reel.clip.rows - ROWS) * 3)
    const live = last(from), next = last(to), O = this.startOf(from), N = this.startOf(to)
    this.trip = {
      id, t: 0, secs: clamp(0.8 + this.columns / 390, 1, 1.4), O, N, a: from.hero - O, b: to.home - N,
      from: from.plate(), live, was: from.hero, lit: this.skin(live, from.hero), shine: this.shine(live, from.plate(), from.hero), up: from.clip.lift,
      to: to.plate(), next, will: to.home, glow: this.skin(next, to.home), dawn: this.shine(next, to.plate(), to.home), rise: to.clip.lift,
    }
    this.rows = ROWS
  }
  /** The light in a scene's air, cell by cell: what shows behind him and the trees is carried over from beside them. */
  shine(cells, plate, column) {
    const light = new Uint32Array(WIDE * ROWS)
    for (let r = 0; r < ROWS; r++) {
      const clear = c => c >= 0 && c < WIDE && Math.abs(c - column) > 8 && loose(cells[(r * WIDE + c) * 3]) && airy(plate, (r * WIDE + c) * 3, this.back) && !this.range(cells, (r * WIDE + c) * 3)
      const known = v => (v === this.back ? NIGHT : v), at = c => { const o = (r * WIDE + c) * 3, low = isShade(cells[o]) ? flat(cells[o], cells[o + 1], cells[o + 2]) : known(cells[o + 2]); return cells[o] === UPPER || cells[o] === LOWER ? blend(known(cells[o + 1]), low, 0.5) : low }
      for (let c = 0; c < WIDE; c++) {
        if (clear(c)) { light[r * WIDE + c] = at(c); continue }
        let a = c, b = c
        while (a >= 0 && !clear(a)) a--
        while (b < WIDE && !clear(b)) b++
        light[r * WIDE + c] = a < 0 && b >= WIDE ? NIGHT : a < 0 ? at(b) : b >= WIDE ? at(a) : blend(at(a), at(b), (c - a) / (b - a))
      }
    }
    return light
  }
  /** The same colour on the running figure, by plain night. */
  skin2() {
    const cells = this.frames('run').frames[0], count = new Map()
    for (let i = 0; i < cells.length; i += 3) for (const j of [1, 2]) { const v = isShade(cells[i]) ? flat(cells[i], cells[i + 1], cells[i + 2]) : cells[i + j]; if (v < DEFAULT && v >> 16 > 120) count.set(v, (count.get(v) || 0) + 1) }
    return [...count].sort((a, b) => b[1] - a[1])[0][0]
  }
  /** The colour of his front in a scene, which the light around him has tinted. */
  skin(cells, column) {
    const count = new Map()
    for (let r = 1; r < ROWS - 1; r++) for (let c = column - 3; c <= column + 3; c++) for (const j of [1, 2]) {
      const i = (r * WIDE + c) * 3, v = isShade(cells[i]) ? flat(cells[i], cells[i + 1], cells[i + 2]) : cells[i + j], red = v >> 16, green = (v >> 8) & 255
      if (v < DEFAULT && red > 120 && red > green * 1.4) count.set(v, (count.get(v) || 0) + 1)
    }
    return [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
  }
  cut(id) {
    const was = this.reel, reel = this.reels.get(id).open(), kin = was && was !== reel && was.clip.id.slice(0, -1) === id.slice(0, -1)
    const same = reel.clip.loop < 0 ? 0 : kin ? was.frame : was?.clip.id.startsWith('hello') && id.startsWith('camp') ? was.clip.n : 0
    reel.rewind()
    for (let i = 0; i < same; i++) reel.next() // the fire changed size: carry on from the same moment
    this.reel = reel
    this.clock = 0
    this.since = this.now
    this.trip = null
    if (reel.clip.rows === ROWS) this.rows = ROWS
  }
  /** Moves on by dt seconds; true when there is something new to draw. */
  step(dt) {
    this.now += dt
    if (this.trip) {
      this.trip.t += dt / this.trip.secs
      if (this.trip.t >= 1) this.cut(this.trip.id)
      return true
    }
    this.clock += dt
    const beat = 1 / this.reel.clip.fps
    let moved = false
    while (this.clock >= beat - 1e-6) {
      this.clock -= beat; this.reel.next(); moved = true
      if (this.reel.clip.id === 'full' && this.reel.frame === this.reel.clip.loop) { this.clock = 0; break } // the one moment he can stop shoving: never step over it
    }
    this.choose()
    if (this.reel.clip.id === 'run' && !this.trip) {
      const t = this.reel.frame / this.reel.clip.fps, tall = Math.min(RUN_ROWS, this.maxRows)
      this.rows = ROWS + Math.round((tall - ROWS) * ease(t / 0.45) * (1 - ease((t - 8.65) / 0.45)))
    }
    for (const m of this.minis) if (m.t !== null) m.t += dt
    if (this.reel.clip.id === 'helpers' && !this.trip) { // one at a time, out of the door or out of the woods
      const next = this.minis.find(m => m.t === null)
      if (next && this.minis.every(m => m.t === null || m.t > 0.4)) next.t = 0
    }
    this.minis = this.minis.filter(m => m.t === null || m.t < 2.3)
    return moved || this.trip !== null
  }
  /**
   * Milliseconds between draws. The terminal pays for what changes, in mintty about 3 ms a draw and a tenth of one for
   * every cell in it (measured 2026-12-23), so he rests at 7 a second, works at 15 and only moves fast at 30.
   */
  delay() {
    const { clip, frame } = this.reel, once = clip.loop < 0 || frame < clip.loop
    const pace = this.trip || (once && clip.fps > 15) ? 33 : once || clip.place !== 'camp' ? 66 : clip.fps > 10 ? 150 : 200
    return this.front ? pace : Math.min(250, pace * 2) // a window you are not in takes half as many
  }

  // Drawing.

  resize(columns) {
    this.columns = columns
    this.out = null
    this.flakes = Array.from({ length: Math.round(columns * 0.5) }, (_, i) => ({ x: hash(i * 3 + 2) * columns, y: hash(i * 3 + 1), z: 0.3 + 0.7 * hash(i * 3 + 5), p: hash(i) * 6.3 }))
    this.stars = Array.from({ length: Math.round(columns * 1.6) }, (_, i) => ({ x: Math.floor(hash(i * 7 + 1) * columns), y: hash(i * 7 + 2) * 0.86, dot: DOTS[Math.floor(hash(i * 7 + 4) * 8)], m: hash(i * 7 + 3) ** 3, warm: i % 5 === 0, p: hash(i) * 6.3, w: 0.7 + hash(i + 9) * 1.6 }))
  }
  startOf(reel) { return WING + (this.columns >= VIEW ? -Math.floor((this.columns - VIEW) / 2) : clamp(reel.clip.focus + 4 - Math.floor(this.columns / 2), 0, VIEW - this.columns)) }
  /** Clawd's middle column on screen, for a press. */
  heroColumn() { return this.trip ? Math.round(this.trip.a + (this.trip.b - this.trip.a) * ease(this.trip.t)) : this.reel.hero - this.startOf(this.reel) }
  frames(name) {
    const f = this.figures[name]
    f.frames ??= PACKS[this.colour].sprites[name].frames.map(text => { const b = bytes(text), c = new Uint32Array(b.buffer, b.byteOffset, b.length / 4).slice(); for (let i = 0; i < c.length; i++) if (i % 3 && c[i] === DEFAULT) c[i] = this.back; return this.shades ? c : unshade(c) })
    return f
  }
  lay(name, frame, column, row, stop = 1e9, tint = null) { // a figure over the scene; blank cells let it through
    const f = this.frames(name), cells = f.frames[frame % f.frames.length], { out, columns, back } = this
    for (let r = 0; r < f.rows; r++) for (let c = 0; c < f.cols; c++) {
      const x = column - f.at + c, i = (r * f.cols + c) * 3
      if (x < 0 || x >= Math.min(columns, stop) || r + row < 0 || r + row >= this.rows || (cells[i] === SPACE && cells[i + 2] === back)) continue
      const o = ((r + row) * columns + x) * 3, under = this.dusk(this.under(o, cells[i], cells[i + 1] === back)), hue = v => (v === back ? under : tint ? tint(v) : v)
      out[o] = cells[i]; out[o + 1] = hue(cells[i + 1]); out[o + 2] = hue(cells[i + 2])
    }
  }
  /** The colour that shows where a cell laid at `o` is open: the bigger share of what was there. ink: is its ink the open part. */
  under(o, code, ink) {
    const { out } = this, mine = cover(code), below = cover(out[o])
    let share = 0, all = 0
    for (let q = 0; q < 4; q++) { const free = ink ? mine[q] : 1 - mine[q]; all += free; share += free * below[q] }
    return isShade(out[o]) ? flat(out[o], out[o + 1], out[o + 2]) : share * 2 > all ? out[o + 1] : out[o + 2]
  }
  /** On the way between places everything passes everything else, so behind an edge the mountains are one colour, their snow another, and the faintest glow is night: see tidy(). */
  dusk(colour) {
    if (!this.trip || colour === this.back) return colour
    if (this.colour === 'blue' && hazy(colour, NIGHT)) return this.back // his night is as blue as the mountains
    const r = colour >> 16, b = colour & 255
    if (b >= r) return r + ((colour >> 8) & 255) + b < 360 ? DUSK : CAP
    return hazy(colour, NIGHT) ? this.back : colour
  }
  /** Is this cell of a scene only the mountains behind it: they belong to the sky and stay when he moves on. */
  range(cells, i) {
    const sky = this.frames('sky').frames[0], known = v => (v === this.back ? NIGHT : v)
    return this.land[i / 3] === 1 && cells[i] === sky[i] && hazy(known(cells[i + 1]), known(sky[i + 1])) && hazy(known(cells[i + 2]), known(sky[i + 2]))
  }
  draw() {
    const { columns, rows, back } = this, size = columns * rows * 3
    if (!this.out || this.out.length !== size) { this.out = new Uint32Array(size); this.empty = new Uint32Array(size); for (let i = 0; i < size; i += 3) { this.empty[i] = SPACE; this.empty[i + 1] = back; this.empty[i + 2] = back } }
    const out = this.out
    out.set(this.empty)
    const lay = (cells, start, top) => { const a = clamp(start, 0, WIDE), b = clamp(start + columns, 0, WIDE); for (let r = 0; r < rows; r++) out.set(cells.subarray(((r + top) * WIDE + a) * 3, ((r + top) * WIDE + b) * 3), (r * columns + a - start) * 3) }
    if (this.trip) this.travel(lay)
    else {
      const start = this.startOf(this.reel)
      lay(this.reel.cells, start, this.tilt(this.reel.clip.rows - rows))
      if (this.reel.clip.id === 'helpers') for (const m of this.minis) if (m.t !== null) {
        const x = m.out ? DOOR + m.t * 26 : WOODS + 5 - m.t * 26
        if (x > DOOR - 2) this.lay((m.out ? 'out' : 'home') + m.hue, Math.floor(m.t * 11), Math.round(x) + WING - start, 1, WOODS + WING - start)
      }
    }
    this.weather()
    for (let i = 0; i < size; i += 3) { // fades and tints land between the terminal's colours
      const a = out[i + 1], b = out[i + 2], off = a !== back && !shown(a), low = b !== back && !shown(b)
      if (!off && !low) continue
      const code = out[i]
      if (this.shades && (code === SPACE || ((code === UPPER || code === LOWER) && hazy(a === back ? NIGHT : a, b === back ? NIGHT : b)))) { // light on its way in or out
        const m = mix(code === SPACE ? b : blend(a === back ? NIGHT : a, b === back ? NIGHT : b, 0.5))
        out[i] = m[0]; out[i + 1] = m[1]; out[i + 2] = m[2]
        continue
      }
      if (off) out[i + 1] = snap(a)
      if (low) out[i + 2] = snap(b)
    }
    this.tidy()
    return out
  }
  /** With less room than the big run was drawn for, the view tilts up to the peak with him, and up again for the jump. */
  tilt(low) {
    if (this.reel.clip.id !== 'run' || low <= 0) return low
    const t = this.reel.frame / this.reel.clip.fps, rise = (a, b, c, d) => ease((t - a) / (b - a)) * (1 - ease((t - c) / (d - c)))
    return Math.round(Math.min(low, Math.max(0, low - Math.max(low * rise(0.6, 1.3, 2, 3.1), low * 0.75 * rise(3.5, 4.1, 5.4, 6)))))
  }
  travel(lay) { // the old place slides out, the next slides in, the sky stays, and he runs between them
    const { columns, rows, back, out } = this, T = this.trip, e = ease(T.t), shift = Math.round(e * columns)
    const leaving = Math.round(clamp(1 - T.t / 0.35, 0, 1) * 8) / 8, coming = Math.round(clamp((T.t - 0.65) / 0.35, 0, 1) * 8) / 8
    const drift = Math.round(T.O + (T.N - T.O) * e)
    lay(this.frames('sky').frames[0], drift, 0)
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) {
      const w = c + shift, old = w < columns, x = old ? T.O + w : T.N + w - columns
      if (x < 0 || x >= WIDE) continue
      const src = old ? T.from : T.to, i = (r * WIDE + x) * 3
      const o = (r * columns + c) * 3
      const air = airy(src, i, back), s = c + drift, hill = s >= 0 && s < WIDE && this.land[r * WIDE + s] === 1 // no passing lamp tints the mountains
      if (src[i] === AIR) { if (!hill) this.glow(o, src[i + 1], src[i + 2]) } // the moon shows through a glow
      else if (!air || src[i] > AIR) { const a = src[i + 1] === back, b = src[i + 2] === back, under = a || b ? this.dusk(this.under(o, src[i], a)) : 0; out[o] = src[i]; out[o + 1] = a ? under : src[i + 1]; out[o + 2] = b ? under : src[i + 2] }
      // his lantern, the fog, a wizard's glow: the light he brings fades out as he leaves and in as he arrives
      const k = old ? leaving : coming, scene = old ? T.live : T.next, away = Math.abs(x - (old ? T.was : T.will)), far = away > 8
      if (k === 0) continue
      if (far && scene[i] !== src[i] && solid(scene, i) && !this.range(scene, i)) { // his things come and go a cell at a time; what he held goes with him
        if (hash(i) < k && !(old && away < 20)) { out[o] = scene[i]; out[o + 1] = scene[i + 1]; out[o + 2] = scene[i + 2] }
        continue
      }
      const mix = (a, b) => { return this.air(blend(a === back ? NIGHT : a, b === back ? NIGHT : b, k)) }
      const light = (old ? T.shine : T.dawn)[i / 3], lift = p => { const here = out[p] === back ? NIGHT : out[p], v = lighter(light, here); if (v !== here) out[p] = mix(here, v) }
      if (air) { const v = this.air(blend(NIGHT, light, k)); if (v !== back && !hill) this.glow(o, v, v) }
      else if (scene[i] === out[o] && far) { for (const j of [1, 2]) if (scene[i + j] !== out[o + j]) out[o + j] = mix(out[o + j], scene[i + j]) }
      else if (out[o] !== SPACE && !hill) for (const j of [1, 2]) if (out[o + j] === back || dim(out[o + j])) lift(o + j) // the air beside a tree
    }
    // his own light goes from the old place's to plain night to the new one's
    const base = this.plain ??= this.skin2(), near = T.t < 0.5 ? T.lit : T.glow, k = Math.round((T.t < 0.5 ? 1 - T.t / 0.45 : (T.t - 0.55) / 0.45) * 8) / 8
    const gain = s => (near && k > 0 ? 1 + (clamp(((near >> s) & 255) / Math.max(1, (base >> s) & 255), 0.6, 1.5) - 1) * k : 1), g = [gain(16), gain(8), gain(0)]
    const tint = v => (Math.min(255, Math.round(((v >> 16) & 255) * g[0])) << 16) | (Math.min(255, Math.round(((v >> 8) & 255) * g[1])) << 8) | Math.min(255, Math.round((v & 255) * g[2]))
    const at = Math.round(T.a + (T.b - T.a) * e), edge = columns - shift - at, gap = T.up < T.rise ? edge : -edge // how far he is from the higher ground
    const top = Math.max(T.up, T.rise), low = Math.min(T.up, T.rise), hop = gap < 9 ? top : gap < 14 ? Math.max(low, top - 1) : low // up in two steps
    const n = Math.floor(T.t * T.secs * 16)
    this.lay('run', hop ? [0, 3, 4, 7][n % 4] : n, at, -hop, 1e9, tint) // no bounce up on the ice: his head is at the top already
  }
  /** A colour of the air as the terminal shows it; plain night is the window's own. */
  air(colour) { if (this.shades) return mix(colour)[1] === DEFAULT ? this.back : colour; const v = snap(colour, true); return v === NIGHT ? this.back : v }
  /**
   * Every cell of blocks written one way round, the darker number as its ink: upper half A over B is lower half B over A.
   * Claude Code holds 1,024 pairs of ink and paper for about a second each, and paints the rest as the nearest it has.
   */
  tidy() {
    const { out } = this, plain = this.easy && this.rows === ROWS // the big run changes everywhere: there it saves nothing
    for (let o = 0; o < out.length; o += 3) {
      if (plain && out[o] >= 0x258c && out[o] <= 0x259f) this.soften(o)
      const code = out[o], a = out[o + 1], b = out[o + 2]
      if (code === SPACE) out[o + 1] = b
      else if (plain && code !== UPPER && code !== LOWER) continue
      else if (a > b && a < DEFAULT && OTHER.has(code)) { out[o] = OTHER.get(code); out[o + 1] = b; out[o + 2] = a }
    }
  }
  soften(o) {
    const { out, back } = this, code = out[o], a = out[o + 1], b = out[o + 2], seen = v => (v === back ? NIGHT : v), his = COAT[this.colour]
    if (TWIN.has(code)) { out[o] = TWIN.get(code); out[o + 1] = b === back ? snap(NIGHT) : b; out[o + 2] = a; return }
    if (!SOFT.has(code) || (his(a) && dim(b)) || (his(b) && dim(a))) return // his eyes stay as drawn
    if (code !== 0x259a && code !== 0x259e) { out[o] = SPACE; out[o + 2] = SOFT.get(code) ? a : b; return } // one odd quarter: the other three have it
    const mid = blend(seen(a), seen(b), 0.5), m = this.shades ? mix(mid) : [SPACE, 0, snap(mid)]
    out[o] = m[0]
    out[o + 1] = m[1]
    out[o + 2] = m[2]
  }
  /** Light laid over a cell of sky, half by half; whatever is brighter shows. */
  glow(o, upper, lower) {
    const { out, back } = this
    if (isShade(out[o])) { out[o + 1] = out[o + 2] = flat(out[o], out[o + 1], out[o + 2]); out[o] = SPACE }
    const code = out[o], bright = (a, b) => (a === back ? b : b === back ? a : lighter(a, b))
    if (code !== SPACE && code !== UPPER && code !== LOWER) { out[o + 2] = bright(out[o + 2], lower); return }
    const a = bright(code === UPPER ? out[o + 1] : out[o + 2], upper), b = bright(code === LOWER ? out[o + 1] : out[o + 2], lower)
    out[o] = a === b ? SPACE : a === back ? LOWER : UPPER
    out[o + 1] = a === back ? b : a
    out[o + 2] = a === back ? a : b
  }
  weather() {
    const { columns, rows, back, out, now } = this, tall = rows * 4
    const shade = k => snap((Math.round(33 + (238 - 33) * k) << 16) | (Math.round(24 + (243 - 24) * k) << 8) | Math.round(18 + (252 - 18) * k))
    const upTo = this.reel.clip.id === 'web' ? 4 : rows - 1 // no snow under water
    const place = this.trip || rows !== ROWS ? null : this.reel.plate(), start = this.startOf(this.reel)
    const haze = (o, r, c) => { const w = c + start; return place !== null && w >= 0 && w < WIDE && (out[o] === UPPER || out[o] === LOWER) && airy(place, (r * WIDE + w) * 3, back) && hazy(out[o + 1] === back ? NIGHT : out[o + 1], out[o + 2] === back ? NIGHT : out[o + 2]) }
    for (const s of this.stars) {
      const o = (Math.floor(s.y * rows) * columns + s.x) * 3
      if (out[o] !== SPACE || out[o + 2] !== back) continue
      const turn = Math.floor(now * 1.5 + s.p) / 1.5 // each star looks again in its own turn, so few change in any one draw
      const k = Math.round((0.16 + 0.7 * s.m) * (0.72 + 0.28 * Math.sin(turn * s.w + s.p)) * 12) / 12
      out[o] = 0x2800 | s.dot; out[o + 1] = s.warm ? (shade(k) & 0xffff00) | Math.round(18 + 150 * k) : shade(k)
    }
    for (const f of this.flakes) {
      const speed = 2.2 + 6.5 * f.z, fallen = Math.floor(f.y * (tall + 2) + now * speed), y = (fallen % (tall + 2)) - 1
      const then = (fallen - f.y * (tall + 2)) / speed // it drifts only as it falls: one change where there were two or three
      const x = (((f.x + then * 1.1 * f.z + Math.sin(then * 0.9 + f.p) * 0.6) % columns) + columns) % columns
      if (y < 0 || y >= tall || y / 4 > upTo) continue
      const o = (Math.floor(y / 4) * columns + Math.floor(x)) * 3, dot = DOTS[Math.floor(y % 4) * 2 + Math.floor((x % 1) * 2)], near = f.z > 0.8
      if (near && isShade(out[o])) { out[o + 2] = snap(flat(out[o], out[o + 1], out[o + 2]), true); out[o] = SPACE }
      if (out[o] === SPACE || (near && haze(o, Math.floor(y / 4), Math.floor(x)))) { if (out[o + 2] === back || near) { out[o] = 0x2800 | dot; out[o + 1] = shade(0.25 + 0.72 * f.z * f.z) } }
      else if (out[o] >= 0x2800 && out[o] < 0x2900) out[o] |= dot
    }
    const put = (c, r, code, colour) => { const o = (r * columns + c) * 3; if (c >= 0 && c < columns && r >= 0 && r < rows && isShade(out[o])) { out[o + 2] = snap(flat(out[o], out[o + 1], out[o + 2]), true); out[o] = SPACE } if (c >= 0 && c < columns && r >= 0 && r < rows && (out[o] === SPACE || (out[o] >= 0x2800 && out[o] < 0x2900))) { out[o] = code; out[o + 1] = colour } }
    const him = this.heroColumn(), beat = now - this.heartAt
    if (beat < 1.3) put(him + 6, rows - 5 - Math.floor(beat * 2.2), HEART, HEART_COLOUR)
    if (this.reel.clip.id.startsWith('nap') && !this.trip) for (let i = 0; i < 3; i++) { const k = (now * 0.35 + i / 3) % 1; put(him + 5 + Math.round(k * 5), rows - 4 - Math.floor(k * 3), k > 0.6 ? 0x5a : 0x7a, SLEEP_COLOUR[this.colour]) }
  }
}
