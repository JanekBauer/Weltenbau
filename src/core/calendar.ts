/** Eigener Kalender einer Welt. Die Geschichte rechnet in Jahren, der Kalender gibt jedem Ereignis dazu einen Tag. */
import type { Happening } from './history/types';
import { mulberry32, hashStr, type Rand } from './random';

export interface Month { name: string; days: number }
/** Fest an einem festen Tag, Monat ab 0, Tag ab 1 */
export interface Feast { name: string; month: number; day: number }
/** Zeitalter, das mit einem Jahr der Geschichte beginnt */
export interface Era { name: string; from: number }
export interface Calendar { months: Month[]; /** Wochentage, leer = keine Wochen */ week: string[]; feasts: Feast[]; eras: Era[] }
export interface Day { month: number; day: number; /** Tag im Jahr ab 0 */ at: number }

export const MAX = { months: 30, days: 100, week: 14, feasts: 60, eras: 40, text: 40 };
const MONTHS = [['Frostmond', 'Eismond', 'Schneemond'], ['Tauwettermond', 'Hornung', 'Wolfsmond'], ['Lenzmond', 'Sturmmond', 'Keimmond'], ['Saatmond', 'Regenmond', 'Knospenmond'], ['Blütenmond', 'Wonnemond', 'Bienenmond'], ['Rosenmond', 'Brachmond', 'Lichtmond'], ['Heumond', 'Sonnenmond', 'Glutmond'], ['Erntemond', 'Ährenmond', 'Sichelmond'], ['Fruchtmond', 'Herbstmond', 'Apfelmond'], ['Weinmond', 'Laubmond', 'Hirschmond'], ['Nebelmond', 'Schlachtmond', 'Rabenmond'], ['Julmond', 'Dunkelmond', 'Sternenmond']];
const WEEKS = [['Sonnentag', 'Mondtag', 'Feuertag', 'Wassertag', 'Windtag', 'Erdtag', 'Sterntag'], ['Königstag', 'Pflugtag', 'Markttag', 'Schmiedetag', 'Waldtag', 'Badetag', 'Ruhetag'], ['Saattag', 'Jagdtag', 'Rattag', 'Markttag', 'Betttag', 'Ruhetag']];

/** Ein fertiger Vorschlag. `own` macht Namen in der Sprache eines Volkes, sonst sind es sprechende Namen. */
export function makeCalendar(r: Rand, own?: () => string): Calendar {
  const fresh = (used: Set<string>) => { let n = own!(); for (let i = 0; i < 20 && used.has(n); i++) n = own!(); used.add(n); return n; }, used = new Set<string>();
  const months = MONTHS.map((x) => ({ name: own ? fresh(used) : x[Math.floor(r() * x.length)], days: 30 })), week = own ? Array.from({ length: 5 + Math.floor(r() * 4) }, () => fresh(used)) : [...WEEKS[Math.floor(r() * WEEKS.length)]];
  return { months, week, eras: [], feasts: [{ name: 'Neujahrsfest', month: 0, day: 1 }, { name: 'Fest der Aussaat', month: 3, day: 5 + Math.floor(r() * 10) }, { name: 'Mittsommer', month: 5, day: 21 }, { name: 'Erntedank', month: 8, day: 10 + Math.floor(r() * 12) }, { name: 'Lange Nacht', month: 11, day: 21 }] };
}

/** Prüft, was aus einer Datei oder einem Formular kommt. Ohne Monate gibt es keinen Kalender. */
export function readCalendar(x: unknown): Calendar | undefined {
  const o = x as Partial<Calendar> | undefined, list = <T>(a: unknown, n: number) => (Array.isArray(a) ? a.filter((v) => v && typeof v === 'object').slice(0, n) as T[] : []);
  const text = (v: unknown) => String(v ?? '').trim().slice(0, MAX.text), whole = (v: unknown, lo: number, hi: number, or: number) => (Number.isFinite(+(v as number)) ? Math.min(hi, Math.max(lo, Math.round(+(v as number)))) : or);
  if (!o || typeof o !== 'object') return undefined;
  const months = list<Month>(o.months, MAX.months).map((m, i) => ({ name: text(m.name) || `${i + 1}. Monat`, days: whole(m.days, 1, MAX.days, 30) }));
  if (!months.length) return undefined;
  const feasts = list<Feast>(o.feasts, MAX.feasts).map((f) => { const month = whole(f.month, 0, months.length - 1, 0); return { name: text(f.name) || 'Fest', month, day: whole(f.day, 1, months[month].days, 1) }; });
  return {
    months, feasts: feasts.sort((a, b) => a.month - b.month || a.day - b.day),
    week: (Array.isArray(o.week) ? o.week : []).map(text).filter(Boolean).slice(0, MAX.week),
    eras: list<Era>(o.eras, MAX.eras).map((e) => ({ name: text(e.name), from: whole(e.from, 1, 99999, 1) })).filter((e) => e.name).sort((a, b) => a.from - b.from),
  };
}

export const yearDays = (c: Calendar) => c.months.reduce((a, m) => a + m.days, 0);
export function dayAt(c: Calendar, at: number): Day {
  let d = Math.min(yearDays(c) - 1, Math.max(0, Math.floor(at))); const t = d;
  for (let m = 0; ; m++) { if (d < c.months[m].days) return { month: m, day: d + 1, at: t }; d -= c.months[m].days; }
}
/** Wochentag ab 0. Die Wochen laufen über den Jahreswechsel weiter, Jahr 1 beginnt mit dem ersten. */
export const weekday = (c: Calendar, year: number, at: number) => (c.week.length ? ((((year - 1) * yearDays(c) + at) % c.week.length) + c.week.length) % c.week.length : -1);
/** Zeitalter eines Jahres und das wievielte Jahr darin */
export function eraOf(c: Calendar | undefined, year: number): { name: string; year: number } | undefined {
  let best: Era | undefined;
  for (const e of c?.eras ?? []) if (e.from <= year) best = e;
  return best && { name: best.name, year: year - best.from + 1 };
}
/**
 * Tag eines Ereignisses. Alles, was in einem Jahr geschah, verteilt sich in der erzählten Reihenfolge über das Jahr:
 * Eine Kriegserklärung steht nie nach der Schlacht. Derselbe Stand ergibt immer dieselben Tage.
 */
export function dayOf(c: Calendar, log: readonly Happening[], e: Happening): Day {
  // Die Chronik ist nach Jahren geordnet
  let a = 0, b = log.length;
  while (a < b) { const m = (a + b) >> 1; if (log[m].year < e.year) a = m + 1; else b = m; }
  let n = 0, i = 0;
  for (let k = a; k < log.length && log[k].year === e.year; k++, n++) if (log[k] === e) i = n;
  const dice = mulberry32(hashStr(`${e.year}/${i}/${e.kind}`))();
  return dayAt(c, ((i + dice) / Math.max(1, n)) * yearDays(c));
}
export const dayName = (c: Calendar, d: Day) => `${d.day}. ${c.months[d.month].name}`;
