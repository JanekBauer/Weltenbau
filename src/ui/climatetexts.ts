/** Klima zum Anschauen: Klimadiagramm, Vergleich mit Orten der Erde, Tageslänge, Boden und Naturgefahren */
import type { Climate } from '../core/climate';
import { LAPSE, Zone } from '../core/climate';
import type { Nature } from '../core/nature';
import { RIVER } from '../core/rivers';
import { Rim, quakesOf } from '../core/quakes';
import { SOIL_NAMES, buildSoils } from '../core/soils';
import type { Sphere } from '../core/sphere';
import { R2D } from '../core/vec';
import { Volcano } from '../core/volcanoes';
import type { World } from '../core/world';
import { h, nf } from './dom';
import { names as listed } from './storytext';

const soils = new WeakMap<Nature, Uint8Array>();
export function soilsOf(S: Sphere, w: World, N: Nature): Uint8Array { let s = soils.get(N); if (!s) soils.set(N, (s = buildSoils(S, w, N))); return s; }
export const SOIL_COLORS = ['#9cc9dc', '#4b3a34', '#96683f', '#c9bfb4', '#b8472e', '#dd8a4b', '#a3372f', '#c4a566', '#efdca4', '#f4f1ea', '#5f8f56', '#3f5148', '#6b5b8c', '#8fb0b8', '#8fc2c9', '#8f8a84', '#ffffff'];
export const SOIL_TEXTS = ['',
  'Gräser sterben jedes Jahr ab und bilden eine dicke, dunkle Schicht aus Humus. Es ist der beste Ackerboden der Erde. In der Ukraine und in Nordamerika reicht er oft einen Meter tief.',
  'Laub verrottet jedes Jahr zu mildem Humus. Der Boden ist locker und trägt gute Ernten, wenn man ihn düngt. Er bedeckt weite Teile Mitteleuropas.',
  'Regen und saure Nadeln haben Eisen und Nährstoffe in die Tiefe gewaschen, oben bleibt bleicher Sand. Felder tragen hier wenig, Wald und Beeren kommen damit zurecht.',
  'Wärme und Regen haben über Millionen Jahre fast alle Nährstoffe ausgewaschen. Zurück blieb Eisen, das den Boden rot färbt. Der Wald lebt von seinem eigenen Laub, gerodete Felder sind nach wenigen Jahren erschöpft.',
  'In der Regenzeit quillt der Boden auf, in der Trockenzeit wird er hart und reißt. Hirse und Weidevieh kommen damit zurecht, mit Bewässerung trägt er gut.',
  'Kalk löste sich im Winterregen, der rote Ton blieb übrig. Ölbäume und Wein gedeihen darauf. An gerodeten Hängen spült der Regen ihn schnell fort.',
  'Für dicken Humus ist es zu trocken. Der Boden ist mineralreich, ihm fehlt nur Wasser. Darum ziehen hier eher Hirten als Bauern umher.',
  'Ohne Pflanzen entsteht kein Humus. Sand, Kies und Fels liegen offen. Weil kaum Regen Nährstoffe auswäscht, wächst mit Bewässerung erstaunlich viel.',
  'Wasser verdunstet und lässt sein Salz zurück. Das vertragen nur wenige Pflanzen, zum Beispiel Queller und Melden.',
  'Hochwasser bringt immer wieder frischen Schlamm. Solcher Boden erneuert sich von selbst. An Nil, Euphrat und Indus wuchsen darauf die ersten Städte.',
  'Unter Wasser verrotten Pflanzen kaum und häufen sich als Torf an. Entwässert man das Moor, ist der Boden erst fruchtbar, sackt dann aber zusammen.',
  'Verwitterte Asche speichert Wasser und Nährstoffe wie ein Schwamm. Nur etwa ein Hundertstel der Erde hat solchen Boden, aber dort leben sehr viele Menschen, etwa auf Java.',
  'Über Kalkstein liegt nur eine dünne, dunkle Schicht. Sie ist nährstoffreich, trocknet aber schnell aus. Schafe weiden hier besser, als der Pflug geht.',
  'Der Untergrund taut nie auf. Im Sommer wird nur die oberste Schicht zu Matsch, denn das Wasser kann nicht abfließen. Häuser stehen deshalb auf Pfählen.',
  'Am Hang rutscht oder wäscht der Boden schneller weg, als er entsteht. Nur in Mulden und auf Terrassen hält sich Erde.',
  'Unter dem Eis liegt nackter Fels, den Gletscher glatt geschliffen haben.'];
export const soilText = (soil: number) => (soil ? `Bodenart: ${SOIL_NAMES[soil]}. ${SOIL_TEXTS[soil]}` : '');

/** Zwölf Monate ab Januar: Temperatur in °C und Regen in mm */
export function months(k: Climate, height: number, lat: number, c: number): { t: number[]; r: number[] } {
  const north = lat >= 0 ? 1 : -1, mean = k.sea[c] - LAPSE * Math.max(0, height), wave = Array.from({ length: 12 }, (_, i) => Math.cos(((i - 6.5) / 6) * Math.PI) * north);
  // Der Anteil des Sommerhalbjahrs legt fest, wie stark der Regen übers Jahr schwankt
  const a = (k.summer[c] - 0.5) * 3.1, raw = wave.map((x) => Math.max(0.02, 1 + a * x)), all = raw.reduce((x, y) => x + y, 0);
  return { t: wave.map((x) => mean + k.swing[c] * x), r: raw.map((x) => (k.rain[c] * x) / all) };
}
const MONTHS = 'JFMAMJJASOND', NAMES = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const NS = 'http://www.w3.org/2000/svg';
/** Klimadiagramm nach Walter und Lieth: 10 °C stehen auf einer Höhe mit 20 mm Regen. Liegt der Regen unter der Temperatur, ist der Monat trocken. */
export function climateChart(k: Climate, height: number, lat: number, c: number): HTMLElement {
  const { t, r } = months(k, height, lat, c), W = 320, H = 150, L = 34, R = 34, low = Math.min(0, Math.floor(Math.min(...t) / 10) * 10);
  // Ab 100 mm wird gestaucht, sonst sprengt der Monsun jedes Bild
  const mm = (v: number) => (v <= 100 ? v / 2 : 50 + (v - 100) / 10), top = Math.max(30, Math.ceil(Math.max(...t, ...r.map(mm)) / 10) * 10);
  const y = (v: number) => 14 + ((top - v) / (top - low)) * (H - 34), x = (i: number) => L + ((i + 0.5) / 12) * (W - L - R), el = (tag: string, a: Record<string, string | number>, text?: string) => { const e = document.createElementNS(NS, tag); for (const n in a) e.setAttribute(n, String(a[n])); if (text) e.textContent = text; return e; };
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Klimadiagramm. ${NAMES.map((n, i) => `${n} ${Math.round(t[i])} °C, ${Math.round(r[i])} mm`).join('; ')}` }), step = top - low > 60 ? 20 : 10;
  for (let v = low; v <= top; v += step) {
    svg.append(el('path', { d: `M${L} ${y(v)}H${W - R}`, class: v ? 'grid' : 'zero' }), el('text', { x: L - 5, y: y(v) + 4, 'text-anchor': 'end', class: 'warm' }, String(v).replace('-', '−')));
    if (v >= 0) svg.append(el('text', { x: W - R + 5, y: y(v) + 4, class: 'wet' }, nf.format(v <= 50 ? v * 2 : 100 + (v - 50) * 10)));
  }
  r.forEach((v, i) => { const g = el('g', {}); g.append(el('title', {}, `${NAMES[i]}: ${Math.round(t[i])} °C, ${Math.round(v)} mm`.replace('-', '−')), el('rect', { x: x(i) - 8, width: 16, y: y(mm(v)), height: Math.max(0.5, y(0) - y(mm(v))), class: mm(v) < t[i] ? 'dry' : 'rain' }), el('text', { x: x(i), y: H - 4, 'text-anchor': 'middle' }, MONTHS[i])); svg.append(g); });
  svg.append(el('path', { d: `M${t.map((v, i) => `${x(i)} ${y(v)}`).join('L')}`, class: 'temp' }), el('text', { x: L - 5, y: 8, 'text-anchor': 'end', class: 'warm' }, '°C'), el('text', { x: W - R + 5, y: 8, class: 'wet' }, 'mm'));
  const dry = t.filter((v, i) => v > 0 && mm(r[i]) < v).length, grow = t.filter((v, i) => v >= 8 && mm(r[i]) >= v * 0.75).length, frost = t.filter((v) => v < 0).length;
  const say = [dry === 12 ? 'Alle Monate sind trocken (helle Säulen).' : dry ? `${dry === 1 ? 'Ein Monat ist' : `${word(dry)} Monate sind`} trocken (helle Säulen): Dann verdunstet mehr, als fällt.` : '', frost === 12 ? 'Es taut in keinem Monat.' : frost ? `Schnee liegt etwa ${frost === 1 ? 'einen Monat' : `${word(frost).toLowerCase()} Monate`}.` : '', grow === 12 ? 'Pflanzen wachsen das ganze Jahr.' : grow ? `Ohne Bewässerung wächst Getreide etwa ${grow === 1 ? 'einen Monat' : `${word(grow).toLowerCase()} Monate`} lang.` : 'Für Getreide reicht es ohne Bewässerung nicht.'];
  return h('figure', { class: 'climograph' }, svg as unknown as HTMLElement, h('figcaption', {}, `Rote Linie: Temperatur. Säulen: Regen. ${say.filter(Boolean).join(' ')}`));
}
const word = (n: number) => ['Null', 'Ein', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs', 'Sieben', 'Acht', 'Neun', 'Zehn', 'Elf', 'Zwölf'][n];

/** Jahresmittel, halbe Spanne zwischen wärmstem und kältestem Monat, Regen, Anteil des Sommerhalbjahrs, alles gerundet */
const TOWNS: [string, number, number, number, number][] = [
  ['Berlin', 10, 9.5, 570, 0.57], ['London', 11.5, 6.5, 600, 0.47], ['Rom', 16, 8.5, 800, 0.33], ['Athen', 18.5, 9.5, 400, 0.2], ['Kairo', 22, 7.5, 25, 0.1], ['Madrid', 15, 9.5, 430, 0.38], ['Bergen in Norwegen', 8, 6.5, 2250, 0.42], ['Moskau', 6, 13.5, 700, 0.6], ['Stockholm', 7.5, 10, 550, 0.58], ['Reykjavik', 5, 5.5, 800, 0.42],
  ['Nowosibirsk', 2, 18.5, 430, 0.67], ['Jakutsk', -8.5, 28, 240, 0.75], ['Singapur', 27.5, 1, 2400, 0.5], ['Manaus am Amazonas', 27, 1, 2300, 0.4], ['Mumbai', 27.5, 3.5, 2250, 0.96], ['Delhi', 25, 10, 770, 0.87], ['Bangkok', 28.5, 2.5, 1600, 0.85], ['Tokio', 16, 10.5, 1550, 0.64], ['Peking', 13, 15, 550, 0.87], ['Schanghai', 17, 12, 1200, 0.67],
  ['Ulan-Bator', 0, 19.5, 270, 0.92], ['Astana', 4, 18.5, 330, 0.6], ['Nairobi', 19, 2, 900, 0.5], ['Addis Abeba', 16, 1.5, 1150, 0.8], ['Lagos', 27, 2, 1500, 0.7], ['Timbuktu', 28.5, 6, 200, 0.97], ['Kapstadt', 17, 4.5, 520, 0.24], ['Johannesburg', 16, 5, 700, 0.85], ['Sydney', 18, 5.5, 1200, 0.55], ['Perth', 18.5, 6, 750, 0.15], ['Alice Springs', 21, 8.5, 280, 0.68], ['Melbourne', 15.5, 5.5, 600, 0.5],
  ['Lima', 19.5, 3.5, 12, 0.2], ['La Paz', 8, 2.5, 600, 0.85], ['Buenos Aires', 18, 7, 1200, 0.6], ['Ushuaia', 5.5, 4, 530, 0.5], ['New York', 13, 12.5, 1200, 0.5], ['Miami', 25, 4, 1600, 0.73], ['Chicago', 10, 14, 950, 0.6], ['Denver', 10.5, 12, 370, 0.65], ['Phoenix', 24, 11.5, 200, 0.4], ['San Francisco', 14.5, 3.5, 580, 0.15], ['Seattle', 11.5, 7, 950, 0.25], ['Anchorage', 3, 12.5, 420, 0.65], ['Fairbanks', -2, 20, 290, 0.68], ['Winnipeg', 3, 18.5, 520, 0.7],
  ['Nuuk auf Grönland', -1, 7.5, 800, 0.55], ['Mexiko-Stadt', 17, 2.5, 850, 0.87], ['Havanna', 25.5, 3, 1250, 0.7], ['Helsinki', 6.5, 12, 650, 0.55], ['Longyearbyen auf Spitzbergen', -4, 10, 200, 0.45], ['auf der Station Wostok in der Antarktis', -55, 17, 20, 0.5]];
/** Ort der Erde mit dem ähnlichsten Klima, oder leer, wenn keiner passt */
export function climateTwin(t: number, swing: number, rain: number, summer: number): string {
  let best = '', near = 1.15;
  for (const [n, a, b, c, d] of TOWNS) { const e = Math.hypot((t - a) / 4, (swing - b) / 5, Math.log((rain + 40) / (c + 40)) / 0.45, ((summer - d) / 0.28) * Math.min(1, Math.max(swing, b) / 8)); if (e < near) { near = e; best = n; } }
  return best && `Ähnlich ist das Klima ${best.startsWith('auf der') ? best : `in ${best}`}.`;
}
/** Längster und kürzester Tag in Stunden, bei einer Achse, die so geneigt ist wie die der Erde */
export function dayLength(lat: number): [long: number, short: number] {
  const x = Math.tan((Math.abs(lat) * Math.PI) / 180) * Math.tan((23.44 * Math.PI) / 180), long = (24 / Math.PI) * Math.acos(Math.max(-1, -x));
  return [long, 24 - long];
}
export function dayText(lat: number): string {
  const [long, short] = dayLength(lat), a = Math.abs(lat), hour = (v: number) => nf.format(Math.round(v));
  if (short < 0.01) { const days = Math.round((Math.acos(Math.min(1, Math.sin(((90 - a) * Math.PI) / 180) / Math.sin((23.44 * Math.PI) / 180))) / Math.PI) * 365); return days < 6 ? 'Am längsten Tag geht die Sonne nicht unter, am kürzesten nicht auf.' : `Im Sommer geht die Sonne etwa ${days} Tage lang nicht unter, im Winter ebenso lange nicht auf.`; }
  return long - short < 1.6 ? 'Tag und Nacht sind das ganze Jahr fast gleich lang.' : `Der längste Tag dauert etwa ${hour(long)} Stunden, der kürzeste ${hour(short)}.`;
}
/** Womit die Menschen an einem Ort rechnen müssen */
export function dangers(S: Sphere, w: World, N: Nature, c: number): string {
  const H = (m: number) => w.f.height[m] - w.sea, k = N.climate, lat = Math.abs(Math.asin(S.pos[c * 3 + 1])) * R2D, list: string[] = [], ring = new Set([c]);
  if (H(c) <= 0) return '';
  for (let i = 0; i * S.spacingKm < 260; i++) for (const m of [...ring]) for (let q = S.off[m]; q < S.off[m + 1]; q++) ring.add(S.nb[q]);
  const near = [...ring], t = k.sea[c] - LAPSE * H(c), coast = [...S.nb.subarray(S.off[c], S.off[c + 1])].some((m) => H(m) <= 0 && !N.rivers.lake[m]), quake = quakesOf(S, w), risk = quake.risk[c];
  if (risk > 0.3) list.push(risk > 0.6 ? 'schwere Erdbeben' : 'Erdbeben');
  if (near.some((m) => N.land.volcano[m] === Volcano.Aktiv)) list.push('Vulkanausbrüche');
  if (coast && risk > 0.3 && quake.kind[c] === Rim.Abtauchen && H(c) < 600) list.push('Flutwellen nach Seebeben');
  // Wirbelstürme brauchen Meerwasser ab etwa 26 °C und genug Abstand vom Äquator, damit sie sich drehen
  if (lat > 7 && lat < 34 && near.some((m) => H(m) <= 0 && !N.rivers.lake[m] && k.sea[m] + k.swing[m] > 26.5 && k.current[m] > -2)) list.push('tropische Wirbelstürme');
  if (N.rivers.flow[c] >= RIVER * 5) list.push('Hochwasser');
  if (k.zone[c] === Zone.Steppe || (k.zone[c] === Zone.Savanne && k.rain[c] < 1000)) list.push('Dürren');
  if (k.zone[c] === Zone.Mittelmeer || k.zone[c] === Zone.Savanne) list.push('Buschfeuer');
  if (H(c) > 1500 && t - k.swing[c] < -3 && k.rain[c] > 500) list.push('Lawinen');
  if (t - k.swing[c] < -20) list.push('Schneestürme');
  return list.length ? `Gefahren: ${listed(list)}.` : 'Große Naturgefahren gibt es hier kaum.';
}
