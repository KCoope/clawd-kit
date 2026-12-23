// Draws every clip once in each colour and packs the frames into modules the mod can play: node bake.mjs [clip ids] [orange] [blue]
// A mod's sandbox draws these scenes about 20 times slower than Node (60 to 110 ms a frame, measured 2026-12-22),
// so nothing is drawn there: it only plays. Snow, stars and the helpers are laid over by the player.
// Fails when a loop doesn't join (a jump at the seam), a frame needs more than 1,024 colour pairs, or a file passes 1 MiB.
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { constants, setPriority } from 'node:os';
import { CLIPS, PACKS } from './scenes/index.js';
import { DEFAULT, Scene } from './draw/engine.js';
import { thin } from './thin.js';
import { flat, isShade, NIGHT, WING } from '../../clawd-kit/clawd/hooks/valley/palette.js';
import { clawd, halo, sky, wear } from './draw/world.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLIPS_IN = join(HERE, '../../clawd-kit/clawd/hooks/valley/clips');
const VIEW = 78;
const COLS = VIEW + WING * 2;
const FPS = 30;

/** Bytes, numbers seven bits at a time. */
class Pack {
  constructor() {
    this.a = [];
  }
  n(v) {
    while (v > 127) {
      this.a.push((v & 127) | 128);
      v >>>= 7;
    }
    this.a.push(v);
  }
  text() {
    return Buffer.from(this.a).toString('base64');
  }
}
const key = (c, i) => c[i] + ',' + c[i + 1] + ',' + c[i + 2];
const BLANK = 0x20 + ',' + DEFAULT + ',' + DEFAULT;

function shoot(clip) {
  // every frame as keys, the hero's column, and the place without him
  const rows = clip.rows || 7;
  const S = new Scene(COLS, rows, { wing: WING, quiet: true });
  const draw = clip.make();
  const first = Math.round(clip.start * FPS);
  const last = Math.round(clip.to * FPS);
  const every = FPS / (clip.fps || FPS);
  const frames = [];
  let pairs = 0;
  let seam = null;
  for (let f = 0; f <= last; f++) {
    S.clear();
    draw(S, f / FPS, 1 / FPS);
    if (f < first || (f - first) % every) continue;
    if (f === last && clip.from === null) break;
    S.shade();
    const c = S.fit();
    const keys = Array.from({ length: COLS * rows }, (_, i) => key(c, i * 3));
    const used = new Set(keys.map(k => k.slice(k.indexOf(','))));
    pairs = Math.max(pairs, used.size);
    for (let i = 0; i < c.length; i += 3) if (c[i] < 0x20 || c[i] > 0xffff) throw new Error(`${clip.id}: a character a cell can't hold`);
    if (f === last) seam = keys;
    else frames.push({ keys, hero: Math.round(S.heroX / 8) });
  }
  // the empty place is drawn from the clip's beginning, so its fires are lit
  const P = new Scene(COLS, rows, { wing: WING, quiet: true });
  const again = clip.make();
  for (let f = 0; f <= first; f++) {
    P.clear();
    P.hero = false;
    P.sky = 0;
    again(P, f / FPS, 1 / FPS);
  }
  P.shade();
  const p = P.fit();
  // lit air, not something solid, is marked so the sky shows through it: upper half's light, then the lower half's
  for (let i = 0; i < P.used.length; i++) {
    const o = i * 3;
    const cp = p[o];
    if (P.used[i] || (cp === 0x20 && p[o + 2] === DEFAULT)) continue;
    if (isShade(cp)) {
      p[o + 1] = p[o + 2] = flat(cp, p[o + 1], p[o + 2]);
      p[o] = 0x2800;
    } else if (cp === 0x20 || cp === 0x2580) p[o] = 0x2800;
    else if (cp === 0x2584) {
      p[o] = 0x2800;
      [p[o + 1], p[o + 2]] = [p[o + 2], p[o + 1]];
    }
  }
  const plate = Array.from({ length: COLS * rows }, (_, i) => key(p, i * 3));
  return { rows, frames, seam, plate, pairs, loop: clip.from === null ? -1 : Math.round(((clip.from - clip.start) * FPS) / every) };
}
const runs = (from, to) => {
  const a = [];
  let at = 0;
  for (let i = 0; i < to.length;) {
    if (from[i] === to[i]) {
      i++;
      continue;
    }
    let j = i;
    while (j < to.length && (from[j] !== to[j] || (j + 1 < to.length && from[j + 1] !== to[j + 1]))) j++;
    a.push([i - at, i, j]);
    at = j;
    i = j;
  }
  return a;
};

/** A cell whose colours move by one shade waits until it has stood still for `wait` frames: glows drift, they don't flicker. */
function steady(frames, wait) {
  const near = (a, b) =>
    a === b || (a < DEFAULT && b < DEFAULT && [16, 8, 0].every(s => Math.abs(((a >> s) & 255) - ((b >> s) & 255)) <= 17));
  const one = (g, a, b) => (g === 0x20 ? (b === DEFAULT ? NIGHT : b) : isShade(g) ? flat(g, a, b) : -1);
  const since = new Int32Array(frames[0].keys.length).fill(-wait);
  const small = new Map();
  const slight = (p, q) => {
    const id = p + '>' + q;
    let is = small.get(id);
    if (is === undefined) {
      const [g, a, b] = p.split(',').map(Number);
      const [h, c, d] = q.split(',').map(Number);
      const x = one(g, a, b);
      const y = one(h, c, d);
      small.set(id, (is = x >= 0 && y >= 0 ? near(x, y) : g === h && near(a, c) && near(b, d)));
    }
    return is;
  };
  for (let f = 1; f < frames.length; f++) {
    const last = frames[f - 1].keys;
    const keys = frames[f].keys;
    for (let i = 0; i < keys.length; i++) {
      if (keys[i] === last[i]) continue;
      if (f - since[i] < wait && slight(last[i], keys[i])) keys[i] = last[i];
      else since[i] = f;
    }
  }
}

function pack(clip) {
  const shot = shoot(clip);
  const { rows, frames, pairs, loop } = shot;
  const slim = thin([shot.plate, shot.seam || [], ...frames.map(f => f.keys)], rows > 7 ? 700 : 550);
  const plate = slim.lists[0];
  const seam = shot.seam && slim.lists[1];
  frames.forEach((f, i) => {
    f.keys = [...slim.lists[i + 2]];
  });
  const jump = seam ? seam.filter((k, i) => k !== frames[loop].keys[i]).length : 0;
  steady(frames, Math.round((clip.fps || FPS) * 0.5));
  const blank = plate.map(() => BLANK);
  const count = new Map([[BLANK, 1e9]]);
  const steps = [];
  let prev = blank;
  for (const f of frames) {
    steps.push([f.hero, runs(prev, f.keys), f.keys]);
    prev = f.keys;
  }
  if (loop >= 0) steps.push([frames[loop].hero, runs(prev, frames[loop].keys), frames[loop].keys]);
  for (const [, list, keys] of steps)
    for (const [, a, b] of list) for (let i = a; i < b; i++) count.set(keys[i], (count.get(keys[i]) || 0) + 1);
  for (const k of plate) count.set(k, (count.get(k) || 0) + 1);
  const dict = [...count].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const id = new Map(dict.map((k, i) => [k, i]));
  const D = new Pack();
  const P = new Pack();
  const C = new Pack();
  const K = new Pack();
  const hues = new Map();
  const hue = c => {
    if (!hues.has(c)) {
      hues.set(c, hues.size);
      for (const b of [c >>> 24, (c >> 16) & 255, (c >> 8) & 255, c & 255]) C.a.push(b);
    }
    return hues.get(c);
  };
  for (const k of dict) {
    const [cp, fg, bg] = k.split(',').map(Number);
    K.n(cp);
    K.n(hue(fg));
    K.n(hue(bg));
  }
  for (const [hero, list, keys] of steps) {
    D.n(hero);
    D.n(list.length);
    for (const [skip, a, b] of list) {
      D.n(skip);
      D.n(b - a);
      for (let i = a; i < b; i++) D.n(id.get(keys[i]));
    }
  }
  for (let i = 0; i < plate.length;) {
    let j = i;
    while (j < plate.length && plate[j] === plate[i]) j++;
    P.n(j - i);
    P.n(id.get(plate[i]));
    i = j;
  }
  const heroes = frames.map(f => f.hero - WING);
  const changes = steps.slice(1).reduce((a, [, l]) => a + l.reduce((b, [, i, j]) => b + j - i, 0), 0) / Math.max(1, steps.length - 1);
  return {
    out: {
      id: clip.id,
      place: clip.place || clip.id,
      lift: clip.lift || 0,
      rows,
      fps: clip.fps || FPS,
      n: frames.length,
      loop,
      focus: Math.round((Math.min(...heroes) + Math.max(...heroes)) / 2),
      kinds: dict.length,
      hues: C.text(),
      dict: K.text(),
      data: D.text(),
      plate: P.text(),
    },
    jump,
    pairs,
    changes: Math.round(changes),
    dictSize: dict.length,
  };
}

/** Small figures laid over a scene, cell by cell; blank cells let it through. */
function sprites() {
  const shot = (cols, rows, fn) => {
    const S = new Scene(cols, rows, { quiet: true });
    S.clear();
    fn(S);
    S.shade();
    return [...S.fit()];
  };
  const list = {};
  list.run = {
    cols: 14,
    rows: 6,
    at: 7,
    frames: Array.from({ length: 8 }, (_, i) =>
      shot(14, 6, S => {
        S.quieten = () => {};
        clawd(S, { x: 56, y: 96 - (i % 4 === 1 || i % 4 === 2 ? 8 : 0), legs: i / 2, turn: 1, armL: 0.25, armR: 0.25, eyes: 'open' });
      }),
    ),
  };
  PACKS.forEach((c, k) => {
    for (const home of [false, true])
      list[(home ? 'home' : 'out') + k] = {
        cols: 10,
        rows: 5,
        at: 5,
        frames: Array.from({ length: 4 }, (_, i) =>
          shot(10, 5, S => {
            const y = 80;
            clawd(S, { x: 40, y, sc: 0.5, mini: true, legs: i, turn: home ? -1 : 1, armL: home ? 0.7 : 0, armR: home ? 0.7 : 0 });
            const T = { x: 40, y, sx: 1, sy: 1, snap: true };
            if (home) {
              halo(S, 40, y - 42, 24, c, 0.8, 0);
              S.rect(T, -12, -48, 24, 16, c, 1);
              S.rect(T, -4, -48, 8, 16, [255, 250, 232], 1);
            } else {
              S.rect(T, -28, -32, 12, 16, c, 1);
              S.rect(T, 20, -24, 4, 8, [255, 246, 214], 1);
              halo(S, 62, y - 18, 16, [255, 230, 170], 0.7, 0);
            }
          }),
        ),
      };
  });
  // his shadow and other near-black round his feet would sit as dark specks on lit ground: let the ground through.
  // His eyes are the only true black, and a helper's are down there too.
  for (const s of Object.values(list))
    for (const f of s.frames)
      for (let i = (s.rows - 2) * s.cols * 3; i < f.length; i += 3)
        for (const j of [1, 2]) {
          const v = f[i + j];
          if (v > 0 && v < DEFAULT && (v >> 16) + ((v >> 8) & 255) + (v & 255) < 150) f[i + j] = DEFAULT;
        }
  const S = new Scene(COLS, 7, { wing: WING, quiet: true });
  S.clear();
  sky(S, 0, 0, { rise: 0.82, dim: 0.92 });
  S.shade();
  list.sky = { cols: COLS, rows: 7, at: 0, frames: [[...S.fit()]] };
  list.sky.land = Buffer.from(S.used).toString('base64');
  return list; // land: which cells are the moon and the mountains
}

if (isMainThread) setPriority(constants.priority.PRIORITY_BELOW_NORMAL); // two threads, low priority: this once spun up someone's fans
const COLOURS = ['orange', 'blue'];
const words = process.argv.slice(2);
const only = words.filter(a => !COLOURS.includes(a));
const wanted = words.some(a => COLOURS.includes(a)) ? COLOURS.filter(c => words.includes(c)) : COLOURS;
if (!isMainThread) {
  wear(workerData.colour);
  for (const id of workerData.ids) parentPort.postMessage(pack(CLIPS.find(c => c.id === id)));
} else
  for (const colour of wanted) {
    wear(colour);
    const OUT = join(CLIPS_IN, colour);
    const ids = CLIPS.map(c => c.id).filter(id => !only.length || only.includes(id));
    const cost = id => (id === 'run' ? 99 : id === 'search' ? 9 : id === 'needs' ? 7 : 3);
    const lanes = Array.from({ length: 2 }, () => ({ ids: [], w: 0 }));
    for (const id of [...ids].sort((a, b) => cost(b) - cost(a))) {
      const l = lanes.reduce((a, b) => (b.w < a.w ? b : a));
      l.ids.push(id);
      l.w += cost(id);
    }
    const done = {};
    let bad = 0;
    await Promise.all(
      lanes
        .filter(l => l.ids.length)
        .map(
          l =>
            new Promise((ok, no) => {
              const w = new Worker(fileURLToPath(import.meta.url), { workerData: { ids: l.ids, colour } });
              w.on('message', m => {
                done[m.out.id] = m;
              });
              w.on('error', no);
              w.on('exit', ok);
            }),
        ),
    );
    mkdirSync(OUT, { recursive: true });
    let total = 0;
    if (!only.length) for (const f of readdirSync(OUT)) rmSync(join(OUT, f));
    const file = id => (id === 'lights9' ? 'ninth' : id.replace(/\d+$/, ''));
    const names = [...new Set(CLIPS.map(c => file(c.id)))];
    const groups = {};
    for (const id of ids) (groups[file(id)] ??= []).push(id);
    for (const [name, list] of Object.entries(groups)) {
      const text = `// Packed frames, made by tools/valley/bake.mjs. Don't edit: change the art there and bake again.\nexport default ${JSON.stringify(list.map(id => done[id].out))}\n`;
      writeFileSync(join(OUT, name + '.js'), text);
      total += text.length;
      if (text.length > 1048576) {
        bad++;
        console.log(`  ${name}.js is ${(text.length / 1048576).toFixed(2)} MiB, over the 1 MiB a file may be`);
      }
      for (const id of list) {
        const d = done[id];
        const flag = d.jump > 12 || d.pairs > 1024;
        if (flag) bad++;
        console.log(
          `${flag ? 'BAD ' : 'ok  '}${id.padEnd(9)}${String(d.out.n).padStart(4)} frames, ${String(d.changes).padStart(5)} cells change, ${String(d.pairs).padStart(4)} pairs, ${String(d.dictSize).padStart(5)} kinds, ${String(Math.round((d.out.data.length + d.out.dict.length + d.out.hues.length + d.out.plate.length) / 1024)).padStart(5)} KB${d.out.loop >= 0 ? `, seam ${d.jump}` : ''}`,
        );
      }
    }
    if (!only.length || only.includes('sprites')) {
      const text = `// Small figures and the sky, made by tools/valley/bake.mjs.\nexport default ${JSON.stringify(Object.fromEntries(Object.entries(sprites()).map(([k, s]) => [k, { cols: s.cols, rows: s.rows, at: s.at, land: s.land, frames: s.frames.map(f => Buffer.from(new Uint32Array(f).buffer).toString('base64')) }])))}\n`;
      writeFileSync(join(OUT, 'sprites.js'), text);
      total += text.length;
    }
    writeFileSync(
      join(OUT, 'index.js'),
      `// Made by tools/valley/bake.mjs.\n${names.map(n => `import ${n} from './${n}.js'`).join('\n')}\nimport sprites from './sprites.js'\nexport const clips = [${names.map(n => '...' + n).join(', ')}]\nexport { sprites }\n`,
    );
    console.log(`${colour}: ${ids.length} clips, ${(total / 1048576).toFixed(2)} MiB`);
    if (bad) process.exitCode = 1;
  }
