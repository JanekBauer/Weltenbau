/** Seite eines Volks: Rasse, Sprache, wo es lebt und mit wem es verwandt ist */
import { ageName } from '../core/history/history';
import { ARTS, giftText } from '../core/history/lore';
import { styleOf } from '../core/history/townstyle';
import { alive, type Age, type Culture } from '../core/history/types';
import { short } from './chart';
import { h, nf } from './dom';
import { toldBy } from './sagas';
import { WONDERS } from './wondertexts';
import { HABITS, dailyOf } from './dailytexts';
import { landSection, surveyLand } from './landtexts';
import { kinDialog } from './kin';
import { realmsWith } from './mixture';
import { loreDialog } from './lore';
import { MEANINGS, languageName, soundChanges, townEndings, wordbook } from '../core/history/peoples';
import { curve } from './citytexts';
import { names, pointsOf } from './storytext';
import type { StoryPanel } from './storypanel';
import { nature } from './storytext';

export const FOLK_OR_RACE = 'Eine Rasse ist die Abstammung, etwa Menschen oder Elfen. Ein Volk ist ein Teil davon mit eigener Sprache.';
/** Sprache mit einem kleinen Wörterbuch, daneben dieselben Wörter bei Mutter, Töchtern und Schwestern */
function language(P: StoryPanel, A: Age, k: Culture): HTMLElement {
  const up = k.from === undefined ? undefined : A.cultures[k.from], kin = [...(up ? [up] : []), ...A.cultures.filter((x) => x.from === k.id), ...A.cultures.filter((x) => up && x.from === up.id && x !== k)].slice(0, 2), own = wordbook(k.speech), other = kin.map((x) => wordbook(x.speech)), shifts = up ? soundChanges(k.speech, up.speech) : [];
  return h('section', {}, h('h2', {}, 'Sprache'), h('p', {}, `Sie sprechen ${languageName(k.name)}. Ihre Städte enden gern auf ${names(townEndings(k.speech).map((x) => `-${x}`))}.${up && shifts.length ? ` Seit der Trennung von den ${up.name} hat sich die Aussprache verschoben: ${names(shifts)}.` : ''}`),
    h('table', { class: 'words' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, languageName(k.name).replace(/^Sprache der /, '')), ...kin.map((x) => h('th', {}, P.ref('volk', x.id, x.name))))), h('tbody', {}, ...MEANINGS.map((m, i) => h('tr', {}, h('th', {}, m), h('td', {}, own[i]), ...other.map((w) => h('td', {}, w[i])))))),
    h('p', { class: 'hint' }, kin.length ? 'Auf der Erde ist es ebenso: Aus lateinisch „pes“ und „tres“ wurde in den germanischen Sprachen f und th, englisch „foot“ und „three“. Jacob Grimm beschrieb diese Regel 1822.' : 'Trennt sich später ein Teil des Volks ab, steht hier daneben, was aus den Wörtern geworden ist.'));
}
/** Essen, Häuser, Kleidung und Feste, wie das Land sie vorgibt */
function daily(P: StoryPanel, A: Age, k: Culture): HTMLElement[] {
  const L = surveyLand(P.s, (c) => A.folk[c] === k.id, A.pop), d = L && dailyOf(P.s, A, k.id, L.home);
  return d ? [h('section', {}, h('h2', {}, 'Alltag'), h('dl', { class: 'facts daily' }, ...d.rows.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, `${b}.`)]), ...(HABITS[k.race] && k.race < 6 ? [h('dt', {}, 'Sitten'), h('dd', {}, HABITS[k.race])] : [])), h('p', { class: 'hint' }, d.earth))] : [];
}
/** Naturwunder im Land des Volks und was man sich darüber erzählt */
function sagas(P: StoryPanel, k: Culture): HTMLElement[] {
  const list = toldBy(P.s, k.id);
  return list.length ? [h('section', {}, h('h2', {}, 'Sagen und Naturwunder'), ...P.long('mehr-sagen', list.map((t) => h('div', { class: 'saga' }, h('button', { type: 'button', class: 'realmrow who', onclick: () => P.act.look(P.s.sphere.at(t.wonder.cell)) }, h('i', { style: `background:${WONDERS[t.wonder.kind].color}` }), h('span', {}, t.name, h('small', {}, `${WONDERS[t.wonder.kind].name}${t.holy ? ', heiliger Ort' : ''}`))), h('p', {}, t.saga)))))] : [];
}
export function folkPage(P: StoryPanel, A: Age, k: Culture): HTMLElement[] {
  const s = P.s, race = A.races[k.race], towns = A.cities.filter((c) => alive(c) && c.culture === k.id).sort((a, b) => b.pop - a.pop), kids = A.cultures.filter((x) => x.from === k.id), log = s.story!.log.filter((e) => e.year <= A.year && e.text.includes(`{k:${k.id}}`));
  let people = 0, cells = 0;
  for (let c = 0; c < A.folk.length; c++) if (A.folk[c] === k.id) { people += A.pop[c]; cells++; }
  const free = s.busy === 'nein';
  const inTown = towns.reduce((a, c) => a + c.pop, 0), all = A.pop.reduce((a, b) => a + b, 0) + A.cities.reduce((a, c) => a + (alive(c) ? c.pop : 0), 0), arts = Object.entries(k.arts ?? {}).sort((a, b) => b[1] - a[1] || +b[0] - +a[0]);
  const color = h('input', { type: 'color', value: k.color, 'aria-label': 'Farbe auf der Karte', disabled: !free, onchange: () => { color.blur(); s.editStory((B) => { B.cultures[k.id].color = color.value; }); } });
  const row = (x: Culture, what: string) => h('button', { type: 'button', class: 'realmrow who', onclick: () => P.act.open({ kind: 'volk', id: x.id }) }, h('i', { style: `background:${x.color}` }), h('span', {}, x.name, h('small', {}, what)));
  return [
    h('section', { class: 'place' }, P.head(P.name(k.name, 'Name des Volks', (v) => s.editStory((B) => { B.cultures[k.id].name = v; }))),
      h('p', { class: 'meta' }, `Volk der Rasse ${race.name}${k.gone !== undefined ? `, erloschen im Jahr ${k.gone}` : k.since !== undefined ? `, eigene Sprache seit dem Jahr ${k.since}` : ''}`),
      P.facts([['Bevölkerung', k.gone === undefined ? `${short(Math.round(people + inTown))} (${nf.format(+(100 * (people + inTown) / Math.max(1, all)).toFixed(1))} % der Welt)` : null], ['Stadtbewohner', inTown ? short(Math.round(inTown)) : null], ['Fläche', `${short(cells * 510.07e6 / A.folk.length)} km²`], ['Städte', nf.format(towns.length)], ['Zeitalter', ageName(k.tech)], ['Glaube', A.faiths[k.faith] ? P.ref('glaube', k.faith, A.faiths[k.faith].name) : null]]),
      h('div', { class: 'between' }, h('span', {}, 'Farbe auf der Karte'), color), h('p', { class: 'hint' }, FOLK_OR_RACE)),
    ...(k.gone === undefined ? [h('section', {}, h('h2', {}, 'Lebensart'), h('p', {}, nature(race)), h('p', {}, styleOf(k.race).look), curve(pointsOf(s.story!.series, `volk.${k.id}`, A)) ?? '')] : []),
    ...(cells ? landSection(s, A, (c) => A.folk[c] === k.id, P.act.open) : []),
    ...(cells && k.gone === undefined ? daily(P, A, k) : []),
    ...(cells && k.gone === undefined ? sagas(P, k) : []),
    language(P, A, k),
    ...realmsWith(P, A, 'folk', k.id, 'mehr-reiche', 'Reiche, in denen sie leben'),
    ...(k.gone === undefined ? [h('section', {}, h('div', { class: 'between' }, h('h2', {}, 'Wissen'), h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => loreDialog(s, (r) => P.act.open(r), k.id) }, 'Alles zeigen')),
      arts.length ? h('p', {}, `Sie kennen ${nf.format(arts.length)} von ${ARTS.length} Erfindungen. Zuletzt gelernt:`) : h('p', { class: 'hint' }, 'Noch haben sie nichts erfunden.'), ...P.long('mehr-wissen', arts.map(([i, y]) => h('button', { type: 'button', class: 'realmrow who', onclick: () => P.act.open({ kind: 'kunst', id: +i }) }, h('span', {}, ARTS[+i].name, h('small', {}, giftText(ARTS[+i]))), h('b', {}, String(y)))), 4))] : []),
    h('section', {}, h('div', { class: 'between' }, h('h2', {}, 'Verwandte'), h('button', { type: 'button', class: 'toggle', onclick: () => kinDialog(s, (r) => P.act.open(r), k.id) }, 'Stammbaum')), k.from !== undefined || kids.length ? h('div', { class: 'list' }, ...(k.from !== undefined ? [row(A.cultures[k.from], 'Von ihnen haben sie sich abgespalten')] : []), ...kids.map((x) => row(x, `abgespalten im Jahr ${x.since}`))) : h('p', { class: 'hint' }, 'Von diesem Volk hat sich noch keines abgespalten.')),
    ...(towns.length ? [h('section', {}, h('h2', {}, 'Städte'), ...P.long('mehr-orte', towns.map((c) => h('button', { type: 'button', class: 'realmrow', onclick: () => P.act.open({ kind: 'stadt', id: c.id }) }, h('span', {}, c.name), h('b', {}, short(c.pop))))))] : []),
    h('section', {}, h('h2', {}, 'Chronik'), P.log(log, A, 'Keine Einträge.')),
  ];
}
