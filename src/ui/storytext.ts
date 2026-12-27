import { STEP, alive, type Age, type City, type Realm, type Series } from '../core/history/types';
import { GOVS } from '../core/history/types';
import { h } from './dom';

export type Ref = { kind: 'stadt' | 'reich' | 'krieg' | 'notiz' | 'reise' | 'person' | 'haus' | 'nest' | 'provinz' | 'volk' | 'spiel'; id: number };
export type Open = (r: Ref) => void;
const PLACE = /\{([rckfhpv]):(\d+)(?:\|([^}]*))?\}/g;
const KINDS: Record<string, Ref['kind'] | undefined> = { r: 'reich', c: 'stadt', h: 'haus', p: 'person', v: 'provinz', k: 'volk' };
const nameOf = (A: Age, k: string, id: number, said?: string) => (k === 'p' ? said : (k === 'r' ? A.realms : k === 'c' ? A.cities : k === 'k' ? A.cultures : k === 'h' ? A.houses ?? [] : k === 'v' ? A.provinces ?? [] : A.faiths)[id]?.name) ?? 'Unbekannt';
/** „Alrich II.“ am Satzende bringt seinen Punkt schon mit. */
const tail = (name: string, text: string, at: number) => (name.endsWith('.') && text[at] === '.' ? at + 1 : at);
/** Setzt die heutigen Namen in einen Text mit Platzhaltern ein. */
export function plain(A: Age, text: string): string {
  let out = '', at = 0;
  for (const m of text.matchAll(PLACE)) { const name = nameOf(A, m[1], +m[2], m[3]); out += text.slice(at, m.index) + name; at = tail(name, text, m.index + m[0].length); }
  return out + text.slice(at);
}
/** Dasselbe, aber Städte, Reiche, Völker, Häuser und Personen lassen sich antippen. */
export function rich(A: Age, text: string, open: Open): (Node | string)[] {
  const out: (Node | string)[] = [];
  let at = 0;
  for (const m of text.matchAll(PLACE)) {
    const name = nameOf(A, m[1], +m[2], m[3]), kind = KINDS[m[1]];
    out.push(text.slice(at, m.index)); at = tail(name, text, m.index + m[0].length);
    out.push(kind ? h('button', { type: 'button', class: 'ref', onclick: () => open({ kind, id: +m[2] }) }, name) : name);
  }
  out.push(text.slice(at));
  return out;
}
/** Ein umbenannter Mensch heißt auch in der Chronik so. Die alten Einträge bleiben unverändert, weil Rückgängig sie noch braucht. */
export function renameIn(log: { text: string }[], id: number, name: string) {
  const from = new RegExp(`\\{p:${id}\\|[^}]*\\}`, 'g');
  log.forEach((e, i) => { if (e.text.includes(`{p:${id}|`)) log[i] = { ...e, text: e.text.replace(from, () => `{p:${id}|${name}}`) }; });
}
export const govName = (r: Realm) => GOVS[r.gov];
const list = new Intl.ListFormat('de');
export const names = (a: string[]) => list.format(a);
/** Werte einer Reihe bis zu einem Jahr, samt Jahren */
export function line(series: Series, key: string, from: number, to: number): number[] {
  const s = series[key], out = [];
  for (let i = from; i <= to; i++) out.push(s && i >= s.from ? s.v[i - s.from] ?? 0 : 0);
  return out;
}
export const lastEntry = (A: Age) => Math.floor(A.year / STEP);
export const stateOf = (c: City) => (c.pop > 400000 ? 'Weltstadt' : c.pop > 120000 ? 'Großstadt' : c.pop > 30000 ? 'Stadt' : c.pop > 6000 ? 'Kleinstadt' : 'Siedlung');
export { alive };
