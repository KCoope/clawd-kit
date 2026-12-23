// Unpacks one scene's frames, one at a time, into cells.
import { flat, isShade, snap } from './palette.js'
import { DEFAULT, ROWS, SPACE, WIDE, bytes } from './cells.js'

/** Shades back to plain cells, for terminals that draw them as dots. */
export function unshade(cells) {
  for (let i = 0; i < cells.length; i += 3)
    if (isShade(cells[i])) {
      cells[i + 1] = cells[i + 2] = snap(flat(cells[i], cells[i + 1], cells[i + 2]))
      cells[i] = SPACE
    }
  return cells
}

/** One clip's frames, unpacked one at a time. */
export class Reel {
  constructor(clip, back, shades) {
    this.shades = shades
    this.clip = clip
    this.back = back
    this.table = null
  }
  open() {
    if (this.table) return this
    const { clip, back } = this
    const raw = bytes(clip.hues)
    const hues = new Uint32Array(raw.length / 4)
    const dict = bytes(clip.dict)
    const table = new Uint32Array(clip.kinds * 3)
    for (let i = 0; i < hues.length; i++) {
      const v = ((raw[i * 4] << 24) | (raw[i * 4 + 1] << 16) | (raw[i * 4 + 2] << 8) | raw[i * 4 + 3]) >>> 0
      hues[i] = v === DEFAULT ? back : v
    }
    for (let i = 0, p = 0; i < table.length; i++) {
      let v = 0
      let s = 0
      let b
      do {
        b = dict[p++]
        v |= (b & 127) << s
        s += 7
      } while (b > 127)
      table[i] = i % 3 ? hues[v] : v
    }
    if (!this.shades) unshade(table)
    this.table = table
    this.data = bytes(clip.data)
    this.cells = new Uint32Array(WIDE * clip.rows * 3)
    this.blank = new Uint32Array(this.cells.length)
    for (let i = 0; i < this.blank.length; i += 3) {
      this.blank[i] = SPACE
      this.blank[i + 1] = back
      this.blank[i + 2] = back
    }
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
      if (clip.loop < 0) {
        this.ended = true
        return
      }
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
    let p = this.at
    let o = 0
    const num = () => {
      let v = 0
      let s = 0
      let b
      do {
        b = data[p++]
        v |= (b & 127) << s
        s += 7
      } while (b > 127)
      return v
    }
    this.hero = num()
    for (let n = num(); n > 0; n--) {
      o += num() * 3
      for (let k = num(); k > 0; k--) {
        let b = data[p++]
        let v = b & 127
        for (let s = 7; b > 127; s += 7) {
          b = data[p++]
          v |= (b & 127) << s
        }
        v *= 3
        cells[o] = table[v]
        cells[o + 1] = table[v + 1]
        cells[o + 2] = table[v + 2]
        o += 3
      }
    }
    this.at = p
  }
  /** The place without him: its last seven rows, for travelling through. */
  plate() {
    if (this.scene) return this.scene
    this.open()
    const data = bytes(this.clip.plate)
    const cells = new Uint32Array(WIDE * this.clip.rows * 3)
    for (let p = 0, o = 0; p < data.length;) {
      let n = 0
      let v = 0
      let s = 0
      let b
      do {
        b = data[p++]
        n |= (b & 127) << s
        s += 7
      } while (b > 127)
      s = 0
      do {
        b = data[p++]
        v |= (b & 127) << s
        s += 7
      } while (b > 127)
      for (; n > 0; n--) {
        cells[o++] = this.table[v * 3]
        cells[o++] = this.table[v * 3 + 1]
        cells[o++] = this.table[v * 3 + 2]
      }
    }
    return (this.scene = cells.subarray(WIDE * (this.clip.rows - ROWS) * 3))
  }
}
