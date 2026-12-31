/** Herrscher-Modus, Ablauf: eine Rolle beginnen und ablegen, Karten und Taten auswürfeln, das Jahr der gespielten Person und die Übergabe an die Erben. */
import { ROLEPLAY } from '../features';
import { clamp } from '../vec';
import { AREAS } from './acts';
import { enthrone, mourn } from './dynasty';
import { cardOf, CARDS, stale } from './cards';
import { backing, estateYear, feudal, seal, unseal } from './estate';
import { RANKS, clearFiefs, fiefYear, holdings, rankOf, swear, tidyFiefs } from './fiefs';
import { DEEDS, fill, kidsOf, ready, suitors, wooing } from './deeds';
import { km, type Ground } from './ground';
import { MOST_LUCK, MOST_WILL, PLANS, ask, boni, booksOf, coins, ctx, fame, help, me, myWars, offer, passing, pay, price, readBooks, smooth, toss, waiting, wealthOf, type Books, type Card, type Choice, type Ctx, type Deed, type Play, type Roll, type Scene } from './me';
import { givenName } from './peoples';
import { CHARME, HEROES, KLUG, LEIB, LIST, STATS, TRAITS, addHouse, addPerson, addTrait, ageOf, calledOf, grown, grownAt, heirs, inherits, kin, kinWord, lifeOf, living, mateOf, nameRef, person, rulerOf, score, seatOf, slow, type Person, type Sex } from './persons';
import { tidyProvinces } from './provinces';
import { addRealm, checkRealm, citiesOf, cityOf, handOver, tie } from './politics';
import { addCity, paintOwners, room } from './settle';
import { Teller } from './teller';
import { NO_FOLK, NO_REALM, alive, type Age, type City, type Happening, type Realm } from './types';
import { WORKS } from './works';

/* ---------- Beginnen ---------- */

export interface NewHero { name?: string; sex: Sex; folk: number; /** 0 bis 1 in der Reihenfolge von STATS, noch ohne Wesenszüge */ stats: number[]; traits: number[]; look?: number; house?: string; color: string }
/** Wo eine neue Figur beginnt */
export type Seat = { kind: 'thron' | 'hof'; realm: number } | { kind: 'lehen'; city: number } | { kind: 'stadt'; city: number } | { kind: 'land'; cell: number };
export interface Begin { /** vorhandene Person */ who?: number; hero?: NewHero; seat?: Seat; ease: number }

/** Freie Plätze für eine erste Siedlung, die besten zuerst */
export function freeSites(A: Age, G: Ground, most = 5): number[] {
  const towns = A.cities.filter(alive), list: [number, number][] = [];
  for (const c of G.land) if (A.owner[c] === NO_REALM && G.fertile[c] > 0.2) {
    let d = 900;
    for (const t of towns) { d = Math.min(d, km(G.S, t.cell, c)); if (d < 180) break; }
    if (d >= 180) list.push([(0.3 + G.fertile[c]) * (1 + 0.5 * G.river[c] + 0.4 * G.coast[c]) * (0.6 + d / 900), c]);
  }
  const out: number[] = [];
  for (const [, c] of list.sort((a, b) => b[0] - a[0])) { if (out.length >= most) break; if (out.every((o) => km(G.S, o, c) > 1200)) out.push(c); }
  return out;
}
export interface Start { who: number; title: string; hint: string; /** bekommt zu Beginn diese Stadt als Lehen */ city?: number }
/** Städte, die sich als erstes Lehen eignen: klein, nicht die Hauptstadt und in einem Reich mit Platz für Große */
export const smallTowns = (A: Age): City[] => A.cities.filter((c) => alive(c) && A.realms[c.realm].capital !== c.id && A.realms[c.realm].cities > 3 && feudal(A.realms[c.realm])).sort((a, b) => a.pop + a.rural * 0.1 - b.pop - b.rural * 0.1);
/** Vorschläge, wen man spielen könnte. `turn` blättert weiter. */
export function starts(A: Age, turn = 0): Start[] {
  const P = A.people ?? [], kings = A.realms.filter(alive).map((r) => ({ r, p: rulerOf(A, r)! })).filter(({ r, p }) => living(p) && inherits(r.gov)).sort((a, b) => b.r.pop - a.r.pop), out: Start[] = [];
  const young = (p: Person) => grown(A, p) && ageOf(A, p) < lifeOf(A, p) * 0.5, size = (r: Realm) => (r.cities === 1 ? 'eine Stadt' : `${r.cities} Städte`), good = (p: Person) => { const i = p.stats.slice(0, 4).reduce((b, v, k, l) => (v > l[b] ? k : b), 0); return `${STATS[i]} ${score(p.stats[i])}`; };
  const put = <T>(list: T[], make: (x: T) => Start) => { if (!list.length) return; const s = make(list[turn % list.length]); if (!out.some((o) => o.who === s.who)) out.push(s); };
  put(kings.slice(0, Math.max(3, kings.length >> 3)).filter(({ p }) => young(p)), ({ r, p }) => ({ who: p.id, title: 'Auf einem mächtigen Thron', hint: `${r.name}, ${size(r)}. Viel zu verlieren. ${good(p)}.` }));
  put(kings.filter(({ r, p }) => r.cities <= 3 && young(p)), ({ r, p }) => ({ who: p.id, title: 'Klein, aber eigen', hint: `${r.name}, ${size(r)}. Alles ist noch möglich. ${good(p)}.` }));
  put(kings.filter(({ r, p }) => !grown(A, p) && r.cities > 2), ({ r, p }) => ({ who: p.id, title: 'Ein Kind mit Krone', hint: `${r.name}, ${size(r)}. Erst ${ageOf(A, p)} Jahre alt, noch regiert jemand anderes.` }));
  put(kings.filter(({ r }) => r.cities > 3).flatMap(({ r, p }) => heirs(A, r, p).slice(1, 4).filter((h) => young(h) && !seatOf(A, h) && h.at === r.id).map((h) => ({ r, p, h }))), ({ r, p, h }) => ({ who: h.id, title: 'Nah am Thron', hint: `${kinWord(h, p) || 'Verwandt'} von ${calledOf(p)}, ${r.name}. Es fehlt nicht viel. ${good(h)}.` }));
  const guests = P.filter((p) => living(p) && p.at >= 0 && young(p) && !seatOf(A, p) && A.houses![p.house].low), towns = smallTowns(A);
  put(towns.slice(0, Math.max(6, towns.length >> 2)).flatMap((c) => guests.filter((p) => p.at === c.realm).slice(0, 1).map((p) => ({ c, p }))), ({ c, p }) => ({ who: p.id, city: c.id, title: 'Klein anfangen', hint: `${RANKS[1][p.sex]} von ${c.name}, eine Stadt mit ${Math.round(c.pop).toLocaleString('de-DE')} Einwohnern in ${A.realms[c.realm].name}. Wer weiß, wie weit du kommst. ${good(p)}.` }));
  put(P.filter((p) => living(p) && p.at >= 0 && young(p) && !seatOf(A, p) && !kin(p, rulerOf(A, A.realms[p.at]) ?? p) && A.houses![p.house].low), (p) => ({ who: p.id, title: 'Ohne Thron, mit Plänen', hint: `${p.hero === undefined ? 'Am' : `${HEROES[p.hero][p.sex]} am`} Hof von ${A.realms[p.at].name}. Alles muss erst verdient werden. ${good(p)}.` }));
  return out;
}

export function startPlay(A: Age, G: Ground, o: Begin): Happening[] {
  const T = new Teller(A), p = person(A, o.who) ?? (o.hero ? create(A, G, T, o.hero, o.seat) : undefined);
  if (!living(p)) return [];
  const city = o.seat?.kind === 'lehen' ? A.cities[o.seat.city] : undefined;
  const P: Play = { who: p.id, line: [[p.id, A.year]], will: MOST_WILL, luck: 3, ease: o.ease, council: STATS.map(() => null), cards: [{ id: 'start' }], wait: {}, tax: 0, levy: 0, fronts: {}, goals: [], done: 0, favor: 2, got: 1, news: [] };
  A.play = P;
  if (city && alive(city) && !seatOf(A, p)) { p.at = city.realm; city.lord = p.id; P.books = { ...booksOf(P), purse: 150, rank: 1, towns: [city.id] }; }
  settleIn(A);
  tidy(A, G, T);
  return T.log;
}
export const endPlay = (A: Age) => { unseal(A); delete A.play; clearFiefs(A); };

function create(A: Age, G: Ground, T: Teller, o: NewHero, seat?: Seat): Person | undefined {
  if (!A.cultures[o.folk]) return undefined;
  const h = addHouse(A, T, o.folk, o.color, o.house ? { name: o.house } : {}), race = A.races[A.cultures[o.folk].race];
  const p = addPerson(A, T, { folk: o.folk, house: h.id, sex: o.sex, name: o.name || undefined, born: Math.round(A.year - Math.max(21, race.life * 0.3)), at: -1, stats: o.stats, traits: 0 });
  for (const i of o.traits) if (TRAITS[i]) addTrait(p, i);
  if (o.look !== undefined) p.look = o.look;
  h.first = p.id;
  const say = (r: Realm, text: string) => T.tell('herrscher', cityOf(A, r).cell, 2, text, [r.id]), name = `${nameRef(p)} aus dem Haus {h:${h.id}}`;
  if (seat?.kind === 'thron' && alive(A.realms[seat.realm])) {
    const r = A.realms[seat.realm], last = rulerOf(A, r);
    enthrone(A, T, r, p);
    if (living(last)) last.at = -1;
    say(r, `${name} besteigt den Thron von {r:${r.id}}.${living(last) ? ` ${nameRef(last)} verlässt das Land.` : ''}`);
  } else if (seat?.kind === 'stadt' && alive(A.cities[seat.city])) {
    const c = A.cities[seat.city], from = A.realms[c.realm], n = addRealm(A, T, c, undefined, p), t = tie(A, from.id, n.id);
    handOver(A, c, n.id); n.cities = 1; n.pop = c.pop + c.rural; n.army = 200 + n.pop * 0.012; n.gold = 200 + c.pop * 0.05;
    t.mood = 5; t.touch = A.year; t.truce = A.year + 15;
    checkRealm(A, T, from.id); paintOwners(A, G);
    say(n, `${name} macht {c:${c.id}} unabhängig von {r:${from.id}} und regiert dort als {r:${n.id}}.`);
  } else if (seat?.kind === 'land' && !G.wet[seat.cell]) {
    const cell = seat.cell;
    if (A.folk[cell] === NO_FOLK) { A.folk[cell] = o.folk; A.pop[cell] = Math.max(800, room(A, G, cell, o.folk) * 0.4); }
    const c = addCity(A, G, T, cell, o.folk, 0);
    c.pop = 3000; c.wealth = 1500;
    const n = addRealm(A, T, c, undefined, p);
    c.realm = n.id; c.under = [[A.year, n.id]]; n.gold = 600; n.army = 250; A.dirty = true;
    say(n, `${name} gründet mit einer Handvoll Getreuer {c:${c.id}} und nennt das Land {r:${n.id}}.`);
  } else {
    const r = seat?.kind === 'hof' && A.realms[seat.realm] && alive(A.realms[seat.realm]) ? A.realms[seat.realm] : A.realms.find(alive);
    if (r) { p.at = r.id; h.low = true; }
  }
  return p;
}

/* ---------- Karten und Taten ---------- */

/** Reicht der Schatz? */
export const affords = (x: Ctx, cost: number | undefined) => !cost || wealthOf(x) >= price(x, cost);
/** Wie eine Auswahl ausfallen würde: alle Zuschläge für den Wurf */
export const chance = (x: Ctx, c: Pick<Choice, 'stat' | 'plus'>) => (c.stat === undefined ? [] : boni(x, c.stat, c.plus));
export const sceneOf = (x: Ctx, c: Card): Scene => cardOf(c.id)!.scene(x, c);

/** Wählt auf der ersten Karte. */
export function choose(A: Age, G: Ground, pick: number): Happening[] {
  const x = ctx(A, G), c = x?.P.cards[0];
  if (!x || !c || x.P.open) return [];
  const s = sceneOf(x, c), o = s.choices[pick];
  if (!o || o.off || !affords(x, o.cost)) return [];
  x.P.last = undefined;
  if (o.cost) pay(x, o.cost);
  return risk(x, s.title, o, { pick });
}
export function act(A: Age, G: Ground, deed: Deed): Happening[] {
  const x = ctx(A, G), def = DEEDS.find((d) => d.id === deed.id);
  if (!x || !def || waiting(A) || !def.fits(x) || def.off?.(x) || x.P.will < def.will) return [];
  const d = fill(x, def, deed);
  if (!ready(def, d)) return [];
  const o = def.plan(x, d);
  if (o.off || !affords(x, o.cost)) return [];
  x.P.last = undefined;
  x.P.will -= def.will;
  if (o.cost) pay(x, o.cost);
  return risk(x, def.name, o, { deed: d });
}
type Way = { pick?: number; deed?: Deed };
/** Würfelt, wenn nötig. Misslingt es, darf Glück noch eingreifen, bevor es zählt. */
function risk(x: Ctx, title: string, o: Omit<Choice, 'text'>, way: Way): Happening[] {
  if (o.stat === undefined) return finish(x, title, o, way);
  const roll = toss(x.T, boni(x, o.stat, o.plus), o.dc ?? 10);
  if (!roll.ok && x.P.luck > 0) { x.P.open = { ...way, roll }; return x.T.log; }
  return finish(x, title, o, way, roll);
}
/** Nimmt einen misslungenen Wurf hin oder setzt einen Punkt Glück und würfelt neu. */
export function settle(A: Age, G: Ground, again: boolean): Happening[] {
  const x = ctx(A, G), open = x?.P.open;
  if (!x || !open) return [];
  const def = DEEDS.find((d) => d.id === open.deed?.id), card = x.P.cards[0];
  // Von Hand kann inzwischen alles anders sein
  const still = open.deed ? !!def && def.fits(x) && same(open.deed, fill(x, def, open.deed)) : !!card && open.pick !== undefined;
  x.P.open = undefined;
  if (!still) return [];
  const s = open.deed ? undefined : sceneOf(x, card), o = s ? s.choices[open.pick!] : def!.plan(x, open.deed!), title = s ? s.title : def!.name;
  if (!o) return [];
  if (!again || x.P.luck < 1) return finish(x, title, o, open, open.roll);
  x.P.luck--;
  const roll = toss(x.T, open.roll.plus, open.roll.dc);
  if (!roll.ok && x.P.luck > 0) { x.P.open = { ...open, roll }; return x.T.log; }
  return finish(x, title, o, open, roll);
}
const same = (a: Deed, b: Deed) => (['who', 'who2', 'realm', 'city', 'war', 'n'] as const).every((k) => a[k] === b[k]);
function finish(x: Ctx, title: string, o: Omit<Choice, 'text'>, way: Way, roll?: Roll): Happening[] {
  if (way.pick !== undefined) x.P.cards.shift();
  const text = o.go(roll?.ok ?? true, roll?.die ?? 10);
  // Eine Karte ohne Folgen braucht auch kein Ergebnis
  x.P.last = text ? { title, text, year: x.A.year, ...(roll ? { roll } : {}) } : undefined;
  tidy(x.A, x.G, x.T);
  const y = waiting(x.A) ? undefined : ctx(x.A, x.G, x.T);
  if (y && !booksOf(y.P).sworn) { swear(y); tidy(x.A, x.G, x.T); }
  return x.T.log;
}
/** Das gelesene Ergebnis verschwindet. */
export const read = (A: Age) => { if (A.play) A.play.last = undefined; };

/** Besetzt einen Platz im Rat, `null` räumt ihn. Wer schon einen anderen hat, wechselt. */
export function appoint(A: Age, post: number, id: number | null) { const P = A.play; if (P) P.council = P.council.map((v, i) => (i === post ? id : v === id ? null : v)); }
export const command = (A: Age, war: number, plan: number) => { if (A.play && PLANS[plan]) (A.play.fronts[war] ??= { plan, hit: 1, hold: 1 }).plan = plan; };
/** Schnelle Wahl: dieselbe Steuer für alle Stände und die Größe des Heers. Ohne Angabe bleibt es, wie es ist. */
export function rule(A: Age, tax?: number, levy?: number) {
  const P = A.play;
  if (!P) return;
  if (tax !== undefined) { booksOf(P).tax = booksOf(P).tax.map(() => 2 + tax); P.tax = tax; }
  if (levy !== undefined) P.levy = levy;
}
/** Die Steuer, die für alle Stände gleich gilt, sonst nichts */
export const evenTax = (P: Play): number | undefined => { const t = booksOf(P).tax.slice(0, 5); return t.every((v) => v === t[0]) && t[0] > 0 && t[0] < 4 ? t[0] - 2 : undefined; };

/* ---------- Ziele ---------- */

export interface Goal { id: string; /** was zu tun ist, mit der Marke */ text(n: number): string; /** Marke für ein neues Ziel, ohne Wert passt es gerade nicht */ aim(x: Ctx): number | undefined; now(x: Ctx): number }
const housePride = (x: Ctx) => x.A.houses?.[x.m.house]?.fame ?? 0;
const wins = (x: Ctx) => x.A.wars.filter((w) => w.end !== undefined && x.P.line.some(([, from]) => w.end! >= from) && ((w.sides[0][0] === x.R?.id && w.score >= 1) || (w.sides[1][0] === x.R?.id && w.score <= -1))).length;
/** Kürzel stehen in Weltdateien. */
export const GOALS: Goal[] = [
  { id: 'rang', text: (n) => `Steige auf und werde ${RANKS[Math.min(3, n)].join(' oder ')}`, aim: (x) => { const n = rankOf(x.A, x.m.id); return x.R || !x.H || n > 2 ? undefined : n + 1; }, now: (x) => (x.R ? 4 : rankOf(x.A, x.m.id)) },
  { id: 'thron', text: () => 'Erringe einen eigenen Thron', aim: (x) => (x.R ? undefined : 1), now: (x) => (x.R ? 1 : 0) },
  { id: 'staedte', text: (n) => `Herrsche über ${n} Städte`, aim: (x) => (x.R ? Math.max(x.R.cities + 2, Math.ceil(x.R.cities * 1.35)) : undefined), now: (x) => x.R?.cities ?? 0 },
  { id: 'ruhm', text: (n) => `Bringe dein Haus auf ${n} Ansehen`, aim: (x) => Math.ceil((housePride(x) + 12) / 5) * 5, now: housePride },
  { id: 'hochzeit', text: () => 'Finde jemanden zum Heiraten', aim: (x) => (mateOf(x.A, x.m) || !grown(x.A, x.m) || ageOf(x.A, x.m) > lifeOf(x.A, x.m) * 0.55 ? undefined : 1), now: (x) => (mateOf(x.A, x.m) ? 1 : 0) },
  { id: 'kinder', text: (n) => `Ziehe ${n} Kinder groß`, aim: (x) => (mateOf(x.A, x.m) && ageOf(x.A, x.m) < lifeOf(x.A, x.m) * 0.5 ? kidsOf(x).filter((k) => grown(x.A, k)).length + 2 : undefined), now: (x) => kidsOf(x).filter((k) => grown(x.A, k)).length },
  { id: 'kindthron', text: () => 'Bringe ein Kind auf einen fremden Thron, durch Hochzeit oder Erbe', aim: (x) => (kidsOf(x).length && !throned(x) ? 1 : undefined), now: throned },
  { id: 'bund', text: (n) => `Habe ${n === 1 ? 'einen Verbündeten' : `${n} Verbündete zugleich`}`, aim: (x) => (x.R ? pacts(x) + 1 : undefined), now: pacts },
  { id: 'schatz', text: (n) => `Lege ${coins(n)} zurück`, aim: (x) => (x.R ? smooth(Math.max(price(x, 10), Math.max(0, x.R.gold) * 1.6)) : undefined), now: (x) => Math.max(0, Math.round(x.R?.gold ?? 0)) },
  { id: 'wunder', text: () => 'Errichte ein Wunderwerk', aim: (x) => (x.R && x.R.cities > 2 && x.own.length > works(x) ? works(x) + 1 : undefined), now: works },
  { id: 'kaiser', text: () => 'Lass dich zum Kaiser krönen, mit 16 Städten und viel Land', aim: (x) => (x.R && x.R.gov === 2 && x.R.cities > 7 ? 1 : undefined), now: (x) => (x.R?.gov === 4 ? 1 : 0) },
  { id: 'sieg', text: () => 'Gewinne einen Krieg', aim: (x) => (x.R ? wins(x) + 1 : undefined), now: wins },
  { id: 'gunst', text: (n) => `Gewinne ${n} Gunst am Hof`, aim: (x) => (x.R || !x.H || x.P.favor > 6 ? undefined : 8), now: (x) => Math.floor(x.P.favor) },
  { id: 'bauwerke', text: (n) => `Lass ${n} Bauten fertigstellen`, aim: (x) => (x.land ? booksOf(x.P).built + 5 : undefined), now: (x) => booksOf(x.P).built },
  { id: 'rueckhalt', text: (n) => `Bringe deinen Rückhalt auf ${n}`, aim: (x) => (x.land ? Math.min(85, Math.ceil((backing(x) + 9) / 5) * 5) : undefined), now: (x) => Math.floor(backing(x)) },
  { id: 'reform', text: () => 'Setze ein neues Gesetz durch', aim: (x) => (x.R ? booksOf(x.P).passed + 1 : undefined), now: (x) => booksOf(x.P).passed },
  { id: 'haushalt', text: (n) => `Nimm in einem Jahr ${coins(n)} mehr ein, als du ausgibst`, aim: (x) => (x.land ? smooth(Math.max(price(x, 0.8), surplus(x) * 1.3)) : undefined), now: surplus },
  { id: 'alter', text: (n) => `Werde ${n} Jahre alt`, aim: (x) => (ageOf(x.A, x.m) > lifeOf(x.A, x.m) * 0.55 ? Math.round(Math.max(ageOf(x.A, x.m) + lifeOf(x.A, x.m) * 0.12, lifeOf(x.A, x.m) * 0.95)) : undefined), now: (x) => ageOf(x.A, x.m) },
];
function surplus(x: Ctx): number { const l = booksOf(x.P).log.at(-1); return l && l[0] >= x.A.year - 1 ? Math.max(0, l[1] - l[2]) : 0; }
function throned(x: Ctx): number { return kidsOf(x).some((k) => { const s = seatOf(x.A, k), m = mateOf(x.A, k); return (s && s !== x.R) || (m && seatOf(x.A, m) && seatOf(x.A, m) !== x.R); }) ? 1 : 0; }
function pacts(x: Ctx): number { return x.R ? Object.entries(x.A.ties).filter(([k, t]) => t.pact === 'bund' && k.split('-').map(Number).includes(x.R!.id) && k.split('-').every((id) => alive(x.A.realms[+id]))).length : 0; }
function works(x: Ctx): number { return (x.R ? citiesOf(x.A, x.R.id) : x.own).filter((c) => c.wonder).length; }
export const goalOf = (id: string) => GOALS.find((g) => g.id === id);
/** Erreichte Ziele belohnen, unmögliche tauschen, immer drei offen halten */
function aims(x: Ctx) {
  const { P, T } = x;
  P.goals = P.goals.filter(([id, n]) => {
    const g = goalOf(id);
    if (!g) return false;
    if (g.now(x) >= n) { P.done++; P.luck = Math.min(MOST_LUCK, P.luck + 1); fame(x, 3); P.news.push([`Ziel erreicht: ${g.text(n)}. Das bringt dir einen Punkt Glück und Ansehen.`]); return false; }
    if (!x.land && ['bauwerke', 'rueckhalt', 'haushalt'].includes(id)) return false;
    return x.R ? id !== 'gunst' && id !== 'thron' && id !== 'rang' : id !== 'reform' && id !== 'bund' && id !== 'schatz' && id !== 'staedte' && id !== 'wunder' && id !== 'kaiser' && id !== 'sieg';
  });
  while (P.goals.length < 3) {
    const free = GOALS.filter((g) => !P.goals.some(([id]) => id === g.id)).map((g) => [g, g.aim(x)] as const).filter((l): l is readonly [Goal, number] => l[1] !== undefined && l[0].now(x) < l[1]);
    if (!free.length) return;
    const [g, n] = free[0][0].id === 'thron' || free[0][0].id === 'rang' ? free[0] : T.pick([...free]);
    P.goals.push([g.id, n]);
  }
}

/* ---------- Jahr und Übergabe ---------- */

/** Merkt sich den Thron, auf dem die gespielte Person sitzt. */
function settleIn(A: Age) { const P = A.play!, p = me(A), r = p && seatOf(A, p); P.seat = r?.id; P.got = r ? Math.max(1, r.cities) : 1; }
/** Freie Plätze im Rat besetzt der Hof mit den besten Leuten, die noch nichts zu tun haben. */
function council(x: Ctx) {
  const { A, P, R, m, land } = x, king = R || !land ? undefined : rulerOf(A, land), here = (id: number | null) => { const p = person(A, id ?? undefined); return living(p) && p.at === land?.id && p !== m && !seatOf(A, p); };
  P.council = P.council.map((id) => (here(id) ? id : null));
  if (!land) return;
  // An einem fremden Hof stehen nur eigene Leute und kleine Häuser zur Wahl
  const free = (A.people ?? []).filter((p) => here(p.id) && grown(A, p) && !P.council.includes(p.id) && (!king || p.house === m.house || (p.id !== king.mate && p.house !== king.house && !holdings(A, p.id).length)));
  P.council.forEach((id, i) => { if (id !== null || !free.length) return; const best = free.reduce((a, b) => (b.stats[i === LEIB ? KLUG : i] > a.stats[i === LEIB ? KLUG : i] ? b : a)); if (help(best, i) > 0) { P.council[i] = best.id; free.splice(free.indexOf(best), 1); } });
}
/** Wer nach dem Tod weiterspielt: wer den Thron erbt, dann Kinder, Enkel, Geschwister, das übrige Haus und zuletzt der Witwer oder die Witwe */
function nextInLine(A: Age, dead: Person): Person[] {
  const P = A.play!, throne = P.seat === undefined || !alive(A.realms[P.seat]) ? undefined : rulerOf(A, A.realms[P.seat]), near = (p: Person) => kin(p, dead) || (p.house === dead.house ? 8 : p.id === dead.mate ? 9 : 0);
  return (A.people ?? []).filter((p) => living(p) && p !== dead && near(p)).sort((a, b) => Number(b === throne) - Number(a === throne) || near(a) - near(b) || Number(!!a.bast) - Number(!!b.bast) || a.born - b.born).slice(0, 5);
}
/** Übergibt das Spiel an jemand anderen aus der Familie. */
export function become(A: Age, p: Person) {
  const P = A.play!, last = P.line.at(-1)!, before = P.seat;
  if (last[0] !== p.id) { last[2] ??= A.year; P.line.push([p.id, A.year]); }
  // Das Lehen geht mit dem Haus weiter
  const land = P.who === p.id ? [] : holdings(A, P.who);
  if (land.length && !seatOf(A, p)) { p.at = land[0].realm; const k = mateOf(A, p); if (k && !seatOf(A, k)) k.at = p.at; }
  for (const c of land) if (c.realm === p.at) c.lord = p.id; else delete c.lord;
  P.who = p.id; P.plot = P.hurt = P.open = undefined; P.favor = 2; P.will = Math.max(P.will, 2); P.luck = Math.min(MOST_LUCK, P.luck + 1);
  const B = booksOf(P);
  // Wer nachfolgt, muss sich Vertrauen erst selbst verdienen
  for (const k of Object.keys(B.bonds)) B.bonds[k] = 50 + (B.bonds[k] - 50) * 0.5;
  delete B.bonds[p.id]; delete B.post; if (P.seat !== seatOf(A, p)?.id) unseal(A); B.mood = B.mood.map((v) => 50 + (v - 50) * 0.75);
  settleIn(A);
  P.cards = P.cards.filter((c) => c.id === 'erbe' || c.id === 'streit' || (P.seat !== undefined && P.seat === before && (c.realm !== undefined || c.war !== undefined)));
}
/** Nach Karten, Taten, Eingriffen von Hand und jedem Jahr: Ist jemand gestorben, wechselte ein Thron, passt noch alles zusammen? */
export function tidy(A: Age, G: Ground, T: Teller) {
  const P = A.play;
  if (!P || P.over) return;
  P.luck = Math.min(MOST_LUCK, P.luck);
  mourn(A, G, T);
  const dead = me(A);
  if (!dead || dead.died !== undefined) {
    const list = dead ? nextInLine(A, dead) : [], seat = P.seat === undefined ? undefined : A.realms[P.seat], since = P.line.at(-1)![1], old = dead ? ageOf(A, dead) : 0;
    const words = [dead ? `${nameRef(dead)} ${passing(dead.end, old)}${seat ? `, ${A.year - since < 2 ? 'nach nur kurzer Zeit' : `nach ${A.year - since} Jahren`} an der Spitze von {r:${seat.id}}` : ''}.` : 'Du bist nicht mehr am Leben.'];
    if (!list.length) { P.line.at(-1)![2] ??= A.year; P.over = true; unseal(A); clearFiefs(A); P.cards = []; P.open = P.plot = undefined; P.last = { title: 'Das Ende deines Hauses', text: `${words[0]} Aus der Familie lebt niemand mehr. Eure Geschichte aber bleibt im Logbuch.`, year: A.year }; return; }
    become(A, list[0]);
    ask(A, { id: 'erbe', who: list[0].id, ids: list.map((p) => p.id), words }, true);
  }
  const x = ctx(A, G, T)!, now = x.R?.id;
  if (now !== P.seat) {
    const lost = P.seat, B = booksOf(P);
    unseal(A);
    if (now !== undefined) { x.R!.gold += Math.max(0, B.purse); x.R!.army += B.guard; B.purse = B.guard = 0; } else { const old = A.realms[lost!], take = clamp((old?.gold ?? 0) * 0.1, 60, 5000); if (old && old.gold > take) old.gold -= take; B.purse = take; B.debt = 0; }
    // Neues Land, neue Leute: Was sie von dir halten, muss sich erst zeigen
    B.mood = B.mood.map((v) => 50 + (v - 50) * 0.3); B.bill = undefined; B.sworn = false; B.rank = now === undefined ? 0 : 4; B.towns = [];
    P.cards = P.cards.filter((c) => c.id === 'erbe' || c.id === 'start');
    settleIn(A);
    P.favor = 2;
    if (now !== undefined) ask(A, { id: 'krone', realm: now }); else if (lost !== undefined) ask(A, { id: 'sturz', realm: lost });
  }
  // Wechselte eben eine Stadt das Reich, gehört sie nicht mehr zu ihrer alten Provinz. Davon hängen auch Ränge ab.
  tidyProvinces(A);
  tidyFiefs(x);
  seal(x);
  council(x);
  aims(x);
  P.cards = P.cards.filter((c) => !stale(x, c));
  if (P.open?.pick !== undefined && !P.cards.length) P.open = undefined;
}

/** Ein Jahr im Leben der gespielten Person. Läuft zuletzt, wenn alles andere geschehen ist. */
export function playYear(A: Age, G: Ground, T: Teller) {
  const P = A.play;
  if (!P || P.over) return;
  const cards = P.cards.length;
  tidy(A, G, T);
  const x = ctx(A, G, T);
  if (!x) return;
  const { m, R } = x, r = T.r;
  fiefYear(x);
  estateYear(x);
  P.will = Math.min(MOST_WILL, P.will + 2);
  for (const [k, y] of Object.entries(P.wait)) if (y <= A.year) delete P.wait[k];
  for (const id of Object.keys(P.fronts)) if (A.wars[+id]?.end !== undefined || !myWars(A, R).some((w) => w.id === +id)) delete P.fronts[id];
  // Was in der Familie geschah
  const mate = person(A, m.mate);
  if (mate?.died === A.year) ask(A, { id: 'witwe', who: mate.id, words: [`${nameRef(mate)} ${passing(mate.end, ageOf(A, mate))}.`] });
  for (const k of kidsOf(x)) {
    if (k.born === A.year && !k.bast) { const names = [...new Set([k.name, ...[0, 1, 2].map(() => givenName(r, A.cultures[k.folk].speech, k.sex)), ...(k.sex === m.sex ? [m.name] : [])])]; ask(A, { id: 'geburt', who: k.id, words: names.slice(0, 4) }); }
    else if (grown(A, k) && ageOf(A, k) - 1 < grownAt(lifeOf(A, k)) && !seatOf(A, k)) ask(A, { id: 'volljaehrig', who: k.id });
  }
  scheme(x);
  // Freier klopfen an
  if (r() < 0.14 / slow(A, m) ** 0.5) {
    const free = (A.people ?? []).filter((p) => living(p) && grown(A, p) && !mateOf(A, p) && !seatOf(A, p) && (p === m || p.dad === m.id || p.mom === m.id) && ageOf(A, p) < lifeOf(A, p) * 0.5), p = free.length ? T.pick(free) : R && !mateOf(A, m) && grown(A, m) ? m : undefined, l = p ? suitors(x, p).filter((q) => q.sex !== p.sex && wooing(x, p, q) <= 13) : [];
    if (p && l.length) offer(A, 'werben', 2, { who: p.id, who2: T.pick(l.slice(0, 8)).id });
  }
  // Höchstens eine zufällige Karte, und nur wenn sonst nichts ansteht
  if (P.cards.length <= cards && !P.cards.length && r() < 0.6 / slow(A, m) ** 0.3) draw(x);
}
function draw(x: Ctx) {
  const list = CARDS.flatMap((d) => { if (!d.find || (x.P.wait[d.id] ?? 0) > x.A.year) return []; const f = d.find(x); return f ? [{ d, f }] : []; });
  let at = x.T.r() * list.reduce((s, { f }) => s + f.w, 0);
  for (const { d, f } of list) {
    at -= f.w;
    if (at > 0) continue;
    const { w: _, ...about } = f;
    x.P.wait[d.id] = x.A.year + Math.round((d.gap ?? 8) * slow(x.A, x.m) ** 0.5);
    ask(x.A, { id: d.id, ...about });
    return;
  }
}
/** Ein heimliches Vorhaben reift, oder jemand redet. */
function scheme(x: Ctx) {
  const { A, P, T } = x, plot = P.plot;
  if (!plot) return;
  const victim = person(A, plot.who), town = plot.city === undefined ? undefined : A.cities[plot.city];
  if (plot.id === 'aufstand' ? !town || !alive(town) || town.realm === x.R?.id : !living(victim) || (plot.id === 'umsturz' && (!x.H || !!x.R || rulerOf(A, x.H) !== victim))) { P.plot = undefined; P.news.push(['Dein heimliches Vorhaben hat sich erledigt.']); return; }
  const roll = toss(T, boni(x, plot.id === 'aufstand' ? CHARME : LIST), plot.id === 'umsturz' ? 12 : 10);
  if (roll.ok && plot.step < 4) { plot.step = Math.min(4, plot.step + (roll.die === 20 ? 2 : 1)); if (town) town.unrest = Math.min(1.3, town.unrest + 0.08); P.news.push(['Deine heimlichen Vorbereitungen kommen voran.', roll]); if (plot.step === 4) ask(A, { id: 'bereit' }); }
  else if (!roll.ok && roll.die < 9) { plot.seen += roll.die === 1 ? 2 : 1; P.news.push(['Jemand stellt Fragen. Der Verdacht wächst.', roll]); if (plot.seen >= 3) ask(A, { id: 'entdeckt', who: victim?.id }); }
}
/** Räumt die Meldungen des Vorjahrs weg, bevor ein neues beginnt. */
export const fresh = (A: Age) => { const P = A.play; if (P && !P.over) { P.news = []; P.last = undefined; } };

/** Stände aus einer Datei: Eine unbrauchbare Rolle fällt weg, der Rest der Welt bleibt. */
export function readPlay(A: Age, on = ROLEPLAY) {
  const slept = A.play ? undefined : A.idle;
  delete A.idle;
  if (slept) { const { fiefs: _, ...role } = slept; A.play = role; }
  const P = A.play as Partial<Play> | undefined;
  if (!P) return;
  const lists = [P.line, P.council, P.cards, P.goals].every(Array.isArray), numbers = [P.who, P.will, P.luck, P.ease, P.tax, P.levy, P.done, P.favor, P.got].every((v) => typeof v === 'number' && Number.isFinite(v));
  if (!lists || !numbers || !P.wait || !P.fronts || (!P.over && !slept && !living(person(A, P.who)))) { delete A.play; return; }
  P.news = Array.isArray(P.news) ? P.news : [];
  P.council = STATS.map((_, i) => P.council![i] ?? null);
  readBooks(A, P as Play);
  const B = P.books as Books | undefined;
  if (B) { B.queue = B.queue.filter((q) => WORKS[q.k]); if (B.bill && !AREAS[B.bill.area]?.acts[B.bill.to]) delete B.bill; }
  if (slept) wake(A, slept.fiefs, on);
  if (!on) rest(A);
}
/** Legt die Rolle still: Schatz und Städte gehören wieder ganz dem Reich, und die Welt entscheidet selbst. */
export function rest(A: Age) {
  if (!A.play) return;
  unseal(A);
  A.idle = { ...A.play, fiefs: A.cities.flatMap((c): [number, number, number][] => (c.lord === undefined ? [] : [[c.id, c.lord, c.realm]])) };
  delete A.play;
  clearFiefs(A);
}
/** Holt eine ruhende Rolle zurück. Ist inzwischen jemand gestorben, geht es mit den Erben weiter. Den Rest ordnet `tidy` im nächsten Jahr. */
function wake(A: Age, fiefs: unknown, on: boolean) {
  const P = A.play!;
  for (const f of Array.isArray(fiefs) ? fiefs : []) { const c = A.cities[f?.[0]]; if (c && alive(c) && c.realm === f[2] && (f[1] === P.who || living(person(A, f[1])))) c.lord = f[1]; }
  if (!on || P.over || living(person(A, P.who))) return;
  const old = person(A, P.who), next = old && nextInLine(A, old)[0];
  P.cards = []; P.open = P.plot = undefined;
  if (next) become(A, next); else { P.line.at(-1)![2] ??= A.year; P.over = true; clearFiefs(A); }
}
