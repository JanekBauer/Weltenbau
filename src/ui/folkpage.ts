/** Seite eines Volks: Rasse, Sprache, wo es lebt und mit wem es verwandt ist */
import { ageName } from '../core/history/history';
import { ARTS, giftText } from '../core/history/lore';
import { styleOf } from '../core/history/townstyle';
import { alive, type Age, type Culture } from '../core/history/types';
import { short } from './chart';
import { h, nf } from './dom';
import { kinDialog } from './kin';
import { loreDialog } from './lore';
import type { StoryPanel } from './storypanel';
import { nature } from './storytext';

export const FOLK_OR_RACE = 'Eine Rasse ist die Abstammung, etwa Menschen oder Elfen. Ein Volk ist ein Teil davon mit eigener Sprache.';
export function folkPage(P: StoryPanel, A: Age, k: Culture): HTMLElement[] {
  const s = P.s, race = A.races[k.race], towns = A.cities.filter((c) => alive(c) && c.culture === k.id).sort((a, b) => b.pop - a.pop), kids = A.cultures.filter((x) => x.from === k.id), log = s.story!.log.filter((e) => e.year <= A.year && e.text.includes(`{k:${k.id}}`));
  let people = 0, cells = 0;
  for (let c = 0; c < A.folk.length; c++) if (A.folk[c] === k.id) { people += A.pop[c]; cells++; }
  const realms = A.realms.filter((r) => alive(r) && r.culture === k.id).sort((a, b) => b.pop - a.pop), free = s.busy === 'nein';
  const inTown = towns.reduce((a, c) => a + c.pop, 0), all = A.pop.reduce((a, b) => a + b, 0) + A.cities.reduce((a, c) => a + (alive(c) ? c.pop : 0), 0), arts = Object.entries(k.arts ?? {}).sort((a, b) => b[1] - a[1] || +b[0] - +a[0]);
  const color = h('input', { type: 'color', value: k.color, 'aria-label': 'Farbe auf der Karte', disabled: !free, onchange: () => { color.blur(); s.editStory((B) => { B.cultures[k.id].color = color.value; }); } });
  const row = (x: Culture, what: string) => h('button', { type: 'button', class: 'realmrow who', onclick: () => P.act.open({ kind: 'volk', id: x.id }) }, h('i', { style: `background:${x.color}` }), h('span', {}, x.name, h('small', {}, what)));
  return [
    h('section', { class: 'place' }, P.head(P.name(k.name, 'Name des Volks', (v) => s.editStory((B) => { B.cultures[k.id].name = v; }))),
      h('p', { class: 'meta' }, `Volk der Rasse ${race.name}${k.gone !== undefined ? `, erloschen im Jahr ${k.gone}` : k.since !== undefined ? `, eigene Sprache seit dem Jahr ${k.since}` : ''}`),
      P.facts([['Bevölkerung', k.gone === undefined ? `${short(Math.round(people + inTown))} (${nf.format(+(100 * (people + inTown) / Math.max(1, all)).toFixed(1))} % der Welt)` : null], ['Stadtbewohner', inTown ? short(Math.round(inTown)) : null], ['Fläche', `${short(cells * 510.07e6 / A.folk.length)} km²`], ['Städte', nf.format(towns.length)], ['Zeitalter', ageName(k.tech)], ['Glaube', A.faiths[k.faith] ? P.ref('glaube', k.faith, A.faiths[k.faith].name) : null]]),
      h('div', { class: 'between' }, h('span', {}, 'Farbe auf der Karte'), color), h('p', { class: 'hint' }, FOLK_OR_RACE)),
    ...(k.gone === undefined ? [h('section', {}, h('h2', {}, 'Lebensart'), h('p', {}, nature(race)), h('p', {}, styleOf(k.race).look))] : []),
    ...(realms.length ? [h('section', {}, h('h2', {}, 'Ihre Reiche'), ...P.long('mehr-reiche', realms.map((r) => h('button', { type: 'button', class: 'realmrow', onclick: () => P.act.open({ kind: 'reich', id: r.id }) }, h('i', { style: `background:${r.color}` }), h('span', {}, r.name), h('b', {}, short(Math.round(r.pop)))))))] : []),
    ...(k.gone === undefined ? [h('section', {}, h('div', { class: 'between' }, h('h2', {}, 'Wissen'), h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => loreDialog(s, (r) => P.act.open(r), k.id) }, 'Alles zeigen')),
      arts.length ? h('p', {}, `Sie kennen ${nf.format(arts.length)} von ${ARTS.length} Erfindungen. Zuletzt gelernt:`) : h('p', { class: 'hint' }, 'Noch haben sie nichts erfunden.'), ...P.long('mehr-wissen', arts.map(([i, y]) => h('button', { type: 'button', class: 'realmrow who', onclick: () => P.act.open({ kind: 'kunst', id: +i }) }, h('span', {}, ARTS[+i].name, h('small', {}, giftText(ARTS[+i]))), h('b', {}, String(y)))), 4))] : []),
    h('section', {}, h('div', { class: 'between' }, h('h2', {}, 'Verwandte'), h('button', { type: 'button', class: 'toggle', onclick: () => kinDialog(s, (r) => P.act.open(r), k.id) }, 'Stammbaum')), k.from !== undefined || kids.length ? h('div', { class: 'list' }, ...(k.from !== undefined ? [row(A.cultures[k.from], 'Von ihnen haben sie sich abgespalten')] : []), ...kids.map((x) => row(x, `abgespalten im Jahr ${x.since}`))) : h('p', { class: 'hint' }, 'Von diesem Volk hat sich noch keines abgespalten.')),
    ...(towns.length ? [h('section', {}, h('h2', {}, 'Städte'), ...P.long('mehr-orte', towns.map((c) => h('button', { type: 'button', class: 'realmrow', onclick: () => P.act.open({ kind: 'stadt', id: c.id }) }, h('span', {}, c.name), h('b', {}, short(c.pop))))))] : []),
    h('section', {}, h('h2', {}, 'Chronik'), P.log(log, A, 'Keine Einträge.')),
  ];
}
