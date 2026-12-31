/** Seite einer Ware und die Liste aller Waren */
import { marketOf } from '../core/history/market';
import { BIOME_NAMES, ORE_NAMES } from '../core/land';
import { FIELDS, GOODS } from '../core/history/trade';
import type { Age, City } from '../core/history/types';
import { short } from './chart';
import { ORE_WHY } from './describe';
import { h, nf } from './dom';
import { GOOD_TEXTS } from './goodtexts';
import { names } from './storytext';
import { landReach } from './ways';
import type { StoryPanel } from './storypanel';

export const priceWord = (f: number) => (f < 0.6 ? 'sehr billig' : f < 0.85 ? 'billig' : f < 1.25 ? 'üblich' : f < 2 ? 'teuer' : 'sehr teuer');
const times = (f: number) => `${nf.format(+f.toFixed(1))}-fach`;

export function goodPage(P: StoryPanel, A: Age, id: number): HTMLElement[] {
  const g = GOODS[id], m = marketOf(A, id), amount = (v: number) => short(Math.max(0.1, +v.toFixed(1)));
  const row = (c: City, what: string) => h('button', { type: 'button', class: 'realmrow', onclick: () => P.act.open({ kind: 'stadt', id: c.id }) }, h('span', {}, c.name), h('b', {}, what));
  const part = (key: string, title: string, list: HTMLElement[], hint = '') => (list.length ? [h('section', {}, h('h2', {}, title), hint ? h('p', { class: 'hint' }, hint) : '', ...P.long(`ware-${key}`, list))] : []);
  const T = GOOD_TEXTS[id], ore = ORE_NAMES.indexOf(g.name), lands = FIELDS.map((f, b) => ({ b, v: f?.find(([k]) => k === id)?.[1] ?? 0 })).filter((x) => x.v).sort((x, y) => y.v - x.v).slice(0, 4).map((x) => BIOME_NAMES[x.b]), days = Math.round(landReach(id));
  const texts = [T.use, ...(ore > 1 ? [ORE_WHY[ore]] : lands.length ? [`Am meisten davon liefern diese Landschaften: ${names(lands)}.`] : []), `Nach etwa ${nf.format(days)} Reisetagen über Land kostet die Fracht so viel wie die Ware selbst, auf See erst nach ${nf.format(2 * days)}.`, T.earth];
  return [
    h('section', { class: 'place' }, P.head(h('h2', {}, h('i', { class: 'dot', style: `background:${g.color}` }), g.name)),
      h('p', { class: 'meta' }, g.luxury ? 'Luxusware, vor allem reiche Städte kaufen sie' : 'Ware für jeden Tag'),
      P.facts([['Preis', `${priceWord(m.price)} (${times(m.price)})`], ['Hergestellt im Jahr', amount(m.made)], ['Gebraucht im Jahr', amount(m.need)], ['Auf Handelswegen', m.traded ? amount(m.traded) : 'nichts']]),
      h('p', { class: 'hint' }, m.ways.length ? 'Die Karte zeigt, woher die Ware kommt und wohin sie geht.' : 'Mit dieser Ware wird gerade nicht gehandelt.')),
    ...(texts.length ? [h('section', {}, h('h2', {}, 'Wozu man sie braucht'), ...texts.map((t) => h('p', {}, t)))] : []),
    ...part('her', 'Hier kommt sie her', m.makers.slice(0, 20).map((x) => row(x.c, amount(x.v)))),
    ...part('hin', 'Hier wird sie gekauft', m.takers.slice(0, 20).map((x) => row(x.c, amount(x.v)))),
    ...part('not', 'Hier fehlt sie', m.dear.slice(0, 20).map((x) => row(x.c, `${nf.format(+x.f.toFixed(1))}-mal so teuer`))),
    ...part('weg', 'Die größten Wege', m.ways.slice(0, 12).map((w) => h('button', { type: 'button', class: 'realmrow', onclick: () => P.act.open({ kind: 'weg', id: Math.min(w.a.id, w.b.id) * 65536 + Math.max(w.a.id, w.b.id) }) }, h('span', {}, `${w.a.name} nach ${w.b.name}`), h('b', {}, amount(w.v))))),
  ];
}
