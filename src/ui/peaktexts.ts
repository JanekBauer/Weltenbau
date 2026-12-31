/** Gipfel und Pässe zum Lesen, dazu die Silhouette eines Gebirges */
import type { Session } from '../app/session';
import { LAPSE } from '../core/climate';
import { nearLine } from '../core/course';
import { alive } from '../core/history/types';
import { peaksOf } from '../core/peaks';
import { PlaceKind as K, type Place } from '../core/places';
import { ROCK_NAMES, Rock } from '../core/rocks';
import { RADIUS_KM } from '../core/sphere';
import { dot } from '../core/vec';
import { why } from './describe';
import { h, nf } from './dom';
import { alike, titleOf, type Atlasse } from './places';
import type { Open } from './storytext';
import { wayId, wayName } from './ways';

type Fact = [string, string | Node];
const PASSES: [number, string][] = [[1070, 'der Khyberpass zwischen Afghanistan und Pakistan'], [1370, 'der Brenner in den Alpen'], [2106, 'der Gotthard in den Alpen'], [2469, 'der Große Sankt Bernhard in den Alpen'], [4693, 'der Khunjerab im Karakorum']];
const ROCKS: Partial<Record<number, string>> = {
  [Rock.Granit]: 'Der Berg besteht aus Granit. Frost sprengt ihn entlang gerader Risse, darum hat er steile Wände und spitze Nadeln wie die Berge am Montblanc.',
  [Rock.Schild]: 'Der Gneis unter ihm ist uralt. Wind, Eis und Wasser haben seine Kanten längst gerundet.',
  [Rock.Kalk]: 'Kalkstein bildet hohe, helle Wände wie in den Dolomiten. Er entstand aus Muscheln und Korallen am Meeresgrund, darum findet man oben Versteinerungen.',
  [Rock.Schiefer]: 'Der Schiefer spaltet sich in dünne Platten. Die Hänge sind brüchig, und lose Steine machen den Aufstieg gefährlich.',
  [Rock.Sandstein]: 'Die Schichten aus Sandstein liegen wie Stufen übereinander. Weiche Lagen verwittern schneller, harte bleiben als Bänder stehen.',
  [Rock.Vulkan]: 'Der Berg ist aus erkalteter Lava gebaut. Frische Lava ist rau und dunkel, alte zerfällt zu fruchtbarem Boden.',
};
const tens = (v: number) => nf.format(Math.round(v / 10) * 10), two = (v: number) => nf.format(+v.toPrecision(2));
const apart = (s: Session, a: number, b: number) => RADIUS_KM * Math.acos(Math.min(1, dot(s.sphere.at(a), s.sphere.at(b))));
/** Monate im Jahr, in denen es im Mittel kälter ist als `t` */
function cold(s: Session, c: number, t: number): number {
  const k = s.nature!.climate, mean = k.sea[c] - LAPSE * Math.max(0, s.world.f.height[c] - s.world.sea), x = (mean - t) / Math.max(0.1, k.swing[c]);
  return x >= 1 ? 0 : x <= -1 ? 12 : Math.max(1, Math.round((Math.acos(x) / Math.PI) * 12));
}
export const summits = (L: Atlasse) => L.places.list.filter((p) => p.kind === K.Gipfel);

export function peakText(s: Session, L: Atlasse, p: Place, open: Open): { facts: Fact[]; text: string[] } {
  const H = (c: number) => s.world.f.height[c] - s.world.sea, up = H(p.cell), N = s.nature!, all = summits(L), rank = L.places.list.filter((q) => (q.kind === K.Gipfel || q.kind === K.Vulkan) && H(q.cell) > up).length + 1, facts: Fact[] = [], text: string[] = [];
  const link = (q: Place) => h('button', { type: 'button', class: 'ref', onclick: () => open({ kind: 'natur', id: q.id }) }, titleOf(L, q)), mine = peaksOf(s.sphere, s.world.f.height, s.world.sea, N).peaks.find((q) => q.cell === p.cell);
  facts.push(['Höhe', `${tens(up)} m${rank <= 20 ? rank === 1 ? ', höchster Berg der Welt' : `, Platz ${rank} der Welt` : ''}`]);
  facts.push(['Schartenhöhe', `${tens(p.width)} m`]);
  const range = L.places.of(p.cell).find((q) => q.kind === K.Gebirge), pass = mine && mine.col >= 0 ? L.places.of(mine.col).find((q) => q.kind === K.Pass) : undefined;
  if (range) facts.push(['Gebirge', link(range)]);
  // Nächster höherer Punkt
  let gap = Infinity;
  for (let c = 0; c < s.sphere.n; c++) if (H(c) > up) gap = Math.min(gap, apart(s, p.cell, c));
  if (gap < Infinity) facts.push(['Nächster höherer Berg', `${two(gap)} km entfernt`]);
  const seen = all.filter((q) => q !== p && apart(s, p.cell, q.cell) < 3.57 * (Math.sqrt(up) + Math.sqrt(Math.max(0, H(q.cell))))).sort((a, b) => apart(s, p.cell, a.cell) - apart(s, p.cell, b.cell));
  if (seen.length) facts.push(['In Sichtweite', h('span', { class: 'stack' }, ...seen.slice(0, 4).map(link))]);
  facts.push(['Gestein', ROCK_NAMES[N.land.rock[p.cell]]]);
  const k = N.climate, mean = k.sea[p.cell] - LAPSE * up, snow = cold(s, p.cell, 0), air = Math.round(100 * Math.exp(-up / 8000));
  facts.push(['Temperatur oben', `${nf.format(Math.round(mean + k.swing[p.cell]))} °C im Sommer, ${nf.format(Math.round(mean - k.swing[p.cell]))} °C im Winter`], ['Luft', `${air} % der Luft am Meer`]);
  text.push(mine && mine.col < 0 ? 'Er ist der höchste Berg seiner Landmasse. Seine Schartenhöhe zählt deshalb vom Meer aus.' : `Wer von hier zu einem höheren Berg will, muss mindestens ${tens(p.width)} m absteigen. Diese Schartenhöhe zeigt, wie eigenständig ein Berg ist. Beim K2 sind es rund 4.000 m.`);
  if (pass) facts.push(['Scharte', link(pass)]);
  text.push(why(s.world, p.cell), ROCKS[N.land.rock[p.cell]] ?? '');
  text.push(up > 7000 ? `Hier oben ist die Luft so dünn, dass ein Mensch auf Dauer nicht überlebt. Wasser kocht schon bei etwa ${Math.round(100 - up / 300)} °C.` : up > 2500 ? `Wer schnell aufsteigt, bekommt Kopfschmerzen, denn jeder Atemzug bringt nur ${air} % der gewohnten Luft. Wasser kocht schon bei etwa ${Math.round(100 - up / 300)} °C.` : '');
  text.push(snow >= 12 ? 'Es taut nie. Der Gipfel trägt das ganze Jahr Eis.' : snow > 0 ? `Etwa ${snow === 1 ? 'einen Monat' : `${snow} Monate`} im Jahr liegt oben Schnee.` : 'Schnee fällt hier selten.');
  text.push(`Bei klarer Luft reicht der Blick rund ${two(3.57 * Math.sqrt(up))} km weit bis zum Horizont.`);
  return { facts, text };
}
export function passText(s: Session, L: Atlasse, p: Place, open: Open): { facts: Fact[]; text: string[] } {
  const H = (c: number) => s.world.f.height[c] - s.world.sea, up = H(p.cell), S = s.sphere, A = s.age, facts: Fact[] = [], text: string[] = [], link = (q: Place) => h('button', { type: 'button', class: 'ref', onclick: () => open({ kind: 'natur', id: q.id }) }, titleOf(L, q));
  facts.push(['Passhöhe', `${tens(up)} m`]);
  const like = alike(PASSES, up, 'hoch'); if (like) facts.push(['Zum Vergleich', like]);
  const by = L.places.list.filter((q) => (q.kind === K.Gipfel || q.kind === K.Vulkan) && H(q.cell) > up).sort((a, b) => apart(s, p.cell, a.cell) - apart(s, p.cell, b.cell)).slice(0, 2), range = L.places.of(p.cell).find((q) => q.kind === K.Gebirge);
  if (by.length) facts.push([by.length > 1 ? 'Zwischen den Bergen' : 'Am Fuß von', h('span', { class: 'stack' }, ...by.map(link))]);
  if (range) facts.push(['Gebirge', link(range)]);
  const shut = cold(s, p.cell, -1);
  facts.push(['Verschneit', shut >= 12 ? 'das ganze Jahr' : shut ? `etwa ${shut === 1 ? 'einen Monat' : `${shut} Monate`} im Jahr` : 'fast nie']);
  text.push('Der Pass ist die niedrigste Stelle zwischen zwei hohen Bergen. Hier kommt man mit dem wenigsten Aufstieg auf die andere Seite.');
  text.push(shut >= 12 ? 'Auch im Sommer liegt Eis auf dem Weg. Nur wenige wagen sich hinüber.' : shut > 5 ? 'Die meiste Zeit liegt Schnee. Karawanen warten unten auf den Sommer, wie am Großen Sankt Bernhard, wo die Straße noch vor 200 Jahren nur drei bis vier Monate im Jahr offen war.' : shut ? 'Im Winter markieren Stangen den Weg im Schnee. In einem Rasthaus finden Reisende Feuer und Hilfe, wie im Hospiz am Großen Sankt Bernhard.' : 'Der Weg ist das ganze Jahr offen.');
  if (A) {
    const ways = A.routes.filter((w) => w.cells.includes(p.cell) && alive(A.cities[w.a]) && alive(A.cities[w.b])).sort((a, b) => b.worth - a.worth);
    if (ways.length) { facts.push(['Handelswege', h('span', { class: 'stack' }, ...ways.slice(0, 4).map((w) => h('button', { type: 'button', class: 'ref', onclick: () => open({ kind: 'weg', id: wayId(w) }) }, `${wayName(w)}: ${A.cities[w.a].name} – ${A.cities[w.b].name}`)))]); text.push('Händler führen Maultiere darüber. Wer den Pass besitzt, verlangt Wegegeld und verdient an jeder Ladung.'); }
    else text.push('Noch zieht kein Handelsweg darüber.');
    const lords = new Set([p.cell, ...S.nb.subarray(S.off[p.cell], S.off[p.cell + 1])].map((c) => A.realms[A.owner[c]]).filter((r) => r && alive(r)));
    if (lords.size > 1) text.push(`Hier grenzen ${[...lords].map((r) => r.name).join(' und ')} aneinander. Ein paar Dutzend Wachen genügen, um ein Heer im engen Tal aufzuhalten.`);
  }
  return { facts, text };
}

let clips = 0;
const NS = 'http://www.w3.org/2000/svg';
/** Silhouette eines Gebirges von der Seite, mit Schneegrenze, Gipfeln und Pässen zum Antippen */
export function skyline(s: Session, L: Atlasse, p: Place, open: Open): HTMLElement[] {
  if (p.path.length < 2) return [];
  const H = (c: number) => Math.max(0, s.world.f.height[c] - s.world.sea), W = 320, T = 120, B = 96, bins = 110, k = s.nature!.climate, el = (tag: string, a: Record<string, string | number>, text?: string) => { const e = document.createElementNS(NS, tag); for (const n in a) e.setAttribute(n, String(a[n])); if (text) e.textContent = text; return e; };
  const at = (c: number) => { const { i } = nearLine(p.path, s.sphere.at(c)); return i / (p.path.length - 1); }, cells = p.cells.map((c) => ({ c, x: at(c), y: H(c) })).sort((a, b) => b.y - a.y), top = Math.max(...cells.map((q) => q.y)), long = Math.max(300, p.length);
  // Jede Zelle ist ein Berg mit schrägen Flanken. Die hintere Reihe bilden die höchsten, die vordere der Rest.
  const ridge = (list: typeof cells, steep: number) => Array.from({ length: bins + 1 }, (_, i) => { const x = i / bins; let v = 0; for (const q of list) { const d = Math.abs(q.x - x) * long, z = q.y - d * steep * (0.8 + ((q.c * 0.618) % 1) * 0.6); if (z > v) v = z; } const n = Math.sin(i * 12.9898 + p.cell) * 43758.5453; return Math.max(0, v - (n - Math.floor(n)) * top * 0.035); });
  const y = (v: number) => B - (v / top) * (B - 24), line = (r: number[]) => `M0 ${B}L${r.map((v, i) => `${((i / bins) * W).toFixed(1)} ${y(v).toFixed(1)}`).join('L')}L${W} ${B}Z`;
  const steep = (top / long) * 7, back = ridge(cells, steep), front = ridge(cells.filter((q) => q.y < top * 0.72), steep).map((v) => v * 0.8), mean = (f: (c: number) => number) => p.cells.reduce((a, c) => a + f(c), 0) / p.cells.length;
  const snow = Math.max(0, mean((c) => ((k.sea[c] + k.swing[c] - 2) / 6) * 1000)), trees = mean((c) => k.rain[c]) > 400 ? snow - 1300 : 0, id = `grat${++clips}`;
  const svg = el('svg', { viewBox: `0 0 ${W} ${T}`, role: 'img', 'aria-label': `Silhouette des Gebirges, höchster Gipfel ${tens(top)} m` });
  svg.append(el('rect', { width: W, height: B, fill: '#dfecf1' }));
  const clip = el('clipPath', { id }); clip.append(el('path', { d: line(back) })); svg.append(clip);
  const band = (from: number, to: number, fill: string) => { if (to > from) svg.append(el('rect', { x: 0, width: W, y: y(to), height: y(from) - y(to) + 0.5, fill, 'clip-path': `url(#${id})` })); };
  band(0, top, '#8d7b6b'); band(Math.min(top, snow), top, '#f7fafb'); band(0, Math.min(top, trees), '#6d8a5e');
  svg.append(el('path', { d: line(back), fill: 'none', stroke: '#4b4038', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }), el('path', { d: line(front), fill: trees > top * 0.3 ? '#547549' : '#75655a', opacity: 0.9 }));
  if (snow > 0 && snow < top) svg.append(el('path', { d: `M0 ${y(snow)}H${W}`, stroke: '#2c6d8f', 'stroke-width': 0.8, 'stroke-dasharray': '3 4' }), el('text', { x: W - 3, y: y(snow) - 3, 'text-anchor': 'end', 'font-size': 11, fill: '#24566f', 'font-family': '"Alegreya Sans", sans-serif' }, 'Schneegrenze'));
  const mine = new Set(p.cells), marks = L.places.list.filter((q) => (q.kind === K.Gipfel || q.kind === K.Pass) && mine.has(q.cell)).sort((a, b) => H(b.cell) - H(a.cell)), high = marks.filter((q) => q.kind === K.Gipfel), low = marks.filter((q) => q.kind === K.Pass), used: number[] = [];
  const words = { 'font-size': 12, 'font-family': 'Alegreya, serif', 'font-weight': 700, fill: '#3d2a18', stroke: '#dfecf1', 'stroke-width': 2.5, 'paint-order': 'stroke' };
  for (const q of high.slice(0, 7)) {
    const x = at(q.cell) * W, v = y(back[Math.round(at(q.cell) * bins)]), name = titleOf(L, q), half = name.length * 3.1, g = el('g', { class: 'tapped' }), t = Math.max(half, Math.min(W - half, x));
    g.append(el('circle', { cx: x, cy: v, r: 9, fill: 'transparent' }), el('path', { d: `M${x - 4} ${v + 1}L${x} ${v - 6}L${x + 4} ${v + 1}Z`, fill: '#5b3517' }));
    if (L.names.has(q.id) && used.every((u) => Math.abs(u - t) > half * 2 + 12)) { used.push(t); g.append(el('text', { x: t, y: Math.max(11, v - 9), 'text-anchor': 'middle', ...words }, name)); }
    g.addEventListener('click', () => open({ kind: 'natur', id: q.id })); svg.append(g);
  }
  svg.append(el('text', { x: 0, y: T - 8, 'font-size': 13, fill: '#46606d', 'font-family': '"Alegreya Sans", sans-serif' }, 'Westen'), el('text', { x: W, y: T - 8, 'text-anchor': 'end', 'font-size': 13, fill: '#46606d', 'font-family': '"Alegreya Sans", sans-serif' }, 'Osten'));
  const list = (word: string, l: Place[]) => (l.length ? [h('dt', {}, word), h('dd', {}, h('span', { class: 'stack' }, ...l.slice(0, 6).map((q) => h('span', {}, h('button', { type: 'button', class: 'ref', onclick: () => open({ kind: 'natur', id: q.id }) }, titleOf(L, q)), L.names.has(q.id) ? `, ${tens(H(q.cell))} m` : ''))))] : []);
  return [h('figure', { class: 'section' }, svg as unknown as HTMLElement), h('dl', { class: 'facts' }, ...list('Gipfel', high), ...list(low.length > 1 ? 'Pässe' : 'Pass', low))];
}
