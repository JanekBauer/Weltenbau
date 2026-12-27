import type { Session } from '../app/session';
import { armsOf } from '../core/history/arms';
import { alive } from '../core/history/types';
import { armsSvg } from './arms';
import { short } from './chart';
import { dialog } from './dialogs';
import { h } from './dom';
import { NOTE_KINDS } from './notes';
import { govName, plain, stateOf, type Ref } from './storytext';

export interface Hit { title: string; info: string; ref?: Ref; year?: number; rank: number; mark?: () => Node }
/** Kleinschreibung ohne Akzente und Umlautpunkte, damit „Khazdum“ auch „Khazdûm“ findet */
export const fold = (t: string) => t.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '');
const dot = (color: string) => () => h('i', { class: 'dot', style: `background:${color}` });

/** Alles, was einen Namen hat. */
export function searchList(s: Session): Hit[] {
  const A = s.age, out: Hit[] = s.world.notes.map((n) => ({ title: n.title, info: `Notiz, ${NOTE_KINDS[n.kind][0]}`, ref: { kind: 'notiz', id: n.id }, rank: 3e9, mark: dot(NOTE_KINDS[n.kind][1]) }));
  if (!A) return out;
  for (const r of A.realms) out.push({ title: r.name, info: alive(r) ? `${govName(r)}, ${short(r.pop)} Menschen` : `Reich bis zum Jahr ${r.gone}`, ref: { kind: 'reich', id: r.id }, rank: alive(r) ? 1e9 + r.pop : 2, mark: () => armsSvg(armsOf(A, r, s.world.seed), 20) });
  for (const c of A.cities) out.push({ title: c.name, info: alive(c) ? `${stateOf(c)} in ${A.realms[c.realm]?.name ?? 'niemandes Land'}, ${short(c.pop)} Einwohner` : `Stadt, verlassen im Jahr ${c.gone}`, ref: { kind: 'stadt', id: c.id }, rank: alive(c) ? 10 + c.pop : 1, mark: dot(A.realms[c.realm]?.color ?? '#8b9ba2') });
  for (const w of A.wars) out.push({ title: plain(A, w.name), info: w.end === undefined ? `Krieg seit dem Jahr ${w.start}` : `Krieg, Jahr ${w.start} bis ${w.end}`, ref: { kind: 'krieg', id: w.id }, rank: 5 + w.start / 1e4, mark: dot('#a3195b') });
  for (const n of A.nests ?? []) out.push({ title: n.name, info: n.gone === undefined ? `Piratennest von ${n.captain}` : `Piratennest, Jahr ${n.since} bis ${n.gone}`, ref: { kind: 'nest', id: n.id }, rank: n.gone === undefined ? 9 : 1, mark: dot('#14303f') });
  return out;
}
/** Treffer am Anfang des Namens zuerst, dann am Wortanfang, dann mittendrin */
export function find(list: Hit[], text: string, most = 40): Hit[] {
  const q = fold(text.trim());
  if (!q) return [...list].sort((a, b) => b.rank - a.rank).slice(0, most);
  return list.map((x) => { const t = fold(x.title), i = t.indexOf(q); return { x, at: i < 0 ? 9 : i === 0 ? 0 : /[\s-]/.test(t[i - 1]) ? 1 : 2 }; }).filter((y) => y.at < 9).sort((a, b) => a.at - b.at || b.x.rank - a.x.rank).slice(0, most).map((y) => y.x);
}

export function searchDialog(s: Session, open: (r: Ref) => void, year: (y: number) => void) {
  const all = searchList(s), A = s.age, input = h('input', { type: 'search', id: 'suche', 'aria-label': 'Suchen', placeholder: A ? 'Stadt, Reich, Krieg, Notiz oder Jahr' : 'Name einer Notiz', enterkeyhint: 'go', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const list = h('div', { class: 'hits' }), go = (x: Hit) => { d.close(); if (x.ref) open(x.ref); else if (x.year !== undefined) year(x.year); };
  const draw = () => {
    const y = /^\s*(?:jahr\s*)?(\d{1,5})\s*$/i.exec(input.value), hits = find(all, input.value), last = s.story?.frames.at(-1)?.year ?? 0;
    if (y && A && +y[1] <= last && s.busy === 'nein') hits.unshift({ title: `Jahr ${y[1]}`, info: 'Zu diesem Jahr zurückgehen', year: +y[1], rank: 0 });
    list.replaceChildren(...hits.map((x) => h('button', { type: 'button', class: 'hit', onclick: () => go(x) }, h('span', { class: 'mark' }, x.mark?.() ?? null), h('span', {}, h('b', {}, x.title), h('small', {}, x.info)))),
      ...(hits.length ? [] : [h('p', { class: 'hint' }, all.length ? 'Nichts gefunden. Prüfe die Schreibweise oder gib nur den Anfang ein.' : 'Noch gibt es hier nichts mit Namen. Erschaffe Völker oder setze eine Notiz.')]));
  };
  input.addEventListener('input', draw);
  const step = (e: KeyboardEvent) => {
    const b = [...list.querySelectorAll<HTMLButtonElement>('.hit')], i = b.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Enter' && e.target === input) { e.preventDefault(); b[0]?.click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); b[Math.min(b.length - 1, i + 1)]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) input.focus(); else b[i - 1].focus(); }
  };
  const d = dialog('Suchen', h('div', { class: 'search' }, input, list));
  d.classList.add('finder');
  d.addEventListener('keydown', step);
  draw(); input.focus();
}
