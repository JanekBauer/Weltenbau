import type { Session } from '../app/session';
import { MISSIONS, dismiss, noMission, sendSpy, type Mission } from '../core/history/shadow';
import type { Age, Nest } from '../core/history/types';
import { dialog } from './dialogs';
import { h, nf } from './dom';
import { plain } from './storytext';

export const lurking = (A: Age) => (A.nests ?? []).filter((n) => n.gone === undefined);
export const crewText = (n: Nest) => { const k = Math.max(1, Math.round(n.ships)); return k === 1 ? 'ein Schiff' : `${nf.format(k)} Schiffe`; };

/** Alle Piraten, die gerade ihr Unwesen treiben */
export function pirateSection(A: Age, open: (id: number) => void): HTMLElement[] {
  const all = lurking(A).sort((a, b) => b.ships - a.ships);
  if (!all.length) return [];
  return [h('section', {}, h('h2', {}, 'Piraten'), h('div', { class: 'list' }, ...all.map((n) => h('button', { type: 'button', class: 'realmrow', onclick: () => open(n.id) }, h('span', {}, n.name), h('b', {}, crewText(n))))))];
}
export const smokeOut = (s: Session, id: number) => s.editStory((B) => dismiss(B, id));

/** Schickt einen Spion von einem Reich zu einem seiner Nachbarn. */
export function spyDialog(s: Session, from: number, targets: number[], said: (text: string) => void) {
  const A = s.age;
  if (!A || s.busy !== 'nein' || !targets.length) return;
  const x = A.realms[from], to = h('select', { id: 'sp-ziel', onchange: () => draw() }, ...targets.map((id) => h('option', { value: id }, A.realms[id].name)));
  const what = h('select', { id: 'sp-was', onchange: () => draw() }, ...MISSIONS.map((m) => h('option', { value: m.id }, m.name)));
  const hint = h('p', { class: 'hint', 'aria-live': 'polite' }), go = h('button', { type: 'submit', class: 'primary' }, 'Spion aussenden');
  const draw = () => { const no = noMission(A, what.value as Mission, from, +to.value); hint.textContent = no ?? MISSIONS.find((m) => m.id === what.value)!.hint; go.disabled = !!no; };
  const form = h('form', { method: 'dialog' }, h('div', { class: 'field' }, h('label', { for: 'sp-ziel' }, 'Ziel'), to), h('div', { class: 'field' }, h('label', { for: 'sp-was' }, 'Auftrag'), what), hint,
    h('p', { class: 'hint' }, 'Ein kluger Herrscher und mehr Wissen helfen. Wird der Spion gefasst, verschlechtert sich das Verhältnis, und ein Krieg kann folgen.'), h('footer', {}, go));
  const d = dialog(`Spion aus ${x.name}`, form);
  form.addEventListener('submit', (e) => {
    e.preventDefault(); d.close();
    let text = '';
    s.editStory((B) => { const { log } = sendSpy(B, what.value as Mission, from, +to.value); text = log.map((l) => plain(B, l.text)).join(' '); return log; });
    if (text) said(text);
  });
  draw();
}
