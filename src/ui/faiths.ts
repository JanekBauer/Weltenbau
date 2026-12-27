import type { Session } from '../app/session';
import { RULES, addFaith } from '../core/history/faith';
import { Teller } from '../core/history/teller';
import { alive, type Age, type Faith } from '../core/history/types';
import { dialog } from './dialogs';
import { h, nf } from './dom';

/** „dem Reinen Kult der Sonne“, „dem Glauben der Erde“ */
export const toFaith = (name: string) => `dem ${name.replace(/^(\S+)er (?=Kult|Glaube|Orden|Weg)/, '$1en ').replace(/Glaube(?= )/, 'Glauben')}`;

/** Alle Glauben, abgespaltene eingerückt unter ihrem Ursprung */
export function faithSection(A: Age, open: boolean, toggled: (open: boolean) => void, look: (cell: number) => void): HTMLElement[] {
  if (!A.cities.length) return [];
  const towns = A.faiths.map(() => 0);
  for (const c of A.cities) if (alive(c)) towns[c.faith]++;
  const row = (f: Faith): HTMLElement => {
    const holy = f.holy === undefined ? undefined : A.cities[f.holy], below = A.faiths.filter((x) => x.from === f.id).map(row);
    const what = [f.from === undefined ? '' : `abgespalten ${f.since}`, f.gone !== undefined ? `erloschen ${f.gone}` : towns[f.id] === 1 ? 'eine Stadt' : `${nf.format(towns[f.id])} Städte`, holy && f.gone === undefined ? `heilige Stadt ${holy.name}` : '', f.rule === undefined || f.gone !== undefined ? '' : `Gebot: ${RULES[f.rule]?.name ?? ''}`].filter(Boolean).join(', ');
    return h('li', { class: f.gone !== undefined ? 'gone' : '' }, h('button', { type: 'button', disabled: !holy, title: f.rule === undefined ? '' : RULES[f.rule]?.hint ?? '', onclick: () => holy && look(holy.cell) }, h('i', { class: 'dot', style: `background:${f.color}` }), h('span', {}, f.name, h('small', {}, what))), ...(below.length ? [h('ul', {}, ...below)] : []));
  };
  const n = A.faiths.filter((f) => f.gone === undefined).length;
  return [h('section', {}, h('h2', {}, 'Glauben'), h('details', { class: 'tribes', open, ontoggle: (e: Event) => toggled((e.target as HTMLDetailsElement).open) }, h('summary', {}, n === 1 ? 'Ein Glaube' : `${n} Glauben und ihre Abspaltungen`), h('ul', {}, ...A.faiths.filter((f) => f.from === undefined).map(row))))];
}

/** Von einer Stadt aus einen eigenen Glauben stiften oder den dortigen spalten. */
export function faithDialog(s: Session, city: number) {
  const A = s.age;
  if (!A || s.busy !== 'nein') return;
  const c = A.cities[city], r = A.realms[c.realm], old = A.faiths[c.faith];
  const name = h('input', { type: 'text', id: 'ng-name', maxlength: 40, placeholder: 'wird sonst gewürfelt', autocomplete: 'off', enterkeyhint: 'done' });
  const rule = h('select', { id: 'ng-gebot', onchange: () => { hint.textContent = RULES[+rule.value].hint; } }, ...RULES.map((x, i) => h('option', { value: i }, x.name))), hint = h('p', { class: 'hint' }, RULES[0].hint);
  const check = (text: string, on: boolean) => { const box = h('input', { type: 'checkbox', checked: on }); return { box, el: h('label', { class: 'check' }, box, h('span', {}, text)) }; };
  const split = check(`Abspaltung vom Glauben „${old.name}“`, false), whole = check(`${r.name} folgt ihm sofort`, true);
  const form = h('form', { method: 'dialog' }, h('div', { class: 'field' }, h('label', { for: 'ng-name' }, 'Name'), name), h('div', { class: 'field' }, h('label', { for: 'ng-gebot' }, 'Wichtigstes Gebot'), rule), hint, h('div', {}, split.el, whole.el),
    h('p', { class: 'hint' }, `${c.name} wird seine heilige Stadt.`), h('footer', {}, h('button', { type: 'submit', class: 'primary' }, 'Glauben stiften')));
  const d = dialog('Neuer Glaube', form);
  form.addEventListener('submit', (e) => {
    e.preventDefault(); d.close();
    s.editStory((B) => {
      const T = new Teller(B), b = B.cities[city], f = addFaith(B, T, b, { name: name.value.trim(), rule: +rule.value, from: split.box.checked ? b.faith : undefined });
      if (whole.box.checked) { const x = B.realms[b.realm]; x.faith = f.id; for (const o of B.cities) if (alive(o) && o.realm === x.id && !B.faiths.some((g) => g.holy === o.id && g !== f && g.gone === undefined)) o.faith = f.id; }
      T.tell('glaube', b.cell, 2, `In {c:${city}} entsteht der Glaube „{f:${f.id}}“.`, [b.realm]);
      return T.log;
    });
  });
}
