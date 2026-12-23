// Clawd as a solid figure, for tricks: boxes in his own space, seen through a real camera, in flat tones.
// His space: x to his left hand (screen right), y up, z toward the viewer; feet at y = 0, his middle at y = 36.
import { GLOW, clamp } from './engine.js';

const lerp = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
// Tones per material: lit from above, facing the light, turned away, underneath.
const ramp = (top, front, side, under) => ({ top, front, side, under });
const SKINS = {
  orange: ramp([236, 146, 112], [217, 119, 87], [184, 92, 66], [150, 72, 54]),
  blue: ramp([152, 210, 255], [102, 178, 246], [62, 122, 196], [44, 90, 156]),
};
const SKIN = { ...SKINS.orange };
/** His skin for the big run; wear() in world.js calls it. */
export const skin = colour => {
  Object.assign(SKIN, SKINS[colour]);
};
const RED = ramp([226, 78, 80], [204, 56, 62], [164, 40, 52], [128, 32, 44]);
const CREAM = ramp([255, 250, 238], [244, 234, 218], [206, 194, 186], [170, 158, 158]);
const DARK = ramp([70, 64, 92], [46, 42, 62], [36, 32, 50], [28, 24, 40]);
const DECK = ramp([92, 226, 214], [52, 200, 192], [36, 158, 158], [255, 196, 78]); // the base, seen from below, is gold
const EDGE = ramp([255, 226, 142], [255, 206, 92], [226, 164, 60], [240, 176, 64]);

// Each part: [x0, y0, z0, x1, y1, z1, tones, paint?]; paint(side, x, y, z) may answer another colour.
const lens = (side, x, y) => {
  if (side !== 'front') return null;
  const a = Math.abs(x);
  if (a < 4 || a > 27 || y < 40 || y > 53) return DARK.front;
  const u = x < 0 ? x + 27 : x - 4;
  return y > 47 && u < 9 ? [226, 252, 255] : y < 43 ? [40, 164, 196] : [66, 206, 226];
};
const knit = (side, x, y) => (Math.floor((y - 74) / 7) % 2 ? CREAM[side] : null);
const INK = [28, 19, 17];
const PARTS = [
  [-32, 16, -19, 32, 64, 19, SKIN],
  [32, 32, -8, 43, 47, 8, SKIN],
  [-43, 32, -8, -32, 47, 8, SKIN],
  ...[-32, -16, 8, 24].map(x => [x, 2, -7, x + 8, 17, 9, SKIN]),
  [-34, 38, 16, 34, 55, 24, DARK, lens],
  [-34, 43, -21, 34, 50, 17, DARK],
  [-36, 60, -23, 36, 73, 24, CREAM],
  { ball: [0, 70, 0, 33, 28, 22], tones: RED, paint: knit },
  { ball: [0, 101, 0, 11, 10, 11], tones: CREAM },
];
const deck = (side, x, y, z) =>
  side === 'edge'
    ? EDGE.front
    : side === 'under'
      ? Math.abs(x) < 34 && Math.abs(z) < 3.5
        ? [255, 236, 170]
        : null
      : side === 'top' && Math.abs(Math.abs(x) - 22) < 6
        ? DARK.top
        : null;
const BOARD = [
  { box: [-52, -4, -13, 52, 2, 13], tones: DECK, paint: deck, rim: true },
  { disc: [-54, 0, 13, -3, 4], tones: DECK, paint: deck, rim: true },
  { disc: [54, 0, 13, -3, 4], tones: DECK, paint: deck, rim: true },
  { disc: [-60, 0, 10, 0, 7], tones: DECK, paint: deck, rim: true },
  { disc: [60, 0, 10, 0, 7], tones: DECK, paint: deck, rim: true },
];

export const turnX = a => [
  [1, 0, 0],
  [0, Math.cos(a), -Math.sin(a)],
  [0, Math.sin(a), Math.cos(a)],
];
export const turnY = a => [
  [Math.cos(a), 0, Math.sin(a)],
  [0, 1, 0],
  [-Math.sin(a), 0, Math.cos(a)],
];
export const turnZ = a => [
  [Math.cos(a), -Math.sin(a), 0],
  [Math.sin(a), Math.cos(a), 0],
  [0, 0, 1],
];
export const mul = (A, B) => A.map(r => B[0].map((_, j) => r[0] * B[0][j] + r[1] * B[1][j] + r[2] * B[2][j]));
/** A turn by `a` about any axis. */
export const about = ([x, y, z], a) => {
  const n = Math.hypot(x, y, z);
  const c = Math.cos(a);
  const s = Math.sin(a);
  const k = 1 - c;
  x /= n;
  y /= n;
  z /= n;
  return [
    [c + x * x * k, x * y * k - z * s, x * z * k + y * s],
    [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
    [z * x * k - y * s, z * y * k + x * s, c + z * z * k],
  ];
};
// Where a ray from o along d first meets a part: [distance, the surface's direction there].
function intoBox(p, o, d) {
  let a = -1e9;
  let b = 1e9;
  let ax = 0;
  let sg = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < p[i] || o[i] > p[i + 3]) return null;
      continue;
    }
    const t0 = (p[i] - o[i]) / d[i];
    const t1 = (p[i + 3] - o[i]) / d[i];
    const n = Math.min(t0, t1);
    if (n > a) {
      a = n;
      ax = i;
      sg = d[i] > 0 ? -1 : 1;
    }
    b = Math.min(b, Math.max(t0, t1));
  }
  return a <= b ? [a, [0, 1, 2].map(i => (i === ax ? sg : 0))] : null;
}
function intoBall([x, y, z, rx, ry, rz], o, d) {
  const u = [(o[0] - x) / rx, (o[1] - y) / ry, (o[2] - z) / rz];
  const v = [d[0] / rx, d[1] / ry, d[2] / rz];
  const A = v[0] ** 2 + v[1] ** 2 + v[2] ** 2;
  const B = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const q = B * B - A * (u[0] ** 2 + u[1] ** 2 + u[2] ** 2 - 1);
  if (q < 0) return null;
  const t = (-B - Math.sqrt(q)) / A;
  const n = [(u[0] + v[0] * t) / rx, (u[1] + v[1] * t) / ry, (u[2] + v[2] * t) / rz];
  const l = Math.hypot(...n);
  return [t, n.map(k => k / l)];
}
function intoDisc([x, z, r, y0, y1], o, d) {
  // a flat round slab, its axis up
  const A = d[0] ** 2 + d[2] ** 2;
  const u = o[0] - x;
  const w = o[2] - z;
  const B = u * d[0] + w * d[2];
  const q = B * B - A * (u * u + w * w - r * r);
  if (q < 0) return null;
  let a = -1e9;
  let b = 1e9;
  if (A > 1e-12) {
    a = (-B - Math.sqrt(q)) / A;
    b = (-B + Math.sqrt(q)) / A;
  }
  const t0 = (y0 - o[1]) / d[1];
  const t1 = (y1 - o[1]) / d[1];
  const n = Math.min(t0, t1);
  const m = Math.max(t0, t1);
  if (Math.max(a, n) > Math.min(b, m)) return null;
  return n > a ? [n, [0, d[1] > 0 ? -1 : 1, 0]] : [a, [(u + d[0] * a) / r, 0, (w + d[2] * a) / r]];
}
const LIGHT = [-0.42, 0.78, 0.46]; // over his right shoulder, toward the viewer

/**
 * Draws him with his middle at (x, y) on screen. R: his turn. sc: size. squash: 1 is his own height.
 * step: the side of one drawn pixel in samples across; its height is twice that, as a cell's is.
 * arms: how far up each arm is held, 0 to 1. The far end of the camera is `far` of his own units away.
 */
export function solid(
  S,
  x,
  y,
  R,
  { sc = 1, squash = 1, board = true, hat = true, arms = [0.2, 0.2], eyes = 'open', far = 250, step = 4, mid = 36, lit = 1 } = {},
) {
  const parts = PARTS.filter((p, i) => hat || i < 7)
    .map(p => (Array.isArray(p) ? { box: p.slice(0, 6), tones: p[6], paint: p[7] } : p))
    .concat(board ? BOARD : []);
  if (!hat)
    parts[0].paint = (side, x, y) => {
      if (side !== 'front') return null;
      const u = Math.abs(Math.abs(x) - 16);
      const v = y - 40;
      return eyes === 'shut'
        ? u < 8 && Math.abs(v + 4) < 3
          ? INK
          : null
        : u < 4 && Math.abs(v) < 8
          ? INK
          : eyes === 'wide' && u < 8 && Math.abs(v) < 12
            ? [250, 244, 236]
            : null;
    };
  [1, 0].forEach((a, i) => {
    parts[1 + i].box[1] += arms[a] * 22;
    parts[1 + i].box[4] += arms[a] * 22;
  });
  const reach = 88 * sc * 1.45;
  const w = step;
  const h = step * 2;
  const col = (v, i) => R[0][i] * v[0] + R[1][i] * v[1] + R[2][i] * v[2];
  const x0 = Math.floor((x - reach) / w) * w;
  const y0 = Math.floor((y - reach) / h) * h;
  const L = [0, 1, 2].map(i => col(LIGHT, i));
  for (let py = y0; py < y + reach; py += h)
    for (let px = x0; px < x + reach; px += w) {
      // the ray through this pixel, turned into his space
      const dx = (px + w / 2 - x) / sc / far;
      const dy = -(py + h / 2 - y) / sc / far;
      const D = [dx, dy, -1];
      const O = [0, 0, far];
      const o = [0, 1, 2].map(i => col(O, i));
      const d = [0, 1, 2].map(i => col(D, i));
      o[1] = o[1] / squash + mid;
      d[1] /= squash;
      let best = 1e9;
      let hit = null;
      let N = null;
      for (const p of parts) {
        const h = p.box ? intoBox(p.box, o, d) : p.ball ? intoBall(p.ball, o, d) : intoDisc(p.disc, o, d);
        if (h && h[0] > 0 && h[0] < best) {
          best = h[0];
          N = h[1];
          hit = p;
        }
      }
      if (!hit) continue;
      const X = o[0] + d[0] * best;
      const Y = o[1] + d[1] * best;
      const Z = o[2] + d[2] * best;
      const big = Math.abs(N[1]) > 0.7 ? 1 : Math.abs(N[2]) > Math.abs(N[0]) ? 2 : 0;
      const own = big === 1 ? (N[1] > 0 ? 'top' : 'under') : hit.rim ? 'edge' : big === 2 ? (N[2] > 0 ? 'front' : 'back') : 'side';
      const shine = L[0] * N[0] + L[1] * N[1] + L[2] * N[2];
      const tone = shine > 0.66 ? 'top' : shine > 0.24 ? 'front' : shine > -0.3 ? 'side' : 'under';
      const paint = hit.paint?.(own, X, Y, Z);
      let c = own === 'under' && hit.tones === DECK ? DECK.under : hit.tones[tone];
      if (paint) c = tone === 'under' ? lerp(paint, [30, 26, 44], 0.35) : tone === 'side' ? lerp(paint, [30, 26, 44], 0.18) : paint;
      if (lit !== 1) c = c.map(v => clamp(v * lit, 0, 255));
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) S.set(px + i, py + j, c, GLOW);
    }
}
