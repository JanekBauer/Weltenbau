/** Seiten für Flüsse, Gebirge, Meere und alles andere, was die Natur hervorbringt und einen Namen trägt. */
import { courseOf } from '../core/course';
import { riverCourse } from './basintexts';
import { ROCK_NAMES } from '../core/rocks';
import { lifeOf, lifeText } from './wildtexts';
import { rockShare } from './rocktexts';
import type { Session } from '../app/session';
import { alive, type Age } from '../core/history/types';
import { Zone } from '../core/climate';
import { Biome } from '../core/land';
import { namePlaces, type PlaceNames } from '../core/placenames';
import { PLACE_WORDS, PlaceKind as K, findPlaces, isWater, type Place, type Places } from '../core/places';
import { seaBorders } from '../core/seas';
import { hashStr } from '../core/random';
import { type Vec3 } from '../core/vec';
import { WATER_NAMES, waters } from '../core/waters';
import { Volcano } from '../core/volcanoes';
import { lakeOf, lakeText } from './laketexts';
import { eruptions, volcanoText } from './volcanotexts';
import { bogOf, bogText, waterOf as seaWater, waterText, wasteOf, wasteText, woodShares, woodText } from './groundtexts';
import { bogView, seaView, wasteView, woodView } from './groundviews';
import { openText, openView } from './openland';
import { passText, peakText, skyline } from './peaktexts';
import { continentHeight, shapeText } from './shapetexts';
import { coords, why } from './describe';
import { h, icon, nf } from './dom';
import { names as listed, rich, type Open } from './storytext';

export interface Atlasse extends PlaceNames { places: Places }
const found = new WeakMap<object, { sea: number; places: Places }>(), named = new WeakMap<Places, { first?: Age; own: unknown; seed: string; out: Atlasse }>();
/** Orte und Namen der gezeigten Welt. Gesucht wird nur neu, wenn sich die Natur geändert hat. */
export function placesOf(s: Session): Atlasse | null {
  const N = s.nature, w = s.world;
  if (!N || !w || N.climate.rain.length !== w.cells || s.busy === 'entsteht' || s.busy === 'läuft') return null;
  let P = found.get(N);
  if (!P || P.sea !== w.sea) found.set(N, (P = { sea: w.sea, places: findPlaces(s.sphere, w, N) }));
  const first = s.story?.frames.find((f) => f.cultures.length) ?? s.age, old = named.get(P.places);
  if (old && old.first?.cultures === first?.cultures && old.own === w.named && old.seed === w.seed) return old.out;
  const out = { places: P.places, ...namePlaces(P.places, s.sphere, hashStr(w.seed), first, w.named) };
  named.set(P.places, { first, own: w.named, seed: w.seed, out });
  return out;
}
export const unnamed = (p: Place) => `${PLACE_WORDS[p.kind]} ohne Namen`;
/** Ohne Namen hilft die Größe, einen Ort vom anderen zu unterscheiden */
export const titleOf = (A: Atlasse, p: Place) => A.names.get(p.id) ?? (p.kind === K.Fluss ? `Fluss, ${about(p.length)} km` : p.area >= 1 ? `${PLACE_WORDS[p.kind]}, ${km2(p.area)}` : unnamed(p));
export const PLACE_TONES = ['#8a7a55', '#8a7a55', '#2f6f94', '#2f7fa3', '#3d92b3', '#2f7fa3', '#7a4a2a', '#c99a3f', '#3b7a48', '#5a7d5f', '#b4452a', '#8a7a55', '#2f7fa3', '#2f7fa3', '#8a7a55', '#9a6b45', '#8c9a4a', '#8a7a55', '#5b3517', '#7a5a3a', '#6fa9c4', '#a39a3f', '#7f8f80', '#d0606c'];

/** Warum das Meer dort endet, wo es endet */
export function borderText(list: { name: string; rift: number; wide: number; line: boolean }[]): string {
  if (!list.length) return '';
  const say = (l: { name: string }[]) => listed(l.map((b) => `„${b.name}“`)), even = list.filter((b) => b.line), ridge = list.filter((b) => !b.line && b.rift > 0.6), gate = list.filter((b) => !b.line && b.rift <= 0.6), out: string[] = [];
  if (ridge.length) out.push(`Von ${say(ridge)} trennt es ein Rücken am Meeresgrund, der stellenweise als Inselkette auftaucht, so wie die Aleuten das Beringmeer vom Pazifik trennen.`);
  if (gate.length) out.push(`Zu ${say(gate)} verläuft die Grenze an der engsten Stelle zwischen zwei Küsten${gate.length === 1 ? `. Das Tor ist dort etwa ${nf.format(Math.max(50, Math.round(gate[0].wide / 50) * 50))} km breit` : ''}.`);
  if (even.length) out.push(`Zu ${say(even)} gibt es keine natürliche Grenze, dort liegt nur offenes Wasser. Deshalb gilt der Äquator, so wie zwischen Nord- und Südpazifik.`);
  return out.join(' ');
}

/* ---------- Vergleiche mit der Erde ---------- */

const WATER_TEXTS = [
  'Sein Wasser ist dunkel wie Tee, so wie im Rio Negro. Es kommt aus Mooren und sumpfigen Wäldern, wo abgestorbene Blätter es färben. Es ist sauer und enthält kaum Schlamm.',
  'Sein Wasser ist klar. Wald und Gras halten den Boden fest, und in Seen setzt sich ab, was der Regen doch mitnimmt.',
  'Sein Wasser ist milchig blaugrün. Gletscher zerreiben Fels zu feinem Mehl, das lange im Wasser schwebt und das Licht streut.',
  'Sein Wasser ist braun und trüb. Es trägt Schlamm aus steilen Bergen und aus Land mit wenig Pflanzen, so wie der Gelbe Fluss. Bei Hochwasser bleibt dieser Schlamm auf den Feldern liegen und düngt sie.',
];
const seen = new WeakMap<object, Uint8Array>();
/** Wasserfarbe je Zelle, siehe core/waters.ts */
function waterOf(s: Session): Uint8Array { let t = seen.get(s.nature!); if (!t) seen.set(s.nature!, (t = waters(s.sphere, s.world.f.height, s.world.sea, s.nature!))); return t; }
const RIVERS: [number, string][] = [[346, 'die Themse'], [777, 'die Seine'], [1012, 'die Loire'], [1233, 'der Rhein'], [2888, 'die Donau'], [3645, 'die Wolga'], [4700, 'der Kongo'], [6400, 'der Amazonas'], [6650, 'der Nil']];
const LANDS: [number, string][] = [[8300, 'Kreta'], [25500, 'Sizilien'], [83700, 'Irland'], [100000, 'Island'], [218600, 'Großbritannien'], [592500, 'Madagaskar'], [773800, 'Neuguinea'], [2108000, 'Grönland'], [7.7e6, 'Australien'], [10.2e6, 'Europa'], [17.8e6, 'Südamerika'], [30.4e6, 'Afrika'], [44.6e6, 'Asien']];
const SEAS: [number, string][] = [[138000, 'die Adria'], [377000, 'die Ostsee'], [575000, 'die Nordsee'], [2510000, 'das Mittelmeer'], [4791000, 'das Korallenmeer']];
const LAKES: [number, string][] = [[536, 'der Bodensee'], [5650, 'der Vänern in Schweden'], [17700, 'der Ladogasee'], [31700, 'der Baikalsee'], [59900, 'der Victoriasee'], [82100, 'der Obere See in Nordamerika'], [380000, 'das Kaspische Meer']];
const DESERTS: [number, string][] = [[81000, 'die Namib'], [140000, 'die Atacama'], [350000, 'die Karakum'], [900000, 'die Kalahari'], [1295000, 'die Gobi'], [2330000, 'die Arabische Wüste'], [9200000, 'die Sahara']];
const PEAKS: [number, string][] = [[1141, 'der Brocken'], [2962, 'die Zugspitze'], [4806, 'der Montblanc'], [5895, 'der Kilimandscharo'], [6961, 'der Aconcagua'], [8849, 'der Mount Everest']];
/** „etwa so lang wie die Donau“. Leer, wenn auf der Erde nichts Vergleichbares in der Liste steht. */
export function alike(list: [number, string][], v: number, word: string): string {
  const near = list.reduce((a, b) => (Math.abs(Math.log(b[0] / v)) < Math.abs(Math.log(a[0] / v)) ? b : a)), f = v / near[0];
  if (f > 0.8 && f < 1.25) return `etwa so ${word} wie ${near[1]}`;
  return f >= 1.25 && f < 5 ? `${f < 1.75 ? 'anderthalbmal' : ['', '', 'doppelt', 'dreimal', 'viermal', 'fünfmal'][Math.round(f)]} so ${word} wie ${near[1]}` : f > 0.4 && f <= 0.8 ? `${f < 0.6 ? 'halb' : 'nicht ganz'} so ${word} wie ${near[1]}` : '';
}
const about = (n: number) => nf.format(+n.toPrecision(2)), km2 = (n: number) => (n >= 1e6 ? `${nf.format(+(n / 1e6).toPrecision(2))} Mio. km²` : `${about(n)} km²`), tens = (n: number) => nf.format(Math.round(n / 10) * 10);
/** Zahlen und Erklärung zu einem Ort */
function tell(s: Session, L: Atlasse, p: Place, open: Open): { facts: [string, string | Node][]; text: string[] } {
  const N = s.nature!, w = s.world, H = (c: number) => w.f.height[c] - w.sea, S = s.sphere, { flow, lake } = N.rivers, link = (q: Place) => h('button', { type: 'button', class: 'ref', onclick: () => open({ kind: 'natur', id: q.id }) }, titleOf(L, q));
  const mean = (f: (c: number) => number) => p.cells.reduce((a, c) => a + f(c), 0) / p.cells.length, facts: [string, string | Node][] = [], text: string[] = [], mine = new Set(p.cells);
  const top = p.cells.reduce((a, b) => (H(b) > H(a) ? b : a)), rivers = L.places.list.filter((q) => q.kind === K.Fluss), stack = (l: Place[]) => h('span', { class: 'stack' }, ...l.map(link));
  const longest = (l: Place[], n = 4) => [...l].sort((a, b) => b.length - a.length).slice(0, n), into = rivers.filter((q) => q.into === p.id);
  const size = (list: [number, string][]) => facts.push(['Fläche', km2(p.area)], ...(alike(list, p.area, 'groß') ? [['Zum Vergleich', alike(list, p.area, 'groß')] as [string, string]] : []));
  if (p.kind === K.Fluss) {
    const a = p.cells[0], b = p.cells[p.cells.length - 1], q = flow[b], i = Math.floor(p.cells.length * 0.66), way = Math.max(1, (p.length * 1000 * (p.cells.length - i)) / p.cells.length), fall = Math.max(0, H(p.cells[i]) - Math.max(0, H(b))) / way, to = L.places.byId.get(p.into);
    facts.push(['Länge', `${about(p.length)} km`]);
    if (alike(RIVERS, p.length, 'lang')) facts.push(['Zum Vergleich', alike(RIVERS, p.length, 'lang')]);
    facts.push(['Wasser an der Mündung', `${about(q)} m³ je Sekunde`], ['Einzugsgebiet', km2(p.area)], ['Quelle', `${tens(courseOf(S, w, N, p)[0].up)} m hoch`]);
    facts.push(['Mündung', to ? link(to) : lake[b] === 3 ? 'Salzpfanne' : 'Meer']);
    const tone = waterOf(s), hue = tone[b];
    facts.push(['Farbe des Wassers', WATER_NAMES[hue]]);
    if (into.length) facts.push(['Nebenflüsse', stack(longest(into, 6))]);
    text.push(lake[b] === 3 ? `Der Fluss erreicht nie ein Meer. In der trockenen Luft verdunstet sein Wasser in ${to?.kind === K.See ? 'einem Salzsee' : 'einer Salzpfanne'}, und das mitgeführte Salz bleibt zurück.` : to?.kind === K.Fluss ? `Er ist ein Nebenfluss. Wo zwei Flüsse sich treffen, behält der wasserreichere seinen Namen.` : '');
    text.push(WATER_TEXTS[hue]);
    const other = into.find((x) => tone[x.cells[x.cells.length - 1]] !== hue && flow[x.cells[x.cells.length - 1]] > q * 0.15 && L.names.has(x.id));
    if (other) text.push(`Der Nebenfluss ${L.names.get(other.id)} bringt anderes Wasser mit: ${WATER_NAMES[tone[other.cells[other.cells.length - 1]]]}. Oft fließen zwei solche Ströme noch viele Kilometer nebeneinander her, ehe sie sich mischen, so wie Rio Negro und Rio Solimões bei Manaus.`);
    // Leopold und Wolman: Oberhalb eines Gefälles von 0,0125·Q^−0,44 teilt sich ein Fluss in Arme, darunter windet er sich.
    // Die Höhen der Zellen sind grob, deshalb zählt erst das gut Doppelte als steil.
    text.push(fall > 0.03 * q ** -0.44 ? 'Im Unterlauf hat er für seine Wassermenge viel Gefälle. Solche Flüsse führen Kies mit und teilen sich in viele flache Arme, die nach jedem Hochwasser anders liegen.' : 'Im Unterlauf fällt er kaum noch. Solche Flüsse winden sich in Schleifen, die am Außenufer wandern. Eine Schleife ist dabei meist etwa zehnmal so lang wie der Fluss breit.');
    if (p.cells.some((c) => N.climate.zone[c] === Zone.Wueste) && flow[a] > 0 && q > 300) text.push('Er bringt Wasser aus regenreichem Land in die Wüste, so wie der Nil. An seinen Ufern lässt sich auch dort leben.');
  } else if (p.kind === K.Gebirge) {
    const springs = rivers.filter((q) => mine.has(q.cells[0])), fire = p.cells.filter((c) => N.land.volcano[c]);
    facts.push(['Höchster Gipfel', `${tens(H(top))} m`]);
    if (alike(PEAKS, H(top), 'hoch')) facts.push(['Zum Vergleich', alike(PEAKS, H(top), 'hoch')]);
    facts.push(['Länge', p.length ? `${about(p.length)} km` : 'unter 300 km'], ['Fläche', km2(p.area)]);
    facts.push(['Gestein', rockShare(N.land.rock, p.cells).map((x) => `${ROCK_NAMES[x.rock]} (${Math.round(x.share * 100)} %)`).join(', ')]);
    if (springs.length) facts.push(['Hier entspringen', stack(longest(springs))]);
    if (fire.length) facts.push(['Vulkane', nf.format(fire.length)]);
    text.push(why(w, top));
    // Schneegrenze: So hoch, dass selbst der wärmste Monat nur etwa 2 °C erreicht, dem Höhenunterschied nach 6 °C je 1.000 m
    const lines = p.cells.map((c) => ((N.climate.sea[c] + N.climate.swing[c] - 2) / 6) * 1000), snow = Math.max(0, lines.reduce((x, y) => x + y, 0) / lines.length), damp = mean((c) => N.climate.rain[c]) > 400;
    if (snow < 7000) facts.push(['Schneegrenze', snow < 100 ? 'bis zum Meer' : `etwa ${tens(Math.round(snow / 100) * 100)} m`]);
    if (H(top) > snow + 200) text.push(damp ? 'Oben bleibt der Schnee auch im Sommer liegen und wird unter seinem Gewicht zu Eis. Als Gletscher fließt es zu Tal, meist weniger als einen Meter am Tag, und reicht dabei tiefer als die Schneegrenze. Es hobelt enge Täler zu breiten Trögen mit steilen Wänden aus.' : 'Auf den Gipfeln liegt auch im Sommer Schnee. Es fällt aber so wenig davon, dass nur kleine Gletscher entstehen.');
    else if (H(top) > 1500) text.push('Im Sommer taut aller Schnee. In einer Eiszeit läge die Schneegrenze rund 1.000 m tiefer.');
    const wet = Math.max(...p.cells.map((c) => N.climate.rain[c])), dry = Math.min(...p.cells.map((c) => N.climate.rain[c]));
    if (wet > dry * 4 && wet > 700) text.push(`Auf der Regenseite fallen bis zu ${about(wet)} mm im Jahr, im Windschatten nur ${about(dry)} mm. Das Gebirge fängt die Wolken ab.`);
    const cold = p.cells.filter((c) => N.land.biome[c] === Biome.Eis).length / p.cells.length;
    if (cold > 0.02) text.push(`Etwa ${Math.max(1, Math.round(cold * 100))} % liegen unter ewigem Eis.`);
  } else if (p.kind === K.Ozean || p.kind === K.Meer) {
    const deep = -Math.min(...p.cells.map(H)), usual = -mean(H), shelf = p.cells.filter((c) => H(c) > -250).length / p.cells.length;
    size(SEAS);
    facts.push(['Mittlere Tiefe', `${tens(usual)} m`], ['Tiefste Stelle', `${tens(deep)} m`]);
    const seas = seaBorders(S, w.f.height, w.sea, p.cells, (c) => L.places.of(c).find((q) => q.kind === K.Ozean || q.kind === K.Meer)?.id ?? -1).slice(0, 6).map((b) => ({ ...b, to: L.places.byId.get(b.other)! }));
    if (seas.length) facts.push(['Grenzt an', stack(seas.map((b) => b.to))]);
    if (into.length) facts.push(['Zuflüsse', stack(longest(into, 5))]);
    for (const [kind, word] of [[K.Bucht, 'Buchten'], [K.Meerenge, 'Meerengen']]) { const l = L.places.list.filter((q) => q.kind === kind && q.cells.some((c) => mine.has(c))).sort((a, b) => b.area - a.area).slice(0, 5); if (l.length) facts.push([word as string, stack(l)]); }
    text.push(shelf > 0.5 ? 'Der größte Teil ist Flachmeer. Hier liegt der Rand eines Kontinents unter Wasser. Licht erreicht oft den Grund, deshalb sind solche Meere reich an Fischen.' : usual > 3000 ? 'Der Boden besteht aus schwerem Gestein, das an Rücken in der Mitte der Ozeane entsteht und beim Abkühlen immer tiefer sinkt.' : 'Flache Ränder und tiefe Becken wechseln sich ab.');
    text.push(borderText(seas.map((b) => ({ ...b, name: titleOf(L, b.to) }))));
    const t = waterText(seaWater(S, w, N, p), p); facts.push(...t.facts); text.push(...t.text);
    if (deep > 7000) text.push('An der tiefsten Stelle taucht eine Platte unter eine andere ab und zieht den Meeresboden mit.');
  } else if (p.kind === K.See) {
    size(LAKES);
    if (into.length) facts.push(['Zuflüsse', stack(longest(into, 5))]);
    const t = lakeText(lakeOf(S, w, N, p)); facts.push(...t.facts); text.push(t.text[0]);
    text.push(p.cells.some((c) => lake[c] === 2 || lake[c] === 3) ? 'Der See hat keinen Abfluss. Alles Wasser verdunstet, das Salz der Flüsse bleibt zurück. Darum ist er salzig, und in trockenen Zeiten schrumpft er.' : 'Es fließt mehr Wasser hinein, als verdunstet. Der See läuft über, das Wasser bleibt frisch und zieht weiter zum Meer.', ...t.text.slice(1));
  } else if (p.kind === K.Wueste) {
    size(DESERTS);
    facts.push(['Regen im Jahr', `${tens(mean((c) => N.climate.rain[c]))} mm`]);
    const t = wasteText(wasteOf(S, w, N, p)), through = longest(rivers.filter((q) => q.cells.some((c) => mine.has(c)) && !mine.has(q.cells[0])), 3);
    facts.push(...t.facts); text.push(...t.text);
    if (through.length) { facts.push([through.length > 1 ? 'Flüsse von außen' : 'Fluss von außen', stack(through)]); text.push('Sein Wasser kommt aus regenreichem Land weit weg und fließt durch die Wüste, ohne hier Zufluss zu bekommen. An solchen Ufern liegt ein grüner Streifen mitten im Sand, so wie am Nil.'.replace(/^Sein/, through.length > 1 ? 'Ihr' : 'Sein').replace('fließt', 'zieht')); }
  } else if (p.kind === K.Wald) {
    facts.push(['Fläche', km2(p.area)]);
    const t = woodText(w, N, p); facts.push(...t.facts); text.push(...t.text);
  } else if (p.kind === K.Sumpf) {
    facts.push(['Fläche', km2(p.area)]);
    const t = bogText(bogOf(S, w, N, p)); facts.push(...t.facts); text.push('Das Land ist so flach, dass Wasser kaum abfließt.', ...t.text);
  } else if (p.kind === K.Vulkan) {
    const on = N.land.volcano[p.cell] === Volcano.Aktiv;
    const t = volcanoText(s, L.places, p), log = eruptions(s, p.cell);
    facts.push(['Bauart', t.kind], ['Höhe', `${tens(H(p.cell))} m`], ['Zustand', on ? 'aktiv' : 'erloschen'], ...t.facts);
    if (log.length) facts.push([log.length > 1 ? 'Ausbrüche in der Chronik' : 'Ausbruch in der Chronik', `${log.slice(0, 5).map((e) => `Jahr ${nf.format(e.year)}`).join(', ')}${log.length > 5 ? ` und ${nf.format(log.length - 5)} weitere` : ''}`]);
    if (t.next) facts.push(['Nächster Vulkan', link(t.next)]);
    text.push(t.text[0], why(w, p.cell), ...t.text.slice(1));
  } else if (p.kind === K.Gipfel || p.kind === K.Pass) {
    const t = p.kind === K.Pass ? passText(s, L, p, open) : peakText(s, L, p, open);
    facts.push(...t.facts); text.push(...t.text);
  } else if (p.kind >= K.Eis) {
    if (p.kind !== K.Riff) facts.push(['Fläche', km2(p.area)]);
    const t = openText(S, w, N, p); facts.push(...t.facts); text.push(...t.text);
  } else if (p.kind >= K.Halbinsel) {
    const t = shapeText(s, L, p);
    for (const [a, b] of t.facts) facts.push([a, typeof b === 'string' ? b : stack(b)]);
    if (p.kind === K.Bucht) { const mouths = longest(rivers.filter((q) => mine.has(N.rivers.to[q.cell])), 5); if (mouths.length) facts.push(['Zuflüsse', stack(mouths)]); }
    text.push(...t.text);
  } else {
    size(LANDS);
    facts.push(['Höchster Punkt', `${tens(H(top))} m`]);
    const range = L.places.list.filter((q) => q.kind === K.Gebirge && mine.has(q.cell)), run = longest(rivers.filter((q) => mine.has(q.cells[0])), 3);
    if (p.kind === K.Kontinent) { const m = mean(H); facts.push(['Mittlere Höhe', `${tens(m)} m`]); text.push(continentHeight(m)); }
    for (const [kind, word] of [[K.Halbinsel, 'Halbinseln'], [K.Hochebene, 'Hochebenen'], [K.Tiefebene, 'Tiefebenen']]) { const l = L.places.list.filter((q) => q.kind === kind && mine.has(q.cells[0])).sort((a, b) => b.area - a.area).slice(0, 4); if (l.length) facts.push([word as string, stack(l)]); }
    if (range.length) facts.push(['Gebirge', stack(longest(range, 3))]);
    if (run.length) facts.push(['Längste Flüsse', stack(run)]);
    text.push(p.kind === K.Insel ? why(w, p.cell) : 'Kontinente bestehen aus leichterem Gestein als der Meeresboden. Sie tauchen nicht ab, sondern treiben mit ihren Platten, zerbrechen und stoßen wieder zusammen.');
  }
  // Wald, Wüste, Sumpf, Gebirge und Inseln haben eine eigene Tierwelt
  const wild = [K.Wald, K.Wueste, K.Sumpf, K.Gebirge, K.Insel, K.Hochebene, K.Eis, K.Grasland, K.Tundra].includes(p.kind as never) ? lifeOf(s) : null;
  if (wild && wild.realm[p.cell] >= 0) { const t = lifeText(s, wild, L, p.cell); if (t.length) text.push(p.kind === K.Insel ? `${t[0]} ${t[2]}` : t[0]); }
  // Wer hier lebt: Städte am Fluss, an der Küste oder im Gebiet
  const A = s.age;
  if (A) {
    const water = isWater(p.kind) && p.kind !== K.Fluss, by = (c: number) => { if (mine.has(c)) return true; if (water || p.kind === K.Vulkan) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (mine.has(S.nb[q])) return true; return false; };
    const towns = A.cities.filter((c) => alive(c) && by(c.cell)).sort((a, b) => b.pop - a.pop), lands = [...new Set((water ? towns.map((c) => c.realm) : p.cells.map((c) => A.owner[c])))].map((i) => A.realms[i]).filter((r) => r && alive(r)).sort((a, b) => b.pop - a.pop);
    const some = <T extends { id: number; name: string }>(l: T[], kind: 'stadt' | 'reich') => h('span', { class: 'stack' }, ...l.slice(0, 5).map((x) => h('button', { type: 'button', class: 'ref', onclick: () => open({ kind, id: x.id }) }, x.name)), l.length > 5 ? h('span', {}, `und ${nf.format(l.length - 5)} weitere`) : '');
    if (towns.length) facts.push([water ? 'Städte am Ufer' : p.kind === K.Fluss ? 'Städte am Fluss' : p.kind === K.Vulkan ? 'Städte am Fuß' : 'Größte Städte', some(towns, 'stadt')]);
    if (lands.length) facts.push(['Reiche', some(lands, 'reich')]);
  }
  return { facts, text: text.filter(Boolean) };
}

/** Was in der Chronik an diesem Ort geschah: das Wichtigste, der Reihe nach. Am Ufer zählt mit. */
function happened(s: Session, p: Place) {
  const A = s.age, S = s.sphere, mine = new Set(p.cells), shore = isWater(p.kind) && p.kind !== K.Fluss || p.kind === K.Vulkan;
  if (!A || !s.story) return [];
  const near = (c: number) => mine.has(c) || (shore && S.nb.subarray(S.off[c], S.off[c + 1]).some((m) => mine.has(m)));
  return s.story.log.filter((e) => e.year <= A.year && e.cell >= 0 && near(e.cell)).sort((a, b) => b.weight - a.weight || a.year - b.year).slice(0, 8).sort((a, b) => a.year - b.year);
}
export interface PlaceActions { open: Open; close(): void; look(p: Place): void; /** Genau diese Stelle zeigen */ spot(d: Vec3): void; /** Punkt auf der Karte markieren */ mark(d: Vec3): void }
export class PlacePage {
  readonly el = h('div', { class: 'notepage naturepage' });
  private key = '';
  private name = h('input', { type: 'text', class: 'rename', maxlength: 40, enterkeyhint: 'done', 'aria-label': 'Name des Orts', autocomplete: 'off', spellcheck: 'false' });
  private save = () => {};
  private keep = () => {};
  private text = h('textarea', { id: 'ort-text', rows: 3, maxlength: 4000, placeholder: 'Was sollte man über diesen Ort wissen?' });
  /** Stelle, die angetippt wurde. Ein Fluss zeigt dann seine Werte genau dort. */
  from: Vec3 | null = null;
  constructor(private s: Session, private act: PlaceActions) {
    this.name.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.name.value = this.name.defaultValue; } if (e.key === 'Enter' || e.key === 'Escape') this.name.blur(); });
    this.name.addEventListener('change', () => this.save());
    this.text.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.text.blur(); } });
    this.text.addEventListener('change', () => this.keep());
  }
  update(id: number | null) {
    this.el.hidden = id === null;
    if (id === null) { this.el.replaceChildren(); this.key = ''; return; }
    const { s, act } = this, L = placesOf(s), p = L?.places.byId.get(id);
    if (!L || !p) return;
    const free = s.busy === 'nein', key = [id, L.names.get(id), L.own.get(id)?.text, s.age?.year, free, s.world.t, this.from].join('|');
    if (key === this.key) return;
    const busy = [this.name, this.text].find((x) => x === document.activeElement);
    if (busy) { if (this.key.startsWith(`${id}|`)) return; busy.blur(); }
    this.key = key;
    const { facts, text } = tell(s, L, p, act.open), own = L.own.get(id), folk = L.from.get(id), first = s.story?.frames.find((f) => f.cultures.length) ?? s.age, k = folk === undefined ? undefined : s.age?.cultures[folk] ?? first?.cultures[folk];
    this.name.disabled = !free; this.name.placeholder = unnamed(p); this.name.value = this.name.defaultValue = L.names.get(id) ?? '';
    this.save = () => s.namePlace(p, this.name.value.trim(), own);
    this.keep = () => s.namePlace(p, own?.name ?? '', own, this.text.value.trim());
    this.text.disabled = !free; this.text.value = this.text.defaultValue = own?.text ?? '';
    const from = this.from, also = from ? L.places.of(s.sphere.locate(...from)).filter((q) => q !== p).slice(0, 4) : [], past = happened(s, p), link = (q: Place) => h('button', { type: 'button', class: 'ref', onclick: () => act.open({ kind: 'natur', id: q.id }) }, titleOf(L, q));
    const ride = p.kind === K.Fluss ? riverCourse(s, p, from, act.mark) : [];
    this.el.replaceChildren(h('section', { class: 'place' }, h('header', {}, this.name, h('button', { type: 'button', class: 'icon', 'aria-label': 'Ort schließen', onclick: () => act.close() }, icon('zu'))),
      h('p', { class: 'meta' }, `${PLACE_WORDS[p.kind]}, ${coords(p.at)}`),
      ...(from ? [h('p', { class: 'around' }, h('button', { type: 'button', class: 'ref', onclick: () => act.spot(from) }, 'Genau diese Stelle ansehen'), ...(also.length ? ['. Auch hier: ', ...also.flatMap((q, i) => [i ? ', ' : '', link(q)])] : []))] : []),
      ...(p.kind === K.Fluss ? ride.slice(0, 3) : []),
      ...(p.kind === K.Gebirge ? skyline(s, L, p, act.open) : []),
      ...(p.kind === K.Wald ? woodView(woodShares(s.nature!, p)[0]?.[0] ?? -1, p.id) : p.kind === K.Wueste ? wasteView(wasteOf(s.sphere, s.world, s.nature!, p), p.id) : p.kind === K.Sumpf ? bogView(bogOf(s.sphere, s.world, s.nature!, p), p.id) : p.kind === K.Meer || p.kind === K.Ozean ? seaView(s, p, act.mark) : p.kind >= K.Eis ? openView(s, p) : []),
      h('dl', { class: 'facts' }, ...facts.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])),
      ...text.map((t) => h('p', {}, t)),
      ...ride.slice(3),
      ...(past.length ? [h('h3', {}, 'Was hier geschah'), h('ol', { class: 'events chron' }, ...past.map((e) => h('li', { class: `w${e.weight}` }, h('button', { type: 'button', class: 'when', title: 'Dort hinsehen', onclick: () => act.spot(s.sphere.at(e.cell)) }, String(e.year)), h('p', {}, ...rich(s.age!, e.text, act.open)))))] : []),
      h('h3', {}, h('label', { for: 'ort-text' }, 'Deine Notizen')), this.text,
      h('h3', {}, 'Woher der Name kommt'),
      h('p', {}, ...(own?.name ? ['Diesen Namen hast du vergeben. Leere das Feld, dann gilt wieder der Name der Völker.'] : k ? ['Er stammt aus der Sprache der ', s.age ? h('button', { type: 'button', class: 'ref', onclick: () => act.open({ kind: 'volk', id: k.id }) }, k.name) : k.name, ', die als Erste in der Nähe lebten. Namen von Bergen und Flüssen überdauern oft Reiche und Sprachen, weil neue Völker sie übernehmen.'] : ['Der Name ist vorläufig, denn noch lebt hier niemand. Sobald es Völker gibt, benennen sie den Ort in ihrer Sprache.'])),
      ...(!own?.name && !k && L.names.has(id) ? [h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => s.namePlace(p, L.names.get(id)!, own) }, 'Diesen Namen behalten'))] : []),
      h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'toggle', onclick: () => act.look(p) }, 'Hinsehen'))));
  }
}
/** Bekannteste Orte einer Art, die größten zuerst */
export const greatest = (L: Atlasse, kinds: number[], n: number) => L.places.list.filter((p) => kinds.includes(p.kind) && L.names.has(p.id)).sort((a, b) => (a.kind === K.Fluss ? b.length - a.length : b.area - a.area)).slice(0, n);
/** Ein Absatz über die Natur der Welt für das Weltbuch */
export function placeLines(L: Atlasse, height: (c: number) => number): string[] {
  const say = (l: Place[]) => listed(l.map((p) => L.names.get(p.id)!)), out: string[] = [], land = greatest(L, [K.Kontinent], 6), sea = greatest(L, [K.Ozean], 5), run = greatest(L, [K.Fluss], 4), dry = greatest(L, [K.Wueste], 3);
  const hills = L.places.list.filter((p) => p.kind === K.Gebirge && L.names.has(p.id)).sort((a, b) => height(b.cell) - height(a.cell)).slice(0, 3);
  if (land.length) out.push(land.length === 1 ? `Der größte Teil des Landes gehört zum Kontinent ${say(land)}.` : `Die großen Kontinente heißen ${say(land)}.`);
  if (sea.length) out.push(`Um sie herum liegen die Weltmeere: ${say(sea)}.`);
  if (run.length) out.push(`Der längste Fluss heißt ${L.names.get(run[0].id)} und ist rund ${about(run[0].length)} km lang${run.length > 1 ? `. Weitere große Flüsse sind ${say(run.slice(1))}` : ''}.`);
  if (hills.length) out.push(`Die höchsten Gipfel ragen in diesen Gebirgen auf: ${say(hills)}.`);
  const arms = greatest(L, [K.Halbinsel], 3), bays = greatest(L, [K.Bucht], 2), gates = greatest(L, [K.Meerenge], 3);
  if (arms.length) out.push(`Weit ins Meer ragen die Halbinseln ${say(arms)}${bays.length ? `, tief ins Land reicht das Wasser hier: ${say(bays)}` : ''}.`);
  if (gates.length) out.push(`Wer von einem Meer ins andere will, fährt durch Engen wie diese: ${say(gates)}.`);
  if (dry.length) out.push(`Die größten Wüsten sind ${say(dry)}.`);
  return out;
}
/** Ort einer Seite auf der Karte */
export const placeAt = (L: Atlasse | null, id: number): { p: Place; at: Vec3 } | null => { const p = L?.places.byId.get(id); return p ? { p, at: p.at } : null; };
