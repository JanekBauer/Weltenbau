/** Höhenkarte und Kartendaten für andere Programme. Hier wird nur gerechnet, gesichert wird in ui/export.ts. */
import type { Age } from './history/types';
import { GOVS, alive } from './history/types';
import { countyOf, realmOf } from './history/provinces';
import { RIVER } from './rivers';
import { PLACE_WORDS, PlaceKind, type Place, type Places } from './places';
import type { Nature } from './nature';
import type { Sphere } from './sphere';
import { fromLonLat, toLonLat, type Vec3 } from './vec';
import type { World } from './world';

/* ---------- Höhenkarte ---------- */

/** Höhe an einer beliebigen Stelle, weich zwischen den Zellmitten, in Metern über dem Meer */
export function heightAt(S: Sphere, W: World, v: Vec3): number {
  const c = S.locate(v[0], v[1], v[2]), { pos, off, nb } = S, H = W.f.height, r2 = (1.25 * S.spacingKm / 6371) ** 2;
  let sum = 0, all = 0;
  for (let q = off[c] - 1; q < off[c + 1]; q++) {
    const m = q < off[c] ? c : nb[q], d = (pos[m * 3] - v[0]) ** 2 + (pos[m * 3 + 1] - v[1]) ** 2 + (pos[m * 3 + 2] - v[2]) ** 2, w = Math.max(q < off[c] ? 1e-6 : 0, 1 - d / r2) ** 2;
    sum += w * H[m]; all += w;
  }
  return sum / all - W.sea;
}
export interface HeightRange { lo: number; hi: number }
/** Runde Grenzen, zwischen denen alle Höhen liegen */
export function heightRange(W: World): HeightRange {
  let lo = 0, hi = 0;
  for (const h of W.f.height) { lo = Math.min(lo, h - W.sea); hi = Math.max(hi, h - W.sea); }
  return { lo: Math.floor(lo / 500) * 500, hi: Math.max(500, Math.ceil(hi / 500) * 500) };
}
/** Eine Zeile der Höhenkarte in 16 Bit, dunkelste Stelle = `lo`, hellste = `hi` */
export function heightRow(S: Sphere, W: World, R: HeightRange, y: number, w: number, out: Uint16Array, h = w / 2) {
  const lat = (0.5 - (y + 0.5) / h) * Math.PI;
  for (let x = 0; x < w; x++) out[x] = Math.round(Math.min(1, Math.max(0, (heightAt(S, W, fromLonLat(((x + 0.5) / w - 0.5) * 2 * Math.PI, lat)) - R.lo) / (R.hi - R.lo))) * 65535);
}

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12), view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let c = 0xffffffff;
  for (let i = 4; i < out.length - 4; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  view.setUint32(out.length - 4, (c ^ 0xffffffff) >>> 0);
  return out;
}
const NOTE = 'Weltenbau Hoehen';
/** Graues PNG mit 16 Bit. `raw`: je Zeile ein Filterbyte und die Werte, höheres Byte zuerst. */
export async function greyPng(raw: Uint8Array, w: number, h: number, R: HeightRange): Promise<Blob> {
  const head = new Uint8Array(13), view = new DataView(head.buffer);
  view.setUint32(0, w); view.setUint32(4, h); head[8] = 16;
  const packed = new Uint8Array(await new Response(new Blob([raw as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  return new Blob([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10), chunk('IHDR', head), chunk('tEXt', new TextEncoder().encode(`${NOTE}\0${R.lo} ${R.hi}`)), chunk('IDAT', packed), chunk('IEND', new Uint8Array())] as BlobPart[], { type: 'image/png' });
}
/** Liest aus einer eigenen Höhenkarte, welche Höhen Schwarz und Weiß bedeuten. */
export function readRange(bytes: Uint8Array): HeightRange | undefined {
  const m = new RegExp(`${NOTE}\\0(-?\\d+) (\\d+)`).exec(new TextDecoder('latin1').decode(bytes.subarray(0, 400)));
  return m && +m[1] < +m[2] ? { lo: +m[1], hi: +m[2] } : undefined;
}

/* ---------- Umrisse ---------- */

type Ring = [number, number][];
export type Shape = Ring[][];
/**
 * Umrisse gleicher Nummern auf einem Gitter aus Länge und Breite, −1 gehört zu nichts. Gemeinsame Grenzen werden
 * nur einmal geglättet, darum passen Nachbarn ohne Lücke aneinander.
 */
export function outlines(id: Int32Array, w: number, h: number): Map<number, Shape> {
  const W1 = w + 1, at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -2 : id[y * w + x]);
  // Laufrichtungen: rechts, unten, links, oben (Bild: y nach unten). Das Gebiet liegt immer rechts davon
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  // Zelle rechts der Laufrichtung, wenn man am Gitterpunkt (x, y) in Richtung d losgeht
  const right = (x: number, y: number, d: number) => at(x - (d === 1 || d === 2 ? 1 : 0), y - (d === 2 || d === 3 ? 1 : 0));
  const left = (x: number, y: number, d: number) => at(x - (d === 2 || d === 3 ? 1 : 0), y - (d === 0 || d === 3 ? 1 : 0));
  const knot = (x: number, y: number) => { const a = at(x - 1, y - 1), b = at(x, y - 1), c = at(x - 1, y), d = at(x, y); return new Set([a, b, c, d]).size > 2 || (a === d && b === c && a !== b); };
  const used = new Uint8Array(W1 * (h + 1) * 4), rings = new Map<number, Ring[]>();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const me = at(x, y);
    // Obere Kante der Zelle, nach rechts laufend liegt die Zelle rechts
    if (me < 0 || at(x, y - 1) === me || used[(y * W1 + x) * 4]) continue;
    const path: Ring = [], stops: number[] = [];
    let px = x, py = y, d = 0;
    do {
      used[(py * W1 + px) * 4 + d] = 1;
      if (knot(px, py)) stops.push(path.length);
      path.push([px, py]);
      px += DX[d]; py += DY[d];
      // Am rechten Rand entlang: erst rechts abbiegen, dann geradeaus, dann links
      for (const t of [1, 0, 3, 2]) { const e = (d + t) % 4; if (right(px, py, e) === me && left(px, py, e) !== me) { d = e; break; } }
    } while (px !== x || py !== y || d !== 0);
    const smooth = simplify(path, stops);
    if (smooth.length > 2) { const l = rings.get(me); if (l) l.push(smooth); else rings.set(me, [smooth]); }
  }
  const out = new Map<number, Shape>();
  for (const [k, list] of rings) {
    const area = (r: Ring) => r.reduce((s, [a, b], i) => { const [c, e] = r[(i + 1) % r.length]; return s + a * e - c * b; }, 0) / 2;
    // Im Bild zeigt y nach unten: Außenringe laufen hier mit positiver Fläche
    const outer = list.filter((r) => area(r) > 0).sort((a, b) => area(b) - area(a)), shape: Shape = outer.map((r) => [r]);
    for (const hole of list) if (area(hole) < 0) for (let i = shape.length - 1; i >= 0; i--) if (within(hole, shape[i][0])) { shape[i].push(hole); break; }
    // In Kartendaten laufen Außenringe gegen den Uhrzeigersinn, dafür sorgt schon das umgedrehte y
    const geo = ([a, b]: [number, number]): [number, number] => [+((a / w) * 360 - 180).toFixed(3), +(90 - (b / h) * 180).toFixed(3)];
    out.set(k, shape.map((p) => p.map((r) => { const q = r.map(geo).reverse(); return [...q, q[0]] as Ring; })));
  }
  return out;
}
/** Liegt der größere Teil der Ecken in dem Ring? Ein Loch darf den Rand berühren. */
function within(r: Ring, ring: Ring): boolean {
  let inside = 0;
  for (const [x, y] of r) { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) odd = !odd; } if (odd) inside++; }
  return inside * 2 > r.length;
}
/** Vereinfacht jede Strecke zwischen zwei Knoten für sich und immer in derselben Richtung. */
function simplify(path: Ring, stops: number[]): Ring {
  const n = path.length;
  if (!stops.length) {
    // Insel: Der Anfang muss für beide Seiten gleich sein, also die Ecke ganz links oben und die fernste dazu
    let a = 0, b = 0, far = -1;
    for (let i = 1; i < n; i++) if (path[i][1] < path[a][1] || (path[i][1] === path[a][1] && path[i][0] < path[a][0])) a = i;
    for (let i = 0; i < n; i++) { const g = (path[i][0] - path[a][0]) ** 2 + (path[i][1] - path[a][1]) ** 2, o = path[b]; if (g > far || (g === far && (path[i][1] < o[1] || (path[i][1] === o[1] && path[i][0] < o[0])))) { far = g; b = i; } }
    stops = [Math.min(a, b), Math.max(a, b)];
  }
  const out: Ring = [];
  stops.forEach((from, k) => {
    const to = stops[(k + 1) % stops.length], part: Ring = [];
    for (let i = from; ; i = (i + 1) % n) { part.push(path[i]); if (i === to && part.length > 1) break; }
    const a = part[0], b = part[part.length - 1], turn = a[1] > b[1] || (a[1] === b[1] && a[0] > b[0]);
    if (turn) part.reverse();
    const s = thin(part); if (turn) s.reverse();
    s.pop(); out.push(...s);
  });
  return out;
}
/** Lässt Ecken weg, die weniger als einen Gitterschritt neben der geraden Linie liegen (Douglas und Peucker). */
function thin(p: Ring): Ring {
  const keep = new Uint8Array(p.length), stack: [number, number][] = [[0, p.length - 1]]; keep[0] = keep[p.length - 1] = 1;
  while (stack.length) {
    const [i, j] = stack.pop()!, [ax, ay] = p[i], dx = p[j][0] - ax, dy = p[j][1] - ay, l = Math.hypot(dx, dy);
    let far = 0.95, k = -1;
    for (let m = i + 1; m < j; m++) { const g = l ? Math.abs((p[m][0] - ax) * dy - (p[m][1] - ay) * dx) / l : Math.hypot(p[m][0] - ax, p[m][1] - ay); if (g > far) { far = g; k = m; } }
    if (k > 0) { keep[k] = 1; stack.push([i, k], [k, j]); }
  }
  return p.filter((_, i) => keep[i]);
}

/* ---------- Kartendaten ---------- */

interface Feature { type: 'Feature'; properties: Record<string, unknown>; geometry: { type: string; coordinates: unknown } }
const deg = (S: Sphere, c: number): [number, number] => { const [a, b] = toLonLat(S.at(c)); return [+((a * 180) / Math.PI).toFixed(3), +((b * 180) / Math.PI).toFixed(3)]; };
/** Linie über Zellen, an der Datumsgrenze geteilt */
function line(S: Sphere, cells: ArrayLike<number>): { type: string; coordinates: unknown } {
  const parts: [number, number][][] = [[]];
  for (let i = 0; i < cells.length; i++) {
    const p = deg(S, cells[i]), l = parts[parts.length - 1], q = l[l.length - 1];
    if (q && Math.abs(q[0] - p[0]) > 180) {
      const side = q[0] > 0 ? 180 : -180, run = p[0] + 2 * side - q[0], lat = +(q[1] + ((p[1] - q[1]) * (side - q[0])) / (run || 1)).toFixed(3);
      l.push([side, lat]); parts.push([[-side, lat], p]);
    } else l.push(p);
  }
  const good = parts.filter((l) => l.length > 1);
  return good.length === 1 ? { type: 'LineString', coordinates: good[0] } : { type: 'MultiLineString', coordinates: good };
}
/** Alles, was auf der Karte steht, als GeoJSON. Jedes Teil trägt in `art`, was es ist. `say` setzt Namen in Texte mit Platzhaltern ein, Kriege heißen zum Beispiel „Krieg um {c:12}“. */
export function geoData(S: Sphere, W: World, A?: Age, N?: Nature, L?: { places: Places; names: Map<number, string> }, say: (t: string) => string = (t) => t): { type: 'FeatureCollection'; name: string; features: Feature[] } {
  const w = 1440, h = 720, cell = new Int32Array(w * h), f: Feature[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = fromLonLat(((x + 0.5) / w - 0.5) * 2 * Math.PI, (0.5 - (y + 0.5) / h) * Math.PI), c = S.locate(v[0], v[1], v[2]);
    cell[y * w + x] = heightAt(S, W, v) > 0 ? c : -1;
  }
  const area = (art: string, of: (c: number) => number, about: (id: number) => Record<string, unknown>) => {
    for (const [id, shape] of outlines(cell.map((c) => (c < 0 ? -1 : of(c))), w, h)) if (shape.length) f.push({ type: 'Feature', properties: { art, ...about(id) }, geometry: { type: 'MultiPolygon', coordinates: shape } });
  };
  const point = (art: string, c: number, about: Record<string, unknown>, at?: [number, number]) => f.push({ type: 'Feature', properties: { art, ...about }, geometry: { type: 'Point', coordinates: at ?? deg(S, c) } });
  area('Land', () => 0, () => ({}));
  const nameOf = (p?: Place) => (p && L?.names.has(p.id) ? { name: L.names.get(p.id) } : {});
  if (N) {
    const { to, flow, order } = N.rivers, seen = new Uint8Array(S.n), wet = (c: number) => flow[c] >= RIVER && W.f.height[c] > W.sea;
    // Benannte Flüsse als eine Linie von der Quelle bis zur Mündung, danach die kleinen Bäche dazwischen
    for (const p of L?.places.list ?? []) if (p.kind === PlaceKind.Fluss) {
      const end = to[p.cell];
      for (const c of p.cells) seen[c] = 1;
      f.push({ type: 'Feature', properties: { art: 'Fluss', ...nameOf(p), wasser: Math.round(flow[p.cell]), laenge: Math.round(p.length) }, geometry: line(S, end < 0 ? p.cells : [...p.cells, end]) });
    }
    for (const s of order) if (wet(s) && !seen[s]) {
      const run = [s]; seen[s] = 1; let most = flow[s];
      for (let c = to[s]; c >= 0; c = to[c]) { run.push(c); most = Math.max(most, flow[c]); if (seen[c] || !wet(c)) break; seen[c] = 1; }
      if (run.length > 1) f.push({ type: 'Feature', properties: { art: 'Fluss', wasser: Math.round(most) }, geometry: line(S, run) });
    }
  }
  if (L) for (const p of L.places.list) if (p.kind !== PlaceKind.Fluss && L.names.has(p.id)) point(PLACE_WORDS[p.kind], p.cell, { ...nameOf(p), flaeche: Math.round(p.area) });
  if (A) {
    area('Reich', (c) => (A.owner[c] < A.realms.length && alive(A.realms[A.owner[c]]) ? A.owner[c] : -1), (id) => { const r = A.realms[id]; return { name: r.name, farbe: r.color, staatsform: GOVS[r.gov], herrscher: r.ruler.name, hauptstadt: A.cities[r.capital]?.name, volk: A.cultures[r.culture]?.name, heer: Math.round(r.army), seit: r.founded }; });
    if (A.provinces) area('Provinz', (c) => countyOf(A, c), (id) => { const p = A.provinces![id]; return { name: p.name, reich: realmOf(A, p).name, hauptort: A.cities[p.seat].name, seit: p.since }; });
    for (const c of A.cities) if (alive(c)) point('Stadt', c.cell, townRow(A, c.id));
    for (const r of A.routes) if (r.cells.length > 1) f.push({ type: 'Feature', properties: { art: 'Handelsweg', von: A.cities[r.a].name, nach: A.cities[r.b].name, tage: Math.round(r.days), see: r.sea, wert: Math.round(r.worth) }, geometry: line(S, r.cells) });
    for (const k of A.wars) for (const b of k.battles) point('Schlacht', b.cell, { krieg: say(k.name), jahr: b.year });
    for (const n of A.nests ?? []) if (alive(n)) point('Piratennest', n.cell, { name: n.name, anfuehrer: n.captain });
  }
  for (const n of W.notes) { const [a, b] = toLonLat(n.at); point('Notiz', 0, { name: n.title, text: n.text }, [+((a * 180) / Math.PI).toFixed(3), +((b * 180) / Math.PI).toFixed(3)]); }
  return { type: 'FeatureCollection', name: W.name, features: f };
}
const townRow = (A: Age, id: number) => { const c = A.cities[id]; return { name: c.name, reich: A.realms[c.realm]?.name ?? '', provinz: c.prov === undefined ? '' : A.provinces?.[c.prov]?.name ?? '', volk: A.cultures[c.culture]?.name ?? '', rasse: A.races[A.cultures[c.culture]?.race]?.name ?? '', glaube: A.faiths[c.faith]?.name ?? '', einwohner: Math.round(c.pop), hauptstadt: A.realms[c.realm]?.capital === c.id, hafen: c.port, mauern: c.walls !== undefined, gegruendet: c.founded }; };

/** Tabelle, wie sie Excel in deutscher Einstellung öffnet: Strichpunkt, Komma vor den Nachkommastellen, Kennung am Anfang */
export function table(rows: Record<string, unknown>[]): string {
  if (!rows.length) return '\ufeff';
  const cell = (v: unknown) => {
    if (typeof v === 'number') return String(v).replace('.', ',');
    if (typeof v === 'boolean') return v ? 'ja' : 'nein';
    // Ein Name, der wie eine Formel beginnt, soll keine werden
    const t = String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1");
    return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  return '\ufeff' + [Object.keys(rows[0]), ...rows.map((r) => Object.values(r))].map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
}
export function townTable(S: Sphere, A: Age): string {
  return table(A.cities.filter(alive).sort((a, b) => b.pop - a.pop).map((c) => { const [lon, lat] = deg(S, c.cell); return { ...townRow(A, c.id), laenge: lon, breite: lat }; }));
}
/** Benannte Berge, Flüsse, Meere und Wälder mit Größe und Lage */
export function natureTable(S: Sphere, L: { places: Places; names: Map<number, string> }): string {
  return table(L.places.list.filter((p) => L.names.has(p.id)).sort((a, b) => a.kind - b.kind || b.area - a.area).map((p) => { const [lon, lat] = deg(S, p.cell); return { name: L.names.get(p.id), art: PLACE_WORDS[p.kind], flaeche_km2: Math.round(p.area), laenge_km: Math.round(p.length), laenge: lon, breite: lat }; }));
}
export function warTable(A: Age, say: (t: string) => string): string {
  const side = (l: number[]) => l.map((r) => A.realms[r]?.name ?? '').join(', ');
  return table(A.wars.map((k) => ({ name: say(k.name), beginn: k.start, ende: k.end ?? '', angreifer: side(k.sides[0]), verteidiger: side(k.sides[1]), schlachten: k.battles.length, tote: Math.round(k.dead) })));
}
/** `say` macht aus dem Text mit Platzhaltern einen Satz */
export function chronicleTable(log: { year: number; text: string; weight: number }[], say: (t: string) => string): string {
  return table(log.map((e) => ({ jahr: e.year, bedeutung: e.weight >= 3 ? 'Weltereignis' : e.weight === 2 ? 'wichtig' : 'Randnotiz', ereignis: say(e.text) })));
}
export function realmTable(A: Age): string {
  return table(A.realms.filter(alive).map((r) => {
    const towns = A.cities.filter((c) => alive(c) && c.realm === r.id);
    return { name: r.name, staatsform: GOVS[r.gov], herrscher: r.ruler.name, haus: r.ruler.house, hauptstadt: A.cities[r.capital]?.name ?? '', volk: A.cultures[r.culture]?.name ?? '', glaube: A.faiths[r.faith]?.name ?? '', staedte: towns.length, einwohner: Math.round(towns.reduce((s, c) => s + c.pop + c.rural, 0)), heer: Math.round(r.army), schatz: Math.round(r.gold), gegruendet: r.founded };
  }));
}
