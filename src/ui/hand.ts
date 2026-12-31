import type { Session } from '../app/session';
import { MAX_FOLK, addFolk, note } from '../core/history/edit';
import { dialog } from './dialogs';
import { h } from './dom';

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
