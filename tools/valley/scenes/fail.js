import { clamp, mix, out, smooth, s4, s8, GLOW } from '../draw/engine.js';
import { Bits, FLOOR, ICE, at, clawd, ground } from '../draw/world.js';
import { mul, solid, turnY, turnZ } from '../draw/solid.js';
import { within, wave, lerp, trees, heavens, lids, hops, Cue, once } from './shared.js';

/** A command failed: a bug trips him, he lands on his head, shakes it off and goes after it. */
const BUG = [['..#....#', '...#..#.'], '.######.', '########', '##o##o##', ['#.#..#.#', '.#.##.#.']];
const SHELL = [
  [255, 150, 120],
  [255, 96, 80],
  [232, 58, 50],
  [232, 58, 50],
  [150, 32, 34],
];
function bug(S, x, y, t, face = 1) {
  S.light(x, y - 12, 130, [255, 52, 44], 1.1, 0.4);
  S.flat = true;
  const T = at(x, y);
  BUG.forEach((r, j) => {
    const row = Array.isArray(r) ? r[Math.floor(t * (j ? 15 : 7)) % 2] : r;
    [...row].forEach((ch, i) => {
      if (ch !== '.')
        S.rect(
          T,
          (face > 0 ? i : 7 - i) * 4 - 16 + (j === 3 ? face * 4 * (ch === 'o' ? 1 : 0) : 0),
          j * 8 - 40,
          4,
          8,
          ch === 'o' ? [255, 246, 236] : SHELL[j],
          GLOW,
        );
    });
  });
  S.flat = false;
}
const tumble = (S, x, y, R, eyes, arms) => {
  S.heroX = x + S.ox;
  if (S.hero) {
    S.quieten(x, y, 62, 56);
    solid(S, s4(x), s8(y), R, { board: false, hat: false, sc: 0.94, mid: 34, eyes, arms });
  }
};
function fail() {
  const cue = new Cue(3);
  const bits = new Bits();
  const r = () => cue.r();
  return (S, t, dt) => {
    cue.tick(t);
    const trip = 0.95;
    const land = 1.6;
    const up = 3.2;
    const go = 4.55;
    const end = 5.6;
    const x0 = 232;
    heavens(S, t);
    trees(S, [
      [28, 4, 3],
      [104, 3, 2],
      [420, 3, 5],
      [520, 4, 4],
      [592, 3, 6],
    ]);
    ground(S, t, 0, { add: t > land ? x => 9 * Math.exp(-(((Math.abs(x - x0 - 34) - 54) / 15) ** 2)) : null });
    const bx =
      t < trip
        ? lerp(620, x0 + 44, t / trip)
        : t < trip + 0.7
          ? lerp(x0 + 44, 380, out((t - trip) / 0.7))
          : t < go - 0.1
            ? 380
            : 380 + 330 * ((t - go + 0.1) / 1.1) ** 1.3;
    const giggle = within(t, land + 0.3, go - 0.3) ? Math.abs(wave(t, 3, 1)) * 7 : 0;
    if (S.hero || t < 0.4) bug(S, bx, FLOOR - giggle, t, t < trip + 0.8 || within(t, land, go - 0.15) ? -1 : 1);
    if (t < trip)
      clawd(S, {
        x: x0,
        y: FLOOR,
        turn: 1,
        st: t > trip - 0.3 ? 5 : 0,
        eyes: t > 0.45 ? 'wide' : lids(t, 0.12),
        armR: t > trip - 0.3 ? 0.5 : 0,
        armL: t > trip - 0.3 ? 0.5 : 0,
      });
    else if (t < land) {
      const u = (t - trip) / (land - trip);
      const e = Math.floor(u * 10) / 10;
      const a = e * (0.6 + 0.4 * e) * Math.PI;
      tumble(S, x0 + 32 * u, FLOOR - 32 - Math.sin(u * 3.14) * 16, mul(turnZ(-a), turnY(-0.5 * Math.sin(u * 3.14))), 'wide', [0.9, 0.9]);
    } else if (t < up) {
      if (cue.once('thud', true))
        for (let i = 0; i < 110; i++)
          bits.add(
            x0 + 34 + (r() - 0.5) * 60,
            FLOOR - 4,
            (r() - 0.5) * 330,
            -50 - r() * 230,
            0.6 + r() * 0.8,
            ICE,
            330,
            i % 8 === 0 ? 2 : 0,
          );
      clawd(S, { x: x0 + 32, y: FLOOR - 56, flip: true, kick: t < 2.7 ? t * 15 : null, eyes: 'x', armL: 0, armR: 0 });
      for (let i = 0; i < 4; i++) {
        const a = t * 4.2 + i * 1.571;
        const sx = x0 + 32 + Math.cos(a) * 60;
        const sy = 14 + Math.sin(a) * 8;
        const k = 0.65 + 0.35 * Math.sin(a);
        S.flat = true;
        S.rect(at(s8(sx), s8(sy)), 0, 0, k > 0.6 ? 8 : 4, 8, mix([70, 54, 34], [255, 222, 130], k), GLOW);
        S.flat = false;
      }
    } else if (t < go) {
      const u = clamp((t - up) / 0.36);
      const a = Math.PI * (1 - u);
      const shake = within(t, up + 0.44, up + 0.95);
      const wob = shake ? Math.round(5 * Math.sin(t * 60)) : 0;
      const [, st] = hops(t, [up, 0.36, 0]);
      if (u < 1)
        tumble(
          S,
          x0 + 32,
          FLOOR - 32 - Math.sin(u * 3.14) * 16,
          mul(turnZ(-Math.floor(a * 5) / 5), turnY(-0.4 * Math.sin(u * 3.14))),
          'shut',
          [0.3, 0.3],
        );
      else
        clawd(S, {
          x: x0 + 32 + wob,
          slide: shake,
          y: FLOOR,
          st: shake ? 0 : st - (t > go - 0.2 ? 6 * smooth(go - 0.2, go, t) : 0),
          turn: 1,
          eyes: shake || t < up + 0.44 ? 'shut' : 'cross',
          armL: shake ? 0.4 : 0.15,
          armR: shake ? 0.4 : 0.15,
          cap: t < up + 0.7,
        });
      if (shake)
        for (let i = 0; i < 3; i++)
          bits.add(x0 + 32 + (r() - 0.5) * 70, FLOOR - 44 - r() * 26, (r() - 0.5) * 260, -40 - r() * 90, 0.5 + r() * 0.3, ICE, 300);
    } else {
      const u = (t - go) / (end - go);
      const d = 236 * u ** 1.25;
      const T = clawd(S, { x: x0 + 32 + d, y: FLOOR, legs: d / 12, turn: 1, armR: 0.65, armL: 0.25, eyes: 'cross' });
      if (S.hero && r() < dt * 34) bits.add(T.x - 30, FLOOR - 4, -40 - r() * 60, -20 - r() * 50, 0.4, ICE, 200);
    }
    bits.step(S, dt, FLOOR);
  };
}

export const clips = [once('fail', 5.6, fail)];
