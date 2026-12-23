// Clawd in parts, the night valley, and the things in it. Samples throughout: a cell is 8 x 16.
import { BODY, GLOW, SNOW, WOOD, clamp, mix, s4, s8, smooth } from './engine.js';
import { skin } from './solid.js';
import { nightfall } from '../../../clawd-kit/clawd/hooks/valley/palette.js';

// Clawd's body, its lit top and its shaded side, and his eyes and his cheeks: orange, or blue for the blue theme.
export const COATS = {
  orange: { O: [217, 119, 87], OL: [230, 137, 104], OD: [181, 90, 65], INK: [0, 0, 0], BLUSH: [236, 132, 112] },
  blue: { O: [102, 178, 246], OL: [152, 210, 255], OD: [62, 122, 196], INK: [0, 0, 0], BLUSH: [240, 160, 204] },
};
export let { O, OL, OD, INK, BLUSH } = COATS.orange;
/** Puts him and his night in one colour, for everything drawn after it. */
export function wear(colour) {
  ({ O, OL, OD, INK, BLUSH } = COATS[colour]);
  skin(colour);
  nightfall(colour);
}
export const WARM = [255, 160, 78];
export const MOON = [150, 186, 255];
export const FLOOR = 96; // the snow's surface where he stands: a cell edge
export const hash = n => {
  let t = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  t ^= t >>> 13;
  t = Math.imul(t, 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
};
export const noise = x => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
};
export const at = (x, y) => ({ x: s4(x), y: s8(y), sx: 1, sy: 1, snap: true });
export const free = (x, y, rot = 0, s = 1) => ({ x, y, sx: s, sy: s, rot });

/**
 * Clawd, feet at (x, y). eyes: open, half, shut, happy, x, wide, cross. gaze: -1 to 1 across, look: -1 to 1 down.
 * legs: walking phase in steps, or null. armL and armR: 0 resting to 1 straight up, or -1 hidden.
 * crouch: 0 standing, 1 low, 2 sitting. st: stretch in samples, taller and thinner above 0, squat and wide below.
 * flip: standing on his head, y is then his head's top edge.
 * His feet, sides and eyes keep to the grid, so they stay sharp; walking slides him by an eighth of a cell, the finest
 * a terminal draws, and standing, the top of his head rises and falls by eighths.
 */
export function clawd(S, p) {
  const {
    sc = 1,
    rot = 0,
    crouch = 0,
    eyes = 'open',
    gaze = 0,
    look = 0,
    turn = 0,
    legs = null,
    kick = null,
    armL = 0,
    armR = 0,
    mini = false,
    flip = false,
    st = 0,
  } = p;
  const fine = p.fine ?? (sc === 1 && !flip);
  const x = p.x;
  const y = p.y;
  const sliding = legs !== null || p.slide; // one direction at a time: a cell can split across or up, not both
  const T = {
    x: rot ? x : fine ? (sliding ? Math.round(x) : s8(x)) : s4(x),
    y: rot ? y : s8(y),
    sx: sc,
    sy: flip ? -sc : sc,
    rot,
    snap: !rot && !fine,
  };
  if (!mini) {
    S.heroX = T.x + S.ox;
    if (!S.hero) return T;
    S.quieten(T.x, T.y - 32 * T.sy, 62 * sc, 56 * sc);
    if (fine && sc === 1) S.hollow(s8(T.x) - 48, s8(T.x) + 48, T.y - 16, T.y);
  }
  const d = (T.d = fine && sliding ? s8(8 * crouch - st) : Math.round((8 * crouch - st + (fine ? y - s8(y) : 0)) / 2) * 2);
  const R = (a, b, w, h, c) => S.rect(T, a, b, w, h, c);
  const was = S.flat;
  S.flat = !mini;
  if (p.board) board(S, T, p.board);
  [-32, -16, 8, 24].forEach((lx, i) => {
    let up = 0;
    let sh = 0;
    if (legs !== null && fine) {
      const f = (legs / 4 + (i % 2) / 2) * Math.PI * 2;
      up = Math.round(Math.max(0, Math.sin(f)) * 4) * 2;
      sh = Math.round(-Math.cos(f) * 5) * (turn || 1);
    } else if (legs !== null) {
      const f = Math.floor(legs + (i % 2) * 2) & 3;
      up = f === 1 ? 8 : 0;
      sh = (f === 1 ? 4 : f === 3 ? -4 : 0) * (turn || 1);
    }
    if (kick !== null) {
      sh = Math.round(Math.sin(kick + i * 1.7) * 4);
      up = Math.round(Math.max(0, Math.sin(kick * 1.3 + i * 2)) * 4) * 2;
    }
    const low = clamp(d, 0, 16);
    const h = 16 - low - up;
    if (h > 0) R(lx + sh, -16 + low, 8, h, i === 0 || i === 3 ? OD : O);
  });
  const arm = (side, v) => {
    if (v >= 0)
      R(side > 0 ? 32 : -40, fine && !rot ? s8(-40 + d - v * 32) : -40 + d - v * 32, 8, v > 0.3 ? 24 : 16, side * (turn || 1) > 0 ? O : OD);
  };
  arm(-1, armL);
  arm(1, armR);
  const tall = 48 + clamp(d, 0, 16) - d;
  R(-32, -64 + d, 64, tall, O);
  R(-32, -64 + d, 64, 8, OL);
  if (turn) R(turn > 0 ? -32 : 24, -64 + d, 8, tall, OD);
  if (p.band) {
    R(-32, -56 + d, 64, 8, p.band);
    R(-48, -56 + d + (p.flap ? -8 : 8), 16, 8, p.band);
  }
  const gx = Math.round(gaze) * 4 + turn * 4;
  const gy = look > 0.6 ? 8 : look < -0.6 ? -8 : 0;
  const ey = fine && !rot ? s8(T.y - 48 + d + gy) - T.y : -48 + d + gy;
  const X = mini ? [-24, 16] : [-20, 12];
  // A cell can be cut at any eighth across or up, never both. A piece of an eye that doesn't fill its rows sits on half cells,
  // or the sliver that spills into the next one comes out as a line the whole row tall (2026-12-23, his shiver).
  const E = (a, b, w, h, c) => {
    if (rot || mini) return R(a, b, w, h, c);
    const [x0, x1] = [T.x + a * T.sx, T.x + (a + w) * T.sx];
    const [y0, y1] = [T.y + b * T.sy, T.y + (b + h) * T.sy].sort((m, n) => m - n);
    const on = (n, ...edges) => edges.every(v => v % n === 0);
    if (on(16, y0, y1) || (!sliding && on(8, x0, x1))) return R(a, b, w, h, c);
    const [left, top] = [s4(x0), s8(y0)];
    S.rect({ x: left, y: top, sx: 1, sy: 1 }, 0, 0, Math.max(4, s4(x1 - x0)), Math.max(8, s8(y1) - top), c);
  };
  if (!p.kit)
    for (const e of X) {
      const ex = e + gx;
      if (eyes === 'open') E(ex, ey, 8, 16, INK);
      else if (eyes === 'half') E(ex, ey + 8, 8, 8, INK);
      else if (eyes === 'cross') {
        E(ex, ey + 4, 8, 12, INK);
        E(e < 0 ? ex + 4 : ex, ey, 4, 8, OD);
      } else if (eyes === 'wide') {
        E(ex - 4, ey - 8, 16, 24, [250, 244, 236]);
        E(ex, ey, 8, 8, INK);
      } else if (eyes === 'shut') {
        const yy = T.y + (ey + 12) * T.sy;
        const xx = T.x + (ex - 4) * sc;
        const line = Math.round(yy / 16) * 16 - ((T.y + ey * T.sy) & 15 ? 0 : 4 * Math.min(2, sc));
        S.rect(
          { x: rot ? s4(xx) : fine ? xx : s8(xx + S.ox) - S.ox, y: rot ? yy : line, sx: 1, sy: 1, rot: 0 },
          0,
          0,
          s4(16 * sc),
          4 * Math.min(2, sc),
          INK,
        );
      } else if (eyes === 'happy') {
        E(ex - 4, ey + 8, 4, 8, INK);
        E(ex, ey, 8, 8, INK);
        E(ex + 8, ey + 8, 4, 8, INK);
      } else if (eyes === 'x')
        ['#.#', '.#.', '#.#'].forEach((row, j) =>
          [...row].forEach((ch, i) => {
            if (ch === '#') E(ex - 4 + (e > 0 ? 4 : 0) + i * 4, ey - 4 + j * 8, 4, 8, INK);
          }),
        );
    }
  if (p.blush) for (const e of [-28, 20]) R(e + gx, -32 + d, 8, 8, BLUSH);
  if (p.kit) gear(S, T, d);
  if (p.cap) S.rect(T, -28, -72 + d, 56, 8, [232, 240, 254], GLOW);
  S.flat = was;
  return T;
}
function gear(S, T, d) {
  // a toque and goggles for the slopes
  const R = (a, b, w, h, c, k) => S.rect(T, a, b + d, w, h, c, k);
  const red = [206, 58, 62];
  const cream = [246, 236, 220];
  R(-28, -88, 56, 20, red);
  R(-20, -96, 40, 8, red);
  R(-28, -80, 56, 5, cream);
  R(-34, -72, 68, 12, cream);
  R(-8, -110, 16, 14, cream);
  R(-32, -52, 64, 10, [44, 40, 58]);
  for (const x of [-26, 6]) {
    R(x, -58, 24, 22, [44, 40, 58]);
    R(x + 3, -55, 18, 16, [66, 206, 226], GLOW);
    R(x + 3, -55, 7, 7, [226, 252, 255], GLOW);
  }
}
function board(S, T, c) {
  S.rect(T, -56, 0, 112, 9, c[0]);
  S.rect(T, -56, 6, 112, 4, c[1]);
  S.poly(
    T,
    [
      [-56, 0],
      [-72, -8],
      [-72, -1],
      [-56, 10],
    ],
    c[0],
  );
  S.poly(
    T,
    [
      [56, 0],
      [72, -8],
      [72, -1],
      [56, 10],
    ],
    c[0],
  );
  S.rect(T, -24, 0, 12, 6, c[2]);
  S.rect(T, 14, 0, 12, 6, c[2]);
}

/** Stars, a moon, an aurora and two ranges of mountains lit from the left. cam slides each at its own speed; big: scale. */
export function sky(S, t, cam = 0, o = {}) {
  const ox = S.ox;
  const fade = S.fade;
  S.ox = S.wing;
  S.fade *= S.sky;
  if (S.fade > 0.02) heavens(S, t, cam + S.pan, o);
  else if (o.moon !== 0) S.lights.push({ x: S.V * 0.84, y: 24, r: 420, c: MOON, k: 0.34 * (o.dim ?? 1) });
  S.ox = ox;
  S.fade = fade;
}
// four quarters to a cell, and never an odd one on the right of its cell: Git Bash's window pays for those, so the player drops them there
const CRESCENT = ['..#ooo..', '###ooooo', '####oooo', '..####..'];
const RANGE = [
  [
    [0, 0, 0],
    [0, 0, 0],
    [51, 53, 70],
    [42, 42, 57],
  ],
  [
    [176, 190, 222],
    [104, 116, 152],
    [76, 86, 118],
    [54, 58, 84],
  ],
]; // far and near: snow in light and shade, rock in light and shade
function heavens(S, t, cam, o) {
  const { big = 1, dim = 1, moon = 0.84, rise = 1 } = o;
  const dw = S.dw;
  const base = o.base || S.H - 16;
  const L = Math.ceil(-S.ox / 4);
  const Rr = L + dw;
  const count = dw * S.dh * 0.012;
  if (!S.quiet)
    for (let n = 0; n < count; n++) {
      const x = Math.floor(hash(n * 7 + 1) * dw);
      const y = Math.floor(hash(n * 7 + 2) * (S.dh - 12));
      const m = hash(n * 7 + 3) ** 4;
      S.spot(
        x * 4 - S.ox,
        y * 4,
        n % 5 === 0 ? [255, 214, 170] : n % 3 === 0 ? [176, 204, 255] : [232, 234, 246],
        (0.2 + 0.75 * m) * (0.68 + 0.32 * Math.sin(t * (1 + hash(n) * 2.6) + n)) * dim,
        true,
      );
    }
  if (moon) {
    const mx = S.V * moon - (S.ox - S.wing) * 0.92 - cam * 0.02;
    const my = 24 * big;
    const r = 10.5 * (1 + (big - 1) * 0.5);
    S.glow(mx, my, 100 * big, MOON, 0.24 * dim);
    const X = s8(mx);
    const Y = Math.round(my / 16) * 16;
    const put = (a, b, lit) => S.dab(X + a, Y + b, lit ? [255, 250, 232] : [74, 78, 100], dim, true);
    if (big === 1)
      CRESCENT.forEach((l, j) =>
        [...l].forEach((ch, i) => {
          if (ch !== '.') put(i * 4 - 16, j * 8 - 16, ch === '#');
        }),
      );
    else {
      const R = r * 2;
      for (let b = 4 - s8(R + 8); b < R; b += 8)
        for (let a = 2 - s8(R + 8); a < R; a += 4) if (Math.hypot(a, b) < R) put(a, b, Math.hypot(a - R * 0.46, b + R * 0.3) > R * 0.86);
    }
    S.lights.push({ x: mx, y: my, r: 420 * big, c: MOON, k: 0.34 * dim * S.fade });
  }
  if (o.aurora) aurora(S, t, o.aurora);
  // Mountains in square steps, a cell across for every half row up: whole halves of cells, which no terminal can break up.
  for (const [par, hi, lo, gap, seed, near] of [
    [0.1, 78, 44, 104, 11, 0],
    [0.22, 62, 22, 132, 57, 1],
  ]) {
    const shift = Math.round((cam * par) / 8);
    const G = (gap * big) / 8;
    const foot = Math.round(base / 8);
    for (let i = Math.floor(L / 2); i < Rr / 2; i++) {
      const w = i + shift;
      const k0 = Math.floor(w / G);
      let up = 0;
      let tall = 0;
      let off = 0;
      for (let k = k0 - 2; k <= k0 + 2; k++) {
        const c = Math.round((k + 0.5 + (hash(k * 17 + seed) - 0.5) * 0.6) * G);
        const t = Math.round(((lo + (hi - lo) * hash(k * 29 + seed + 5)) * big * rise) / 8);
        const d = w - c;
        const ledge = 2 + Math.floor(hash(k * 13 + seed) * 3);
        const h = t - Math.abs(d) + (d > ledge ? 1 : 0) + (d < -ledge - 1 ? 1 : 0);
        if (h > up) {
          up = h;
          tall = t;
          off = d;
        }
      }
      for (let j = 1; j <= up; j++) {
        const down = tall - j;
        const snow = near && tall > 4 && down < 2 + (hash(w * 7 + seed) > 0.6 ? 1 : 0);
        const c = RANGE[near][snow ? (off <= 0 ? 0 : 1) : off <= 0 ? 2 : 3];
        for (const x of [0, 4]) S.dab(i * 8 + x, (foot - j) * 8, c, dim, true);
      }
    }
  }
}

export function aurora(S, t, k = 1, y0 = 0, H = S.H) {
  const big = H > 200;
  const reach = big ? 0.72 : 1;
  const J = y0 / 8;
  for (let i = 0; i < S.cols; i++)
    for (let b = 0; b < 2; b++) {
      const x = (i * 8 - S.ox) / S.V;
      const foot = H * reach * (0.52 + b * 0.2 + 0.13 * Math.sin(x * 5.2 + t * 0.5 + b * 2) + 0.05 * Math.sin(x * 13 - t * 0.8));
      const side = 1 - smooth(0.02, 0.42, Math.max(-x, x - 1));
      const ray = (0.4 + 0.6 * noise(i * 0.42 + t * (b ? -1 : 1.3) + b * 60)) * k * side;
      if (side <= 0) continue;
      const len = H * reach * (0.42 + 0.4 * noise(i * 0.2 + t * 0.6 + b * 9));
      for (let j = 0; j * 8 < foot + 12; j++) {
        const f = 1 - (foot - j * 8) / len;
        if (f <= 0) continue;
        const v = f > 1 ? Math.max(0, 1 - ((f - 1) * len) / 12) : f ** 1.7;
        S.haze(i, j + J, mix([134, 60, 250], b ? [20, 190, 220] : [30, 240, 130], smooth(0.05, 0.55, f)), v * ray * 0.92);
      }
    }
}

/** One great mountain, lit from the left: px its middle, top its peak. */
export function peak(S, px, top, k = 1, wide = 1) {
  const base = S.H - 16;
  for (let i = 0; i < S.dw; i++) {
    const x = i * 4 - S.ox;
    const off = Math.abs(x - px);
    const h = top + off * (1.02 / wide) + 22 * (noise(x / 34 + 7) - 0.5) * clamp(off / 60) + 7 * (noise(x / 7) - 0.5);
    if (i % 2 === 0)
      for (let j = Math.max(0, Math.round(h / 8)); j < S.rows * 2; j++) {
        const n = (j * S.cols + (i >> 1)) * 3;
        const q = 1 - 0.86 * k;
        S.air[n] *= q;
        S.air[n + 1] *= q;
        S.air[n + 2] *= q;
      }
    for (let j = Math.max(0, Math.round(h / 8)); j * 8 < base; j++) {
      const y = j * 8 + 4;
      const down = (y - top) / (base - top);
      const spur = px + 46 * Math.sin((y - top) / 62) * clamp((y - top) / 90) + 18 * (noise(y / 11) - 0.5);
      const rib = noise(x / 26 + y / 58) > 0.56;
      const lit = x < spur ? !(rib && down > 0.25) : rib && down > 0.32 && noise(x / 26 + y / 58 + 9) > 0.5;
      const grain = 0.9 + 0.2 * noise(x / 9 + y / 5 + 3);
      const c = lit ? mix([226, 236, 252], [104, 130, 184], clamp(down * 1.15)) : mix([84, 102, 152], [48, 58, 92], clamp(down * 1.15));
      S.dab(x, y, [c[0] * grain, c[1] * grain, c[2] * grain], k, true);
    }
  }
}

/** The snow he stands on. bumps: how far drifts rise; level: extra depth on top; add(x) may add more. */
export function ground(S, t, cam = 0, o = {}) {
  const { bumps = 6, level = 0, add = null, skip = null } = o;
  const bottom = S.H;
  const c = [0, 0, 0]; // one colour, reused: this runs for every sample of snow
  for (let x = -S.ox; x < S.W - S.ox; x++) {
    if (skip && skip(x)) continue;
    const wx = x + Math.round(cam);
    const top = bottom - 16 - level - bumps * clamp(noise(wx / 58 + 3) * 1.5 - 0.55) - (add ? add(x) : 0);
    const grain = 0.96 + 0.08 * noise(wx / 8);
    for (let y = Math.max(0, Math.floor(top)); y < bottom; y++) {
      const d = y - top;
      const k = clamp((d - 5) / (18 + level * 0.8));
      if (d < 5) {
        c[0] = 226 * grain;
        c[1] = 236 * grain;
        c[2] = 252 * grain;
      } else {
        c[0] = (164 - 80 * k) * grain;
        c[1] = (184 - 86 * k) * grain;
        c[2] = (222 - 82 * k) * grain;
      }
      S.set(x, y, c, SNOW);
    }
  }
  if (!S.quiet)
    for (let n = 0; n < 26; n++) {
      const wx = hash(n * 11 + 4) * 760;
      const x = ((((wx - cam) % 760) + 760) % 760) - 60;
      const k = Math.sin(t * (1.4 + hash(n) * 2) + n * 2.4);
      if (k > 0.55) S.spot(x, bottom - 12 + 8 * hash(n + 90) - level * hash(n + 7), [255, 255, 255], (k - 0.4) * 1.3);
    }
}

/** A pine, its foot at (x, y), `n` tiers of two pixel rows. Dark until something lights it. */
export function pine(S, x, y, n = 4, seed = 1) {
  const T = at(x, y);
  const g = [
    [74, 140, 108],
    [88, 152, 116],
    [66, 128, 122],
  ][seed % 3];
  S.rect(T, -4, -8, 8, 8, [128, 88, 62], WOOD);
  let row = -8;
  for (let i = n; i > 0; i--) {
    const w = 4 + i * 4;
    const up = i === 1 ? 4 : w - 4;
    S.rect(T, -w, row - 8, w * 2, 8, g, WOOD);
    S.rect(T, -up, row - 16, up * 2, 8, mix(g, [255, 255, 255], 0.1), WOOD);
    if (i > 1) {
      const side = hash(seed * 31 + i) > 0.5 ? up - 8 : -up;
      S.rect(T, side, row - 16, 8, 8, [196, 212, 238], SNOW);
    }
    row = s8(row - (i % 2 ? 16 : 8));
  }
  if (n % 2 === 0) {
    S.rect(T, -4, row - 8, 8, 8, g, WOOD);
    row -= 8;
  }
  S.rect(T, -4, row - 8, 8, 8, [226, 236, 252], SNOW);
}

/** Falling snow: near flakes are brighter, quicker and pass in front of him; far ones go behind. */
export function flakes(S, t, n = 60, wind = 6, cam = 0, k = 1) {
  if (S.quiet) return;
  const W = S.W + 40;
  for (let i = 0; i < n; i++) {
    const z = 0.3 + 0.7 * hash(i * 3 + 5);
    const span = S.H + 8;
    const y = ((hash(i * 3 + 1) * span + t * (9 + 26 * z)) % span) - 4;
    const x = ((((hash(i * 3 + 2) * W + t * wind * z + Math.sin(t * 0.9 + i) * 5 - cam * z * 0.7) % W) + W) % W) - 20;
    S.spot(x - S.ox, y, [236, 242, 252], k * (0.22 + 0.72 * z * z), z < 0.86);
  }
}

/** Sparks, snow and embers: dots with a life, a pull and colours from hot to cold. */
export class Bits {
  constructor() {
    this.a = [];
  }
  add(x, y, vx, vy, life, cols, g = 260, big = 0) {
    this.a.push({ x, y, vx, vy, t: 0, life, cols, g, big });
  }
  step(S, dt, floor = 9999) {
    for (const p of this.a) {
      p.t += dt;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y > floor && p.vy > 0) {
        p.y = floor;
        p.vy *= -0.32;
        p.vx *= 0.6;
      }
      const u = clamp(p.t / p.life);
      const i = u * (p.cols.length - 1);
      const a = p.cols[Math.floor(i)];
      const b = p.cols[Math.min(p.cols.length - 1, Math.floor(i) + 1)];
      const c = mix(a, b, i % 1);
      const k = 1 - u * u;
      if (p.big && u < 0.8) S.rect(at(p.x, p.y), 0, 0, 4 * p.big, 8, c, SNOW);
      else {
        S.spot(p.x, p.y, c, k);
        if (p.g > 200 && u < 0.5) S.spot(p.x - p.vx * 0.022, p.y - p.vy * 0.022, c, k * 0.55);
      }
    }
    this.a = this.a.filter(p => p.t < p.life);
  }
}
export const HOT = [
  [255, 250, 226],
  [255, 214, 120],
  [255, 150, 58],
  [214, 74, 34],
];
export const ICE = [
  [250, 252, 255],
  [206, 222, 250],
  [140, 164, 212],
];

/** A fire that spreads upward cell by cell. size 0 to 1. */
export class Fire {
  constructor(rand, w = 13, h = 9) {
    this.r = rand;
    this.w = w;
    this.h = h;
    this.v = new Float32Array(w * h);
    this.acc = 0;
  }
  step(dt, size) {
    this.acc += dt;
    const { w, h, v } = this;
    while (this.acc > 1 / 15 - 1e-6) {
      this.acc -= 1 / 15;
      for (let x = 0; x < w; x++) {
        const e = 1 - Math.abs(x - (w - 1) / 2) / (w / 2);
        v[(h - 1) * w + x] = clamp(e * 2.1) * (0.66 + 0.34 * this.r()) * (0.35 + 0.65 * size) * (e < 0.55 - size * 0.42 ? 0 : 1);
      }
      for (let y = 0; y < h - 1; y++)
        for (let x = 0; x < w; x++) {
          const sx = x + Math.floor(this.r() * 3) - 1;
          const from = sx < 0 || sx >= w ? 0 : v[(y + 1) * w + sx];
          v[y * w + x] = Math.max(0, from - (0.04 + this.r() * 0.19) * (1.75 - size * 1.05));
        }
    }
  }
  draw(S, x, y) {
    const ramp = [
      [122, 34, 24],
      [206, 62, 28],
      [246, 122, 34],
      [255, 184, 66],
      [255, 228, 148],
      [255, 248, 222],
    ];
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) {
        const k = this.v[j * this.w + i];
        if (k < 0.14) continue;
        const u = clamp((k - 0.14) / 0.8) * 5;
        const a = Math.floor(u);
        S.rect(at(x - this.w * 2, y - this.h * 8), i * 4, j * 8, 4, 8, mix(ramp[a], ramp[Math.min(5, a + 1)], u - a), GLOW);
      }
  }
}

/** Dots that thin out from a lamp or bulb, over its glow. */
export function halo(S, x, y, r, c, k = 1, t = 0) {
  for (let j = Math.floor((y - r) / 16); j * 16 < y + r; j++)
    for (let i = Math.floor((x - r) / 8); i * 8 < x + r; i++) {
      const n = hash(i * 57 + j * 131);
      const a = i * 8 + (n > 0.5 ? 6 : 2);
      const b = j * 16 + 2 + 4 * Math.floor(hash(i * 31 + j * 17) * 4);
      const d = Math.hypot(a - x, b - y) / r;
      if (d < 1 && n < 0.25 + (1 - d) * 0.6) S.spot(a, b, c, (1 - d) ** 0.8 * k * (0.84 + 0.16 * Math.sin(t * 7 + n * 6)), true);
    }
}

export function lantern(S, x, y, t, k = 1, cycles = 13) {
  const T = { x: Math.round(x), y: Math.round(y / 2) * 2, sx: 1, sy: 1 };
  const f = 1;
  S.light(x, y + 8, 220, WARM, 1.5 * k * f, 0.34);
  halo(S, x, y + 8, 48, [255, 206, 130], 0.8 * k, t);
  S.rect(T, -4, -8, 8, 8, [120, 104, 96]);
  S.rect(T, -8, 0, 16, 16, [255, 196, 96], GLOW);
  S.rect(T, -4, 0, 8, 16, [255, 248, 220], GLOW);
  S.rect(T, -8, 16, 16, 8, [120, 104, 96]);
}
export function logs(S, x, y) {
  const T = at(x, y);
  S.rect(T, -28, -8, 56, 8, [128, 80, 54], WOOD);
  S.rect(T, -28, -8, 8, 8, [206, 156, 108], WOOD);
  S.rect(T, 20, -8, 8, 8, [206, 156, 108], WOOD);
}
export function tent(S, x, y, k = 1) {
  const T = at(x, y);
  if (k > 0.1) S.glow(x, y - 20, 80, WARM, 0.16 * k);
  for (let j = 0; j < 7; j++) {
    const w = 8 + j * 8;
    S.rect(T, -w, -56 + j * 8, w * 2, 8, [120, 172, 190], WOOD);
    S.rect(T, w - 12, -56 + j * 8, 12, 8, [82, 122, 142], WOOD);
  }
  for (let j = 2; j < 7; j++) S.rect(T, -(j - 1) * 4, -56 + j * 8, (j - 1) * 8, 8, mix([62, 38, 34], [255, 196, 112], 0.8 * k), GLOW);
}
export function glyph(S, x, y, rows, c, kind = GLOW, w = 4, h = 8) {
  const T = at(x, y);
  rows.forEach((r, j) =>
    [...r].forEach((ch, i) => {
      if (ch !== '.') S.rect(T, i * w, j * h, w, h, c, kind);
    }),
  );
}
/** A page, `rows` cells tall, its top middle at (x, y): what he looks for, fishes for and brings home. */
export function page(S, x, y, rows = 3, fine = false) {
  // its lines are a quarter of a cell tall, so they show when it rests on a whole row
  const T = fine ? { x: Math.round(x), y, sx: 1, sy: 1 } : at(s8(x + S.ox) - S.ox, y);
  const h = [0, 16, 32, 40][rows];
  const R = (a, b, w, k, c) => S.rect(T, a, b, w, k, c, GLOW);
  const was = S.flat;
  S.flat = true;
  R(-16, 0, 32, h, [252, 249, 240]);
  R(8, 0, 8, 8, [176, 192, 226]);
  if (y % 16 === 0) for (let i = 0; i < Math.min(2, rows); i++) R(-12, i * 16 + 12, i ? 24 : 16, 4, [120, 150, 208]);
  S.flat = was;
}
export { s4, s8, BODY, GLOW, SNOW, WOOD };
