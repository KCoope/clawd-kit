// node check.mjs <orange|blue> [stills folder] : the player against the drawings, and a pretend session from start to end.
// Guards two bugs met while building it: a packed frame that unpacks wrong (the scene slowly fills with stray cells),
// and a moment that never plays or never lets go. About ten seconds.
import { NIGHTS, SHARE, WING } from '../../clawd-kit/clawd/hooks/valley/palette.js';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { COAT } from '../../clawd-kit/clawd/hooks/valley/cells.js';
import { Valley } from '../../clawd-kit/clawd/hooks/valley/valley.js';
import { CLIPS } from './scenes/index.js';
import { Scene, paint } from './draw/engine.js';
import { SESSION, START } from './session.js';
import { wear } from './draw/world.js';

const COLOUR = process.argv[2] ?? 'orange';
const NIGHT = NIGHTS[COLOUR];
if (NIGHT === undefined) throw new Error('orange or blue?');
wear(COLOUR);
const FPS = 30;
const WIDE = 78 + WING * 2;
const out = process.argv[3];
let bad = 0;
const say = (ok, text) => {
  if (!ok) bad++;
  console.log((ok ? 'ok   ' : 'FAIL ') + text);
};

// Packed frames unpack to what was drawn, across a loop's seam too. The packer folds rare colour pairs together
// (thin.js), so they may be a shade off here and there, never more.
for (const id of ['think', 'forge', 'brick']) {
  const clip = CLIPS.find(c => c.id === id);
  const reel = new Valley({ colour: COLOUR, clear: true, shades: true, plain: true }).reels.get(id).open();
  const S = new Scene(WIDE, 7, { wing: WING, quiet: true });
  const draw = clip.make();
  const first = Math.round(clip.start * FPS);
  const n = Math.round((clip.to - clip.start) * FPS);
  const W = WIDE * 8;
  const H = 7 * 16;
  const pixels = c => {
    const p = new Uint8Array(W * H * 3);
    paint(
      c,
      WIDE,
      7,
      8,
      16,
      NIGHT,
      (x, y, w, h, q) => {
        for (let v = y; v < y + h; v++)
          for (let u = x; u < x + w; u++) {
            const o = (v * W + u) * 3;
            p[o] = q >> 16;
            p[o + 1] = (q >> 8) & 255;
            p[o + 2] = q & 255;
          }
      },
      () => {},
    );
    return p;
  };
  let off = 0;
  let worst = 0;
  const look = c => {
    const a = pixels(c);
    const b = pixels(reel.cells);
    let sum = 0;
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(a[i] - b[i]);
      sum += d;
      if (d > worst) worst = d;
    }
    off = Math.max(off, sum / a.length);
  };
  for (let f = 0; f < first + n; f++) {
    S.clear();
    draw(S, f / FPS, 1 / FPS);
    if (f < first) continue;
    if ((f - first) % 9 === 0 || f === first + n - 1) {
      S.shade();
      look(S.fit());
    }
    reel.next();
  }
  if (clip.from !== null) for (let i = 0; i < n; i++) reel.next();
  say(
    off < 1.2 && worst <= 85,
    `${id}: ${n} frames unpack as drawn, at most ${off.toFixed(2)} of 255 off on average, ${worst} in one spot`,
  );
}

// His eyes are black, as on the welcome screen. They were a dark brown or navy that came out as the night itself, so he
// looked see-through (2026-12-23).
{
  const v = new Valley({ colour: COLOUR, clear: true, shades: true, plain: true });
  const inkless = [];
  const eyed = cells => {
    for (let i = 0; i < cells.length; i += 3) {
      const [a, b] = [cells[i + 1], cells[i + 2]];
      if ((a === 0 && COAT[COLOUR](b)) || (b === 0 && COAT[COLOUR](a))) return true;
    }
    return false;
  };
  for (const [id, reel] of v.reels) {
    reel.open().rewind();
    let seen = false;
    for (let f = 0; f < reel.clip.n && !seen; f++) {
      seen = eyed(reel.cells);
      reel.next();
    }
    if (!seen) inkless.push(id);
  }
  const figures = Object.keys(v.figures).filter(name => name !== 'sky'); // the moon and the mountains, no Clawd
  for (const name of figures) if (!v.frames(name).frames.some(eyed)) inkless.push(name);
  const of = v.reels.size + figures.length;
  say(
    inkless.length === 0,
    `his eyes are black in ${of - inkless.length} of ${of} scenes and figures${inkless.length ? ', not in ' + inkless.join(' ') : ''}`,
  );
}

// No line grows out of his eyes. A sliver of a cell is always the whole row tall, so an eye that fills only half a row and
// spills a little sideways got a tall black line down one side: shivering at the last of the fire, and after a fall (2026-12-23).
{
  const v = new Valley({ colour: COLOUR, clear: true, shades: true, plain: true });
  const QUADS = [...' ▘▝▀▖▌▞▛▗▚▐▜▄▙▟█'].map(g => g.codePointAt(0));
  const black = (cells, i, side) => {
    const [g, ink, paper] = [cells[i], cells[i + 1], cells[i + 2]];
    const mask = g >= 0x2589 && g <= 0x258f ? 5 : Math.max(0, QUADS.indexOf(g));
    return (side < 0 ? [1, 4] : [2, 8]).every(bit => (mask & bit ? ink : paper) === 0); // that edge, top and bottom
  };
  const lined = {};
  for (const [id, reel] of v.reels) {
    reel.open().rewind();
    for (let f = 0; f < reel.clip.n; f++) {
      const c = reel.cells;
      let line = false;
      for (let i = 0; i < c.length && !line; i += 3) {
        const [g, ink, paper] = [c[i], c[i + 1], c[i + 2]];
        if (g < 0x2589 || g > 0x258f || g === 0x258c) continue;
        if (paper === 0 && COAT[COLOUR](ink)) line = !black(c, i + 3, -1); // the black is on its right: it must go on there
        if (ink === 0 && COAT[COLOUR](paper)) line = !black(c, i - 3, 1);
      }
      if (line) lined[id] = (lined[id] || 0) + 1;
      reel.next();
    }
  }
  const n = Object.values(lined).reduce((a, b) => a + b, 0);
  say(n === 0, `no line beside his eyes${n ? ', but in ' + n + ' frames: ' + JSON.stringify(lined) : ''}`);
}

// Dots are only ever loose specks. A terminal's font bunches the dots of one cell together with a wide gap to the next, so a moon,
// a fish or a mountain drawn in them fell apart on screen while our own pictures, which spaced them evenly, looked fine (2026-12-23).
{
  const v = new Valley({ colour: COLOUR, clear: true, shades: true, plain: true });
  const crowded = new Set();
  const many = c => {
    const n = c - 0x2800;
    return n > 0 && n < 256 && (n & (n - 1)) !== 0;
  };
  for (const [id, reel] of v.reels) {
    reel.open().rewind();
    for (let f = 0; f < reel.clip.n; f++) {
      for (let i = 0; i < reel.cells.length; i += 3)
        if (many(reel.cells[i])) {
          crowded.add(id);
          break;
        }
      reel.next();
    }
  }
  for (const name of Object.keys(v.figures))
    for (const cells of v.frames(name).frames) for (let i = 0; i < cells.length; i += 3) if (many(cells[i])) crowded.add(name);
  say(!crowded.size, 'no shape is made of dots: never two in one cell' + (crowded.size ? ', but in ' + [...crowded].join(', ') : ''));
}

// An empty place is empty: he is not left standing in it (he was, 2026-12-22: two of him on every trip).
{
  const his = COLOUR === 'blue' ? (r, g, b) => b > 200 && g > 160 && b > r * 1.5 : (r, g) => r > 120 && r > g * 1.4;
  const v = new Valley({ colour: COLOUR, clear: true, shades: true, plain: true });
  const left = [];
  let looked = 0;
  for (const [id, reel] of v.reels) {
    const plate = reel.open().plate();
    const at = (reel.clip.rows - 7) * WIDE;
    reel.rewind();
    let same = 0;
    let all = 0;
    for (let r = 2; r < 5; r++)
      for (let c = reel.home - 2; c <= reel.home + 2; c++) {
        const p = (r * WIDE + c) * 3;
        const l = p + at * 3; // only cells in his colour count
        if (
          ![1, 2].some(j => {
            const v = reel.cells[l + j];
            return v < 0x1000000 && his(v >> 16, (v >> 8) & 255, v & 255);
          })
        )
          continue;
        all++;
        if (plate[p] === reel.cells[l] && plate[p + 1] === reel.cells[l + 1] && plate[p + 2] === reel.cells[l + 2]) same++;
      }
    if (all) looked++;
    if (all && same / all > 0.3) left.push(id);
  }
  say(looked > v.reels.size * 0.9, `he is found in ${looked} of ${v.reels.size} scenes, so the next line means something`); // it looked for orange in both colours, and passed on nothing (2026-12-23)
  say(!left.length, 'every empty place is empty' + (left.length ? ', but not ' + left.join(', ') : ''));
}

const SHOWS = {
  0x20: 0,
  0x2588: 1,
  0x2596: 0.25,
  0x2597: 0.25,
  0x2598: 0.25,
  0x259d: 0.25,
  0x2599: 0.75,
  0x259b: 0.75,
  0x259c: 0.75,
  0x259f: 0.75,
  0x2580: 0.5,
  0x2584: 0.5,
  0x258c: 0.5,
  0x2590: 0.5,
  0x259a: 0.5,
  0x259e: 0.5,
};
const lit = (c, i) => {
  const v = [1, 2].map(j => (c[i + j] >= 0x1000000 ? NIGHT : c[i + j]));
  const k = SHARE[c[i]] ?? SHOWS[c[i]] ?? 0.15;
  return [16, 8, 0].map(s => ((v[0] >> s) & 255) * k + ((v[1] >> s) & 255) * (1 - k));
};
const moved = (x, i, y) => {
  const p = lit(x, i);
  const q = lit(y, i);
  return p.some((v, j) => Math.abs(v - q[j]) > 17);
};

// No scene jumps to another in one frame: the biggest change at a direct cut, in cells whose colour visibly moves, by more than one
// step of 17. Real jumps move 278 or more, the cuts below 55 at most; counting any difference at all called unseen shades a jump (2026-12-23).
{
  const v = new Valley({ colour: COLOUR, clear: true, shades: true, plain: true });
  const last = id => {
    const r = v.reels.get(id).open();
    r.rewind();
    while (r.frame < r.clip.n - 1) r.next();
    return r.cells.slice();
  };
  const first = id => {
    const r = v.reels.get(id).open();
    r.rewind();
    return r.cells.slice();
  };
  let worst = 0;
  let where = '';
  for (const [a, b] of [
    ['think', 'idea'],
    ['idea', 'cloud'],
    ['cloud', 'think'],
    ['needs', 'back'],
    ['camp4', 'hello4'],
    ['hello4', 'camp4'],
    ['camp4', 'doze4'],
    ['doze4', 'nap4'],
    ['nap4', 'wake4'],
    ['wake4', 'camp4'],
    ['full', 'brick'],
  ]) {
    const x = last(a);
    const y = first(b);
    let n = 0;
    for (let r = 0; r < 7; r++)
      for (let c = WING; c < WING + 78; c++) {
        const i = (r * WIDE + c) * 3;
        if (moved(x, i, y)) n++;
      }
    if (n > worst) {
      worst = n;
      where = a + ' to ' + b;
    }
  }
  say(worst <= 120, `no scene jumps to another: at most ${worst} cells visibly change at once (${where})`);
}

const play = (v, list, secs, each) => {
  let i = 0;
  const seen = [];
  for (let f = 0; f < secs * FPS; f++) {
    while (i < list.length && f / FPS >= list[i][0]) {
      list[i][1]?.(v);
      i++;
    }
    v.step(1 / FPS);
    const id = v.trip ? '>' : v.reel.clip.id;
    if (seen[seen.length - 1]?.[1] !== id) seen.push([+(f / FPS).toFixed(1), id]);
    each?.(v, f);
  }
  return seen;
};
const names = seen =>
  seen
    .filter(s => !/^(>|back|cloud|doze|wake)/.test(s[1]))
    .map(s => s[1])
    .join(' ');
const v = new Valley({ colour: COLOUR, ...START, clear: true, shades: true, plain: true });
const shots = [];
const total = SESSION[SESSION.length - 1][0];
let pairs = 0;
let tallest = 0;
const SLOW = 60;
let slow = 0;
const unlit = new Set();
const seen = play(v, SESSION, total, (p, f) => {
  if (p.trip && !(COAT[COLOUR](p.trip.lit) && COAT[COLOUR](p.trip.glow))) unlit.add(p.trip.id);
  const t0 = performance.now();
  const cpu = process.cpuUsage();
  const c = p.draw();
  const took = performance.now() - t0;
  // over the line, what counts is the processor time: a busy computer once kept a 7 ms frame waiting for 161 (2026-12-23)
  const used = process.cpuUsage(cpu);
  slow = Math.max(slow, took < SLOW ? took : Math.min(took, (used.user + used.system) / 1000));
  tallest = Math.max(tallest, p.rows);
  if (c.length !== p.columns * p.rows * 3) bad++;
  if (f % 5 === 0) {
    const s = new Set();
    for (let i = 0; i < c.length; i += 3) s.add(c[i + 1] * 33554432 + c[i + 2]);
    pairs = Math.max(pairs, s.size);
  }
  if (out && f % 15 === 0) shots.push([p.rows, Uint32Array.from(c)]);
});
console.log('     ' + seen.map(s => s.join(' ')).join(', '));
// The blue one ran through every scene in plain colours, since only orange was looked for (2026-12-23).
say(!unlit.size, `he carries each scene's light on him as he leaves and arrives${unlit.size ? ', not to ' + [...unlit].join(' ') : ''}`);
say(
  names(seen) === 'camp4 think idea search web helpers magic forge fail needs forge lights9 run camp4',
  'the session plays every moment in order: ' + names(seen),
);
say(seen.filter(s => s[1] === 'fail').length === 1, 'a stumble cut short by a question does not play again');
say(tallest === 24 && v.rows === 7, `the big run opens to ${tallest} rows and closes to ${v.rows}`);
{
  // with 17 rows, what fullscreen mode gives in a 44-row window, he stays in the picture from the peak to the landing (2026-12-22)
  const p = new Valley({ colour: COLOUR, bulbs: 8, maxRows: 17, clear: true, shades: true, plain: true });
  p.cut('run');
  p.queue = ['run'];
  let lost = 0;
  let tall = 0;
  for (let f = 0; f < 300 && p.reel.clip.id === 'run'; f++) {
    p.step(1 / FPS);
    if (p.reel.clip.id !== 'run') break;
    tall = Math.max(tall, p.rows);
    if (p.rows < 17) continue;
    const c = p.draw();
    let seen = 0;
    for (let i = 0; i < 17 * 78; i++)
      for (const j of [1, 2]) {
        const q = c[i * 3 + j];
        const R = q >> 16;
        const G = (q >> 8) & 255;
        const B = q & 255;
        if (q < 0x1000000 && R > 130 && R > G * 1.4 && R > B * 1.4) seen++;
      }
    if (seen < 3) lost++;
  }
  if (COLOUR === 'blue')
    say(tall === 17, 'with 17 rows the big run opens to 17'); // the same drawing as orange's, but he can't be told from the mountain by colour
  else say(tall === 17 && lost === 0, `with 17 rows the big run opens to ${tall}, and he is out of the picture for ${lost} frames`);
}
{
  // Claude Code holds 1,024 colour pairs for about a second each; the big run once passed 2,000 and he turned red (2026-12-22)
  const pairsOf = c => {
    const u = new Set();
    for (let i = 0; i < c.length; i += 3) u.add(c[i + 1] * 2 ** 25 + c[i + 2]);
    return u;
  };
  let top = 0;
  let where = '';
  const note = (list, gap, name) => {
    const w = Math.round(1 / gap);
    for (let i = 0; i < Math.max(1, list.length - w + 1); i += 3) {
      const u = new Set();
      for (const s of list.slice(i, i + w)) for (const p of s) u.add(p);
      if (u.size > top) {
        top = u.size;
        where = name;
      }
    }
  };
  for (const look of [{ clear: true, shades: true, plain: true }, {}])
    for (const { id } of CLIPS) {
      const p = new Valley({ colour: COLOUR, bulbs: 8, maxRows: 24, columns: WIDE, ...look });
      const list = [];
      p.cut(id);
      if (id === 'run') p.queue = ['run'];
      const gap = p.delay() / 1000;
      for (let t = 0; t < 9 && p.reel.clip.id === id && !p.trip; t += gap) {
        p.since = p.now;
        p.step(gap);
        list.push(pairsOf(p.draw()));
      }
      note(list, gap, id);
    }
  const T = ['think', 'search', 'web', 'forge', 'magic', 'helpers', 'needs', 'camp4', 'lights9'];
  for (const a of T)
    for (const b of T)
      if (a !== b) {
        const p = new Valley({ colour: COLOUR, columns: WIDE, clear: true, shades: true, plain: true });
        const list = [];
        p.cut(a);
        p.go(b);
        while (p.trip) {
          p.step(1 / FPS);
          list.push(pairsOf(p.draw()));
        }
        note(list, 1 / FPS, a + ' to ' + b);
      }
  say(top <= 900, `at most ${top} colour pairs in any one second (${where})`);
}
// Real sessions never bring a mod the classic after-events, and trying leaves Claude a note about a skipped hook; the tests raised them by hand and passed (2026-12-22)
say(
  !/on\('(classic\.|session\.compact')|door: 'compaction'/.test(
    readFileSync(new URL('../../clawd-kit/clawd/hooks/register.tsx', import.meta.url), 'utf8'),
  ),
  'the mod listens to nothing that never arrives',
);
say(pairs <= 1024, `at most ${pairs} colour pairs on screen`);
say(slow < SLOW, `slowest frame here ${slow.toFixed(1)} ms`);

const run = (o, list, secs) => {
  const p = new Valley({ colour: COLOUR, ...o });
  return [names(play(p, list, secs)), p];
};
const job = [
  [
    1,
    p => {
      p.turnStart();
      p.toolStart('Edit');
    },
  ],
  [
    8,
    p => {
      p.toolEnd();
      p.turnEnd({});
    },
  ],
];
say(
  run({ bulbs: 8, maxRows: 13 }, job, 20)[0] === 'camp4 forge lights9 camp4',
  'too short a window: the ninth bulb still lights, the big run is skipped',
);
say(
  run({ bulbs: 8 }, [...job, [15, p => p.typed()]], 20)[0] === 'camp4 forge lights9 run camp4' &&
    run({ bulbs: 8 }, [...job, [15, p => p.typed()]], 16)[1].rows === 7,
  'typing during the big run closes it at once',
);
say(
  run({ bulbs: 8, maxRows: 13 }, job, 20)[1].bulbs === 0 &&
    run({ bulbs: 8 }, job, 30)[1].bulbs === 0 &&
    run({ bulbs: 8 }, [...job, [11, p => p.turnStart()]], 20)[1].bulbs === 9,
  'the string goes dark once the big run has played or has no room, not when it is cut off',
);
say(
  run({ bulbs: 3 }, [[1, p => p.runNow()]], 20)[0] === 'camp4 run camp4' && run({ bulbs: 3 }, [[1, p => p.runNow()]], 20)[1].bulbs === 3,
  'the big run plays when it is asked for, and the count stays where it was',
);
say(
  run(
    {},
    [...job, [2.5, p => p.wait(true)]].sort((a, b) => a[0] - b[0]),
    7,
  )[0] === 'camp4 forge needs',
  'a question interrupts whatever is on',
);
say(
  run(
    {},
    [
      [1, p => p.turnStart()],
      [3, p => p.turnEnd({ asks: true })],
    ],
    100,
  )[0] === 'camp4 think needs camp4',
  'a turn that ends on a question waves for a while, then goes back to the fire',
);
say(
  run(
    {},
    [
      [1, p => p.turnStart()],
      [3, p => p.turnEnd({})],
    ],
    12,
  )[1].bulbs === 0,
  'an answer that used no tools lights nothing',
);
say(
  run(
    { left: 50 },
    [
      [2, p => p.press()],
      [190, p => p.usage(5)],
      [200, p => p.typed()],
    ],
    210,
  )[0] === 'camp2 hello2 camp2 nap2 nap0 camp0',
  'a press makes him jump, three quiet minutes put him to sleep, typing wakes him, and the fire follows the usage',
);
say(
  run(
    {},
    [
      [1, p => p.pack(true)],
      [9, p => p.packed()],
    ],
    20,
  )[0] === 'camp4 full brick camp4',
  'compacting packs the chat into a brick',
);
say(
  run(
    {},
    [
      [1, p => p.pack(true)],
      [9, p => p.pack(false)],
    ],
    20,
  )[0] === 'camp4 full camp4',
  'a compaction that is stopped makes no brick',
);
{
  // he may stop shoving at one frame of the loop only, and a slow window steps over most frames: he shoved on for 8 to 20 seconds (2026-12-23)
  let worst = 0;
  for (const beat of [0.066, 0.132])
    for (let from = 0; from < 12; from++) {
      const p = new Valley({ colour: COLOUR });
      p.pack(true);
      p.cut('full');
      for (let t = 0; t < 8 + from * 0.21; t += beat) p.step(beat);
      p.packed();
      let t = 0;
      while (p.reel.clip.id === 'full' && t < 30) {
        p.step(beat);
        t += beat;
      }
      worst = Math.max(worst, t);
    }
  say(worst < 3, `after compacting he stops shoving within ${worst.toFixed(1)} seconds, in a window you are not in too`);
}
{
  // the last helper home was dropped as he turned away (2026-12-23)
  const p = new Valley({ colour: COLOUR });
  p.turnStart();
  p.helperOut();
  for (let t = 0; t < 12; t += 1 / FPS) p.step(1 / FPS);
  p.helperBack();
  let home = 0;
  for (let t = 0; t < 4; t += 1 / FPS) {
    p.step(1 / FPS);
    if (p.reel.clip.id === 'helpers') home = Math.max(home, ...p.minis.filter(m => !m.out).map(m => m.t ?? 0));
  }
  say(home > 2, `he waits until the last helper has walked home (${home.toFixed(1)} of 2.3 seconds seen)`);
}
say(
  [40, 60, 78, 120, 212, 300, 500].every(columns => {
    const p = new Valley({ colour: COLOUR, columns });
    p.turnStart();
    p.toolStart('Read');
    for (let i = 0; i < 90; i++) {
      p.step(1 / FPS);
      if (p.draw().length !== columns * 21) return false;
    }
    return p.heroColumn() >= 0 && p.heroColumn() < columns;
  }),
  'windows from 40 to 500 columns draw, with him in view',
);
// The ground reaches both edges in the widest window it is packed for (it began at the 78-column stage, so a wide window had none on the left, 2026-12-22).
{
  const short = [];
  for (const c of CLIPS.filter(c => c.id !== 'run')) {
    const p = new Valley({ colour: COLOUR, columns: WIDE, clear: true, shades: true, plain: true });
    p.cut(c.id);
    const o = p.draw();
    for (let x = 0; x < WIDE; x++)
      if (o[(6 * WIDE + x) * 3 + 2] === 0x1000000 && o[(6 * WIDE + x) * 3] === 0x20) {
        short.push(c.id);
        break;
      }
  }
  say(!short.length, 'the ground reaches both edges of a wide window' + (short.length ? ', but not in ' + short.join(', ') : ''));
}

if (out) {
  // the session as stills, strips only
  mkdirSync(out, { recursive: true });
  const w = 8;
  const h = 16;
  const W = 624;
  const H = 112;
  const list = shots.filter(s => s[0] === 7);
  const buf = Buffer.alloc(W * H * 3 * list.length);
  list.forEach(([, c], k) => {
    const put = (x, y, pw, ph, col) => {
      for (let j = y; j < y + ph; j++)
        for (let i = x; i < x + pw; i++) {
          const n = (k * W * H + j * W + i) * 3;
          buf[n] = col >> 16;
          buf[n + 1] = (col >> 8) & 255;
          buf[n + 2] = col & 255;
        }
    };
    paint(c, 78, 7, w, h, NIGHT, put, (x, y, a, b, s, col) => put(x + 1, y + 5, 6, 6, col));
  });
  writeFileSync(`${out}/session.rgb`, buf);
  writeFileSync(`${out}/session.json`, JSON.stringify({ W, H, N: list.length }));
}
process.exitCode = bad ? 1 : 0;
