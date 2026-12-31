/**
 * Was die Natur an Orten hervorbringt, die einen Namen verdienen: Flüsse, Gebirge, Meere, Seen, Wüsten, Wälder, Inseln, Kontinente und Vulkane.
 * Alles wird aus Gelände und Natur neu gesucht und nie gespeichert. In der Weltdatei stehen nur Namen, die jemand selbst vergeben hat (`World.named`).
 */
import { Biome } from './land';
import type { Nature } from './nature';
import { Reef } from './fish';
import { RISE, peaksOf } from './peaks';
import { RIVER } from './rivers';
import { strandsOf } from './strands';
import { findShapes } from './shapes';
import { RADIUS_KM, type Sphere } from './sphere';
import { add, cross, dot, eastNorth, norm, scale, sub, type Vec3 } from './vec';
import type { World } from './world';

/** Arten. Die Nummern stehen in Weltdateien: nur hinten anfügen. */
export const PlaceKind = { Kontinent: 0, Insel: 1, Ozean: 2, Meer: 3, See: 4, Fluss: 5, Gebirge: 6, Wueste: 7, Wald: 8, Sumpf: 9, Vulkan: 10, Halbinsel: 11, Bucht: 12, Meerenge: 13, Landenge: 14, Hochebene: 15, Tiefebene: 16, Inselgruppe: 17, Gipfel: 18, Pass: 19, Eis: 20, Grasland: 21, Tundra: 22, Riff: 23 } as const;
export const PLACE_WORDS = ['Kontinent', 'Insel', 'Ozean', 'Meer', 'See', 'Fluss', 'Gebirge', 'Wüste', 'Wald', 'Sumpfland', 'Vulkan', 'Halbinsel', 'Bucht', 'Meerenge', 'Landenge', 'Hochebene', 'Tiefebene', 'Inselgruppe', 'Gipfel', 'Pass', 'Gletschereis', 'Grasland', 'Tundra', 'Korallenriff'];
export const isWater = (kind: number) => (kind >= PlaceKind.Ozean && kind <= PlaceKind.Fluss) || kind === PlaceKind.Bucht || kind === PlaceKind.Meerenge || kind === PlaceKind.Riff;
/** Nur ein Zeichen auf der Karte, keine Fläche */
export const isMark = (kind: number) => kind === PlaceKind.Gipfel || kind === PlaceKind.Pass;

export interface Place {
  /** Art und bezeichnende Zelle in einer Zahl: Mündung, höchster Gipfel, tiefste Mitte */
  id: number;
  kind: number;
  cell: number;
  /** Mitte für Kamera und Namen */
  at: Vec3;
  /** Linie, der der Name folgt: Längsachse, oder der gezeichnete Flusslauf von der Quelle zur Mündung mit `STEPS` Punkten je Zelle (core/strands.ts) */
  path: Vec3[];
  /** Fläche in km², bei Flüssen das Einzugsgebiet */
  area: number;
  /** Länge der Linie in km */
  length: number;
  /** Engen: schmalste Stelle in km. Halbinseln und Buchten: Breite am Ansatz. Inselgruppen: Zahl der Inseln. Gipfel: Schartenhöhe in m. Riffe: 1 bei einem Atoll */
  width: number;
  /** Zellen, bei Flüssen von der Quelle zur Mündung */
  cells: number[];
  /** Fluss: Nummer des Orts, in den er mündet, sonst -1 */
  into: number;
}
export interface Places {
  list: Place[];
  byId: Map<number, Place>;
  /** Alle Orte, zu denen eine Zelle gehört, vom kleinsten zum größten */
  of(c: number): Place[];
  /** Grenze eines Orts gegen Gleiches, Land gegen Land oder Wasser gegen Wasser, als Linien. Küsten sieht man ohnehin. */
  rim(p: Place): Vec3[][];
}
/** Von Hand vergebener Name. Er gilt für den nächsten Ort derselben Art, auch wenn sich das Land etwas verschiebt. */
export interface Named { kind: number; at: Vec3; /** Leer: Es gilt der Name der Völker */ name: string; /** Eigene Notiz zu diesem Ort */ text?: string }

const SPAN = 1e7;
export const placeId = (kind: number, cell: number) => kind * SPAN + cell;
const far = (a: Vec3, b: Vec3) => RADIUS_KM * Math.acos(Math.max(-1, Math.min(1, dot(a, b))));

/** Kleinste Größen in km² und km, ab denen etwas einen Namen bekommt */
const LEAST = { continent: 2.5e6, island: 6000, lake: 1500, range: 50000, desert: 150000, wood: 250000, marsh: 60000, ice: 60000, grass: 250000, reef: 450, river: 350, basin: 350 };

export function findPlaces(S: Sphere, W: Pick<World, 'sea' | 'f'>, N: Nature): Places {
  const { n, off, nb } = S, H = W.f.height, sea = W.sea, one = (4 * Math.PI * RADIUS_KM ** 2) / n, list: Place[] = [], mine: Place[][] = Array.from({ length: n });
  const put = (kind: number, cell: number, cells: number[], more: Partial<Place> = {}) => {
    const p: Place = { id: placeId(kind, cell), kind, cell, cells, area: cells.length * one, at: S.at(cell), path: [], length: 0, width: 0, into: -1, ...more };
    list.push(p);
    for (const c of cells) (mine[c] ??= []).push(p);
    return p;
  };
  /** Zusammenhängende Stücke aller Zellen, für die `key` dieselbe Zahl ab 0 liefert */
  const parts = (key: (c: number) => number): number[][] => {
    const seen = new Uint8Array(n), out: number[][] = [];
    for (let c = 0; c < n; c++) {
      const k = key(c);
      if (k < 0 || seen[c]) continue;
      const part = [c];
      seen[c] = 1;
      for (let i = 0; i < part.length; i++) for (let q = off[part[i]]; q < off[part[i] + 1]; q++) { const m = nb[q]; if (!seen[m] && key(m) === k) { seen[m] = 1; part.push(m); } }
      out.push(part);
    }
    return out;
  };
  /** Teilt sehr lange Stücke: Die Enden, die am weitesten auseinanderliegen, werden Kerne, jede Zelle folgt dem nächsten. */
  const split = (part: number[], most: number): number[][] => {
    const seeds = [part[0]], gap = new Float64Array(part.length).fill(Infinity);
    for (;;) {
      const last = S.at(seeds[seeds.length - 1]);
      let best = 0;
      part.forEach((c, i) => { gap[i] = Math.min(gap[i], far(S.at(c), last)); if (gap[i] > gap[best]) best = i; });
      if (gap[best] < most) break;
      seeds.push(part[best]);
    }
    if (seeds.length === 1) return [part];
    const at = seeds.map((c) => S.at(c)), out: number[][] = seeds.map(() => []);
    for (const c of part) { const v = S.at(c); let k = 0; for (let i = 1; i < at.length; i++) if (dot(v, at[i]) > dot(v, at[k])) k = i; out[k].push(c); }
    return out;
  };
  const top = (cells: number[]) => cells.reduce((a, b) => (H[b] > H[a] ? b : a));
  /** Zelle, die der Mitte am nächsten liegt */
  const heart = (cells: number[]) => { const m = norm(cells.reduce<Vec3>((a, c) => add(a, S.at(c)), [0, 0, 0])); return cells.reduce((a, b) => (dot(S.at(b), m) > dot(S.at(a), m) ? b : a)); };
  const blob = (kind: number, cell: number, cells: number[], width = 0) => { const path = axis(S, cells); put(kind, cell, cells, { at: path.length ? path[path.length >> 1] : S.at(heart(cells)), path, length: path.length ? far(path[0], path[path.length - 1]) : 0, width }); };

  // Land: Kontinente und Inseln
  const grounds = parts((c) => (H[c] > sea ? 0 : -1));
  for (const p of grounds) if (p.length * one >= LEAST.island) blob(p.length * one >= LEAST.continent ? PlaceKind.Kontinent : PlaceKind.Insel, heart(p), p);

  // Wasser: Seen am Stück. Meere sind meist alle verbunden, deshalb zählt jede weite, offene Mitte als eigenes Becken.
  const dist = new Int32Array(n).fill(-1), line: number[] = [];
  for (let c = 0; c < n; c++) if (H[c] > sea) { dist[c] = 0; line.push(c); }
  for (let i = 0; i < line.length; i++) for (let q = off[line[i]]; q < off[line[i] + 1]; q++) if (dist[nb[q]] < 0) { dist[nb[q]] = dist[line[i]] + 1; line.push(nb[q]); }
  for (const p of parts((c) => (H[c] <= sea ? 0 : -1))) {
    const area = p.length * one, deepest = p.reduce((a, b) => (dist[b] > dist[a] ? b : a));
    if (N.rivers.lake[p[0]] === 1 || N.rivers.lake[p[0]] === 2) { if (area >= LEAST.lake) blob(PlaceKind.See, deepest, p); continue; }
    const wide = (c: number) => dist[c] * S.spacingKm * 0.93, seeds: number[] = [];
    for (const c of [...p].sort((a, b) => dist[b] - dist[a] || a - b)) {
      if (wide(c) < LEAST.basin && seeds.length) break;
      if (seeds.length < 30 && seeds.every((s) => far(S.at(s), S.at(c)) > 1.05 * (wide(s) + wide(c)))) seeds.push(c);
    }
    const own = new Map<number, number>(seeds.map((c, i) => [c, i])), flood = [...seeds], cells: number[][] = seeds.map((c) => [c]);
    for (let i = 0; i < flood.length; i++) for (let q = off[flood[i]]; q < off[flood[i] + 1]; q++) { const m = nb[q]; if (H[m] <= sea && !own.has(m)) { const k = own.get(flood[i])!; own.set(m, k); cells[k].push(m); flood.push(m); } }
    // Der Name eines Meers liegt waagrecht in seiner Mitte
    seeds.forEach((c, i) => { const at = S.at(c), [e] = eastNorth(at), w = Math.min(1.1, (wide(c) * 0.95) / RADIUS_KM), path = [-1, -0.5, 0, 0.5, 1].map((t) => norm(add(at, scale(e, Math.tan(w * t * 0.9))))); put(cells[i].length * one > 9e6 ? PlaceKind.Ozean : PlaceKind.Meer, c, cells[i], { path, length: 2 * w * RADIUS_KM }); });
  }
  for (let c = 0; c < n; c++) if (N.rivers.pool[c] >= LEAST.lake) put(PlaceKind.See, c, [c], { area: N.rivers.pool[c] });

  // Gebirge, Wüsten, Wälder und Sümpfe
  const rough = (c: number) => { let lo = H[c], hi = H[c]; for (let q = off[c]; q < off[c + 1]; q++) { lo = Math.min(lo, H[nb[q]]); hi = Math.max(hi, H[nb[q]]); } return hi - Math.max(lo, sea); };
  for (const p of parts((c) => (H[c] - sea > 1500 || (H[c] - sea > 900 && rough(c) > 700) ? 0 : -1))) for (const q of split(p, 1500)) if (q.length * one >= LEAST.range) blob(PlaceKind.Gebirge, top(q), q);
  const B = N.land.biome, woods = new Set<number>([Biome.Regenwald, Biome.Laubwald, Biome.Mischwald, Biome.Nadelwald, Biome.Trockenwald]);
  for (const [kind, least, key] of [[PlaceKind.Wueste, LEAST.desert, (c: number) => (B[c] === Biome.Wueste ? 0 : -1)], [PlaceKind.Wald, LEAST.wood, (c: number) => (woods.has(B[c]) ? B[c] : -1)], [PlaceKind.Sumpf, LEAST.marsh, (c: number) => (B[c] === Biome.Sumpf ? 0 : -1)]] as const)
    for (const p of parts(key)) for (const q of split(p, 1700)) if (q.length * one >= least) blob(kind, heart(q), q);

  // Flüsse: An jeder Mündung zweier Arme behält der wasserreichere den Namen, der andere ist ein Nebenfluss
  const { to, flow, order } = N.rivers, main = new Int32Array(n).fill(-1), basin = new Float64Array(n), river = (c: number) => flow[c] >= RIVER && H[c] > sea;
  for (const c of order) { basin[c] += one; const d = to[c]; if (d >= 0) basin[d] += basin[c]; if (d >= 0 && river(c) && (main[d] < 0 || flow[c] > flow[main[d]])) main[d] = c; }
  const lines = new Map(strandsOf(S, H, sea, N.rivers).map((x) => [x.cells[x.cells.length - 1], x.line.slice(0, x.shore)]));
  const stems: Place[] = [], brooks: (Partial<Place> & { cell: number; cells: number[] })[] = [], stem = new Map<number, Place>();
  for (let i = order.length - 1; i >= 0; i--) {
    const end = order[i], d = to[end];
    if (!river(end) || (d >= 0 && main[d] === end && H[d] > sea)) continue;
    const run = [end];
    for (let c = main[end]; c >= 0; c = main[c]) run.push(c);
    run.reverse();
    // Die Quelle liegt oberhalb der Stelle, ab der gezeichnet wird
    const way = [...run, ...(d >= 0 ? [d] : [])].map((c) => S.at(c));
    let length = 0;
    for (let k = 1; k < way.length; k++) length += far(way[k - 1], way[k]);
    // Der Lauf, wie ihn die Karte zeichnet, liegt neben den Mitten der Zellen
    const path = lines.get(end) ?? way, at = path[path.length >> 1];
    if (length < LEAST.river) { if (length > 0) brooks.push({ cell: end, cells: run, path, length, area: basin[end], at }); continue; }
    const p = put(PlaceKind.Fluss, end, run, { path, length, area: basin[end], at });
    stems.push(p);
    for (const c of run) stem.set(c, p);
  }
  const flowsInto = () => { for (const p of stems) { const d = to[p.cell]; const t = d < 0 ? mine[p.cell]?.find((x) => x.kind === PlaceKind.See) : stem.get(d) ?? mine[d]?.find((x) => isWater(x.kind)); if (t && t !== p) p.into = t.id; } };
  flowsInto();

  for (let c = 0; c < n; c++) if (N.land.volcano[c]) put(PlaceKind.Vulkan, c, [c], { area: 0 });
  // Formen kommen zuletzt, damit die Namen aller anderen Orte bleiben, wie sie sind
  const kinds = { halbinsel: PlaceKind.Halbinsel, bucht: PlaceKind.Bucht, enge: PlaceKind.Meerenge, landenge: PlaceKind.Landenge, hoch: PlaceKind.Hochebene, tief: PlaceKind.Tiefebene, inseln: PlaceKind.Inselgruppe };
  findShapes(S, H, sea, N.rivers.lake, grounds.filter((p) => p.length * one < 400000), (kind, cell, cells, width) => {
    // Ein Randmeer mit eigenem Namen ist keine Bucht
    if (kind === 'bucht' && list.some((q) => q.kind === PlaceKind.Meer && mine[cell]?.includes(q) && q.cells.length < cells.length * 1.6)) return;
    blob(kinds[kind], cell, cells, width);
  });
  // Kurze Flüsse ganz am Ende, aus demselben Grund
  for (const { cell, cells, ...more } of brooks) { const p = put(PlaceKind.Fluss, cell, cells, more); stems.push(p); for (const c of cells) stem.set(c, p); }
  flowsInto();
  // Gipfel und Pässe nur in Gebirgen. Vulkane stehen schon in der Liste.
  const ranges = (c: number) => !!mine[c]?.some((q) => q.kind === PlaceKind.Gebirge), { peaks, passes } = peaksOf(S, H, sea, N), tops = new Set(list.filter((p) => p.kind === PlaceKind.Gebirge).map((p) => p.cell));
  for (const p of peaks) if ((p.rise >= RISE ? ranges(p.cell) : tops.has(p.cell)) && !N.land.volcano[p.cell]) put(PlaceKind.Gipfel, p.cell, [p.cell], { area: 0, width: p.rise });
  for (const c of passes) if (ranges(c) && !N.rivers.pool[c]) put(PlaceKind.Pass, c, [c], { area: 0 });
  // Offenes Land, Eis und Riffe, dazu die Hartlaubwälder, die lange fehlten
  const grass = new Set<number>([Biome.Savanne, Biome.Steppe, Biome.Grasland]);
  for (const [kind, least, most, key] of [[PlaceKind.Eis, LEAST.ice, Infinity, (c: number) => (B[c] === Biome.Eis ? 0 : -1)], [PlaceKind.Wald, LEAST.wood / 2, 1700, (c: number) => (B[c] === Biome.Hartlaub ? 0 : -1)], [PlaceKind.Grasland, LEAST.grass, 1700, (c: number) => (grass.has(B[c]) ? B[c] : -1)], [PlaceKind.Tundra, LEAST.grass, 1700, (c: number) => (B[c] === Biome.Tundra ? 0 : -1)]] as const)
    for (const p of parts(key)) for (const q of split(p, most)) if (q.length * one >= least) blob(kind, heart(q), q);
  for (const p of parts((c) => N.reef[c] - 1)) { const atoll = N.reef[p[0]] === Reef.Atoll; for (const q of split(p, 1300)) if (atoll || q.length * S.spacingKm >= LEAST.reef) blob(PlaceKind.Riff, heart(q), q, atoll ? 1 : 0); }
  const byId = new Map(list.map((p) => [p.id, p])), rank = (p: Place) => (p.kind === PlaceKind.Fluss ? 1 : p.cells.length + (p.kind === PlaceKind.Vulkan || isMark(p.kind) ? 0 : 1));
  const rim = (p: Place) => outline(S, new Set(p.cells), (a, b) => H[a] > sea === H[b] > sea);
  return { list, byId, rim, of: (c) => [...(mine[c] ?? [])].sort((a, b) => rank(a) - rank(b)) };
}

/** Linien zwischen den Zellen eines Gebiets und den Nachbarn, für die `counts` gilt. Ecken sind die Mitten der Dreiecke. */
export function outline(S: Sphere, mine: Set<number>, counts: (inside: number, outside: number) => boolean): Vec3[][] {
  const { off, nb } = S, ends = new Map<string, string[]>(), at = new Map<string, Vec3>(), hang = (a: string, b: string) => { const l = ends.get(a); if (l) l.push(b); else ends.set(a, [b]); };
  for (const c of mine) {
    const near = new Set(nb.subarray(off[c], off[c + 1]));
    for (const m of near) if (!mine.has(m) && counts(c, m)) {
      const both: string[] = [];
      for (let q = off[m]; q < off[m + 1]; q++) { const o = nb[q]; if (near.has(o) && both.length < 2) { const k = [c, m, o].sort((a, b) => a - b).join(); both.push(k); if (!at.has(k)) at.set(k, norm(add(add(S.at(c), S.at(m)), S.at(o)))); } }
      if (both.length === 2) { hang(both[0], both[1]); hang(both[1], both[0]); }
    }
  }
  const out: Vec3[][] = [], take = (a: string) => { const b = ends.get(a)?.pop(); if (b === undefined) return; const l = ends.get(b)!; l.splice(l.indexOf(a), 1); return b; };
  // Erst die offenen Linien von ihrem Ende her, dann die geschlossenen Ringe
  for (const open of [true, false]) for (const k of ends.keys()) while (ends.get(k)!.length && (!open || ends.get(k)!.length === 1)) { const line = [at.get(k)!]; for (let b = take(k); b !== undefined; b = take(b)) line.push(at.get(b)!); out.push(line); }
  return out;
}

/** Längsachse eines Gebiets als sanft gebogene Linie aus fünf Punkten, von Westen nach Osten */
function axis(S: Sphere, cells: number[]): Vec3[] {
  if (cells.length < 4) return [];
  const mid = norm(cells.reduce<Vec3>((a, c) => add(a, S.at(c)), [0, 0, 0])), [e, no] = eastNorth(mid);
  const flat = cells.map((c) => { const v = sub(S.at(c), mid); return [dot(v, e), dot(v, no)]; });
  let xx = 0, xy = 0, yy = 0;
  for (const [x, y] of flat) { xx += x * x; xy += x * y; yy += y * y; }
  let t = 0.5 * Math.atan2(2 * xy, xx - yy);
  if (Math.cos(t) < 0) t += Math.PI;
  const u = [Math.cos(t), Math.sin(t)], along = flat.map(([x, y]) => x * u[0] + y * u[1]), side = flat.map(([x, y]) => -x * u[1] + y * u[0]), sorted = [...along].sort((a, b) => a - b);
  // Die äußersten Zipfel zählen nicht, sonst ragt der Name aus dem Gebiet
  const lo = sorted[Math.floor(sorted.length * 0.06)], hi = sorted[Math.floor((sorted.length - 1) * 0.94)], out: Vec3[] = [], reach = Math.max(1e-6, (hi - lo) / 4);
  for (let i = 0; i < 5; i++) {
    const x = lo + (hi - lo) * (i / 4);
    let w = 0, y = 0;
    along.forEach((a, k) => { const g = Math.exp(-(((a - x) / reach) ** 2)); w += g; y += g * side[k]; });
    y /= w || 1;
    out.push(norm(add(mid, add(scale(e, x * u[0] - y * u[1]), scale(no, x * u[1] + y * u[0])))));
  }
  return dot(cross(out[0], out[4]), mid) === 0 ? [] : out;
}
