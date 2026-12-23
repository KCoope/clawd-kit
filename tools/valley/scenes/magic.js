import { clamp, mix, smooth, s4, s8, GLOW, BODY, SNOW, WOOD } from '../draw/engine.js';
import { Bits, FLOOR, at, clawd, free, glyph, ground, halo, hash, page } from '../draw/world.js';
import { TAU, within, wave, lerp, trees, heavens, lids, hops, Cue, loop } from './shared.js';

/** Making a new file: he draws a ring in the air and a page steps out of it. */
const MAGIC = 6.6;
const HAT = [96, 88, 204];
const HAT_LIT = [128, 122, 240];
const GOLD = [255, 212, 104];
const SPELL = [
  [255, 255, 255],
  [255, 224, 128],
  [196, 146, 255],
  [96, 84, 214],
];
const RUNES = [
  ['.#.', '###', '.#.', '.#.'],
  ['#.#', '.#.', '.#.', '#.#'],
  ['##.', '.##', '.#.', '##.'],
  ['.#.', '#.#', '#.#', '.#.'],
];
function magic() {
  const cue = new Cue(37, MAGIC);
  const bits = new Bits();
  return (S, t0, dt) => {
    cue.tick(t0);
    const t = t0 % MAGIC;
    const cx = 196;
    const mx = 376;
    const my = 52;
    const flick = 2.5;
    const made = 3.1;
    const off = 5.1;
    const gone = 5.75;
    const ring = smooth(0.35, flick - 0.1, t);
    const close = smooth(flick, made, t);
    const r = (n = 1) => cue.r() * n;
    heavens(S, t);
    trees(S, [
      [30, 4, 5],
      [84, 3, 7],
      [596, 4, 9],
    ]);
    ground(S, t);
    const power = t < flick ? ring : 1 - smooth(off, MAGIC - 0.2, t);
    [
      [292, 0],
      [464, 1],
      [116, 2],
      [540, 3],
    ].forEach(([x, i]) => {
      // old stones that wake as the ring closes
      const T = at(x, FLOOR);
      const on = clamp(power * 2.4 - i * 0.35);
      const tall = i % 2 ? 40 : 32;
      S.rect(T, -16, -tall, 32, tall, [104, 110, 138], WOOD);
      S.rect(T, 8, -tall, 8, tall, [78, 84, 112], WOOD);
      S.rect(T, -12, -tall - 8, 20, 8, [212, 224, 246], SNOW);
      glyph(S, x - 8, FLOOR - tall, RUNES[i], mix([70, 76, 104], [198, 160, 255], on), on > 0.1 ? GLOW : WOOD);
      if (on > 0.1) {
        S.light(x, FLOOR - 22, 90, [170, 120, 255], 0.8 * on, 0.4);
        halo(S, x, FLOOR - 24, 26, [198, 160, 255], 0.5 * on, 0);
      }
    });
    // the ring: a comet draws it, then it turns, then it falls into its own middle
    const spin = t * 1.9;
    const wide = (1 - close) * 44 + 2;
    const high = (1 - close) * 40 + 2;
    const tipA = -2.5 + ring * TAU * 1.0;
    if (ring > 0 && close < 1)
      for (let q = 0; q < 120; q++) {
        const p = q / 120;
        if (p > ring) break;
        const a = -2.5 + p * TAU + (t > flick ? spin : 0);
        const age = clamp((ring - p) * 2.2);
        const w = (hash(q * 7) - 0.5) * 3;
        S.dab(
          mx + Math.cos(a) * (wide + w),
          my + Math.sin(a) * (high + w * 0.7),
          age < 0.25 ? mix(SPELL[0], SPELL[1], age * 4) : mix(SPELL[1], SPELL[2], (age - 0.25) / 0.75),
          0.95 - 0.25 * age,
        );
      }
    if (ring > 0)
      S.light(
        mx,
        my,
        210,
        mix([190, 130, 255], [255, 220, 150], smooth(flick, made, t)),
        (0.9 * ring + 0.9 * Math.exp(-(((t - flick - 0.35) / 0.2) ** 2))) * (1 - smooth(gone - 0.3, gone + 0.2, t)),
        0.34,
      );
    if (within(t, 0.7, made) && r() < dt * 40)
      bits.add(mx + (r() - 0.5) * 150, FLOOR - 2, (r() - 0.5) * 20, -30 - r(50), 1, [SPELL[2], SPELL[1]], -60);
    if (cue.once('flick', t > flick + 0.3))
      for (let i = 0; i < 100; i++) {
        const a = r(TAU);
        const v = 60 + r(210);
        bits.add(mx, my, Math.cos(a) * v, Math.sin(a) * v * 0.75, 0.5 + r(0.7), SPELL, 40);
      }
    if (cue.once('off', t > gone))
      for (let i = 0; i < 26; i++) {
        const a = r(TAU);
        const v = 20 + r(80);
        bits.add(524, 14, Math.cos(a) * v, Math.sin(a) * v * 0.7, 0.4 + r(0.35), SPELL, 20);
      }
    if (t > flick + 0.35 && t < gone) {
      // the page, floating, then off to become a star
      const f = smooth(off, gone, t);
      const x = lerp(mx, 524, f);
      const y = lerp(16, 10, f) - 16 * Math.sin(f * Math.PI);
      const rows = f > 0.75 ? 0 : f > 0.4 ? 1 : t < flick + 0.45 ? 1 : t < flick + 0.55 || f > 0.15 ? 2 : 3;
      if (rows) {
        halo(S, x, y + 22, 52 - 24 * f, [255, 236, 180], 0.75, 0);
        S.flat = true;
        page(S, x, Math.round((y + (3 - rows) * 8) / 2) * 2, rows, true);
        S.flat = false;
      } else halo(S, x, y + 6, 18, [255, 250, 230], 1, 0);
      if (f > 0.05 && f < 1 && r() < 0.8) bits.add(x, y + 14, (r() - 0.5) * 20, 10 + r(20), 0.5, SPELL, 10);
    }
    const [up, st] = hops(t, [made + 0.1, 0.36, 9]);
    const casting = t > 0.3 && t < flick;
    const snap = within(t, flick - 0.05, flick + 0.5);
    const joy = within(t, made, 4.7);
    const T = clawd(S, {
      x: cx,
      y: FLOOR - up,
      crouch: 1,
      st: st + (casting ? 1.5 * wave(t, 6, MAGIC) : 0) + (snap ? -5 : 0),
      turn: 1,
      eyes: joy ? 'happy' : snap ? 'wide' : lids(t, 1.3, 4.95, 6.0),
      look: casting ? -0.4 : 0,
      armR: casting ? 0.5 + 0.22 * Math.sin(tipA) * -1 : snap ? 0.3 : joy ? 0.6 : 0.2,
      armL: joy ? 0.6 : 0,
    });
    if (S.hero) {
      const top = s8(T.y + (T.d ?? 0));
      const H = { x: T.x, y: top, sx: 1, sy: 1 };
      const lag = st > 3 ? -4 : st < -3 ? 4 : 0;
      S.flat = true;
      const R = (x, y, w, c, c2) => {
        S.rect(H, x, y, w, 8, c);
        if (c2) S.rect(H, x + w - 8, y, 8, 8, c2);
      };
      R(-40, -64, 80, HAT);
      R(-28, -72, 56, GOLD);
      R(-24, -80, 48, HAT_LIT, HAT);
      R(-16 + lag, -88, 36, HAT_LIT, HAT);
      R(-4 + lag, -96, 24, HAT_LIT, HAT);
      const a = casting ? -0.55 + 0.5 * Math.sin(tipA) : snap ? 0.1 : -0.7;
      const hx = T.x + 42;
      const hy = T.y - 36 - (casting ? 12 + 7 * -Math.sin(tipA) : joy ? 18 : 4);
      const W = free(hx, hy, a);
      S.rect(W, 0, -4, 32, 8, [186, 128, 92], BODY);
      S.flat = false;
      const ex = hx + Math.cos(a) * 38;
      const ey = hy + Math.sin(a) * 38;
      S.light(ex, ey, 100, GOLD, 0.9, 0.4);
      halo(S, ex, ey, 26, GOLD, 0.95, 0);
      S.flat = true;
      S.rect(at(s4(ex), s8(ey)), -4, -4, 8, 8, SPELL[0], GLOW);
      S.flat = false;
      for (const [i, j] of [
        [8, 0],
        [-8, 0],
        [0, 8],
        [0, -8],
      ])
        S.dab(s4(ex) - 2 + i, s8(ey) + j, SPELL[1], 0.7);
      if (r() < dt * (casting ? 46 : 14)) bits.add(ex, ey, (r() - 0.5) * 60, -10 + r(30), 0.35 + r(0.3), SPELL, 60);
      if (casting && ring > 0.02 && ring < 0.98) {
        const qx = mx + Math.cos(tipA) * wide;
        const qy = my + Math.sin(tipA) * high;
        halo(S, qx, qy, 22, [255, 255, 240], 1, 0);
        for (let i = 1; i < 14; i++) {
          const q = i / 14;
          if (hash(i + Math.floor(t * 15) * 31) < 0.5) S.spot(lerp(ex, qx, q), lerp(ey, qy, q) - 10 * Math.sin(q * Math.PI), SPELL[1], 0.5);
        }
      }
    }
    bits.step(S, dt, FLOOR);
  };
}

export const clips = [loop('magic', MAGIC, magic)];
