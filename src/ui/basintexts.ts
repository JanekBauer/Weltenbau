/** Flussgebiete zum Lesen: Meere, in die das Land entwässert, Wasserscheiden und die Reise eines Flusses */
import type { Session } from '../app/session';
import { TONES, findBasins, wayOut, type Basin, type Basins } from '../core/basins';
import { courseOf, kmAt, spotAt, type Course } from '../core/course';
import { alive } from '../core/history/types';
import { BIOME_NAMES, Biome } from '../core/land';
import type { Nature } from '../core/nature';
import { PlaceKind as K, PLACE_WORDS, outline, type Place } from '../core/places';
import type { Vec3 } from '../core/vec';
import { BIOME_COLORS } from '../view/shaders';
import { coords } from './describe';
import { h, nf } from './dom';
import type { Row } from './layers';
import { alike, placesOf } from './places';

/** Ein Ziel des Wassers: ein Meer, oder das Landesinnere, wo es verdunstet */
export interface Drain { name: string; color: string; /** Ort des Meers, sonst null */ place: Place | null; share: number; basins: Basin[] }
interface Drains { B: Basins; drains: Drain[]; /** Ziel je Flussgebiet */ to: number[] }
/** Kräftige Farben für die größten Ziele, dann Grau für den Rest */
const HUES = ['#3f7fb5', '#c8643c', '#4f9a5b', '#8a63b0', '#c9a030', '#3a9d9a', '#b8527c', '#7d8a4a'], REST = '#8b9ba2', SHUT = '#d9b382';
/** Sammelzeile der Legende für alle kleineren Ziele */
export const REST_DRAIN = { color: REST, id: 999 };
const made = new WeakMap<Nature, { sea: number; names: unknown; got: Drains }>();

export function drainsOf(s: Session): Drains | null {
  const N = s.nature, w = s.world, L = placesOf(s);
  if (!N || !L || N.climate.rain.length !== w.cells) return null;
  const old = made.get(N);
  if (old && old.sea === w.sea && old.names === L) return old.got;
  const B = old && old.sea === w.sea ? old.got.B : findBasins(s.sphere, w, N), by = new Map<number, Drain & { size: number }>(), land = B.list.reduce((a, b) => a + b.size, 0) || 1, key: number[] = [];
  for (const b of B.list) {
    const place = b.sea < 0 ? null : L.places.of(b.sea).find((p) => p.kind === K.Ozean || p.kind === K.Meer) ?? null, id = b.sea < 0 ? -1 : place?.id ?? -2;
    let d = by.get(id);
    if (!d) by.set(id, (d = { name: id === -1 ? 'Kein Meer, das Wasser verdunstet' : !place ? 'Kleine Meere' : L.names.get(place.id) ?? `${PLACE_WORDS[place.kind]} bei ${coords(place.at)}`, color: '', place, share: 0, basins: [], size: 0 }));
    d.basins.push(b); d.size += b.size; key.push(id);
  }
  const drains = [...by.entries()].sort((a, b) => b[1].size - a[1].size); let i = 0;
  for (const [id, d] of drains) { d.share = d.size / land; d.color = id === -1 ? SHUT : HUES[i++] ?? REST; }
  const rank = new Map(drains.map(([id], k) => [id, k])), got: Drains = { B, drains: drains.map(([, d]) => d), to: key.map((id) => rank.get(id)!) };
  made.set(N, { sea: w.sea, names: L, got });
  return got;
}
const mix = (hex: string, to: number, t: number) => [1, 3, 5].reduce((a, i) => { const v = parseInt(hex.slice(i, i + 2), 16); return a * 256 + Math.round(v + (to - v) * t); }, 0);
/** Farbe je Flussgebiet: der Ton des Meers, heller oder dunkler als die Nachbarn */
export function basinColors(s: Session): Uint32Array {
  const D = drainsOf(s), out = new Uint32Array(s.world.cells);
  if (!D) return out;
  const tint = D.B.list.map((b, i) => { const t = b.size * cellKm(s) < 40000 ? 0.62 : b.tone / (TONES - 1), hex = D.drains[D.to[i]].color; return t < 0.5 ? mix(hex, 20, 0.36 * (0.5 - t) * 2) : mix(hex, 255, 0.5 * (t - 0.5) * 2); });
  D.B.of.forEach((b, c) => { if (b >= 0) out[c] = tint[b]; });
  return out;
}
const lines = new WeakMap<Drains, Vec3[][]>();
/** Große Wasserscheiden: Linien an Land zwischen Gebieten, die in verschiedene Meere fließen */
export function divides(s: Session): Vec3[][] {
  const D = drainsOf(s);
  if (!D) return [];
  let l = lines.get(D);
  if (!l) {
    const { of } = D.B, sets = D.drains.map(() => new Set<number>());
    of.forEach((b, c) => { if (b >= 0) sets[D.to[b]].add(c); });
    // Jede Linie nur einmal, von der Seite mit der kleineren Nummer. Kurze Stücke an Landzungen stören nur.
    lines.set(D, (l = sets.flatMap((mine, k) => outline(s.sphere, mine, (_, o) => of[o] >= 0 && D.to[of[o]] > k)).filter((x) => x.length > 4)));
  }
  return l;
}
const pct = (v: number) => (v < 0.01 ? 'unter 1 %' : `${Math.round(v * 100)} %`);
export function drainRows(s: Session, look?: (cell: number) => void): Row[] {
  const D = drainsOf(s);
  if (!D) return [];
  const list = D.drains.map((d, i) => ({ ...d, i })).filter((d) => d.color !== REST), rest = D.drains.filter((d) => d.color === REST);
  return [...list.map((d): Row => [d.color, `${d.name}, ${pct(d.share)}`, look && (() => look(d.basins[0].mouth)), d.i]), ...(rest.length ? [[REST, `Andere Meere, ${pct(rest.reduce((a, d) => a + d.share, 0))}`, undefined, REST_DRAIN.id] as Row] : [])];
}

const AREAS: [number, string][] = [[185000, 'das des Rheins'], [817000, 'das der Donau'], [1.36e6, 'das der Wolga'], [1.8e6, 'das des Jangtse'], [3.2e6, 'das des Mississippi'], [4e6, 'das des Kongos'], [7e6, 'das des Amazonas']];
const RANKS = ['größte', 'zweitgrößte', 'drittgrößte', 'viertgrößte', 'fünftgrößte'];
const round = (v: number) => nf.format(+v.toPrecision(2)), cellKm = (s: Session) => 510.07e6 / s.world.cells;
/** Ein Stück Treibholz schafft auf dem Mississippi die 3.770 km bis zum Meer in etwa 90 Tagen */
const days = (km: number) => { const d = km / 42; return d < 1.5 ? 'einen Tag' : d < 14 ? `${Math.round(d)} Tage` : d < 60 ? `${Math.round(d / 7)} Wochen` : `${Math.round(d / 30)} Monate`; };

/** Wohin der Regen fließt, der an dieser Stelle fällt. Leer im Meer. */
export function basinText(s: Session, c: number): { text: string[]; river: Place | null } | null {
  const D = drainsOf(s), i = D ? D.B.of[c] : -1;
  if (!D || i < 0) return null;
  const { sphere: S } = s, b = D.B.list[i], d = D.drains[D.to[i]], km = wayOut(S, s.nature!, c), L = placesOf(s)!, main = L.places.list.find((p) => p.kind === K.Fluss && p.cell === b.mouth) ?? null, area = b.size * cellKm(s), text: string[] = [];
  const called = (x: Drain) => (x.place ? (L.names.has(x.place.id) ? `ins Meer ${x.name}` : 'in ein anderes Meer') : 'in ein Becken ohne Weg zum Meer');
  const far = km < S.spacingKm * 1.5 ? 'Regen, der hier fällt, ist schnell am Ziel.' : `Regen, der hier fällt, hat rund ${round(km)} km vor sich. Ein Stück Treibholz wäre etwa ${days(km)} unterwegs.`;
  text.push(`${far} ${d.place ? `Am Ende fließt er ${L.names.has(d.place.id) ? `ins Meer ${d.name}` : 'ins Meer'}.` : 'Ein Meer erreicht er nie. Er sammelt sich an der tiefsten Stelle des Beckens und verdunstet, so wie am Kaspischen Meer oder am Tschadsee. Auf der Erde gilt das für etwa ein Sechstel des Landes.'}`);
  if (main || i < RANKS.length) { const like = alike(AREAS, area, 'groß'); text.push(`Das ganze Flussgebiet umfasst ${round(area)} km²${i < RANKS.length ? ` und ist das ${RANKS[i]} dieser Welt` : ''}${like ? `, ${like}` : ''}.`); }
  const other = new Set<number>(), beside = new Set<number>();
  for (let q = S.off[c]; q < S.off[c + 1]; q++) { const o = D.B.of[S.nb[q]]; if (o >= 0 && o !== i) { beside.add(o); if (D.to[o] !== D.to[i]) other.add(D.to[o]); } }
  if (other.size > 1) text.push('Hier treffen sich drei Welten des Wassers. Je nachdem, auf welche Seite ein Tropfen fällt, endet er in einem von drei Zielen. Auf der Erde gibt es so einen Punkt am Triple Divide Peak in den Rocky Mountains.');
  else if (other.size) text.push(`Hier verläuft eine große Wasserscheide. Ein paar Schritte weiter fließt der Regen ${called(D.drains[[...other][0]])}. Wer Boote über so einen Rücken trägt, wechselt von einem Meer zum anderen, wie einst die Waräger zwischen Ostsee und Schwarzem Meer.`);
  else if (beside.size) text.push('Hier verläuft eine Wasserscheide: Nebenan sammelt ein anderer Fluss den Regen, beide enden aber im selben Meer.');
  return { text, river: main };
}

/** Landschaften entlang eines Flusses, kurze Stücke zählen zum vorigen */
export function reaches(biome: ArrayLike<number>, cells: number[]): { biome: number; from: number; to: number }[] {
  const out: { biome: number; from: number; to: number }[] = [], least = Math.max(2, cells.length * 0.08);
  cells.forEach((c, i) => { const last = out[out.length - 1]; if (last && last.biome === biome[c]) last.to = i + 1; else out.push({ biome: biome[c], from: i, to: i + 1 }); });
  for (let k = 0; k < out.length && out.length > 1;) {
    if (out[k].to - out[k].from >= least) { k++; continue; }
    if (k) out[k - 1].to = out[k].to; else out[1].from = 0;
    out.splice(k, 1);
    // Gleiche Stücke, die sich nun berühren, gehören zusammen
    if (k && out[k] && out[k - 1].biome === out[k].biome) { out[k - 1].to = out[k].to; out.splice(k, 1); }
  }
  return out;
}
/** „durch Nadelwald“, „über das Eis“ */
const THROUGH: Partial<Record<number, string>> = { [Biome.Savanne]: 'durch die Savanne', [Biome.Wueste]: 'durch die Wüste', [Biome.Steppe]: 'durch die Steppe', [Biome.Tundra]: 'durch die Tundra', [Biome.Eis]: 'unter dem Eis hindurch', [Biome.Fels]: 'durch das Hochgebirge', [Biome.Sumpf]: 'durch Sümpfe', [Biome.Grasland]: 'durch Grasland' };
const through = (b: number) => THROUGH[b] ?? `durch ${BIOME_NAMES[b]}`;

/** Die Reise eines Flusses: Höhe und Tiefe an jeder Stelle, dazu die Landschaften und ein paar Sätze */
export function riverCourse(s: Session, p: Place, from: Vec3 | null, mark: (d: Vec3) => void): HTMLElement[] {
  const N = s.nature!, D = drainsOf(s), cells = p.cells, run = courseOf(s.sphere, s.world, N, p), n = cells.length, R = reaches(N.land.biome, cells), top = run[0].up, text: string[] = [], out = reader(s, run, R, from, mark);
  if (n > 2) {
    const km = (i: number) => (p.length * i) / n, parts = R.map((r, i) => `${i && i === R.length - 1 ? 'und zuletzt ' : i ? 'dann ' : ''}rund ${round(km(r.to - r.from))} km ${through(r.biome)}`);
    text.push(R.length > 1 ? `Von der Quelle in ${meter(top)} Höhe fließt er ${parts.length > 5 ? `${parts.slice(0, 4).join(', ')} und weiter durch wechselndes Land` : parts.join(', ').replace(', und', ' und')}.` : `Von der Quelle in ${meter(top)} Höhe bis zum Ende fließt er ${through(R[0].biome)}.`);
    const half = p.length - (run.find((x) => x.up < top / 2)?.km ?? p.length);
    if (half > 0 && top > 400) text.push(half < p.length * 0.35 ? `Die Hälfte seiner Höhe verliert er schon auf den ersten ${round(Math.max(half, 10))} km. Im Oberlauf gräbt er sich ein, danach trägt er den Schutt nur noch fort und lagert ihn im Flachland ab.` : 'Er fällt nicht gleichmäßig, sondern hat noch weit unten steile Strecken. Solche Flüsse sind meist jung, das Land hat sich unter ihnen gehoben. Mit der Zeit gleichen sie die Stufen aus.');
  }
  text.push(`Ein Stück Treibholz braucht von der Quelle bis zur Mündung etwa ${days(p.length)}.`);
  const A = s.age, b = D ? D.B.of[p.cell] : -1;
  if (A && D && b >= 0 && D.B.list[b].mouth === p.cell) {
    const held = new Map<number, number>(); let all = 0;
    D.B.of.forEach((o, c) => { if (o === b) { all++; const r = A.realms[A.owner[c]]; if (r && alive(r)) held.set(r.id, (held.get(r.id) ?? 0) + 1); } });
    const big = [...held].filter(([, v]) => v > all * 0.03).sort((x, y) => y[1] - x[1]);
    if (big.length > 1) text.push(`${nf.format(big.length)} Reiche teilen sich sein Wasser, den größten Teil hält ${A.realms[big[0][0]].name} mit ${pct(big[0][1] / all)} des Gebiets. Wer oben sitzt, bestimmt mit, was unten ankommt.`);
    else if (big.length && big[0][1] > all * 0.9) text.push(`Fast das ganze Flussgebiet gehört zu ${A.realms[big[0][0]].name}. Auf dem Fluss reisen Waren dort ohne fremden Zoll.`);
  }
  return [h('h3', {}, 'Von der Quelle zur Mündung'), ...out, ...text.map((t) => h('p', {}, t))];
}
const meter = (v: number) => `${nf.format(v < 100 ? Math.round(v) : Math.round(v / 10) * 10)} m`;
const NS = 'http://www.w3.org/2000/svg';
/** Bild des Laufs mit Regler. Die Kilometer zählen ab der Mündung. */
function reader(s: Session, run: Course, R: ReturnType<typeof reaches>, from: Vec3 | null, mark: (d: Vec3) => void): HTMLElement[] {
  const W = 320, T = 92, B = 34, long = run[0].km, el = (tag: string, a: Record<string, string | number>, text?: string) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, String(a[k])); if (text) e.textContent = text; return e; };
  const top = Math.max(100, run[0].up), deep = Math.max(...run.map((x) => x.deep)) * 1.25, x = (km: number) => (1 - km / long) * W, y = (v: number) => 12 + (1 - v / top) * (T - 18), z = (v: number) => T + 6 + (v / deep) * B, f = (v: number) => v.toFixed(1);
  const svg = el('svg', { viewBox: `0 0 ${W} ${T + B + 26}`, 'aria-hidden': 'true' });
  svg.append(el('rect', { width: W, height: T, fill: '#e6f0f3' }));
  for (const r of R) { const pts = run.slice(r.from, r.to + 1); svg.append(el('path', { d: `M${f(x(pts[0].km))} ${T}L${pts.map((q) => `${f(x(q.km))} ${f(y(q.up))}`).join('L')}L${f(x(pts[pts.length - 1].km))} ${T}Z`, fill: BIOME_COLORS[r.biome] })); }
  svg.append(el('path', { d: `M${run.map((q) => `${f(x(q.km))} ${f(y(q.up))}`).join('L')}`, fill: 'none', stroke: '#1c6ea4', 'stroke-width': 2.4, 'stroke-linejoin': 'round' }));
  svg.append(el('path', { d: `M0 ${T + 6}L${run.map((q) => `${f(x(q.km))} ${f(z(q.deep))}`).join('L')}L${W} ${T + 6}Z`, fill: '#3b87b5' }));
  // Höhenlinien mit Zahlen, dazu die Höhe der Quelle
  const lift = [50, 100, 200, 250, 500, 1000, 2000].find((v) => top / v <= 3.6) ?? 2500, scale = { 'font-size': 11, 'font-family': '"Alegreya Sans", sans-serif', fill: '#46606d', stroke: '#e6f0f3', 'stroke-width': 2.5, 'paint-order': 'stroke' };
  for (let v = lift; v < top * 0.97; v += lift) svg.append(el('line', { x1: 0, x2: W, y1: f(y(v)), y2: f(y(v)), stroke: '#46606d', 'stroke-width': 0.6, 'stroke-dasharray': '2 3', opacity: 0.7 }), el('text', { x: W - 3, y: f(y(v) - 2), 'text-anchor': 'end', ...scale }, `${nf.format(v)} m`));
  const words = { 'font-size': 13, 'font-family': '"Alegreya Sans", sans-serif' };
  svg.append(el('text', { x: W - 5, y: T + 21, 'text-anchor': 'end', ...words, fill: '#fff' }, 'Tiefe'), el('text', { x: 0, y: T + B + 21, ...words, fill: '#46606d' }, `Quelle, km ${nf.format(Math.round(long))}`), el('text', { x: W, y: T + B + 21, 'text-anchor': 'end', ...words, fill: '#46606d' }, 'Mündung, km 0'));
  const line = el('line', { y1: 0, y2: T + 6 + B, stroke: '#b01657', 'stroke-width': 1.6 }), dot = el('circle', { r: 4.5, fill: '#b01657', stroke: '#fff', 'stroke-width': 1.5 }); svg.append(line, dot);
  const say = h('p', { class: 'reading', 'aria-live': 'polite' }), L = placesOf(s), biome = s.nature!.land.biome, step = long > 200 ? 10 : 1;
  const knob = h('input', { type: 'range', min: 0, max: Math.floor(long / step) * step, step, dir: 'rtl', 'aria-label': 'Kilometer bis zur Mündung' });
  const show = (km: number, move: boolean) => {
    const q = spotAt(run, km), lake = L?.places.of(q.cell).find((o) => o.kind === K.See);
    knob.value = String(km); knob.setAttribute('aria-valuetext', `Kilometer ${Math.round(km)}, ${Math.round(q.up)} m hoch`);
    for (const a of ['x1', 'x2']) line.setAttribute(a, f(x(q.km))); dot.setAttribute('cx', f(x(q.km))); dot.setAttribute('cy', f(y(q.up)));
    say.replaceChildren(h('b', {}, `Kilometer ${nf.format(Math.round(q.km))}: ${nf.format(Math.round(q.up))} m über dem Meer`), h('span', {}, `Etwa ${nf.format(+q.deep.toFixed(1))} m tief, ${round(q.wide)} m breit, ${round(q.flow)} m³ Wasser je Sekunde. ${BIOME_NAMES[biome[q.cell]] && biome[q.cell] ? `Am Ufer: ${BIOME_NAMES[biome[q.cell]]}${lake && L ? `, hier liegt ${L.names.get(lake.id) ?? 'ein See'}` : ''}.` : ''}`));
    if (move) mark(q.at);
  };
  knob.addEventListener('input', () => show(+knob.value, true));
  const pick = (e: PointerEvent) => { const b = svg.getBoundingClientRect(); show(Math.max(0, Math.min(long, long * (1 - (e.clientX - b.left) / b.width))), true); };
  (svg as SVGElement).addEventListener('pointerdown', (e) => { svg.setPointerCapture(e.pointerId); pick(e); });
  (svg as SVGElement).addEventListener('pointermove', (e) => { if (svg.hasPointerCapture(e.pointerId)) pick(e); });
  show(from ? kmAt(run, from) : long / 2, false);
  const kinds = [...new Set(R.map((r) => r.biome))], gap = [10, 20, 50, 100, 200, 250, 500, 1000].find((v) => long / v <= 12) ?? 2000, rows = [long, ...Array.from({ length: Math.ceil(long / gap) }, (_, i) => i * gap).reverse()].map((km) => spotAt(run, km));
  return [h('figure', { class: 'section course' }, say, svg as unknown as HTMLElement, knob, h('figcaption', { class: 'swatches' }, ...kinds.map((b) => h('span', {}, h('i', { style: `background:${BIOME_COLORS[b]}` }), BIOME_NAMES[b])))),
    h('details', {}, h('summary', {}, 'Werte als Tabelle'), h('table', { class: 'coursetable' }, h('thead', {}, h('tr', {}, ...['Kilometer', 'Höhe', 'Tiefe', 'Breite'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', {}, ...rows.map((q) => h('tr', {}, ...[nf.format(Math.round(q.km)), `${nf.format(Math.round(q.up))} m`, `${nf.format(+q.deep.toFixed(1))} m`, `${round(q.wide)} m`].map((t) => h('td', {}, t)))))))];
}
