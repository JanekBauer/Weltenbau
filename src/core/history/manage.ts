/** Was im Fenster „Verwaltung“ eingestellt wird, und worauf es gerade ankommt. Jede Änderung prüft hier noch einmal, ob sie erlaubt ist. */
import { clamp } from '../vec';
import { DEEDS } from './deeds';
import { AUTOS, CLERKS, COURT, DUES, EDICTS, TAXES, TOLLS, advise, borrow, cancel, capacity, commission, crews, dear, hurry, moodWord, noBill, office, propose, quote, repay, seatCity, stored, withdraw, type Ledger } from './estate';
import { NEXT, bondOf, lordTitle, lordsOf } from './fiefs';
import type { Ground } from './ground';
import { booksOf, coins, ctx, wealthOf, type Books, type Ctx } from './me';
import { CHARME, KLUG, bonus, calledOf, grown, living, rulerOf, seatOf, type Person } from './persons';
import { DEAR, GOODS, HUNGER } from './trade';
import { STRATA, type Age, type City } from './types';
import { PACES, WORKS, raze, setPace } from './works';

/** Führt eine Einstellung aus. Bezahlt und gebaut wird erst im nächsten Jahr. */
export function manage(A: Age, G: Ground, job: (x: Ctx, B: Books) => void) { const x = ctx(A, G); if (x) job(x, booksOf(x.P)); }
const step = (v: number, list: { length: number }) => clamp(Math.round(v), 0, list.length - 1), mineTown = (x: Ctx, id: number): City | undefined => x.own.find((c) => c.id === id);
export const set = {
  tax: (x: Ctx, i: number, v: number) => { const B = booksOf(x.P); if (i >= 0 && i < 5) B.tax[i] = step(v, TAXES); },
  toll: (x: Ctx, i: 0 | 1, v: number) => { booksOf(x.P).toll[i] = step(v, TOLLS); },
  court: (x: Ctx, v: number) => { booksOf(x.P).court = step(v, COURT); },
  clerks: (x: Ctx, v: number) => { booksOf(x.P).clerks = step(v, CLERKS); },
  dues: (x: Ctx, v: number) => { booksOf(x.P).dues = step(v, DUES); },
  levy: (x: Ctx, v: number) => { x.P.levy = clamp(Math.round(v), -1, 1); },
  auto: (x: Ctx, v: number) => { const B = booksOf(x.P); if (step(v, AUTOS)) B.auto = step(v, AUTOS); else delete B.auto; },
  /** Vogt einer Stadt, `null` entlässt ihn. Niemand verwaltet zwei Städte zugleich. */
  ward: (x: Ctx, city: number, who: number | null) => { const B = booksOf(x.P); delete B.wards[city]; if (who === null || !mineTown(x, city) || !wardens(x).some((p) => p.id === who)) return; for (const [c, p] of Object.entries(B.wards)) if (p === who) delete B.wards[c]; B.wards[city] = who; },
  /** Setzt die besten Leute in die größten Städte, die noch keinen Vogt haben. */
  wardAll: (x: Ctx) => { const B = booksOf(x.P), used = new Set(Object.values(B.wards)), free = wardens(x).filter((p) => !used.has(p.id) && wardWorth(p) > 0); for (const c of [...x.own].sort((a, b) => b.pop - a.pop)) { if (B.wards[c.id] !== undefined || c.id === x.R?.capital) continue; const p = free.shift(); if (!p) return; B.wards[c.id] = p.id; } },
  wardNone: (x: Ctx) => { booksOf(x.P).wards = {}; },
  edict: (x: Ctx, city: number, v: number) => { const B = booksOf(x.P); if (!mineTown(x, city)) return; if (step(v, EDICTS)) B.edicts[city] = step(v, EDICTS); else delete B.edicts[city]; },
  order: (x: Ctx, good: number, v: number) => { if (GOODS[good]) booksOf(x.P).orders[good] = clamp(Math.round(v), 0, 2); },
  ban: (x: Ctx, good: number, on: boolean) => { const B = booksOf(x.P); if (GOODS[good] && x.R) B.bans = on ? [...new Set([...B.bans, good])] : B.bans.filter((g) => g !== good); },
  build: (x: Ctx, city: number, kind: number) => { commission(x, city, kind); },
  /** In jeder Stadt, in der es geht, eine Stufe */
  everywhere: (x: Ctx, kind: number) => { for (const c of [...x.own].sort((a, b) => b.pop - a.pop)) commission(x, c.id, kind); },
  cancel: (x: Ctx, at: number) => cancel(x.P, at), first: (x: Ctx, at: number) => hurry(x.P, at),
  pace: (x: Ctx, city: number, kind: number, v: number) => { const c = mineTown(x, city); if (c) setPace(c, kind, step(v, PACES)); },
  raze: (x: Ctx, city: number, kind: number) => { const c = mineTown(x, city); if (c) raze(c, kind); },
  bill: (x: Ctx, area: number, to: number) => propose(x, area, to), drop: (x: Ctx) => withdraw(x.P),
  borrow, repay,
};
/** Wer als Vogt taugt: alle am Hof ohne eigenes Land und ohne Platz im Rat, die besten zuerst. Ein Lehnsmann nimmt eigene Leute und kleine Häuser. */
export function wardens(x: Ctx): Person[] {
  const { A, land, m, P } = x, k = x.R || !land ? undefined : rulerOf(A, land), lords = new Set(A.cities.flatMap((c) => (c.lord === undefined ? [] : [c.lord])));
  if (!land) return [];
  return (A.people ?? []).filter((p) => living(p) && p !== m && p.at === land.id && grown(A, p) && !seatOf(A, p) && !lords.has(p.id) && !P.council.includes(p.id) && (!k || p.house === m.house || (p.id !== k.mate && p.house !== k.house))).sort((a, b) => wardWorth(b) - wardWorth(a));
}
const wardWorth = (p: Person) => bonus(p.stats[KLUG]) * 2 + Math.max(bonus(p.stats[CHARME]), bonus(p.stats[0]));
/** Wer in den Rat darf */
export function counselors(x: Ctx): Person[] { const { A, land, m } = x, k = x.R || !land ? undefined : rulerOf(A, land); return land ? (A.people ?? []).filter((p) => living(p) && p.at === land.id && p !== m && grown(A, p) && !seatOf(A, p) && (!k || p.house === m.house || (p.id !== k.mate && p.house !== k.house && !A.cities.some((c) => c.lord === p.id)))) : []; }

/* ---------- Worauf es gerade ankommt ---------- */

export type Tab = 'lage' | 'haushalt' | 'staedte' | 'bauen' | 'waren' | 'staende' | 'gesetze' | 'lehen';
export interface Hint { text: string; tab: Tab; city?: number; /** 2 dringend, 1 wichtig, 0 eine Gelegenheit */ level: 0 | 1 | 2 }
const percent = (v: number) => `${Math.round(v * 100)} %`;
/** Bis zu acht Hinweise, das Dringendste zuerst */
export function counsel(x: Ctx, l: Ledger): Hint[] {
  const { A, P, R, own, H } = x, B = booksOf(P), out: Hint[] = [], put = (level: Hint['level'], tab: Tab, text: string, city?: number) => { out.push({ level, tab, text, city }); }, gold = wealthOf(x);
  if (!x.land) { put(0, 'lehen', H ? 'Noch gehört dir kein Land. Diene dem Hof, bis deine Gunst für eine erste Stadt reicht, oder spare, bis du eine kaufen kannst.' : 'Ohne Hof bekommst du kein Land. Suche dir zuerst einen, der dich aufnimmt.'); return out; }
  if (gold < 0) put(2, 'haushalt', `Du hast ${coins(-gold)} Schulden im Schatz. Senke die Ausgaben, oder nimm einen Kredit auf.`);
  else if (l.net < 0 && gold < -l.net * 6) { const n = Math.floor(gold / -l.net); put(n < 2 ? 2 : 1, 'haushalt', n < 1 ? 'Dein Geld reicht nicht einmal für das nächste Jahr.' : `Gibst du weiter so viel aus, ist der Schatz in ${n === 1 ? 'einem Jahr' : `${n} Jahren`} leer.`); }
  for (const c of [...own].sort((a, b) => b.unrest - a.unrest).slice(0, 2)) if (c.unrest > 0.55) put(c.unrest > 0.75 ? 2 : 1, 'staedte', c.unrest > 0.75 ? `${c.name} steht kurz vor dem Aufstand.` : `In ${c.name} wächst die Unruhe.`, c.id);
  B.mood.forEach((v, i) => { if (v < 30) put(v < 18 ? 2 : 1, 'staende', `Die Stimmung bei Stand „${STRATA[i]}“ ist schlecht: ${moodWord(v)}.`); });
  const o = office(x);
  if (o.need > o.has * 1.03) put(o.need > o.has * 1.4 ? 2 : 1, 'staedte', `Deine Ämter sind überlastet. Dadurch gehen ${percent(1 - o.rate)} der Einnahmen verloren.${R ? ' Vergib Land als Lehen, setze Vögte ein oder baue Amtshäuser.' : ' Setze Vögte ein oder baue ein Amtshaus.'}`);
  if (o.rot > 0.13) put(1, 'haushalt', `${percent(o.rot)} deiner Einnahmen verschwinden in fremden Taschen. Ein guter Spitzelmeister im Rat hilft.`);
  if (dear(x, 0) > DEAR) put(dear(x, 0) > HUNGER ? 2 : 1, 'waren', B.stock[0] > 1 ? 'Brot ist sehr teuer. Verkaufe Getreide aus deinen Lagern.' : 'Brot ist sehr teuer. Gutshöfe helfen, und Vorräte schützen beim nächsten Mal.');
  if (R) for (const { p } of lordsOf(A, R.id, x.m.id).filter(({ p }) => bondOf(x, p.id) < 26).slice(0, 2)) put(bondOf(x, p.id) < 15 ? 2 : 1, 'lehen', `${lordTitle(A, p)} könnte dich verraten. Um ${calledOf(p)} solltest du dich kümmern.`);
  const broke = B.queue.slice(0, crews(x)).reduce((s, q) => s + q.p, 0);
  if (broke > gold + Math.max(0, l.run)) put(1, 'bauen', `Auf deinen Baustellen werden im nächsten Jahr ${coins(broke)} fällig. So viel hast du nicht.`);
  const idle = crews(x) - B.queue.length;
  if (idle > 0 && !B.auto) { const a = advise(x, 0, gold * 0.7); if (a) put(0, 'bauen', `${idle === 1 ? 'Eine Baukolonne hat' : `${idle} Baukolonnen haben`} nichts zu tun. Dein Baumeister rät zu: ${WORKS[a.kind].name}${own.length > 1 ? ` in ${a.c.name}` : ''}.`, a.c.id); }
  if (gold > l.gross * 4 && l.gross > 0) put(0, 'bauen', 'Deine Truhen sind sehr voll. Was über vier Jahreseinnahmen liegt, verschwindet Stück für Stück. Gib es lieber aus.');
  if (stored(P) > capacity(x) * 0.97 && B.orders.some((v) => v === 1)) put(0, 'waren', 'Deine Lager sind voll. Kornspeicher schaffen Platz.');
  if (!R) {
    const d = DEEDS.find((q) => q.id === 'lehen')!;
    if (d.fits(x) && !d.off?.(x)) put(0, 'lehen', 'Deine Gunst am Hof reicht für eine weitere Stadt. Bitte darum.');
    else if (B.rank < 3) put(0, 'lehen', `Der nächste Rang: ${NEXT[B.rank]}`);
  }
  if (R && !B.bill && !B.passed) put(0, 'gesetze', 'Neue Gesetze verändern dein Reich für immer. Schlag eines vor, das viele wollen.');
  return out.sort((a, b) => b.level - a.level).slice(0, 8);
}
/** Alle eigenen Städte mit dem, was dort der Bau einer Stufe kostet oder warum er nicht geht */
export const sitesFor = (x: Ctx, kind: number) => x.own.map((c) => ({ c, q: quote(x, c, kind) })).sort((a, b) => Number(!!a.q.off) - Number(!!b.q.off) || b.c.pop - a.c.pop);
export { noBill, seatCity };
