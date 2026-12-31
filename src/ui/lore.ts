import type { Session } from '../app/session';
import { ARTS, BRANCHES, giftText, knows, magicOf, ready, setArt } from '../core/history/lore';
import { dialog } from './dialogs';
import { h, nf } from './dom';
import { ART_TEXTS } from './arttexts';
import { names, type Ref } from './storytext';

/** Der Wissensbaum eines Volks. Antippen erklärt eine Erfindung, geändert wird erst mit dem Knopf darunter. */
export function loreDialog(s: Session, open: (r: Ref) => void, start?: number) {
  const A = s.age;
  if (!A || s.busy !== 'nein' || !A.cultures.length) return;
  const count = (id: number) => { const k = s.age!.cultures[id]; return Object.keys(k.arts ?? {}).length; };
  const pop = A.cultures.map(() => 0);
  A.pop.forEach((p, c) => { if (pop[A.folk[c]] !== undefined) pop[A.folk[c]] += p; });
  const list = A.cultures.filter((k) => k.gone === undefined).sort((a, b) => count(b.id) - count(a.id) || pop[b.id] - pop[a.id]);
  let id = start !== undefined && list.some((k) => k.id === start) ? start : list[0]?.id ?? 0;
  const pick = h('select', { id: 'wb-volk', onchange: () => { id = +pick.value; draw(); } }, ...list.map((k) => h('option', { value: k.id }, `${k.name} (${A.races[k.race].name})`)));
  pick.value = String(id);
  const sum = h('p', { class: 'hint', role: 'status' }), tree = h('div', { class: 'lore' }), info = h('div', { class: 'loreinfo', 'aria-live': 'polite', hidden: true });
  let chosen = -1;
  const draw = () => {
    const B = s.age!, k = B.cultures[id], keep = (document.activeElement as HTMLElement | null)?.dataset.art;
    sum.textContent = `${k.name} kennen ${nf.format(count(id))} von ${ARTS.length} Erfindungen. ${magicOf(B) ? '' : 'In dieser Welt gibt es keine Magie. '}Tippe auf eine Erfindung, um mehr zu erfahren.`;
    tree.replaceChildren(...BRANCHES.filter(([b]) => b !== 'magie' || magicOf(B) > 0 || ARTS.some((a, i) => a.branch === 'magie' && knows(k, i))).map(([b, title]) => h('section', { class: b }, h('h3', {}, title), h('div', {}, ...ARTS.map((a, i) => ({ a, i })).filter(({ a }) => a.branch === b).map(({ a, i }) => {
      const has = knows(k, i), next = ready(B, k, i), miss = a.needs.filter((n) => !knows(k, n)).map((n) => ARTS[n].name);
      return h('button', { type: 'button', class: `${has ? 'known' : next ? 'next' : ''}${i === chosen ? ' chosen' : chosen >= 0 && ARTS[chosen].needs.includes(i) ? ' before' : chosen >= 0 && a.needs.includes(chosen) ? ' after' : ''}`, 'aria-pressed': String(i === chosen), 'data-art': i, onclick: () => { chosen = i === chosen ? -1 : i; draw(); } },
        h('b', {}, a.name), h('span', {}, a.hint), h('small', {}, giftText(a)), h('small', {}, has ? `seit dem Jahr ${k.arts![i]}` : miss.length ? `braucht ${names(miss)}` : k.tech < a.at ? 'dafür fehlt noch Wissen' : 'kann bald gelingen'));
    })))));
    info.hidden = chosen < 0;
    if (chosen >= 0) {
      const a = ARTS[chosen], i = chosen, has = knows(k, i), after = ARTS.filter((b) => b.needs.includes(i)).map((b) => b.name);
      info.replaceChildren(h('b', {}, a.name), h('p', {}, ART_TEXTS[i].how), h('p', { class: 'hint' }, [a.needs.length ? `Braucht ${names(a.needs.map((n) => ARTS[n].name))}.` : 'Braucht keine andere Erfindung.', after.length ? `Macht ${names(after)} möglich.` : ''].join(' ')),
        h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'toggle', onclick: () => { s.editStory((C) => setArt(C.cultures[id], i, !has, C.year)); draw(); } }, has ? 'Vergessen lassen' : 'Beibringen'), h('button', { type: 'button', class: 'toggle', onclick: () => { box.close(); open({ kind: 'kunst', id: i }); } }, 'Seite und Karte öffnen')));
    }
    if (keep) tree.querySelector<HTMLElement>(`[data-art="${keep}"]`)?.focus({ preventScroll: true });
  };
  const box = dialog('Wissen und Magie', h('div', { class: 'lorebox' }, h('div', { class: 'field' }, h('label', { for: 'wb-volk' }, 'Volk'), pick), sum, tree, info));
  box.classList.add('wide');
  draw();
}
