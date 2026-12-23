import { clamp, mix, smooth } from '../draw/engine.js';
import { Bits, FLOOR, clawd, ground, halo } from '../draw/world.js';
import { V, TAU, within, trees, heavens, lids, hops, Cue, once } from './shared.js';

/** A string of lights along the top; how: each bulb's brightness 0 to 1 and its age. */
const BULBS = [
  [255, 86, 86],
  [255, 206, 84],
  [84, 168, 255],
  [84, 226, 140],
  [250, 120, 206],
];
const GAP = 56;
const bulbX = i => 44 + GAP * i;
function garland(S, n, how, air = 0.62, bumped = -1) {
  for (let x = -S.ox; x < S.W - S.ox; x += 8) S.spot(x, 5 + 9 * Math.abs(Math.cos(((x - 44) / GAP) * Math.PI)), [178, 176, 176], 0.6, true);
  for (let i = 0; i < n; i++) {
    const [k, age] = how(i);
    const x = bulbX(i);
    const c = BULBS[i % 5];
    S.mark(x, i === bumped ? 0 : 1, '●', k ? mix(c, [255, 255, 255], 0.12 + clamp(1 - age * 2) * 0.7) : [86, 78, 76]);
    if (k) {
      const p = k * (1 + clamp(1 - age * 1.5));
      halo(S, x + 2, 26, 26 + 22 * clamp(1 - age * 1.6), c, 0.95 * k, 0);
      S.light(x, 26, 90 + 60 * clamp(1 - age * 1.5), c, 0.85 * p, air);
    }
  }
}
/** A finished job lights one more bulb. The ninth wakes the sky. */
const LIT = 0.75;
const lights = n => () => {
  const cue = new Cue(8 + n);
  const bits = new Bits();
  const me = n - 1;
  const full = n === 9;
  return (S, t, dt) => {
    cue.tick(t);
    const show = full ? smooth(LIT + 0.2, LIT + 1.3, t) : 0;
    const x = bulbX(me);
    const on = t > LIT;
    const chase = i => clamp((t - LIT - 0.25 - (8 - i) * 0.07) / 0.12);
    heavens(S, Math.floor(t * 10) / 10, { aurora: Math.round(show * 11) / 10, dim: 0.92 - show * 0.45 });
    trees(S, [
      [572, 4, 5],
      [612, 3, 9],
    ]);
    ground(S, t);
    if (show) S.light(V / 2, 10, 560, [90, 246, 170], 0.7 * show, 0);
    garland(
      S,
      9,
      i =>
        i < me
          ? [full && on ? 0.8 + 0.2 * Math.sin(t * 9 - i * 1.4) * chase(i) : 0.86, full && chase(i) > 0 && chase(i) < 1 ? 0.1 : 9]
          : i === me && on
            ? [1, t - LIT]
            : [0, 0],
      0.62 - 0.34 * show,
      within(t, LIT - 0.1, LIT + 0.17) ? me : -1,
    );
    if (cue.once('lit', on)) {
      const c = BULBS[me % 5];
      for (let q = 0; q < 54; q++) {
        const a = cue.r() * TAU;
        const v = 40 + cue.r() * 170;
        bits.add(x, 26, Math.cos(a) * v, Math.sin(a) * v, 0.4 + cue.r() * 0.6, [[255, 255, 255], c, mix(c, [0, 0, 0], 0.5)], 90);
      }
    }
    const joy = full
      ? [
          [LIT + 0.8, 0.3, 10],
          [LIT + 1.3, 0.3, 10],
          [LIT + 1.8, 0.3, 12],
        ]
      : [[LIT + 0.86, 0.24, 6]];
    const [up, st] = hops(t, [LIT - 0.21, 0.42, 14], ...joy);
    clawd(S, {
      x,
      y: FLOOR - up,
      st,
      eyes: on ? 'happy' : lids(t, 0.1),
      look: on ? 0 : -1,
      armL: (on && t < LIT + 0.7) || (full && on) ? 0.7 : 0.1,
      armR: (on && t < LIT + 0.7) || (full && on) ? 0.7 : 0.1,
    });
    bits.step(S, dt, FLOOR);
  };
};

export const clips = Array.from({ length: 9 }, (_, i) => once('lights' + (i + 1), i === 8 ? 3.2 : 2.3, lights(i + 1), { place: 'lights' }));
