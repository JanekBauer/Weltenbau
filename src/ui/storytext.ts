import type { Race } from '../core/history/peoples';
import { STEP, alive, type Age, type City, type Realm, type Series } from '../core/history/types';
import { GOODS } from '../core/history/trade';
import { GOVS } from '../core/history/types';
import { h } from './dom';

export type Ref = { kind: 'stadt' | 'reich' | 'krieg' | 'notiz' | 'reise' | 'person' | 'haus' | 'nest' | 'provinz' | 'volk' | 'spiel' | 'schatz' | 'glaube' | 'ware' | 'natur' | 'weg' | 'kunst' | /** id ist die Zelle */ 'dorf'; id: number };
export type Open = (r: Ref) => void;
const PLACE = /\{([rckfhpvsgw]):(\d+)(?:\|([^}]*))?\}/g;
const KINDS: Record<string, Ref['kind'] | undefined> = { r: 'reich', c: 'stadt', h: 'haus', p: 'person', v: 'provinz', k: 'volk', s: 'schatz', f: 'glaube', g: 'ware', w: 'kunst' };
const nameOf = (A: Age, k: string, id: number, said?: string) => (k === 'g' ? GOODS[id]?.name ?? 'Ware' : k === 's' ? `„${A.relics?.[id]?.name ?? 'Unbekannt'}“` : k === 'p' || k === 'w' ? said : (k === 'r' ? A.realms : k === 'c' ? A.cities : k === 'k' ? A.cultures : k === 'h' ? A.houses ?? [] : k === 'v' ? A.provinces ?? [] : A.faiths)[id]?.name) ?? 'Unbekannt';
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
/** Eine Reihe als Punkte (Jahr, Wert), ab dem ersten Wert über null */
export function pointsOf(series: Series, key: string, A: Age): [number, number][] {
  const s = series[key], to = lastEntry(A);
  return s ? line(series, key, s.from, to).map((v, i): [number, number] => [Math.max(1, (s.from + i) * STEP), v]).slice(Math.max(0, s.v.findIndex((v) => v > 0))) : [];
}
export const lastEntry = (A: Age) => Math.floor(A.year / STEP);
export const stateOf = (c: City) => (c.pop > 400000 ? 'Weltstadt' : c.pop > 120000 ? 'Großstadt' : c.pop > 30000 ? 'Stadt' : c.pop > 6000 ? 'Kleinstadt' : 'Siedlung');
export { alive };
/** „Salz (4-facher Preis) und Wein (3-facher Preis)“, bei gleichem Preis nur einmal genannt */
export function dearText(rare: { n: string; f: number }[]) {
  const times = rare.map((x) => `${String(+x.f.toFixed(1)).replace('.', ',')}-facher Preis`);
  return rare.length > 1 && times.every((t) => t === times[0]) ? `${names(rare.map((x) => x.n))} (je ${times[0]})` : names(rare.map((x, i) => `${x.n} (${times[i]})`));
}
/** Was diese Rasse ausmacht, in Worten statt Zahlen */
export function nature(r: Race): string {
  const say = (v: number, high: string, low: string) => (v >= 1.15 ? [high] : v <= 0.88 ? [low] : []);
  const l = [...say(r.war, 'gefürchtete Krieger', 'friedliche Nachbarn'), ...say(r.craft, 'meisterhafte Handwerker', 'grobe Handwerker'), ...say(r.trade, 'geschickte Händler', 'zurückhaltende Händler')];
  const list = l.length > 1 ? `${l.slice(0, -1).join(', ')} und ${l[l.length - 1]}` : l[0] ?? 'vielseitig und ohne große Schwächen';
  return `Sie gelten als ${list}. Ein langes Leben dauert bei ihnen etwa ${r.life} Jahre${r.growth >= 1.1 ? ', und die Familien sind groß' : r.growth <= 0.88 ? ', und Kinder sind selten' : ''}.`;
}
