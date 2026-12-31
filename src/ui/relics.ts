/** Berühmte Schätze: eigene Seite, Liste der Welt und Verweise auf den Seiten von Reichen und Städten */
import { RELICS, WAFFE, lost } from '../core/history/relics';
import { alive, type Age, type Relic } from '../core/history/types';
import { h } from './dom';
import { relicDoes, relicLook, relicTrail } from './relictexts';
import type { StoryPanel } from './storypanel';
import { rich } from './storytext';

/** „Krone“, „Schwert“ */
export const relicWord = (x: Relic) => (x.kind === WAFFE ? x.arm ?? 'Waffe' : RELICS[x.kind].name);
export const relicWhere = (A: Age, x: Relic) => (lost(x) ? `verschollen seit dem Jahr ${x.lost}` : `in ${A.cities[x.city].name}`);
export const relicPlace = (A: Age, x: Relic) => (lost(x) && x.at !== undefined ? { cell: x.at } : A.cities[x.city]);
const dot = (x: Relic) => h('i', { class: 'dot', style: `background:${RELICS[x.kind].icon}` });

export function treasures(P: StoryPanel, list: Relic[]): Node | null {
  return list.length ? h('span', { class: 'stack' }, ...list.map((x) => P.ref('schatz', x.id, x.name))) : null;
}
export function relicSection(P: StoryPanel, A: Age): HTMLElement[] {
  const all = [...(A.relics ?? [])].sort((a, b) => Number(lost(a)) - Number(lost(b)) || a.made - b.made);
  if (!all.length) return [];
  return [h('section', {}, h('h2', {}, 'Schätze'), ...P.long('mehr-schaetze', all.map((x) => h('button', { type: 'button', class: 'realmrow who', onclick: () => P.act.open({ kind: 'schatz', id: x.id }) }, dot(x), h('span', {}, x.name, h('small', {}, `${relicWord(x)} ${relicWhere(A, x)}`))))))];
}
export function relicPage(P: StoryPanel, A: Age, x: Relic): HTMLElement[] {
  const s = P.s, log = s.story!.log.filter((e) => e.year <= A.year && e.text.includes(`{s:${x.id}}`)), c = A.cities[x.city], born = A.cities[x.born], due = x.due && A.realms[x.due[0]], trail = relicTrail(s.story!, A, x.id);
  return [
    h('section', { class: 'place' }, P.head(P.name(x.name, 'Name des Schatzes', (v) => s.editStory((B) => { B.relics![x.id].name = v; }))),
      h('p', { class: 'meta' }, `${relicWord(x)}, bekannt seit dem Jahr ${x.made}`),
      lost(x) ? h('p', {}, `Seit dem Jahr ${x.lost} verschollen, zuletzt gesehen in `, P.ref('stadt', c.id, c.name), '. Vielleicht findet es eines Tages jemand.') : '',
      h('p', {}, relicLook(x)),
      P.facts([['Liegt in', lost(x) ? null : P.ref('stadt', c.id, c.name)], ['Gehört', lost(x) ? null : P.ref('reich', c.realm, A.realms[c.realm].name)], ['Stammt aus', P.ref('stadt', born.id, born.name)],
        [x.kind === WAFFE ? 'Zuerst geführt von' : 'Geschaffen von', x.by ? h('span', {}, ...rich(A, x.by, P.act.open)) : null], ['Heilig für', x.faith !== undefined ? P.ref('glaube', x.faith, A.faiths[x.faith].name) : null],
        ['Zurückgefordert von', !lost(x) && due && alive(due) ? P.ref('reich', due.id, due.name) : null]]),
      h('p', { class: 'hint' }, relicDoes(A, x))),
    ...(trail.length > 1 ? [h('section', {}, h('h2', {}, 'Sein Weg'), h('p', { class: 'hint' }, 'Die Karte zeigt, wo der Schatz nacheinander lag.'), ...P.long('schatzweg', trail.map((t, i) => h('p', { class: 'way' }, `${i + 1}. `, P.ref('stadt', t.city, A.cities[t.city].name), h('b', {}, String(t.year))))))] : []),
    h('section', {}, h('h2', {}, 'Was geschah'), P.log(log, A, 'Keine Einträge.')),
  ];
}
