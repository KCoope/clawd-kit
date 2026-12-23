// Draws a scene in fine samples, then fits each terminal cell to one character and two colours.
// A cell is 8 x 16 samples, so one sample is square in a 1:2 cell. Output: [codePoint, fg, bg] per cell.
import { NIGHT, flat, gap, isShade, mix as mixed, snap } from '../../../clawd-kit/clawd/hooks/valley/palette.js';
export const CW = 8;
export const CH = 16;
export const DEFAULT = 0x01000000;
const QUAD = ' ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█';
const FULL = 0x2588;
// The characters a cell may split into, as masks of its samples: half-cell corners, then eighths up and across.
const FINE = [];
{
  const add = (code, inside) => {
    const m = new Uint8Array(CW * CH);
    let n = 0;
    for (let y = 0; y < CH; y++)
      for (let x = 0; x < CW; x++)
        if (inside(x, y)) {
          m[y * CW + x] = 1;
          n++;
        }
    FINE.push([code, m, n]);
  };
  for (let i = 1; i < 16; i++) if (i < 8 || i === 15) add(QUAD.charCodeAt(i), (x, y) => (i >> ((y > 7 ? 2 : 0) + (x > 3 ? 1 : 0))) & 1);
  for (let n = 1; n < 8; n++)
    if (n !== 4) {
      add(0x2580 + n, (x, y) => y >= CH - n * 2);
      add(0x2590 - n, x => x < n);
    }
}
const DOTS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80];

export const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const out = t => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - 2 ** (-10 * t));
export const s4 = v => Math.round(v / 4) * 4;
export const s8 = v => Math.round(v / 8) * 8;
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How a sample takes light: [its own brightness in the dark, how much light adds].
export const NONE = 0;
export const GLOW = 1;
export const BODY = 2;
export const SNOW = 3;
export const WOOD = 4;
const TAKES = [null, null, [0.95, 0.13], [0.72, 0.7], [0.46, 0.78]];

export class Scene {
  // wing: columns beyond the 78 the show is staged in, on each side; quiet: leave stars and snowfall to the player.
  constructor(cols, rows, { back = NIGHT, wing = 0, quiet = false } = {}) {
    this.wing = wing * CW;
    this.grain = 0.3;
    this.quiet = quiet;
    this.V = (cols - wing * 2) * CW;
    this.cols = cols;
    this.rows = rows;
    this.W = cols * CW;
    this.H = rows * CH;
    this.back = [(back >> 16) & 255, (back >> 8) & 255, back & 255];
    this.rgb = new Float32Array(this.W * this.H * 3);
    this.kind = new Uint8Array(this.W * this.H);
    this.used = new Uint8Array(cols * rows);
    this.crisp = new Uint8Array(cols * rows);
    this.px = new Float64Array(CW * CH * 3);
    this.on = new Uint8Array(CW * CH);
    this.dw = cols * 2;
    this.dh = rows * 4;
    this.near = new Float32Array(this.dw * this.dh * 4);
    this.far = new Float32Array(this.dw * this.dh * 4);
    this.hill = new Float32Array(this.dw * rows * 2 * 4);
    this.tq = new Float64Array(12);
    this.tk = new Float64Array(4);
    this.air = new Float32Array(cols * rows * 2 * 3);
    this.cells = new Uint32Array(cols * rows * 3);
    this.lights = [];
    this.marks = [];
    this.ox = this.wing;
    this.hero = true;
    this.heroX = this.W / 2;
    this.fade = 1;
    this.pan = 0;
    this.sky = 1;
    this.feather = rows < 12 ? 5 : 0;
  }
  clear() {
    this.flat = false;
    this.kind.fill(0);
    this.crisp.fill(0);
    this.used.fill(0);
    this.near.fill(0);
    this.far.fill(0);
    this.hill.fill(0);
    this.air.fill(0);
    this.lights.length = 0;
    this.marks.length = 0;
    this.ox = this.wing;
    this.hero = true;
    this.fade = 1;
    this.pan = 0;
    this.sky = 1;
  }
  set(x, y, c, kind) {
    x += this.ox;
    if (x < 0 || y < 0 || x >= this.W || y >= this.H) return;
    const i = y * this.W + x;
    this.kind[i] = kind;
    this.near[((y >> 2) * this.dw + (x >> 2)) * 4 + 3] = 0;
    this.used[(y >> 4) * this.cols + (x >> 3)] = 1;
    if (this.flat) this.crisp[(y >> 4) * this.cols + (x >> 3)] = 1;
    this.rgb[i * 3] = c[0];
    this.rgb[i * 3 + 1] = c[1];
    this.rgb[i * 3 + 2] = c[2];
  }
  // A rectangle under a transform {x, y, sx, sy, rot, snap}; snap keeps every edge on a half cell.
  rect(T, x, y, w, h, c, kind = BODY) {
    if (w <= 0 || h <= 0) return;
    if (T.rot) {
      this.poly(
        T,
        [
          [x, y],
          [x + w, y],
          [x + w, y + h],
          [x, y + h],
        ],
        c,
        kind,
      );
      return;
    }
    let a = T.x + x * T.sx;
    let b = T.x + (x + w) * T.sx;
    let d = T.y + y * T.sy;
    let e = T.y + (y + h) * T.sy;
    if (a > b) [a, b] = [b, a];
    if (d > e) [d, e] = [e, d];
    if (T.snap) {
      a = s4(a);
      b = Math.max(a + 4, s4(b));
      d = s8(d);
      e = Math.max(d + 8, s8(e));
    } else {
      a = Math.round(a);
      b = Math.round(b);
      d = Math.round(d);
      e = Math.round(e);
    }
    for (let j = Math.max(0, d); j < Math.min(this.H, e); j++)
      for (let i = Math.max(-this.ox, a); i < Math.min(this.W - this.ox, b); i++) this.set(i, j, c, kind);
  }
  poly(T, pts, c, kind = BODY) {
    const co = Math.cos(T.rot || 0);
    const si = Math.sin(T.rot || 0);
    const p = pts.map(([a, b]) => {
      const X = a * T.sx;
      const Y = b * T.sy;
      return [T.x + X * co - Y * si, T.y + X * si + Y * co];
    });
    const ys = p.map(q => q[1]);
    const y0 = Math.max(0, Math.floor(Math.min(...ys)));
    const y1 = Math.min(this.H - 1, Math.ceil(Math.max(...ys)));
    for (let y = y0; y <= y1; y++) {
      const hit = [];
      const sy = y + 0.5;
      for (let i = 0; i < p.length; i++) {
        const a = p[i];
        const b = p[(i + 1) % p.length];
        if (a[1] <= sy !== b[1] <= sy) hit.push(a[0] + ((sy - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
      hit.sort((m, n) => m - n);
      for (let k = 0; k + 1 < hit.length; k += 2) for (let x = Math.round(hit[k]); x < Math.round(hit[k + 1]); x++) this.set(x, y, c, kind);
    }
  }
  disc(cx, cy, r, c, kind = BODY) {
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) this.set(x, y, c, kind);
  }
  // A quarter of a cell behind everything solid. Whatever has a shape and is not solid is made of these: they touch in every
  // terminal, and dots don't. over: laid on what is there already; else the stronger of the two stays.
  dab(x, y, c, k = 1, over = false) {
    k *= this.fade;
    const i = Math.floor((x + this.ox) / 4);
    const j = Math.floor(y / 8);
    if (i < 0 || j < 0 || i >= this.dw || j >= this.rows * 2 || k <= 0.04) return;
    const L = this.hill;
    const n = (j * this.dw + i) * 4;
    const was = L[n + 3];
    if (!over && was >= k) return;
    const all = over ? k + was * (1 - k) : k;
    const w = over ? k / all : 1;
    for (let q = 0; q < 3; q++) L[n + q] = L[n + q] * (1 - w) + c[q] * w;
    L[n + 3] = all;
  }
  // Mist over whatever dabs are in half a cell.
  veil(i, j, c, k) {
    if (i < 0 || j < 0 || i >= this.cols || j >= this.rows * 2) return;
    for (const q of [0, 1]) {
      const n = (j * this.dw + i * 2 + q) * 4;
      if (this.hill[n + 3]) for (let h = 0; h < 3; h++) this.hill[n + h] += (c[h] - this.hill[n + h]) * k;
    }
  }
  // One loose dot, 4 x 4 samples: a star, a spark, a flake. A cell shows its brightest and no other. behind: solid things hide it.
  spot(x, y, c, k = 1, behind = false) {
    k *= this.fade;
    const i = Math.floor((x + this.ox) / 4);
    const j = Math.floor(y / 4);
    if (i < 0 || j < 0 || i >= this.dw || j >= this.dh || k <= 0.05) return;
    const L = behind ? this.far : this.near;
    const n = (j * this.dw + i) * 4;
    if (L[n + 3] >= k) return;
    L[n] = c[0];
    L[n + 1] = c[1];
    L[n + 2] = c[2];
    L[n + 3] = k;
  }
  // Thins the dots behind something, so its outline stays clean.
  quieten(x, y, rx, ry) {
    for (let b = -ry; b <= ry; b += 4)
      for (let a = -rx; a <= rx; a += 4) {
        const d = Math.hypot(a / rx, b / ry);
        const i = Math.floor((x + a + this.ox) / 4);
        const j = Math.floor((y + b) / 4);
        if (d < 1 && i >= 0 && j >= 0 && i < this.dw && j < this.dh)
          this.far[(j * this.dw + i) * 4 + 3] *= d < 0.72 ? 0 : smooth(0.72, 1, d);
      }
  }
  // He stands in a small hollow: a drift rising behind his legs would need a third colour in their cells.
  hollow(x0, x1, y0, y1) {
    for (let y = Math.max(0, y0); y < Math.min(this.H, y1); y++)
      for (let x = Math.max(0, x0 + this.ox); x < Math.min(this.W, x1 + this.ox); x++)
        if (this.kind[y * this.W + x] === SNOW) this.kind[y * this.W + x] = NONE;
  }
  hide(x, y) {
    const i = Math.floor((x + this.ox) / 4);
    const j = Math.floor(y / 4);
    if (i >= 0 && j >= 0 && i < this.dw && j < this.dh) this.far[(j * this.dw + i) * 4 + 3] = 0;
  }
  // Colour in the air itself, half a cell at a time: what makes a fire glow and not only shine.
  haze(i, j, c, k) {
    if (i < 0 || j < 0 || i >= this.cols || j >= this.rows * 2) return;
    const n = (j * this.cols + i) * 3;
    k *= this.fade;
    this.air[n] += c[0] * k;
    this.air[n + 1] += c[1] * k;
    this.air[n + 2] += c[2] * k;
  }
  glow(x, y, r, c, k) {
    const cx = (x + this.ox) / 8;
    const cy = y / 8;
    const R = r / 8;
    for (let j = Math.max(0, Math.floor(cy - R)); j <= Math.min(this.rows * 2 - 1, cy + R); j++)
      for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(this.cols - 1, cx + R); i++) {
        const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy) / R;
        if (d < 1) this.haze(i, j, c, (1 - d) * (1 - d) * k);
      }
  }
  light(x, y, r, c, k = 1, air = 0.26) {
    this.lights.push({ x: x + this.ox, y, r, c, k: k * this.fade });
    if (air) this.glow(x, y, r * 0.85, c, k * air);
  }
  mark(x, row, ch, c) {
    this.marks.push({ col: Math.floor((x + this.ox) / 8), row, ch, c });
  }

  shade(night = 1) {
    const { cols, rows, W, kind, rgb, lights, used } = this;
    for (let cy = 0; cy < rows; cy++)
      for (let cx = 0; cx < cols; cx++) {
        if (!used[cy * cols + cx]) continue;
        for (let q = 0; q < 4; q++) {
          const x0 = cx * 8 + (q & 1) * 4;
          const y0 = cy * 16 + (q >> 1) * 8;
          let r = 0;
          let g = 0;
          let b = 0;
          for (const L of lights) {
            const dx = x0 + 2 - L.x;
            const dy = (y0 + 4 - L.y) * 1.1;
            const d = Math.sqrt(dx * dx + dy * dy) / L.r;
            if (d < 1) {
              const f = ((1 - d) * (1 - d) * L.k) / 255;
              r += L.c[0] * f;
              g += L.c[1] * f;
              b += L.c[2] * f;
            }
          }
          for (let y = y0; y < y0 + 8; y++)
            for (let x = x0; x < x0 + 4; x++) {
              const i = y * W + x;
              const t = TAKES[kind[i]];
              if (!t) continue;
              const n = i * 3;
              const a = t[0] * night;
              let R = rgb[n] * (a + r * t[1]);
              let G = rgb[n + 1] * (a + g * t[1]);
              let B = rgb[n + 2] * (a + b * t[1]);
              const m = Math.max(R, G, B);
              if (m > 246) {
                const s = 246 / m;
                const w = Math.min(0.42, (m - 246) / 620);
                R = R * s + (255 - R * s) * w;
                G = G * s + (250 - G * s) * w;
                B = B * s + (238 - B * s) * w;
              }
              rgb[n] = R;
              rgb[n + 1] = G;
              rgb[n + 2] = B;
            }
        }
      }
  }

  /** The packed art keeps to the colours the terminal shows. Glowing air steps down in a fine checker, so it has no hard rings. */
  settle() {
    const { cols, rows, cells, used } = this;
    const soft = (c, x, y) => {
      if (c === DEFAULT) return DEFAULT;
      const k = ((x + y) & 1 ? 0.5 : -0.5) * this.grain;
      const e = s => clamp(((c >> s) & 255) + k * 17, 0, 255) | 0;
      const v = snap((e(16) << 16) | (e(8) << 8) | e(0), true);
      return v === NIGHT ? DEFAULT : v;
    };
    for (let cy = 0; cy < rows; cy++)
      for (let cx = 0; cx < cols; cx++) {
        const o = (cy * cols + cx) * 3;
        const cp = cells[o];
        let a = cells[o + 1];
        let b = cells[o + 2];
        if ((cp === 0x20 && b !== DEFAULT) || (cp === 0x2580 && !used[cy * cols + cx])) {
          // one flat colour, or light: whichever cell comes closest
          const A = cp === 0x20 || a === DEFAULT ? (cp === 0x20 ? b : NIGHT) : a;
          const B = b === DEFAULT ? NIGHT : b;
          const m = mixed(
            ((((A >> 16) + (B >> 16)) >> 1) << 16) | (((((A >> 8) & 255) + ((B >> 8) & 255)) >> 1) << 8) | (((A & 255) + (B & 255)) >> 1),
          );
          const v = m[0] === 0x20 ? (m[1] === DEFAULT ? NIGHT : m[1]) : flat(m[0], m[1], m[2]);
          const p = snap(A);
          const q = snap(B);
          if (cp === 0x20 || gap(v, A) + gap(v, B) <= gap(p, A) + gap(q, B)) {
            cells[o] = m[0];
            cells[o + 1] = m[1];
            cells[o + 2] = m[2];
            continue;
          }
          a = soft(a, cx, cy * 2);
          b = soft(b, cx, cy * 2 + 1);
          if (a === b) {
            cells[o] = 0x20;
            cells[o + 1] = a;
            cells[o + 2] = a;
          } else if (a === DEFAULT) {
            cells[o] = 0x2584;
            cells[o + 1] = b;
            cells[o + 2] = a;
          } else {
            cells[o + 1] = a;
            cells[o + 2] = b;
          }
          continue;
        }
        if (a !== DEFAULT) a = snap(a);
        if (b !== DEFAULT) b = cp >= 0x2800 && !used[cy * cols + cx] ? soft(b, 0, 0) : snap(b);
        if (a === b) cells[o] = 0x20;
        cells[o + 1] = a;
        cells[o + 2] = b;
      }
  }
  fit() {
    const { cols, rows, W, kind, rgb, cells, back, near, far, hill, tq, tk, dw, air, used } = this;
    const all = CW * CH;
    const wide = rows > 12;
    const st = wide && !this.quiet ? 25 : 4;
    const sa = wide && !this.quiet ? 10 : 1;
    const q = v => Math.max(0, Math.min(255, Math.round(v / st) * st));
    const pack = (r, g, b) => (q(r) << 16) | (q(g) << 8) | q(b);
    const roll = v => 165 * (1 - Math.exp(-v / 165));
    const e1 = (v, k) => Math.max(0, Math.min(255, back[k] + Math.round((v - back[k]) / sa) * sa));
    const exact = (r, g, b) => (e1(r, 0) << 16) | (e1(g, 1) << 8) | e1(b, 2);
    const A0 = new Float64Array(3);
    const A1 = new Float64Array(3);
    const M = new Float64Array(3);
    // Sixteen bands: left and right halves of eight rows of samples two deep. Each holds the solid
    // samples (count, r, g, b), then every sample (r, g, b, sum of squares).
    const V = new Float64Array(16 * 8);
    for (let cy = 0; cy < rows; cy++)
      for (let cx = 0; cx < cols; cx++) {
        let lit = false;
        for (let h = 0; h < 2; h++) {
          const f = this.feather ? clamp((cy * 2 + h + 0.4) / this.feather) : 1;
          for (let k = 0; k < 3; k++) {
            const a = air[((cy * 2 + h) * cols + cx) * 3 + k];
            const v = a ? roll(a) * f : 0;
            (h ? A1 : A0)[k] = back[k] + v;
            if (v > 2.2) lit = true;
          }
        }
        const o = (cy * cols + cx) * 3;
        for (let k = 0; k < 3; k++) M[k] = (A0[k] + A1[k]) / 2;
        let tiles = 0;
        for (let q = 0; q < 4; q++) {
          const n = ((cy * 2 + (q >> 1)) * dw + cx * 2 + (q & 1)) * 4;
          const z = q < 2 ? A0 : A1;
          const k = (tk[q] = hill[n + 3]);
          if (k) tiles++;
          for (let j = 0; j < 3; j++) tq[q * 3 + j] = z[j] + (hill[n + j] - z[j]) * k;
        }
        let solid = 0;
        let lo = 999;
        let hi = -1;
        let tr = 0;
        let tg = 0;
        let tb = 0;
        let dev = 0;
        if (used[cy * cols + cx]) {
          V.fill(0);
          let f0 = 0;
          let f1 = 0;
          let f2 = 0;
          for (let y = 0; y < CH; y++)
            for (let x = 0; x < CW; x++) {
              const i = (cy * CH + y) * W + cx * CW + x;
              const on = kind[i];
              const a = y < 8 ? A0 : A1;
              const v = ((y >> 1) * 2 + (x >> 2)) * 8;
              const r = on ? rgb[i * 3] : a[0];
              const g = on ? rgb[i * 3 + 1] : a[1];
              const b = on ? rgb[i * 3 + 2] : a[2];
              const s = r + g + b;
              if (on) {
                solid++;
                V[v]++;
                V[v + 1] += r;
                V[v + 2] += g;
                V[v + 3] += b;
              }
              V[v + 4] += r;
              V[v + 5] += g;
              V[v + 6] += b;
              V[v + 7] += r * r + g * g + b * b;
              if (x + y === 0) {
                f0 = r;
                f1 = g;
                f2 = b;
              } else {
                const d = Math.abs(r - f0) + Math.abs(g - f1) + Math.abs(b - f2);
                if (d > dev) dev = d;
              }
              if (s < lo) lo = s;
              if (s > hi) hi = s;
            }
          for (let v = 0; v < 128; v += 8) {
            tr += V[v + 4];
            tg += V[v + 5];
            tb += V[v + 6];
          }
          tr /= all;
          tg /= all;
          tb /= all;
        }
        let bits = 0;
        let r = 0;
        let g = 0;
        let b = 0;
        let top = 0;
        if (solid === 0 || solid === all)
          for (let j = 0; j < 4; j++)
            for (let i = 0; i < 2; i++) {
              const n = ((cy * 4 + j) * dw + cx * 2 + i) * 4;
              const L = solid === 0 && !tiles && far[n + 3] > near[n + 3] ? far : near;
              const k = L[n + 3];
              if (k <= top) continue;
              bits = DOTS[j * 2 + i];
              r = L[n];
              g = L[n + 1];
              b = L[n + 2];
              top = k;
            }
        if (solid === 0 && tiles) {
          // the split of the four quarters that sits closest to them
          used[cy * cols + cx] = 1;
          const part = (i, on) => {
            let n = 0;
            let own = 0;
            let e = 0;
            const c = [0, 0, 0];
            for (let q = 0; q < 4; q++)
              if (((i >> q) & 1) === on) {
                n++;
                if (tk[q]) own++;
                for (let j = 0; j < 3; j++) c[j] += tq[q * 3 + j];
              }
            for (let j = 0; j < 3; j++) c[j] /= n || 1;
            for (let q = 0; q < 4; q++) if (((i >> q) & 1) === on) for (let j = 0; j < 3; j++) e += (tq[q * 3 + j] - c[j]) ** 2;
            return { n, own, e, c };
          };
          if (bits) {
            const { c } = part(0, 0);
            const k = clamp(top);
            cells[o] = 0x2800 | bits;
            cells[o + 1] = pack(c[0] + (r - c[0]) * k, c[1] + (g - c[1]) * k, c[2] + (b - c[2]) * k);
            cells[o + 2] = pack(...c);
            continue;
          }
          let low = Infinity;
          let A = null;
          let B = null;
          let cp = 0;
          for (let i = 0; i < 8; i++) {
            const a = part(i, 1);
            const b = part(i, 0);
            if (a.e + b.e < low - (i ? 60 : 0)) {
              low = a.e + b.e;
              A = a;
              B = b;
              cp = i;
            }
          }
          const hue = p => (p.own ? pack(...p.c) : lit ? exact(...p.c) : DEFAULT);
          const bg = hue(B);
          const fg = cp ? hue(A) : bg;
          if (fg === bg) {
            cells[o] = 0x20;
            cells[o + 1] = cells[o + 2] = bg;
          } else if (fg === DEFAULT) {
            cells[o] = QUAD.charCodeAt(15 - cp);
            cells[o + 1] = bg;
            cells[o + 2] = fg;
          } else {
            cells[o] = QUAD.charCodeAt(cp);
            cells[o + 1] = fg;
            cells[o + 2] = bg;
          }
          continue;
        }
        if (solid === 0 || (solid === all && (dev < 26 || (bits && top > 0.5 && hi - lo < 150)))) {
          const c0 = solid ? tr : M[0];
          const c1 = solid ? tg : M[1];
          const c2 = solid ? tb : M[2];
          const bg = solid ? pack(tr, tg, tb) : lit ? exact(M[0], M[1], M[2]) : DEFAULT;
          if (bits) {
            const e = clamp(top);
            cells[o] = 0x2800 | bits;
            cells[o + 1] = pack(c0 + (r - c0) * e, c1 + (g - c1) * e, c2 + (b - c2) * e);
            cells[o + 2] = bg;
          } else if (solid) {
            cells[o] = 0x20;
            cells[o + 1] = bg;
            cells[o + 2] = bg;
          } else if (!lit) {
            cells[o] = 0x20;
            cells[o + 1] = DEFAULT;
            cells[o + 2] = DEFAULT;
          } else {
            cells[o] = 0x2580;
            cells[o + 1] = exact(A0[0], A0[1], A0[2]);
            cells[o + 2] = exact(A1[0], A1[1], A1[2]);
          }
          continue;
        }
        const flat = this.crisp[cy * cols + cx] === 1;
        let best = Infinity;
        let cp = 0x20;
        let clearA = true;
        let clearB = true;
        let A = null;
        let C = null;
        // Every sample of the cell, then the character whose two parts sit closest to it. Drawn figures keep
        // their own flat colours (flat); the rest take each part's average, which softens a moving edge.
        const px = this.px;
        const on = this.on;
        for (let y = 0; y < CH; y++)
          for (let x = 0; x < CW; x++) {
            const i = (cy * CH + y) * W + cx * CW + x;
            const n = (y * CW + x) * 3;
            const z = y < 8 ? A0 : A1;
            const v = (y >> 3) * 2 + (x >> 2);
            const tile = !kind[i] && tk[v] > 0;
            on[y * CW + x] = tile ? 9 : kind[i];
            for (let k = 0; k < 3; k++) px[n + k] = tile ? tq[v * 3 + k] : kind[i] ? rgb[i * 3 + k] : z[k];
          }
        let tones = null;
        if (flat) {
          const seen = new Map();
          for (let n = 0; n < all; n++) {
            const j = n * 3;
            const key = on[n] ? (Math.round(px[j] / 14) << 16) | (Math.round(px[j + 1] / 14) << 8) | Math.round(px[j + 2] / 14) : -1;
            let e = seen.get(key);
            if (!e) seen.set(key, (e = [0, 0, 0, 0]));
            e[0] += px[j];
            e[1] += px[j + 1];
            e[2] += px[j + 2];
            e[3]++;
          }
          tones = [...seen]
            .sort((p, q) => q[1][3] - p[1][3])
            .slice(0, 5)
            .map(([key, e]) =>
              key < 0 ? [M[0], M[1], M[2], 1] : [Math.round(e[0] / e[3]), Math.round(e[1] / e[3]), Math.round(e[2] / e[3]), 0],
            );
        }
        for (const [code, mask, n1] of FINE) {
          let e = 0;
          let c0 = null;
          let c1 = null;
          let k0 = false;
          let k1 = false;
          for (let part = 1; part >= 0; part--) {
            const n = part ? n1 : all - n1;
            if (!n) continue;
            let r0 = 0;
            let g0 = 0;
            let b0 = 0;
            let sq = 0;
            let own = 0;
            for (let i = 0; i < all; i++)
              if (mask[i] === part) {
                const j = i * 3;
                r0 += px[j];
                g0 += px[j + 1];
                b0 += px[j + 2];
                sq += px[j] * px[j] + px[j + 1] * px[j + 1] + px[j + 2] * px[j + 2];
                if (on[i]) own++;
              }
            let c;
            let clear = own * 2 < n;
            if (tones) {
              let low = Infinity;
              for (const q of tones) {
                const v = sq - 2 * (q[0] * r0 + q[1] * g0 + q[2] * b0) + n * (q[0] * q[0] + q[1] * q[1] + q[2] * q[2]);
                if (v < low) {
                  low = v;
                  c = q;
                }
              }
              clear = c[3] === 1;
              e += low;
            } else {
              c = clear && own * 8 < n ? [M[0], M[1], M[2]] : [r0 / n, g0 / n, b0 / n];
              clear = clear && own * 8 < n;
              e += sq - 2 * (c[0] * r0 + c[1] * g0 + c[2] * b0) + n * (c[0] * c[0] + c[1] * c[1] + c[2] * c[2]);
            }
            if (part) {
              c1 = c;
              k1 = clear;
            } else {
              c0 = c;
              k0 = clear;
            }
          }
          if (e < best - 0.5) {
            best = e;
            cp = code;
            A = c1;
            C = c0 || c1;
            clearA = k1;
            clearB = c0 ? k0 : k1;
          }
        }
        const f6 = v => Math.min(255, Math.round(v / 6) * 6);
        const own = flat ? (r, g, b) => (f6(r) << 16) | (f6(g) << 8) | f6(b) : pack;
        const fg = clearA && !lit ? DEFAULT : clearA ? exact(...A) : own(...A);
        const bg = clearB && !lit ? DEFAULT : clearB ? exact(...C) : own(...C);
        if (cp === FULL || fg === bg) {
          cells[o] = 0x20;
          cells[o + 1] = fg;
          cells[o + 2] = fg;
        } else if (fg === DEFAULT) {
          // the terminal's own colour can't be a character's colour here, so draw the other side
          const inv = invert(cp);
          if (inv) {
            cells[o] = inv;
            cells[o + 1] = bg;
            cells[o + 2] = DEFAULT;
          } else {
            cells[o] = cp;
            cells[o + 1] = exact(...back);
            cells[o + 2] = bg;
          }
        } else {
          cells[o] = cp;
          cells[o + 1] = fg;
          cells[o + 2] = bg;
        }
      }
    for (const m of this.marks) {
      if (m.col < 0 || m.row < 0 || m.col >= cols || m.row >= rows) continue;
      const o = (m.row * cols + m.col) * 3;
      if (cells[o] === 0x2580) cells[o + 2] = cells[o + 1];
      cells[o] = m.ch.codePointAt(0);
      cells[o + 1] = pack(...m.c);
    }
    if (this.quiet) this.settle();
    return cells;
  }
}
const QI = new Map([...QUAD].map((c, i) => [c.codePointAt(0), i]));
const invert = cp => {
  const i = QI.get(cp);
  return i === undefined ? 0 : QUAD.codePointAt(15 - i);
};

/**
 * Draws the cells as pixels, the way the terminal does: put(x, y, w, h, colour). Other characters go to `text`.
 * Dots come from the terminal's font, bunched in the middle of their cell: 3 pixels apart in a 9 by 17 cell, then 6 across
 * and 8 down to the next cell's (Git Bash's window, 2026-12-23). Drawn evenly, a moon made of dots looked whole only here.
 */
export function paint(cells, cols, rows, w, h, back, put, text, prev = null) {
  const col = c => (c === DEFAULT ? back : c);
  const L = Math.round(w / 2);
  const M = Math.round(h / 2);
  const d = Math.max(1, Math.round(w * 0.17));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const o = (r * cols + c) * 3;
      const cp = cells[o];
      const fg = col(cells[o + 1]);
      const bg = col(cells[o + 2]);
      const x = c * w;
      const y = r * h;
      const drawn = cp === 0x20 || (cp >= 0x2580 && cp <= 0x259f) || (cp >= 0x2800 && cp < 0x2900);
      if (prev && drawn && prev[o] === cp && prev[o + 1] === cells[o + 1] && prev[o + 2] === cells[o + 2]) continue; // unchanged since the last frame
      put(x, y, w, h, bg);
      if (cp === 0x20) continue;
      if (isShade(cp)) {
        put(x, y, w, h, flat(cp, fg, bg));
        continue;
      }
      if (cp >= 0x2800 && cp < 0x2900) {
        const b = cp & 255;
        for (let j = 0; j < 4; j++)
          for (let i = 0; i < 2; i++)
            if (b & DOTS[j * 2 + i])
              put(x + Math.round(w * (0.37 + i * 0.33) - d / 2), y + Math.round(h * (0.265 + j * 0.177) - d / 2), d, d, fg);
      } else if (QI.has(cp)) {
        const i = QI.get(cp);
        if (i & 1) put(x, y, L, M, fg);
        if (i & 2) put(x + L, y, w - L, M, fg);
        if (i & 4) put(x, y + M, L, h - M, fg);
        if (i & 8) put(x + L, y + M, w - L, h - M, fg);
      } else if (cp >= 0x2581 && cp <= 0x2587) {
        const t = Math.round((h * (cp - 0x2580)) / 8);
        put(x, y + h - t, w, t, fg);
      } else if (cp >= 0x2589 && cp <= 0x258f) put(x, y, Math.round((w * (0x2590 - cp)) / 8), h, fg);
      else text(x, y, w, h, String.fromCodePoint(cp), fg);
    }
}
