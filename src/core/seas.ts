/**
 * Teilt das Wasser in Meere. Die Grenzen liegen dort, wo man sie auf der Erde auch zieht: an der engsten Stelle zwischen zwei Küsten,
 * zwischen Kap und Kap oder entlang einer Inselkette. Ist ein Ozean dann noch riesig, teilt ihn der Äquator wie den Pazifik.
 */
import { RADIUS_KM, type Sphere } from './sphere';
import { dot, type Vec3 } from './vec';

export interface Basin {
  /** Zelle, die am weitesten von jeder Küste weg liegt */ cell: number;
  /** Abstand dieser Zelle zur Küste in km */ wide: number;
  cells: number[];
}
/** So viele km Platz bis zur Küste braucht ein eigenes Meer in seiner Mitte */
const LEAST = 200;
/** Ist das Tor im Verhältnis zum kleineren Meer breiter als das, ist es kein Tor, und beide sind ein Meer. Geeicht an den Meeren der Erde. */
const GATE = 0.7;
/** Ab `HUGE` km² reicht ein breiteres Tor, solange beide Teile wenigstens `OCEAN` km² groß sind */
const HUGE = 9e7, OCEAN = 1.2e7, WIDER = 0.9;

const far = (a: Vec3, b: Vec3) => RADIUS_KM * Math.acos(Math.max(-1, Math.min(1, dot(a, b))));
/** Flacher als so viele m und auf beiden Seiten um `STEEP` m tiefer: ein Rücken, der Meere trennt, meist mit einer Inselkette darauf */
const SHOAL = 2300, STEEP = 900;

/** Unterseeische Rücken zwischen zwei Tiefseebecken, zum Beispiel ein Inselbogen. Der Rand eines Schelfs zählt nicht, dort ist nur eine Seite tief. */
export function sills(S: Sphere, H: ArrayLike<number>, sea: number): Uint8Array {
  const { n, off, nb } = S, out = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    if (H[c] > sea || H[c] < sea - SHOAL) continue;
    const ring = new Set([c]);
    for (let k = 0; k < 3; k++) for (const m of [...ring]) for (let q = off[m]; q < off[m + 1]; q++) ring.add(nb[q]);
    const at = S.at(c);
    let x = 0, y = 0, z = 0, deep = 0;
    for (const m of ring) { if (H[m] > H[c] - STEEP) continue; const p = S.at(m), dx = p[0] - at[0], dy = p[1] - at[1], dz = p[2] - at[2], l = Math.hypot(dx, dy, dz) || 1; x += dx / l; y += dy / l; z += dz / l; deep++; }
    if (deep * 5 >= ring.size * 2 && Math.hypot(x, y, z) < 0.45 * deep) out[c] = 1;
  }
  return out;
}

/** Abstand jeder Wasserzelle zur nächsten Küste oder zum nächsten Rücken in km */
export function offshore(S: Sphere, H: ArrayLike<number>, sea: number): Float32Array {
  const { n, off, nb } = S, from = new Int32Array(n).fill(-1), out = new Float32Array(n).fill(Infinity), line: number[] = [], waits = new Uint8Array(n), sill = sills(S, H, sea), shore = (c: number) => H[c] > sea || sill[c] > 0;
  for (let c = 0; c < n; c++) if (shore(c)) { from[c] = c; out[c] = 0; line.push(c); }
  // Jede Zelle reicht ihre nächste Küste weiter. Wer eine nähere bekommt, kommt noch einmal dran.
  for (let i = 0; i < line.length; i++) { const c = line[i]; waits[c] = 0; for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q], d = shore(m) ? 0 : far(S.at(m), S.at(from[c])); if (d < out[m] - 1e-3) { out[m] = d; from[m] = from[c]; if (!waits[m]) { waits[m] = 1; line.push(m); } } } }
  return out;
}

/** `part`: zusammenhängendes Wasser, `gone`: Abstand zur Küste aus `offshore` */
export function basins(S: Sphere, part: number[], gone: Float32Array): Basin[] {
  const one = (4 * Math.PI * RADIUS_KM ** 2) / S.n, huge = (b: Basin) => b.cells.length * one > HUGE;
  return cut(S, part, gone, GATE, 0).flatMap((b) => (huge(b) ? cut(S, b.cells, gone, WIDER, OCEAN / one) : [b])).flatMap((b) => (huge(b) ? halves(S, b, gone, OCEAN / one) : [b])).sort((a, b) => b.wide - a.wide || a.cell - b.cell);
}
/** Teilt am Äquator, wenn auf beiden Seiten ein Ozean übrig bleibt. Was eine Küste von seiner Hälfte trennt, bleibt bei der anderen. */
function halves(S: Sphere, b: Basin, gone: Float32Array, least: number): Basin[] {
  const { off, nb } = S, side = new Map(b.cells.map((c) => [c, S.pos[c * 3 + 1] >= 0])), seen = new Set<number>(), core: number[][] = [[], []];
  for (const c of b.cells) {
    if (seen.has(c)) continue;
    const run = [c], up = side.get(c)!;
    seen.add(c);
    for (let i = 0; i < run.length; i++) for (let q = off[run[i]]; q < off[run[i] + 1]; q++) { const m = nb[q]; if (side.get(m) === up && !seen.has(m)) { seen.add(m); run.push(m); } }
    if (run.length > core[+up].length) core[+up] = run;
  }
  if (core.some((l) => l.length < least)) return [b];
  const own = new Map<number, number>(), line: number[] = [];
  core.forEach((l, k) => { for (const c of l) { own.set(c, k); line.push(c); } });
  for (let i = 0; i < line.length; i++) for (let q = off[line[i]]; q < off[line[i] + 1]; q++) { const m = nb[q]; if (side.has(m) && !own.has(m)) { own.set(m, own.get(line[i])!); line.push(m); } }
  return core.map((l, k) => { const room = (c: number) => Math.min(gone[c], RADIUS_KM * Math.asin(Math.abs(S.pos[c * 3 + 1]))), cell = l.reduce((x, y) => (room(y) > room(x) ? y : x)); return { cell, wide: room(cell), cells: line.filter((c) => own.get(c) === k) }; });
}
/** `few`: So viele Zellen braucht ein Becken wenigstens, damit es eigen bleibt */
function cut(S: Sphere, part: number[], gone: Float32Array, gate: number, few: number): Basin[] {
  const { off, nb } = S, up = new Map<number, number>(), size = new Map<number, number>(), root = (c: number) => { let r = c; while (up.get(r) !== r) r = up.get(r)!; while (up.get(c) !== r) { const x = up.get(c)!; up.set(c, r); c = x; } return r; };
  const order = [...part].sort((a, b) => gone[b] - gone[a] || a - b);
  // Auf grobem Netz ist schon eine einzelne Zelle weit, dort zählt die Zellgröße
  const least = Math.max(LEAST, S.spacingKm * 1.7);
  // Das Wasser weicht von der Mitte der Meere zur Küste zurück. Wo zwei Becken sich berühren, liegt das Tor zwischen ihnen.
  for (const c of order) {
    let home = -1, best = -1;
    const near: number[] = [];
    for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; if (!up.has(m)) continue; const r = root(m); if (!near.includes(r)) near.push(r); if (gone[m] > best) { best = gone[m]; home = r; } }
    if (home < 0) { up.set(c, c); size.set(c, 1); continue; }
    up.set(c, home); size.set(home, size.get(home)! + 1);
    near.sort((a, b) => gone[b] - gone[a] || a - b);
    for (const r of near.slice(1)) { const big = root(near[0]); if (r !== big && (gone[r] < least || gone[c] >= gate * gone[r] || Math.min(size.get(r)!, size.get(big)!) < few)) { up.set(r, big); size.set(big, size.get(big)! + size.get(r)!); } }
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
  return [...cells].map(([cell, l]) => ({ cell, wide: gone[cell], cells: l }));
}

/** Grenze zwischen zwei Meeren. `rift`: Anteil, der auf einem Rücken oder einer Inselkette liegt. `wide`: ungefähre Breite des größten Tors in km */
export interface Border { other: number; km: number; rift: number; wide: number; /** Die Grenze folgt dem Äquator */ line: boolean }
/** Grenzen von `cells` zu anderen Meeren. `of` nennt das Meer einer Zelle oder -1. */
export function seaBorders(S: Sphere, H: ArrayLike<number>, sea: number, cells: number[], of: (c: number) => number): Border[] {
  const { off, nb } = S, sill = sills(S, H, sea), mine = new Set(cells), edge = new Map<number, Set<number>>();
  for (const c of cells) for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; if (mine.has(m) || H[m] > sea) continue; const o = of(m); if (o < 0) continue; let l = edge.get(o); if (!l) edge.set(o, (l = new Set())); l.add(c); }
  // Zellen am Rand zählen zum Rücken, wenn er sie berührt
  const near = (c: number) => { if (sill[c]) return true; for (let q = off[c]; q < off[c + 1]; q++) if (sill[nb[q]]) return true; return false; };
  return [...edge].map(([other, l]) => {
    // Das breiteste Stück offenes Wasser am Stück: Rücken und Küsten unterbrechen es
    const open = new Set([...l].filter((c) => !near(c)));
    let best = 0;
    for (const c of open) { const run = [c]; open.delete(c); for (let i = 0; i < run.length; i++) for (let q = off[run[i]]; q < off[run[i] + 1]; q++) if (open.delete(nb[q])) run.push(nb[q]); const reach = (a: number) => run.reduce((x, y) => (far(S.at(a), S.at(y)) > far(S.at(a), S.at(x)) ? y : x), a), end = reach(c); best = Math.max(best, far(S.at(end), S.at(reach(end)))); }
    return { other, km: l.size * S.spacingKm, rift: 1 - [...l].filter((c) => !near(c)).length / l.size, wide: best + S.spacingKm, line: [...l].filter((c) => Math.abs(S.pos[c * 3 + 1]) * RADIUS_KM < 1.5 * S.spacingKm).length > 0.7 * l.size };
  }).sort((a, b) => b.km - a.km);
}
