/**
 * Teilt das Wasser in Meere. Die Grenzen liegen dort, wo man sie auf der Erde auch zieht: an der engsten Stelle zwischen zwei Küsten,
 * zwischen Kap und Kap oder entlang einer Inselkette.
 */
import { RADIUS_KM, type Sphere } from './sphere';
import { dot, type Vec3 } from './vec';

export interface Basin {
  /** Zelle, die am weitesten von jeder Küste weg liegt */ cell: number;
  /** Abstand dieser Zelle zur Küste in km */ wide: number;
  cells: number[];
}
/** So viele km Platz bis zur Küste braucht ein eigenes Meer in seiner Mitte */
const LEAST = 230;
/** Ist das Tor halb so breit wie das kleinere Meer oder breiter, ist es kein Tor, und beide sind ein Meer */
const GATE = 0.62;

const far = (a: Vec3, b: Vec3) => RADIUS_KM * Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
/** Abstand jeder Wasserzelle zur nächsten Küste in km */
export function offshore(S: Sphere, H: ArrayLike<number>, sea: number): Float32Array {
  const { n, off, nb } = S, from = new Int32Array(n).fill(-1), out = new Float32Array(n).fill(Infinity), line: number[] = [], waits = new Uint8Array(n);
  for (let c = 0; c < n; c++) if (H[c] > sea) { from[c] = c; out[c] = 0; line.push(c); }
  // Jede Zelle reicht ihre nächste Küste weiter. Wer eine nähere bekommt, kommt noch einmal dran.
  for (let i = 0; i < line.length; i++) { const c = line[i]; waits[c] = 0; for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q], d = H[m] > sea ? 0 : far(S.at(m), S.at(from[c])); if (d < out[m] - 1e-3) { out[m] = d; from[m] = from[c]; if (!waits[m]) { waits[m] = 1; line.push(m); } } } }
  return out;
}

/** `part`: zusammenhängendes Wasser, `gone`: Abstand zur Küste aus `offshore` */
export function basins(S: Sphere, part: number[], gone: Float32Array): Basin[] {
  const { off, nb } = S, up = new Map<number, number>(), root = (c: number) => { let r = c; while (up.get(r) !== r) r = up.get(r)!; while (up.get(c) !== r) { const x = up.get(c)!; up.set(c, r); c = x; } return r; };
  const order = [...part].sort((a, b) => gone[b] - gone[a] || a - b);
  // Das Wasser weicht von der Mitte der Meere zur Küste zurück. Wo zwei Becken sich berühren, liegt das Tor zwischen ihnen.
  for (const c of order) {
    let home = -1, best = -1;
    const near: number[] = [];
    for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; if (!up.has(m)) continue; const r = root(m); if (!near.includes(r)) near.push(r); if (gone[m] > best) { best = gone[m]; home = r; } }
    if (home < 0) { up.set(c, c); continue; }
    up.set(c, home);
    near.sort((a, b) => gone[b] - gone[a] || a - b);
    for (const r of near.slice(1)) { const big = root(near[0]); if (r !== big && (gone[r] < LEAST || gone[c] >= GATE * gone[r])) up.set(r, big); }
  }
  // Grenzen glätten: Eine Zelle folgt der Mehrheit ihrer Nachbarn
  const of = new Map<number, number>(order.map((c) => [c, root(c)]));
  for (let k = 0; k < 6; k++) {
    const turn: [number, number][] = [];
    for (const c of order) { const o = of.get(c)!; if (o === c) continue; const n = new Map<number, number>(); let all = 0; for (let q = off[c]; q < off[c + 1]; q++) { const x = of.get(nb[q]); if (x !== undefined) { all++; n.set(x, (n.get(x) ?? 0) + 1); } } for (const [x, v] of n) if (x !== o && v * 2 > all) turn.push([c, x]); }
    if (!turn.length) break;
    for (const [c, x] of turn) of.set(c, x);
  }
  const cells = new Map<number, number[]>();
  for (const c of order) { const r = of.get(c)!, l = cells.get(r); if (l) l.push(c); else cells.set(r, [c]); }
  return [...cells].map(([cell, l]) => ({ cell, wide: gone[cell], cells: l })).sort((a, b) => b.wide - a.wide || a.cell - b.cell);
}
