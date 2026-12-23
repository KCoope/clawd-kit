import { smooth, SNOW } from '../draw/engine.js';
import { Bits, FLOOR, ICE, at, clawd, glyph, ground, halo, lantern, page } from '../draw/world.js';
import { within, lerp, glide, trees, heavens, lids, hops, Cue, loop } from './shared.js';

/** Reading and searching: his lantern wakes the trees one by one until something glows under the snow. */
const SEARCH = 8;
function search() {
  const cue = new Cue(11, SEARCH);
  const bits = new Bits();
  return (S, t0, dt) => {
    cue.tick(t0);
    const t = t0 % SEARCH;
    const back = t >= 4 ? 1 : 0;
    const v = t % 4;
    const dir = back ? -1 : 1;
    const find = 2.3;
    const from = back ? 440 : 184;
    const gone = 256 * glide(v / find);
    const x = from + dir * gone;
    const px = back ? 96 : 528;
    const walk = v < find;
    heavens(S, t);
    trees(S, [
      [24, 3, 9],
      [148, 4, 12],
      [230, 3, 11],
      [312, 4, 10],
      [394, 3, 13],
      [472, 4, 15],
      [584, 3, 14],
    ]);
    ground(S, t);
    for (let k = 1; k < 7; k++) {
      const fx = from + dir * k * 40;
      if (dir * (x - fx) > 20) S.rect(at(fx, FLOOR), 0, 0, 8, 8, [142, 162, 204], SNOW);
    }
    const lift = smooth(find + 0.3, find + 0.75, v);
    const home = smooth(find + 1.0, find + 1.4, v);
    const near = smooth(1.3, find, v) * (1 - home);
    if (near > 0) {
      const gx = lerp(px, x + dir * 14, home);
      const gy = FLOOR - 16 - 48 * lift + 14 * home - 22 * Math.sin(home * Math.PI);
      const glow = near * (0.45 + 0.55 * lift);
      S.light(gx, gy + 14, 80 + 120 * lift, [160, 206, 255], glow, 0.5);
      halo(S, gx, gy + 12, 30 + 30 * lift, [196, 226, 255], glow, 0);
      if (lift > 0.04 && home < 0.94) {
        S.flat = true;
        page(S, gx, Math.round(gy / 2) * 2, home > 0.6 ? 1 : home > 0.25 ? 2 : lift > 0.6 ? 3 : lift > 0.2 ? 2 : 1, true);
        S.flat = false;
      }
      if (cue.once('pop' + back, lift > 0.02))
        for (let i = 0; i < 44; i++)
          bits.add(
            px + (cue.r() - 0.5) * 26,
            FLOOR - 6,
            (cue.r() - 0.5) * 150,
            -60 - cue.r() * 130,
            0.6 + cue.r() * 0.6,
            ICE,
            240,
            i % 11 === 0 ? 2 : 0,
          );
      if (cue.once('got' + back, home > 0.9))
        for (let i = 0; i < 16; i++)
          bits.add(
            x + dir * 14,
            FLOOR - 40,
            (cue.r() - 0.5) * 130,
            -20 - cue.r() * 90,
            0.4 + cue.r() * 0.3,
            [
              [255, 255, 255],
              [180, 216, 255],
            ],
            90,
          );
    }
    const [up, st] = hops(v, [find + 0.3, 0.32, 10], [find + 1.42, 0.24, 6]);
    const about = v > 3.86 ? 0 : dir;
    const T = clawd(S, {
      x,
      y: FLOOR - up,
      st,
      legs: walk && v > 0.02 ? gone / 14 : null,
      slide: walk,
      turn: about,
      eyes: within(v, find + 0.06, find + 0.55) ? 'wide' : v > find + 1.2 && v < 3.8 ? 'happy' : lids(v, 0.8, 1.9),
      armR: dir > 0 ? 0.35 : home > 0 ? 0.4 : 0,
      armL: dir < 0 ? 0.35 : home > 0 ? 0.4 : 0,
    });
    if (S.hero) {
      lantern(S, T.x + dir * 48, FLOOR - 48 - up, t, 1, 26);
      if (within(v, find + 0.06, find + 0.6)) glyph(S, T.x - 4, 0, ['##', '##', '..', '##'], [255, 220, 130]);
    }
    bits.step(S, dt, FLOOR);
  };
}

export const clips = [loop('search', SEARCH, search)];
