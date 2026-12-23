import { mix, out, smooth, s8, GLOW } from '../draw/engine.js';
import { Bits, FLOOR, HOT, clawd, ground, halo } from '../draw/world.js';
import { TAU, wave, lerp, trees, heavens, lids, hops, Cue, loop, once } from './shared.js';

/** A thought: a soft cloud with three dots bouncing in it. k: 1 whole, 0 gone to a point at its middle. */
const PUFFS = [
  [-58, 8, 20],
  [-30, -6, 27],
  [6, -10, 29],
  [40, -4, 26],
  [64, 9, 19],
  [-12, 14, 24],
  [26, 14, 24],
];
function thought(S, cx, cy, t, L, k = 1) {
  const lit = [200, 214, 244];
  const low = [140, 156, 202];
  const q = k ** 0.7;
  const r1 = PUFFS.map(([x, y, r], i) => [cx + x * q, cy + y * q, (r + 1.6 * wave(t, 1, L) * (i % 2 ? 1 : -1)) * q]);
  S.flat = true;
  for (let y = 0; y < 76; y++)
    for (let x = Math.floor(cx - 90); x < cx + 90; x++) {
      let best = -1;
      for (const [a, b, r] of r1) {
        const v = 1 - ((x + 0.5 - a) ** 2 + (y + 0.5 - b) ** 2) / (r * r);
        if (v > best) best = v;
      }
      if (best > 0) S.set(x, y, y - cy > 14 * q ? low : lit, GLOW);
    }
  if (k > 0.9)
    for (let i = 0; i < 3; i++) {
      const v = ((((t / L) * 2 - i * 0.16) % 1) + 1) % 1;
      const up = v < 0.42 ? Math.sin((v / 0.42) * Math.PI) : 0;
      S.rect(
        { x: cx - 40 + i * 32, y: Math.round((cy - 6 - up * 11) / 2) * 2, sx: 1, sy: 1 },
        0,
        0,
        16,
        16,
        mix([116, 132, 180], [217, 119, 87], up),
        GLOW,
      );
    }
  S.flat = false;
  S.light(cx, cy, 190, [170, 192, 255], 0.75 * k, 0.16);
}
const KNOLL = [
  [40, 4, 2],
  [100, 3, 4],
  [572, 3, 6],
  [612, 4, 1],
];
const THINKER = 208;
const CLOUD = [352, 38];
const knoll = (S, t, o) => {
  heavens(S, t, o);
  trees(S, KNOLL);
};
const mound = S => ground(S, 0);
const THINK = 3.2;
function think() {
  return (S, t0) => {
    const t = t0 % THINK;
    knoll(S, t);
    mound(S);
    thought(S, ...CLOUD, t, THINK);
    S.flat = true;
    for (const [x, y, w, p] of [
      [268, 56, 16, 0.18],
      [256, 78, 8, 0],
    ])
      S.rect({ x, y: Math.round((y - 2 - 2 * wave(t + p * THINK, 2, THINK)) / 2) * 2, sx: 1, sy: 1 }, 0, 0, w, w, [200, 214, 244], GLOW);
    S.flat = false;
    // one paw to his chin, he looks up at it, and taps the paw as he thinks
    clawd(S, {
      x: THINKER,
      y: FLOOR,
      crouch: 1,
      st: 2 * wave(t, 2, THINK),
      turn: 1,
      look: -1,
      eyes: lids(t, 0.9, 1.2),
      armR: 0.32 + 0.12 * wave(t, 2, THINK),
      armL: 0,
    });
  };
}
const PUFF = 0.6;
function cloud() {
  return (S, t0) => {
    const t = t0 - PUFF;
    const [cx, cy] = CLOUD;
    const on = 1 - smooth(0, 0.3, t0);
    const swell = smooth(0.06, 0.5, t0);
    knoll(S, t, { dim: 0.92 - 0.3 * on });
    if (on > 0) S.light(cx, cy, 380, [255, 214, 120], 1.35 * on, 0.5);
    mound(S);
    if (swell < 0.55) {
      const T = { x: s8(cx - 32), y: 0, sx: 1, sy: 1 };
      const c = mix([255, 226, 132], [200, 214, 244], smooth(0, 0.2, t0));
      GLASS.forEach((r, j) =>
        [...r].forEach((ch, i) => {
          if (ch === '#') S.rect(T, i * 8, j * 8, 8, 8, c, GLOW);
        }),
      );
      if (t0 < 0.16) S.rect(T, 24, 56, 16, 16, [150, 158, 184], GLOW);
    }
    if (swell > 0) thought(S, cx, cy, t, THINK, swell);
    S.flat = true;
    for (const [x, y, w, p, from] of [
      [268, 56, 16, 0.18, 0.4],
      [256, 78, 8, 0, 0.5],
    ])
      if (t0 > from)
        S.rect({ x, y: Math.round((y - 2 - 2 * wave(t + p * THINK, 2, THINK)) / 2) * 2, sx: 1, sy: 1 }, 0, 0, w, w, [200, 214, 244], GLOW);
    S.flat = false;
    const k = smooth(0.1, 0.45, t0);
    clawd(S, {
      x: THINKER,
      y: FLOOR,
      crouch: k > 0.5 ? 1 : 0,
      st: -5 * Math.sin(k * Math.PI) + 2 * wave(t, 2, THINK) * k,
      turn: 1,
      look: k > 0.5 ? -1 : 0,
      eyes: t0 < 0.14 ? 'happy' : t0 < 0.22 ? 'half' : 'open',
      armR: lerp(0.6, 0.32 + 0.12 * wave(t, 2, THINK), k),
      armL: 0.6 * (1 - k),
    });
  };
}
const GLASS = ['..####..', '.######.', '########', '########', '########', '.######.', '..####..'];
/** The thought becomes an idea. */
function idea() {
  const cue = new Cue(17);
  const bits = new Bits();
  return (S, t, dt) => {
    cue.tick(t);
    const pop = 0.3;
    const on = out((t - pop) / 0.4);
    const won = t > pop;
    const [cx, cy] = CLOUD;
    const lx = s8(cx - 32);
    const bounce = won ? Math.round((10 * Math.exp(-(t - pop) * 7) * Math.cos((t - pop) * 22)) / 2) * 2 : 0;
    knoll(S, t, { dim: 0.92 - 0.3 * on });
    if (won) S.light(cx, cy, 380, [255, 214, 120], 1.35 * on, 0.5);
    mound(S);
    if (!won) thought(S, cx, cy, t, THINK, 1 - smooth(0, pop, t) * 0.93);
    else {
      const T = { x: lx, y: bounce, sx: 1, sy: 1 };
      const put = (rows, y, c) =>
        rows.forEach((r, j) =>
          [...r].forEach((ch, i) => {
            if (ch === '#') S.rect(T, i * 8, y + j * 8, 8, 8, c, GLOW);
          }),
        );
      put(GLASS, 0, mix([255, 255, 250], [255, 226, 132], smooth(pop, pop + 0.5, t)));
      put(['...##...'], 40, [255, 160, 60]);
      put(['..####..', '...##...'], 56, [150, 158, 184]);
      halo(S, cx, 28, 76, [255, 232, 168], 0.7 * on, 0);
    }
    if (cue.once('pop', won))
      for (let i = 0; i < 90; i++) {
        const a = cue.r() * TAU;
        const v = 80 + cue.r() * 230;
        bits.add(cx + Math.cos(a) * 30, cy + Math.sin(a) * 26, Math.cos(a) * v, Math.sin(a) * v * 0.7, 0.5 + cue.r() * 0.6, HOT, 60);
      }
    const [up, st] = hops(t, [pop + 0.08, 0.4, 20], [pop + 0.72, 0.3, 9]);
    clawd(S, {
      x: THINKER,
      y: FLOOR - up,
      crouch: won ? 0 : 1,
      st,
      turn: 1,
      eyes: won ? 'happy' : 'open',
      look: won ? 0 : -1,
      armR: won ? 0.6 : 0.3,
      armL: won ? 0.6 : 0,
    });
    bits.step(S, dt, FLOOR);
  };
}

export const clips = [
  loop('think', THINK, think),
  once('idea', 1.5, idea, { place: 'think' }),
  once('cloud', PUFF, cloud, { place: 'think' }),
];
