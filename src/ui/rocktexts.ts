/** Geologie zum Lesen: Gestein eines Orts, was daraus folgt, und ein Querschnitt durch die Kruste. */
import { heightAt } from '../core/export';
import type { Nature } from '../core/nature';
import { karst, quakes } from '../core/rocks';
import { RADIUS_KM, type Sphere } from '../core/sphere';
import { velocityAt } from '../core/tectonics';
import { add, dot, eastNorth, norm, scale, sub, type Vec3 } from '../core/vec';
import { Volcano } from '../core/volcanoes';
import type { World } from '../core/world';
import { h, nf } from './dom';

/** Farben in der Reihenfolge von `ROCK_NAMES`, angelehnt an geologische Karten: Kalk blau, Granit rot, junge Ablagerungen hellgelb */
export const ROCK_COLORS = ['#9cc9dc', '#f2e2a0', '#d8a55c', '#74a9d4', '#c58aac', '#d8635b', '#8f80c2', '#4d6f5b', '#edf2f2'];
interface Told { how: string; land: string; build: string }
export const ROCK_TEXTS: Told[] = [
  { how: '', land: '', build: '' },
  { how: 'Flüsse, Wind und Meer haben hier lockeren Boden abgelagert, der noch nicht zu Stein geworden ist.', land: 'Das Land ist eben und leicht zu pflügen, Grundwasser liegt nahe unter der Oberfläche.', build: 'Steine sind selten. Man brennt Ziegel aus Ton, so wie an der Nord- und Ostsee.' },
  { how: 'Sand und Schlamm wurden von jüngeren Schichten zusammengepresst, bis sie zu Stein wurden.', land: 'Harte Schichten bleiben als Stufen und Tafelberge stehen, weiche werden zu Tälern.', build: 'Sandstein lässt sich gut sägen und meißeln. Die Stadt Petra ist ganz aus ihm herausgehauen.' },
  { how: 'Er besteht aus Schalen und Skeletten von Meerestieren. Hier lag einmal ein warmes, flaches Meer.', land: 'Der Boden wird kaum sauer und bleibt lange fruchtbar.', build: 'Kalkstein ist hell und gut zu bearbeiten, dazu brennt man aus ihm Mörtel. Halb Paris ist aus Kalkstein gebaut.' },
  { how: 'Das ist der alte Kern des Kontinents. Diese Gesteine entstanden tief in der Kruste und sind älter als fast alles Leben an Land.', land: 'Das Land ist flach gewellt, der Boden dünn und sauer. Oft liegen viele Seen in den Mulden.', build: 'Gneis und Granit halten ewig, sind aber schwer zu bearbeiten.' },
  { how: 'Geschmolzenes Gestein ist tief unter Bergen langsam erkaltet. Erst als das Land darüber abgetragen war, kam es ans Licht.', land: 'Er verwittert zu runden Blöcken und sandigem, saurem Boden.', build: 'Granit ist hart und fast unverwüstlich. Das schottische Aberdeen nennt man deshalb die Granitstadt.' },
  { how: 'Beim Zusammenstoß zweier Platten gerieten alte Schichten unter Druck und Hitze. Ton wurde zu Schiefer, Kalk zu Marmor.', land: 'Das Gestein ist gefaltet und spaltet sich in Platten, Hänge rutschen leicht.', build: 'Schiefer deckt Dächer, Marmor schmückt Tempel. Der Parthenon in Athen ist aus Marmor.' },
  { how: 'Lava ist an der Oberfläche erstarrt, Asche hat sich zu Tuff verfestigt.', land: 'Verwittert gibt sie dunklen, sehr fruchtbaren Boden, frisch ist sie kahl.', build: 'Tuff ist leicht und weich. Catania am Ätna ist aus schwarzer Lava gebaut.' },
  { how: 'Ein See oder ein Arm des Meeres ist hier immer wieder ausgetrocknet und hat Salz und Gips zurückgelassen.', land: 'Kaum eine Pflanze verträgt den Boden.', build: 'Zum Bauen taugt der Grund nicht, aber mit Salz lässt sich handeln. Salzburg trägt es im Namen.' },
];
const QUAKES = ['', 'Erdbeben sind selten.', 'Ab und zu bebt die Erde, denn in der Nähe bewegen sich zwei Platten.', 'Schwere Erdbeben sind möglich: Gleich hier verhaken sich zwei Platten und reißen immer wieder los.'];

export function rockText(S: Sphere, w: World, N: Nature, c: number): string {
  const r = N.land.rock[c], t = ROCK_TEXTS[r];
  if (!r) return '';
  return [t.how, t.land, karst(r, N.climate.rain[c]) ? 'Regenwasser löst den Kalk auf. Darum gibt es hier Höhlen, eingestürzte Mulden und Bäche, die plötzlich im Boden verschwinden. Auf der Erde trinkt etwa jeder zehnte Mensch Wasser aus solchem Gestein.' : '', QUAKES[quakes(S, w, c)]].filter(Boolean).join(' ');
}
/** Häufigste Gesteine einer Gegend mit ihrem Anteil */
export function rockShare(rock: Uint8Array, cells: readonly number[], most = 3): { rock: number; share: number }[] {
  const n = new Map<number, number>();
  let all = 0;
  for (const c of cells) if (rock[c]) { n.set(rock[c], (n.get(rock[c]) ?? 0) + 1); all++; }
  return [...n].map(([k, v]) => ({ rock: k, share: v / all })).filter((x) => x.share >= 0.1).sort((a, b) => b.share - a.share).slice(0, most);
}

export interface Slice { /** km ab dem linken Rand */ x: number; height: number; /** Kontinent oder Ozeanboden */ land: boolean; plate: number; rock: number; volcano: boolean; at: Vec3 }
/** Höhen, Platten und Gesteine auf einem Großkreis von West nach Ost, in der Mitte liegt `d` */
export function slices(S: Sphere, w: World, N: Nature, d: Vec3, km: number, steps = 160): Slice[] {
  const [e] = eastNorth(d);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const x = (i / steps - 0.5) * km, a = x / RADIUS_KM, at = norm(add(scale(d, Math.cos(a)), scale(e, Math.sin(a)))), c = S.locate(...at);
    return { x: x + km / 2, height: heightAt(S, w, at), land: !!w.f.crust[c], plate: w.f.plate[c], rock: N.land.rock[c], volcano: N.land.volcano[c] === Volcano.Aktiv, at };
  });
}
/** Dicke der Kruste in km: Berge haben tiefe Wurzeln, weil sie auf dem Mantel schwimmen wie Eisberge im Wasser. */
export const crustKm = (s: Pick<Slice, 'height' | 'land'>) => (s.land ? 35 + (Math.max(-3000, s.height) / 1000) * 6.5 : 7);

const NS = 'http://www.w3.org/2000/svg', W = 320, SKY = 62, SEA = 48, DEEP = 66;
export function section(S: Sphere, w: World, N: Nature, d: Vec3, name: (plate: number) => string, km = 3000): HTMLElement {
  const P = slices(S, w, N, d, km), px = (s: Slice) => (s.x / km) * W, up = (m: number) => SKY - (m > 0 ? (m / 6000) * (SKY - 12) : (m / 9000) * SEA), low = (k: number) => SKY + SEA + ((k - 6) / 64) * DEEP;
  // Weich statt sprunghaft: Am Rand zum Meeresboden wird die Kruste über eine kurze Strecke dünner
  const thick = P.map((_, i) => { let a = 0, n = 0; for (let k = Math.max(0, i - 5); k <= Math.min(P.length - 1, i + 5); k++) { a += crustKm(P[k]); n++; } return a / n; });
  const el = (tag: string, a: Record<string, string | number>, text?: string) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, String(a[k])); if (text) e.textContent = text; return e; };
  const base = (i: number) => Math.max(up(P[i].height) + 5, low(thick[i])), svg = el('svg', { viewBox: `0 0 ${W} ${SKY + SEA + DEEP}`, role: 'img', 'aria-label': `Querschnitt durch die Erdkruste, ${km} km von Westen nach Osten` });
  const run = (f: (i: number) => number) => P.map((s, i) => `${px(s).toFixed(1)} ${f(i).toFixed(1)}`), H = SKY + SEA + DEEP;
  svg.append(el('rect', { width: W, height: H, fill: '#e9a35f' }), el('path', { d: `M0 0L${W} 0L${run(base).reverse().join('L')}Z`, fill: '#a98e78' }));
  // Himmel und Wasser liegen über der Kruste, das Gestein als Band an der Oberfläche
  svg.append(el('path', { d: `M0 0L${W} 0L${run((i) => up(P[i].height)).reverse().join('L')}Z`, fill: '#dcebf0' }), el('path', { d: `M0 ${SKY}L${W} ${SKY}L${run((i) => Math.max(SKY, up(P[i].height))).reverse().join('L')}Z`, fill: '#5a9bc4' }));
  // Gleiche Gesteine nebeneinander sind ein Stück, sonst blitzen Nähte auf
  for (let i = 0, k = 1; k < P.length; k++) if (k === P.length - 1 || P[k].rock !== P[i].rock) {
    const top = P.slice(i, k + 1).map((s) => `${px(s).toFixed(1)} ${up(s.height).toFixed(1)}`), low = P.slice(i, k + 1).map((s) => `${px(s).toFixed(1)} ${(up(s.height) + 7).toFixed(1)}`).reverse();
    svg.append(el('path', { d: `M${top.join('L')}L${low.join('L')}Z`, fill: P[i].rock ? ROCK_COLORS[P[i].rock] : '#5b6b70' }));
    i = k;
  }
  for (let i = 1; i < P.length; i++) if (P[i].plate !== P[i - 1].plate) {
    const [e] = eastNorth(P[i].at), of = (id: number) => w.plates.find((p) => p.id === id)?.w ?? [0, 0, 0] as Vec3, open = dot(sub(velocityAt(of(P[i].plate), P[i].at), velocityAt(of(P[i - 1].plate), P[i].at)), e), x = px(P[i]);
    // Taucht eine Platte ab, neigt sich die Grenze unter die leichtere Seite
    const lean = open < -0.5 ? (P[i - 1].land === P[i].land ? 0 : P[i].land ? 34 : -34) : 0;
    svg.append(el('path', { d: `M${x} ${up(P[i].height)}L${x + lean} ${H}`, stroke: '#a3195b', 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }));
  }
  let last = -99;
  P.forEach((s, i) => { if (s.volcano && px(s) - last > 12) { last = px(s); svg.append(el('path', { d: `M${last - 5} ${up(s.height) + 1}L${last} ${up(s.height) - 9}L${last + 5} ${up(s.height) + 1}Z`, fill: '#c2331f' }), el('path', { d: `M${last} ${up(s.height)}V${base(i)}`, stroke: '#c2331f', 'stroke-width': 1.4 })); } });
  const mid = P[P.length >> 1];
  svg.append(el('path', { d: `M${W / 2 - 4} ${Math.max(2, up(Math.max(0, mid.height)) - 20)}h8l-4 7Z`, fill: '#14303f' }));
  for (const [x, t, a] of [[4, 'West', 'start'], [W - 4, 'Ost', 'end']] as const) svg.append(el('text', { x, y: 11, 'text-anchor': a, 'font-size': 10, fill: '#14303f' }, t));
  svg.append(el('text', { x: 4, y: H - 5, 'font-size': 10, fill: '#3b2412' }, 'Erdmantel'));
  const plates = [...new Set(P.map((s) => s.plate))];
  return h('figure', { class: 'section' }, svg as unknown as HTMLElement, h('figcaption', {}, `${nf.format(km)} km von West nach Ost, Höhen stark vergrößert. Unter dem Pfeil ist die Kruste etwa ${nf.format(Math.round(crustKm(mid)))} km dick.${plates.length > 1 ? ` Rot gestrichelt sind Grenzen zwischen Platten (${plates.map(name).join(', ')}).` : ''}`));
}
