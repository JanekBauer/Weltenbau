/** Stadtplan aus dem, was die Welt über eine Stadt weiß: Größe, Küste, Fluss, Straßen, Mauer, Herrschaft.
 *  Die Viertel liegen fest, sobald der Startwert feststeht. Wächst die Stadt, kommen außen neue dazu. */
import Delaunator from 'delaunator';
import { mulberry32, type Rand } from '../random';
import { styleOf } from './townstyle';
import type { PlanEdit } from './types';

export type P = [number, number];
/** Arten der Viertel. Die Nummern stehen in Weltdateien, neue nur hinten anfügen. */
export const WARDS = ['Feld', 'Wald', 'Markt', 'Tempel', 'Burg', 'Adelsviertel', 'Kaufleute', 'Handwerker', 'Hafen', 'Gerber', 'Kaserne', 'Wohnviertel', 'Armenviertel', 'Park', 'Friedhof', 'Gelehrte', 'Vorstadt'] as const;
export const W = Object.fromEntries(WARDS.map((n, i) => [n, i])) as Record<(typeof WARDS)[number], number>;
/** Was zur Stadt zählt und innerhalb der Mauer liegt */
export const urban = (k: number) => k >= 2 && k !== W.Friedhof && k !== W.Vorstadt;
/** Wege von Hand mit ihrer Breite in Einheiten des Plans. Die Plätze stehen in Weltdateien, neue nur hinten anfügen. */
export const WAYS = [{ name: 'Straße', wide: 0.115 }, { name: 'Gasse', wide: 0.062 }, { name: 'Pfad', wide: 0.032 }, { name: 'Kanal', wide: 0.12 }, { name: 'Mauer', wide: 0.1 }] as const;
export const CANAL = 3, WALL = 4;
/** Bauwerke von Hand mit ihrem halben Platzbedarf. Die Plätze stehen in Weltdateien, neue nur hinten anfügen. */
export const THINGS = [{ name: 'Haus', half: 0.065 }, { name: 'Großes Haus', half: 0.13 }, { name: 'Turm', half: 0.07 }, { name: 'Brunnen', half: 0.05 }, { name: 'Baum', half: 0.055 }] as const;

export interface PlanInput {
  seed: number; pop: number;
  /** Nummer der Rasse, siehe townstyle.ts */ race?: number;
  /** Himmelsrichtung im Bogenmaß, 0 ist Osten, π/2 Norden */
  sea?: number; river?: number;
  roads: number[];
  walls: boolean; castle: boolean; wonder?: string;
  /** Anteil Wald im Umland */
  trees: number; /** Felder lohnen sich */ farms: boolean;
}
export interface Ward { id: number; poly: P[]; at: P; kind: number; name: string; /** Schlüssel je Ecke von `poly`, siehe PlanEdit.corners */ keys: string[] }
export interface Block { poly: P[]; kind: number; /** hervorgehobenes Bauwerk */ great?: boolean; /** Stufe eines Stufentempels, von unten */ step?: number }
export interface Plan {
  /** Meter je Einheit */ unit: number;
  /** Abstand vom Markt bis zum Stadtrand */ reach: number;
  wards: Ward[]; blocks: Block[]; trees: [number, number, number][]; furrows: [P, P][];
  sea?: P[]; river?: P[]; stream: number;
  roads: P[][]; walls: P[][]; towers: P[]; gates: [number, number, number][]; bridges: [P, P][]; piers: [P, P][]; keep: P[][];
  marks: { at: P; text: string }[];
  /** Von Hand gemalt, `id` ist der Platz in PlanEdit.ways */ ways: { id: number; kind: number; line: P[]; name?: string }[];
  /** Brunnen */ wells: P[];
}

/** Namen für Viertel, jedes Wort kommt in einer Stadt nur einmal vor */
const NAMES: Partial<Record<number, string[]>> = {
  [W.Markt]: ['Marktplatz', 'Kornmarkt', 'Rossmarkt', 'Neumarkt'], [W.Tempel]: ['Tempelhof', 'Heiliger Hügel', 'Glockenhof', 'Pilgerhof'], [W.Burg]: ['Burg'], [W.Kaserne]: ['Kaserne', 'Waffenplatz', 'Bogenschützenhof'], [W.Park]: ['Stadtgarten', 'Lindenhain', 'Lustgarten'], [W.Friedhof]: ['Friedhof', 'Alter Friedhof'],
  [W.Adelsviertel]: ['Herrenviertel', 'Ritterberg', 'Rosenhöfe', 'Wappengasse', 'Hohe Gärten', 'Schwanenhof', 'Falkenhof'], [W.Kaufleute]: ['Kaufherrenviertel', 'Goldschmiedgasse', 'Tuchhallen', 'Wechslerviertel', 'Gewürzgasse', 'Kontorviertel', 'Silberzeile'],
  [W.Handwerker]: ['Schmiedeviertel', 'Weberviertel', 'Töpferviertel', 'Zimmererhof', 'Böttcherviertel', 'Seilerbahn', 'Glasbläserviertel', 'Bäckerviertel', 'Steinmetzhof', 'Sattlergasse', 'Färberviertel', 'Kupferzeile', 'Wagnerhof'],
  [W.Hafen]: ['Alter Hafen', 'Fischerviertel', 'Werft', 'Speicherinsel', 'Ankerkai', 'Netzflickerkai', 'Lotsenviertel', 'Salzkai'], [W.Gerber]: ['Gerberviertel', 'Lohmühle', 'Walkmühle'], [W.Gelehrte]: ['Gelehrtenviertel', 'Schreiberhof', 'Sternwarte'],
  [W.Wohnviertel]: ['Neustadt', 'Lange Gasse', 'Brunnenviertel', 'Lindenviertel', 'Am Graben', 'Oberstadt', 'Unterstadt', 'Mühlenviertel', 'Kreuzviertel', 'Sonnenhang', 'Laternenviertel', 'Taubenschlag', 'Sieben Höfe', 'Eichenviertel', 'Krumme Gasse', 'Stille Höfe', 'Turmviertel', 'Hopfengarten', 'Apfelhof', 'Bärenviertel'],
  [W.Armenviertel]: ['Rattenloch', 'Lumpenviertel', 'Schlammgasse', 'Hungerwinkel', 'Bettlerhof', 'Nebelgasse', 'Krähenviertel', 'Kohlenwinkel', 'Trübe Ecke', 'Hintere Mauer'], [W.Vorstadt]: ['Vorstadt', 'Vor dem Tor', 'Galgenfeld', 'Rasthof', 'Viehmarkt', 'Ziegelei'],
};
const COUNT = 190, R0 = Math.sqrt(COUNT / Math.PI);
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** Liegt der Punkt im Vieleck? */
export const inside = (p: P, poly: P[]) => {
  let odd = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) odd = !odd; }
  return odd;
};
/** Abstand eines Punkts von einem Linienzug */
export const toLine = (p: P, line: P[]) => { let m = line.length === 1 ? dist(p, line[0]) : Infinity; for (let i = 0; i < line.length - 1; i++) { const a = line[i], b = line[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)); } return m; };
/** Der Punkt des Linienzugs, der `p` am nächsten liegt, und die Richtung der Linie dort */
export function nearest(p: P, line: P[]): { at: P; away: number; turn: number } {
  let out = { at: p, away: Infinity, turn: 0 };
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], dx = b[0] - a[0], dy = b[1] - a[1], at = mix(a, b, Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)))), away = dist(p, at);
    if (away < out.away) out = { at, away, turn: Math.atan2(dy, dx) };
  }
  return out;
}
/** Lässt Punkte weg, die weniger als `eps` neben der Linie liegen. */
export function thin(line: P[], eps: number): P[] {
  if (line.length < 3) return line;
  const a = line[0], b = line[line.length - 1]; let far = 0, k = 0;
  for (let i = 1; i < line.length - 1; i++) { const d = toLine(line[i], [a, b]); if (d > far) { far = d; k = i; } }
  return far < eps ? [a, b] : [...thin(line.slice(0, k + 1), eps).slice(0, -1), ...thin(line.slice(k), eps)];
}
/** Der gezeichnete Verlauf eines gemalten Wegs */
export const wayLine = (pts: P[]) => smooth(smooth(pts));
/** Trifft der Linienzug mit halber Breite `half` das Vieleck? */
function hits(q: P[], line: P[], half: number): boolean {
  if (line.some((p) => inside(p, q))) return true;
  return q.some((p, i) => { const n = q[(i + 1) % q.length]; return toLine(p, line) < half || toLine(mix(p, n, 0.5), line) < half || line.some((a, k) => k > 0 && cross(line[k - 1], a, p, n)); });
}
const areaOf = (q: P[]) => { let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
export const middle = (q: P[]): P => [q.reduce((s, p) => s + p[0], 0) / q.length, q.reduce((s, p) => s + p[1], 0) / q.length];
/** Ein Viertel darf sich nicht selbst überschneiden und nicht umklappen. */
const simple = (q: P[], turn: number) => areaOf(q) * turn > 0.02 && q.every((a, i) => q.every((c, j) => j <= i + 1 || (i === 0 && j === q.length - 1) || !cross(a, q[i + 1], c, q[(j + 1) % q.length])));
/** Lässt sich die Ecke `key` dorthin ziehen? */
export const canMove = (wards: { poly: P[]; keys: string[] }[], key: string, to: P) => wards.every((w) => !w.keys.includes(key) || simple(w.poly.map((p, i) => (w.keys[i] === key ? to : p)), Math.sign(areaOf(w.poly))));
/** Zerlegt ein eingebeultes Vieleck (Nummern der Ecken) in Teile ohne Beulen. Ohne Beule bleibt es, wie es ist. */
function convex(cell: number[], at: P[]): number[][] {
  const n = cell.length, turn = Math.sign(areaOf(cell.map((c) => at[c]))), side = (a: P, b: P, c: P) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * turn;
  const p = (i: number) => at[cell[(i + n) % n]];
  if (n > 3) for (let i = 0; i < n; i++) {
    if (side(p(i - 1), p(i), p(i + 1)) > -1e-6) continue;
    let best = -1, near = Infinity;
    for (let k = 2; k < n - 1; k++) {
      const j = (i + k) % n, d = dist(p(i), p(j));
      if (d >= near || !inside(mix(p(i), p(j), 0.5), cell.map((c) => at[c]))) continue;
      if (cell.some((_, e) => { const f = (e + 1) % n; return e !== i && f !== i && e !== j && f !== j && cross(p(i), p(j), p(e), p(f)); })) continue;
      near = d; best = j;
    }
    if (best < 0) continue;
    const [a, b] = [Math.min(i, best), Math.max(i, best)];
    return [...convex(cell.slice(a, b + 1), at), ...convex([...cell.slice(b), ...cell.slice(0, a + 1)], at)];
  }
  return [cell];
}
/** Schneidet ein konvexes Vieleck an einer Geraden und behält die Seite, auf der n zeigt. */
function cut(q: P[], at: P, n: P): P[] {
  const out: P[] = [], side = (p: P) => (p[0] - at[0]) * n[0] + (p[1] - at[1]) * n[1];
  for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], sa = side(a), sb = side(b);
    if (sa >= 0) out.push(a);
    if (sa >= 0 !== sb >= 0) out.push(mix(a, b, sa / (sa - sb)));
  }
  return out;
}
/** Rückt jede Kante nach innen. Ergibt [], wenn nichts übrig bleibt. */
export function inset(q: P[], by: number | ((i: number) => number)): P[] {
  const turn = Math.sign(areaOf(q));
  let out = q;
  for (let i = 0; i < q.length && out.length > 2; i++) {
    const a = q[i], b = q[(i + 1) % q.length], l = dist(a, b);
    if (l < 1e-6) continue;
    const n: P = [(-(b[1] - a[1]) / l) * turn, ((b[0] - a[0]) / l) * turn], d = typeof by === 'number' ? by : by(i);
    out = cut(out, [a[0] + n[0] * d, a[1] + n[1] * d], n);
  }
  return out.length > 2 && Math.abs(areaOf(out)) > 1e-5 ? out : [];
}
/** Teilt ein Grundstück quer zur längsten Seite, bis die Häuser klein genug sind. Oben im Baum entstehen Gassen. */
function split(q: P[], small: number, r: Rand, chaos: number, lane: number, out: P[][]) {
  const size = Math.abs(areaOf(q));
  if (q.length < 3 || size < 1e-5) return;
  if (size < small * (0.7 + 0.9 * r())) { out.push(q); return; }
  let k = 0, most = 0;
  for (let i = 0; i < q.length; i++) { const l = dist(q[i], q[(i + 1) % q.length]); if (l > most) { most = l; k = i; } }
  const a = q[k], b = q[(k + 1) % q.length], at = mix(a, b, 0.5 + (r() - 0.5) * chaos), tilt = (r() - 0.5) * chaos * 0.35, dx = (b[0] - a[0]) / most, dy = (b[1] - a[1]) / most;
  const n: P = [dx * Math.cos(tilt) - dy * Math.sin(tilt), dx * Math.sin(tilt) + dy * Math.cos(tilt)], g = size > small * 7 ? lane / 2 : 0;
  split(cut(q, [at[0] + n[0] * g, at[1] + n[1] * g], n), small, r, chaos, lane, out);
  split(cut(q, [at[0] - n[0] * g, at[1] - n[1] * g], [-n[0], -n[1]]), small, r, chaos, lane, out);
}
const ring = (at: P, r: number, n: number, turn = 0): P[] => Array.from({ length: n }, (_, i) => [at[0] + r * Math.cos((i / n) * 6.2832 + turn), at[1] + r * Math.sin((i / n) * 6.2832 + turn)]);
const box = (at: P, w: number, l: number, a: number): P[] => ([[-w, -l], [w, -l], [w, l], [-w, l]] as P[]).map(([x, y]) => [at[0] + x * Math.cos(a) - y * Math.sin(a), at[1] + x * Math.sin(a) + y * Math.cos(a)]);

/** Zellen um die Punkte: je Punkt die Ecken (Nummern der Dreiecke) im Kreis. Randpunkte haben keine Zelle. */
function voronoi(pts: P[]) {
  const D = new Delaunator(Float64Array.from(pts.flat())), t = D.triangles, half = D.halfedges, corners: P[] = [];
  for (let i = 0; i < t.length; i += 3) {
    const [a, b, c] = [pts[t[i]], pts[t[i + 1]], pts[t[i + 2]]], bx = b[0] - a[0], by = b[1] - a[1], cx = c[0] - a[0], cy = c[1] - a[1], d = 2 * (bx * cy - by * cx), bb = bx * bx + by * by, cc = cx * cx + cy * cy;
    corners.push([a[0] + (cy * bb - by * cc) / d, a[1] + (bx * cc - cx * bb) / d]);
  }
  const cells: number[][] = pts.map(() => []), next: number[][] = pts.map(() => []), start = new Int32Array(pts.length).fill(-1);
  for (let e = 0; e < t.length; e++) { const p = t[e % 3 === 2 ? e - 2 : e + 1]; if (half[e] === -1 || start[p] === -1) start[p] = e; }
  for (let p = 0; p < pts.length; p++) {
    let e = start[p];
    if (e < 0 || half[e] === -1) continue;
    do { cells[p].push(Math.floor(e / 3)); next[p].push(t[e]); e = half[e % 3 === 2 ? e - 2 : e + 1]; } while (e !== -1 && e !== start[p]);
    if (e === -1) cells[p] = [];
  }
  const keys = corners.map((_, c) => [t[c * 3], t[c * 3 + 1], t[c * 3 + 2]].sort((a, b) => a - b).join('-'));
  return { corners, cells, keys };
}

export function cityPlan(o: PlanInput, edit: PlanEdit = {}): Plan {
  const seed = (edit.seed ?? 0) * 7919 + o.seed, r = mulberry32(seed), dir = (a: number): P => [Math.cos(a), -Math.sin(a)];
  const L = Math.max(0, Math.log10(o.pop / 1000)), want = Math.max(4, Math.round(5 + 8 * L + 2.6 * L * L)), unit = Math.sqrt(o.pop / 0.02 / want);

  // Wasser: eine Küstenlinie nahe am Markt, ein Fluss, der sich an ihm vorbeischlängelt
  const w1 = r() * 6, w2 = r() * 6, wave = (t: number) => 0.32 * Math.sin(t * 0.9 + w1) + 0.14 * Math.sin(t * 2.3 + w2) + 0.05 * Math.sin(t * 6.1 + w1);
  const sd = o.sea === undefined ? undefined : dir(o.sea), shore = 1.15 + 0.5 * r();
  const seaAt = (p: P) => { if (!sd) return -9; const t = -p[0] * sd[1] + p[1] * sd[0]; return p[0] * sd[0] + p[1] * sd[1] - shore - wave(t) - 0.035 * t * t * Math.sin(w2); };
  const sea: P[] | undefined = sd && [...Array.from({ length: 161 }, (_, i): P => { const t = -16 + i * 0.2, d = shore + wave(t) + 0.035 * t * t * Math.sin(w2); return [sd[0] * d - sd[1] * t, sd[1] * d + sd[0] * t]; }), [sd[0] * 40 - sd[1] * 16, sd[1] * 40 + sd[0] * 16], [sd[0] * 40 + sd[1] * 16, sd[1] * 40 - sd[0] * 16]];
  const stream = o.river === undefined ? 0 : 0.24 + 0.12 * r(), rd = o.river === undefined ? undefined : dir(o.river), off = (r() < 0.5 ? -1 : 1) * (0.75 + 0.3 * r());
  const course = (t: number) => off + 0.35 * Math.sin(t * 0.8 + w2) + 0.12 * Math.sin(t * 2.1 + w1) + 0.4 * Math.sin(t * 0.31 + w1);
  const river: P[] | undefined = rd && Array.from({ length: 121 }, (_, i): P => { const t = -12 + i * 0.2, d = course(t); return [rd[0] * t - rd[1] * d, rd[1] * t + rd[0] * d]; });
  const riverAt = (p: P) => (river ? toLine(p, river) : 99), bank = (p: P) => !!rd && p[1] * rd[0] - p[0] * rd[1] > course(p[0] * rd[0] + p[1] * rd[1]);
  const dry = (q: P[], gap = 0.03) => q.every((p, i) => { const m = mix(p, q[(i + 1) % q.length], 0.5); return seaAt(p) < -gap && seaAt(m) < -gap && riverAt(p) > stream / 2 + gap && riverAt(m) > stream / 2 + gap; });

  // Viertel: Spirale von Punkten, zweimal geglättet
  let pts: P[] = Array.from({ length: COUNT }, (_, i) => { const a = i * 2.39996 + (r() - 0.5) * 0.5, d = Math.sqrt((i + 0.4) / Math.PI) * (1 + (r() - 0.5) * 0.12); return [d * Math.cos(a), d * Math.sin(a)]; });
  const rim = ring([0, 0], R0 + 1.3, 40);
  for (let k = 0; k < 2; k++) { const v = voronoi([...pts, ...rim]); pts = pts.map((p, i) => (v.cells[i].length ? mix(p, middle(v.cells[i].map((c) => v.corners[c])), 0.55) : p)); }
  for (const [id, p] of Object.entries(edit.moved ?? {})) if (pts[+id]) pts[+id] = [...p];
  const { corners, cells, keys } = voronoi([...pts, ...rim]);
  const dryLand = pts.map((_, i) => i).filter((i) => cells[i].length > 2 && seaAt(pts[i]) <= -0.12);
  for (const [key, to] of Object.entries(edit.corners ?? {})) {
    const c = keys.indexOf(key);
    if (c >= 0 && canMove(dryLand.filter((i) => cells[i].includes(c)).map((i) => ({ poly: cells[i].map((x) => corners[x]), keys: cells[i].map((x) => keys[x]) })), key, to)) corners[c] = [...to];
  }
  const poly = pts.map((_, i) => cells[i].map((c) => corners[c])), kind = new Array<number>(COUNT).fill(W.Feld), wet = pts.map((p) => seaAt(p) > -0.12);
  const beside = pts.map((_, i) => cells[i]), touches = (a: number, b: number) => beside[a].filter((c) => beside[b].includes(c)).length > 1;
  const near = pts.map((_, i) => pts.map((_, j) => j).filter((j) => j !== i && dist(pts[i], pts[j]) < 2.6 && touches(i, j)));
  const order = pts.map((_, i) => i).filter((i) => !wet[i] && poly[i].length > 2).sort((a, b) => Math.hypot(...pts[a]) - Math.hypot(...pts[b])), core = order.slice(0, Math.min(want, order.length - 20));
  const own = (i: number) => edit.wards?.[i], set = new Set<number>(), free = () => core.filter((i) => !set.has(i)), put = (i: number | undefined, k: number) => { if (i !== undefined && !set.has(i)) { set.add(i); kind[i] = k; } };
  const chance = pts.map(() => r()), mine = (k: number) => core.find((i) => kind[i] === k);
  // Tempel und Burg stehen auf festem Grund, nicht im Fluss
  const firm = (l: number[]) => { const f = river ? l.filter((i) => !hits(poly[i], river, stream / 2)) : l; return f.length ? f : l; };
  put(core[0], W.Markt);
  put(firm(core.slice(1, 5))[0], W.Tempel);
  if (edit.castle ?? o.castle) put([...firm(core.slice(1, 14).filter((i) => !set.has(i)))].sort((a, b) => seaAt(pts[a]) - Math.min(1, riverAt(pts[a])) * 0.3 - (seaAt(pts[b]) - Math.min(1, riverAt(pts[b])) * 0.3) || a - b)[0], W.Burg);
  if (sd) for (const i of core) if (poly[i].some((p) => seaAt(p) > -0.05)) put(i, W.Hafen);
  const keep = mine(W.Burg);
  if (keep !== undefined) { const by = near[keep].filter((i) => core.includes(i) && !set.has(i)); by.slice(0, Math.max(1, Math.round(want / 11))).forEach((i) => put(i, W.Adelsviertel)); if (want > 17) put(near[keep].filter((i) => core.includes(i) && !set.has(i))[0], W.Kaserne); }
  for (const i of near[core[0]]) if (core.includes(i) && chance[i] < 0.6) put(i, W.Kaufleute);
  if (river && want > 9 && rd) put(free().filter((i) => riverAt(pts[i]) < 0.75).sort((a, b) => pts[b][0] * rd[0] + pts[b][1] * rd[1] - pts[a][0] * rd[0] - pts[a][1] * rd[1])[0], W.Gerber);
  if (want > 22) put(free()[2], W.Gelehrte);
  if (want > 28) put(free()[5], W.Park);
  if (want > 36) { put(free()[Math.floor(free().length * 0.55)], W.Markt); put(free()[Math.floor(free().length * 0.6)], W.Tempel); }
  free().slice(-Math.round(want * 0.18)).forEach((i) => put(i, W.Armenviertel));
  for (const i of free()) put(i, chance[i] < 0.48 ? W.Handwerker : W.Wohnviertel);
  for (const i of order) if (own(i) !== undefined) kind[i] = own(i)!;
  let city = new Set(order.filter((i) => urban(kind[i])));

  // Straßen über die Ecken der Viertel
  const links = new Map<number, Map<number, number>>(), join = (a: number, b: number, i: number, j: number) => { const w = dist(corners[a], corners[b]) * (city.has(i) || city.has(j) ? 1 : 1.25) + (seaAt(corners[a]) > -0.06 || seaAt(corners[b]) > -0.06 ? 50 : 0) + (riverAt(corners[a]) < stream / 2 + 0.04 || riverAt(corners[b]) < stream / 2 + 0.04 ? 2 : 0); for (const [x, y] of [[a, b], [b, a]]) { if (!links.has(x)) links.set(x, new Map()); links.get(x)!.set(y, w); } };
  for (const i of order) for (const j of near[i]) if (j > i || wet[j]) { const s = beside[i].filter((c) => beside[j].includes(c)); if (s.length === 2) join(s[0], s[1], i, j); }
  const walk = (from: number, to: number): number[] => {
    const best = new Map([[from, 0]]), back = new Map<number, number>(), open = new Set([from]);
    while (open.size) {
      let c = -1, m = Infinity; for (const x of open) if (best.get(x)! < m) { m = best.get(x)!; c = x; }
      if (c === to) break;
      open.delete(c);
      for (const [n, w] of links.get(c) ?? []) { const v = m + w; if (v < (best.get(n) ?? Infinity)) { best.set(n, v); back.set(n, c); open.add(n); } }
    }
    const out = [to]; while (back.has(out[0])) out.unshift(back.get(out[0])!);
    return out[0] === from ? out : [];
  };
  // Stadtrand: Kanten zwischen Stadt und Umland, zu Ketten gefügt
  const rimEdges: [number, number][] = [];
  for (const i of city) for (let k = 0; k < cells[i].length; k++) {
    const a = cells[i][k], b = cells[i][(k + 1) % cells[i].length], other = near[i].find((j) => beside[j].includes(a) && beside[j].includes(b));
    if (other !== undefined && city.has(other)) continue;
    if (seaAt(corners[a]) > -0.02 && seaAt(corners[b]) > -0.02) continue;
    rimEdges.push([a, b]);
  }
  const chains: number[][] = [], left = new Map(rimEdges.map((e) => [e[0], e])), heads = new Set(rimEdges.map((e) => e[1]));
  while (left.size) { const first = [...left.keys()].find((k) => !heads.has(k)) ?? left.keys().next().value!, chain = [first]; let e = left.get(first); while (e) { left.delete(e[0]); chain.push(e[1]); e = left.get(e[1]); } chains.push(chain); }
  const main = chains.reduce((a, b) => (b.length > a.length ? b : a), [] as number[]), square = cells[core[0]].filter((c) => riverAt(corners[c]) > stream / 2 + 0.06), heart = (square.length ? square : cells[core[0]]).reduce((a, b) => (dist(corners[a], [0, 0]) < dist(corners[b], [0, 0]) ? a : b)), angle = (c: number) => Math.atan2(-corners[c][1], corners[c][0]);
  const gates: [number, number, number][] = [], paths: number[][] = [], seen = new Set<number>(), bend = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const ways = [...o.roads];
  for (let k = 0; ways.length < 3 && k < 12; k++) { const a = w1 + k * 2.1; if (ways.every((b) => bend(a, b) > 0.9) && (o.sea === undefined || bend(a, o.sea) > 1.4)) ways.push(a); }
  for (const a of ways.slice(0, 6)) {
    const c = main.filter((x) => !seen.has(x) && seaAt(corners[x]) < -0.25 && riverAt(corners[x]) > stream / 2 + 0.1 && gates.every((g) => dist([g[0], g[1]], corners[x]) > 1)).sort((x, y) => bend(angle(x), a) - bend(angle(y), a))[0];
    if (c === undefined || bend(angle(c), a) > 1.1) continue;
    const far = [...links.keys()].filter((x) => { const d = Math.hypot(...corners[x]); return d > R0 - 1.3 && seaAt(corners[x]) < -0.2; }).sort((x, y) => bend(angle(x), a) - bend(angle(y), a))[0];
    const inn = walk(heart, c), out = far === undefined ? [] : walk(c, far);
    if (inn.length < 2) continue;
    seen.add(c); gates.push([...corners[c], Math.atan2(corners[c][1], corners[c][0])]); paths.push([...inn, ...out.slice(1)]);
  }
  // Liegt die Stadt an beiden Ufern, führt nahe am Markt eine Brücke hinüber
  if (river) {
    const over = [...new Set([...city].flatMap((i) => cells[i]))].filter((c) => bank(corners[c]) !== bank(corners[heart]) && riverAt(corners[c]) > stream / 2 + 0.1 && seaAt(corners[c]) < -0.1), close = (c: number) => dist(corners[c], corners[heart]);
    const crossed = paths.some((p) => p.some((c, i) => i > 0 && close(c) < 2.2 && bank(corners[c]) !== bank(corners[p[i - 1]])));
    if (over.length > 5 && !crossed) { const p = walk(heart, over.reduce((a, b) => (close(b) < close(a) ? b : a))); if (p.length > 1) paths.push(p); }
  }
  const roads = paths.map((p) => { const line = smooth(p.map((c) => corners[c])), [x, y] = line[line.length - 1]; return Math.hypot(x, y) > 5 ? [...line, [x * 1.5 + 0.8, y * 1.5 - 0.5] as P, [x * 2.4, y * 2.4] as P] : line; }), street = new Set(paths.flatMap((p) => p.slice(1).map((c, i) => [Math.min(c, p[i]), Math.max(c, p[i])].join())));
  // Vor den Toren wächst die Vorstadt, dahinter Friedhof, Felder und Wald
  const outer = order.filter((i) => !city.has(i) && own(i) === undefined);
  if (o.pop > 12000) for (const [x, y] of gates) for (const i of outer) if (kind[i] === W.Feld && cells[i].some((c) => dist(corners[c], [x, y]) < 0.01) && chance[i] < 0.75) kind[i] = W.Vorstadt;
  const grave = outer.find((i) => kind[i] === W.Feld && near[i].some((j) => city.has(j)));
  if (grave !== undefined && o.pop > 4000) kind[grave] = W.Friedhof;
  const edge = Math.max(1, ...[...city].map((i) => Math.hypot(...pts[i])));
  for (const i of outer) if (kind[i] === W.Feld && (!o.farms || Math.hypot(...pts[i]) > edge + 1.2 + chance[i] * 2 || chance[i] < o.trees * 0.35)) kind[i] = W.Wald;
  city = new Set([...city].filter((i) => urban(kind[i])));

  const plan: Plan = { unit, reach: edge + 0.7, wards: [], blocks: [], trees: [], furrows: [], sea, river, stream, roads, walls: [], towers: [], gates, bridges: [], piers: [], keep: [], marks: [], ways: [], wells: [] };
  const taken = new Set<string>(), style = styleOf(o.race);
  /** Der Name hängt nur am Viertel selbst, damit er beim Wachsen der Stadt gleich bleibt. */
  const title = (i: number, k: number) => { const list = style.names[WARDS[k]] ?? NAMES[k] ?? []; for (let t = 0; t < list.length; t++) { const n = list[(k === W.Markt || k === W.Tempel || k === W.Burg || k === W.Friedhof ? t : Math.floor(chance[i] * list.length) + t) % list.length]; if (!taken.has(n)) { taken.add(n); return n; } } return ''; };
  for (const i of order) {
    const k = kind[i], pr = mulberry32(seed ^ Math.imul(i + 1, 2654435761)), q = poly[i];
    plan.wards.push({ id: i, poly: q, at: pts[i], kind: k, name: edit.names?.[i] ?? title(i, k), keys: cells[i].map((c) => keys[c]) });
    const parts = convex(cells[i], corners).sort((a, b) => Math.abs(areaOf(b.map((c) => corners[c]))) - Math.abs(areaOf(a.map((c) => corners[c]))));
    const lots = parts.map((cell) => inset(cell.map((c) => corners[c]), (e) => { const a = cell[e], b = cell[(e + 1) % cell.length]; return street.has([Math.min(a, b), Math.max(a, b)].join()) ? 0.075 : 0.035; })).filter((x) => x.length), lot = lots[0];
    if (!lot) continue;
    const add = (b: P[], great?: boolean) => { if (b.length > 2 && dry(b)) plan.blocks.push({ poly: b, kind: k, ...(great ? { great } : {}) }); };
    const tree = (p: P, s = 0.05) => { if (seaAt(p) < -0.05 && riverAt(p) > stream / 2 + 0.05) plan.trees.push([p[0], p[1], s * (0.7 + 0.6 * pr())]); };
    const plainWard = k === W.Wohnviertel || k === W.Armenviertel || k === W.Handwerker;
    const houses = (small: number, chaos: number, lane: number, empty: number, gap: number) => { const list: P[][] = []; for (const area of lots) split(area, small * style.lot, pr, Math.min(0.95, chaos * style.chaos), lane * style.lane, list); for (const b of list) {
      const m = middle(b);
      if (pr() < empty + style.gaps) { if (pr() < style.green) tree(m, 0.045); continue; }
      // Runde Hütten stehen frei auf ihrem Grundstück
      if (plainWard && style.huts && pr() < style.huts) add(ring(m, 0.45 * Math.sqrt(Math.abs(areaOf(b))), 9, pr()));
      else add(inset(b, gap * (0.5 + pr())));
    } };
    const scatter = (m: number, area = q) => { const c = middle(area); for (let t = 0; t < m; t++) { const a = area[Math.floor(pr() * area.length)], b = area[Math.floor(pr() * area.length)]; tree(mix(mix(a, b, pr()), c, pr() * 0.8)); } };
    const c = middle(lot), turn = Math.atan2(lot[1][1] - lot[0][1], lot[1][0] - lot[0][0]);
    switch (k) {
      case W.Markt: { const hall = inset(lot, 0.13), rest: P[][] = []; split(lot, 0.03, pr, 0.3, 0.03, rest); for (const b of rest) if (!inside(middle(b), hall)) add(inset(b, 0.012)); add(box([c[0] - 0.1, c[1]], 0.07, 0.12, turn), true); for (let t = 0; t < 14; t++) { const p: P = [c[0] + 0.05 + pr() * 0.22, c[1] + (pr() - 0.5) * 0.36]; add(box(p, 0.014, 0.02, turn)); } break; }
      case W.Tempel: { const a = pr() * 3; if (style.steps) [0.27, 0.2, 0.13, 0.06].forEach((h, i) => { const n = plan.blocks.length; add(box(c, h, h, a), true); if (plan.blocks.length > n) plan.blocks[n].step = i + 1; }); else { add(box(c, 0.1, 0.27, a), true); add(box([c[0] + 0.07 * Math.sin(a), c[1] - 0.07 * Math.cos(a)], 0.21, 0.07, a), true); } const rest: P[][] = []; split(lot, 0.025, pr, 0.4, 0.03, rest); for (const b of rest) if (dist(middle(b), c) > 0.4) add(inset(b, 0.012)); for (const p of ring(c, 0.34, 9)) tree(p, 0.035); break; }
      case W.Burg: { const wall = inset(parts[0].map((x) => corners[x]), 0.12), yard = inset(wall, 0.09); if (wall.length) plan.keep.push(wall); add(box(c, 0.13, 0.13, turn), true); const rest: P[][] = []; split(yard, 0.035, pr, 0.4, 0.05, rest); for (const b of rest) if (dist(middle(b), c) > 0.27) add(inset(b, 0.018)); break; }
      case W.Adelsviertel: { const list: P[][] = []; for (const area of lots) split(area, 0.075, pr, 0.4, 0.045, list); for (const b of list) { const m = middle(b), s = 0.28 * Math.sqrt(Math.abs(areaOf(b))); add(box(m, s * 0.8, s * 1.25, turn + Math.floor(pr() * 2) * 1.5708)); for (let t = 0; t < 3; t++) tree(mix(b[Math.floor(pr() * b.length)], m, 0.2), 0.03); } break; }
      case W.Kaufleute: houses(0.024, 0.35, 0.035, 0.04, 0.006); break;
      case W.Handwerker: houses(0.016, 0.45, 0.035, 0.05, 0.005); break;
      case W.Hafen: houses(0.03, 0.3, 0.05, 0.12, 0.008); break;
      case W.Gerber: houses(0.02, 0.6, 0.05, 0.2, 0.01); break;
      case W.Kaserne: { const yard = inset(lot, 0.16), rest: P[][] = []; split(lot, 0.05, pr, 0.2, 0.03, rest); for (const b of rest) if (!inside(middle(b), yard)) add(inset(b, 0.014)); add(box(c, 0.05, 0.1, turn), true); break; }
      case W.Wohnviertel: houses(0.018, 0.5, 0.032, 0.07, 0.005); break;
      case W.Armenviertel: houses(0.009, 0.8, 0.028, 0.14, 0.005); break;
      case W.Gelehrte: { houses(0.05, 0.3, 0.05, 0.1, 0.018); scatter(8, lot); break; }
      case W.Park: scatter(46, lot); add(ring(c, 0.09, 8), true); break;
      case W.Friedhof: { for (let t = 0; t < 36; t++) add(box([c[0] + ((t % 6) - 2.5) * 0.1, c[1] + (Math.floor(t / 6) - 2.5) * 0.1], 0.008, 0.02, 0)); scatter(5); break; }
      case W.Vorstadt: { const list: P[][] = []; for (const area of lots) split(area, 0.028, pr, 0.6, 0.05, list); for (const b of list) { const m = middle(b), d = Math.min(...roads.flat().map((p) => dist(p, m))); if (pr() > d * 1.3) add(inset(b, 0.018)); else if (pr() < 0.15) tree(m); } break; }
      case W.Wald: scatter(Math.round((o.farms ? 8 : 2) + 60 * o.trees * (0.5 + pr()))); break;
      default: {
        const a = pr() * 3.14, n1: P = [Math.cos(a), Math.sin(a)], lands = parts.map((cell) => inset(cell.map((x) => corners[x]), 0.05)), land = lands[0];
        for (const land of lands) for (let d = -1; d < 1; d += 0.085) { const strip = cut(cut(land, [c[0] + n1[0] * d, c[1] + n1[1] * d], n1), [c[0] + n1[0] * (d + 0.003), c[1] + n1[1] * (d + 0.003)], [-n1[0], -n1[1]]); if (strip.length > 2) { let far: [P, P] = [strip[0], strip[1]]; for (const x of strip) for (const y of strip) if (dist(x, y) > dist(...far)) far = [x, y]; if (dry(far) && dist(...far) > 0.2) plan.furrows.push(far); } }
        if (pr() < 0.45) add(box(mix(c, land[0] ?? c, 0.75), 0.045, 0.07, a));
        scatter(Math.round(o.trees * 5));
      }
    }
  }
  if (o.wonder) { const at = order.find((i) => kind[i] === W.Kaufleute || kind[i] === W.Wohnviertel || kind[i] === W.Handwerker), c = at === undefined ? undefined : pts[at]; if (c) { plan.blocks = plan.blocks.filter((b) => dist(middle(b.poly), c) > 0.36); for (const s of [0.24, 0.15, 0.07]) plan.blocks.push({ poly: ring(c, s, 12), kind: W.Tempel, great: true }); plan.marks.push({ at: [c[0], c[1] - 0.34], text: o.wonder }); } }
  if (edit.walls ?? o.walls) for (const ch of chains) if (ch.length > 3) {
    const line = ch.map((c) => corners[c]).filter((p) => seaAt(p) < 0.02);
    if (line.length < 3) continue;
    plan.walls.push(line);
    line.forEach((p, i) => { plan.towers.push(p); const n = line[i + 1]; if (n && dist(p, n) > 0.75) plan.towers.push(mix(p, n, 0.5)); });
  }
  // Was von Hand gemalt und gesetzt ist, verdrängt Häuser und Bäume. Große Bauwerke bleiben stehen.
  const clear = (line: P[], half: number) => {
    const x0 = Math.min(...line.map((p) => p[0])) - half - 0.5, x1 = Math.max(...line.map((p) => p[0])) + half + 0.5, y0 = Math.min(...line.map((p) => p[1])) - half - 0.5, y1 = Math.max(...line.map((p) => p[1])) + half + 0.5;
    const close = ([x, y]: P) => x > x0 && x < x1 && y > y0 && y < y1;
    plan.blocks = plan.blocks.filter((b) => b.great || !close(b.poly[0]) || !hits(b.poly, line, half));
    plan.trees = plan.trees.filter(([x, y, s]) => !close([x, y]) || toLine([x, y], line) > half + s * 0.6);
  };
  for (const at of edit.gone ?? []) plan.blocks = plan.blocks.filter((b) => !inside(at, b.poly));
  (edit.ways ?? []).forEach((w, id) => {
    const kind = WAYS[w.kind], line = wayLine(w.pts);
    if (!kind || line.length < 2) return;
    plan.ways.push({ id, kind: w.kind, line, name: w.name });
    clear(line, kind.wide / 2 + 0.012);
  });
  for (const t of edit.things ?? []) {
    const { half } = THINGS[t.kind] ?? THINGS[0], at = t.at;
    clear([at], half + 0.02);
    if (t.kind === 1) plan.blocks.push({ poly: box(at, half * 0.62, half, t.turn), kind: W.Markt, great: true });
    else if (t.kind === 2) plan.blocks.push({ poly: ring(at, half, 10, t.turn), kind: W.Burg, great: true });
    else if (t.kind === 3) plan.wells.push(at);
    else if (t.kind === 4) plan.trees.push([at[0], at[1], half]);
    else plan.blocks.push({ poly: box(at, half * 0.7, half, t.turn), kind: W.Handwerker });
  }
  if (edit.roads === false) plan.roads = [];
  const passable = [...plan.roads, ...plan.ways.filter((w) => w.kind < CANAL).map((w) => w.line)], waters: [P[], number][] = [...(river ? [[river, stream] as [P[], number]] : []), ...plan.ways.filter((w) => w.kind === CANAL).map((w): [P[], number] => [w.line, WAYS[CANAL].wide])];
  for (const line of passable) for (let i = 1; i < line.length; i++) for (const [water, wide] of waters) for (let j = 1; j < water.length; j++) {
    const p = cross(line[i - 1], line[i], water[j - 1], water[j]);
    if (p && seaAt(p) < 0 && plan.bridges.every((b) => dist(mix(...b, 0.5), p) > 0.3)) { const l = dist(line[i - 1], line[i]), u: P = [(line[i][0] - line[i - 1][0]) / l, (line[i][1] - line[i - 1][1]) / l], h = wide * 0.8; plan.bridges.push([[p[0] - u[0] * h, p[1] - u[1] * h], [p[0] + u[0] * h, p[1] + u[1] * h]]); }
  }
  // Tore, wo ein gemalter Weg durch eine Mauer führt oder eine gemalte Mauer über eine Straße
  const painted = plan.ways.filter((w) => w.kind === WALL).map((w) => w.line);
  if (!plan.walls.length) plan.gates = [];
  passable.forEach((line, n) => {
    for (const wall of n < plan.roads.length ? painted : [...plan.walls, ...painted]) for (let i = 1; i < line.length; i++) for (let j = 1; j < wall.length; j++) {
      const p = cross(line[i - 1], line[i], wall[j - 1], wall[j]);
      if (p && plan.gates.every((g) => dist([g[0], g[1]], p) > 0.2)) plan.gates.push([p[0], p[1], Math.atan2(wall[j][1] - wall[j - 1][1], wall[j][0] - wall[j - 1][0]) + Math.PI / 2]);
    }
  });
  for (const line of painted) {
    plan.walls.push(line);
    let since = 1;
    line.forEach((p, i) => { since += i ? dist(line[i - 1], p) : 0; if (since > 0.75 || i === line.length - 1) { plan.towers.push(p); since = 0; } });
  }
  if (sea && sd) for (let i = 2; i < 159; i += 2) { const p = sea[i]; if (plan.wards.some((q) => q.kind === W.Hafen && inside([p[0] - sd[0] * 0.12, p[1] - sd[1] * 0.12], q.poly))) { const l = 0.3 + 0.35 * r(); plan.piers.push([p, [p[0] + sd[0] * l, p[1] + sd[1] * l]]); } }
  return plan;
}
/** Rundet Ecken nach Chaikin, Anfang und Ende bleiben. */
function smooth(p: P[]): P[] {
  const out: P[] = [p[0]];
  for (let i = 1; i < p.length - 1; i++) out.push(mix(p[i], p[i - 1], 0.18), mix(p[i], p[i + 1], 0.18));
  if (p.length > 1) out.push(p[p.length - 1]);
  return out;
}
function cross(a: P, b: P, c: P, d: P): P | null {
  const k = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]);
  if (Math.abs(k) < 1e-9) return null;
  const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / k, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / k;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? mix(a, b, t) : null;
}
