import { clamp, mix, smooth, s8, GLOW } from '../draw/engine.js';
import { FLOOR, MOON, O, OL, WARM, at, clawd, free, ground, hash } from '../draw/world.js';
import { V, TAU, within, wave, lerp, trees, heavens, lids, Cue, once } from './shared.js';

/** Claude needs you: he walks out of the distance, up to the glass, fogs it with a breath and draws "?". */
const ASK = [
  '..####..',
  '.######.',
  '##....##',
  '##....##',
  '......##',
  '.....##.',
  '....##..',
  '...##...',
  '...##...',
  '........',
  '...##...',
  '...##...',
];
const PATH = [
  [0.5, 3.5],
  [0.5, 2],
  [2, 0.5],
  [5.5, 0.5],
  [7, 2],
  [7, 4],
  [4, 7],
  [4, 8.6],
  [4, 11],
];
const LEGS = PATH.map((p, i) => (i ? Math.hypot(p[0] - PATH[i - 1][0], p[1] - PATH[i - 1][1]) : 0));
const WHOLE = LEGS.reduce((a, b) => a + b);
const nearest = (x, y) => {
  let best = 9e9;
  let at0 = 0;
  let sum = 0;
  for (let i = 1; i < PATH.length; i++) {
    const [a, b] = PATH[i - 1];
    const [c, d] = PATH[i];
    const u = clamp(((x - a) * (c - a) + (y - b) * (d - b)) / LEGS[i] ** 2);
    const e = Math.hypot(x - a - (c - a) * u, y - b - (d - b) * u);
    if (e < best) {
      best = e;
      at0 = (sum + LEGS[i] * u) / WHOLE;
    }
    sum += LEGS[i];
  }
  return at0;
};
const STROKES = ASK.flatMap((r, j) => [...r].flatMap((ch, i) => (ch === '#' ? [[i, j, nearest(i + 0.5, j + 0.5)]] : [])));
const along = u => {
  let k = u * WHOLE;
  for (let i = 1; i < PATH.length; i++) {
    if (k <= LEGS[i] || i === PATH.length - 1) {
      const v = clamp(k / LEGS[i]);
      return [lerp(PATH[i - 1][0], PATH[i][0], v), lerp(PATH[i - 1][1], PATH[i][1], v)];
    }
    k -= LEGS[i];
  }
};
/** His breath on the glass: a pale patch with a ragged edge, over the mountains as well, so what he writes stands out. */
function frost(S, cx, cy, fog) {
  for (let j = 0; j < S.rows * 2; j++)
    for (let i = -18; i < 18; i++) {
      const d = Math.hypot((i * 8 + 4) / 128, (j * 8 + 4 - cy) / 74) + 0.14 * (hash(i * 7 + j * 131) - 0.5);
      const v = fog * (1.12 - d - (1 - fog) * 0.7);
      if (v > 0) {
        const at = Math.floor((cx + S.ox) / 8) + i;
        const k = smooth(0, 0.7, v);
        S.haze(at, j, [206, 220, 244], 0.3 * k);
        S.veil(at, j, [92, 94, 104], 0.8 * k);
      }
    }
}
const ASKED = 5.0;
const ASKING = 4.4; // when he has finished writing, and how long he waves before it repeats
function needs() {
  const rings = [];
  const cue = new Cue(1);
  return (S, t) => {
    cue.tick(t);
    const u = smooth(0, 1.5, t);
    const n2 = u * u;
    const here = t > 1.5;
    const sc = here ? 2.5 : 1 + 1.5 * n2;
    const x = V * (0.2 + 0.14 * u);
    const y = FLOOR + n2 * 68;
    const k = here ? t - 1.6 : -1;
    heavens(S, t);
    trees(S, [
      [36, 4, 2],
      [92, 3, 3],
      [560, 3, 5],
      [604, 4, 6],
    ]);
    ground(S, t);
    const knock = within(k, 0.1, 0.22) || within(k, 0.38, 0.5);
    const fog = smooth(1.1, 1.7, k);
    const draw = clamp((k - 1.85) / 1.45);
    const w = k - (ASKED - 1.6);
    const done = w > -1e-6;
    const beat = w % 2.2;
    const waving = done && beat < 1.2;
    const bx = s8(V * 0.68);
    const by = 8;
    if (cue.once('a', k > 0.12)) rings.push(t);
    if (cue.once('b', k > 0.4)) rings.push(t);
    if (fog > 0) {
      // his breath on the glass, and what he writes in it
      const cx = bx + 32;
      const cy = 56;
      const pulse = done ? 0.78 + 0.22 * wave(w, 3, ASKING) : 0.7;
      frost(S, cx, cy, fog);
      S.glow(cx, cy, 150, MOON, 0.24 * fog);
      if (draw > 0) S.light(cx, cy, 220, WARM, 0.95 * draw * pulse, 0.42);
      for (const [i, j, p] of STROKES)
        if (draw > 0 && p <= draw) S.rect(at(bx, by), i * 8, j * 8, 8, 8, mix([255, 196, 110], [255, 246, 214], pulse * 0.9), GLOW);
    }
    const sx = V * 0.34 + 80;
    const sy = 86;
    const rest = [V * 0.34 + 104, 100];
    const ready = [bx - 8, 36];
    const go = (a, b, q) => [lerp(a[0], b[0], q), lerp(a[1], b[1], q)];
    const tip = !here
      ? null
      : draw > 0 && draw < 1
        ? (([a, b]) => [bx + a * 8, by + b * 8])(along(draw))
        : k < 0.9
          ? [rest[0] + 8, 92 - 48 * smooth(0, 0.1, k) * (1 - smooth(0.6, 0.85, k)) + (knock ? 8 : 0)]
          : within(k, 1.6, 1.86)
            ? go(rest, ready, smooth(1.6, 1.86, k))
            : draw >= 1 && !done
              ? go([bx + 32, by + 92], rest, smooth(3.3, ASKED - 1.6, k))
              : done
                ? (q => go(rest, [rest[0] + 6 + 15 * wave(w, 10, ASKING), 26], q))(smooth(0, 0.2, beat) * (1 - smooth(1.0, 1.2, beat)))
                : null;
    const writing = draw > 0 && draw < 1;
    const inhale = within(k, 0.8, 1.1);
    const puff = within(k, 1.1, 1.65);
    clawd(S, {
      x,
      y: here ? y - (inhale ? 8 : 0) : y,
      sc,
      fine: !here,
      legs: here ? null : t * 11,
      turn: puff || writing ? 1 : 0,
      eyes: puff ? 'shut' : waving && beat > 0.2 ? 'happy' : lids(w, 1.6, 4.0),
      gaze: writing || inhale ? 1 : 0,
      armR: here ? -1 : 0,
      blush: here,
    });
    if (tip && S.hero) {
      // the arm he reaches out with, shoulder to paw
      const a = Math.atan2(tip[1] - sy, tip[0] - sx);
      const L = Math.hypot(tip[0] - sx, tip[1] - sy);
      S.flat = true;
      S.poly(
        free(sx, sy, a),
        [
          [-4, -10],
          [L, -10],
          [L, 10],
          [-4, 10],
        ],
        O,
      );
      const P = { x: Math.round(tip[0]), y: Math.round(tip[1] / 2) * 2, sx: 1, sy: 1 };
      S.rect(P, -12, -10, 24, 8, OL);
      S.rect(P, -12, -2, 24, 16, O);
      S.flat = false;
    }
    for (const t0 of rings) {
      const a = t - t0;
      if (a < 0.7)
        for (let q = 0; q < 84; q++) {
          const an = (q / 84) * TAU;
          const rr = 18 + a * 170;
          S.dab(rest[0] + 14 + Math.cos(an) * rr, 48 + Math.sin(an) * rr * 0.8, [255, 226, 170], 0.8 * (1 - a / 0.7));
        }
    }
  };
}

/** Answered: he steps back from the glass, and the fog on it clears. */
const BACK = 0.8;
function back() {
  return (S, t) => {
    const u = 1 - smooth(0.2, BACK - 0.06, t);
    const n2 = u * u;
    const wiped = clamp(t / 0.26);
    const fog = 1 - smooth(0.1, 0.5, t);
    const bx = s8(V * 0.68);
    const cx = bx + 32;
    const cy = 56;
    heavens(S, t);
    trees(S, [
      [36, 4, 2],
      [92, 3, 3],
      [560, 3, 5],
      [604, 4, 6],
    ]);
    ground(S, t);
    frost(S, cx, cy, fog);
    S.glow(cx, cy, 150, MOON, 0.24 * fog);
    if (wiped < 1) S.light(cx, cy, 220, WARM, 0.74 * (1 - wiped), 0.42);
    for (const [i, j, p] of STROKES) if (p > wiped) S.rect(at(bx, 8), i * 8, j * 8, 8, 8, mix([255, 196, 110], [255, 246, 214], 0.7), GLOW);
    clawd(S, {
      x: V * (0.2 + 0.14 * u),
      y: FLOOR + n2 * 68,
      sc: 1 + 1.5 * n2,
      fine: u < 1,
      legs: u < 1 ? -t * 11 : null,
      eyes: u < 1 ? 'open' : 'happy',
      blush: u === 1,
    });
  };
}

export const clips = [
  { id: 'needs', start: 0, from: ASKED, to: ASKED + ASKING, make: needs },
  once('back', BACK, back, { place: 'needs' }),
];
