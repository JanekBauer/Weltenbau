import type { Session } from '../app/session';
import { armsOf } from '../core/history/arms';
import { annals } from '../core/history/annals';
import { fullName, seatOf } from '../core/history/persons';
import { realmOf } from '../core/history/provinces';
import { alive } from '../core/history/types';
import { villagers } from '../core/history/villages';
import { armsSvg } from './arms';
import { short } from './chart';
import { dialog } from './dialogs';
import { GOODS } from '../core/history/trade';
import { ARTS, knows, magicOf } from '../core/history/lore';
import { RELICS } from '../core/history/relics';
import { mainGood, wayId, wayName } from './ways';
import { relicWhere, relicWord } from './relics';
import { PLACE_WORDS, PlaceKind } from '../core/places';
import { PLACE_TONES, placesOf } from './places';
import { h, nf } from './dom';
import { houseArms, station } from './family';
import { NOTE_KINDS } from './notes';
import { portrait } from './portrait';
import { govName, plain, stateOf, type Ref } from './storytext';

/** Gruppen zum Eingrenzen der Suche */
export const GROUPS: [string, NonNullable<Ref['kind']>[]][] = [['Orte', ['stadt', 'dorf', 'natur', 'provinz', 'nest', 'weg', 'notiz']], ['Reiche', ['reich', 'krieg']], ['Personen', ['person', 'haus', 'volk']], ['Dinge', ['ware', 'schatz', 'kunst', 'glaube']]];
export interface Hit { title: string; info: string; ref?: Ref; year?: number; rank: number; mark?: () => Node }
/** Kleinschreibung ohne Akzente und Umlautpunkte, damit „Khazdum“ auch „Khazdûm“ findet */
export const fold = (t: string) => t.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/\p{M}/gu, '');
const dot = (color: string) => () => h('i', { class: 'dot', style: `background:${color}` });

/** Alles, was einen Namen hat. */
export function searchList(s: Session): Hit[] {
  const A = s.age, out: Hit[] = s.world.notes.map((n) => ({ title: n.title, info: `Notiz, ${NOTE_KINDS[n.kind][0]}`, ref: { kind: 'notiz', id: n.id }, rank: 3e9, mark: dot(NOTE_KINDS[n.kind][1]) }));
  const L = placesOf(s);
  if (L) for (const p of L.places.list) { const n = L.names.get(p.id); if (n) out.push({ title: n, info: p.kind === PlaceKind.Fluss ? `Fluss, ${nf.format(+p.length.toPrecision(2))} km lang` : PLACE_WORDS[p.kind], ref: { kind: 'natur', id: p.id }, rank: L.own.has(p.id) ? 9.8 : p.kind < PlaceKind.Meer ? 8.4 : 3 + Math.min(1, p.area / 1e7), mark: dot(PLACE_TONES[p.kind]) }); }
  if (!A) return out;
  for (const r of A.realms) out.push({ title: r.name, info: alive(r) ? `${govName(r)}, ${short(r.pop)} Menschen` : `Reich bis zum Jahr ${r.gone}`, ref: { kind: 'reich', id: r.id }, rank: alive(r) ? 1e9 + r.pop : 2, mark: () => armsSvg(armsOf(A, r, s.world.seed), 20) });
  for (const c of A.cities) out.push({ title: c.name, info: alive(c) ? `${stateOf(c)} in ${A.realms[c.realm]?.name ?? 'niemandes Land'}, ${short(c.pop)} Einwohner` : `${c.end ? 'Ruinen' : 'Stadt'}, verlassen im Jahr ${c.gone}`, ref: { kind: 'stadt', id: c.id }, rank: alive(c) ? 10 + c.pop : 1, mark: dot(A.realms[c.realm]?.color ?? '#8b9ba2') });
  for (const v of A.villages ?? []) out.push({ title: v.name, info: `Dorf${A.realms[A.owner[v.cell]] ? ` in ${A.realms[A.owner[v.cell]].name}` : ''}, rund ${nf.format(villagers(A, v))} Einwohner`, ref: { kind: 'dorf', id: v.cell }, rank: 1.8, mark: dot(A.realms[A.owner[v.cell]]?.color ?? '#9c8f78') });
  const N = annals(s.story, A);
  for (const x of A.houses ?? []) if (!x.low || N.members(x.id).length) out.push({ title: `Haus ${x.name}`, info: x.gone !== undefined ? `Adelshaus bis zum Jahr ${x.gone}` : `Adelshaus der ${A.cultures[x.folk].name}`, ref: { kind: 'haus', id: x.id }, rank: x.gone === undefined ? 8 + x.fame : 1.5, mark: () => armsSvg(houseArms(A, x, s.world.seed), 20) });
  // Lebende und alle, die einen Thron oder einen Ruf hatten
  for (const p of N.all.values()) if (p.died === undefined || p.sits || p.hero !== undefined) out.push({ title: fullName(p), info: station(A, p), ref: { kind: 'person', id: p.id }, rank: seatOf(A, p) ? 9e8 : p.died === undefined ? 6 : 1 + p.born / 1e5, mark: () => portrait(A, p, 24) });
  for (const w of A.wars) out.push({ title: plain(A, w.name), info: w.end === undefined ? `Krieg seit dem Jahr ${w.start}` : `Krieg, Jahr ${w.start} bis ${w.end}`, ref: { kind: 'krieg', id: w.id }, rank: 5 + w.start / 1e4, mark: dot('#a3195b') });
  for (const n of A.nests ?? []) out.push({ title: n.name, info: n.gone === undefined ? `Piratennest von ${n.captain}` : `Piratennest, Jahr ${n.since} bis ${n.gone}`, ref: { kind: 'nest', id: n.id }, rank: n.gone === undefined ? 9 : 1, mark: dot('#14303f') });
  for (const f of A.faiths) out.push({ title: f.name, info: f.gone === undefined ? `Glaube${f.holy === undefined ? '' : `, heilige Stadt ${A.cities[f.holy].name}`}` : `Glaube bis zum Jahr ${f.gone}`, ref: { kind: 'glaube', id: f.id }, rank: f.gone === undefined ? 9 : 1, mark: dot(f.color) });
  GOODS.forEach((g, id) => out.push({ title: g.name, info: 'Ware', ref: { kind: 'ware', id }, rank: 8.5, mark: dot(g.color) }));
  for (const x of A.relics ?? []) out.push({ title: x.name, info: `${relicWord(x)}, ${relicWhere(A, x)}`, ref: { kind: 'schatz', id: x.id }, rank: 9.5, mark: dot(RELICS[x.kind].icon) });
  ARTS.forEach((a, id) => { const n = A.cultures.filter((k) => k.gone === undefined && knows(k, id)).length; if (a.branch !== 'magie' || n || magicOf(A)) out.push({ title: a.name, info: `${a.branch === 'magie' ? 'Magie' : 'Erfindung'}, ${n ? `bei ${n === 1 ? 'einem Volk' : `${n} Völkern`} bekannt` : 'noch unbekannt'}`, ref: { kind: 'kunst', id }, rank: n ? 7 : 0.5 }); });
  // Nur die wichtigsten Wege, die übrigen findet man über ihre Städte
  for (const w of [...A.routes].sort((a, b) => b.worth - a.worth).slice(0, 60)) if (alive(A.cities[w.a]) && alive(A.cities[w.b])) out.push({ title: wayName(w), info: `Handelsweg von ${A.cities[w.a].name} nach ${A.cities[w.b].name}`, ref: { kind: 'weg', id: wayId(w) }, rank: 4 + Math.min(0.9, w.worth / 1e5), mark: dot(GOODS[Math.max(0, mainGood(w))].color) });
  for (const k of A.cultures) out.push({ title: k.name, info: k.gone === undefined ? `Volk, ${A.races[k.race].name}` : `Volk bis zum Jahr ${k.gone}`, ref: { kind: 'volk', id: k.id }, rank: k.gone === undefined ? 9 : 1, mark: dot(k.color) });
  for (const p of A.provinces ?? []) if (alive(p)) out.push({ title: p.name, info: `Provinz von ${realmOf(A, p).name}`, ref: { kind: 'provinz', id: p.id }, rank: 8, mark: dot(realmOf(A, p).color) });
  return out;
}
/** Treffer am Anfang des Namens zuerst, dann am Wortanfang, dann mittendrin */
export function find(list: Hit[], text: string, most = 40): Hit[] {
  const q = fold(text.trim());
  if (!q) return [...list].sort((a, b) => b.rank - a.rank).slice(0, most);
  return list.map((x) => { const t = fold(x.title), i = t.indexOf(q); return { x, at: i < 0 ? 9 : i === 0 ? 0 : /[\s-]/.test(t[i - 1]) ? 1 : 2 }; }).filter((y) => y.at < 9).sort((a, b) => a.at - b.at || b.x.rank - a.x.rank).slice(0, most).map((y) => y.x);
}

/** Tippfehler zwischen zwei Wörtern: falsche, fehlende, überzählige und vertauschte Buchstaben. Bricht über `most` ab. */
export function slips(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let old: number[] = [], row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) { next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + +(a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], old[j - 2] + 1); }
    if (Math.min(...next) > most) return most + 1;
    old = row; row = next;
  }
  return row[b.length];
}
/** Namen, die fast so geschrieben werden */
export function almost(list: Hit[], text: string, count = 8): Hit[] {
  const q = fold(text.trim()), most = q.length < 4 ? 0 : q.length < 7 ? 1 : 2;
  if (!most) return [];
  return list.map((x) => ({ x, d: Math.min(...[fold(x.title), ...fold(x.title).split(/[\s-]+/)].map((w) => slips(q, w, most))) })).filter((y) => y.d <= most).sort((a, b) => a.d - b.d || b.x.rank - a.x.rank).slice(0, count).map((y) => y.x);
}

export function searchDialog(s: Session, open: (r: Ref) => void, year: (y: number) => void) {
  const all = searchList(s), A = s.age, input = h('input', { type: 'search', id: 'suche', 'aria-label': 'Suchen', placeholder: A ? 'Stadt, Reich, Person, Fluss oder Jahr' : 'Name eines Orts oder einer Notiz', enterkeyhint: 'go', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const list = h('div', { class: 'hits' }), go = (x: Hit) => { d.close(); if (x.ref) open(x.ref); else if (x.year !== undefined) year(x.year); };
  let only = '';
  const chips = h('div', { class: 'groups', role: 'group', 'aria-label': 'Suche eingrenzen' }, ...(A ? GROUPS : []).map(([n]) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => { only = only === n ? '' : n; for (const c of chips.children) c.setAttribute('aria-pressed', String(c.textContent === only)); draw(); } }, n)));
  const draw = () => {
    const kinds = GROUPS.find(([n]) => n === only)?.[1], pool = kinds ? all.filter((x) => x.ref && kinds.includes(x.ref.kind)) : all;
    const y = /^\s*(?:jahr\s*)?(\d{1,5})\s*$/i.exec(input.value), hits = find(pool, input.value), near = hits.length ? [] : almost(pool, input.value), last = s.story?.frames.at(-1)?.year ?? 0;
    if (y && A && +y[1] <= last && s.busy === 'nein') hits.unshift({ title: `Jahr ${y[1]}`, info: 'Zu diesem Jahr zurückgehen', year: +y[1], rank: 0 });
    const row = (x: Hit) => h('button', { type: 'button', class: 'hit', onclick: () => go(x) }, h('span', { class: 'mark' }, x.mark?.() ?? null), h('span', {}, h('b', {}, x.title), h('small', {}, x.info)));
    list.replaceChildren(...hits.map(row), ...(near.length ? [h('p', { class: 'hint' }, 'So heißt hier nichts. Meintest du:'), ...near.map(row)] : []),
      ...(hits.length || near.length ? [] : [h('p', { class: 'hint' }, all.length ? 'Nichts gefunden. Prüfe die Schreibweise oder gib nur den Anfang ein.' : 'Noch gibt es hier nichts mit Namen. Erschaffe Völker oder setze eine Notiz.')]));
  };
  input.addEventListener('input', draw);
  const step = (e: KeyboardEvent) => {
    const b = [...list.querySelectorAll<HTMLButtonElement>('.hit')], i = b.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === 'Enter' && e.target === input) { e.preventDefault(); b[0]?.click(); }
    if (e.key === 'ArrowDown') { e.preventDefault(); b[Math.min(b.length - 1, i + 1)]?.focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); if (i <= 0) input.focus(); else b[i - 1].focus(); }
  };
  const d = dialog('Suchen', h('div', { class: 'search' }, input, chips, list));
  d.classList.add('finder');
  d.addEventListener('keydown', step);
  draw(); input.focus();
}
