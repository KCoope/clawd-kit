// Every little show, staged in a view 624 samples wide (78 columns) by 112 tall (7 rows). The camera never moves,
// so wide windows see more of the same valley. A clip that loops repeats exactly: every wave runs a whole number
// of times per loop and the dice are thrown afresh at each start.
import { clamp, mix, out, rng, smooth } from './engine.js';
import { BODY, Bits, Fire, FLOOR, GLOW, HOT, ICE, INK, MOON, O, OL, SNOW, WARM, WOOD, at, aurora, clawd, free, glyph, ground, halo, hash, lantern, logs, page, pine, s4, s8, sky, tent } from './world.js';
import { RUN_ROWS, RUN_SECS, run } from './run.js';
import { mul, solid, turnX, turnY, turnZ } from './solid.js';

const V = 624, TAU = Math.PI * 2;
const within = (t, a, b) => t >= a && t < b;
const wave = (t, n, L) => Math.sin(TAU * n * t / L);
const lerp = (a, b, k) => a + (b - a) * k;
const glide = v => { const c = clamp(v); return 0.45 * c + 0.55 * c * c * (3 - 2 * c); }; // sets off and stops softly
// beyond the view on both sides, for wide windows: the same few pines in every place
const EDGES = [-76, -118, -214, -330, -372, -470, -598, -640, 708, 806, 848, 960, 1064, 1106, 1220, 1296, -764, -806, -930, -1010, -1052, -1190, -1290, 1402, 1444, 1560, 1690, 1732, 1850, 1930];
const trees = (S, list, y = FLOOR) => { for (const [x, n, seed] of list) pine(S, x, y, n, seed); if (S.wing) EDGES.forEach((x, i) => pine(S, x, y, 3 + ((i * 5) & 1 ^ (i >> 2 & 1)), i * 7 % 11)); };
const heavens = (S, t, o = {}) => sky(S, t, 0, { rise: 0.82, dim: 0.92, ...o });
/** A blink with lids: half, shut, half. */
const lids = (t, ...when) => { for (const w of when) { const u = t - w; if (u >= 0 && u < 0.23) return u < 0.06 || u >= 0.17 ? 'half' : 'shut'; } return 'open'; };
/** A hop at t0: he gathers himself, springs, hangs, lands with a squash. Gives [height, stretch]. */
function hop(t, t0, dur = 0.42, high = 14) {
  const u = t - t0;
  if (u < -0.2 || u > dur + 0.26) return [0, 0];
  if (u < 0) return [0, -9 * smooth(-0.2, -0.04, u)];
  if (u < dur) { const v = u / dur; return [high * 4 * v * (1 - v), 7 * Math.cos(v * Math.PI) ** 2 * (v < 0.5 ? 1 : 0.6)]; }
  return [0, -10 * (1 - smooth(0.03, 0.26, u - dur))];
}
const hops = (t, ...list) => list.reduce((a, [t0, d, h]) => { const b = hop(t, t0, d, h); return [a[0] + b[0], a[1] + b[1]]; }, [0, 0]);
/** What happens once a loop: fresh dice and cues at every start. */
class Cue {
  constructor(seed, L = 1e9) { this.seed = seed; this.L = L; this.n = -1; this.did = new Set(); }
  tick(t) { const n = Math.floor(t / this.L + 1e-6); if (n === this.n) return false; this.n = n; this.r = rng(this.seed); this.did.clear(); return true; }
  once(k, when) { if (!when || this.did.has(k)) return false; this.did.add(k); return true; }
}

/** Claude needs you: he walks out of the distance, up to the glass, fogs it with a breath and draws "?". */
const ASK = ['..####..', '.######.', '##....##', '##....##', '......##', '.....##.', '....##..', '...##...', '...##...', '........', '...##...', '...##...'];
const PATH = [[0.5, 3.5], [0.5, 2], [2, 0.5], [5.5, 0.5], [7, 2], [7, 4], [4, 7], [4, 8.6], [4, 11]];
const LEGS = PATH.map((p, i) => i ? Math.hypot(p[0] - PATH[i - 1][0], p[1] - PATH[i - 1][1]) : 0), WHOLE = LEGS.reduce((a, b) => a + b);
const nearest = (x, y) => { let best = 9e9, at0 = 0, sum = 0; for (let i = 1; i < PATH.length; i++) { const [a, b] = PATH[i - 1], [c, d] = PATH[i], u = clamp(((x - a) * (c - a) + (y - b) * (d - b)) / (LEGS[i] ** 2)), e = Math.hypot(x - a - (c - a) * u, y - b - (d - b) * u); if (e < best) { best = e; at0 = (sum + LEGS[i] * u) / WHOLE; } sum += LEGS[i]; } return at0; };
const STROKES = ASK.flatMap((r, j) => [...r].flatMap((ch, i) => ch === '#' ? [[i, j, nearest(i + 0.5, j + 0.5)]] : []));
const along = u => { let k = u * WHOLE; for (let i = 1; i < PATH.length; i++) { if (k <= LEGS[i] || i === PATH.length - 1) { const v = clamp(k / LEGS[i]); return [lerp(PATH[i - 1][0], PATH[i][0], v), lerp(PATH[i - 1][1], PATH[i][1], v)]; } k -= LEGS[i]; } };
/** His breath on the glass: a pale patch with a ragged edge, over the mountains as well, so what he writes stands out. */
function frost(S, cx, cy, fog) { for (let j = 0; j < S.rows * 2; j++) for (let i = -18; i < 18; i++) { const d = Math.hypot((i * 8 + 4) / 128, (j * 8 + 4 - cy) / 74) + 0.14 * (hash(i * 7 + j * 131) - 0.5), v = fog * (1.12 - d - (1 - fog) * 0.7); if (v > 0) { const at = Math.floor((cx + S.ox) / 8) + i, k = smooth(0, 0.7, v); S.haze(at, j, [206, 220, 244], 0.3 * k); S.veil(at, j, [92, 94, 104], 0.8 * k); } } }
const ASKED = 5.0, ASKING = 4.4; // when he has finished writing, and how long he waves before it repeats
function needs() {
  const rings = [], cue = new Cue(1);
  return (S, t) => {
    cue.tick(t); const u = smooth(0, 1.5, t), n2 = u * u, here = t > 1.5, sc = here ? 2.5 : 1 + 1.5 * n2, x = V * (0.2 + 0.14 * u), y = FLOOR + n2 * 68, k = here ? t - 1.6 : -1;
    heavens(S, t); trees(S, [[36, 4, 2], [92, 3, 3], [560, 3, 5], [604, 4, 6]]); ground(S, t);
    const knock = within(k, 0.1, 0.22) || within(k, 0.38, 0.5), fog = smooth(1.1, 1.7, k), draw = clamp((k - 1.85) / 1.45), w = k - (ASKED - 1.6), done = w > -1e-6, beat = w % 2.2, waving = done && beat < 1.2, bx = s8(V * 0.68), by = 8;
    if (cue.once('a', k > 0.12)) rings.push(t); if (cue.once('b', k > 0.4)) rings.push(t);
    if (fog > 0) { // his breath on the glass, and what he writes in it
      const cx = bx + 32, cy = 56, pulse = done ? 0.78 + 0.22 * wave(w, 3, ASKING) : 0.7;
      frost(S, cx, cy, fog);
      S.glow(cx, cy, 150, MOON, 0.24 * fog); if (draw > 0) S.light(cx, cy, 220, WARM, 0.95 * draw * pulse, 0.42);
      for (const [i, j, p] of STROKES) if (draw > 0 && p <= draw) S.rect(at(bx, by), i * 8, j * 8, 8, 8, mix([255, 196, 110], [255, 246, 214], pulse * 0.9), GLOW);
    }
    const sx = V * 0.34 + 80, sy = 86, rest = [V * 0.34 + 104, 100], ready = [bx - 8, 36];
    const go = (a, b, q) => [lerp(a[0], b[0], q), lerp(a[1], b[1], q)];
    const tip = !here ? null : draw > 0 && draw < 1 ? (([a, b]) => [bx + a * 8, by + b * 8])(along(draw))
      : k < 0.9 ? [rest[0] + 8, 92 - 48 * smooth(0, 0.1, k) * (1 - smooth(0.6, 0.85, k)) + (knock ? 8 : 0)]
      : within(k, 1.6, 1.86) ? go(rest, ready, smooth(1.6, 1.86, k)) : draw >= 1 && !done ? go([bx + 32, by + 92], rest, smooth(3.3, ASKED - 1.6, k))
      : done ? (q => go(rest, [rest[0] + 6 + 15 * wave(w, 10, ASKING), 26], q))(smooth(0, 0.2, beat) * (1 - smooth(1.0, 1.2, beat))) : null;
    const writing = draw > 0 && draw < 1, inhale = within(k, 0.8, 1.1), puff = within(k, 1.1, 1.65);
    clawd(S, { x, y: here ? y - (inhale ? 8 : 0) : y, sc, fine: !here, legs: here ? null : t * 11, turn: puff || writing ? 1 : 0, eyes: puff ? 'shut' : waving && beat > 0.2 ? 'happy' : lids(w, 1.6, 4.0), gaze: writing || inhale ? 1 : 0, armR: here ? -1 : 0, blush: here });
    if (tip && S.hero) { // the arm he reaches out with, shoulder to paw
      const a = Math.atan2(tip[1] - sy, tip[0] - sx), L = Math.hypot(tip[0] - sx, tip[1] - sy);
      S.flat = true; S.poly(free(sx, sy, a), [[-4, -10], [L, -10], [L, 10], [-4, 10]], O); const P = { x: Math.round(tip[0]), y: Math.round(tip[1] / 2) * 2, sx: 1, sy: 1 }; S.rect(P, -12, -10, 24, 8, OL); S.rect(P, -12, -2, 24, 16, O); S.flat = false;
    }
    for (const t0 of rings) { const a = t - t0; if (a < 0.7) for (let q = 0; q < 84; q++) { const an = q / 84 * TAU, rr = 18 + a * 170; S.dab(rest[0] + 14 + Math.cos(an) * rr, 48 + Math.sin(an) * rr * 0.8, [255, 226, 170], 0.8 * (1 - a / 0.7)); } }
  };
}

/** Answered: he steps back from the glass, and the fog on it clears. */
const BACK = 0.8;
function back() {
  return (S, t) => {
    const u = 1 - smooth(0.2, BACK - 0.06, t), n2 = u * u, wiped = clamp(t / 0.26), fog = 1 - smooth(0.1, 0.5, t), bx = s8(V * 0.68), cx = bx + 32, cy = 56; heavens(S, t); trees(S, [[36, 4, 2], [92, 3, 3], [560, 3, 5], [604, 4, 6]]); ground(S, t);
    frost(S, cx, cy, fog);
    S.glow(cx, cy, 150, MOON, 0.24 * fog); if (wiped < 1) S.light(cx, cy, 220, WARM, 0.74 * (1 - wiped), 0.42);
    for (const [i, j, p] of STROKES) if (p > wiped) S.rect(at(bx, 8), i * 8, j * 8, 8, 8, mix([255, 196, 110], [255, 246, 214], 0.7), GLOW);
    clawd(S, { x: V * (0.2 + 0.14 * u), y: FLOOR + n2 * 68, sc: 1 + 1.5 * n2, fine: u < 1, legs: u < 1 ? -t * 11 : null, eyes: u < 1 ? 'open' : 'happy', blush: u === 1 });
  };
}

/** A thought: a soft cloud with three dots bouncing in it. k: 1 whole, 0 gone to a point at its middle. */
const PUFFS = [[-58, 8, 20], [-30, -6, 27], [6, -10, 29], [40, -4, 26], [64, 9, 19], [-12, 14, 24], [26, 14, 24]];
function thought(S, cx, cy, t, L, k = 1) {
  const lit = [200, 214, 244], low = [140, 156, 202], q = k ** 0.7, r1 = PUFFS.map(([x, y, r], i) => [cx + x * q, cy + y * q, (r + 1.6 * wave(t, 1, L) * (i % 2 ? 1 : -1)) * q]);
  S.flat = true;
  for (let y = 0; y < 76; y++) for (let x = Math.floor(cx - 90); x < cx + 90; x++) { let best = -1; for (const [a, b, r] of r1) { const v = 1 - ((x + 0.5 - a) ** 2 + (y + 0.5 - b) ** 2) / (r * r); if (v > best) best = v; } if (best > 0) S.set(x, y, y - cy > 14 * q ? low : lit, GLOW); }
  if (k > 0.9) for (let i = 0; i < 3; i++) { const v = ((t / L * 2 - i * 0.16) % 1 + 1) % 1, up = v < 0.42 ? Math.sin(v / 0.42 * Math.PI) : 0; S.rect({ x: cx - 40 + i * 32, y: Math.round((cy - 6 - up * 11) / 2) * 2, sx: 1, sy: 1 }, 0, 0, 16, 16, mix([116, 132, 180], [217, 119, 87], up), GLOW); }
  S.flat = false; S.light(cx, cy, 190, [170, 192, 255], 0.75 * k, 0.16);
}
const KNOLL = [[40, 4, 2], [100, 3, 4], [572, 3, 6], [612, 4, 1]], THINKER = 208, CLOUD = [352, 38];
const knoll = (S, t, o) => { heavens(S, t, o); trees(S, KNOLL); };
const mound = S => ground(S, 0);
const THINK = 3.2;
function think() {
  return (S, t0) => {
    const t = t0 % THINK; knoll(S, t); mound(S); thought(S, ...CLOUD, t, THINK);
    S.flat = true; for (const [x, y, w, p] of [[268, 56, 16, 0.18], [256, 78, 8, 0]]) S.rect({ x, y: Math.round((y - 2 - 2 * wave(t + p * THINK, 2, THINK)) / 2) * 2, sx: 1, sy: 1 }, 0, 0, w, w, [200, 214, 244], GLOW); S.flat = false;
    // one paw to his chin, he looks up at it, and taps the paw as he thinks
    clawd(S, { x: THINKER, y: FLOOR, crouch: 1, st: 2 * wave(t, 2, THINK), turn: 1, look: -1, eyes: lids(t, 0.9, 1.2), armR: 0.32 + 0.12 * wave(t, 2, THINK), armL: 0 });
  };
}
const PUFF = 0.6;
function cloud() {
  return (S, t0) => {
    const t = t0 - PUFF, [cx, cy] = CLOUD, on = 1 - smooth(0, 0.3, t0), swell = smooth(0.06, 0.5, t0);
    knoll(S, t, { dim: 0.92 - 0.3 * on }); if (on > 0) S.light(cx, cy, 380, [255, 214, 120], 1.35 * on, 0.5); mound(S);
    if (swell < 0.55) { const T = { x: s8(cx - 32), y: 0, sx: 1, sy: 1 }, c = mix([255, 226, 132], [200, 214, 244], smooth(0, 0.2, t0)); GLASS.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') S.rect(T, i * 8, j * 8, 8, 8, c, GLOW); })); if (t0 < 0.16) S.rect(T, 24, 56, 16, 16, [150, 158, 184], GLOW); }
    if (swell > 0) thought(S, cx, cy, t, THINK, swell);
    S.flat = true; for (const [x, y, w, p, from] of [[268, 56, 16, 0.18, 0.4], [256, 78, 8, 0, 0.5]]) if (t0 > from) S.rect({ x, y: Math.round((y - 2 - 2 * wave(t + p * THINK, 2, THINK)) / 2) * 2, sx: 1, sy: 1 }, 0, 0, w, w, [200, 214, 244], GLOW); S.flat = false;
    const k = smooth(0.1, 0.45, t0); clawd(S, { x: THINKER, y: FLOOR, crouch: k > 0.5 ? 1 : 0, st: -5 * Math.sin(k * Math.PI) + 2 * wave(t, 2, THINK) * k, turn: 1, look: k > 0.5 ? -1 : 0, eyes: t0 < 0.14 ? 'happy' : t0 < 0.22 ? 'half' : 'open', armR: lerp(0.6, 0.32 + 0.12 * wave(t, 2, THINK), k), armL: 0.6 * (1 - k) });
  };
}
const GLASS = ['..####..', '.######.', '########', '########', '########', '.######.', '..####..'];
/** The thought becomes an idea. */
function idea() {
  const cue = new Cue(17), bits = new Bits();
  return (S, t, dt) => {
    cue.tick(t); const pop = 0.3, on = out((t - pop) / 0.4), won = t > pop, [cx, cy] = CLOUD, lx = s8(cx - 32), bounce = won ? Math.round(10 * Math.exp(-(t - pop) * 7) * Math.cos((t - pop) * 22) / 2) * 2 : 0;
    knoll(S, t, { dim: 0.92 - 0.3 * on }); if (won) S.light(cx, cy, 380, [255, 214, 120], 1.35 * on, 0.5); mound(S);
    if (!won) thought(S, cx, cy, t, THINK, 1 - smooth(0, pop, t) * 0.93);
    else { const T = { x: lx, y: bounce, sx: 1, sy: 1 }, put = (rows, y, c) => rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') S.rect(T, i * 8, y + j * 8, 8, 8, c, GLOW); })); put(GLASS, 0, mix([255, 255, 250], [255, 226, 132], smooth(pop, pop + 0.5, t))); put(['...##...'], 40, [255, 160, 60]); put(['..####..', '...##...'], 56, [150, 158, 184]); halo(S, cx, 28, 76, [255, 232, 168], 0.7 * on, 0); }
    if (cue.once('pop', won)) for (let i = 0; i < 90; i++) { const a = cue.r() * TAU, v = 80 + cue.r() * 230; bits.add(cx + Math.cos(a) * 30, cy + Math.sin(a) * 26, Math.cos(a) * v, Math.sin(a) * v * 0.7, 0.5 + cue.r() * 0.6, HOT, 60); }
    const [up, st] = hops(t, [pop + 0.08, 0.4, 20], [pop + 0.72, 0.3, 9]); clawd(S, { x: THINKER, y: FLOOR - up, crouch: won ? 0 : 1, st, turn: 1, eyes: won ? 'happy' : 'open', look: won ? 0 : -1, armR: won ? 0.6 : 0.3, armL: won ? 0.6 : 0 }); bits.step(S, dt, FLOOR);
  };
}

/** Reading and searching: his lantern wakes the trees one by one until something glows under the snow. */
const SEARCH = 8;
function search() {
  const cue = new Cue(11, SEARCH), bits = new Bits();
  return (S, t0, dt) => {
    cue.tick(t0); const t = t0 % SEARCH, back = t >= 4 ? 1 : 0, v = t % 4, dir = back ? -1 : 1, find = 2.3, from = back ? 440 : 184, gone = 256 * glide(v / find), x = from + dir * gone, px = back ? 96 : 528, walk = v < find;
    heavens(S, t); trees(S, [[24, 3, 9], [148, 4, 12], [230, 3, 11], [312, 4, 10], [394, 3, 13], [472, 4, 15], [584, 3, 14]]); ground(S, t);
    for (let k = 1; k < 7; k++) { const fx = from + dir * k * 40; if (dir * (x - fx) > 20) S.rect(at(fx, FLOOR), 0, 0, 8, 8, [142, 162, 204], SNOW); }
    const lift = smooth(find + 0.3, find + 0.75, v), home = smooth(find + 1.0, find + 1.4, v), near = smooth(1.3, find, v) * (1 - home);
    if (near > 0) {
      const gx = lerp(px, x + dir * 14, home), gy = FLOOR - 16 - 48 * lift + 14 * home - 22 * Math.sin(home * Math.PI), glow = near * (0.45 + 0.55 * lift); S.light(gx, gy + 14, 80 + 120 * lift, [160, 206, 255], glow, 0.5); halo(S, gx, gy + 12, 30 + 30 * lift, [196, 226, 255], glow, 0);
      if (lift > 0.04 && home < 0.94) { S.flat = true; page(S, gx, Math.round(gy / 2) * 2, home > 0.6 ? 1 : home > 0.25 ? 2 : lift > 0.6 ? 3 : lift > 0.2 ? 2 : 1, true); S.flat = false; }
      if (cue.once('pop' + back, lift > 0.02)) for (let i = 0; i < 44; i++) bits.add(px + (cue.r() - 0.5) * 26, FLOOR - 6, (cue.r() - 0.5) * 150, -60 - cue.r() * 130, 0.6 + cue.r() * 0.6, ICE, 240, i % 11 === 0 ? 2 : 0);
      if (cue.once('got' + back, home > 0.9)) for (let i = 0; i < 16; i++) bits.add(x + dir * 14, FLOOR - 40, (cue.r() - 0.5) * 130, -20 - cue.r() * 90, 0.4 + cue.r() * 0.3, [[255, 255, 255], [180, 216, 255]], 90);
    }
    const [up, st] = hops(v, [find + 0.3, 0.32, 10], [find + 1.42, 0.24, 6]), about = v > 3.86 ? 0 : dir;
    const T = clawd(S, { x, y: FLOOR - up, st, legs: walk && v > 0.02 ? gone / 14 : null, slide: walk, turn: about, eyes: within(v, find + 0.06, find + 0.55) ? 'wide' : v > find + 1.2 && v < 3.8 ? 'happy' : lids(v, 0.8, 1.9), armR: dir > 0 ? 0.35 : home > 0 ? 0.4 : 0, armL: dir < 0 ? 0.35 : home > 0 ? 0.4 : 0 });
    if (S.hero) { lantern(S, T.x + dir * 48, FLOOR - 48 - up, t, 1, 26); if (within(v, find + 0.06, find + 0.6)) glyph(S, T.x - 4, 0, ['##', '##', '..', '##'], [255, 220, 130]); }
    bits.step(S, dt, FLOOR);
  };
}

/** Fetching from the web: he fishes through the ice, and pulls up a page. */
const FISH = [['..######.#', '##o#######', '..#####.##'], ['##.#####..', '.#####o##.', '##..####..']], WEB = 7.6; // facing left, facing right
function web() {
  const cue = new Cue(29, WEB), bits = new Bits();
  return (S, t0, dt) => {
    cue.tick(t0); const t = t0 % WEB, cx = 212, ice = 64, hole = 304, bite = 3.0, pull = 3.8, land = 4.45, stash = 5.7, cast = 6.6, W = S.W - S.ox, held = within(t, land, stash + 0.4), strain = within(t, bite, pull);
    heavens(S, t); trees(S, [[28, 3, 2], [76, 3, 4], [456, 3, 5], [600, 3, 8]], ice);
    for (let x = -S.ox; x < W; x++) for (let y = ice; y < S.H; y++) { const d = y - ice; if (d < 16 && Math.abs(x - hole + 0.5) > 16) S.set(x, y, d < 8 ? [222, 234, 252] : [104, 146, 204], SNOW); else S.set(x, y, [[30, 92, 150], [16, 56, 104], [10, 34, 72]][d >> 4], WOOD); }
    S.light(hole, ice + 24, 200, [60, 170, 255], 1, 0.06); for (let n = 0; n < 34; n++) S.spot(hash(n) * V + 9 * wave(t + n, 1, WEB), ice + 19 + 27 * hash(n + 50), [130, 206, 246], 0.42);
    [[90, 240, 226], [255, 176, 92], [200, 150, 255], [255, 150, 170]].forEach((c, i) => { // each goes round its own beat
      const a = t / WEB * (i % 2 ? 1 : -1) + i * 0.23, mid = [90, 214, 420, 566][i], reach = [64, 38, 50, 32][i], x = mid + reach * Math.sin(TAU * a), right = Math.cos(TAU * a) * (i % 2 ? 1 : -1) > 0, y = ice + 16 + 8 * (i % 2); if (Math.abs(x + 24 - hole) < 64 && within(t, bite - 1.4, land)) return; S.light(x + 24, y + 8, 80, c, 0.7, 0); S.flat = true; FISH[+right].forEach((l, j) => [...l].forEach((ch, k) => { if (ch !== '.') S.rect(at(s8(x), y), k * 4, (i % 2 ? 2 - j : j) * 8, 4, 8, ch === 'o' ? [255, 255, 255] : c, GLOW); })); S.flat = false;
    });
    const u = clamp((t - pull) / (land - pull)), away = smooth(stash, stash + 0.4, t), px = t < pull ? hole + 120 * (1 - smooth(1.6, bite, t)) : lerp(lerp(hole, cx + 72, smooth(0.35, 1, u)), cx + 14, away), py = t < pull ? ice + 28 : t < land ? ice + 28 - Math.sin(u * 1.9) * 84 : 16 + 2 * wave(t, 8, WEB) + 22 * away, seen = smooth(1.5, 1.9, t) * (1 - smooth(stash + 0.3, stash + 0.42, t));
    if (seen > 0) { S.light(px, py + 14, t > land ? 220 : 130, [150, 206, 255], seen, t < pull ? 0.12 : 0.46); if (t >= pull) { halo(S, px, py + 20, 50 - 20 * away, [206, 232, 255], 0.8, 0); S.flat = true; page(S, px, Math.round(py / 2) * 2, away > 0.6 ? 1 : away > 0.25 ? 2 : 3, true); S.flat = false; } else { const T = at(s8(px) + (strain ? 4 * (Math.floor(t * 15) % 2) : 0), ice + 24), c = mix([10, 34, 72], [244, 246, 255], seen); S.flat = true; S.rect(T, -16, 0, 32, 24, c, GLOW); S.rect(T, -8, 0, 8, 8, mix([10, 34, 72], [150, 172, 222], seen), GLOW); S.flat = false; } }
    if (cue.once('up', t > pull)) for (let i = 0; i < 90; i++) bits.add(hole + (cue.r() - 0.5) * 24, ice, (cue.r() - 0.5) * 230, -80 - cue.r() * 190, 0.6 + cue.r() * 0.7, [[240, 252, 255], [120, 214, 255], [50, 120, 210]], 340);
    if (cue.once('plop', t > cast + 0.42)) for (let i = 0; i < 18; i++) bits.add(hole + (cue.r() - 0.5) * 12, ice, (cue.r() - 0.5) * 70, -40 - cue.r() * 60, 0.4, [[240, 252, 255], [120, 214, 255]], 300);
    const [up, st] = hops(t, [land + 0.12, 0.3, 8], [land + 0.6, 0.24, 5]), pole = !within(t, pull + 0.2, cast - 0.3), swing = smooth(cast - 0.3, cast, t) * (1 - smooth(cast + 0.12, cast + 0.3, t));
    const T = clawd(S, { x: cx - (strain ? 1.5 * (Math.floor(t * 15) % 2) : 0), slide: true, y: ice - up, crouch: 2, st: st + (held || strain ? 0 : 2 * wave(t, 4, WEB)) + (strain ? -4 : 0), turn: 1, armR: held ? 0.5 : 0.2 + swing * 0.7, armL: held ? 0.5 : 0, eyes: held ? 'happy' : strain ? 'shut' : lids(t, 0.7, 2.2, 6.4) });
    if (S.hero && pole) { // the rod, its line, and the cast
      const wound = t > cast - 0.3, tipx = lerp(hole, cx - 10, swing), tipy = strain ? 34 : wound ? lerp(12, 0, swing) : 12 + 2 * wave(t, 4, WEB), x0 = T.x + 40, y0 = ice - 22 - 20 * swing; for (let q = 0; q < 1; q += 0.05) S.rect({ x: Math.round(lerp(x0, tipx, q)), y: Math.round(lerp(y0, tipy, Math.sin(q * 1.57)) / 2) * 2, sx: 1, sy: 1 }, 0, 0, 4, 6, q < 0.3 ? [150, 100, 66] : [214, 156, 102]);
      if (t < pull || t > cast + 0.4) S.rect({ x: s8(tipx), y: Math.round(tipy), sx: 1, sy: 1 }, 0, 0, 1, ice + 24 - Math.round(tipy), [226, 236, 252], GLOW);
    }
    bits.step(S, dt, ice);
  };
}

/** Changing a file: every strike lights the snow. */
const BEAT = 0.7, FORGE = BEAT * 6;
function forge() {
  const cue = new Cue(5, FORGE), bits = new Bits(); let fire = null, flash = 0;
  return (S, t0, dt) => {
    if (cue.tick(t0)) { fire ??= new Fire(() => cue.r(), 11, 6); fire.acc = 0; }
    const t = t0 % FORGE, mid = 288, ax = 324, cx = 248, n = Math.floor(t / BEAT + 1e-6), u = (t / BEAT) % 1, hit = u > 0.62, F = at(mid + 160, FLOOR), heat = n === 5 ? 0.7 + 0.3 * u : 1 - 0.06 * n;
    if (cue.once('hit' + n, hit)) { flash = 1; for (let i = 0; i < 70; i++) { const a = -Math.PI * (0.04 + 0.92 * cue.r()), v = 90 + cue.r() * 290; bits.add(ax + (cue.r() - 0.5) * 12, FLOOR - 42, Math.cos(a) * v, Math.sin(a) * v * 0.8, 0.35 + cue.r() * 0.7, HOT, 340); } }
    flash = Math.max(0, flash - dt * 5); heavens(S, t); trees(S, [[36, 4, 4], [84, 3, 8], [560, 4, 3], [604, 3, 6]]);
    const brick = [92, 90, 112]; S.rect(F, -40, -56, 80, 56, brick, WOOD); S.rect(F, -32, -64, 64, 8, [112, 110, 134], WOOD); S.rect(F, 16, -88, 16, 24, [84, 82, 104], WOOD);
    for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) if ((i + j) % 2) S.rect(F, -40 + i * 16, -56 + j * 8, 16, 8, [112, 108, 130], WOOD);
    S.rect(F, -32, -72, 40, 8, [214, 226, 246], SNOW); S.rect(F, 12, -96, 24, 8, [214, 226, 246], SNOW);
    S.rect(F, -24, -48, 48, 48, [34, 18, 16], GLOW); fire.step(dt, 1); fire.draw(S, mid + 160, FLOOR); S.light(mid + 160, FLOOR - 20, 190, [255, 126, 54], 1.12, 0.34);
    if (cue.r() < dt * 12) bits.add(mid + 184, FLOOR - 96, 6 + cue.r() * 12, -8 - cue.r() * 8, 1.4, [[168, 160, 166], [84, 78, 86]], -4);
    ground(S, t);
    const A = at(ax, FLOOR), steel = [122, 134, 158]; S.light(ax, FLOOR - 40, 130 + 230 * flash, [255, 184, 100], 0.6 * heat + 1.6 * flash, 0.36);
    S.rect(A, -24, -8, 48, 8, steel, WOOD); S.rect(A, -12, -24, 24, 16, [98, 108, 132], WOOD); S.rect(A, -32, -32, 72, 8, [176, 190, 214], WOOD);
    S.rect(A, -20, -40, 40, 8, mix([214, 70, 34], [255, 238, 184], clamp(heat * 0.72 + flash * 0.5)), GLOW); halo(S, ax, FLOOR - 36, 30, [255, 170, 90], 0.7 * heat, 0);
    // he winds up slowly, rises onto his toes, and comes down fast
    const wind = u < 0.62 ? smooth(0.06, 0.48, u) : 1 - out((u - 0.62) / 0.12), down = hit ? 1 - smooth(0.7, 0.98, u) : 0;
    const T = clawd(S, { x: cx, y: FLOOR, turn: 1, st: wind * 6 - down * 9, armL: wind * 0.35, armR: 0.2 + wind * 0.4, eyes: down > 0.3 ? 'shut' : lids(t, BEAT * 3 + 0.05), band: [236, 228, 214], flap: down > 0.4 || wind > 0.7 });
    if (S.hero) { S.flat = true; const H = free(T.x + 36, FLOOR - 40 - Math.round(wind * 7) * 2 + down * 4, down > 0.05 ? 0 : -0.1 - wind * 1.15); S.rect(H, 0, -4, 34, 8, [176, 122, 80]); S.rect(H, 26, -14, 18, 24, [148, 160, 184]); S.rect(H, 26, -14, 6, 24, [206, 216, 234]); S.flat = false; }
    if (flash > 0.5) halo(S, ax, FLOOR - 42, 70, [255, 232, 176], flash, 0); bits.step(S, dt, FLOOR);
  };
}

/** Making a new file: he draws a ring in the air and a page steps out of it. */
const MAGIC = 6.6, HAT = [96, 88, 204], HAT_LIT = [128, 122, 240], GOLD = [255, 212, 104], SPELL = [[255, 255, 255], [255, 224, 128], [196, 146, 255], [96, 84, 214]];
const RUNES = [['.#.', '###', '.#.', '.#.'], ['#.#', '.#.', '.#.', '#.#'], ['##.', '.##', '.#.', '##.'], ['.#.', '#.#', '#.#', '.#.']];
function magic() {
  const cue = new Cue(37, MAGIC), bits = new Bits();
  return (S, t0, dt) => {
    cue.tick(t0); const t = t0 % MAGIC, cx = 196, mx = 376, my = 52, flick = 2.5, made = 3.1, off = 5.1, gone = 5.75, ring = smooth(0.35, flick - 0.1, t), close = smooth(flick, made, t), r = (n = 1) => cue.r() * n;
    heavens(S, t); trees(S, [[30, 4, 5], [84, 3, 7], [596, 4, 9]]); ground(S, t);
    const power = t < flick ? ring : 1 - smooth(off, MAGIC - 0.2, t);
    [[292, 0], [464, 1], [116, 2], [540, 3]].forEach(([x, i]) => { // old stones that wake as the ring closes
      const T = at(x, FLOOR), on = clamp(power * 2.4 - i * 0.35), tall = i % 2 ? 40 : 32; S.rect(T, -16, -tall, 32, tall, [104, 110, 138], WOOD); S.rect(T, 8, -tall, 8, tall, [78, 84, 112], WOOD); S.rect(T, -12, -tall - 8, 20, 8, [212, 224, 246], SNOW);
      glyph(S, x - 8, FLOOR - tall, RUNES[i], mix([70, 76, 104], [198, 160, 255], on), on > 0.1 ? GLOW : WOOD); if (on > 0.1) { S.light(x, FLOOR - 22, 90, [170, 120, 255], 0.8 * on, 0.4); halo(S, x, FLOOR - 24, 26, [198, 160, 255], 0.5 * on, 0); }
    });
    // the ring: a comet draws it, then it turns, then it falls into its own middle
    const spin = t * 1.9, wide = (1 - close) * 44 + 2, high = (1 - close) * 40 + 2, tipA = -2.5 + ring * TAU * 1.0;
    if (ring > 0 && close < 1) for (let q = 0; q < 120; q++) { const p = q / 120; if (p > ring) break; const a = -2.5 + p * TAU + (t > flick ? spin : 0), age = clamp((ring - p) * 2.2), w = (hash(q * 7) - 0.5) * 3; S.dab(mx + Math.cos(a) * (wide + w), my + Math.sin(a) * (high + w * 0.7), age < 0.25 ? mix(SPELL[0], SPELL[1], age * 4) : mix(SPELL[1], SPELL[2], (age - 0.25) / 0.75), 0.95 - 0.25 * age); }
    if (ring > 0) S.light(mx, my, 210, mix([190, 130, 255], [255, 220, 150], smooth(flick, made, t)), (0.9 * ring + 0.9 * Math.exp(-(((t - flick - 0.35) / 0.2) ** 2))) * (1 - smooth(gone - 0.3, gone + 0.2, t)), 0.34);
    if (within(t, 0.7, made) && r() < dt * 40) bits.add(mx + (r() - 0.5) * 150, FLOOR - 2, (r() - 0.5) * 20, -30 - r(50), 1, [SPELL[2], SPELL[1]], -60);
    if (cue.once('flick', t > flick + 0.3)) for (let i = 0; i < 100; i++) { const a = r(TAU), v = 60 + r(210); bits.add(mx, my, Math.cos(a) * v, Math.sin(a) * v * 0.75, 0.5 + r(0.7), SPELL, 40); }
    if (cue.once('off', t > gone)) for (let i = 0; i < 26; i++) { const a = r(TAU), v = 20 + r(80); bits.add(524, 14, Math.cos(a) * v, Math.sin(a) * v * 0.7, 0.4 + r(0.35), SPELL, 20); }
    if (t > flick + 0.35 && t < gone) { // the page, floating, then off to become a star
      const f = smooth(off, gone, t), x = lerp(mx, 524, f), y = lerp(16, 10, f) - 16 * Math.sin(f * Math.PI), rows = f > 0.75 ? 0 : f > 0.4 ? 1 : t < flick + 0.45 ? 1 : t < flick + 0.55 || f > 0.15 ? 2 : 3;
      if (rows) { halo(S, x, y + 22, 52 - 24 * f, [255, 236, 180], 0.75, 0); S.flat = true; page(S, x, Math.round((y + (3 - rows) * 8) / 2) * 2, rows, true); S.flat = false; } else halo(S, x, y + 6, 18, [255, 250, 230], 1, 0);
      if (f > 0.05 && f < 1 && r() < 0.8) bits.add(x, y + 14, (r() - 0.5) * 20, 10 + r(20), 0.5, SPELL, 10);
    }
    const [up, st] = hops(t, [made + 0.1, 0.36, 9]), casting = t > 0.3 && t < flick, snap = within(t, flick - 0.05, flick + 0.5), joy = within(t, made, 4.7);
    const T = clawd(S, { x: cx, y: FLOOR - up, crouch: 1, st: st + (casting ? 1.5 * wave(t, 6, MAGIC) : 0) + (snap ? -5 : 0), turn: 1, eyes: joy ? 'happy' : snap ? 'wide' : lids(t, 1.3, 4.95, 6.0), look: casting ? -0.4 : 0, armR: casting ? 0.5 + 0.22 * Math.sin(tipA) * -1 : snap ? 0.3 : joy ? 0.6 : 0.2, armL: joy ? 0.6 : 0 });
    if (S.hero) {
      const top = s8(T.y + (T.d ?? 0)), H = { x: T.x, y: top, sx: 1, sy: 1 }, lag = st > 3 ? -4 : st < -3 ? 4 : 0; S.flat = true; const R = (x, y, w, c, c2) => { S.rect(H, x, y, w, 8, c); if (c2) S.rect(H, x + w - 8, y, 8, 8, c2); }; R(-40, -64, 80, HAT); R(-28, -72, 56, GOLD); R(-24, -80, 48, HAT_LIT, HAT); R(-16 + lag, -88, 36, HAT_LIT, HAT); R(-4 + lag, -96, 24, HAT_LIT, HAT);
      const a = casting ? -0.55 + 0.5 * Math.sin(tipA) : snap ? 0.1 : -0.7, hx = T.x + 42, hy = T.y - 36 - (casting ? 12 + 7 * -Math.sin(tipA) : joy ? 18 : 4), W = free(hx, hy, a); S.rect(W, 0, -4, 32, 8, [186, 128, 92], BODY); S.flat = false;
      const ex = hx + Math.cos(a) * 38, ey = hy + Math.sin(a) * 38; S.light(ex, ey, 100, GOLD, 0.9, 0.4); halo(S, ex, ey, 26, GOLD, 0.95, 0); S.flat = true; S.rect(at(s4(ex), s8(ey)), -4, -4, 8, 8, SPELL[0], GLOW); S.flat = false; for (const [i, j] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) S.dab(s4(ex) - 2 + i, s8(ey) + j, SPELL[1], 0.7); if (r() < dt * (casting ? 46 : 14)) bits.add(ex, ey, (r() - 0.5) * 60, -10 + r(30), 0.35 + r(0.3), SPELL, 60);
      if (casting && ring > 0.02 && ring < 0.98) { const qx = mx + Math.cos(tipA) * wide, qy = my + Math.sin(tipA) * high; halo(S, qx, qy, 22, [255, 255, 240], 1, 0); for (let i = 1; i < 14; i++) { const q = i / 14; if (hash(i + Math.floor(t * 15) * 31) < 0.5) S.spot(lerp(ex, qx, q), lerp(ey, qy, q) - 10 * Math.sin(q * Math.PI), SPELL[1], 0.5); } }
    }
    bits.step(S, dt, FLOOR);
  };
}

/** A command failed: a bug trips him, he lands on his head, shakes it off and goes after it. */
const BUG = [['..#....#', '...#..#.'], '.######.', '########', '##o##o##', ['#.#..#.#', '.#.##.#.']], SHELL = [[255, 150, 120], [255, 96, 80], [232, 58, 50], [232, 58, 50], [150, 32, 34]];
function bug(S, x, y, t, face = 1) {
  S.light(x, y - 12, 130, [255, 52, 44], 1.1, 0.4); S.flat = true; const T = at(x, y);
  BUG.forEach((r, j) => { const row = Array.isArray(r) ? r[Math.floor(t * (j ? 15 : 7)) % 2] : r; [...row].forEach((ch, i) => { if (ch !== '.') S.rect(T, (face > 0 ? i : 7 - i) * 4 - 16 + (j === 3 ? face * 4 * (ch === 'o' ? 1 : 0) : 0), j * 8 - 40, 4, 8, ch === 'o' ? [255, 246, 236] : SHELL[j], GLOW); }); }); S.flat = false;
}
const tumble = (S, x, y, R, eyes, arms) => { S.heroX = x + S.ox; if (S.hero) { S.quieten(x, y, 62, 56); solid(S, s4(x), s8(y), R, { board: false, hat: false, sc: 0.94, mid: 34, eyes, arms }); } };
function fail() {
  const cue = new Cue(3), bits = new Bits(), r = () => cue.r();
  return (S, t, dt) => {
    cue.tick(t); const trip = 0.95, land = 1.6, up = 3.2, go = 4.55, end = 5.6, x0 = 232, down = within(t, land, go);
    heavens(S, t); trees(S, [[28, 4, 3], [104, 3, 2], [420, 3, 5], [520, 4, 4], [592, 3, 6]]); ground(S, t, 0, { add: t > land ? x => 9 * Math.exp(-(((Math.abs(x - x0 - 34) - 54) / 15) ** 2)) : null });
    const bx = t < trip ? lerp(620, x0 + 44, t / trip) : t < trip + 0.7 ? lerp(x0 + 44, 380, out((t - trip) / 0.7)) : t < go - 0.1 ? 380 : 380 + 330 * ((t - go + 0.1) / 1.1) ** 1.3, giggle = within(t, land + 0.3, go - 0.3) ? Math.abs(wave(t, 3, 1)) * 7 : 0;
    if (S.hero || t < 0.4) bug(S, bx, FLOOR - giggle, t, t < trip + 0.8 || within(t, land, go - 0.15) ? -1 : 1);
    if (t < trip) clawd(S, { x: x0, y: FLOOR, turn: 1, st: t > trip - 0.3 ? 5 : 0, eyes: t > 0.45 ? 'wide' : lids(t, 0.12), armR: t > trip - 0.3 ? 0.5 : 0, armL: t > trip - 0.3 ? 0.5 : 0 });
    else if (t < land) { const u = (t - trip) / (land - trip), e = Math.floor(u * 10) / 10, a = e * (0.6 + 0.4 * e) * Math.PI; tumble(S, x0 + 32 * u, FLOOR - 32 - Math.sin(u * 3.14) * 16, mul(turnZ(-a), turnY(-0.5 * Math.sin(u * 3.14))), 'wide', [0.9, 0.9]); }
    else if (t < up) {
      if (cue.once('thud', true)) for (let i = 0; i < 110; i++) bits.add(x0 + 34 + (r() - 0.5) * 60, FLOOR - 4, (r() - 0.5) * 330, -50 - r() * 230, 0.6 + r() * 0.8, ICE, 330, i % 8 === 0 ? 2 : 0);
      clawd(S, { x: x0 + 32, y: FLOOR - 56, flip: true, kick: t < 2.7 ? t * 15 : null, eyes: 'x', armL: 0, armR: 0 });
      for (let i = 0; i < 4; i++) { const a = t * 4.2 + i * 1.571, sx = x0 + 32 + Math.cos(a) * 60, sy = 14 + Math.sin(a) * 8, k = 0.65 + 0.35 * Math.sin(a); S.flat = true; S.rect(at(s8(sx), s8(sy)), 0, 0, k > 0.6 ? 8 : 4, 8, mix([70, 54, 34], [255, 222, 130], k), GLOW); S.flat = false; }
    } else if (t < go) {
      const u = clamp((t - up) / 0.36), a = Math.PI * (1 - u), shake = within(t, up + 0.44, up + 0.95), wob = shake ? Math.round(5 * Math.sin(t * 60)) : 0, [, st] = hops(t, [up, 0.36, 0]);
      if (u < 1) tumble(S, x0 + 32, FLOOR - 32 - Math.sin(u * 3.14) * 16, mul(turnZ(-Math.floor(a * 5) / 5), turnY(-0.4 * Math.sin(u * 3.14))), 'shut', [0.3, 0.3]); else clawd(S, { x: x0 + 32 + wob, slide: shake, y: FLOOR, st: shake ? 0 : st - (t > go - 0.2 ? 6 * smooth(go - 0.2, go, t) : 0), turn: 1, eyes: shake || t < up + 0.44 ? 'shut' : 'cross', armL: shake ? 0.4 : 0.15, armR: shake ? 0.4 : 0.15, cap: t < up + 0.7 });
      if (shake) for (let i = 0; i < 3; i++) bits.add(x0 + 32 + (r() - 0.5) * 70, FLOOR - 44 - r() * 26, (r() - 0.5) * 260, -40 - r() * 90, 0.5 + r() * 0.3, ICE, 300);
    } else { const u = (t - go) / (end - go), d = 236 * u ** 1.25; const T = clawd(S, { x: x0 + 32 + d, y: FLOOR, legs: d / 12, turn: 1, armR: 0.65, armL: 0.25, eyes: 'cross' }); if (S.hero && r() < dt * 34) bits.add(T.x - 30, FLOOR - 4, -40 - r() * 60, -20 - r() * 50, 0.4, ICE, 200); }
    bits.step(S, dt, FLOOR);
  };
}

/** Helpers out: he keeps the cabin and watches the trees. The helpers themselves are laid over by the player. */
const HELP = 4.8;
export const PACKS = [[96, 190, 240], [140, 220, 110], [250, 200, 80], [226, 130, 236]], DOOR = 128, WOODS = 520;
const thicket = S => { for (const [x, n, seed] of [[536, 4, 6], [568, 3, 7], [604, 4, 8]]) pine(S, x, FLOOR, n, seed); };
function helpers() {
  const cue = new Cue(21, HELP), bits = new Bits();
  return (S, t0, dt) => {
    cue.tick(t0); const t = t0 % HELP, hx = 72, C = at(hx, FLOOR), wall = [98, 70, 62]; heavens(S, t); trees(S, [[8, 4, 6], [356, 3, 5]]);
    S.light(hx - 24, FLOOR - 24, 110, WARM, 0.5, 0.6); S.light(hx + 40, FLOOR - 4, 190, WARM, 0.95, 0.4);
    for (let j = 0; j < 5; j++) S.rect(C, -48, -40 + j * 8, 96, 8, j % 2 ? wall : [118, 84, 72], WOOD); S.rect(C, 24, -88, 16, 24, [96, 90, 108], WOOD);
    for (let j = 0; j < 4; j++) S.rect(C, -24 - j * 12, -72 + j * 8, 48 + j * 24, 8, j ? [206, 220, 246] : [228, 238, 254], SNOW); S.rect(C, -60, -40, 120, 8, [80, 58, 54], WOOD);
    S.rect(C, -36, -32, 24, 16, [255, 210, 126], GLOW); S.rect(C, -28, -32, 4, 16, [150, 98, 66], GLOW); S.rect(C, 12, -32, 24, 32, [255, 190, 104], GLOW);
    if (cue.r() < dt * 7) bits.add(hx + 32, FLOOR - 90, 6 + cue.r() * 8, -7 - cue.r() * 6, 1.6, [[176, 170, 176], [84, 80, 92]], -3);
    thicket(S); S.light(WOODS + 40, FLOOR - 26, 120, [255, 214, 140], 0.55 + 0.25 * wave(t, 1, HELP), 0.2); ground(S, t);
    const waving = within(t, 2.9, 4.1), T = clawd(S, { x: 208, y: FLOOR, st: waving ? 2 * wave(t, 12, HELP) : 2 * wave(t, 2, HELP), turn: within(t, 1.7, 2.3) ? 0 : 1, gaze: within(t, 0.5, 1.5) ? 1 : 0, armR: waving ? 0.72 + 0.16 * wave(t, 14, HELP) : 0, eyes: waving ? 'happy' : lids(t, 0.4, 1.7, 2.35), look: within(t, 0.6, 1.4) ? -0.4 : 0 });
    bits.step(S, dt, FLOOR); return T;
  };
}

/** A string of lights along the top; how: each bulb's brightness 0 to 1 and its age. */
const BULBS = [[255, 86, 86], [255, 206, 84], [84, 168, 255], [84, 226, 140], [250, 120, 206]];
const GAP = 56, bulbX = i => 44 + GAP * i;
function garland(S, n, how, air = 0.62, bumped = -1) {
  for (let x = -S.ox; x < S.W - S.ox; x += 8) S.spot(x, 5 + 9 * Math.abs(Math.cos((x - 44) / GAP * Math.PI)), [178, 176, 176], 0.6, true);
  for (let i = 0; i < n; i++) {
    const [k, age] = how(i), x = bulbX(i), c = BULBS[i % 5]; S.mark(x, i === bumped ? 0 : 1, '●', k ? mix(c, [255, 255, 255], 0.12 + clamp(1 - age * 2) * 0.7) : [86, 78, 76]);
    if (k) { const p = k * (1 + clamp(1 - age * 1.5)); halo(S, x + 2, 26, 26 + 22 * clamp(1 - age * 1.6), c, 0.95 * k, 0); S.light(x, 26, 90 + 60 * clamp(1 - age * 1.5), c, 0.85 * p, air); }
  }
}
/** A finished job lights one more bulb. The ninth wakes the sky. */
const LIT = 0.75;
const lights = n => () => {
  const cue = new Cue(8 + n), bits = new Bits(), me = n - 1, full = n === 9;
  return (S, t, dt) => {
    cue.tick(t); const show = full ? smooth(LIT + 0.2, LIT + 1.3, t) : 0, x = bulbX(me), on = t > LIT, chase = i => clamp((t - LIT - 0.25 - (8 - i) * 0.07) / 0.12);
    heavens(S, Math.floor(t * 10) / 10, { aurora: Math.round(show * 11) / 10, dim: 0.92 - show * 0.45 }); trees(S, [[572, 4, 5], [612, 3, 9]]); ground(S, t); if (show) S.light(V / 2, 10, 560, [90, 246, 170], 0.7 * show, 0);
    garland(S, 9, i => i < me ? [full && on ? 0.8 + 0.2 * Math.sin(t * 9 - i * 1.4) * chase(i) : 0.86, full && chase(i) > 0 && chase(i) < 1 ? 0.1 : 9] : i === me && on ? [1, t - LIT] : [0, 0], 0.62 - 0.34 * show, within(t, LIT - 0.1, LIT + 0.17) ? me : -1);
    if (cue.once('lit', on)) { const c = BULBS[me % 5]; for (let q = 0; q < 54; q++) { const a = cue.r() * TAU, v = 40 + cue.r() * 170; bits.add(x, 26, Math.cos(a) * v, Math.sin(a) * v, 0.4 + cue.r() * 0.6, [[255, 255, 255], c, mix(c, [0, 0, 0], 0.5)], 90); } }
    const joy = full ? [[LIT + 0.8, 0.3, 10], [LIT + 1.3, 0.3, 10], [LIT + 1.8, 0.3, 12]] : [[LIT + 0.86, 0.24, 6]], [up, st] = hops(t, [LIT - 0.21, 0.42, 14], ...joy);
    clawd(S, { x, y: FLOOR - up, st, eyes: on ? 'happy' : lids(t, 0.1), look: on ? 0 : -1, armL: on && t < LIT + 0.7 || full && on ? 0.7 : 0.1, armR: on && t < LIT + 0.7 || full && on ? 0.7 : 0.1 }); bits.step(S, dt, FLOOR);
  };
};

/** Waiting for you. The fire is the usage left, in five sizes; he toasts a marshmallow over it. */
const CAMP = 8, SIZES = [0.1, 0.34, 0.56, 0.78, 1], NAP = 4;
function camp(level, asleep = false) {
  const L = asleep ? NAP : CAMP;
  return () => {
    const cue = new Cue(7, L), bits = new Bits(), size = SIZES[level], fx = 372, cx = 268; let fire = null, next = 0;
    return (S, t0, dt) => {
      if (cue.tick(t0)) { fire ??= new Fire(() => cue.r()); fire.acc = 0; next = 0.1; }
      const t = t0 % L, r = () => cue.r(); heavens(S, t); trees(S, [[30, 4, 1], [76, 3, 6], [548, 4, 5], [600, 3, 2]]); tent(S, 164, FLOOR, 0.3 + 0.7 * size);
      S.light(fx, FLOOR - 30, 110 + 230 * size, WARM, (0.4 + 1.3 * size) * lerp(1 + 0.05 * Math.sign(wave(t, 5, L) + 0.3 * wave(t, 13, L)), 0.9, S.tuck ?? (asleep ? 1 : 0)), 0.34); halo(S, fx, FLOOR - 40, 30 + 34 * size, [255, 176, 100], 0.5 * size, 0);
      ground(S, t); fire.step(dt, size); fire.draw(S, fx, FLOOR - 8); logs(S, fx, FLOOR);
      if (S.tuck != null) { // down under the blanket, or out from under it
        const k = S.tuck, low = k > 0.66 ? 2 : k > 0.3 ? 1 : 0, high = Math.round(20 * smooth(0.35, 1, k) / 2) * 2; clawd(S, { x: cx, y: FLOOR, crouch: low, st: k > 0.6 ? 0 : 5 * Math.sin(k * TAU * 1.5) * (1 - k), turn: 1, eyes: k > 0.88 ? 'shut' : k > 0.25 ? 'half' : 'open', look: k > 0.5 ? -1 : 0, armR: 0.14 * (1 - k), armL: 0 });
        if (S.hero && high) { const B = { x: cx, y: FLOOR, sx: 1, sy: 1 }; S.flat = true; S.rect(B, -48, -high, 96, high, [84, 112, 186]); S.rect(B, -48, -high, 96, 6, [226, 232, 246]); if (high > 6) for (const x of [-32, 0, 32]) S.rect(B, x - 4, 6 - high, 8, high - 6, [112, 142, 214]); S.flat = false; }
      } else if (asleep) { // tucked in, breathing slowly
        const T = clawd(S, { x: cx, y: FLOOR, crouch: 2, st: 3 * wave(t, 1, L), turn: 1, eyes: 'shut', look: -1 }), B = { x: T.x, y: FLOOR, sx: 1, sy: 1 }, puff = Math.round(1.4 * wave(t, 1, L)) * 2;
        if (S.hero) { S.flat = true; S.rect(B, -48, -20 - puff, 96, 20 + puff, [84, 112, 186]); S.rect(B, -48, -20 - puff, 96, 6, [226, 232, 246]); for (const x of [-32, 0, 32]) S.rect(B, x - 4, -14 - puff, 8, 14 + puff, [112, 142, 214]); S.flat = false; }
      } else if (S.greet != null) { const [up, st] = hops(S.greet, [0.2, 0.42, 20], [0.86, 0.28, 9]); clawd(S, { x: cx, y: FLOOR - up, st, eyes: 'happy', armL: 0.6, armR: 0.6 }); }
      else if (level === 0) clawd(S, { x: cx + (Math.floor(t * 15) % 2 && t % 2 < 1.3 ? 2 : 0), slide: true, y: FLOOR, crouch: 1, turn: 1, eyes: lids(t, 1, 3.3, 6.1), armL: 0.2, armR: 0.2 });
      else {
        const eat = 5.0, bring = smooth(eat - 0.45, eat, t) * (1 - smooth(6.6, 7.1, t)), chew = within(t, eat, 6.4), glance = within(t, 2.3, 3.7), brown = smooth(0.4, 4.4, t < 6.6 ? t : 0);
        const T = clawd(S, { x: cx, y: FLOOR, turn: glance || chew ? 0 : 1, st: chew ? 3 * wave(t, 24, L) : 2 * wave(t, 3, L), eyes: chew ? 'happy' : lids(t, 1.2, 2.3, 3.7, 6.7), armR: 0.14 + 0.3 * bring, armL: chew ? 0.3 : 0 });
        if (S.hero) { S.flat = true; const W = free(T.x + 38, FLOOR - 36 - 10 * bring, -0.12 - bring * 2.75); if (!within(t, eat, 6.6)) { S.rect(W, 0, -3, 44, 6, [156, 106, 68]); S.rect({ x: Math.round(W.x + Math.cos(W.rot) * 46), y: Math.round((W.y + Math.sin(W.rot) * 46) / 2) * 2, sx: 1, sy: 1 }, -7, -8, 14, 16, mix([255, 250, 240], [206, 132, 70], brown), GLOW); } S.flat = false; }
      }
      next -= dt; if (next < 0 && !asleep) { next = 0.3 - 0.18 * size; bits.add(fx + (r() - 0.5) * 26, FLOOR - 40 * size - 14, (r() - 0.5) * 22, -26 - r() * 30, 1 + r() * 0.9, HOT.slice(1), -10); } bits.step(S, dt, FLOOR);
    };
  };
}

/** You pressed him: a jump and a wave, at the same fire. */
const HELLO = 1.4;
function hello(level) {
  return () => { const fire = camp(level)(); return (S, t, dt) => { S.greet = t - CAMP; fire(S, t, dt); S.greet = null; }; }; // a whole loop first, so the fire is already burning
}

/** Off to sleep: the last second of a nap's loop, so the nap carries straight on. Waking is the last of the camp's loop. */
const DOZE = 0.8, WAKE = 0.6;
const tucking = (level, asleep) => () => { const fire = camp(level, asleep)(), end = 2 * (asleep ? NAP : CAMP), secs = asleep ? DOZE : WAKE; return (S, t, dt) => { const k = smooth(0, secs - 0.05, t - end + secs); S.tuck = asleep ? k : 1 - k; fire(S, t, dt); S.tuck = null; }; };

/** The chat is nearly full: its lines pile up beside him, he shoves them against a rock, and packs them into one neat brick. */
const PACK = 2.2, SHOVE = 2.6, PUSHER = 168, LEFT = 264, ROCK = 504;
const CHAT = [[[222, 212, 202], 0, [40, 64, 24, 48]], [[150, 196, 132], 16, [56, 32, 72]], [[160, 186, 236], 0, [24, 72, 48, 40]], [[232, 142, 112], 16, [48, 24, 56, 16]]]; // colour, indent, words
function chat(S, left, drop = null) { // four lines of chat, squeezed between his paws and the rock
  const k = (ROCK - left) / (ROCK - LEFT); S.flat = true;
  CHAT.forEach(([c, inset, words], row) => {
    const fall = drop === null ? 0 : (1 - clamp((drop - row * 0.36 - 0.1) / 0.28)) ** 2; if (fall >= 1) return;
    let x = inset; const y = FLOOR - 16 * row - 12 - Math.round(fall * 60) * 2, put = (w, c1) => { const a = Math.round(left + x * k), b = Math.round(left + (x + w) * k); S.rect({ x: a, y, sx: 1, sy: 1 }, 0, 0, Math.max(3, b - a), 8, c1, GLOW); x += w + 8; };
    put(8, mix(c, [255, 255, 255], 0.4)); for (const w of words) put(w, mix(c, S.back, 0.2));
  });
  S.flat = false; S.light((left + ROCK) / 2, FLOOR - 30, 200, [255, 232, 206], 0.45, 0.06);
}
const yard = S => { heavens(S, 0); trees(S, [[40, 4, 3], [92, 3, 5], [596, 4, 8]]); const T = at(ROCK, FLOOR); [[8, 32, -72], [0, 48, -64], [0, 56, -56], [0, 64, -40], [0, 72, -24]].forEach(([x, w, y]) => S.rect(T, x, y, w - x, -y, [104, 112, 144], WOOD)); S.rect(T, 0, -64, 8, 64, [132, 142, 176], WOOD); S.rect(T, 8, -80, 24, 8, [220, 230, 248], SNOW); S.rect(T, 32, -72, 16, 8, [220, 230, 248], SNOW); ground(S, 0, 0, { bumps: 3 }); };
const contact = left => left - 42;
function full() {
  const cue = new Cue(61), bits = new Bits();
  return (S, t0, dt) => {
    const intro = t0 < PACK - 1e-6, t = intro ? t0 : (t0 - PACK) % SHOVE; cue.tick(intro ? 0 : 1e9 * (1 + Math.floor((t0 - PACK) / SHOVE + 1e-6))); yard(S);
    if (intro) { // line after line lands; he hops back from the first and watches them climb
      for (let i = 0; i < 4; i++) if (cue.once('l' + i, t > i * 0.36 + 0.36)) for (let q = 0; q < 14; q++) bits.add(LEFT + cue.r() * 236, FLOOR - 16 * i - 4, (cue.r() - 0.5) * 90, -20 - cue.r() * 60, 0.4 + cue.r() * 0.3, ICE, 260);
      const [up, st] = hops(t, [0.42, 0.26, 8], [1.86, 0.24, 5]); clawd(S, { x: PUSHER, y: FLOOR - up, st, turn: 1, eyes: t < 1.5 ? 'wide' : lids(t, 1.6), look: t < 1.2 ? -1 : 0, armL: t < 0.9 ? 0.4 : 0, armR: t < 0.9 ? 0.4 : 0 }); chat(S, LEFT, t);
    } else {
      const run = smooth(0.1, 0.5, t), push = out((t - 0.5) / 0.55), back = smooth(1.6, 1.74, t), give = 72 * push * (1 - back) - 12 * Math.sin(clamp((t - 1.74) / 0.4) * Math.PI) * (t > 1.74 ? 1 : 0), left = LEFT + give, hold = within(t, 0.55, 1.6), slip = out((t - 1.62) / 0.5);
      const x = t < 0.5 ? lerp(PUSHER, contact(LEFT), run) : t < 1.62 ? contact(left) : lerp(contact(LEFT + 60), PUSHER, slip), tremble = within(t, 1.0, 1.6) ? Math.round(1.4 * Math.sin(t * 70)) : 0;
      if (cue.once('hit', t > 0.5)) for (let i = 0; i < 26; i++) bits.add(LEFT, FLOOR - cue.r() * 60, -30 - cue.r() * 90, -30 - cue.r() * 80, 0.4 + cue.r() * 0.3, ICE, 260);
      if (within(t, 0.55, 1.0) && cue.r() < 0.6) bits.add(x - 20, FLOOR - 3, -60 - cue.r() * 80, -20 - cue.r() * 40, 0.4, ICE, 200);
      const [up, st] = hops(t, [2.08, 0.22, 5]);
      clawd(S, { x: x + tremble, slide: t < 2.1 && t > 0.1, y: FLOOR - up, legs: t < 0.5 && t > 0.1 ? run * 5 : hold && t < 1.05 ? t * 16 : null, st: hold ? 0 : st, turn: 1, eyes: hold ? 'shut' : t > 1.62 && t < 2.1 ? 'wide' : 'cross', armR: hold ? 0.45 : 0.25, armL: hold ? 0.45 : 0.1 }); chat(S, left + tremble);
      if (within(t, 1.0, 1.62)) for (const i of [0, 1]) S.spot(x - 30 - 8 * i - (t - 1) * 22, FLOOR - 74 + 10 * i + ((t - 1) * 9) ** 2 * 0.5, [150, 210, 255], 0.95);
    }
    bits.step(S, dt, FLOOR);
  };
}
/** One great shove, and the whole chat is a brick. */
function brick() {
  const cue = new Cue(13), bits = new Bits(), W = 88;
  return (S, t, dt) => {
    cue.tick(t); yard(S); const go = 0.3, slam = 0.62, left = t < go ? LEFT : lerp(LEFT, ROCK - W, clamp((t - go) / (slam - go)) ** 1.4), done = t > slam, since = t - slam, x = t < go ? lerp(PUSHER, contact(LEFT), smooth(0, go, t)) : done ? lerp(contact(ROCK - W), 340, smooth(0.35, 0.8, since)) : contact(left);
    const [up, st] = hops(t, [slam + 0.95, 0.32, 12], [slam + 1.4, 0.26, 7]), walk = done && within(since, 0.35, 0.8);
    clawd(S, { x, slide: t < slam + 0.8, y: FLOOR - up, legs: t < slam ? t * 20 : walk ? since * 12 : null, st, turn: since > 0.9 ? 0 : 1, eyes: t < slam + 0.3 ? 'shut' : since > 0.8 ? 'happy' : 'open', armR: since > 0.85 ? 0.6 : t < slam + 0.3 ? 0.45 : 0.1, armL: since > 0.85 ? 0.6 : t < slam + 0.3 ? 0.45 : 0.1 });
    if (!done) chat(S, left);
    else { const T = { x: ROCK - W, y: FLOOR, sx: 1, sy: 1 }; S.flat = true; CHAT.forEach(([c], i) => { const y = -16 - i * 16 + 4; S.rect(T, 0, y - 4, W, 16, mix(c, S.back, 0.16), GLOW); S.rect(T, 0, y - 4, 8, 16, mix(c, [255, 255, 255], 0.4), GLOW); }); S.rect(T, W - 8, -64, 8, 64, mix([120, 110, 120], S.back, 0.2), GLOW); S.flat = false; const g = Math.exp(-since * 2.2); S.light(ROCK - W / 2, FLOOR - 30, 240, [255, 236, 200], 0.6 + 1.3 * g, 0.3); halo(S, ROCK - W / 2, FLOOR - 32, 78, [255, 240, 210], 0.35 + 0.6 * g, 0); const q = (since - 1.0) / 0.5; if (q > 0 && q < 1) for (const [i, j] of [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4], [8, 0], [-8, 0], [0, 8], [0, -8]]) S.spot(ROCK - W + 8 + i, FLOOR - 58 + j, [255, 255, 255], Math.sin(q * Math.PI)); }
    if (cue.once('slam', done)) for (let i = 0; i < 90; i++) bits.add(ROCK - W + cue.r() * W, FLOOR - 8 - cue.r() * 58, (cue.r() - 0.7) * 260, -60 - cue.r() * 170, 0.5 + cue.r() * 0.5, i % 3 ? ICE : [[255, 255, 255], CHAT[i % 4][0]], 330, i % 10 === 0 ? 2 : 0); bits.step(S, dt, FLOOR);
  };
}

/** The clips the player knows. start: where a loop is first joined; from and to: the part that repeats. */
const loop = (id, L, make, o = {}) => ({ id, start: L, from: L, to: L * 2, make, ...o }), once = (id, secs, make, o = {}) => ({ id, start: 0, from: null, to: secs, make, ...o });
export const CLIPS = [
  loop('think', THINK, think), once('idea', 1.5, idea, { place: 'think' }), once('cloud', PUFF, cloud, { place: 'think' }), loop('search', SEARCH, search), loop('web', WEB, web, { lift: 2 }), loop('forge', FORGE, forge), loop('magic', MAGIC, magic),
  loop('helpers', HELP, helpers), once('fail', 5.6, fail), { id: 'needs', start: 0, from: ASKED, to: ASKED + ASKING, make: needs }, once('back', BACK, back, { place: 'needs' }),
  ...Array.from({ length: 9 }, (_, i) => once('lights' + (i + 1), i === 8 ? 3.2 : 2.3, lights(i + 1), { place: 'lights' })),
  ...SIZES.map((_, i) => loop('camp' + i, CAMP, camp(i), { place: 'camp', fps: 15 })), ...SIZES.map((_, i) => ({ id: 'hello' + i, start: CAMP, from: null, to: CAMP + HELLO, make: hello(i), place: 'camp', fps: 15 })), ...SIZES.map((_, i) => loop('nap' + i, NAP, camp(i, true), { place: 'camp', fps: 10 })),
  ...SIZES.flatMap((_, i) => [['doze', true, NAP * 2, DOZE], ['wake', false, CAMP * 2, WAKE]].map(([id, asleep, end, secs]) => ({ id: id + i, start: end - secs, from: null, to: end, make: tucking(i, asleep), place: 'camp', fps: 15 }))),
  { id: 'full', start: 0, from: PACK, to: PACK + SHOVE, make: full }, once('brick', 2.4, brick, { place: 'full' }),
  once('run', RUN_SECS, run, { rows: RUN_ROWS }),
];
export { V, thicket, INK };
