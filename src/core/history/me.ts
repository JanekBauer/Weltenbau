/** Herrscher-Modus, Grundlage: was sich der Stand über die gespielte Person merkt, wie gewürfelt wird und was Entscheidungen bewirken. Ohne `Age.play` läuft alles wie sonst. */
import { clamp } from '../vec';
import type { Ground } from './ground';
import { CHARME, KAMPF, LEIB, STATS, ageOf, bonus, by, grown, lifeOf, living, person, seatOf, slow, type Person } from './persons';
import { citiesOf, cityOf, tie } from './politics';
import { Teller } from './teller';
import { alive, type Age, type City, type Kind, type Realm, type War } from './types';

/** Ein Wurf mit dem zwanzigseitigen Würfel */
export interface Roll { die: number; /** Zuschläge und Abzüge mit Namen */ plus: [string, number][]; dc: number; ok: boolean }
/** „ist mit 53 Jahren an Fieber gestorben“ */
export const passing = (end: string | undefined, age: number) => (end?.startsWith('beseitigt ') ? `wurde mit ${age} Jahren ${end.slice(10)} beseitigt` : `ist mit ${age} Jahren${end ? ` ${end}` : ''} gestorben`);
/** Eine Ereigniskarte. Text und Auswahl entstehen aus `id` und den Angaben, gespeichert werden nur diese. */
export interface Card { id: string; who?: number; who2?: number; realm?: number; city?: number; war?: number; n?: number; ids?: number[]; words?: string[] }
/** Eine Tat aus eigenem Entschluss, Kürzel aus `DEEDS` */
export interface Deed { id: string; who?: number; who2?: number; realm?: number; city?: number; war?: number; n?: number }
/** Ein misslungener Wurf, den ein Punkt Glück noch wenden kann. `pick` ist der Platz der Auswahl auf der ersten Karte. */
export interface Open { pick?: number; deed?: Deed; roll: Roll }
/** Letztes Ergebnis zum Vorzeigen */
export interface Result { title: string; text: string; year: number; roll?: Roll }
/** Ein heimliches Vorhaben über mehrere Jahre */
export interface Plot { id: 'mord' | 'umsturz' | 'aufstand'; who?: number; city?: number; since: number; /** Vorbereitung, 0 bis 4 */ step: number; /** Verdacht, ab 3 fliegt alles auf */ seen: number }

export interface Play {
  /** gespielte Person */
  who: number;
  /** alle bisher gespielten Personen: Nummer, von, bis */
  line: [number, number, number?][];
  /** freie Taten */
  will: number;
  /** Glück: jeder Punkt erlaubt einen neuen Wurf */
  luck: number;
  /** Zuschlag auf jeden Wurf, je nach gewählter Härte */
  ease: number;
  /** Berater je Wert in der Reihenfolge von STATS */
  council: (number | null)[];
  /** Karten, über die noch zu entscheiden ist, die erste zuerst */
  cards: Card[];
  open?: Open;
  last?: Result;
  /** Kürzel einer Karte oder Tat und das Jahr, ab dem sie wieder möglich ist */
  wait: Record<string, number>;
  /** Steuern und Heer: -1 wenig, 0 üblich, 1 viel */
  tax: number; levy: number;
  /** je Krieg der Schlachtplan (Platz in PLANS) und was er in diesem Jahr gebracht hat: Vielfaches im Angriff und in der Verteidigung */
  fronts: Record<string, { plan: number; hit: number; hold: number }>;
  plot?: Plot;
  /** bis zu diesem Jahr passen Spitzel auf, und so lange wirkt eine Verletzung */
  watch?: number; hurt?: number;
  /** offene Ziele, Kürzel aus GOALS mit der Marke, die zu erreichen ist, und die Zahl der erreichten */
  goals: [string, number][]; done: number;
  /** Gunst am Hof, solange jemand anderes herrscht, 0 bis 10 */
  favor: number;
  /** Reich, das zuletzt regiert wurde, und seine Größe beim Antritt */
  seat?: number; got: number;
  /** Was im letzten Jahr nebenher geschah, mit dem Wurf dazu */
  news: [string, Roll?][];
  /** Aus der Familie lebt niemand mehr. */
  over?: boolean;
  /** Verwaltung: Geld, Steuern, Baustellen, Vorräte, Stände und Lehnsleute */
  books?: Books;
}
/** Baustelle: Stadt, Gebäude, Baujahre bisher und insgesamt, Rate im Jahr */
export interface Site { c: number; k: number; y: number; n: number; p: number }
/** Alle Listen folgen der Reihenfolge von STRATA oder GOODS, alle Stufen den Listen in estate.ts. */
export interface Books {
  /** eigenes Geld, solange jemand anderes herrscht. Auf dem Thron zählt der Staatsschatz. */
  purse: number; debt: number;
  tax: number[]; /** Marktzoll und Grenzzoll */ toll: [number, number]; court: number; clerks: number; dues: number;
  /** Stimmung je Stand, 0 bis 100 */
  mood: number[];
  queue: Site[];
  /** Vorräte je Ware, und was damit geschehen soll: 0 nichts, 1 einlagern, 2 verkaufen */
  stock: number[]; orders: number[]; /** Waren, die nicht ausgeführt werden dürfen */ bans: number[];
  /** Vogt und Erlass je Stadt */
  wards: Record<string, number>; edicts: Record<string, number>;
  bill?: { area: number; to: number; since: number; step: number; /** Zuschlag auf den nächsten Wurf */ push: number };
  /** Wie andere Große des Reichs zur gespielten Person stehen, 0 bis 100 */
  bonds: Record<string, number>;
  /** Haustruppen eines Lehnsmanns */
  guard: number;
  /** Hofamt, Platz in POSTS */
  post?: number;
  /** Jahr, Einnahmen, Ausgaben, Schatz */
  log: [number, number, number, number][];
  /** letzter Rang und die eigenen Lehen, fertige Baustufen, beschlossene Gesetze */
  rank: number; towns: number[]; built: number; passed: number;
  /** Die Großen haben schon gehuldigt. */
  sworn?: boolean;
  /** Alter Kronschatz: Ihn darf niemand anrühren, nach der Rolle gehört er wieder dem Reich. */
  vault?: number;
  /** Neuanfang bei leerer Kasse: Stand davor und danach. Wer im selben Jahr wieder geht, hinterlässt den alten Stand. */
  fresh?: [number, number];
  /** Wonach die Baumeister von selbst bauen, Platz in AUTOS */
  auto?: number;
}
export const newBooks = (tax = 0): Books => ({ purse: 60, debt: 0, tax: [0, 1, 2, 3, 4, 5].map(() => 2 + tax), toll: [1, 1], court: 1, clerks: 1, dues: 2, mood: [55, 50, 50, 48, 46, 38], queue: [], stock: Array.from({ length: 18 }, () => 0), orders: Array.from({ length: 18 }, () => 0), bans: [], wards: {}, edicts: {}, bonds: {}, guard: 0, log: [], rank: 0, towns: [], built: 0, passed: 0 });
/** Bücher aus einer Datei: Fehlendes und Unbrauchbares ersetzt das Übliche. */
export function readBooks(A: Age, P: Play) {
  const b = P.books as Partial<Books> | undefined;
  if (b === undefined) return;
  if (!b || typeof b !== 'object') { delete P.books; return; }
  const base = newBooks(P.tax), num = (v: unknown, d: number, lo = -1e12, hi = 1e12) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : d), list = (v: unknown, d: number[], hi: number) => d.map((x, i) => num(Array.isArray(v) ? v[i] : undefined, x, 0, hi)), map = (v: unknown, hi = 1e9) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([k, n]) => Number.isInteger(+k) && typeof n === 'number' && n >= 0 && n <= hi)) as Record<string, number>, whole = (l: number[]) => l.map(Math.round);
  const tax = whole(list(b.tax, base.tax, 4)), toll = whole(list(b.toll, base.toll, 3)), bill = b.bill;
  P.books = {
    purse: num(b.purse, 0), debt: num(b.debt, 0, 0), tax, toll: [toll[0], toll[1]], court: Math.round(num(b.court, 1, 0, 3)), clerks: Math.round(num(b.clerks, 1, 0, 3)), dues: Math.round(num(b.dues, 2, 0, 3)), mood: list(b.mood, base.mood, 100),
    queue: (Array.isArray(b.queue) ? b.queue : []).filter((q) => q && [q.c, q.k, q.y, q.n, q.p].every(Number.isFinite) && !!A.cities[q.c] && q.k >= 0).slice(0, 40), stock: list(b.stock, base.stock, 1e9), orders: whole(list(b.orders, base.orders, 2)), bans: (Array.isArray(b.bans) ? b.bans : []).filter((g) => Number.isInteger(g) && g >= 0 && g < 18),
    wards: map(b.wards), edicts: map(b.edicts, 6), bonds: map(b.bonds, 100), guard: num(b.guard, 0, 0), log: (Array.isArray(b.log) ? b.log : []).filter((l) => Array.isArray(l) && l.length === 4 && l.every(Number.isFinite)), rank: Math.round(num(b.rank, 0, 0, 4)), towns: (Array.isArray(b.towns) ? b.towns : []).filter((c) => !!A.cities[c]), built: num(b.built, 0, 0), passed: num(b.passed, 0, 0),
    ...(bill && [bill.area, bill.to, bill.since, bill.step, bill.push].every(Number.isFinite) ? { bill } : {}), ...(Number.isInteger(b.post) && b.post! >= 0 && b.post! < 5 ? { post: b.post } : {}), ...(b.sworn ? { sworn: true } : {}), ...(Number.isFinite(b.vault) ? { vault: num(b.vault, 0, 0) } : {}), ...(Array.isArray(b.fresh) && b.fresh.length === 2 && b.fresh.every(Number.isFinite) ? { fresh: b.fresh } : {}), ...(num(b.auto, 0, 0, 3) ? { auto: Math.round(num(b.auto, 0, 0, 3)) } : {}),
  };
}
export const booksOf = (P: Play): Books => (P.books ??= newBooks(P.tax));
export const MOST_WILL = 4, MOST_LUCK = 5;

export const me = (A: Age): Person | undefined => person(A, A.play?.who);
/** Wird dieses Reich gerade gespielt? Dann entscheidet niemand anderes. */
export const played = (A: Age, r: Realm): boolean => !!A.play && !A.play.over && r.ruler.id === A.play.who;
export const isMe = (A: Age, p: Person): boolean => !!A.play && !A.play.over && A.play.who === p.id;
/** Über die Ehen dieser Leute entscheidet die gespielte Person: sie selbst, ihre Kinder und die Geschwister an ihrem Hof. */
export function mine(A: Age, p: Person): boolean {
  const m = A.play && !A.play.over ? me(A) : undefined;
  return !!m && (p === m || p.dad === m.id || p.mom === m.id || (p.at === m.at && !!seatOf(A, m) && ((m.dad !== undefined && p.dad === m.dad) || (m.mom !== undefined && p.mom === m.mom))));
}
/** Legt eine Karte dazu, wenn nicht schon dieselbe wartet. */
export function ask(A: Age, c: Card, first = false) {
  const l = A.play?.cards;
  if (!l || A.play!.over || l.length >= 8 || l.some((x) => x.id === c.id && x.realm === c.realm && x.who === c.who && x.war === c.war)) return;
  if (first) l.unshift(c); else l.push(c);
}
/** Wie `ask`, aber erst nach `years` Jahren wieder zum selben Thema */
export function offer(A: Age, id: string, years: number, about: Omit<Card, 'id'>) {
  const key = `${id}:${about.realm ?? about.war ?? about.who ?? ''}`;
  if (!A.play || (A.play.wait[key] ?? 0) > A.year) return;
  A.play.wait[key] = A.year + years;
  ask(A, { id, ...about });
}
/** Steht eine Entscheidung aus? Dann wartet die Zeit. */
export const waiting = (A: Age | undefined): boolean => !!A?.play && !A.play.over && (A.play.cards.length > 0 || !!A.play.open);

/* ---------- Zusammenhang einer Entscheidung ---------- */

export interface Ctx { A: Age; G: Ground; T: Teller; P: Play; /** gespielte Person */ m: Person; /** ihr Reich, wenn sie herrscht */ R?: Realm; /** Hof, an dem sie lebt */ H?: Realm;
  /** Reich, in dem sie etwas zu sagen hat: ihr eigenes, oder das ihres Lehnsherrn, sobald ihr eine Stadt gehört */ land?: Realm;
  /** Städte, die sie selbst verwaltet, und Städte ihres Reichs in der Hand von Lehnsleuten */ own: City[]; lent: City[];
  /** Menschen, die für sie wirtschaften. Danach richten sich Preise. */ size: number }
export function ctx(A: Age, G: Ground, T: Teller = new Teller(A)): Ctx | undefined {
  const m = me(A), P = A.play;
  if (!P || P.over || !living(m)) return undefined;
  const R = seatOf(A, m), H = R ?? (m.at >= 0 && alive(A.realms[m.at]) ? A.realms[m.at] : undefined);
  const all = H ? citiesOf(A, H.id) : [], own = all.filter((c) => (R ? c.lord === undefined || c.lord === m.id : c.lord === m.id)), lent = R ? all.filter((c) => c.lord !== undefined && c.lord !== m.id) : [], folk = (l: City[]) => l.reduce((s, c) => s + c.pop + c.rural, 0);
  return { A, G, T, P, m, R, H, land: R ?? (own.length ? H : undefined), own, lent, size: R ? R.pop - 0.6 * folk(lent) : folk(own) };
}

/** Berater heißen nach dem Wert, mit dem sie helfen. */
export const POSTS: [string, string][] = [['Marschall', 'Marschallin'], ['Kanzler', 'Kanzlerin'], ['Gesandter', 'Gesandte'], ['Spitzelmeister', 'Spitzelmeisterin'], ['Leibarzt', 'Leibärztin']];
/** Hilfe eines Beraters: die Hälfte des Zuschlags, nie ein Abzug. Leibärzte heilen mit Klugheit. */
export const help = (p: Person, post: number) => Math.max(0, Math.ceil(bonus(p.stats[post === LEIB ? 1 : post]) / 2));
/** Wer für ein minderjähriges Oberhaupt entscheidet */
export const deputy = (A: Age, m: Person, R?: Realm): Person | undefined => { const g = grown(A, m) || !R ? undefined : person(A, R.ruler.regent); return living(g) ? g : undefined; };

/** Alle Zuschläge und Abzüge für einen Wurf auf diesen Wert */
export function boni(x: Ctx, stat: number, more: [string, number][] = []): [string, number][] {
  const { A, P, m, R } = x, g = deputy(A, m, R), out: [string, number][] = [[STATS[stat], bonus((g ?? m).stats[stat])]], c = person(A, P.council[stat] ?? undefined), old = ageOf(A, m) / lifeOf(A, m);
  if (g) out.push(['Regentschaft', -1]); else if (!grown(A, m)) out.push(['Kind', -3]);
  if (living(c) && help(c, stat)) out.push([POSTS[stat][c.sex], help(c, stat)]);
  if (!g && (P.hurt ?? 0) > A.year) out.push(['Verletzt', -2]);
  if (!g && old > 0.8 && (stat === KAMPF || stat === LEIB)) out.push(['Alter', -2]);
  const fame = A.houses?.[m.house]?.fame ?? 0;
  if (stat === CHARME && fame > 9) out.push(['Ansehen', fame > 45 ? 3 : fame > 22 ? 2 : 1]);
  if (P.ease) out.push([P.ease > 0 ? 'Leichtes Leben' : 'Hartes Leben', P.ease]);
  for (const b of more) if (b[1]) out.push([b[0], Math.round(b[1])]);
  return out;
}
export const total = (plus: [string, number][]) => plus.reduce((s, [, v]) => s + v, 0);
/** Wahrscheinlichkeit von 0,05 bis 0,95: Eine 1 misslingt immer, eine 20 gelingt immer. */
export const odds = (plus: [string, number][], dc: number) => clamp((21 - (dc - total(plus))) / 20, 0.05, 0.95);
export function toss(T: Teller, plus: [string, number][], dc: number): Roll {
  const die = 1 + Math.floor(T.r() * 20);
  return { die, plus, dc, ok: die === 20 || (die > 1 && die + total(plus) >= dc) };
}
/** Ein Wurf nebenbei, etwa ob jemand ein Fieber überlebt */
export const check = (x: Ctx, stat: number, dc: number, more: [string, number][] = []) => toss(x.T, boni(x, stat, more), dc);

/** Eine Möglichkeit auf einer Karte oder eine Tat, bereit zum Würfeln */
export interface Choice {
  text: string; hint?: string;
  /** Ohne Wert wird nicht gewürfelt. */
  stat?: number; dc?: number; plus?: [string, number][];
  cost?: number;
  /** Warum das gerade nicht geht */
  off?: string;
  /** Führt es aus und erzählt, was geschah. Eine 20 wirkt stärker, eine 1 geht übel aus. */
  go(ok: boolean, die: number): string;
}
export interface Scene { title: string; text: string; /** wer zu sehen ist */ who?: Person[]; choices: Choice[] }

/* ---------- Wirkungen ---------- */

/** Preis nach der Größe des Reichs, auf glatte Zahlen gerundet. 1 ist etwa ein Drittel der Einnahmen eines Jahres. */
export const unit = (x: Ctx): number => (x.land ? 40 : 16) + Math.max(0, x.size) * 0.0011;
export const price = (x: Ctx, n: number): number => smooth(n * unit(x));
/** Staatsschatz auf dem Thron, sonst die eigene Kasse */
export const wealthOf = (x: Ctx): number => (x.R ? x.R.gold : booksOf(x.P).purse);
/** Zahlt einen Betrag in Gold, negativ nimmt ihn ein. */
export function pay_(x: Ctx, gold: number) { if (x.R) x.R.gold -= gold; else booksOf(x.P).purse -= gold; }
/** Auf zwei Stellen gerundet, damit Beträge leicht zu lesen sind */
export function smooth(v: number): number { const f = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, v))) - 1); return Math.round(v / f) * f; }
export const coins = (n: number) => `${n >= 1e6 ? `${(n / 1e6).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Mio.` : Math.round(n).toLocaleString('de-DE')} Gold`;
export const pay = (x: Ctx, n: number) => pay_(x, price(x, n));
/** Ohne eigenes Land gibt es neben dem Geld auch etwas Gunst. */
export const earn = (x: Ctx, n: number) => { pay_(x, -price(x, n)); if (!x.land) favor(x, n * 0.5); };
export const favor = (x: Ctx, n: number) => { x.P.favor = clamp(x.P.favor + n, 0, 10); };
export const fame = (x: Ctx, n: number) => { const h = x.A.houses?.[x.m.house]; if (h) h.fame = Math.max(0, h.fame + n); };
/** Unruhe in allen Städten außer der Hauptstadt, negativ beruhigt */
export function unrest(x: Ctx, v: number, only?: City) { for (const c of only ? [only] : x.R ? citiesOf(x.A, x.R.id) : x.own) c.unrest = clamp(c.unrest + v * (c.id === x.land?.capital ? 0.5 : 1), 0, 1.4); }
export const moodOf = (x: Ctx, realm: number) => (x.R && x.A.realms[realm] && realm !== x.R.id ? tie(x.A, x.R.id, realm).mood : 0);
export function feel(x: Ctx, realm: number, v: number) { const a = x.R ?? x.H; if (a && a.id !== realm && x.A.realms[realm]) { const t = tie(x.A, a.id, realm); t.mood = clamp(t.mood + v, -100, 100); t.touch = Math.max(t.touch, x.A.year - 30); } }
export const wound = (x: Ctx, years: number) => { x.P.hurt = Math.max(x.P.hurt ?? 0, x.A.year + Math.max(1, Math.round(years * slow(x.A, x.m) ** 0.5))); };
/** Hebt oder senkt einen Wert um ganze Punkte auf der Skala von 3 bis 18. */
export const learn = (p: Person, stat: number, points: number) => { p.stats[stat] = clamp(p.stats[stat] + points / 15, 0, 1); };
export const rest = (x: Ctx, key: string, years: number) => { x.P.wait[key] = x.A.year + Math.max(1, Math.round(years * slow(x.A, x.m) ** 0.5)); };
export const tired = (x: Ctx, key: string) => (x.P.wait[key] ?? 0) > x.A.year;
export const place = (x: Ctx) => { const r = x.R ?? x.H ?? x.A.realms.find(alive); return r ? cityOf(x.A, r).cell : 0; };
export const tell = (x: Ctx, kind: Kind, weight: number, text: string, realms: number[] = []) => x.T.tell(kind, place(x), weight, text, [...new Set([...(x.R ? [x.R.id] : x.H ? [x.H.id] : []), ...realms])]);
/** „Königin Mira“ steht im Logbuch als Name, im Spiel als du. */
export const heShe = (p: Person) => by(p, 'er', 'sie');
export const cap1 = (s: string) => s[0].toUpperCase() + s.slice(1);

/* ---------- Krieg ---------- */

export interface Plan { name: string; hint: string; stat?: number; dc: number }
/** Nummern stehen in Weltdateien: nur hinten anfügen. */
export const PLANS: Plan[] = [
  { name: 'Der Marschall führt', hint: 'Es zählt, was dein Marschall kann. Du bleibst in Sicherheit.', stat: KAMPF, dc: 11 },
  { name: 'Du führst das Heer selbst', hint: 'Dein eigener Kampfwert zählt, und das Heer kämpft besser. Du kannst verletzt werden oder fallen.', stat: KAMPF, dc: 11 },
  { name: 'Hinter den Mauern bleiben', hint: 'Kein Wurf. Deine Städte halten besser stand, dafür erobert ihr kaum etwas.', dc: 0 },
  { name: 'Überfälle und Hinterhalte', hint: 'List statt Kampf. Bringt Beute und zermürbt den Gegner.', stat: 3, dc: 12 },
];
const RAID = 0.07;
/** Der Wurf zum Schlachtplan, einmal im Jahr je Krieg. Er verändert Angriff und Verteidigung der eigenen Seite. */
export function campaign(A: Age, G: Ground, T: Teller, w: War): { side: number; hit: number; hold: number } | undefined {
  const x = A.play ? ctx(A, G, T) : undefined, side = x?.R ? w.sides.findIndex((s) => s.includes(x.R!.id)) : -1;
  if (!x?.R || side < 0) return undefined;
  const { P, m, R } = x, f = (P.fronts[w.id] ??= { plan: 0, hit: 1, hold: 1 }), foe = A.realms[w.sides[1 - side][0]], chief = person(A, P.council[KAMPF] ?? undefined);
  if (f.plan === 1 && !fit(x)) f.plan = 0;
  const plan = PLANS[f.plan];
  if (plan.stat === undefined) { [f.hit, f.hold] = [0.3, 1.4]; return { side, ...f }; }
  const lead: [string, number][] = f.plan ? boni(x, plan.stat) : [living(chief) ? [`${POSTS[KAMPF][chief.sex]} ${chief.name}`, bonus(chief.stats[KAMPF])] : ['Ohne Marschall', -2], ...(P.ease ? [[P.ease > 0 ? 'Leichtes Leben' : 'Hartes Leben', P.ease] as [string, number]] : [])];
  const roll = toss(T, lead, plan.dc), top = roll.die === 20, bad = roll.die === 1;
  [f.hit, f.hold] = f.plan === 1 ? (top ? [1.8, 1.5] : roll.ok ? [1.4, 1.2] : bad ? [0.6, 0.8] : [0.85, 0.95]) : f.plan === 3 ? (roll.ok ? [1.05, 1.2] : bad ? [0.6, 0.8] : [0.8, 0.95]) : top ? [1.5, 1.35] : roll.ok ? [1.2, 1.12] : bad ? [0.6, 0.8] : [0.85, 0.95];
  let text = roll.ok ? (top ? `Gegen {r:${foe.id}} gelingt einfach alles.` : `Der Feldzug gegen {r:${foe.id}} läuft gut.`) : bad ? `Gegen {r:${foe.id}} geht alles schief.` : `Der Feldzug gegen {r:${foe.id}} kommt nicht voran.`;
  if (f.plan === 3 && roll.ok) { foe.army *= 1 - RAID * (top ? 2 : 1); foe.tired += 0.08; const loot = Math.min(Math.max(0, foe.gold) * 0.2, price(x, top ? 2 : 1)); foe.gold -= loot; R.gold += loot; text = `Deine Leute überfallen Lager und Wagen von {r:${foe.id}} und kommen mit Beute zurück.`; }
  if (f.plan === 1 && bad) { wound(x, 3); text = `Im Getümmel gegen {r:${foe.id}} trifft dich ein Schwerthieb. Man trägt dich vom Feld.`; }
  if (f.plan === 1 && top) { fame(x, 2); if (!m.nick && R.cities > 3) m.nick = by(m, 'der Tapfere', 'die Tapfere'); text = `Du durchbrichst an der Spitze deiner Leute die Reihen von {r:${foe.id}}. Man wird davon singen.`; }
  P.news.push([text, roll]);
  return { side, ...f };
}
/** Kann die gespielte Person selbst ins Feld ziehen? */
export const fit = (x: Ctx) => grown(x.A, x.m) && (x.P.hurt ?? 0) <= x.A.year;
/** Führt die gespielte Person gerade ein Heer? */
export const inField = (A: Age, r: Realm): boolean => !!A.play && myWars(A, r).some((w) => A.play!.fronts[w.id]?.plan === 1);

/** Kriege, die das gespielte Reich betreffen */
export const myWars = (A: Age, R: Realm | undefined): War[] => (R ? A.wars.filter((w) => w.end === undefined && w.sides.some((s) => s.includes(R.id))) : []);
