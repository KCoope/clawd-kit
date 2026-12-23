// Plays one state of the valley with the mod's own player and writes its frames to stdout for tools/make-pictures.py:
//   node tools/valley/record.mjs <state> <orange|blue>      or --list
// One line of JSON (size, palette, milliseconds a frame, letters), then every frame as one palette byte a pixel.
import { NIGHTS } from '../../clawd-kit/clawd/hooks/valley/palette.js';
import { Valley } from '../../clawd-kit/clawd/hooks/valley/valley.js';
import { paint } from './draw/engine.js';

const COLOUR = process.argv[3] ?? 'orange';
const COLUMNS = 78;
const NIGHT = NIGHTS[COLOUR];
const W = 12;
const H = 24; // a cell; the README shows the states two to a row, so this is twice the size on the page
const later = (v, seconds) => {
  v.now += seconds;
};

// Each state: its length in seconds, frames a second, how it starts, and what happens on the way. The big run skips the
// moment the band takes to open, so its picture never starts on an empty sky.
const STATES = {
  thinking: {
    secs: 8.2,
    fps: 15,
    start: v => {
      v.turnStart();
      v.cut('think');
    },
    at: { 6.4: v => v.toolStart('Read') },
  }, // a long think ends in an idea
  searching: {
    secs: 8,
    fps: 15,
    start: v => {
      v.turnStart();
      v.toolStart('Grep');
      v.cut('search');
    },
  },
  web: {
    secs: 7.6,
    fps: 15,
    start: v => {
      v.turnStart();
      v.toolStart('WebFetch');
      v.cut('web');
    },
  },
  building: {
    secs: 4.2,
    fps: 15,
    start: v => {
      v.turnStart();
      v.toolStart('Edit');
      v.cut('forge');
    },
  },
  'new-file': {
    secs: 6.6,
    fps: 15,
    start: v => {
      v.turnStart();
      v.toolStart('Write');
      v.cut('magic');
    },
  },
  helpers: {
    secs: 9.6,
    fps: 15,
    start: v => {
      v.turnStart();
      for (let i = 0; i < 3; i++) v.helperOut();
      v.cut('helpers');
    },
    at: { 4.4: v => v.helperBack(), 5.6: v => v.helperBack() },
  },
  failed: {
    secs: 5.5,
    fps: 15,
    start: v => {
      v.turnStart();
      v.cut('fail');
    },
  },
  'needs-you': {
    secs: 13.8,
    fps: 15,
    start: v => {
      v.wait(true);
      v.cut('needs');
    },
  },
  done: {
    secs: 7.7,
    fps: 15,
    start: v => {
      v.queue = ['lights7', 'lights8', 'lights9'];
      v.cut('lights7');
    },
  },
  resting: {
    secs: 15,
    fps: 7.5,
    start: v => {
      v.usage(95);
      v.cut('camp4');
    },
    at: { 5: v => v.usage(50), 10: v => v.usage(5) },
  },
  napping: {
    secs: 11,
    fps: 10,
    start: v => {
      v.usage(70);
      v.cut('camp3');
    },
    at: { 1.2: v => later(v, 181), 9: v => v.typed() },
  },
  compacting: {
    secs: 9.6,
    fps: 15,
    start: v => {
      v.turnStart();
      v.pack(true);
      v.cut('full');
    },
    at: { 6: v => v.packed() },
  },
  clicked: {
    secs: 2.6,
    fps: 20,
    start: v => {
      v.usage(95);
      v.cut('camp4');
    },
    at: { 0.4: v => v.press() },
  },
  'big-run': {
    skip: 1.3,
    secs: 7.3,
    fps: 15,
    start: v => {
      v.queue = ['run'];
      v.cut('run');
    },
  },
};

const name = process.argv[2];
if (name === '--list') {
  console.log(Object.keys(STATES).join('\n'));
  process.exit(0);
}
const state = STATES[name];
if (!state) {
  console.error(`record: no state called ${name}`);
  process.exit(1);
}

const v = new Valley({ colour: COLOUR, columns: COLUMNS, maxRows: 24, clear: true, left: 95 });
state.start(v);
const events = Object.entries(state.at ?? {})
  .map(([t, fn]) => [Number(t), fn])
  .sort((a, b) => a[0] - b[0]);
const shots = [];
const count = Math.round(state.secs * state.fps);
const TICK = 1 / 60;
let t = 0;
for (let f = 0; f < count; f++) {
  while (t < (state.skip ?? 0) + f / state.fps - 1e-9) {
    while (events.length && events[0][0] <= t) events.shift()[1](v);
    v.step(TICK);
    t += TICK;
  }
  if (v.trip && name !== 'clicked') break; // the state is over: he is off to the next one
  shots.push({ rows: v.rows, cells: v.draw().slice() });
}

// One palette for the whole picture; past 255 colours the rarest go to their nearest.
const seen = new Map([[NIGHT, 1e9]]);
const real = c => (c > 0xffffff ? NIGHT : c);
for (const { cells } of shots)
  for (let i = 0; i < cells.length; i += 3)
    for (const j of [1, 2]) {
      const c = real(cells[i + j]);
      seen.set(c, (seen.get(c) || 0) + 1);
    }
const palette = [...seen].sort((a, b) => b[1] - a[1]).map(([c]) => c);
const kept = palette.slice(0, 255);
const index = new Map(kept.map((c, i) => [c, i]));
const far = (a, b) => 2 * ((a >> 16) - (b >> 16)) ** 2 + 4 * (((a >> 8) & 255) - ((b >> 8) & 255)) ** 2 + 3 * ((a & 255) - (b & 255)) ** 2;
for (const c of palette.slice(255))
  index.set(
    c,
    kept.reduce((best, k, i) => (far(k, c) < far(kept[best], c) ? i : best), 0),
  );

const rows = Math.max(...shots.map(s => s.rows));
const width = COLUMNS * W;
const height = rows * H;
const letters = [];
const frames = [];
for (const { rows: tall, cells } of shots) {
  const img = Buffer.alloc(width * height, index.get(NIGHT));
  const down = (rows - tall) * H;
  const words = []; // the band grows upwards
  paint(
    cells,
    COLUMNS,
    tall,
    W,
    H,
    NIGHT,
    (x, y, w, h, c) => {
      const k = index.get(c);
      for (let r = y + down; r < y + down + h; r++) img.fill(k, r * width + x, r * width + x + w);
    },
    (x, y, w, h, s, c) => words.push([x + w / 2, y + down + h / 2, s, index.get(c)]),
  );
  letters.push(words);
  frames.push(img);
}
const ms = shots.map((_, i) => Math.round(((i + 1) * 100) / state.fps) * 10 - Math.round((i * 100) / state.fps) * 10);
process.stdout.write(JSON.stringify({ width, height, palette: kept, colours: palette.length, ms, letters }) + '\n');
for (const f of frames) if (!process.stdout.write(f)) await new Promise(ok => process.stdout.once('drain', ok));
