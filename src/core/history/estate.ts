/** Verwaltung der gespielten Person: Haushalt, Gebäude, Vorräte, Stände, Beamte und Gesetze. Gilt für das eigene Reich oder für die Städte, die sie als Lehen hält. */
import { clamp } from '../vec';
import { AREAS, HERRSCHAFT, actsOf, lawful, sumActs, type Effects } from './acts';
import { boni, booksOf, help, pay_, toss, wealthOf, type Ctx, type Play, type Site } from './me';
import { BAUMEISTER, CHARME, FROMM, GIERIG, GRAUSAM, GUETIG, KAMPF, KLUG, LIST, bonus, living, person, type Person } from './persons';
import { citiesOf, grip } from './politics';
import { GOODS, HUNGER, needOf } from './trade';
import { TROOPS, pay as wage } from './troops';
import { STRATA, alive, type Age, type City, type Realm } from './types';
import { BOONS, PACES, WORKS, boonsOf, costOf, levelOf, noSite, raise, trade, worthOf, type Boons } from './works';

/* ---------- Stellschrauben. Alle Nummern stehen in Weltdateien. ---------- */

export const TAXES = ['Keine', 'Niedrig', 'Üblich', 'Hoch', 'Erdrückend'], TAX = [0, 0.6, 1, 1.35, 1.75], TAX_MOOD = [14, 7, 0, -11, -26];
export const TOLLS = ['Keiner', 'Üblich', 'Hoch', 'Sehr hoch'], TOLL = [0, 1, 1.5, 2.1];
/** Wie stark der Grenzzoll den Handel mit anderen Reichen bremst */
export const BORDER = [0.3, 1, 2, 3.4];
export const COURT = ['Karg', 'Angemessen', 'Prächtig', 'Verschwenderisch'], COURT_COST = [0, 0.02, 0.055, 0.11];
export const CLERKS = ['Wenige', 'Üblich', 'Viele', 'Ein ganzes Heer'], CLERK_COST = [0, 0.02, 0.05, 0.095], CLERK_GAIN = [-2, 0, 2.5, 5.5];
export const DUES = ['Keine', 'Leicht', 'Üblich', 'Schwer'], DUE = [0, 0.18, 0.28, 0.46];
/** Erlasse für eine einzelne Stadt. Nummern stehen in Weltdateien: nur hinten anfügen. */
export const EDICTS: { name: string; hint: string; cost: number }[] = [
  { name: 'Kein Erlass', hint: 'Es gilt, was überall gilt.', cost: 0 }, { name: 'Steuern erlassen', hint: 'Diese Stadt zahlt nur die Hälfte und beruhigt sich schnell.', cost: 0 }, { name: 'Freier Markt', hint: 'Kaum Marktzoll, dafür wächst der Wohlstand.', cost: 0 },
  { name: 'Frondienst', hint: 'Bauten kosten hier ein Viertel weniger, aber die Leute murren.', cost: 0 }, { name: 'Besatzung', hint: 'Soldaten sorgen für Ruhe. Beliebt macht das nicht.', cost: 0.07 }, { name: 'Siedler anwerben', hint: 'Freies Land und ein Haus für alle, die kommen.', cost: 0.08 },
  { name: 'Prediger schicken', hint: 'Bekehrt die Stadt nach und nach zu deinem Glauben.', cost: 0.03 },
];
export const ERLASS = 1, FREIMARKT = 2, FRON = 3, WACHE = 4, SIEDLER = 5, MISSION = 6;

/* ---------- Überblick über das Land ---------- */

export const worthAll = (l: City[]) => l.reduce((s, c) => s + worthOf(c), 0);
/** In Stammesfürstentümern, Königreichen und Kaiserreichen teilen sich Große das Land. */
export const feudal = (r: Realm) => r.gov === 0 || r.gov === 2 || r.gov === 4;
/** Alle Wirkungen der Gebäude im eigenen Land. Truppen und Zoll sind Durchschnitte nach Ertrag, der Rest wird gezählt. */
export function boonsAll(x: Ctx): Boons {
  const out = { ...boonsOf({} as City) }, all = worthAll(x.own) || 1;
  for (const c of x.own) if (c.works) { const b = boonsOf(c), w = worthOf(c) / all; for (const k of Object.keys(b) as (keyof Boons)[]) out[k] += k === 'troops' || k === 'toll' || k === 'wealth' || k === 'room' ? b[k] * w : b[k]; }
  return out;
}
const advisor = (x: Ctx, post: number): number => { const p = person(x.A, x.P.council[post] ?? undefined); return living(p) ? help(p, post) : 0; };
/** Amtskraft: wie viel die Verwaltung schafft und wie viel zu tun ist, jeweils mit den Gründen */
export interface Office { has: number; need: number; /** Anteil der Einnahmen, der ankommt */ rate: number; /** Anteil, der in fremde Taschen wandert */ rot: number; gains: [string, number][]; loads: [string, number][] }
export function office(x: Ctx, law = lawsOf(x), b = boonsAll(x)): Office {
  const { A, P, R } = x, B = booksOf(P), base = x.land;
  if (!base) return { has: 1, need: 0, rate: 1, rot: 0, gains: [], loads: [] };
  const gains: [string, number][] = [[R ? 'Hof und Straßen' : 'Dein Haushalt', R ? 3 + 0.55 * grip(A, R) : 3 + 2 * A.cultures[base.culture].tech], ['Deine Klugheit', R ? 0 : bonus(x.m.stats[KLUG]) * 0.5], ['Rat', advisor(x, KLUG)], ['Gebäude', b.office], ['Gesetze', law.office], ['Beamte', CLERK_GAIN[B.clerks]]];
  const loads: [string, number][] = [['Städte', x.own.length], ['Gebäude', x.own.reduce((s, c) => s + (c.works?.reduce((n, w) => n + w[1], 0) ?? 0), 0) * 0.05], ['Lehnsleute', new Set(x.lent.map((c) => c.lord)).size * 0.3], ['Erlasse', Object.values(B.edicts).filter(Boolean).length * 0.5], ['Vögte nehmen dir ab', -Object.keys(B.wards).length * 0.35], ['Hohe Steuern', B.tax.slice(0, 5).filter((v) => v > 2).length * 0.4], ['Gesetzesvorhaben', B.bill ? 1 : 0]];
  const has = Math.max(1, gains.reduce((s, [, v]) => s + v, 0)), need = Math.max(0.5, loads.reduce((s, [, v]) => s + v, 0)), over = need / has - 1;
  return { has, need, rate: clamp(over > 0 ? 1 - 0.45 * over : 1 + 0.08 * Math.min(1, -over), 0.5, 1.08), rot: clamp(0.04 + law.rot + 0.1 * Math.max(0, over) - 0.012 * advisor(x, LIST), 0.005, 0.4), gains: gains.filter(([, v]) => Math.abs(v) > 0.04), loads: loads.filter(([, v]) => Math.abs(v) > 0.04) };
}
export const lawsOf = (x: Ctx): Effects => (x.land ? sumActs(actsOf(x.A, x.land)) : sumActs([]));

/* ---------- Haushalt ---------- */

export interface Line { id: string; name: string; v: number; hint?: string }
export interface Ledger { in: Line[]; out: Line[]; /** Einnahmen und Ausgaben im Jahr */ gross: number; cost: number; /** was übrig bleibt, ohne und mit Baustellen */ run: number; net: number; office: Office; /** Kreditrahmen und Zinssatz */ limit: number; rate: number }
/** Was die Berater eines Vogts wert sind: Klugheit bringt Geld, Charme und Kampf bringen Ruhe. */
export const wardOf = (x: Pick<Ctx, 'A' | 'P'>, c: City): Person | undefined => { const p = person(x.A, booksOf(x.P).wards[c.id]); return living(p) ? p : undefined; };
/** Handelswert je eigener Stadt: innerhalb des Reichs und mit anderen */
function commerce(A: Age, own: City[]): Map<number, [number, number]> {
  const out = new Map<number, [number, number]>(own.map((c) => [c.id, [0, 0]]));
  for (const r of A.routes) for (const [p, q] of [[r.a, r.b], [r.b, r.a]]) { const t = out.get(p); if (t) t[A.cities[p].realm === A.cities[q].realm ? 0 : 1] += r.worth / 2; }
  return out;
}
const SHARE = { adel: 0.15, klerus: 0.1, buerger: 0.5, handwerker: 0.4, bauern: 0.85 };
/** So viel mehr oder weniger zahlt ein Stand, je nachdem, was er von dir hält. */
const willing = (mood: number) => 0.8 + mood * 0.004;
/** Anteil der Einnahmen, den ein Lehnsherr verlangt */
export const tribute = (P: Play) => 0.32 - 0.008 * P.favor;
/** Gehalt eines Hofamts */
export const salary = (x: Ctx) => (x.R || booksOf(x.P).post === undefined || !x.H ? 0 : 40 + x.H.pop * 0.0002);

/** Der ganze Haushalt eines Jahres, so wie die Regler gerade stehen */
export function ledger(x: Ctx): Ledger {
  const { A, P, R, own, lent } = x, B = booksOf(P), law = lawsOf(x), b = boonsAll(x), off = office(x, law, b), inn: Line[] = [], out: Line[] = [];
  const put = (l: Line[], id: string, name: string, v: number, hint?: string) => { if (v > 0.5) l.push({ id, name, v, hint }); };
  const wise = 0.8 + 0.4 * (R ? R.ruler.wise : x.m.stats[KLUG]), flows = commerce(A, own);
  let land = 0, town = 0, market = 0, border = 0, gain = 0, keep = 0, wards = 0, edicts = 0;
  for (const c of own) {
    const e = B.edicts[c.id] ?? 0, v = wardOf(x, c), y = (e === ERLASS ? 0.5 : 1) * (v ? 1 + 0.035 * bonus(v.stats[KLUG]) : 1), w = worthOf(c), [inner, outer] = flows.get(c.id)!;
    land += c.rural * 0.0016 * y; town += (c.pop * 0.02 + 10) * y;
    market += (inner + outer) * 0.4 * (e === FREIMARKT ? 0.3 : 1) * (1 + boonsOf(c).toll); border += outer * 0.5;
    if (v) wards += 0.03 * w;
    edicts += (EDICTS[e]?.cost ?? 0) * w;
    for (const [k, n, pace] of c.works ?? []) { const q = WORKS[k], p = PACES[pace ?? 0]; gain += q.gain * n * p[2] * w * (q.gain ? trade(c, k, (g) => GOODS[g].base) : 0); keep += q.keep * n * p[3] * w; }
  }
  const k = wise * off.rate * (1 + law.tax), of = (i: number, v: number) => v * k * TAX[B.tax[i]] * willing(B.mood[i]);
  put(inn, 'bauern', 'Bauern', of(4, land * SHARE.bauern)); put(inn, 'buerger', 'Bürger', of(2, town * SHARE.buerger)); put(inn, 'handwerker', 'Handwerker', of(3, town * SHARE.handwerker)); put(inn, 'adel', 'Adel', of(0, land * SHARE.adel)); put(inn, 'klerus', 'Klerus', of(1, town * SHARE.klerus));
  const tolls = wise * off.rate * Math.max(0.1, 1 + law.toll);
  put(inn, 'marktzoll', 'Marktzoll', market * tolls * TOLL[B.toll[0]], 'Auf alles, was in deinen Städten gehandelt wird');
  if (R) put(inn, 'grenzzoll', 'Grenzzoll', border * tolls * TOLL[B.toll[1]], 'Auf den Handel mit anderen Reichen');
  put(inn, 'betriebe', 'Betriebe', gain * (0.7 + 0.3 * off.rate), 'Gewinn aus Höfen, Bergwerken, Werkstätten und Märkten');
  put(inn, 'lehen', 'Abgaben der Lehnsleute', lent.reduce((s, c) => s + worthOf(c) * 0.9 * DUE[B.dues] * clamp(0.6 + 0.008 * (B.bonds[c.lord!] ?? 50), 0.6, 1.3), 0));
  put(inn, 'amt', 'Gehalt für dein Hofamt', salary(x));
  const taxes = inn.reduce((s, l) => s + l.v, 0), gross = taxes;
  if (!R && own.length) put(out, 'lehnsherr', 'Abgaben an den Hof', (gross - salary(x)) * tribute(P), 'Je höher deine Gunst, desto weniger');
  if (R) put(out, 'heer', 'Heer', R.army * 0.09 * wage(A, R) * (1 + law.pay), 'Reiter, schwere Truppen und Magier kosten mehr als Fußvolk'); else put(out, 'heer', 'Haustruppen', B.guard * 0.09);
  put(out, 'amt', 'Verwaltung', own.length * 8 + gross * CLERK_COST[B.clerks], 'Schreiber, Boten und Siegelwachs');
  put(out, 'unterhalt', 'Unterhalt der Gebäude', keep); put(out, 'voegte', 'Vögte', wards); put(out, 'erlasse', 'Erlasse', edicts);
  if (own.length) put(out, 'hof', 'Hofhaltung', gross * COURT_COST[B.court]);
  if (R) put(out, 'gesetze', 'Schulen, Fürsorge und Gesetze', gross * law.spend);
  const limit = Math.round((gross - salary(x) * 0.5) * (1.5 + 1.5 * Math.min(4, b.credit))), rate = clamp(0.085 - 0.012 * Math.min(3, b.credit) + 0.05 * (B.debt / Math.max(1, limit)), 0.035, 0.16);
  put(out, 'zinsen', 'Zinsen', B.debt * rate);
  put(out, 'schwund', 'Unterschlagung', gross * off.rot, 'Was in den Taschen deiner Leute verschwindet');
  const full = Math.max(0, wealthOf(x));
  put(out, 'schatz', 'Schwund im Schatz', full * 0.035 + Math.max(0, full - 4 * gross) * 0.07, 'Je voller die Truhen, desto mehr verschwindet, ohne dass du es merkst. Ab vier Jahreseinnahmen geht es schnell');
  const cost = out.reduce((s, l) => s + l.v, 0), sites = active(x).reduce((s, q) => s + q.p, 0);
  put(out, 'bau', 'Baustellen', sites);
  return { in: inn, out, gross, cost, run: gross - cost, net: gross - cost - sites, office: off, limit, rate };
}

/* ---------- Stände ---------- */

/** Waren, auf die ein Stand Wert legt */
export const WANTS: number[][] = [[13, 14, 17, 12], [13, 15, 1], [15, 14, 4, 13], [3, 5, 16, 4], [16, 4, 2], [0, 1, 15]];
/** Preis einer Ware im eigenen Land, 1 ist üblich */
export function dear(x: Ctx, good: number): number { const all = worthAll(x.own); return all ? x.own.reduce((s, c) => s + (c.price[good] ?? GOODS[good].base) * worthOf(c), 0) / all / GOODS[good].base : 1; }
const every = (v: number) => STRATA.map(() => v);
/** Was jeder Stand gut und schlecht findet: Grund und Wert. Alle zusammen ergeben auf 50 die Stimmung, der er entgegengeht. */
export function feelings(x: Ctx): [string, number][][] {
  const { A, P, R, own, lent } = x, B = booksOf(P), out = STRATA.map((): [string, number][] => []), base = x.land;
  if (!base) return out;
  const add = (name: string, v: number[]) => v.forEach((n, i) => { if (Math.abs(n) >= 0.5) out[i].push([name, n]); });
  add('Steuern', [1.1, 0.8, 1, 1, 1.1, 0].map((f, i) => f * TAX_MOOD[B.tax[i]]));
  actsOf(A, base).forEach((v, i) => add(`${AREAS[i].name}: ${AREAS[i].acts[v].name}`, AREAS[i].acts[v].likes));
  const all = worthAll(own) || 1, build = every(0);
  for (const c of own) for (const [k, n, pace] of c.works ?? []) { const f = (worthOf(c) / all) * Math.sqrt(n) * 1.15; WORKS[k].likes?.forEach((v, i) => { build[i] += v * f; }); if (pace === 2) { build[3] -= 3 * f; build[4] -= 2 * f; build[5] -= 3 * f; } }
  add('Gebäude', build.map((v) => clamp(v, -18, 18)));
  const bread = clamp((dear(x, 0) - 0.8) * 16, -5, 22);
  add(bread > 0 ? 'Teures Brot' : 'Billiges Brot', [0, 0, -0.4, -0.9, 0.25, -1.1].map((f) => f * bread));
  const goods = WANTS.map((l) => (l.reduce((s, g) => s + clamp(1.25 - dear(x, g), -1.1, 0.75), 0) / l.length) * 11);
  add('Waren auf den Märkten', goods);
  add('Marktzoll', [0, 0, 1, 0.6, 0.2, 0].map((f) => f * [4, 0, -5, -11][B.toll[0]])); if (R) add('Grenzzoll', [0.3, 0, 1, -0.3, 0, 0].map((f) => f * [4, 0, -5, -11][B.toll[1]]));
  add('Hofhaltung', [1, 0.4, 0.2, 0, -0.4, 0].map((f) => f * [-8, 0, 6, 11][B.court]));
  if (R && R.tired > 0.02) add('Krieg', [6, 8, 12, 16, 20, 10].map((f) => -f * R.tired));
  if (P.levy) add(P.levy > 0 ? 'Großes Heer' : 'Kleines Heer', [1, 0, -1, -3, -6, -2].map((f) => f * P.levy));
  if (lent.length) add('Abgaben der Lehnsleute', [[6, 1.5, 0, -11][B.dues], 0, 0, 0, 0, 0]);
  add('Dein Auftreten', every(bonus(x.m.stats[CHARME]) * 1.5));
  const t = x.m.traits; if (t.includes(GUETIG)) add('Deine Güte', [0, 2, 1, 2, 4, 5]); if (t.includes(GRAUSAM)) add('Deine Grausamkeit', [-3, -4, -4, -5, -7, -8]); if (t.includes(FROMM)) add('Deine Frömmigkeit', [0, 6, 0, 0, 1, 0]); if (t.includes(GIERIG)) add('Deine Gier', [-1, -1, -4, -2, -3, 0]);
  const o = office(x), over = o.need / o.has - 1; if (over > 0.05) add('Überlastete Ämter', every(-14 * Math.min(1, over)));
  return out;
}
export const goalMood = (list: [string, number][]) => clamp(50 + list.reduce((s, [, v]) => s + v, 0), 0, 100);
const WEIGHT: number[][] = [[34, 10, 8, 10, 36, 2], [14, 10, 34, 24, 16, 2], [36, 16, 16, 8, 22, 2], [12, 8, 42, 20, 16, 2], [32, 18, 20, 8, 20, 2], [16, 42, 14, 8, 18, 2]];
/** Einfluss je Stand, Summe 1 */
export function sway(A: Age, r: Realm): number[] {
  const say = [[0, 0, 0, 0, 0, 0], [8, 0, 0, 0, 0, 0], [4, 6, 12, 2, 0, 0], [-10, -4, 8, 14, 26, 8]][actsOf(A, r)[HERRSCHAFT]] ?? every(0), l = WEIGHT[r.gov].map((v, i) => Math.max(1, v + say[i])), all = l.reduce((a, b) => a + b, 0);
  return l.map((v) => v / all);
}
/** Rückhalt im ganzen Land, 0 bis 100 */
export const backing = (x: Ctx): number => (x.land ? sway(x.A, x.land).reduce((s, v, i) => s + v * booksOf(x.P).mood[i], 0) : 0);
export const moodWord = (v: number) => (v >= 75 ? 'begeistert' : v >= 58 ? 'zufrieden' : v >= 42 ? 'abwartend' : v >= 25 ? 'verärgert' : 'aufgebracht');
/** Anteil der Menschen je Stand, der in den Straßen unruhig wird, wenn die Stimmung kippt */
const CROWD = [0.08, 0.07, 0.15, 0.2, 0.4, 0.1];

/** Zusätzliche Unruhe im Jahr in einer Stadt. Ohne Gebäude, Gesetze und Rolle genau null. */
export function stir(A: Age, c: City, r: Realm): number {
  const law = lawful(A, r), P = A.play && !A.play.over ? A.play : undefined, B = P?.books;
  let v = -law.calm - boonsOf(c).calm + law.mix * ((c.culture !== r.culture ? 0.022 : 0) + (c.faith !== r.faith ? 0.006 : 0));
  if (!P || !B || !(r.ruler.id === P.who || c.lord === P.who)) return v;
  const mood = CROWD.reduce((s, w, i) => s + w * B.mood[i], 0), e = B.edicts[c.id] ?? 0, w = person(A, B.wards[c.id]);
  v += (50 - mood) * 0.0012 * (c.lord === undefined || c.lord === P.who ? 1 : 0.5) + [-0.004, 0, 0.012][P.levy + 1];
  v += [0, -0.045, -0.006, 0.02, -0.032, 0, 0.012][e] ?? 0;
  if (living(w)) v -= 0.0035 * Math.max(bonus(w.stats[CHARME]), bonus(w.stats[KAMPF]), 0);
  return v;
}
/** Was Gebäude, Gesetze und Erlasse am Wachstum einer Stadt ändern, sonst nichts */
export function aid(A: Age, c: City): { room: number; food: number; wealth: number } | undefined {
  const law = lawful(A, A.realms[c.realm]), e = A.play && !A.play.over ? A.play.books?.edicts[c.id] ?? 0 : 0;
  if (!c.works && !e && !law.wealth && !law.room) return undefined;
  const b = boonsOf(c);
  return { room: b.room + law.room + (e === SIEDLER ? 0.12 : 0), food: b.food, wealth: Math.max(-0.5, b.wealth + law.wealth + (e === FREIMARKT ? 0.3 : 0)) };
}

/** Was Steuern und Aushebung im gespielten Reich am Heer ändern */
export function musterOf(A: Age, r: Realm): number {
  const P = A.play && !A.play.over && r.ruler.id === A.play.who ? A.play : undefined, law = lawful(A, r);
  if (!P) return 1 + law.army;
  const own = A.cities.filter((c) => alive(c) && c.realm === r.id), all = worthAll(own) || 1;
  return [0.55, 1, 1.6][P.levy + 1] * (1 + law.army + own.reduce((s, c) => s + (c.works ? (boonsOf(c).troops * worthOf(c)) / all : 0), 0));
}

/** Gebäude bilden bestimmte Truppen aus. Ein Heer nähert sich der neuen Aufstellung über Jahre an. */
export function drillOf(own: City[]): number[] | undefined {
  const all = worthAll(own) || 1, out = TROOPS.map(() => 1);
  for (const c of own) for (const [k, n] of c.works ?? []) for (const [t, v] of WORKS[k]?.drill ?? []) out[t] += (n * v * worthOf(c)) / all;
  return out.some((v) => v > 1) ? out.map((v) => +Math.min(4, v).toFixed(3)) : undefined;
}

/* ---------- Bauen ---------- */

/** Baukolonnen: So viele Bauten kommen im Jahr zugleich voran. */
export function crews(x: Ctx): number { const { A, land } = x; return land ? 1 + Math.floor(x.own.length / 3) + boonsAll(x).crew + ((A.people ?? []).some((p) => living(p) && p.hero === BAUMEISTER && p.at === land.id) ? 1 : 0) : 0; }
const active = (x: Ctx): Site[] => booksOf(x.P).queue.slice(0, crews(x));
/** Preis einer Stufe mit allem, was ihn drückt oder hebt */
export function quote(x: Ctx, c: City, kind: number): { cost: number; years: number; level: number; off?: string } {
  const B = booksOf(x.P), same = B.queue.filter((q) => q.c === c.id && q.k === kind).length, here = B.queue.filter((q) => q.c === c.id).length, level = levelOf(c, kind) + same + 1;
  const cost = costOf(c, kind, level) * (1 + lawsOf(x).build) * (B.edicts[c.id] === FRON ? 0.75 : 1);
  return { cost, years: WORKS[kind].years + (level > 3 ? 1 : 0), level, off: noSite(x.A, c, kind, c.id === seatCity(x)?.id, [same, here]) ?? (B.queue.length >= 40 ? 'Deine Bauliste ist voll' : undefined) };
}
/** Hauptstadt des Reichs oder die größte eigene Stadt */
export const seatCity = (x: Ctx): City | undefined => (x.R ? x.A.cities[x.R.capital] : x.own.length ? x.own.reduce((a, b) => (b.pop > a.pop ? b : a)) : undefined);
export function commission(x: Ctx, city: number, kind: number): boolean {
  const c = x.own.find((q) => q.id === city);
  if (!c || !WORKS[kind]) return false;
  const q = quote(x, c, kind);
  if (q.off) return false;
  booksOf(x.P).queue.push({ c: city, k: kind, y: 0, n: q.years, p: Math.round(q.cost / q.years) });
  return true;
}
/** Bricht einen Auftrag ab. Was schon verbaut ist, ist verloren. */
export const cancel = (P: Play, at: number) => { booksOf(P).queue.splice(at, 1); };
/** Zieht einen Auftrag an die Spitze der Liste. */
export const hurry = (P: Play, at: number) => { const l = booksOf(P).queue, [q] = l.splice(at, 1); if (q) l.unshift(q); };

/** Wonach sich die Baumeister richten, wenn sie selbst entscheiden dürfen. Nummern stehen in Weltdateien. */
export const AUTOS: [string, string][] = [['Nur auf deinen Befehl', 'Gebaut wird, was du in Auftrag gibst.'], ['Was Geld bringt', 'Höfe, Werkstätten und Märkte zuerst.'], ['Was die Leute wollen', 'Es entsteht, worüber sich die unzufriedensten Stände am meisten freuen.'], ['Was schützt', 'Mauern, Burgen und Kasernen zuerst.']];
/** Wie sehr sich ein Bau lohnt: Gewinn, Freude der Stände und Nutzen im Verhältnis zum Preis */
export function merit(x: Ctx, c: City, kind: number, cost: number, aim: number): number {
  const w = WORKS[kind], B = booksOf(x.P), g = w.gives ?? {}, gain = (w.gain ? w.gain * trade(c, kind, (i) => GOODS[i].base) : 0) - w.keep, joy = (w.likes ?? []).reduce((s, v, i) => s + v * clamp((60 - B.mood[i]) / 25, 0.1, 1.6), 0), safe = (g.hold ?? 0) * 6 + (g.troops ?? 0) * 3 + (g.calm ?? 0) * 60 * c.unrest;
  const o = office(x), help_ = (g.office ?? 0) * (o.need > o.has * 0.95 ? 0.12 : 0.01) + (g.learn ?? 0) * 0.008 + (g.room ?? 0) * 0.25 + (g.wealth ?? 0) * 0.2 + (g.crew ?? 0) * 0.06;
  return ((aim === 1 ? gain * 3 : gain) + (aim === 2 ? joy * 0.04 : joy * 0.006) + (aim === 3 ? safe * 0.4 : safe * 0.03) + help_ + 0.02) * (worthOf(c) / cost) * worthOf(c) ** 0.3;
}
/** Der beste nächste Bau, den man sich leisten kann */
export function advise(x: Ctx, aim: number, purse = wealthOf(x)): { c: City; kind: number; cost: number } | undefined {
  let best: { c: City; kind: number; cost: number } | undefined, top = 0;
  for (const c of [...x.own].sort((a, b) => worthOf(b) - worthOf(a)).slice(0, 30)) for (let kind = 0; kind < WORKS.length; kind++) {
    const q = quote(x, c, kind);
    if (q.off || q.cost > purse) continue;
    const v = merit(x, c, kind, q.cost, aim);
    if (v > top) { top = v; best = { c, kind, cost: q.cost }; }
  }
  return best;
}
function buildYear(x: Ctx) {
  const B = booksOf(x.P), done: Site[] = [], sum = x.own.length;
  let broke = false;
  B.queue = B.queue.filter((q) => WORKS[q.k] && x.own.some((c) => c.id === q.c));
  for (const q of active(x)) {
    if (wealthOf(x) < q.p) { broke = true; continue; }
    pay_(x, q.p); q.y++;
    if (q.y >= q.n) done.push(q);
  }
  // Freie Kolonnen suchen sich selbst Arbeit, wenn sie dürfen und genug Geld für ein ganzes Jahr bleibt
  if (B.auto) for (let i = crews(x) - B.queue.length; i > 0; i--) { const a = advise(x, B.auto, wealthOf(x) * 0.6 - B.queue.reduce((s, q) => s + q.p, 0)); if (!a || !commission(x, a.c.id, a.kind)) break; }
  if (broke) x.P.news.push(['Auf deinen Baustellen ruht die Arbeit, weil das Geld fehlt.']);
  for (const q of done) {
    const c = x.A.cities[q.c];
    raise(x.A, c, q.k); B.built++;
    const level = levelOf(c, q.k);
    x.P.news.push([`${sum > 1 ? `In {c:${c.id}} fertig` : 'Fertig'}: ${WORKS[q.k].name}${level > 1 ? `, Stufe ${level}` : ''}.`]);
    if (level === 1 && WORKS[q.k].cost >= 1.8) x.T.tell('bau', c.cell, 1, `In {c:${c.id}} entsteht: ${WORKS[q.k].name}.`, [c.realm]);
  }
  if (done.length) B.queue = B.queue.filter((q) => !done.includes(q));
}

/* ---------- Vorräte und Handel ---------- */

/** So viel passt in die Lager, gemessen am üblichen Wert der Waren */
export const capacity = (x: Ctx) => 0.15 * worthAll(x.own) + x.own.reduce((s, c) => s + boonsOf(c).store * worthOf(c) * 0.5, 0);
export const stored = (P: Play) => booksOf(P).stock.reduce((s, v, g) => s + v * GOODS[g].base, 0);
const ROTS = [0, 1, 2];
/** Einlagern, verkaufen und bei Hunger austeilen. Läuft im Handelsjahr, bevor sich die Preise bilden. */
export function storeYear(x: Ctx) {
  const B = booksOf(x.P), { own } = x;
  if (!own.length) return;
  for (const g of ROTS) B.stock[g] *= 0.93;
  let room = capacity(x) - stored(x.P);
  GOODS.forEach((good, g) => {
    const has = own.reduce((s, c) => s + Math.max(0, c.has[g] ?? 0), 0), price = dear(x, g) * good.base;
    if (B.orders[g] === 1 && has > 0.01 && room > 1) {
      const q = Math.min(has * 0.14, room / good.base, Math.max(0, wealthOf(x)) / (price * 1.1));
      if (q <= 0) return;
      for (const c of own) c.has[g] -= (Math.max(0, c.has[g]) / has) * q;
      B.stock[g] += q; room -= q * good.base; pay_(x, q * price * 1.1);
    } else if (B.orders[g] === 2 && B.stock[g] > 0.01) {
      const q = B.stock[g] < 1 ? B.stock[g] : B.stock[g] * 0.3 + 0.3, want = own.map((c) => needOf(c, g) + 0.01), all = want.reduce((a, b) => a + b, 0);
      own.forEach((c, i) => { c.has[g] += (q * want[i]) / all; });
      B.stock[g] -= q; pay_(x, -q * price * 0.85);
      if (B.stock[g] < 0.01) { B.stock[g] = 0; B.orders[g] = 0; }
    }
  });
  // Bei Hunger öffnen sich die Speicher von selbst
  for (const c of [...own].sort((a, b) => (b.price[0] ?? 1) - (a.price[0] ?? 1))) {
    if ((c.price[0] ?? 0) < HUNGER || B.stock[0] < 0.5) break;
    const q = Math.min(B.stock[0], needOf(c, 0) * 0.6);
    c.has[0] += q; B.stock[0] -= q; c.unrest = Math.max(0, c.unrest - 0.05);
  }
}
/** Bewegt gerade jemand Vorräte? */
export const hoards = (A: Age): boolean => { const B = A.play && !A.play.over ? A.play.books : undefined; return !!B && (B.orders.some(Boolean) || B.stock.some((v) => v > 0.01)); };
/** Ausfuhrverbote und Zölle des gespielten Reichs, sonst nichts */
export function barriers(A: Age): { realm: number; toll: number; bans: Set<number> } | undefined {
  const P = A.play && !A.play.over ? A.play : undefined;
  return P?.books && P.seat !== undefined ? { realm: P.seat, toll: BORDER[P.books.toll[1]], bans: new Set(P.books.bans) } : undefined;
}

/* ---------- Gesetze ---------- */

/** Wie viel Prozent des Einflusses hinter einem neuen Gesetz stehen, und wie jeder Stand dazu steht: -1 dagegen bis 1 dafür */
export function support(x: Ctx, area: number, to: number): { pro: number; stance: number[]; dc: number; steps: number } {
  const R = x.land!, now = actsOf(x.A, R)[area], a = AREAS[area].acts[now], b = AREAS[area].acts[to], w = sway(x.A, R), stance = b.likes.map((v, i) => clamp((v - a.likes[i]) / 8, -1, 1));
  const pro = Math.round(100 * w.reduce((s, v, i) => s + v * (0.5 + 0.5 * stance[i]), 0));
  return { pro, stance, dc: clamp(Math.round(20 - pro * 0.16) - (actsOf(x.A, R)[HERRSCHAFT] === 0 ? 2 : 0), 6, 19), steps: 2 + (Math.abs(to - now) > 1 ? 1 : 0) };
}
/** Warum dieses Gesetz gerade nicht geht */
export function noBill(x: Ctx, area: number, to: number): string | undefined {
  if (!x.R) return 'Gesetze macht nur, wer auf dem Thron sitzt';
  const a = AREAS[area]?.acts[to], tech = x.A.cultures[x.R.culture].tech;
  if (!a) return 'Dieses Gesetz gibt es nicht';
  if (actsOf(x.A, x.R)[area] === to) return 'Gilt schon';
  if (a.tech && tech < a.tech) return 'Dafür ist die Zeit noch nicht reif';
  return booksOf(x.P).bill ? 'Erst muss über das andere Gesetz entschieden sein' : undefined;
}
export function propose(x: Ctx, area: number, to: number) { if (!noBill(x, area, to)) booksOf(x.P).bill = { area, to, since: x.A.year, step: 0, push: 0 }; }
export const withdraw = (P: Play) => { booksOf(P).bill = undefined; };
function billYear(x: Ctx) {
  const { A, R } = x, B = booksOf(x.P), b = B.bill;
  if (!b) return;
  if (!R || !AREAS[b.area]?.acts[b.to] || actsOf(A, R)[b.area] === b.to) { B.bill = undefined; return; }
  const s = support(x, b.area, b.to), act = AREAS[b.area].acts[b.to], roll = toss(x.T, boni(x, CHARME, [['Geworben', b.push]]), s.dc);
  if (roll.ok) b.step += roll.die === 20 ? 2 : 1; else if (roll.die === 1) { b.step = Math.max(0, b.step - 1); s.stance.forEach((v, i) => { if (v < 0) B.mood[i] = Math.max(0, B.mood[i] - 5); }); }
  b.push = 0;
  if (b.step < s.steps) { x.P.news.push([roll.ok ? `Die Beratungen über das Gesetz „${act.name}“ kommen voran.` : `Bei den Beratungen über „${act.name}“ gibt es Streit.`, roll]); return; }
  const acts = actsOf(A, R).slice();
  acts[b.area] = b.to; R.acts = acts; B.bill = undefined; B.passed++;
  s.stance.forEach((v, i) => { B.mood[i] = clamp(B.mood[i] + v * 7, 0, 100); });
  x.P.news.push([`Ab jetzt gilt in {r:${R.id}} das Gesetz „${act.name}“.`, roll]);
  x.T.tell('reich', A.cities[R.capital].cell, 2, `In {r:${R.id}} gilt ein neues Gesetz (${AREAS[b.area].name}): ${act.name}.`, [R.id]);
}

/* ---------- Kredit ---------- */

export function borrow(x: Ctx, n: number) { const B = booksOf(x.P), can = Math.max(0, Math.min(n, ledger(x).limit - B.debt)); B.debt += can; pay_(x, -can); }
export function repay(x: Ctx, n: number) { const B = booksOf(x.P), can = Math.max(0, Math.min(n, B.debt, wealthOf(x))); B.debt -= can; pay_(x, can); if (B.debt < 1) B.debt = 0; }

/* ---------- Kronschatz ---------- */

/** Wer einen Thron besteigt, findet vier Jahreseinnahmen vor. Was darüber liegt, bleibt versiegelt. */
export function seal(x: Ctx) {
  const { R } = x, B = booksOf(x.P);
  if (!R || B.vault !== undefined) return;
  const l = ledger(x), over = Math.floor(R.gold - 4 * l.gross - 100);
  // Wer einen verschuldeten Thron besteigt, bekommt von den Ständen einen Neuanfang
  if (R.gold < 2.5 * l.gross) { B.fresh = [R.gold, 2.5 * l.gross]; R.gold = B.fresh[1]; }
  B.vault = Math.max(0, over); R.gold -= B.vault;
}
/** Gibt den Kronschatz an das Reich zurück. */
export function unseal(A: Age) { const P = A.play, B = P?.books, r = P?.seat === undefined ? undefined : A.realms[P.seat]; if (r) delete r.drill; if (B && r && alive(r)) { r.gold += B.vault ?? 0; if (B.fresh) r.gold = B.fresh[0] + (r.gold - B.fresh[1]); } if (B) { delete B.vault; delete B.fresh; } }

/* ---------- Jahr ---------- */

/** Bucht die Einnahmen und Ausgaben eines Jahres, ohne die Baustellen. */
export function bookYear(x: Ctx) {
  const l = ledger(x), B = booksOf(x.P);
  pay_(x, -l.run);
  // Mehr als doppelt so viel wie der Rahmen leiht niemand
  if (B.debt > l.limit * 2 + 100) B.debt = l.limit * 2 + 100;
  B.log = [...B.log.slice(-39), [x.A.year, Math.round(l.gross), Math.round(l.cost), Math.round(wealthOf(x))]];
}
/** Alles, was sich in der Verwaltung von Jahr zu Jahr bewegt */
export function estateYear(x: Ctx) {
  const { A, P } = x, B = booksOf(P), own = new Set(x.own.map((c) => c.id));
  delete B.fresh;
  if (!x.R) bookYear(x);
  for (const [c, p] of Object.entries(B.wards)) { const q = person(A, p); if (!own.has(+c) || !living(q) || q.at !== x.land?.id) delete B.wards[c]; }
  for (const c of Object.keys(B.edicts)) if (!own.has(+c) || !B.edicts[c]) delete B.edicts[c];
  if (!x.land) { B.queue = []; B.bill = undefined; return; }
  buildYear(x);
  if (x.R) { const d = drillOf(citiesOf(A, x.R.id)); if (d) x.R.drill = d; else delete x.R.drill; }
  feelings(x).forEach((l, i) => { B.mood[i] += (goalMood(l) - B.mood[i]) * 0.28; });
  const b = boonsAll(x), h = A.houses?.[x.m.house];
  if (h) h.fame = Math.max(0, h.fame + b.fame + [-0.1, 0, 0.25, 0.6][B.court]);
  for (const c of x.own) if (B.edicts[c.id] === MISSION && c.faith !== x.land.faith && x.T.r() < 0.12) { c.faith = x.land.faith; P.news.push([`{c:${c.id}} nimmt den Glauben „{f:${c.faith}}“ an.`]); delete B.edicts[c.id]; }
  billYear(x);
}
/** Haustruppen eines Lehnsmanns wachsen auf das zu, was seine Städte hergeben. */
export const guardGoal = (x: Ctx) => (x.R ? 0 : x.own.reduce((s, c) => s + (c.pop + c.rural) * 0.0022 * (1 + 2 * boonsOf(c).troops), 0) * [0.4, 1, 1.8][x.P.levy + 1]);
export { BOONS };
