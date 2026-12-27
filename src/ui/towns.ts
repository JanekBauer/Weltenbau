import type { Session } from '../app/session';
import { alive, type City } from '../core/history/types';
import { short } from './chart';
import { dialog } from './dialogs';
import { h, nf } from './dom';
import { fold } from './search';
import { stateOf, type Ref } from './storytext';

type Order = 'pop' | 'name' | 'realm' | 'founded';
const ORDERS: [Order, string][] = [['pop', 'Einwohner'], ['name', 'Name'], ['realm', 'Reich'], ['founded', 'Alter']];
/** Städte nach Name oder Reich gefiltert und sortiert */
export function townList(all: City[], realmOf: (c: City) => string, text: string, by: Order): City[] {
  const q = fold(text.trim()), name = (a: City, b: City) => a.name.localeCompare(b.name, 'de');
  return all.filter((c) => alive(c) && (!q || fold(c.name).includes(q) || fold(realmOf(c)).includes(q)))
    .sort((a, b) => (by === 'pop' ? b.pop - a.pop : by === 'founded' ? a.founded - b.founded : by === 'realm' ? realmOf(a).localeCompare(realmOf(b), 'de') || b.pop - a.pop : 0) || name(a, b));
}
/** Alle Städte der Welt auf einen Blick */
export function townsDialog(s: Session, open: (r: Ref) => void) {
  const A = s.age;
  if (!A) return;
  const realm = (c: City) => A.realms[c.realm]?.name ?? '';
  const input = h('input', { type: 'search', 'aria-label': 'Städte filtern', placeholder: 'Stadt oder Reich', autocomplete: 'off', spellcheck: 'false' });
  const by = h('select', { id: 'sl-folge', onchange: () => draw() }, ...ORDERS.map(([k, n]) => h('option', { value: k }, n)));
  const count = h('p', { class: 'hint', role: 'status' }), list = h('div', { class: 'list' });
  const draw = () => {
    const hits = townList(A.cities, realm, input.value, by.value as Order);
    count.textContent = hits.length === 1 ? 'Eine Stadt' : hits.length ? `${nf.format(hits.length)} Städte` : 'Keine Stadt gefunden.';
    list.replaceChildren(...hits.map((c) => h('button', { type: 'button', class: 'realmrow who', onclick: () => { d.close(); open({ kind: 'stadt', id: c.id }); } },
      h('i', { style: `background:${A.realms[c.realm]?.color ?? 'none'}` }), h('span', {}, c.name, h('small', {}, `${A.realms[c.realm]?.capital === c.id ? 'Hauptstadt' : stateOf(c)} in ${realm(c)}, seit ${c.founded}`)), h('b', {}, short(c.pop)))));
  };
  input.addEventListener('input', draw);
  const d = dialog('Alle Städte', h('div', { class: 'search towns' }, input, h('div', { class: 'between' }, h('label', { for: 'sl-folge' }, 'Sortieren nach'), by), count, list));
  d.classList.add('finder');
  draw();
}
