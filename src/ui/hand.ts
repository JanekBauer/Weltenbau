import type { Session } from '../app/session';
import { MAX_FOLK, addFolk, note } from '../core/history/edit';
import { POWERS, type Power } from '../core/powers';
import { dialog } from './dialogs';
import { h, nf } from './dom';

export const STRIDES = [1, 5, 10, 25];
export const strideName = (n: number) => (n === 1 ? 'Ein Jahr' : `${nf.format(n)} Jahre`);

/** Häufige Aufteilungen: was der Spieler selbst entscheidet, alles andere läuft */
export const ROLES: { name: string; text: string; mine: Power[] }[] = [
  { name: 'Krieg und Frieden', text: 'Du entscheidest über Verträge, Kriege und ihren Ausgang.', mine: ['politik', 'kriege'] },
  { name: 'Die Höfe', text: 'Du bestimmst Herrscher, Ehen, Kinder und Intrigen.', mine: ['herrscher', 'familien', 'intrigen'] },
  { name: 'Die Karte', text: 'Du gründest Städte und teilst Provinzen ein.', mine: ['staedte', 'provinzen'] },
  { name: 'Das Schicksal', text: 'Unglück und große Leute kommen nur, wenn du es willst.', mine: ['unglueck', 'helden', 'schatten'] },
];

/** Abschnitt der Seitenleiste im Handbetrieb: was trotzdem von selbst geschieht und wie weit ein Schritt geht. */
export function handSection(s: Session, earth: boolean): HTMLElement[] {
  const self = s.world.self, off = s.busy !== 'nein' && !s.single;
  if (!self) return [];
  const mine = POWERS.filter((p) => p.earth === earth), other = self.filter((p) => !mine.some((m) => m.id === p));
  const set = (list: Power[]) => { (document.activeElement as HTMLElement | null)?.blur(); s.setSelf([...other, ...list]); };
  const on = mine.filter((p) => self.includes(p.id)).map((p) => p.id);
  const stride = h('select', { id: 'hb-schritt', disabled: off, onchange: () => { s.stride = +stride.value; stride.blur(); s.onChange(); } }, ...STRIDES.map((n) => h('option', { value: n }, strideName(n))));
  stride.value = String(s.stride);
  return [h('section', { class: 'hand' }, h('h2', {}, 'Von Hand'),
    h('p', {}, earth ? 'Die Zeit rückt nur weiter, wenn du es sagst, jedes Mal um 5 Mio. Jahre. Hake an, was dabei von selbst geschehen darf.' : 'Die Zeit rückt nur weiter, wenn du es sagst. Hake an, was dabei von selbst geschehen darf.'),
    ...(earth ? [] : [h('div', { class: 'field' }, h('label', { for: 'hb-schritt' }, 'Ein Schritt ist'), stride)]),
    ...(earth ? [] : [h('p', {}, 'Das entscheide ich selbst, der Rest läuft:'), h('div', { class: 'groups' }, ...ROLES.map((r) => { const rest = mine.map((p) => p.id).filter((p) => !r.mine.includes(p)), is = rest.length === on.length && rest.every((p) => on.includes(p)); return h('button', { type: 'button', title: r.text, disabled: off, 'aria-pressed': String(is), onclick: () => set(rest) }, r.name); }))]),
    h('div', {}, ...mine.map((p) => {
      const box = h('input', { type: 'checkbox', checked: on.includes(p.id), disabled: off, onchange: () => set(box.checked ? [...on, p.id] : on.filter((x) => x !== p.id)) });
      return h('label', { class: 'check' }, box, h('span', {}, p.name, h('small', {}, p.hint)));
    })),
    h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'toggle', disabled: off || on.length === mine.length, onclick: () => set(mine.map((p) => p.id)) }, 'Alles anhaken'), h('button', { type: 'button', class: 'toggle', disabled: off || !on.length, onclick: () => set([]) }, 'Nichts')))];
}

/** Ein eigenes Volk erfinden. Danach wird sein Land gemalt. */
export function folkDialog(s: Session, done: (id: number) => void, say: (t: string) => void) {
  const A = s.age;
  if (!A || s.busy !== 'nein') return;
  if (A.cultures.length >= MAX_FOLK) { say(`Mehr als ${MAX_FOLK} Völker passen nicht in eine Welt.`); return; }
  const name = h('input', { type: 'text', id: 'nv-name', maxlength: 30, placeholder: 'wird sonst gewürfelt', autocomplete: 'off', enterkeyhint: 'done' });
  const race = h('select', { id: 'nv-rasse' }, ...A.races.map((r) => h('option', { value: r.id }, r.name)));
  const form = h('form', { method: 'dialog' },
    h('div', { class: 'field' }, h('label', { for: 'nv-name' }, 'Name'), name), h('div', { class: 'field' }, h('label', { for: 'nv-rasse' }, 'Rasse'), race),
    h('p', { class: 'hint' }, 'Aus der Rasse ergeben sich Sprache, Eigenarten und die Gegenden, in denen es gern lebt. Farbe und Name kannst du später unter „Völker“ ändern.'),
    h('footer', {}, h('button', { type: 'submit', class: 'primary' }, 'Volk erschaffen')));
  const d = dialog('Neues Volk', form);
  form.addEventListener('submit', (e) => {
    e.preventDefault(); d.close();
    let id = -1;
    s.editStory((B) => { id = addFolk(B, +race.value, name.value.trim()).id; });
    if (id >= 0) done(id);
  });
}

const WEIGHTS: [number, string][] = [[1, 'Randnotiz'], [2, 'Wichtig'], [3, 'Weltereignis']];
/** Eigener Eintrag in der Chronik des gezeigten Jahrs */
export function writeDialog(s: Session, cell: number, realms: number[], about: string) {
  const A = s.age;
  if (!A || s.busy !== 'nein') return;
  const text = h('textarea', { id: 'ce-text', rows: 4, maxlength: 400, required: true }), weight = h('select', { id: 'ce-art' }, ...WEIGHTS.map(([v, n]) => h('option', { value: v }, n)));
  weight.value = '2';
  const form = h('form', { method: 'dialog' }, h('div', { class: 'field' }, h('label', { for: 'ce-text' }, 'Was ist geschehen?'), text), h('div', { class: 'field' }, h('label', { for: 'ce-art' }, 'Bedeutung'), weight),
    h('p', { class: 'hint' }, `Der Eintrag steht im Jahr ${A.year}${about ? ` bei ${about}` : ''}. Weltereignisse erscheinen auch auf der Zeitleiste.`),
    h('footer', {}, h('button', { type: 'submit', class: 'primary' }, 'In die Chronik schreiben')));
  const d = dialog('Eintrag schreiben', form);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const t = text.value.trim();
    if (!t) return;
    d.close();
    s.editStory((B) => note(B, t, +weight.value, cell, realms));
  });
}
