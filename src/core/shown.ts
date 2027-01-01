/**
 * Was die Karte an einer Stelle zeigt. Der Shader verbiegt die Kanten der Zellen (`warp`), deshalb liegt unter dem Finger oft eine andere
 * Zelle als die nächste. Wer wissen will, worauf jemand tippt, fragt hier und nicht `Sphere.locate`. Wird nie gespeichert.
 */
import { RADIUS_KM, type Sphere } from './sphere';
import { bend, noise, turn, unbend, wildness } from './strands';
import type { Rivers } from './rivers';
import { add, clamp, cross, dot, eastNorth, norm, scale, smooth, sub, type Vec3 } from './vec';

const cellOf = (S: Sphere) => Math.sqrt((4 * Math.PI) / S.n);
/** Höhe zwischen den Zellmitten wie in der Textur der Höhen, dazu die Ecken des Dreiecks mit ihrem Gewicht */
function between(S: Sphere, H: ArrayLike<number>, d: Vec3): { h: number; at: [number, number][] } {
  const c = S.locate(...d), near = S.nb.subarray(S.off[c], S.off[c + 1]), C = S.at(c);
  let best: [number, number][] = [[c, 1]], most = -Infinity;
  for (const m of near) for (let q = S.off[m]; q < S.off[m + 1]; q++) {
    const o = S.nb[q];
    if (o <= m || !near.includes(o)) continue;
    const M = S.at(m), O = S.at(o), side = Math.sign(dot(C, cross(M, O))), w = [dot(d, cross(M, O)) * side, dot(d, cross(O, C)) * side, dot(d, cross(C, M)) * side], sum = w[0] + w[1] + w[2], low = Math.min(...w) / sum;
    if (low > most) { most = low; best = [[c, w[0] / sum], [m, w[1] / sum], [o, w[2] / sum]]; }
  }
  return { h: best.reduce((a, [x, w]) => a + H[x] * w, 0), at: best };
}
/** Dasselbe wie `warp` im Shader aus der Nähe: an der Küste kommen kleine Buchten und Landzungen dazu */
function warp(S: Sphere, H: ArrayLike<number>, sea: number, d: Vec3): Vec3 {
  const cell = cellOf(S), b = bend(d, cell), wild = wildness(d);
  let a = (0.09 + 0.085 * wild) * (1 - smooth(400, 1100, Math.abs(between(S, H, b).h - sea))), f = 4.77 / cell, q = turn(d);
  if (a <= 0) return b;
  const n: Vec3 = [0, 0, 0];
  for (let i = 0; i < 5; i++) { q = turn(q); const v = noise(q[0] * f + i * 5.1, q[1] * f + i * 5.1, q[2] * f + i * 5.1); for (let k = 0; k < 3; k++) n[k] += v[k + 1] * a; a *= 0.42 + 0.08 * wild; f *= 2.2; }
  return norm(add(b, scale(n, cell * wild)));
}
/** Zelle, die die Karte bei `d` zeigt. Wo Land gezeichnet ist, kommt immer eine Landzelle heraus, auf dem Wasser immer eine Wasserzelle. */
export function shownCell(S: Sphere, H: ArrayLike<number>, sea: number, d: Vec3): number {
  const own = S.locate(...d);
  // Genau die Mitte einer Zelle kommt nie vom Finger, sondern aus einer Liste oder von einem Zeichen: Dann ist diese Zelle gemeint
  if (Math.hypot(...sub(S.at(own), d)) < 1e-6) return own;
  const { h, at } = between(S, H, warp(S, H, sea, d)), wet = h <= sea;
  return at.filter(([c]) => H[c] <= sea === wet).reduce((a, b) => (b[1] > a[1] ? b : a), [at[0][0], -Infinity])[0];
}
/** Zusammenhängende Zellen um `c` herum, für die `of` dieselbe Zahl liefert */
export function patchOf(S: Sphere, c: number, of: (c: number) => number): number[] {
  const k = of(c), seen = new Set([c]), out = [c];
  for (let i = 0; i < out.length; i++) for (const m of S.nb.subarray(S.off[out[i]], S.off[out[i] + 1])) if (!seen.has(m) && of(m) === k) { seen.add(m); out.push(m); }
  return out;
}

/* ---------- Seen im Hochland ---------- */

/** So weit in km reicht das Feld um einen See, in dem sein Ufer noch bekannt ist */
export const LAKE_REACH = 40;
/** Ellipse mit den halben Achsen `a` und `b` in km. `b` unter null heißt: ein Streifen mit runden Enden. */
export interface Basin { cell: number; at: Vec3; u: Vec3; v: Vec3; a: number; b: number }
/** Seen als Ellipsen. In steilem Gelände liegen sie lang und schmal im Tal, wie Seen aus der Eiszeit.
 *  Fließt ein großer See in den nächsten, wie in einem Grabenbruch, verbindet sie ein Streifen zu einem langen See. */
export function poolShapes(S: Sphere, R: Pick<Rivers, 'pool' | 'to'>, c: number): Basin[] {
  if (!(R.pool[c] > 0)) return [];
  const big = (0.3 * 4 * Math.PI * RADIUS_KM ** 2) / S.n, wide = (x: number) => { const long = 1.15 + 0.9 * ((x * 0.618034) % 1) ** 2; return [Math.sqrt((R.pool[x] / Math.PI) * long), Math.sqrt(R.pool[x] / Math.PI / long)]; };
  const at = S.at(c), [e, n] = eastNorth(at), to = R.to[c], way = to >= 0 ? sub(S.at(to), at) : e;
  let x = dot(way, e), y = dot(way, n); const l = Math.hypot(x, y) || 1; x /= l; y /= l;
  const [a, b] = wide(c), u = add(scale(e, x), scale(n, y)), v = add(scale(e, -y), scale(n, x)), out: Basin[] = [{ cell: c, at, u, v, a, b }];
  if (to >= 0 && R.pool[c] > big && R.pool[to] > big) { const w = 0.9 * Math.min(b, wide(to)[1]); out.push({ cell: c, at: add(at, scale(way, 0.5)), u, v, a: (Math.hypot(...way) * RADIUS_KM) / 2 + w, b: -w }); }
  return out;
}
/** Nächster See zu einer Stelle auf der Karte: Weg zum Ufer in km, über null im Wasser. Rechnet wie `lakeFrag` und die Ufer in `shaders.ts`. */
export function lakeNear(S: Sphere, R: Pick<Rivers, 'pool' | 'to'>, d: Vec3): { km: number; cell: number } {
  const cell = cellOf(S), b = bend(d, cell), c = S.locate(...b);
  let km = -LAKE_REACH, mine = -1;
  for (const m of [c, ...S.nb.subarray(S.off[c], S.off[c + 1])]) for (const s of poolShapes(S, R, m)) {
    const k = RADIUS_KM / dot(b, norm(s.at)), x = dot(sub(scale(b, k / RADIUS_KM), s.at), s.u) * RADIUS_KM, y = dot(sub(scale(b, k / RADIUS_KM), s.at), s.v) * RADIUS_KM, h = Math.abs(s.b), far = Math.hypot(x / s.a, y / h);
    const bank = s.b < 0 ? h - Math.hypot(Math.max(Math.abs(x) - s.a + h, 0), y) : far < 0.02 ? h : ((1 - far) * Math.hypot(x, y)) / far;
    if (bank > km) { km = bank; mine = m; }
  }
  if (mine < 0 || km <= -20) return { km, cell: mine };
  const q = scale(turn(d), 1 / cell), n = (f: number, p: number) => noise(q[0] * f + p, q[1] * f + p, q[2] * f + p);
  return { km: km + clamp(6 + 0.4 * Math.max(km, 0), 0, 16) * (1.3 * n(2.4, 5)[0] + 0.8 * n(5.5, 0)[1] + 0.35 * n(13, 0)[2]), cell: mine };
}
const shores = new WeakMap<object, Map<number, Vec3[][]>>();
/** Gezeichnetes Ufer des Sees in Zelle `c` als geschlossene Linien */
export function shoreOf(S: Sphere, R: Pick<Rivers, 'pool' | 'to'>, c: number): Vec3[][] {
  let known = shores.get(R);
  if (!known) shores.set(R, (known = new Map()));
  const old = known.get(c);
  if (old) return old;
  // Ein feines Netz um den See, das so weit wächst, wie Wasser liegt. Das Ufer läuft dort, wo der Weg zum Ufer null ist.
  const mid = unbend(S.at(c), cellOf(S)), [e, n] = eastNorth(mid), step = Math.max(1.2, Math.sqrt(R.pool[c]) / 22) / RADIUS_KM, spot = (i: number, j: number) => norm(add(mid, add(scale(e, i * step), scale(n, j * step))));
  const W = 4096, key = (i: number, j: number) => (i + W / 2) * W + j + W / 2, seen = new Map<number, number>(), depth = (i: number, j: number) => { const k = key(i, j); let v = seen.get(k); if (v === undefined) seen.set(k, (v = lakeNear(S, R, spot(i, j)).km || 1e-6)); return v; };
  let start: [number, number] | null = null;
  for (let r = 0; r < 12 && !start; r++) for (let i = -r; i <= r && !start; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r && depth(i, j) > 0) { start = [i, j]; break; }
  const out: Vec3[][] = [], wet = new Set<number>(), next = new Map<string, { to: string; at: Vec3 }>();
  if (start) {
    const all = [start], SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    wet.add(key(...start));
    for (let k = 0; k < all.length && k < 20000; k++) for (const [x, y] of SIDES) { const i = all[k][0] + x, j = all[k][1] + y; if (depth(i, j) > 0 && !wet.has(key(i, j))) { wet.add(key(i, j)); all.push([i, j]); } }
    // Jede Kante zwischen Wasser und Land trägt einen Punkt des Ufers. Rundherum gegen den Uhrzeigersinn führt jeder zum nächsten.
    for (const [i, j] of all) SIDES.forEach(([x, y], s) => {
      if (wet.has(key(i + x, j + y))) return;
      const a = depth(i, j), t = a / (a - Math.min(-1e-6, depth(i + x, j + y))), at = spot(i + x * t, j + y * t), [lx, ly] = SIDES[(s + 1) % 4];
      const to = !wet.has(key(i + lx, j + ly)) ? [i, j, (s + 1) % 4] : wet.has(key(i + x + lx, j + y + ly)) ? [i + x + lx, j + y + ly, (s + 3) % 4] : [i + lx, j + ly, s];
      next.set([i, j, s].join(), { to: to.join(), at });
    });
    for (const from of next.keys()) { const line: Vec3[] = []; for (let k: string | undefined = from, p; k && (p = next.get(k)); k = p.to) { line.push(p.at); next.delete(k); } if (line.length > 7) out.push([...line, line[0]]); }
  }
  known.set(c, out);
  return out;
}
