/** Woraus ein Reich besteht, in Worten und Balken, und umgekehrt: in welchen Reichen ein Volk oder ein Glaube vorkommt. */
import { makeupOf, shares, type Makeup, type Side } from '../core/history/makeup';
import { alive, type Age, type Realm } from '../core/history/types';
import { short } from './chart';
import { h } from './dom';
import type { StoryPanel } from './storypanel';
import { names } from './storytext';

/** Zählen läuft über die ganze Karte, deshalb gilt das Ergebnis, bis Stand oder Jahr sich ändern. */
let last: { A: Age; year: number; all: Map<number, Makeup> } | undefined;
export const makeups = (A: Age) => (last?.A === A && last.year === A.year ? last : (last = { A, year: A.year, all: makeupOf(A) })).all;

/** Anteil als Text. Was da ist, wird nie auf null gerundet, und nur ein ganzer Anteil heißt 100 %. */
export const percent = (v: number) => (v < 0.01 ? 'unter 1 %' : `${v < 1 ? Math.min(99, Math.round(v * 100)) : 100} %`);
const MOST = 6;

/** „58 % Menschen und 42 % Zwerge“, was unter einem Prozent liegt, bleibt weg */
export function raceMix(A: Age, r: Realm): string {
  const list = shares(makeups(A).get(r.id), 'race').filter(([, v], i) => !i || v >= 0.01);
  return names(list.map(([k, v]) => `${percent(v)} ${A.races[k].name}`));
}
function bar(P: StoryPanel, A: Age, r: Realm, side: 'folk' | 'faith'): (HTMLElement | string)[] {
  const all = side === 'folk' ? A.cultures : A.faiths, own = side === 'folk' ? r.culture : r.faith, list = shares(makeups(A).get(r.id), side), top = list.slice(0, MOST), rest = list.slice(MOST).reduce((s, [, v]) => s + v, 0), what = side === 'folk' ? 'Volk der Herrschenden' : 'Glaube des Reichs';
  return [h('h3', {}, side === 'folk' ? 'Völker' : 'Glauben'),
    h('div', { class: 'strata', 'aria-hidden': 'true' }, ...top.map(([k, v]) => h('i', { style: `flex:${v};background:${all[k].color}` })), rest ? h('i', { style: `flex:${rest};background:#8b9ba2` }) : ''),
    h('div', { class: 'list' }, ...top.map(([k, v]) => h('button', { type: 'button', class: 'realmrow who', onclick: () => P.act.open({ kind: side === 'folk' ? 'volk' : 'glaube', id: k }) }, h('i', { style: `background:${all[k].color}` }),
      h('span', {}, all[k].name, h('small', {}, [side === 'folk' ? A.races[A.cultures[k].race].name : '', k === own ? what : ''].filter(Boolean).join(', '))), h('b', {}, percent(v)))),
      rest ? h('p', { class: 'hint' }, `Dazu ${list.length - MOST === 1 ? 'ein weiteres' : `${list.length - MOST} weitere`} mit zusammen ${percent(rest)}.`) : '')];
}
/** Abschnitt auf der Seite eines Reichs */
export function mixSection(P: StoryPanel, A: Age, r: Realm): HTMLElement[] {
  const m = makeups(A).get(r.id);
  if (!m) return [];
  const own = m.folk.get(r.culture) ?? 0, k = A.cultures[r.culture];
  const text = m.folk.size === 1 ? `Hier leben nur ${k.name}.` : own / m.all < 0.5 ? `Die ${k.name} herrschen, stellen aber nur ${percent(own / m.all)} der Bewohner.` : '';
  return [h('section', {}, h('div', { class: 'between' }, h('h2', {}, 'Wer hier lebt'), h('button', { type: 'button', class: 'toggle', onclick: () => P.act.charts(r.id, 'volk') }, 'Verlauf')),
    h('p', {}, [`${raceMix(A, r)}.`, text].filter(Boolean).join(' ')), ...bar(P, A, r, 'folk'), ...bar(P, A, r, 'faith'))];
}
/** In welchen Reichen lebt dieses Volk oder gilt dieser Glaube? Die mit den meisten Leuten zuerst. */
export function realmsWith(P: StoryPanel, A: Age, side: Side, id: number, key: string, title: string): HTMLElement[] {
  const list = [...makeups(A)].flatMap(([r, m]) => { const n = m[side].get(id) ?? 0; return n > 0 && alive(A.realms[r]) ? [{ r: A.realms[r], n, v: n / m.all }] : []; }).sort((a, b) => b.n - a.n);
  const rules = (r: Realm) => (side === 'folk' ? r.culture === id : side === 'faith' ? r.faith === id : A.cultures[r.culture].race === id);
  return list.length ? [h('section', {}, h('h2', {}, title), ...P.long(key, list.map(({ r, n, v }) => h('button', { type: 'button', class: 'realmrow who', onclick: () => P.act.open({ kind: 'reich', id: r.id }) }, h('i', { style: `background:${r.color}` }),
    h('span', {}, r.name, h('small', {}, `${percent(v)} des Reichs${rules(r) ? (side === 'faith' ? ', Glaube des Reichs' : ', hier herrschen sie') : ''}`)), h('b', {}, short(Math.round(n)))))))] : [];
}
