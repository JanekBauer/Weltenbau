/** Seite einer Erfindung: Was sie bringt, wer sie zuerst hatte und wie sie sich verbreitet hat */
import { ARTS, BRANCHES, giftText, knows, magicOf, ready } from '../core/history/lore';
import type { Age, Culture } from '../core/history/types';
import { ART_TEXTS } from './arttexts';
import { h, nf } from './dom';
import type { StoryPanel } from './storypanel';

/** Farben der Ansicht Wissen: wie viele Erfindungen ein Volk kennt, gemessen am Durchschnitt der lebenden Völker */
export const LORE_STEPS: [number, string, string][] = [[0, '#ecdfc3', 'weit zurück'], [0.6, '#d8b978', 'etwas zurück'], [0.88, '#8fb08a', 'im Durchschnitt'], [1.12, '#3f8c9b', 'etwas voraus'], [1.4, '#2c4a86', 'weit voraus']];
const count = (k: Culture) => Object.keys(k.arts ?? {}).length;
export const meanLore = (A: Age) => { const l = A.cultures.filter((k) => k.gone === undefined); return l.reduce((n, k) => n + count(k), 0) / (l.length || 1); };
export const KNOWS = '#2f7f8f', LEARNS = '#e0b25a', LACKS = '#e6e2d6';
/** Wer die Erfindung kennt, der Reihe nach */
export const knowers = (A: Age, id: number): Culture[] => A.cultures.filter((k) => knows(k, id)).sort((a, b) => a.arts![id] - b.arts![id]);
/** Farbe eines Volks: im Vergleich zu den anderen oder danach, ob es die gewählte Erfindung kennt */
export function loreColor(A: Age, k: Culture, id = -1, mean = meanLore(A)): string {
  if (id < 0) return LORE_STEPS.reduce((c, [at, color]) => (count(k) >= at * mean ? color : c), LORE_STEPS[0][1]);
  return knows(k, id) ? KNOWS : ready(A, k, id) ? LEARNS : LACKS;
}
export function artPage(P: StoryPanel, A: Age, id: number): HTMLElement[] {
  const a = ARTS[id], T = ART_TEXTS[id], who = knowers(A, id), now = who.filter((k) => k.gone === undefined), next = A.cultures.filter((k) => k.gone === undefined && ready(A, k, id)), after = ARTS.map((_, i) => i).filter((i) => ARTS[i].needs.includes(id));
  const links = (l: number[]) => (l.length ? h('span', { class: 'stack' }, ...l.map((i) => P.ref('kunst', i, ARTS[i].name))) : null), row = (k: Culture, text: string) => h('button', { type: 'button', class: 'realmrow', onclick: () => P.act.open({ kind: 'volk', id: k.id }) }, h('i', { style: `background:${k.color}` }), h('span', {}, k.name), h('b', {}, text));
  const living = A.cultures.filter((k) => k.gone === undefined).length, log = P.s.story!.log.filter((e) => e.year <= A.year && e.kind === 'wissen' && (e.text.includes(`{w:${id}|`) || e.text.includes(a.what)));
  return [
    h('section', { class: 'place' }, P.head(h('h2', {}, a.name)), h('p', { class: 'meta' }, `${a.branch === 'magie' ? 'Magie' : `Erfindung, ${BRANCHES.find(([b]) => b === a.branch)![1]}`}`),
      h('p', {}, T.how),
      P.facts([['Wirkung', giftText(a)], ['Braucht', links(a.needs)], ['Macht möglich', links(after)], ['Zuerst bekannt', who.length ? h('span', {}, P.ref('volk', who[0].id, who[0].name), `, Jahr ${who[0].arts![id]}`) : null], ['Verbreitet bei', `${nf.format(now.length)} von ${nf.format(living)} Völkern`]]),
      a.branch === 'magie' && !magicOf(A) ? h('p', { class: 'hint' }, 'In dieser Welt gibt es keine Magie. Einschalten kannst du sie im Fenster der Völker.') : !who.length ? h('p', { class: 'hint' }, 'Noch hat das niemand herausgefunden.') : '',
      P.colors([[KNOWS, 'kennt sie'], [LEARNS, 'kann sie bald lernen'], [LACKS, 'dafür fehlt noch viel']])),
    h('section', {}, h('h2', {}, 'Auf der Erde'), h('p', {}, T.earth)),
    ...(who.length ? [h('section', {}, h('h2', {}, 'So hat sie sich verbreitet'), ...P.long('kunst-wer', who.map((k) => row(k, `${k.arts![id]}${k.gone === undefined ? '' : ' †'}`))))] : []),
    ...(next.length ? [h('section', {}, h('h2', {}, 'Bald bereit'), h('p', { class: 'hint' }, 'Handel mit Kundigen beschleunigt das Lernen.'), ...P.long('kunst-bald', next.map((k) => row(k, k.tech < a.at ? 'braucht mehr Wissen' : 'jederzeit'))))] : []),
    ...(log.length ? [h('section', {}, h('h2', {}, 'Chronik'), P.log(log, A, ''))] : []),
  ];
}
