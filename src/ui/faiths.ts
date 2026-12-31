import type { Session } from '../app/session';
import { RULES, addFaith } from '../core/history/faith';
import { Teller } from '../core/history/teller';
import { NO_CITY, alive, type Age, type Faith } from '../core/history/types';
import { dialog } from './dialogs';
import { h, nf } from './dom';
import { relicsIn } from '../core/history/relics';
import { short } from './chart';
import { curve } from './citytexts';
import { RULE_EARTH, creedOf } from './faithtexts';
import { pointsOf } from './storytext';
import type { StoryPanel } from './storypanel';

/** „dem Reinen Kult der Sonne“, „dem Glauben der Erde“ */
export const toFaith = (name: string) => `dem ${name.replace(/^(\S+)er (?=Kult|Glaube|Orden|Weg)/, '$1en ').replace(/Glaube(?= )/, 'Glauben')}`;

/** Alle Glauben, abgespaltene eingerückt unter ihrem Ursprung */
export function faithSection(A: Age, open: boolean, toggled: (open: boolean) => void, show: (id: number) => void): HTMLElement[] {
  if (!A.cities.length) return [];
  const towns = A.faiths.map(() => 0);
  for (const c of A.cities) if (alive(c)) towns[c.faith]++;
  const row = (f: Faith): HTMLElement => {
    const holy = f.holy === undefined ? undefined : A.cities[f.holy], below = A.faiths.filter((x) => x.from === f.id).map(row);
    const what = [f.from === undefined ? '' : `abgespalten ${f.since}`, f.gone !== undefined ? `erloschen ${f.gone}` : towns[f.id] === 1 ? 'eine Stadt' : `${nf.format(towns[f.id])} Städte`, holy && f.gone === undefined ? `heilige Stadt ${holy.name}` : '', f.rule === undefined || f.gone !== undefined ? '' : `Gebot: ${RULES[f.rule]?.name ?? ''}`].filter(Boolean).join(', ');
    return h('li', { class: f.gone !== undefined ? 'gone' : '' }, h('button', { type: 'button', title: f.rule === undefined ? '' : RULES[f.rule]?.hint ?? '', onclick: () => show(f.id) }, h('i', { class: 'dot', style: `background:${f.color}` }), h('span', {}, f.name, h('small', {}, what))), ...(below.length ? [h('ul', {}, ...below)] : []));
  };
  const n = A.faiths.filter((f) => f.gone === undefined).length;
  return [h('section', {}, h('h2', {}, 'Glauben'), h('details', { class: 'tribes', open, ontoggle: (e: Event) => toggled((e.target as HTMLDetailsElement).open) }, h('summary', {}, n === 1 ? 'Ein Glaube' : `${n} Glauben und ihre Abspaltungen`), h('ul', {}, ...A.faiths.filter((f) => f.from === undefined).map(row))))];
}

/** Seite eines Glaubens: Gebot, Herkunft, wo er gilt und was mit ihm geschah */
export function faithPage(P: StoryPanel, A: Age, f: Faith): HTMLElement[] {
  const s = P.s, free = s.busy === 'nein', towns = A.cities.filter((c) => alive(c) && c.faith === f.id).sort((a, b) => b.pop - a.pop), realms = A.realms.filter((r) => alive(r) && r.faith === f.id).sort((a, b) => b.pop - a.pop), folk = A.cultures.filter((k) => k.gone === undefined && k.faith === f.id);
  let souls = 0, all = 0;
  for (let c = 0; c < A.pop.length; c++) if (A.pop[c] > 0) { all += A.pop[c]; if ((A.home[c] === NO_CITY ? A.cultures[A.folk[c]].faith : A.cities[A.home[c]].faith) === f.id) souls += A.pop[c]; }
  for (const c of A.cities) if (alive(c)) { all += c.pop; if (c.faith === f.id) souls += c.pop; }
  const holy = f.holy === undefined ? undefined : A.cities[f.holy], up = f.from === undefined ? undefined : A.faiths[f.from], below = A.faiths.filter((x) => x.from === f.id), log = s.story!.log.filter((e) => e.year <= A.year && e.text.includes(`{f:${f.id}}`)), relics = holy ? relicsIn(A, holy.id).filter((x) => x.faith === f.id) : [];
  const color = h('input', { type: 'color', value: f.color, 'aria-label': 'Farbe auf der Karte', disabled: !free, onchange: () => { color.blur(); s.editStory((B) => { B.faiths[f.id].color = color.value; }); } });
  const row = (x: Faith, what: string) => h('button', { type: 'button', class: 'realmrow who', onclick: () => P.act.open({ kind: 'glaube', id: x.id }) }, h('i', { style: `background:${x.color}` }), h('span', {}, x.name, h('small', {}, what)));
  const place = (kind: 'reich' | 'stadt', x: { id: number; name: string; pop: number }, dot?: string) => h('button', { type: 'button', class: 'realmrow', onclick: () => P.act.open({ kind, id: x.id }) }, dot ? h('i', { style: `background:${dot}` }) : '', h('span', {}, x.name), h('b', {}, short(Math.round(x.pop))));
  return [
    h('section', { class: 'place' }, P.head(P.name(f.name, 'Name des Glaubens', (v) => s.editStory((B) => { B.faiths[f.id].name = v; }))),
      h('p', { class: 'meta' }, f.gone !== undefined ? `Glaube vom Jahr ${f.since} bis ${f.gone}` : up ? `Abgespalten im Jahr ${f.since}` : `Glaube seit dem Jahr ${f.since}`),
      f.rule !== undefined && RULES[f.rule] ? h('p', {}, `Wichtigstes Gebot: ${RULES[f.rule].name}. ${RULES[f.rule].hint}`) : '',
      f.rule !== undefined && RULE_EARTH[f.rule] ? h('p', { class: 'hint' }, RULE_EARTH[f.rule]) : '',
      P.facts([['Gläubige', f.gone === undefined ? `${short(Math.round(souls))} (${nf.format(+(100 * souls / Math.max(1, all)).toFixed(1))} % der Welt)` : null], ['Städte', towns.length ? nf.format(towns.length) : null], ['Heilige Stadt', holy ? P.ref('stadt', holy.id, holy.name) : null], ['Reliquien', relics.length ? h('span', { class: 'stack' }, ...relics.map((x) => P.ref('schatz', x.id, x.name))) : null], ['Völker', folk.length ? h('span', { class: 'stack' }, ...folk.slice(0, 6).map((k) => P.ref('volk', k.id, k.name))) : null]]),
      h('div', { class: 'between' }, h('span', {}, 'Farbe auf der Karte'), color),
      f.gone === undefined ? P.edit('glaube', 'Gebot ändern', P.pick('gl-gebot', 'Wichtigstes Gebot', RULES.map((x, i) => [i, x.name]), f.rule ?? 0, (v) => s.editStory((B) => { B.faiths[f.id].rule = v; }))) : ''),
    ...((C) => (C ? [h('section', {}, h('h2', {}, 'Lehre und Bräuche'), h('p', {}, C.text), h('p', {}, C.feast), h('p', { class: 'hint' }, `Auf der Erde: ${C.earth}`))] : []))(creedOf(f.name)),
    ...((C) => (C ? [h('section', {}, h('h2', {}, 'Gläubige im Lauf der Zeit'), C)] : []))(curve(pointsOf(s.story!.series, `glaube.${f.id}`, A))),
    ...(realms.length ? [h('section', {}, h('h2', {}, 'Reiche'), ...P.long('gl-reiche', realms.map((r) => place('reich', r, r.color))))] : []),
    ...(towns.length ? [h('section', {}, h('h2', {}, 'Städte'), ...P.long('gl-staedte', towns.map((c) => place('stadt', c))))] : []),
    ...(up || below.length ? [h('section', {}, h('h2', {}, 'Verwandte'), h('div', { class: 'list' }, ...(up ? [row(up, 'Davon hat er sich abgespalten')] : []), ...below.map((x) => row(x, `abgespalten im Jahr ${x.since}${x.gone !== undefined ? `, erloschen ${x.gone}` : ''}`))))] : []),
    h('section', {}, h('h2', {}, 'Chronik'), P.log(log, A, 'Keine Einträge.')),
  ];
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
