// The big one. A full string of lights sends him off into the distance, down the mountain toward you,
// off a kicker and through two backflips. The strip opens up for it: its last seven rows are the strip itself.
// He is the solid figure from solid.js here, so every turn is a true one; the flips are drawn on twos.
import { GLOW, clamp, mix, out, rng, smooth } from '../draw/engine.js';
import { Bits, ICE, at, aurora, clawd, flakes, ground, peak, pine, sky } from '../draw/world.js';
import { about, mul, solid, turnX, turnY, turnZ } from '../draw/solid.js';
import { TAU, once } from './shared.js';

const RUN_SECS = 9.2;
const RUN_ROWS = 24;
const SMALL = 0.44; // his size on the peak: any smaller and his face is lost in a cell
const RIBBON = [
  [255, 214, 120],
  [120, 255, 206],
  [96, 190, 255],
  [190, 124, 255],
];
const FLIP = [-1, 0.32, -0.46];
const TEN = ['#.###', '#.#.#', '#.#.#', '#.#.#', '#.###'];
const fade = (list, u) => {
  const k = clamp(u) * (list.length - 1.001);
  const i = Math.floor(k);
  return mix(list[i], list[i + 1], k - i);
};

function run() {
  const r = rng(41);
  const bits = new Bits();
  const trail = [];
  let burst = 0;
  return (S, t, dt) => {
    const W = S.V;
    const H = S.H;
    const G = H - 16;
    const C = W / 2;
    const home = C + 28;
    const px = C - 128;
    const top = H * 0.13;
    const kick = C - 118;
    const go = 0.5;
    const peakAt = 1.55;
    const ride = 1.75;
    const fly = 3.7;
    const land = 6.0;
    const stop = 6.75;
    const done = 8.5;
    const tip = [px + 2, top + 6];
    const show = smooth(0.15, 1, t) * (1 - smooth(8.3, 9.1, t));
    // down the face in three wide turns: far and small at the peak, near and big at the foot
    const face = u => {
      const e = u ** 1.5;
      return [
        px + (30 + 118 * e) * Math.sin(u * 9.6) * (1 - 0.55 * smooth(0.8, 1, u)) + (kick - 60 - px) * smooth(0.6, 1, u),
        tip[1] + (G - tip[1]) * e,
        SMALL + (1.65 - SMALL) * e,
      ];
    };
    let x = home;
    let y = G;
    let sc = 1;
    let R = turnY(0);
    let squash = 1;
    let arms = [0.2, 0.2];
    let flat = t < go || t > done - 0.35;
    let air = false;
    let lean = 0;
    if (t >= go && t < peakAt) {
      // up and away: he shrinks as he goes
      const u = (t - go) / (peakAt - go);
      const e = 1 - (1 - u) ** 1.7;
      x = home + (tip[0] - home) * e;
      y = G + (tip[1] - G) * e - Math.sin(u * Math.PI) * H * 0.05;
      sc = 1.15 + (SMALL - 1.15) * e;
      R = mul(turnX(-0.5 * (1 - u)), turnY(-0.6 - u * TAU));
      arms = [0.9, 0.9];
      air = true;
    } else if (t < ride && t >= peakAt) {
      [x, y, sc] = face(0);
      squash = 0.92 + 0.08 * smooth(peakAt, ride, t);
    } else if (t >= ride && t < fly) {
      const u = (t - ride) / (fly - ride);
      const a = face(u);
      const b = face(Math.min(1, u + 0.02));
      [x, y, sc] = a;
      lean = clamp((b[0] - a[0]) / (5 * sc), -1, 1);
      const ramp = smooth(0.93, 1, u);
      x += 60 * ramp;
      y -= 26 * ramp;
      R = mul(turnZ(-0.34 * lean + 0.42 * ramp), mul(turnX(0.3), turnY(lean * -0.75)));
      squash = 0.88 - 0.1 * ramp;
      arms = lean > 0 ? [0.8, 0.1] : [0.1, 0.8];
    } else if (t >= fly && t < land) {
      const v = (t - fly) / (land - fly);
      const beat = Math.floor((t - fly) * 15) / 15 / (land - fly);
      const n = Math.min(1.999, beat * 2.12);
      const f = n % 1;
      const turn = Math.floor(n) + f - 0.105 * Math.sin(TAU * f);
      const [a, b] = [kick, G - 26];
      const u = v;
      x = a + (C + 30 - a) * u;
      y = b + (G - b) * u - H * 0.3 * 4 * u * (1 - u);
      sc = 1.65 + 0.2 * Math.sin(v * Math.PI);
      air = true;
      arms = [0.55, 0.55];
      R = n >= 1.99 ? turnX(0.12) : mul(about(FLIP, turn * TAU), turnY(-0.18));
      if (v > 0.93) R = turnX(0.1 + 0.15 * smooth(0.93, 1, v));
    } else if (t >= land && t < done) {
      const u = (t - land) / (stop - land);
      x = C + 30 - 14 + 14 * out(u * 0.8);
      sc = 1.65;
      R = mul(turnZ(0.1 * (1 - clamp(u))), turnY(-0.9 * Math.sin(clamp(u) * Math.PI)));
      squash = 0.62 + 0.38 * out((t - land) / 0.5) + 0.05 * Math.sin((t - land) * 18) * Math.exp(-(t - land) * 5);
      arms = t > stop ? [0.95, 0.95] : [0.7, 0.7];
      const back = smooth(7.75, done - 0.35, t);
      sc = 1.65 - 0.65 * back;
      x += (home - x) * back;
      if (t > stop + 0.2 && t < 7.7) {
        const h = (t - stop - 0.2) % 0.5;
        y -= Math.sin((h / 0.5) * Math.PI) * 22;
      }
    }
    S.fade = show;
    sky(S, t, t * 6, { big: 1.7, moon: 0.5 + 170 / W, rise: 0.42 * show });
    aurora(S, Math.floor(t * 10) / 10, show * 1.05);
    if (show > 0.03) peak(S, px, top + (1 - smooth(0.2, 1.1, t)) * H * 0.6, show, 1.15);
    S.fade = 1;
    for (const [q, n, s] of [
      [-430, 4, 4],
      [-372, 3, 6],
      [-296, 4, 7],
      [-262, 3, 4],
      [262, 4, 5],
      [300, 3, 9],
      [392, 4, 7],
      [446, 3, 3],
    ])
      pine(S, C + q, G, n, s);
    S.light(C, G - 90, 520, [120, 226, 200], 0.55 * show + 0.15, 0);
    if (!flat) S.light(x, y - 30, 150, [255, 220, 170], 0.7, 0);
    ground(S, t, 0, {
      add: q =>
        34 * show * smooth(kick - 92, kick + 2, q) * (q < kick + 4 ? 1 : 0) +
        (t > land ? 9 * Math.exp(-(((q - C - 128) / 22) ** 2)) * smooth(land, land + 0.4, t) * show : 0),
    });
    // the light his board leaves behind, thin far away and wide up close
    if (!flat && t < stop) trail.push([x, y - (air ? 30 * sc * 0.6 : 2), t, sc]);
    while (trail.length && t - trail[0][2] > 1.5) trail.shift();
    for (let i = 1; i < trail.length; i++) {
      const [a, b, t0, s0] = trail[i];
      const [c0, d0] = trail[i - 1];
      const age = (t - t0) / 1.5;
      const c = fade(RIBBON, age);
      const q = (1 - age) ** 1.2;
      const n = Math.ceil(Math.hypot(a - c0, b - d0) / 3);
      const half = Math.max(0, Math.round(s0 * 1.5 * (1 - age * 0.5)));
      if (i % 2) S.glow(a, b, 10 + 20 * s0, c, 0.2 * q);
      if (n < 70)
        for (let e = 0; e < n; e++)
          for (let o = -half; o <= half; o++)
            S.dab(
              c0 + ((a - c0) * e) / n,
              d0 + ((b - d0) * e) / n + o * 4,
              c,
              Math.min(1, q * 1.3) * (1 - (0.45 * Math.abs(o)) / (half + 1)),
            );
    }
    // three small judges
    const cards = smooth(stop + 0.05, stop + 0.4, t) * (1 - smooth(8.1, 8.4, t));
    if (cards > 0)
      [168, 212, 256].forEach((q, i) => {
        const jx = C + q + 14;
        const late = clamp(cards * 1.6 - i * 0.3);
        const up = Math.round(late * 5) * 8;
        const hop = late >= 1 && Math.floor(t * 5 + i * 1.3) % 3 === 0 ? 8 : 0;
        if (late <= 0) return;
        const T = at(jx, G - 40 - up - hop);
        S.light(jx, G - 50 - up, 90, [255, 244, 214], 0.8 * late, 0.3);
        S.rect(T, -16, 0, 32, 56, [255, 250, 236], GLOW);
        TEN.forEach((l, j) =>
          [...l].forEach((ch, k) => {
            if (ch === '#') S.rect(T, -12 + k * 4 + (k > 0 ? 4 : 0), 8 + j * 8, 4, 8, [204, 56, 62], GLOW);
          }),
        );
        clawd(S, { x: jx, y: G - hop, sc: 0.5, mini: true, armL: 0.9, armR: 0.9, eyes: 'happy' });
      });
    const spray = (n, vx, spread, up, s0 = 1) => {
      for (let i = 0; i < n; i++)
        bits.add(
          x + (r() - 0.5) * 44 * s0,
          y - 3,
          (vx + (r() - 0.5) * spread) * s0,
          -up * (0.2 + r()) * s0,
          0.5 + r() * 0.8,
          ICE,
          420 * s0,
          i % 5 === 0 && s0 > 0.9 ? 1 + (i % 2) : 0,
        );
    };
    if (burst < 1 && t > 0.2) {
      burst = 1;
      spray(40, 0, 220, 110);
    }
    if (burst < 2 && t > go) {
      burst = 2;
      spray(130, 40, 400, 300);
    }
    if (burst < 3 && t > peakAt) {
      burst = 3;
      spray(40, 0, 260, 260, 0.4);
    }
    if (t > ride && t < fly && Math.abs(lean) > 0.2) spray(4, -Math.sign(lean) * 130, 90, 150, sc / 1.7);
    if (burst < 4 && t > fly) {
      burst = 4;
      spray(70, -60, 260, 240);
    }
    if (burst < 5 && t > land) {
      burst = 5;
      spray(240, 60, 620, 440);
    }
    if (t > land && t < stop - 0.2) spray(7, 220, 150, 260);
    if (flat)
      clawd(S, {
        x: t < go ? home : x,
        y: G,
        crouch: t > 0.22 && t < go ? 1 : 0,
        eyes: 'happy',
        armL: t > done ? 0 : 0.3,
        armR: t > done ? 0 : 0.3,
      });
    else solid(S, Math.round(x / 2) * 2, y - 36 * sc * (air ? 1 : squash), R, { sc, squash: air ? 1 : squash, arms, far: 230 });
    bits.step(S, dt, G);
    flakes(S, t, 60 + 60 * show, 8);
  };
}

export const clips = [once('run', RUN_SECS, run, { rows: RUN_ROWS })];
