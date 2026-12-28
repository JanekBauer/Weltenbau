/** Seite einer Ware und die Liste aller Waren */
import { marketOf } from '../core/history/market';
import { GOODS } from '../core/history/trade';
import type { Age, City } from '../core/history/types';
import { short } from './chart';
import { h, nf } from './dom';
import type { StoryPanel } from './storypanel';

export const priceWord = (f: number) => (f < 0.6 ? 'sehr billig' : f < 0.85 ? 'billig' : f < 1.25 ? 'üblich' : f < 2 ? 'teuer' : 'sehr teuer');
const times = (f: number) => `${nf.format(+f.toFixed(1))}-fach`;

export function goodPage(P: StoryPanel, A: Age, id: number): HTMLElement[] {
  const g = GOODS[id], m = marketOf(A, id), amount = (v: number) => short(Math.max(0.1, +v.toFixed(1)));
  const row = (c: City, what: string) => h('button', { type: 'button', class: 'realmrow', onclick: () => P.act.open({ kind: 'stadt', id: c.id }) }, h('span', {}, c.name), h('b', {}, what));
  const part = (key: string, title: string, list: HTMLElement[], hint = '') => (list.length ? [h('section', {}, h('h2', {}, title), hint ? h('p', { class: 'hint' }, hint) : '', ...P.long(`ware-${key}`, list))] : []);
  return [
    h('section', { class: 'place' }, P.head(h('h2', {}, h('i', { class: 'dot', style: `background:${g.color}` }), g.name)),
      h('p', { class: 'meta' }, g.luxury ? 'Luxusware, vor allem reiche Städte kaufen sie' : 'Ware für jeden Tag'),
      P.facts([['Preis', `${priceWord(m.price)} (${times(m.price)})`], ['Hergestellt im Jahr', amount(m.made)], ['Gebraucht im Jahr', amount(m.need)], ['Auf Handelswegen', m.traded ? amount(m.traded) : 'nichts']]),
      h('p', { class: 'hint' }, m.ways.length ? 'Die Karte zeigt, woher die Ware kommt und wohin sie geht.' : 'Mit dieser Ware wird gerade nicht gehandelt.')),
    ...part('her', 'Hier kommt sie her', m.makers.slice(0, 20).map((x) => row(x.c, amount(x.v)))),
    ...part('hin', 'Hier wird sie gekauft', m.takers.slice(0, 20).map((x) => row(x.c, amount(x.v)))),
    ...part('not', 'Hier fehlt sie', m.dear.slice(0, 20).map((x) => row(x.c, `${times(x.f)} so teuer`))),
    ...part('weg', 'Die größten Wege', m.ways.slice(0, 12).map((w) => h('p', { class: 'way' }, P.ref('stadt', w.a.id, w.a.name), ' nach ', P.ref('stadt', w.b.id, w.b.name), h('b', {}, amount(w.v))))),
  ];
}
