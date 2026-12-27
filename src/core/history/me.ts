/** Herrscher-Modus, Grundlage: was sich der Stand über die gespielte Person merkt, wie gewürfelt wird und was Entscheidungen bewirken. Ohne `Age.play` läuft alles wie sonst. */
import { clamp } from '../vec';
import type { Ground } from './ground';
import { CHARME, KAMPF, LEIB, STATS, ageOf, bonus, by, grown, lifeOf, living, person, seatOf, slow, type Person } from './persons';
import { citiesOf, cityOf, tie } from './politics';
import { Teller } from './teller';
import { alive, type Age, type City, type Kind, type Realm, type War } from './types';

/** Ein Wurf mit dem zwanzigseitigen Würfel */
export interface Roll { die: number; /** Zuschläge und Abzüge mit Namen */ plus: [string, number][]; dc: number; ok: boolean }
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
  /** Aus der Familie lebt niemand mehr. */
  over?: boolean;
}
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
/** Steht eine Entscheidung aus? Dann wartet die Zeit. */
export const waiting = (A: Age | undefined): boolean => !!A?.play && !A.play.over && (A.play.cards.length > 0 || !!A.play.open);

/** Was Steuern und Aushebung im gespielten Reich bewirken: Vielfache und zusätzliche Unruhe im Jahr */
export function policy(A: Age, r: Realm): { tax: number; levy: number; anger: number } {
  const P = A.play && played(A, r) ? A.play : undefined;
  return P ? { tax: [0.72, 1, 1.35][P.tax + 1], levy: [0.55, 1, 1.6][P.levy + 1], anger: [-0.012, 0, 0.022][P.tax + 1] + [-0.004, 0, 0.012][P.levy + 1] } : { tax: 1, levy: 1, anger: 0 };
}

/* ---------- Zusammenhang einer Entscheidung ---------- */

export interface Ctx { A: Age; G: Ground; T: Teller; P: Play; /** gespielte Person */ m: Person; /** ihr Reich, wenn sie herrscht */ R?: Realm; /** Hof, an dem sie lebt */ H?: Realm }
export function ctx(A: Age, G: Ground, T: Teller = new Teller(A)): Ctx | undefined {
  const m = me(A), P = A.play;
  if (!P || P.over || !living(m)) return undefined;
  const R = seatOf(A, m), H = R ?? (m.at >= 0 && alive(A.realms[m.at]) ? A.realms[m.at] : undefined);
  return { A, G, T, P, m, R, H };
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
export function price(x: Ctx, n: number): number { if (!x.R) return 0; const v = n * (40 + x.R.pop * 0.0011), f = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1); return Math.round(v / f) * f; }
export const pay = (x: Ctx, n: number) => { if (x.R) x.R.gold -= price(x, n); };
export const earn = (x: Ctx, n: number) => { if (x.R) x.R.gold += price(x, n); else favor(x, n); };
export const favor = (x: Ctx, n: number) => { x.P.favor = clamp(x.P.favor + n, 0, 10); };
export const fame = (x: Ctx, n: number) => { const h = x.A.houses?.[x.m.house]; if (h) h.fame = Math.max(0, h.fame + n); };
/** Unruhe in allen Städten außer der Hauptstadt, negativ beruhigt */
export function unrest(x: Ctx, v: number, only?: City) { if (x.R) for (const c of only ? [only] : citiesOf(x.A, x.R.id)) c.unrest = clamp(c.unrest + v * (c.id === x.R.capital ? 0.5 : 1), 0, 1.4); }
export const moodOf = (x: Ctx, realm: number) => (x.R ? tie(x.A, x.R.id, realm).mood : 0);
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
/** Kriege, die das gespielte Reich betreffen */
export const myWars = (A: Age, R: Realm | undefined): War[] => (R ? A.wars.filter((w) => w.end === undefined && w.sides.some((s) => s.includes(R.id))) : []);
