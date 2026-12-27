import { STEP, alive, type Age, type City, type Realm, type Series } from '../core/history/types';
import { GOVS } from '../core/history/types';
import { h } from './dom';

export type Ref = { kind: 'stadt' | 'reich' | 'krieg' | 'notiz' | 'reise' | 'nest'; id: number };
export type Open = (r: Ref) => void;
const PLACE = /\{([rckf]):(\d+)\}/g;
const nameOf = (A: Age, k: string, id: number) => (k === 'r' ? A.realms : k === 'c' ? A.cities : k === 'k' ? A.cultures : A.faiths)[id]?.name ?? 'Unbekannt';
/** Setzt die heutigen Namen in einen Text mit Platzhaltern ein. */
export const plain = (A: Age, text: string) => text.replace(PLACE, (_, k, id) => nameOf(A, k, +id));
/** Dasselbe, aber Städte und Reiche lassen sich antippen. */
export function rich(A: Age, text: string, open: Open): (Node | string)[] {
  const out: (Node | string)[] = [];
  let at = 0;
  for (const m of text.matchAll(PLACE)) {
    out.push(text.slice(at, m.index)); at = m.index + m[0].length;
    const name = nameOf(A, m[1], +m[2]);
    out.push(m[1] === 'r' || m[1] === 'c' ? h('button', { type: 'button', class: 'ref', onclick: () => open({ kind: m[1] === 'r' ? 'reich' : 'stadt', id: +m[2] }) }, name) : name);
  }
  out.push(text.slice(at));
  return out;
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
