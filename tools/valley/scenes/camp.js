import { mix, smooth, GLOW } from '../draw/engine.js';
import { Bits, Fire, FLOOR, HOT, WARM, clawd, free, ground, halo, logs, tent } from '../draw/world.js';
import { TAU, within, wave, lerp, trees, heavens, lids, hops, Cue, loop } from './shared.js';

/** Waiting for you. The fire is the usage left, in five sizes; he toasts a marshmallow over it. */
const CAMP = 8;
const SIZES = [0.1, 0.34, 0.56, 0.78, 1];
const NAP = 4;
function camp(level, asleep = false) {
  const L = asleep ? NAP : CAMP;
  return () => {
    const cue = new Cue(7, L);
    const bits = new Bits();
    const size = SIZES[level];
    const fx = 372;
    const cx = 268;
    let fire = null;
    let next = 0;
    return (S, t0, dt) => {
      if (cue.tick(t0)) {
        fire ??= new Fire(() => cue.r());
        fire.acc = 0;
        next = 0.1;
      }
      const t = t0 % L;
      const r = () => cue.r();
      heavens(S, t);
      trees(S, [
        [30, 4, 1],
        [76, 3, 6],
        [548, 4, 5],
        [600, 3, 2],
      ]);
      tent(S, 164, FLOOR, 0.3 + 0.7 * size);
      S.light(
        fx,
        FLOOR - 30,
        110 + 230 * size,
        WARM,
        (0.4 + 1.3 * size) * lerp(1 + 0.05 * Math.sign(wave(t, 5, L) + 0.3 * wave(t, 13, L)), 0.9, S.tuck ?? (asleep ? 1 : 0)),
        0.34,
      );
      halo(S, fx, FLOOR - 40, 30 + 34 * size, [255, 176, 100], 0.5 * size, 0);
      ground(S, t);
      fire.step(dt, size);
      fire.draw(S, fx, FLOOR - 8);
      logs(S, fx, FLOOR);
      if (S.tuck != null) {
        // down under the blanket, or out from under it
        const k = S.tuck;
        const low = k > 0.66 ? 2 : k > 0.3 ? 1 : 0;
        const high = Math.round((20 * smooth(0.35, 1, k)) / 2) * 2;
        clawd(S, {
          x: cx,
          y: FLOOR,
          crouch: low,
          st: k > 0.6 ? 0 : 5 * Math.sin(k * TAU * 1.5) * (1 - k),
          turn: 1,
          eyes: k > 0.88 ? 'shut' : k > 0.25 ? 'half' : 'open',
          look: k > 0.5 ? -1 : 0,
          armR: 0.14 * (1 - k),
          armL: 0,
        });
        if (S.hero && high) {
          const B = { x: cx, y: FLOOR, sx: 1, sy: 1 };
          S.flat = true;
          S.rect(B, -48, -high, 96, high, [84, 112, 186]);
          S.rect(B, -48, -high, 96, 6, [226, 232, 246]);
          if (high > 6) for (const x of [-32, 0, 32]) S.rect(B, x - 4, 6 - high, 8, high - 6, [112, 142, 214]);
          S.flat = false;
        }
      } else if (asleep) {
        // tucked in, breathing slowly
        const T = clawd(S, { x: cx, y: FLOOR, crouch: 2, st: 3 * wave(t, 1, L), turn: 1, eyes: 'shut', look: -1 });
        const B = { x: T.x, y: FLOOR, sx: 1, sy: 1 };
        const puff = Math.round(1.4 * wave(t, 1, L)) * 2;
        if (S.hero) {
          S.flat = true;
          S.rect(B, -48, -20 - puff, 96, 20 + puff, [84, 112, 186]);
          S.rect(B, -48, -20 - puff, 96, 6, [226, 232, 246]);
          for (const x of [-32, 0, 32]) S.rect(B, x - 4, -14 - puff, 8, 14 + puff, [112, 142, 214]);
          S.flat = false;
        }
      } else if (S.greet != null) {
        const [up, st] = hops(S.greet, [0.2, 0.42, 20], [0.86, 0.28, 9]);
        clawd(S, { x: cx, y: FLOOR - up, st, eyes: 'happy', armL: 0.6, armR: 0.6 });
      } else if (level === 0)
        clawd(S, {
          x: cx + (Math.floor(t * 15) % 2 && t % 2 < 1.3 ? 4 : 0), // half a cell: crouched, he straddles two rows, and less can't be drawn
          slide: true,
          y: FLOOR,
          crouch: 1,
          turn: 1,
          eyes: lids(t, 1, 3.3, 6.1),
          armL: 0.2,
          armR: 0.2,
        });
      else {
        const eat = 5.0;
        const bring = smooth(eat - 0.45, eat, t) * (1 - smooth(6.6, 7.1, t));
        const chew = within(t, eat, 6.4);
        const glance = within(t, 2.3, 3.7);
        const brown = smooth(0.4, 4.4, t < 6.6 ? t : 0);
        const T = clawd(S, {
          x: cx,
          y: FLOOR,
          turn: glance || chew ? 0 : 1,
          st: chew ? 3 * wave(t, 24, L) : 2 * wave(t, 3, L),
          eyes: chew ? 'happy' : lids(t, 1.2, 2.3, 3.7, 6.7),
          armR: 0.14 + 0.3 * bring,
          armL: chew ? 0.3 : 0,
        });
        if (S.hero) {
          S.flat = true;
          const W = free(T.x + 38, FLOOR - 36 - 10 * bring, -0.12 - bring * 2.75);
          if (!within(t, eat, 6.6)) {
            S.rect(W, 0, -3, 44, 6, [156, 106, 68]);
            S.rect(
              { x: Math.round(W.x + Math.cos(W.rot) * 46), y: Math.round((W.y + Math.sin(W.rot) * 46) / 2) * 2, sx: 1, sy: 1 },
              -7,
              -8,
              14,
              16,
              mix([255, 250, 240], [206, 132, 70], brown),
              GLOW,
            );
          }
          S.flat = false;
        }
      }
      next -= dt;
      if (next < 0 && !asleep) {
        next = 0.3 - 0.18 * size;
        bits.add(fx + (r() - 0.5) * 26, FLOOR - 40 * size - 14, (r() - 0.5) * 22, -26 - r() * 30, 1 + r() * 0.9, HOT.slice(1), -10);
      }
      bits.step(S, dt, FLOOR);
    };
  };
}

/** You pressed him: a jump and a wave, at the same fire. */
const HELLO = 1.4;
function hello(level) {
  return () => {
    const fire = camp(level)();
    return (S, t, dt) => {
      S.greet = t - CAMP;
      fire(S, t, dt);
      S.greet = null;
    };
  }; // a whole loop first, so the fire is already burning
}

/** Off to sleep: the last second of a nap's loop, so the nap carries straight on. Waking is the last of the camp's loop. */
const DOZE = 0.8;
const WAKE = 0.6;
const tucking = (level, asleep) => () => {
  const fire = camp(level, asleep)();
  const end = 2 * (asleep ? NAP : CAMP);
  const secs = asleep ? DOZE : WAKE;
  return (S, t, dt) => {
    const k = smooth(0, secs - 0.05, t - end + secs);
    S.tuck = asleep ? k : 1 - k;
    fire(S, t, dt);
    S.tuck = null;
  };
};

// five sizes of fire, and all of it at each
const sizes = make => SIZES.flatMap((_, i) => make(i));
export const clips = [
  ...sizes(i => loop('camp' + i, CAMP, camp(i), { place: 'camp', fps: 15 })),
  ...sizes(i => ({ id: 'hello' + i, start: CAMP, from: null, to: CAMP + HELLO, make: hello(i), place: 'camp', fps: 15 })),
  ...sizes(i => loop('nap' + i, NAP, camp(i, true), { place: 'camp', fps: 10 })),
  ...sizes(i =>
    [
      ['doze', true, NAP * 2, DOZE],
      ['wake', false, CAMP * 2, WAKE],
    ].map(([id, asleep, end, secs]) => ({
      id: id + i,
      start: end - secs,
      from: null,
      to: end,
      make: tucking(i, asleep),
      place: 'camp',
      fps: 15,
    })),
  ),
];
