import { clamp, mix, smooth, s8, GLOW, SNOW, WOOD } from '../draw/engine.js';
import { Bits, at, clawd, halo, hash, page } from '../draw/world.js';
import { V, TAU, within, wave, lerp, trees, heavens, lids, hops, Cue, loop } from './shared.js';

/** Fetching from the web: he fishes through the ice, and pulls up a page. */
const FISH = [
  ['..######.#', '##o#######', '..#####.##'],
  ['##.#####..', '.#####o##.', '##..####..'],
];
const WEB = 7.6; // facing left, facing right
function web() {
  const cue = new Cue(29, WEB);
  const bits = new Bits();
  return (S, t0, dt) => {
    cue.tick(t0);
    const t = t0 % WEB;
    const cx = 212;
    const ice = 64;
    const hole = 304;
    const bite = 3.0;
    const pull = 3.8;
    const land = 4.45;
    const stash = 5.7;
    const cast = 6.6;
    const W = S.W - S.ox;
    const held = within(t, land, stash + 0.4);
    const strain = within(t, bite, pull);
    heavens(S, t);
    trees(
      S,
      [
        [28, 3, 2],
        [76, 3, 4],
        [456, 3, 5],
        [600, 3, 8],
      ],
      ice,
    );
    for (let x = -S.ox; x < W; x++)
      for (let y = ice; y < S.H; y++) {
        const d = y - ice;
        if (d < 16 && Math.abs(x - hole + 0.5) > 16) S.set(x, y, d < 8 ? [222, 234, 252] : [104, 146, 204], SNOW);
        else
          S.set(
            x,
            y,
            [
              [30, 92, 150],
              [16, 56, 104],
              [10, 34, 72],
            ][d >> 4],
            WOOD,
          );
      }
    S.light(hole, ice + 24, 200, [60, 170, 255], 1, 0.06);
    for (let n = 0; n < 34; n++) S.spot(hash(n) * V + 9 * wave(t + n, 1, WEB), ice + 19 + 27 * hash(n + 50), [130, 206, 246], 0.42);
    [
      [90, 240, 226],
      [255, 176, 92],
      [200, 150, 255],
      [255, 150, 170],
    ].forEach((c, i) => {
      // each goes round its own beat
      const a = (t / WEB) * (i % 2 ? 1 : -1) + i * 0.23;
      const mid = [90, 214, 420, 566][i];
      const reach = [64, 38, 50, 32][i];
      const x = mid + reach * Math.sin(TAU * a);
      const right = Math.cos(TAU * a) * (i % 2 ? 1 : -1) > 0;
      const y = ice + 16 + 8 * (i % 2);
      if (Math.abs(x + 24 - hole) < 64 && within(t, bite - 1.4, land)) return;
      S.light(x + 24, y + 8, 80, c, 0.7, 0);
      S.flat = true;
      FISH[+right].forEach((l, j) =>
        [...l].forEach((ch, k) => {
          if (ch !== '.') S.rect(at(s8(x), y), k * 4, (i % 2 ? 2 - j : j) * 8, 4, 8, ch === 'o' ? [255, 255, 255] : c, GLOW);
        }),
      );
      S.flat = false;
    });
    const u = clamp((t - pull) / (land - pull));
    const away = smooth(stash, stash + 0.4, t);
    const px = t < pull ? hole + 120 * (1 - smooth(1.6, bite, t)) : lerp(lerp(hole, cx + 72, smooth(0.35, 1, u)), cx + 14, away);
    const py = t < pull ? ice + 28 : t < land ? ice + 28 - Math.sin(u * 1.9) * 84 : 16 + 2 * wave(t, 8, WEB) + 22 * away;
    const seen = smooth(1.5, 1.9, t) * (1 - smooth(stash + 0.3, stash + 0.42, t));
    if (seen > 0) {
      S.light(px, py + 14, t > land ? 220 : 130, [150, 206, 255], seen, t < pull ? 0.12 : 0.46);
      if (t >= pull) {
        halo(S, px, py + 20, 50 - 20 * away, [206, 232, 255], 0.8, 0);
        S.flat = true;
        page(S, px, Math.round(py / 2) * 2, away > 0.6 ? 1 : away > 0.25 ? 2 : 3, true);
        S.flat = false;
      } else {
        const T = at(s8(px) + (strain ? 4 * (Math.floor(t * 15) % 2) : 0), ice + 24);
        const c = mix([10, 34, 72], [244, 246, 255], seen);
        S.flat = true;
        S.rect(T, -16, 0, 32, 24, c, GLOW);
        S.rect(T, -8, 0, 8, 8, mix([10, 34, 72], [150, 172, 222], seen), GLOW);
        S.flat = false;
      }
    }
    if (cue.once('up', t > pull))
      for (let i = 0; i < 90; i++)
        bits.add(
          hole + (cue.r() - 0.5) * 24,
          ice,
          (cue.r() - 0.5) * 230,
          -80 - cue.r() * 190,
          0.6 + cue.r() * 0.7,
          [
            [240, 252, 255],
            [120, 214, 255],
            [50, 120, 210],
          ],
          340,
        );
    if (cue.once('plop', t > cast + 0.42))
      for (let i = 0; i < 18; i++)
        bits.add(
          hole + (cue.r() - 0.5) * 12,
          ice,
          (cue.r() - 0.5) * 70,
          -40 - cue.r() * 60,
          0.4,
          [
            [240, 252, 255],
            [120, 214, 255],
          ],
          300,
        );
    const [up, st] = hops(t, [land + 0.12, 0.3, 8], [land + 0.6, 0.24, 5]);
    const pole = !within(t, pull + 0.2, cast - 0.3);
    const swing = smooth(cast - 0.3, cast, t) * (1 - smooth(cast + 0.12, cast + 0.3, t));
    const T = clawd(S, {
      x: cx - (strain ? 1.5 * (Math.floor(t * 15) % 2) : 0),
      slide: true,
      y: ice - up,
      crouch: 2,
      st: st + (held || strain ? 0 : 2 * wave(t, 4, WEB)) + (strain ? -4 : 0),
      turn: 1,
      armR: held ? 0.5 : 0.2 + swing * 0.7,
      armL: held ? 0.5 : 0,
      eyes: held ? 'happy' : strain ? 'shut' : lids(t, 0.7, 2.2, 6.4),
    });
    if (S.hero && pole) {
      // the rod, its line, and the cast
      const wound = t > cast - 0.3;
      const tipx = lerp(hole, cx - 10, swing);
      const tipy = strain ? 34 : wound ? lerp(12, 0, swing) : 12 + 2 * wave(t, 4, WEB);
      const x0 = T.x + 40;
      const y0 = ice - 22 - 20 * swing;
      for (let q = 0; q < 1; q += 0.05)
        S.rect(
          { x: Math.round(lerp(x0, tipx, q)), y: Math.round(lerp(y0, tipy, Math.sin(q * 1.57)) / 2) * 2, sx: 1, sy: 1 },
          0,
          0,
          4,
          6,
          q < 0.3 ? [150, 100, 66] : [214, 156, 102],
        );
      if (t < pull || t > cast + 0.4)
        S.rect({ x: s8(tipx), y: Math.round(tipy), sx: 1, sy: 1 }, 0, 0, 1, ice + 24 - Math.round(tipy), [226, 236, 252], GLOW);
    }
    bits.step(S, dt, ice);
  };
}

export const clips = [loop('web', WEB, web, { lift: 2 })];
