// Fewer colour pairs for the same picture. Claude Code keeps 1,024 pairs of ink and paper and frees old ones about once
// a second, so a scene that passes through more than that in a second gets the nearest pair still held: at the end of the
// big run he turned red (2026-12-22, measured in a real session: 757 new pairs a second came out right, 1,250 did not).
// The rarest pair is folded into its nearest neighbour until `keep` are left, so what covers most of the picture stays exact.
import { DEFAULT } from './draw/engine.js';

const TURN = new Set([
  0x2580, 0x2584, 0x258c, 0x2590, 0x2596, 0x2597, 0x2598, 0x2599, 0x259a, 0x259b, 0x259c, 0x259d, 0x259e, 0x259f, 0x2800,
]); // blocks that can be written either way round; 0x2800 is lit air
const QUARTERS = {
  0x2580: 2,
  0x2584: 2,
  0x258c: 2,
  0x2590: 2,
  0x2596: 1,
  0x2597: 1,
  0x2598: 1,
  0x2599: 3,
  0x259a: 2,
  0x259b: 3,
  0x259c: 3,
  0x259d: 1,
  0x259e: 2,
  0x259f: 3,
  0x2591: 1,
  0x2592: 1.48,
  0x2593: 2.48,
  0x2800: 2,
};
const bits = n => {
  let c = 0;
  for (; n; n &= n - 1) c++;
  return c;
};
/** How much of the cell its ink covers. */
const cover = cp =>
  cp === 0x20
    ? 0
    : QUARTERS[cp]
      ? QUARTERS[cp] / 4
      : cp > 0x2800 && cp < 0x2900
        ? bits(cp & 255) * 0.04
        : cp >= 0x2581 && cp <= 0x2587
          ? (cp - 0x2580) / 8
          : cp >= 0x2589 && cp <= 0x258f
            ? (0x2590 - cp) / 8
            : 0.5;
const far = (a, b) => {
  if (a === b) return 0;
  if (a === DEFAULT || b === DEFAULT) return 1e9;
  const r = (a >> 16) - (b >> 16);
  const g = ((a >> 8) & 255) - ((b >> 8) & 255);
  const l = (a & 255) - (b & 255);
  return 2 * r * r + 4 * g * g + 3 * l * l;
};

/** Gives each list of 'glyph,ink,paper' keys back with at most `keep` pairs among them all, and how many there were. */
export function thin(lists, keep) {
  const seen = new Map();
  for (const l of lists) for (const k of l) seen.set(k, (seen.get(k) || 0) + 1);
  const cells = new Map();
  const pairs = new Map();
  for (const [k, n] of seen) {
    let [cp, a, b] = k.split(',').map(Number);
    let swap = false;
    if (cp === 0x20) a = b;
    if (TURN.has(cp) && a > b && a !== DEFAULT) {
      [a, b] = [b, a];
      swap = true;
    }
    const id = a + ',' + b;
    const c = swap ? 1 - cover(cp) : cover(cp);
    let p = pairs.get(id);
    if (!p) pairs.set(id, (p = { a, b, wa: 0, wb: 0, turn: true, one: a === b }));
    p.wa += n * c;
    p.wb += n * (1 - c);
    if (!TURN.has(cp)) p.turn = false;
    cells.set(k, { cp, p, swap });
  }
  const P = [...pairs.values()];
  const alive = new Set(P);
  const was = P.length;
  for (const p of P) {
    p.ka = p.wa ** 0.6;
    p.kb = p.wb ** 0.6;
  }
  const gap = (p, q) => {
    const x = p.ka * far(p.a, q.a) + p.kb * far(p.b, q.b);
    return p.turn ? Math.min(x, p.ka * far(p.a, q.b) + p.kb * far(p.b, q.a)) : x;
  };
  const nearest = p => {
    let best = null;
    let d = Infinity;
    for (const q of alive)
      if (q !== p && (!p.one || q.one)) {
        const x = gap(p, q);
        if (x < d) {
          d = x;
          best = q;
        }
      }
    p.to = best;
    p.d = d;
  };
  if (was > keep) {
    for (const p of P) nearest(p);
    while (alive.size > keep) {
      let p = null;
      for (const q of alive) if (!p || q.d < p.d) p = q;
      if (p.d >= 1e9) break;
      alive.delete(p);
      const q = p.to;
      q.wa += p.wa;
      q.wb += p.wb;
      q.ka = q.wa ** 0.6;
      q.kb = q.wb ** 0.6;
      for (const x of alive) if (x === q || x.to === p) nearest(x);
    }
    for (const p of P) if (!alive.has(p)) nearest(p);
  }
  const out = new Map();
  for (const [k, { cp, p, swap }] of cells) {
    const q = alive.has(p) ? p : p.to;
    let a = q.a;
    let b = q.b;
    if (q !== p && p.turn && p.ka * far(p.a, q.b) + p.kb * far(p.b, q.a) < p.ka * far(p.a, q.a) + p.kb * far(p.b, q.b)) [a, b] = [b, a];
    if (swap) [a, b] = [b, a];
    if (cp === 0x20) a = b;
    out.set(k, (a === b && cp !== 0x2800 ? 0x20 : cp) + ',' + a + ',' + b);
  }
  return { lists: lists.map(l => l.map(k => out.get(k))), was, left: alive.size };
}
