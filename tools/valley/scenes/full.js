import { clamp, mix, out, smooth, GLOW, SNOW, WOOD } from '../draw/engine.js';
import { Bits, FLOOR, ICE, at, clawd, ground, halo } from '../draw/world.js';
import { within, lerp, trees, heavens, lids, hops, Cue, once } from './shared.js';

/** The chat is nearly full: its lines pile up beside him, he shoves them against a rock, and packs them into one neat brick. */
const PACK = 2.2;
const SHOVE = 2.6;
const PUSHER = 168;
const LEFT = 264;
const ROCK = 504;
const CHAT = [
  [[222, 212, 202], 0, [40, 64, 24, 48]],
  [[150, 196, 132], 16, [56, 32, 72]],
  [[160, 186, 236], 0, [24, 72, 48, 40]],
  [[232, 142, 112], 16, [48, 24, 56, 16]],
]; // colour, indent, words
function chat(S, left, drop = null) {
  // four lines of chat, squeezed between his paws and the rock
  const k = (ROCK - left) / (ROCK - LEFT);
  S.flat = true;
  CHAT.forEach(([c, inset, words], row) => {
    const fall = drop === null ? 0 : (1 - clamp((drop - row * 0.36 - 0.1) / 0.28)) ** 2;
    if (fall >= 1) return;
    let x = inset;
    const y = FLOOR - 16 * row - 12 - Math.round(fall * 60) * 2;
    const put = (w, c1) => {
      const a = Math.round(left + x * k);
      const b = Math.round(left + (x + w) * k);
      S.rect({ x: a, y, sx: 1, sy: 1 }, 0, 0, Math.max(3, b - a), 8, c1, GLOW);
      x += w + 8;
    };
    put(8, mix(c, [255, 255, 255], 0.4));
    for (const w of words) put(w, mix(c, S.back, 0.2));
  });
  S.flat = false;
  S.light((left + ROCK) / 2, FLOOR - 30, 200, [255, 232, 206], 0.45, 0.06);
}
const yard = S => {
  heavens(S, 0);
  trees(S, [
    [40, 4, 3],
    [92, 3, 5],
    [596, 4, 8],
  ]);
  const T = at(ROCK, FLOOR);
  [
    [8, 32, -72],
    [0, 48, -64],
    [0, 56, -56],
    [0, 64, -40],
    [0, 72, -24],
  ].forEach(([x, w, y]) => S.rect(T, x, y, w - x, -y, [104, 112, 144], WOOD));
  S.rect(T, 0, -64, 8, 64, [132, 142, 176], WOOD);
  S.rect(T, 8, -80, 24, 8, [220, 230, 248], SNOW);
  S.rect(T, 32, -72, 16, 8, [220, 230, 248], SNOW);
  ground(S, 0, 0, { bumps: 3 });
};
const contact = left => left - 42;
function full() {
  const cue = new Cue(61);
  const bits = new Bits();
  return (S, t0, dt) => {
    const intro = t0 < PACK - 1e-6;
    const t = intro ? t0 : (t0 - PACK) % SHOVE;
    cue.tick(intro ? 0 : 1e9 * (1 + Math.floor((t0 - PACK) / SHOVE + 1e-6)));
    yard(S);
    if (intro) {
      // line after line lands; he hops back from the first and watches them climb
      for (let i = 0; i < 4; i++)
        if (cue.once('l' + i, t > i * 0.36 + 0.36))
          for (let q = 0; q < 14; q++)
            bits.add(LEFT + cue.r() * 236, FLOOR - 16 * i - 4, (cue.r() - 0.5) * 90, -20 - cue.r() * 60, 0.4 + cue.r() * 0.3, ICE, 260);
      const [up, st] = hops(t, [0.42, 0.26, 8], [1.86, 0.24, 5]);
      clawd(S, {
        x: PUSHER,
        y: FLOOR - up,
        st,
        turn: 1,
        eyes: t < 1.5 ? 'wide' : lids(t, 1.6),
        look: t < 1.2 ? -1 : 0,
        armL: t < 0.9 ? 0.4 : 0,
        armR: t < 0.9 ? 0.4 : 0,
      });
      chat(S, LEFT, t);
    } else {
      const run = smooth(0.1, 0.5, t);
      const push = out((t - 0.5) / 0.55);
      const back = smooth(1.6, 1.74, t);
      const give = 72 * push * (1 - back) - 12 * Math.sin(clamp((t - 1.74) / 0.4) * Math.PI) * (t > 1.74 ? 1 : 0);
      const left = LEFT + give;
      const hold = within(t, 0.55, 1.6);
      const slip = out((t - 1.62) / 0.5);
      const x = t < 0.5 ? lerp(PUSHER, contact(LEFT), run) : t < 1.62 ? contact(left) : lerp(contact(LEFT + 60), PUSHER, slip);
      const tremble = within(t, 1.0, 1.6) ? Math.round(1.4 * Math.sin(t * 70)) : 0;
      if (cue.once('hit', t > 0.5))
        for (let i = 0; i < 26; i++)
          bits.add(LEFT, FLOOR - cue.r() * 60, -30 - cue.r() * 90, -30 - cue.r() * 80, 0.4 + cue.r() * 0.3, ICE, 260);
      if (within(t, 0.55, 1.0) && cue.r() < 0.6) bits.add(x - 20, FLOOR - 3, -60 - cue.r() * 80, -20 - cue.r() * 40, 0.4, ICE, 200);
      const [up, st] = hops(t, [2.08, 0.22, 5]);
      clawd(S, {
        x: x + tremble,
        slide: t < 2.1 && t > 0.1,
        y: FLOOR - up,
        legs: t < 0.5 && t > 0.1 ? run * 5 : hold && t < 1.05 ? t * 16 : null,
        st: hold ? 0 : st,
        turn: 1,
        eyes: hold ? 'shut' : t > 1.62 && t < 2.1 ? 'wide' : 'cross',
        armR: hold ? 0.45 : 0.25,
        armL: hold ? 0.45 : 0.1,
      });
      chat(S, left + tremble);
      if (within(t, 1.0, 1.62))
        for (const i of [0, 1])
          S.spot(x - 30 - 8 * i - (t - 1) * 22, FLOOR - 74 + 10 * i + ((t - 1) * 9) ** 2 * 0.5, [150, 210, 255], 0.95);
    }
    bits.step(S, dt, FLOOR);
  };
}
/** One great shove, and the whole chat is a brick. */
function brick() {
  const cue = new Cue(13);
  const bits = new Bits();
  const W = 88;
  return (S, t, dt) => {
    cue.tick(t);
    yard(S);
    const go = 0.3;
    const slam = 0.62;
    const left = t < go ? LEFT : lerp(LEFT, ROCK - W, clamp((t - go) / (slam - go)) ** 1.4);
    const done = t > slam;
    const since = t - slam;
    const x =
      t < go
        ? lerp(PUSHER, contact(LEFT), smooth(0, go, t))
        : done
          ? lerp(contact(ROCK - W), 340, smooth(0.35, 0.8, since))
          : contact(left);
    const [up, st] = hops(t, [slam + 0.95, 0.32, 12], [slam + 1.4, 0.26, 7]);
    const walk = done && within(since, 0.35, 0.8);
    clawd(S, {
      x,
      slide: t < slam + 0.8,
      y: FLOOR - up,
      legs: t < slam ? t * 20 : walk ? since * 12 : null,
      st,
      turn: since > 0.9 ? 0 : 1,
      eyes: t < slam + 0.3 ? 'shut' : since > 0.8 ? 'happy' : 'open',
      armR: since > 0.85 ? 0.6 : t < slam + 0.3 ? 0.45 : 0.1,
      armL: since > 0.85 ? 0.6 : t < slam + 0.3 ? 0.45 : 0.1,
    });
    if (!done) chat(S, left);
    else {
      const T = { x: ROCK - W, y: FLOOR, sx: 1, sy: 1 };
      S.flat = true;
      CHAT.forEach(([c], i) => {
        const y = -16 - i * 16 + 4;
        S.rect(T, 0, y - 4, W, 16, mix(c, S.back, 0.16), GLOW);
        S.rect(T, 0, y - 4, 8, 16, mix(c, [255, 255, 255], 0.4), GLOW);
      });
      S.rect(T, W - 8, -64, 8, 64, mix([120, 110, 120], S.back, 0.2), GLOW);
      S.flat = false;
      const g = Math.exp(-since * 2.2);
      S.light(ROCK - W / 2, FLOOR - 30, 240, [255, 236, 200], 0.6 + 1.3 * g, 0.3);
      halo(S, ROCK - W / 2, FLOOR - 32, 78, [255, 240, 210], 0.35 + 0.6 * g, 0);
      const q = (since - 1.0) / 0.5;
      if (q > 0 && q < 1)
        for (const [i, j] of [
          [0, 0],
          [4, 0],
          [-4, 0],
          [0, 4],
          [0, -4],
          [8, 0],
          [-8, 0],
          [0, 8],
          [0, -8],
        ])
          S.spot(ROCK - W + 8 + i, FLOOR - 58 + j, [255, 255, 255], Math.sin(q * Math.PI));
    }
    if (cue.once('slam', done))
      for (let i = 0; i < 90; i++)
        bits.add(
          ROCK - W + cue.r() * W,
          FLOOR - 8 - cue.r() * 58,
          (cue.r() - 0.7) * 260,
          -60 - cue.r() * 170,
          0.5 + cue.r() * 0.5,
          i % 3 ? ICE : [[255, 255, 255], CHAT[i % 4][0]],
          330,
          i % 10 === 0 ? 2 : 0,
        );
    bits.step(S, dt, FLOOR);
  };
}

export const clips = [{ id: 'full', start: 0, from: PACK, to: PACK + SHOVE, make: full }, once('brick', 2.4, brick, { place: 'full' })];
