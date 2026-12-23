import { clamp, mix, out, smooth, GLOW, SNOW, WOOD } from '../draw/engine.js';
import { Bits, Fire, FLOOR, HOT, at, clawd, free, ground, halo } from '../draw/world.js';
import { trees, heavens, lids, Cue, loop } from './shared.js';

/** Changing a file: every strike lights the snow. */
const BEAT = 0.7;
const FORGE = BEAT * 6;
function forge() {
  const cue = new Cue(5, FORGE);
  const bits = new Bits();
  let fire = null;
  let flash = 0;
  return (S, t0, dt) => {
    if (cue.tick(t0)) {
      fire ??= new Fire(() => cue.r(), 11, 6);
      fire.acc = 0;
    }
    const t = t0 % FORGE;
    const mid = 288;
    const ax = 324;
    const cx = 248;
    const n = Math.floor(t / BEAT + 1e-6);
    const u = (t / BEAT) % 1;
    const hit = u > 0.62;
    const F = at(mid + 160, FLOOR);
    const heat = n === 5 ? 0.7 + 0.3 * u : 1 - 0.06 * n;
    if (cue.once('hit' + n, hit)) {
      flash = 1;
      for (let i = 0; i < 70; i++) {
        const a = -Math.PI * (0.04 + 0.92 * cue.r());
        const v = 90 + cue.r() * 290;
        bits.add(ax + (cue.r() - 0.5) * 12, FLOOR - 42, Math.cos(a) * v, Math.sin(a) * v * 0.8, 0.35 + cue.r() * 0.7, HOT, 340);
      }
    }
    flash = Math.max(0, flash - dt * 5);
    heavens(S, t);
    trees(S, [
      [36, 4, 4],
      [84, 3, 8],
      [560, 4, 3],
      [604, 3, 6],
    ]);
    const brick = [92, 90, 112];
    S.rect(F, -40, -56, 80, 56, brick, WOOD);
    S.rect(F, -32, -64, 64, 8, [112, 110, 134], WOOD);
    S.rect(F, 16, -88, 16, 24, [84, 82, 104], WOOD);
    for (let j = 0; j < 7; j++)
      for (let i = 0; i < 5; i++) if ((i + j) % 2) S.rect(F, -40 + i * 16, -56 + j * 8, 16, 8, [112, 108, 130], WOOD);
    S.rect(F, -32, -72, 40, 8, [214, 226, 246], SNOW);
    S.rect(F, 12, -96, 24, 8, [214, 226, 246], SNOW);
    S.rect(F, -24, -48, 48, 48, [34, 18, 16], GLOW);
    fire.step(dt, 1);
    fire.draw(S, mid + 160, FLOOR);
    S.light(mid + 160, FLOOR - 20, 190, [255, 126, 54], 1.12, 0.34);
    if (cue.r() < dt * 12)
      bits.add(
        mid + 184,
        FLOOR - 96,
        6 + cue.r() * 12,
        -8 - cue.r() * 8,
        1.4,
        [
          [168, 160, 166],
          [84, 78, 86],
        ],
        -4,
      );
    ground(S, t);
    const A = at(ax, FLOOR);
    const steel = [122, 134, 158];
    S.light(ax, FLOOR - 40, 130 + 230 * flash, [255, 184, 100], 0.6 * heat + 1.6 * flash, 0.36);
    S.rect(A, -24, -8, 48, 8, steel, WOOD);
    S.rect(A, -12, -24, 24, 16, [98, 108, 132], WOOD);
    S.rect(A, -32, -32, 72, 8, [176, 190, 214], WOOD);
    S.rect(A, -20, -40, 40, 8, mix([214, 70, 34], [255, 238, 184], clamp(heat * 0.72 + flash * 0.5)), GLOW);
    halo(S, ax, FLOOR - 36, 30, [255, 170, 90], 0.7 * heat, 0);
    // he winds up slowly, rises onto his toes, and comes down fast
    const wind = u < 0.62 ? smooth(0.06, 0.48, u) : 1 - out((u - 0.62) / 0.12);
    const down = hit ? 1 - smooth(0.7, 0.98, u) : 0;
    const T = clawd(S, {
      x: cx,
      y: FLOOR,
      turn: 1,
      st: wind * 6 - down * 9,
      armL: wind * 0.35,
      armR: 0.2 + wind * 0.4,
      eyes: down > 0.3 ? 'shut' : lids(t, BEAT * 3 + 0.05),
      band: [236, 228, 214],
      flap: down > 0.4 || wind > 0.7,
    });
    if (S.hero) {
      S.flat = true;
      const H = free(T.x + 36, FLOOR - 40 - Math.round(wind * 7) * 2 + down * 4, down > 0.05 ? 0 : -0.1 - wind * 1.15);
      S.rect(H, 0, -4, 34, 8, [176, 122, 80]);
      S.rect(H, 26, -14, 18, 24, [148, 160, 184]);
      S.rect(H, 26, -14, 6, 24, [206, 216, 234]);
      S.flat = false;
    }
    if (flash > 0.5) halo(S, ax, FLOOR - 42, 70, [255, 232, 176], flash, 0);
    bits.step(S, dt, FLOOR);
  };
}

export const clips = [loop('forge', FORGE, forge)];
