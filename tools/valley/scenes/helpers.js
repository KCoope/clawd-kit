import { GLOW, SNOW, WOOD } from '../draw/engine.js';
import { Bits, FLOOR, WARM, at, clawd, ground, pine } from '../draw/world.js';
import { within, wave, trees, heavens, lids, Cue, loop } from './shared.js';

/** Helpers out: he keeps the cabin and watches the trees. The helpers themselves are laid over by the player. */
const HELP = 4.8;
/** The colours of the helpers' packs. */
export const PACKS = [
  [96, 190, 240],
  [140, 220, 110],
  [250, 200, 80],
  [226, 130, 236],
];
const WOODS = 520;
const thicket = S => {
  for (const [x, n, seed] of [
    [536, 4, 6],
    [568, 3, 7],
    [604, 4, 8],
  ])
    pine(S, x, FLOOR, n, seed);
};
function helpers() {
  const cue = new Cue(21, HELP);
  const bits = new Bits();
  return (S, t0, dt) => {
    cue.tick(t0);
    const t = t0 % HELP;
    const hx = 72;
    const C = at(hx, FLOOR);
    const wall = [98, 70, 62];
    heavens(S, t);
    trees(S, [
      [8, 4, 6],
      [356, 3, 5],
    ]);
    S.light(hx - 24, FLOOR - 24, 110, WARM, 0.5, 0.6);
    S.light(hx + 40, FLOOR - 4, 190, WARM, 0.95, 0.4);
    for (let j = 0; j < 5; j++) S.rect(C, -48, -40 + j * 8, 96, 8, j % 2 ? wall : [118, 84, 72], WOOD);
    S.rect(C, 24, -88, 16, 24, [96, 90, 108], WOOD);
    for (let j = 0; j < 4; j++) S.rect(C, -24 - j * 12, -72 + j * 8, 48 + j * 24, 8, j ? [206, 220, 246] : [228, 238, 254], SNOW);
    S.rect(C, -60, -40, 120, 8, [80, 58, 54], WOOD);
    S.rect(C, -36, -32, 24, 16, [255, 210, 126], GLOW);
    S.rect(C, -28, -32, 4, 16, [150, 98, 66], GLOW);
    S.rect(C, 12, -32, 24, 32, [255, 190, 104], GLOW);
    if (cue.r() < dt * 7)
      bits.add(
        hx + 32,
        FLOOR - 90,
        6 + cue.r() * 8,
        -7 - cue.r() * 6,
        1.6,
        [
          [176, 170, 176],
          [84, 80, 92],
        ],
        -3,
      );
    thicket(S);
    S.light(WOODS + 40, FLOOR - 26, 120, [255, 214, 140], 0.55 + 0.25 * wave(t, 1, HELP), 0.2);
    ground(S, t);
    const waving = within(t, 2.9, 4.1);
    const T = clawd(S, {
      x: 208,
      y: FLOOR,
      st: waving ? 2 * wave(t, 12, HELP) : 2 * wave(t, 2, HELP),
      turn: within(t, 1.7, 2.3) ? 0 : 1,
      gaze: within(t, 0.5, 1.5) ? 1 : 0,
      armR: waving ? 0.72 + 0.16 * wave(t, 14, HELP) : 0,
      eyes: waving ? 'happy' : lids(t, 0.4, 1.7, 2.35),
      look: within(t, 0.6, 1.4) ? -0.4 : 0,
    });
    bits.step(S, dt, FLOOR);
    return T;
  };
}

export const clips = [loop('helpers', HELP, helpers)];
