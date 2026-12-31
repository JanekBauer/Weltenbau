/** Geologie zum Lesen: Gestein eines Orts, was daraus folgt, und ein Querschnitt durch die Kruste. */
import { heightAt } from '../core/export';
import type { Nature } from '../core/nature';
import { ROCK_NAMES, karst } from '../core/rocks';
import { RADIUS_KM, type Sphere } from '../core/sphere';
import { velocityAt } from '../core/tectonics';
import { add, dot, eastNorth, norm, scale, sub, type Vec3 } from '../core/vec';
import { Volcano } from '../core/volcanoes';
import type { World } from '../core/world';
import { h, nf } from './dom';
import { dialog } from './dialogs';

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

export function rockText(N: Nature, c: number): string {
  const r = N.land.rock[c], t = ROCK_TEXTS[r];
  if (!r) return '';
  return [t.how, t.land, karst(r, N.climate.rain[c]) ? 'Regenwasser löst den Kalk auf. Darum gibt es hier Höhlen, eingestürzte Mulden und Bäche, die plötzlich im Boden verschwinden. Auf der Erde trinkt etwa jeder zehnte Mensch Wasser aus solchem Gestein.' : ''].filter(Boolean).join(' ');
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

const NS = 'http://www.w3.org/2000/svg';
type Name = (plate: number) => string;
/** Breiten des Querschnitts in km. Feiner lohnt sich nicht, die Zellen der Welt sind rund 90 km breit. */
export const SPANS = [600, 1200, 2000, 3000, 6000, 12000];
let span = 3000;
/** Runde Höhe, die alles im Ausschnitt fasst */
export const peakOf = (P: Slice[]) => { const m = Math.max(...P.map((s) => s.height)); return [500, 1000, 2000, 3000, 4000, 6000, 8000].find((v) => v >= m) ?? Math.ceil(m / 1000) * 1000; };
/** Zeichnet den Schnitt. `W` ist die Breite der Zeichnung, `H` ihre Höhe. */
function cut(P: Slice[], w: World, km: number, W: number, H: number) {
  const SKY = H * 0.36, SEA = H * 0.27, DEEP = H - SKY - SEA, top = peakOf(P), low_ = Math.min(-1000, ...P.map((s) => s.height)), px = (s: Slice) => (s.x / km) * W, up = (m: number) => SKY - (m > 0 ? (m / top) * (SKY - 18) : (m / -low_) * -SEA * 0.92), low = (k: number) => SKY + SEA + ((k - 6) / 64) * DEEP;
  // Weich statt sprunghaft: Am Rand zum Meeresboden wird die Kruste über eine kurze Strecke dünner
  const reach = Math.max(2, Math.round((95 / km) * (P.length - 1))), thick = P.map((_, i) => { let a = 0, n = 0; for (let k = Math.max(0, i - reach); k <= Math.min(P.length - 1, i + reach); k++) { a += crustKm(P[k]); n++; } return a / n; });
  const el = (tag: string, a: Record<string, string | number>, text?: string) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, String(a[k])); if (text) e.textContent = text; return e; };
  const base = (i: number) => Math.max(up(P[i].height) + 5, low(thick[i])), svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Querschnitt durch die Erdkruste, ${km} km von Westen nach Osten` }) as SVGSVGElement;
  const run = (f: (i: number) => number) => P.map((s, i) => `${px(s).toFixed(1)} ${f(i).toFixed(1)}`), words = { 'font-size': 12, 'font-family': '"Alegreya Sans", sans-serif', fill: '#14303f' };
  svg.append(el('rect', { width: W, height: H, fill: '#e9a35f' }), el('path', { d: `M0 0L${W} 0L${run(base).reverse().join('L')}Z`, fill: '#a98e78' }));
  // Himmel und Wasser liegen über der Kruste, das Gestein als Band an der Oberfläche
  svg.append(el('path', { d: `M0 0L${W} 0L${run((i) => up(P[i].height)).reverse().join('L')}Z`, fill: '#dcebf0' }), el('path', { d: `M0 ${SKY}L${W} ${SKY}L${run((i) => Math.max(SKY, up(P[i].height))).reverse().join('L')}Z`, fill: '#5a9bc4' }));
  for (const m of [top / 2, top]) svg.append(el('path', { d: `M0 ${up(m).toFixed(1)}H${W}`, stroke: '#14303f', 'stroke-width': 0.6, 'stroke-dasharray': '2 4', opacity: 0.45 }));
  // Gleiche Gesteine nebeneinander sind ein Stück, sonst blitzen Nähte auf
  for (let i = 0, k = 1; k < P.length; k++) if (k === P.length - 1 || P[k].rock !== P[i].rock) {
    const over = P.slice(i, k + 1).map((s) => `${px(s).toFixed(1)} ${up(s.height).toFixed(1)}`), under = P.slice(i, k + 1).map((s) => `${px(s).toFixed(1)} ${(up(s.height) + H * 0.04).toFixed(1)}`).reverse();
    svg.append(el('path', { d: `M${over.join('L')}L${under.join('L')}Z`, fill: P[i].rock ? ROCK_COLORS[P[i].rock] : '#5b6b70' }));
    i = k;
  }
  svg.append(el('path', { d: `M${run((i) => up(P[i].height)).join('L')}`, fill: 'none', stroke: '#14303f', 'stroke-width': 1.1, 'stroke-linejoin': 'round' }));
  for (let i = 1; i < P.length; i++) if (P[i].plate !== P[i - 1].plate) {
    const [e] = eastNorth(P[i].at), of = (id: number) => w.plates.find((p) => p.id === id)?.w ?? [0, 0, 0] as Vec3, open = dot(sub(velocityAt(of(P[i].plate), P[i].at), velocityAt(of(P[i - 1].plate), P[i].at)), e), x = px(P[i]);
    // Taucht eine Platte ab, neigt sich die Grenze unter die leichtere Seite
    const lean = open < -0.5 ? (P[i - 1].land === P[i].land ? 0 : P[i].land ? 34 : -34) : 0;
    svg.append(el('path', { d: `M${x} ${up(P[i].height)}L${x + lean} ${H}`, stroke: '#a3195b', 'stroke-width': 1.6, 'stroke-dasharray': '4 3', fill: 'none' }));
  }
  let last = -99;
  P.forEach((s, i) => { if (s.volcano && px(s) - last > 12) { last = px(s); svg.append(el('path', { d: `M${last - 5} ${up(s.height) + 1}L${last} ${up(s.height) - 9}L${last + 5} ${up(s.height) + 1}Z`, fill: '#c2331f' }), el('path', { d: `M${last} ${up(s.height)}V${base(i)}`, stroke: '#c2331f', 'stroke-width': 1.4 })); } });
  svg.append(el('path', { d: `M${W / 2 - 4} ${Math.max(2, up(Math.max(0, P[P.length >> 1].height)) - 20)}h8l-4 7Z`, fill: '#14303f' }));
  for (const [x, t, a] of [[4, 'West', 'start'], [W - 4, 'Ost', 'end']] as const) svg.append(el('text', { x, y: 12, 'text-anchor': a, ...words }, t));
  svg.append(el('text', { x: 4, y: up(top) + 13, ...words, opacity: 0.8 }, `${nf.format(top)} m`), el('text', { x: 4, y: H - 5, ...words, fill: '#3b2412' }, 'Erdmantel'));
  const line = el('path', { stroke: '#a3195b', 'stroke-width': 1.4, fill: 'none', visibility: 'hidden' }), dot_ = el('circle', { r: 4, fill: '#a3195b', stroke: '#fff', 'stroke-width': 1.4, visibility: 'hidden' });
  svg.append(line, dot_);
  return { svg, point(i: number | null) {
    for (const e of [line, dot_]) e.setAttribute('visibility', i === null ? 'hidden' : 'visible');
    if (i === null) return;
    line.setAttribute('d', `M${px(P[i])} 0V${H}`); dot_.setAttribute('cx', String(px(P[i]))); dot_.setAttribute('cy', String(up(P[i].height)));
  } };
}
/**
 * Kleiner Querschnitt mit Knöpfen zum Heran- und Herausholen. Zeigt man hinein, steht darunter, was dort ist, ein Tipp führt über `go` an die Stelle.
 * `large` ist die Fassung im eigenen Fenster.
 */
export function section(S: Sphere, w: World, N: Nature, d: Vec3, name: Name, go?: (d: Vec3) => void, large?: boolean): HTMLElement {
  const W = large ? 900 : 320, H = large ? 420 : 190, hold = h('div', { class: 'cut' }), say = h('p', { class: 'reading', 'aria-live': 'polite' }), about = h('figcaption');
  let P: Slice[] = [], draw = cut(slices(S, w, N, d, span, 4), w, span, W, H);
  const at = (e: PointerEvent) => { const b = draw.svg.getBoundingClientRect(); return Math.max(0, Math.min(P.length - 1, Math.round(((e.clientX - b.left) / b.width) * (P.length - 1)))); };
  const idle = () => { draw.point(null); say.textContent = go ? 'Zeig in die Zeichnung, um Höhe und Gestein zu lesen. Ein Tipp bringt dich hin.' : 'Zeig in die Zeichnung, um Höhe und Gestein zu lesen.'; };
  const read = (i: number) => {
    const s = P[i], far = Math.round((s.x - span / 2) / 10) * 10, m = Math.round(s.height / 10) * 10;
    draw.point(i);
    say.textContent = `${far ? `${nf.format(Math.abs(far))} km ${far < 0 ? 'westlich' : 'östlich'}` : 'Genau hier'}: ${m >= 0 ? `${nf.format(m)} m hoch` : `${nf.format(-m)} m tief`}${s.rock ? `, ${ROCK_NAMES[s.rock]}` : ''}, Kruste ${nf.format(Math.round(crustKm(s)))} km dick, ${name(s.plate)}`;
  };
  const near = h('button', { type: 'button', class: 'icon', 'aria-label': 'Näher heran', title: 'Näher heran', onclick: () => zoom(-1) }, '+'), wide = h('button', { type: 'button', class: 'icon', 'aria-label': 'Weiter weg', title: 'Weiter weg', onclick: () => zoom(1) }, '−'), width = h('output');
  const zoom = (by: number) => { span = SPANS[Math.max(0, Math.min(SPANS.length - 1, SPANS.indexOf(span) + by))]; show(); };
  const show = () => {
    P = slices(S, w, N, d, span, large ? 450 : 200); draw = cut(P, w, span, W, H);
    const { svg } = draw, plates = [...new Set(P.map((s) => s.plate))];
    let from = 0;
    svg.addEventListener('pointermove', (e) => read(at(e))); svg.addEventListener('pointerleave', idle);
    svg.addEventListener('pointerdown', (e) => { from = e.clientX; read(at(e)); });
    svg.addEventListener('click', (e) => { if (go && Math.abs(e.clientX - from) < 8) go(P[at(e as PointerEvent)].at); });
    svg.addEventListener('wheel', (e) => { e.preventDefault(); if (Math.abs((turned += e.deltaY)) > 60) { zoom(Math.sign(turned)); turned = 0; } }, { passive: false });
    hold.replaceChildren(svg); idle();
    near.disabled = span === SPANS[0]; wide.disabled = span === SPANS[SPANS.length - 1]; width.textContent = `${nf.format(span)} km`;
    about.textContent = `Von West nach Ost, Höhen stark vergrößert. Unter dem Pfeil ist die Kruste etwa ${nf.format(Math.round(crustKm(P[P.length >> 1])))} km dick.${plates.length > 1 ? ` Rot gestrichelt sind Grenzen zwischen Platten (${plates.map(name).join(', ')}).` : ''}`;
  };
  let turned = 0;
  show();
  const bar = h('div', { class: 'cutbar' }, near, wide, width, large ? null : h('button', { type: 'button', class: 'link', onclick: () => {
    const win = dialog('Querschnitt', h('div', { class: 'bigcut' }, section(S, w, N, d, name, go && ((x) => { win.close(); go(x); }), true)));
    win.classList.add('worlds'); win.addEventListener('close', show);
  } }, 'Groß ansehen'));
  return h('figure', { class: `section${large ? ' large' : ''}` }, hold, bar, say, about);
}
