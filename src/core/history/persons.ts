/** Personen und Häuser: was sie sind, wie sie heißen und wer mit wem verwandt ist. Was mit ihnen geschieht, steht in dynasty.ts. */
import type { Rand } from '../random';
import { clamp } from '../vec';
import type { Arms } from './arms';
import { givenName, houseName } from './peoples';
import { alive, type Age, type Culture, type Realm } from './types';
import type { Teller } from './teller';

export type Sex = 0 | 1;
/** Die Reihenfolge steht in Weltdateien: nur hinten anfügen. */
export const STATS = ['Kampf', 'Klugheit', 'Charme', 'List', 'Gesundheit'] as const;
/** Werte wie auf einem Heldenbogen: 3 bis 18, 10 ist gewöhnlich. */
export const score = (v: number) => 3 + Math.round(15 * v);
/** Zuschlag oder Abzug auf jeden Wurf, von -4 bis +4 */
export const bonus = (v: number) => Math.floor((score(v) - 10) / 2);
export const signed = (n: number) => (n < 0 ? `−${-n}` : n ? `+${n}` : '±0');
export const KAMPF = 0, KLUG = 1, CHARME = 2, LIST = 3, LEIB = 4;

export interface Person {
  id: number;
  name: string;
  /** Zählung unter gleichnamigen Herrschern eines Reichs */
  nr?: number;
  sex: Sex;
  house: number;
  folk: number;
  born: number;
  died?: number;
  /** Woran jemand starb, mit Platzhaltern wie im Logbuch */
  end?: string;
  dad?: number; mom?: number;
  /** Großeltern. So bleibt Verwandtschaft erkennbar, auch wenn die Eltern lange tot sind. */
  old?: number[];
  /** letzter Ehepartner, auch wenn er schon tot ist, und das Jahr der Hochzeit */
  mate?: number; wed?: number;
  kids: number;
  /** Reich, an dessen Hof die Person lebt, -1 ohne Hof */
  at: number;
  /** Werte von 0 bis 1 in der Reihenfolge von STATS */
  stats: number[];
  traits: number[];
  /** Aussehen, vier Erbanlagen von 0 bis 99 hintereinander: Haut, Haar, Augen, Gesicht */
  look: number;
  /** Throne: Reich, von, bis */
  sits?: [number, number, number?][];
  nick?: string;
  /** Platz in HEROES */
  hero?: number;
  /** Werke, die sie schon vollbracht hat, Plätze in WORKS */
  did?: number[];
  /** Außer der Ehe geboren und nicht anerkannt */
  bast?: boolean;
}
export interface House {
  id: number; name: string; folk: number; color: string; since: number; gone?: number;
  /** Stammhaus, aus dem es hervorging */
  from?: number;
  /** Person, mit der es begann */
  first?: number;
  /** Ansehen */
  fame: number;
  /** Kleines Adelshaus ohne Thron, von dem nur einzelne Mitglieder bekannt sind */
  low?: boolean;
  arms?: Arms;
}

export interface Trait { name: string; /** Wirkung auf die Werte in der Reihenfolge von STATS */ add: number[]; not?: number }
const t = (name: string, add: number[], not?: number): Trait => ({ name, add, not });
/** Wesenszüge. Die Nummern stehen in Weltdateien: nur hinten anfügen. `not` ist das Gegenteil. */
export const TRAITS: Trait[] = [
  t('mutig', [0.12, 0, 0.04, 0, 0], 1), t('feige', [-0.16, 0, -0.04, 0.05, 0], 0), t('ehrgeizig', [0.05, 0.05, 0.03, 0.05, 0], 3), t('genügsam', [0, 0.03, 0.03, -0.06, 0.05], 2),
  t('grausam', [0.06, 0, -0.14, 0.08, 0], 5), t('gütig', [-0.04, 0, 0.14, -0.06, 0], 4), t('scharfsinnig', [0, 0.18, 0, 0.06, 0], 7), t('einfältig', [0, -0.18, 0, -0.1, 0], 6),
  t('durchtrieben', [0, 0, -0.03, 0.2, 0], 9), t('aufrichtig', [0, 0, 0.08, -0.18, 0], 8), t('redegewandt', [0, 0, 0.2, 0.03, 0], 11), t('mürrisch', [0, 0, -0.16, 0, 0], 10),
  t('kräftig', [0.1, 0, 0, 0, 0.18], 13), t('kränklich', [-0.12, 0, 0, 0, -0.32], 12), t('gierig', [0, 0.03, -0.08, 0.04, 0], 15), t('großzügig', [0, -0.02, 0.1, 0, 0], 14),
  t('fromm', [0, 0.02, 0.04, -0.05, 0]), t('jähzornig', [0.08, -0.04, -0.06, -0.06, 0], 18), t('geduldig', [0, 0.06, 0.03, 0.05, 0], 17), t('misstrauisch', [0, 0, -0.06, 0.08, 0]),
  t('trinkfreudig', [0, -0.05, 0.05, -0.03, -0.12]), t('schön', [0, 0, 0.14, 0, 0]),
];
export const MUTIG = 0, EHRGEIZ = 2, GENUEGSAM = 3, GRAUSAM = 4, GUETIG = 5, SCHARFSINN = 6, EINFALT = 7, AUFRICHTIG = 9, KRANK = 13, GIERIG = 14, GROSSZUEGIG = 15, FROMM = 16, MISSTRAUISCH = 19, TRINK = 20, SCHOEN = 21;

/** Berufungen großer Leute, die kein Thron berühmt macht. Nur hinten anfügen. */
export const HEROES: [string, string][] = [['Feldherr', 'Feldherrin'], ['Gelehrter', 'Gelehrte'], ['Baumeister', 'Baumeisterin'], ['Entdecker', 'Entdeckerin'], ['Dichter', 'Dichterin'], ['Ungeheuertöter', 'Ungeheuertöterin']];
export const FELDHERR = 0, GELEHRT = 1, BAUMEISTER = 2, ENTDECKER = 3, DICHTER = 4, TOETER = 5;

/** Wer erbt? Nur hinten anfügen. */
export const LAWS = ['Das älteste Kind erbt', 'Die älteste Person des Hauses erbt', 'Die Fähigsten des Hauses erben', 'Das Reich wird unter den Kindern geteilt'] as const;
export const LINES = ['Söhne und Töchter gleich', 'Söhne vor Töchtern', 'Töchter vor Söhnen'] as const;
export const ERSTGEBURT = 0, AELTESTE = 1, WAHL = 2, TEILUNG = 3;

/** In diesen Regierungsformen erbt eine Familie die Macht, sonst wird gewählt. */
export const inherits = (gov: number) => gov !== 3 && gov !== 5;

/* ---------- Nachschlagen ---------- */

const rolls = new WeakMap<Person[], Map<number, Person>>();
/** Alle, die der Stand kennt, nach Nummer */
export function roll(A: Age): Map<number, Person> {
  const list = (A.people ??= []);
  let m = rolls.get(list);
  if (!m || m.size !== list.length) rolls.set(list, (m = new Map(list.map((p) => [p.id, p]))));
  return m;
}
export const person = (A: Age, id: number | undefined): Person | undefined => (id === undefined ? undefined : roll(A).get(id));
export const living = (p: Person | undefined): p is Person => !!p && p.died === undefined;
export const rulerOf = (A: Age, r: Realm): Person | undefined => person(A, r.ruler.id);
export const mateOf = (A: Age, p: Person): Person | undefined => { const m = person(A, p.mate); return living(m) ? m : undefined; };
/** Reich, das diese Person gerade regiert */
export const seatOf = (A: Age, p: Person): Realm | undefined => { const s = p.sits?.at(-1); return s && s[2] === undefined && p.died === undefined ? A.realms[s[0]] : undefined; };

/** Übliche Lebenszeit in Jahren und der Maßstab dazu: Elfen lassen sich mit allem mehr Zeit. */
export const lifeOf = (A: Age, p: Pick<Person, 'folk'>) => A.races[A.cultures[p.folk].race].life;
export const slow = (A: Age, p: Pick<Person, 'folk'>) => lifeOf(A, p) / 62;
export const ageOf = (A: Age, p: Pick<Person, 'born' | 'died'>) => (p.died ?? A.year) - p.born;
/** Alter, ab dem jemand erwachsen ist: ein gutes Viertel des Lebens, aber in keinem Volk vor 18 */
export const grownAt = (life: number) => Math.max(18, life * 0.26);
export const grown = (A: Age, p: Person) => ageOf(A, p) >= grownAt(lifeOf(A, p));

/* ---------- Namen ---------- */

const ROMAN: [number, string][] = [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export const roman = (n: number) => { let out = ''; for (const [v, s] of ROMAN) while (n >= v) { out += s; n -= v; } return out; };
/** Name mit Zählung: „Alrich II.“ */
export const calledOf = (p: Pick<Person, 'name' | 'nr'>) => p.name + (p.nr && p.nr > 1 ? ` ${roman(p.nr)}.` : '');
/** Name mit Zählung und Beinamen */
export const fullName = (p: Person) => calledOf(p) + (p.nick ? ` ${p.nick}` : '');
/** Verweis für das Logbuch. Der Name steht dabei, weil Verstorbene den Stand verlassen. */
export const nameRef = (p: Person) => `{p:${p.id}|${calledOf(p)}}`;
export const by = (p: Pick<Person, 'sex'>, he: string, she: string) => (p.sex ? she : he);

/* ---------- Entstehen ---------- */

const newId = (A: Age) => { const id = A.next ?? 1; A.next = id + 1; return id; };
const mix = (r: Rand, a: number, b: number) => {
  let out = 0;
  // Jede Anlage kommt von einem Elternteil, selten springt sie ein Stück
  for (let i = 0, f = 1; i < 4; i++, f *= 100) { let g = Math.floor((r() < 0.5 ? a : b) / f) % 100; if (r() < 0.12) g = clamp(Math.round(g + (r() - 0.5) * 50), 0, 99); out += g * f; }
  return out;
};
export function addTrait(p: Person, i: number) {
  const x = TRAITS[i];
  if (p.traits.includes(i)) return;
  if (x.not !== undefined && p.traits.includes(x.not)) dropTrait(p, x.not);
  p.traits.push(i);
  p.stats = p.stats.map((v, k) => clamp(v + x.add[k], 0, 1));
}
export function dropTrait(p: Person, i: number) {
  if (!p.traits.includes(i)) return;
  p.traits = p.traits.filter((v) => v !== i);
  p.stats = p.stats.map((v, k) => clamp(v - TRAITS[i].add[k], 0, 1));
}

export interface Seed { folk: number; house: number; sex?: Sex; born: number; at: number; dad?: Person; mom?: Person; name?: string; stats?: number[]; traits?: number }
export function addPerson(A: Age, T: Pick<Teller, 'r'>, o: Seed): Person {
  const { r } = T, k = A.cultures[o.folk], race = A.races[k.race], sex: Sex = o.sex ?? (r() < 0.5 ? 0 : 1), parents = [o.dad, o.mom].filter((x) => !!x);
  const base = o.stats ?? [clamp(0.5 * r() + 0.36 * race.war * r() + 0.1, 0, 1), r(), r(), r(), 0.25 + 0.75 * r()];
  const old = parents.flatMap((x) => [x.dad, x.mom]).filter((x) => x !== undefined);
  const p: Person = {
    id: newId(A), name: o.name ?? givenName(r, k.speech, sex), sex, house: o.house, folk: o.folk, born: o.born, kids: 0, at: o.at, traits: [],
    // Kinder schlagen nach ihren Eltern, aber nur ein wenig
    stats: base.map((v, i) => clamp(v + (parents.length ? 0.3 * (parents.reduce((s, x) => s + x.stats[i], 0) / parents.length - 0.5) : 0), 0, 1)),
    look: parents.length ? mix(r, parents[0].look, parents.at(-1)!.look) : Math.floor(r() * 1e8),
    ...(o.dad ? { dad: o.dad.id } : {}), ...(o.mom ? { mom: o.mom.id } : {}), ...(old.length ? { old } : {}),
  };
  for (const x of parents) x.kids++;
  for (const x of parents) for (const i of x.traits) if (p.traits.length < 2 && r() < 0.22) addTrait(p, i);
  // Kindern sieht man noch nicht alles an
  for (let i = o.traits ?? (r() < 0.5 ? 2 : 1); i > 0; i--) { const x = Math.floor(r() * TRAITS.length); if (x !== TRINK || o.born < A.year) addTrait(p, x); }
  const list = (A.people ??= []), m = roll(A);
  list.push(p); m.set(p.id, p);
  return p;
}
export function addHouse(A: Age, T: Pick<Teller, 'r'>, folk: number, color: string, o: Partial<House> = {}): House {
  const list = (A.houses ??= []), k: Culture = A.cultures[folk];
  let name = o.name ?? houseName(T.r, k.speech);
  for (let i = 0; !o.name && i < 8 && list.some((h) => h.name === name); i++) name = houseName(T.r, k.speech);
  const h: House = { id: list.length, folk, color, since: A.year, fame: 0, ...o, name };
  list.push(h);
  return h;
}

/* ---------- Verwandtschaft ---------- */

const share = (a: (number | undefined)[], b: (number | undefined)[]) => a.some((x) => x !== undefined && b.includes(x));
const parents = (p: Person) => [p.dad, p.mom];
/** Wie `p` mit `to` verwandt ist: 1 Kind, 2 Enkel, 3 Geschwister, 4 Nichte oder Neffe, 5 Elternteil, 6 Onkel oder Tante, 7 Cousine oder Cousin, 0 gar nicht */
export function kin(p: Person, to: Person): number {
  if (parents(p).includes(to.id)) return 1;
  if (p.old?.includes(to.id)) return 2;
  if (share(parents(p), parents(to))) return 3;
  if (share(p.old ?? [], parents(to))) return 4;
  if (parents(to).includes(p.id) || to.old?.includes(p.id)) return 5;
  if (share(parents(p), to.old ?? [])) return 6;
  if (share(p.old ?? [], to.old ?? [])) return 7;
  return 0;
}
const WORDS: [string, string][] = [['', ''], ['Sohn', 'Tochter'], ['Enkel', 'Enkelin'], ['Bruder', 'Schwester'], ['Neffe', 'Nichte'], ['Vater', 'Mutter'], ['Onkel', 'Tante'], ['Cousin', 'Cousine']];
/** „Sohn“, „Nichte“ und so weiter, leer ohne Verwandtschaft */
export const kinWord = (p: Person, to: Person): string => { const k = kin(p, to), up = k === 5 && !parents(to).includes(p.id); return up ? by(p, 'Großvater', 'Großmutter') : WORDS[k][p.sex]; };

/** Erbfolge eines Reichs: wer nach dem Tod von `last` an der Reihe wäre, die Ersten zuerst. */
export function heirs(A: Age, r: Realm, last: Person): Person[] {
  const law = r.law ?? ERSTGEBURT, line = r.line ?? 0, list: { p: Person; k: number }[] = [];
  for (const p of A.people ?? []) if (p.died === undefined && p !== last) { const k = kin(p, last); if (k > 0 || p.house === last.house) list.push({ p, k }); }
  const order = law === AELTESTE ? ({ p, k }: (typeof list)[number]) => (p.house === last.house ? 0 : 4000) + (k ? 0 : 2000) + p.born - A.year + (grown(A, p) ? 0 : 1000)
    : law === WAHL ? ({ p, k }: (typeof list)[number]) => (p.house === last.house ? 0 : 3) + (k ? 0 : 1) + (grown(A, p) ? 0 : 5) - p.stats[KAMPF] * 0.5 - p.stats[KLUG] - p.stats[CHARME] * 0.5
      // Kinder, Enkel, Geschwister, deren Kinder, dann die weitere Verwandtschaft. In jeder Gruppe geht das ältere vor.
      : ({ p, k }: (typeof list)[number]) => [9, 0, 1, 2, 3, 7, 4, 5][k] * 1e5 + (line && p.sex !== line - 1 ? 4e4 : 0) + (p.born - last.born + 5000);
  return list.map((x) => ({ p: x.p, at: order(x) + (x.p.bast ? 5e4 : 0) })).sort((a, b) => a.at - b.at || a.p.id - b.p.id).map((x) => x.p);
}

export { alive };
