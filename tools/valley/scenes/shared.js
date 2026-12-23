// What every scene shares: the woods and sky they play in, blinks, hops and cues.
//
// The view is 624 samples wide (78 columns) by 112 tall (7 rows). The camera never moves, so wide windows see more of the same
// valley. A scene that loops repeats exactly: every wave runs a whole number of times per loop and the dice are thrown afresh
// at each start.
import { clamp, rng, smooth } from '../draw/engine.js';
import { FLOOR, pine, sky } from '../draw/world.js';

export const V = 624;
export const TAU = Math.PI * 2;
export const within = (t, a, b) => t >= a && t < b;
export const wave = (t, n, L) => Math.sin((TAU * n * t) / L);
export const lerp = (a, b, k) => a + (b - a) * k;
export const glide = v => {
  const c = clamp(v);
  return 0.45 * c + 0.55 * c * c * (3 - 2 * c);
}; // sets off and stops softly
// beyond the view on both sides, for wide windows: the same few pines in every place
const EDGES = [
  -76, -118, -214, -330, -372, -470, -598, -640, 708, 806, 848, 960, 1064, 1106, 1220, 1296, -764, -806, -930, -1010, -1052, -1190, -1290,
  1402, 1444, 1560, 1690, 1732, 1850, 1930,
];
export const trees = (S, list, y = FLOOR) => {
  for (const [x, n, seed] of list) pine(S, x, y, n, seed);
  if (S.wing) EDGES.forEach((x, i) => pine(S, x, y, 3 + (((i * 5) & 1) ^ ((i >> 2) & 1)), (i * 7) % 11));
};
export const heavens = (S, t, o = {}) => sky(S, t, 0, { rise: 0.82, dim: 0.92, ...o });
/** A blink with lids: half, shut, half. */
export const lids = (t, ...when) => {
  for (const w of when) {
    const u = t - w;
    if (u >= 0 && u < 0.23) return u < 0.06 || u >= 0.17 ? 'half' : 'shut';
  }
  return 'open';
};
/** A hop at t0: he gathers himself, springs, hangs, lands with a squash. Gives [height, stretch]. */
export function hop(t, t0, dur = 0.42, high = 14) {
  const u = t - t0;
  if (u < -0.2 || u > dur + 0.26) return [0, 0];
  if (u < 0) return [0, -9 * smooth(-0.2, -0.04, u)];
  if (u < dur) {
    const v = u / dur;
    return [high * 4 * v * (1 - v), 7 * Math.cos(v * Math.PI) ** 2 * (v < 0.5 ? 1 : 0.6)];
  }
  return [0, -10 * (1 - smooth(0.03, 0.26, u - dur))];
}
export const hops = (t, ...list) =>
  list.reduce(
    (a, [t0, d, h]) => {
      const b = hop(t, t0, d, h);
      return [a[0] + b[0], a[1] + b[1]];
    },
    [0, 0],
  );
/** What happens once a loop: fresh dice and cues at every start. */
export class Cue {
  constructor(seed, L = 1e9) {
    this.seed = seed;
    this.L = L;
    this.n = -1;
    this.did = new Set();
  }
  tick(t) {
    const n = Math.floor(t / this.L + 1e-6);
    if (n === this.n) return false;
    this.n = n;
    this.r = rng(this.seed);
    this.did.clear();
    return true;
  }
  once(k, when) {
    if (!when || this.did.has(k)) return false;
    this.did.add(k);
    return true;
  }
}

/** A scene that repeats: L seconds a round, drawn from its second round on, when every spark and ember is already going. */
export const loop = (id, L, make, o = {}) => ({ id, start: L, from: L, to: L * 2, make, ...o });
/** A scene that plays once and hands over. */
export const once = (id, secs, make, o = {}) => ({ id, start: 0, from: null, to: secs, make, ...o });
