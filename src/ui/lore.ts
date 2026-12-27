import type { Session } from '../app/session';
import { ARTS, BRANCHES, giftText, knows, magicOf, ready, setArt } from '../core/history/lore';
import { dialog } from './dialogs';
import { h, nf } from './dom';
import { names } from './storytext';

/** Der Wissensbaum eines Volks. Antippen gibt oder nimmt eine Erfindung. */
export function loreDialog(s: Session, start?: number) {
  const A = s.age;
  if (!A || s.busy !== 'nein' || !A.cultures.length) return;
  const count = (id: number) => { const k = s.age!.cultures[id]; return Object.keys(k.arts ?? {}).length; };
  const pop = A.cultures.map(() => 0);
  A.pop.forEach((p, c) => { if (pop[A.folk[c]] !== undefined) pop[A.folk[c]] += p; });
  const list = A.cultures.filter((k) => k.gone === undefined).sort((a, b) => count(b.id) - count(a.id) || pop[b.id] - pop[a.id]);
  let id = start !== undefined && list.some((k) => k.id === start) ? start : list[0]?.id ?? 0;
  const pick = h('select', { id: 'wb-volk', onchange: () => { id = +pick.value; draw(); } }, ...list.map((k) => h('option', { value: k.id }, `${k.name} (${A.races[k.race].name})`)));
  pick.value = String(id);
  const sum = h('p', { class: 'hint', role: 'status' }), tree = h('div', { class: 'lore' });
  const draw = () => {
    const B = s.age!, k = B.cultures[id], keep = (document.activeElement as HTMLElement | null)?.dataset.art;
    sum.textContent = `${k.name} kennen ${nf.format(count(id))} von ${ARTS.length} Erfindungen. ${magicOf(B) ? '' : 'In dieser Welt gibt es keine Magie. '}Tippe auf eine Erfindung, um sie ihnen zu geben oder zu nehmen.`;
    tree.replaceChildren(...BRANCHES.filter(([b]) => b !== 'magie' || magicOf(B) > 0 || ARTS.some((a, i) => a.branch === 'magie' && knows(k, i))).map(([b, title]) => h('section', { class: b }, h('h3', {}, title), h('div', {}, ...ARTS.map((a, i) => ({ a, i })).filter(({ a }) => a.branch === b).map(({ a, i }) => {
      const has = knows(k, i), next = ready(B, k, i), miss = a.needs.filter((n) => !knows(k, n)).map((n) => ARTS[n].name);
      return h('button', { type: 'button', class: has ? 'known' : next ? 'next' : '', 'aria-pressed': String(has), 'data-art': i, onclick: () => { s.editStory((C) => setArt(C.cultures[id], i, !has, C.year)); draw(); } },
        h('b', {}, a.name), h('span', {}, a.hint), h('small', {}, giftText(a)), h('small', {}, has ? `seit dem Jahr ${k.arts![i]}` : miss.length ? `braucht ${names(miss)}` : k.tech < a.at ? 'dafür fehlt noch Wissen' : 'kann bald gelingen'));
    })))));
    if (keep) tree.querySelector<HTMLElement>(`[data-art="${keep}"]`)?.focus({ preventScroll: true });
  };
  draw();
  dialog('Wissen und Magie', h('div', { class: 'lorebox' }, h('div', { class: 'field' }, h('label', { for: 'wb-volk' }, 'Volk'), pick), sum, tree)).classList.add('wide');
}
