/** Herrscherhäuser: Geburten, Hochzeiten, Erbfolge, Intrigen und große Leute, ein Jahr je Schritt. */
import type { Runs } from '../powers';
import { runs } from '../powers';
import { clamp } from '../vec';
import { km, type Ground } from './ground';
import { ask, inField, isMe, me, mine, played } from './me';
import { absorb, addRealm, citiesOf, cityOf, grip, passOn, MERCHANT, realmColor, revolt, setGov, tie, warOf } from './politics';
import { BAUMEISTER, CHARME, DICHTER, EHRGEIZ, ENTDECKER, ERSTGEBURT, FELDHERR, FROMM, GELEHRT, GENUEGSAM, GIERIG, GRAUSAM, GROSSZUEGIG, GUETIG, HEROES, KAMPF, KLUG, KRANK, LEIB, LIST, MISSTRAUISCH, MUTIG, SCHOEN, TEILUNG, TOETER, addHouse, addPerson, ageOf, by, calledOf, grown, grownAt, heirs, inherits, kin, kinWord, lifeOf, living, mateOf, nameRef, person, rulerOf, seatOf, slow, type House, type Person } from './persons';
import { BUCH, WAFFE, forge } from './relics';
import { paintOwners } from './settle';
import { Teller } from './teller';
import { alive, tieKey, type Age, type City, type Realm, type Tie } from './types';

const housesOf = (A: Age): House[] => (A.houses ??= []);
const peopleOf = (A: Age): Person[] => (A.people ??= []);
export const hisHer = (p: Person) => by(p, 'sein', 'ihr');

/* ---------- Thron und Tod ---------- */

/** Überträgt Name und Werte der Person ins Amt. Für ein Kind zählt, was der Regent kann. */
export function view(A: Age, r: Realm) {
  const p = rulerOf(A, r);
  if (!p) return;
  const g = grown(A, p) ? undefined : person(A, r.ruler.regent), who = living(g) ? g : p, k = who === p ? 1 : 0.8;
  r.ruler = { ...r.ruler, name: calledOf(p), house: housesOf(A)[p.house].name, born: p.born, war: who.stats[KAMPF] * k, wise: who.stats[KLUG] * k };
}
function closeSeat(A: Age, p: Person) { const s = p.sits?.at(-1); if (s && s[2] === undefined) s[2] = p.died ?? A.year; }

/** Ein kleines Adelshaus dieses Volks, höchstens einige wenige je Volk */
export function gentry(A: Age, T: Teller, folk: number): House {
  const low = housesOf(A).filter((x) => x.low && x.folk === folk);
  if (low.length >= 6 || (low.length > 1 && T.r() < 0.55)) return T.pick(low);
  return addHouse(A, T, folk, realmColor(housesOf(A).length * 3 + 7), { low: true });
}
/** Erwachsene Person aus einem kleinen Haus */
export function noble(A: Age, T: Teller, folk: number, at: number, sex?: 0 | 1, share = 0.3 + 0.2 * T.r()): Person {
  const life = A.races[A.cultures[folk].race].life;
  return addPerson(A, T, { folk, house: gentry(A, T, folk).id, sex, born: Math.round(A.year - Math.max(grownAt(life) + 1, life * share)), at });
}

function nextRegent(A: Age, T: Teller, r: Realm, child: Person): Person {
  const old = (p: Person | undefined): p is Person => living(p) && p !== child && grown(A, p) && !seatOf(A, p), court = peopleOf(A).filter((p) => p.at === r.id && old(p));
  const own = [person(A, child.mom), person(A, child.dad)].find(old) ?? court.filter((p) => kin(p, child)).sort((a, b) => kin(a, child) - kin(b, child))[0];
  return own ?? noble(A, T, r.culture, r.id, undefined, 0.6);
}

/** Setzt jemanden auf den Thron. Ehepartner und unverheiratete Kinder ziehen mit an den Hof. */
export function enthrone(A: Age, T: Teller, r: Realm, p: Person) {
  const last = rulerOf(A, r), from = p.at, was = seatOf(A, p);
  if (last && last !== p) closeSeat(A, last);
  if (was && was !== r) closeSeat(A, p);
  if (was !== r) (p.sits ??= []).push([r.id, A.year]);
  const h = housesOf(A)[p.house];
  delete h.low; delete h.gone;
  h.first ??= p.id;
  for (const x of peopleOf(A)) if (living(x) && x !== p && x.at === from && from !== r.id && !seatOf(A, x) && (x.id === p.mate || ((x.dad === p.id || x.mom === p.id) && !mateOf(A, x)))) x.at = r.id;
  p.at = r.id;
  const names = (r.names ??= {}), n = (names[p.name] = (names[p.name] ?? 0) + 1);
  if (n > 1) p.nr = n; else delete p.nr;
  r.ruler = { name: '', house: '', born: p.born, since: A.year, war: 0, wise: 0, id: p.id, got: Math.max(1, citiesOf(A, r.id).length) };
  if (!grown(A, p)) r.ruler.regent = nextRegent(A, T, r, p).id;
  view(A, r);
}

/** Wer kurz lebt, ist im Verhältnis später erwachsen und bekommt seine Kinder dafür schneller hintereinander. */
const spring = (life: number) => (0.4 * life) / Math.max(2, 0.66 * life - grownAt(life));
/** Ein Herrscher im besten Alter hat meist schon Familie. */
export function household(A: Age, T: Teller, p: Person) {
  const { r } = T, L = lifeOf(A, p);
  if (mateOf(A, p) || ageOf(A, p) < grownAt(L) + L * 0.05 || r() < 0.12) return;
  const m = noble(A, T, p.folk, p.at, p.sex ? 0 : 1, clamp(ageOf(A, p) / L + (r() - 0.5) * 0.14, grownAt(L) / L + 0.02, 0.9)), woman = p.sex ? p : m, s = slow(A, p);
  const first = Math.max(woman.born, (p.sex ? m : p).born) + grownAt(L) + 1 + r() * 4 * s, last = Math.min(A.year, woman.born + L * 0.64);
  p.mate = m.id; m.mate = p.id; p.wed = m.wed = Math.round(first - 1);
  for (let y = first; y < last && p.kids < 6; y += (2.5 + 7 * r()) * s) if (r() < 0.8) addPerson(A, T, { folk: p.folk, house: p.house, born: Math.round(y), at: p.at, dad: p.sex ? m : p, mom: woman });
}
/** Ein neues Haus nimmt den Thron. */
export function found(A: Age, T: Teller, r: Realm, lead?: Person): Person {
  let p = lead;
  if (!p) {
    const L = A.races[A.cultures[r.culture].race].life, rise = T.r() < 0.35;
    const h = rise ? gentry(A, T, r.culture) : addHouse(A, T, r.culture, realmColor(housesOf(A).length * 3 + 7));
    p = addPerson(A, T, { folk: r.culture, house: h.id, born: Math.round(A.year - Math.max(grownAt(L) + 2, L * (0.3 + 0.2 * T.r()))), at: r.id });
  }
  enthrone(A, T, r, p);
  if (inherits(r.gov) && !lead) household(A, T, p);
  return p;
}
/** Alte Weltdateien kennen nur Namen von Herrschern. Hier bekommen sie Person und Familie. */
export function ensure(A: Age) {
  if (!A.realms.some((r) => alive(r) && !living(rulerOf(A, r)))) return;
  const T = new Teller(A);
  for (const r of A.realms) {
    if (!alive(r) || living(rulerOf(A, r))) continue;
    if (r.ruler.id !== undefined) { crownNext(A, undefined, T, r); continue; }
    const { name, house, born, since, war, wise } = r.ruler, h = housesOf(A).find((x) => x.name === house && x.folk === r.culture) ?? addHouse(A, T, r.culture, r.color, { name: house, since });
    const p = addPerson(A, T, { folk: r.culture, house: h.id, name, born, at: r.id, stats: [war, wise, T.r(), T.r(), 0.4 + 0.6 * T.r()], traits: 0 });
    enthrone(A, T, r, p);
    r.ruler.since = p.sits![0][1] = since;
    if (inherits(r.gov)) household(A, T, p);
  }
}

export function kill(A: Age, p: Person, end: string) {
  if (p.died !== undefined) return;
  p.died = A.year; p.end = end;
  closeSeat(A, p);
}
/** Räumt die Toten aus dem Stand, sie gehören danach zur Geschichte (`Story.dead`). Wessen Rolle ruht, der bleibt, sonst fände sie ihre Erben nicht. */
export function bury(A: Age): Person[] {
  const dead = (A.people ?? []).filter((p) => p.died !== undefined && p.id !== A.idle?.who && !A.realms.some((r) => alive(r) && r.ruler.id === p.id));
  if (dead.length) { const gone = new Set(dead); A.people = A.people!.filter((p) => !gone.has(p)); }
  // Bei Toten genügen gerundete Werte
  for (const p of dead) p.stats = p.stats.map((v) => +v.toFixed(2));
  return dead;
}

const NICKS: Record<string, [string, string]> = {
  gross: ['der Große', 'die Große'], eroberer: ['der Eroberer', 'die Eroberin'], pech: ['der Unglückliche', 'die Unglückliche'], weise: ['der Weise', 'die Weise'], narr: ['der Törichte', 'die Törichte'],
  grausam: ['der Grausame', 'die Grausame'], guetig: ['der Gütige', 'die Gütige'], alt: ['der Alte', 'die Alte'], tapfer: ['der Tapfere', 'die Tapfere'], schoen: ['der Schöne', 'die Schöne'], fromm: ['der Fromme', 'die Fromme'],
  krank: ['der Bleiche', 'die Bleiche'], geizig: ['der Habgierige', 'die Habgierige'], frei: ['der Freigebige', 'die Freigebige'], kurz: ['der Kurze', 'die Kurze'], schlau: ['der Fuchs', 'die Füchsin'],
};
/** Beiname nach dem, was unter dieser Herrschaft geschah */
function nickname(A: Age, T: Teller, r: Realm, p: Person, cities: number) {
  if (p.nick) return;
  const years = A.year - r.ruler.since, got = r.ruler.got ?? cities, s = slow(A, p), has = (i: number) => p.traits.includes(i), list: [string, number][] = [];
  if (cities >= got + 5 && cities > got * 1.5) list.push([p.stats[KAMPF] > 0.6 ? 'eroberer' : 'gross', 0.8], ['gross', 0.5]);
  if (got >= 5 && cities < got * 0.6) list.push(['pech', 0.6]);
  if (years > 40 * s) list.push(['alt', 0.4]);
  if (years > 9 * s) {
    if (p.stats[KLUG] > 0.88) list.push(['weise', 0.45]);
    if (p.stats[KLUG] < 0.08) list.push(['narr', 0.35]);
    for (const [i, n] of [[GRAUSAM, 'grausam'], [GUETIG, 'guetig'], [SCHOEN, 'schoen'], [FROMM, 'fromm'], [KRANK, 'krank'], [GIERIG, 'geizig'], [GROSSZUEGIG, 'frei'], [MUTIG, 'tapfer']] as const) if (has(i)) list.push([n, 0.14]);
    if (p.stats[LIST] > 0.92) list.push(['schlau', 0.25]);
  } else if (years < 2 && got > 4) list.push(['kurz', 0.12]);
  for (const [n, chance] of list) if (T.r() < chance) { p.nick = NICKS[n][p.sex]; return; }
}

/* ---------- Erbfolge ---------- */

/** Ein kluger Kopf wird gewählt, meist aus einem der kleinen Häuser. */
function elect(A: Age, T: Teller, r: Realm, last: Person, C: City[]) {
  const court = peopleOf(A).filter((p) => p.at === r.id && living(p) && grown(A, p) && ageOf(A, p) < lifeOf(A, p) * 0.75 && !seatOf(A, p) && p !== last);
  const p = court.length && T.r() < 0.4 ? court.reduce((a, b) => (b.stats[CHARME] + b.stats[KLUG] > a.stats[CHARME] + a.stats[KLUG] ? b : a)) : noble(A, T, r.culture, r.id, undefined, 0.45 + 0.15 * T.r());
  enthrone(A, T, r, p);
  // Gewählte Ämter gehen ohne Streit weiter, bis jemand mehr daraus macht
  if (r.ruler.war > 0.6 && T.r() < 0.2) { setGov(A, T, r, 2); household(A, T, p); }
  else if (C.length > 5 && T.r() < 0.5) T.tell('herrscher', cityOf(A, r).cell, 1, `In {r:${r.id}} folgt ${nameRef(p)} auf ${nameRef(last)}.`, [r.id]);
}
/** Mit dem letzten Erben endet das Haus auf diesem Thron. */
function lineEnds(A: Age, T: Teller, r: Realm, last: Person, C: City[]) {
  const cap = cityOf(A, r), p = found(A, T, r);
  if (C.length > 2) T.tell('herrscher', cap.cell, 2, `${nameRef(last)} stirbt in {r:${r.id}} ohne Erben. ${nameRef(p)} besteigt den Thron und mit ${by(p, 'ihm', 'ihr')} das Haus {h:${p.house}}.`, [r.id]);
  shake(T, r, C);
  claims(A, T, r, last);
  // Ohne Erben greifen auch Kaufleute oder Priester nach der Macht
  if (C.length <= 16 && r.trade > C.reduce((a, c) => a + c.pop, 0) * MERCHANT && T.r() < 0.45) setGov(A, T, r, 3);
  else if (C.length <= 16 && T.r() < 0.12) setGov(A, T, r, 5);
}
const shake = (T: Teller, r: Realm, C: City[], much = 0.35) => { for (const c of C) if (c.id !== r.capital) c.unrest += much * T.r() * (C.length > 8 ? 1.5 : 1); };
/** Verwandte auf anderen Thronen melden Ansprüche an, sonst ein verbündeter Hof. */
function claims(A: Age, T: Teller, r: Realm, last: Person) {
  const ties = Object.entries(A.ties).filter(([k]) => k.split('-').map(Number).includes(r.id)).map(([k, t]) => ({ t, q: A.realms[k.split('-').map(Number).find((x) => x !== r.id)!] })).filter(({ q }) => alive(q));
  const kinship = ties.filter(({ q }) => { const p = rulerOf(A, q), m = p && mateOf(A, p); return !!p && (kin(p, last) > 0 || p.house === last.house || (!!m && kin(m, last) > 0)); }), list = kinship.length ? kinship : ties.filter(({ t }) => t.pact === 'bund');
  if (list.length) { const { t, q } = T.pick(list); demand(A, T, t, q.id); }
}
/** Ein Anspruch belastet auch alte Bündnisse. */
function demand(A: Age, T: Teller, t: Tie, by_: number) { t.claim = by_; t.claimed = A.year; t.mood = clamp(t.mood - 30, -100, 100); if (t.pact && T.r() < 0.6) t.pact = undefined; }

/** Wer schon anderswo herrscht, kann beide Reiche vereinen, wenn sie nahe beieinander liegen und zusammen regierbar sind. */
function unite(A: Age, T: Teller, r: Realm, q: Realm, h: Person, last: Person): boolean {
  const t = A.ties[tieKey(r.id, q.id)], [big, small] = r.cities >= q.cities ? [r, q] : [q, r];
  if (!t || A.year - t.touch > 25 || warOf(A, r.id).some((w) => w.sides.flat().includes(q.id)) || r.cities + q.cities > grip(A, big) * 1.35 || T.r() > (r.culture === q.culture ? 0.85 : 0.5)) return false;
  T.tell('herrscher', cityOf(A, small).cell, r.cities + q.cities > 9 ? 3 : 2, `Nach dem Tod von ${nameRef(last)} erbt ${nameRef(h)} aus {r:${q.id}} auch {r:${r.id}}. {r:${small.id}} geht in {r:${big.id}} auf.`, [r.id, q.id]);
  if (big === r) enthrone(A, T, r, h);
  absorb(A, small.id, big.id);
  view(A, big);
  if (played(A, big)) ask(A, { id: 'zuwachs', realm: small.id });
  return true;
}
/** Das Reich wird geteilt: Ein zweites Kind bekommt die fernen Städte. */
function partition(A: Age, G: Ground, T: Teller, r: Realm, p: Person, last: Person) {
  const C = citiesOf(A, r.id), cap = cityOf(A, r), seat = C.filter((c) => c.id !== cap.id).sort((a, b) => b.pop * km(G.S, b.cell, cap.cell) - a.pop * km(G.S, a.cell, cap.cell))[0];
  if (!seat) return;
  const gone = C.filter((c) => c === seat || (c.id !== cap.id && km(G.S, c.cell, seat.cell) < km(G.S, c.cell, cap.cell) * 0.9)), all = r.pop + 1;
  const n = addRealm(A, T, seat, undefined, p);
  n.gov = r.gov === 4 ? 2 : r.gov; n.law = r.law; n.line = r.line; n.culture = r.culture;
  for (const c of gone) passOn(A, c, n.id);
  const part = clamp(gone.reduce((s, c) => s + c.pop + c.rural, 0) / all, 0.05, 0.9);
  n.army = r.army * part; r.army -= n.army; n.gold = Math.max(0, r.gold * part); r.gold -= n.gold; n.cities = gone.length; r.cities = C.length - gone.length;
  n.pop = r.pop * part; r.pop -= n.pop;
  const t = tie(A, r.id, n.id); t.mood = 15; t.touch = A.year; t.truce = A.year + 10;
  if (T.r() < 0.35) { t.claim = T.r() < 0.5 ? r.id : n.id; t.claimed = A.year; }
  paintOwners(A, G);
  T.tell('reich', seat.cell, C.length > 9 ? 3 : 2, `Nach dem Tod von ${nameRef(last)} wird {r:${r.id}} geteilt. ${nameRef(p)} erhält {c:${seat.id}}${gone.length > 1 ? ` und ${gone.length - 1 === 1 ? 'eine weitere Stadt' : `${gone.length - 1} weitere Städte`}` : ''} und regiert dort als {r:${n.id}}.`, [r.id, n.id]);
}

/** Bei einem umstrittenen Erbe greift jemand aus der Verwandtschaft nach der Krone. `self`: Den Streit entscheidet, wer dieses Haus spielt. */
function dispute(A: Age, G: Ground | undefined, T: Teller, r: Realm, heir: Person, line: Person[], C: City[], self: boolean) {
  const { r: dice } = T, child = !grown(A, heir), rival = line.find((p) => p !== heir && living(p) && !isMe(A, p) && grown(A, p) && !seatOf(A, p) && ageOf(A, p) < lifeOf(A, p) * 0.75 && !p.traits.includes(GENUEGSAM) && (p.traits.includes(EHRGEIZ) || p.stats[LIST] + p.stats[KAMPF] > 1.05));
  if (!rival || C.length < 2 || dice() > 0.16 + (child ? 0.3 : 0) + (heir.bast ? 0.25 : 0) + (rival.traits.includes(EHRGEIZ) ? 0.15 : 0) + (heir.stats[CHARME] < 0.25 ? 0.08 : 0)) return;
  if (self || isMe(A, heir)) { ask(A, { id: 'streit', who: rival.id }); return; }
  const cap = cityOf(A, r), tag = kinWord(rival, heir), who = `${nameRef(rival)}${tag ? `, ${tag} von ${nameRef(heir)},` : ''}`, far = C.filter((c) => c.id !== cap.id);
  if (rival.stats[LIST] * (0.5 + dice()) > (child ? 0.35 : 0.3 + heir.stats[LIST] * 0.5 + heir.stats[CHARME] * 0.25)) {
    const dead = dice() < (rival.traits.includes(GRAUSAM) ? 0.8 : 0.4);
    if (dead) kill(A, heir, `beseitigt auf Befehl von ${nameRef(rival)}`); else heir.at = -1;
    enthrone(A, T, r, rival);
    T.tell('intrige', cap.cell, C.length > 8 ? 3 : 2, `${who} reißt in {r:${r.id}} die Macht an sich. ${nameRef(heir)} ${dead ? 'überlebt den Umsturz nicht' : 'flieht außer Landes'}.`, [r.id]);
    shake(T, r, C, 0.25);
  } else if (G && far.length > 2 && dice() < 0.65) {
    const seat = far.reduce((a, b) => (b.pop * (0.5 + b.unrest) > a.pop * (0.5 + a.unrest) ? b : a));
    for (const c of far) c.unrest += 0.45 * dice();
    T.tell('intrige', seat.cell, 2, `${who} erkennt die Thronfolge in {r:${r.id}} nicht an und sammelt in {c:${seat.id}} Getreue.`, [r.id]);
    revolt(A, G, T, seat, rival);
  } else {
    T.tell('intrige', cap.cell, 1, `${who} beansprucht den Thron von {r:${r.id}}, doch der Hof steht zu ${nameRef(heir)}.`, [r.id]);
    shake(T, r, C, 0.2);
    rival.at = -1;
  }
}

/** Der Herrscher eines Reichs ist tot: Wer folgt? `grow` ist falsch, wenn im Handbetrieb keine Kinder geboren werden. Dann taucht meist ein Verwandter auf. */
export function succeed(A: Age, G: Ground | undefined, T: Teller, r: Realm, grow = true) {
  const last = rulerOf(A, r)!, C = citiesOf(A, r.id), cap = cityOf(A, r), many = C.length;
  nickname(A, T, r, last, many);
  if (!inherits(r.gov)) { elect(A, T, r, last, C); return; }
  const line = heirs(A, r, last);
  let heir: Person | undefined;
  for (const h of line) {
    const q = seatOf(A, h);
    if (!q) { heir = h; break; }
    if (unite(A, T, r, q, h, last)) return;
    const t = A.ties[tieKey(q.id, r.id)];
    if (t && A.year - t.touch < 25) demand(A, T, t, q.id);
  }
  if (!heir && !grow && T.r() < 0.85) { const p = crownKin(A, T, r); if (many > 4) T.tell('herrscher', cap.cell, 1, `In {r:${r.id}} folgt ${nameRef(p)} aus dem Haus {h:${p.house}} auf ${nameRef(last)}.`, [r.id]); return; }
  if (!heir) { lineEnds(A, T, r, last, C); return; }
  const tag = kinWord(heir, last), house = housesOf(A)[heir.house], child = !grown(A, heir), rise = heir.house !== last.house && !!house;
  enthrone(A, T, r, heir);
  const regent = child ? person(A, r.ruler.regent) : undefined;
  const text = `In {r:${r.id}} folgt ${nameRef(heir)}${tag ? `, ${tag} von ${nameRef(last)}` : ` auf ${nameRef(last)}`}${rise ? `. Damit kommt das Haus {h:${heir.house}} auf den Thron` : ''}${regent ? `. Weil ${nameRef(heir)} erst ${ageOf(A, heir)} Jahre alt ist, regiert ${nameRef(regent)}` : ''}.`;
  if (rise ? many > 2 : regent ? many > 4 : many > 5 && T.r() < 0.55) T.tell('herrscher', cap.cell, (rise && many > 5) || (regent && many > 14) ? 2 : 1, text, [r.id]);
  if (r.law === TEILUNG && G && r.gov !== 4 && many >= 5) {
    const second = line.find((p) => p !== heir && living(p) && !seatOf(A, p) && !p.bast && kin(p, last) === 1 && ageOf(A, p) > lifeOf(A, p) * 0.2);
    if (second && T.r() < 0.6) { partition(A, G, T, r, second, last); return; }
  }
  // Reiche mit fester Verwaltung gehen zur Erbfolge der Erstgeborenen über
  if (r.law && A.cultures[r.culture].tech > 0.4 && heir.stats[KLUG] > 0.4 && T.r() < 0.16) { r.law = ERSTGEBURT; if (many > 4) T.tell('herrscher', cap.cell, 1, `${nameRef(heir)} ändert das Erbrecht von {r:${r.id}}: Künftig erbt das älteste Kind.`, [r.id]); }
  dispute(A, G, T, r, heir, line, C, A.play?.who === last.id);
}
const crownNext = (A: Age, G: Ground | undefined, T: Teller, r: Realm, grow = true) => { if (rulerOf(A, r)) succeed(A, G, T, r, grow); else found(A, T, r); };
/** Besetzt jeden Thron neu, dessen Herrscher seit dem letzten Mal gestorben ist. */
export function mourn(A: Age, G: Ground | undefined, T: Teller, grow = true) {
  // Wer nachrückt, kann im selben Atemzug umkommen
  for (let i = 0; i < 4; i++) { let all = true; for (const r of [...A.realms]) if (alive(r) && r.ruler.id !== undefined && !living(rulerOf(A, r))) { crownNext(A, G, T, r, grow); all = false; } if (all) return; }
}

/** Ein Reich ist untergegangen. Der Hof fällt, flieht oder geht im Hof der Sieger auf. */
export function scatter(A: Age, T: Teller | undefined, r: Realm, into?: number, peaceful = false) {
  const p = rulerOf(A, r);
  if (!p) return;
  if (living(p) && T && !peaceful && !isMe(A, p) && T.r() < 0.35) { kill(A, p, `beim Untergang von {r:${r.id}}`); if (r.founded < A.year - 60) T.tell('herrscher', cityOf(A, r).cell, 1, `${nameRef(p)} stirbt mit {r:${r.id}}.`, [r.id]); }
  // Wer beide Reiche geerbt hat, sitzt schon auf dem anderen Thron
  if (seatOf(A, p) === r || !living(p)) closeSeat(A, p);
  const shelter = peaceful ? into : Object.entries(A.ties).filter(([k, t]) => t.pact === 'bund' && k.split('-').map(Number).includes(r.id)).map(([k]) => k.split('-').map(Number).find((x) => x !== r.id)!).find((x) => alive(A.realms[x]));
  for (const x of peopleOf(A)) if (living(x) && x.at === r.id && !seatOf(A, x)) x.at = shelter ?? (x.hero !== undefined && into !== undefined ? into : -1);
}

/* ---------- Familien ---------- */

/** Wie nah jemand dem Thron seines Hofs steht: 0 Herrscher, 1 Kinder, 2 Enkel, 3 Geschwister, 9 alle anderen */
const rank = (A: Age, p: Person): number => {
  const r = p.at >= 0 ? A.realms[p.at] : undefined, k = r && alive(r) ? rulerOf(A, r) : undefined;
  if (!k) return 9;
  return p === k ? 0 : kin(p, k) || (p.house === k.house ? 8 : 9);
};
const NEAR = [0.4, 0.2, 0.12, 0.09, 0.03, 0.05, 0, 0, 0, 0];

/** Hochzeit. Wer dem eigenen Thron näher steht, bleibt, der andere zieht mit. */
export function wed(A: Age, a: Person, b: Person) {
  for (const p of [a, b]) { const m = mateOf(A, p); if (m) { delete m.mate; } }
  a.mate = b.id; b.mate = a.id; a.wed = b.wed = A.year;
  const [stay, go] = rank(A, a) <= rank(A, b) ? [a, b] : [b, a];
  if (stay.at !== go.at && !seatOf(A, go)) { const from = go.at; go.at = stay.at; if (from >= 0 && stay.at >= 0) { const t = tie(A, from, stay.at); t.mood = clamp(t.mood + 22, -100, 100); t.touch = Math.max(t.touch, A.year - 40); } }
  const [x, y] = [housesOf(A)[stay.house], housesOf(A)[go.house]];
  if (x && y) { const m = (x.fame + y.fame) / 2; if (!y.low) x.fame += Math.min(3, m * 0.05); y.fame += Math.min(3, m * 0.05); }
}
export const single = (A: Age, p: Person) => living(p) && grown(A, p) && !mateOf(A, p);
/** Dürfen die beiden heiraten? Nahe Verwandte nicht. */
export const mayWed = (A: Age, a: Person, b: Person) => a !== b && single(A, a) && single(A, b) && !kin(a, b) && !kin(b, a);
export const fits = (A: Age, a: Person, b: Person) => mayWed(A, a, b) && a.sex !== b.sex && Math.abs(ageOf(A, a) / lifeOf(A, a) - ageOf(A, b) / lifeOf(A, b)) < 0.24;

/** Sucht zwei Unverheiratete aus zwei Höfen, die zueinander passen und dem Thron nahestehen. */
export function couple(A: Age, a: number, b: number): [Person, Person] | undefined {
  const free = (id: number) => peopleOf(A).filter((p) => p.at === id && single(A, p) && rank(A, p) <= 4 && ageOf(A, p) < lifeOf(A, p) * 0.6).sort((x, y) => rank(A, x) - rank(A, y)), B = free(b);
  for (const p of free(a)) { const q = B.find((x) => fits(A, p, x)); if (q) return [p, q]; }
}

const ends = (T: Teller, p: Person, A: Age): string => {
  const x = ageOf(A, p) / lifeOf(A, p);
  if (x < 0.1) return 'im Kindesalter';
  if (x > 0.85) return T.pick(['an Altersschwäche', 'an Altersschwäche', 'friedlich im Schlaf']);
  return T.pick(x > 0.6 ? ['an einem Schlaganfall', 'an einer langen Krankheit', 'an Fieber', 'an einem schwachen Herzen'] : ['an Fieber', 'nach einem Sturz vom Pferd', 'bei einem Jagdunfall', 'an einer Lungenkrankheit', 'an einer entzündeten Wunde']);
};
/** Sterberisiko eines Jahres */
export function risk(A: Age, p: Person): number {
  const life = lifeOf(A, p), old = ageOf(A, p) / life;
  if (old < 0.08) return 0.03 / slow(A, p);
  // Wer sich selbst spielt, stirbt vor dem Alter meist an eigenen Entscheidungen
  const spared = old < 0.6 && isMe(A, p) ? 0.3 : 1;
  return spared * (old < 0.6 ? 0.006 : 0.02 + 0.09 * (old - 0.6)) * (62 / life) ** 0.5 * (1.4 - 0.7 * p.stats[LEIB]);
}
export const deathOf = (A: Age, T: Teller, p: Person) => kill(A, p, ends(T, p, A));

const PLAGUE_AT_COURT = 0.07;
/** `reign`: auch Herrscher dürfen sterben */
export function familyYear(A: Age, T: Teller, reign = true) {
  const { r } = T, P = peopleOf(A), courts = new Map<number, Person[]>(), sick = new Set(A.plagues.flatMap((x) => x.now));
  for (const p of P) if (living(p)) { const l = courts.get(p.at); if (l) l.push(p); else courts.set(p.at, [p]); }
  // Tod. Herrscher sterben in realmYear, weil dort gleich die Nachfolge geregelt wird.
  for (const p of P) {
    if (!living(p) || seatOf(A, p)) continue;
    const home = p.at >= 0 ? A.realms[p.at] : undefined;
    if (r() < risk(A, p)) deathOf(A, T, p);
    else if (home && sick.has(home.capital) && r() < PLAGUE_AT_COURT) kill(A, p, 'an der Seuche');
    if (p.died !== undefined && home && alive(home) && home.cities > 6 && rank(A, p) === 1 && heirs(A, home, rulerOf(A, home)!).every((x) => kin(x, rulerOf(A, home)!) !== 1 || x.born > p.born)) T.tell('familie', cityOf(A, home).cell, 1, `In {r:${home.id}} stirbt ${nameRef(p)}, ältestes Kind von ${nameRef(rulerOf(A, home)!)}, mit ${ageOf(A, p)} Jahren ${p.end}.`, [home.id]);
  }
  const free = P.filter((p) => single(A, p) && p.at >= 0 && ageOf(A, p) < lifeOf(A, p) * 0.6 && !mine(A, p)), self = me(A);
  for (const R of A.realms) {
    if (!alive(R)) continue;
    const king = rulerOf(A, R), court = (courts.get(R.id) ?? []).filter(living), cap = cityOf(A, R);
    if (!king) continue;
    if (R.ruler.regent !== undefined) {
      if (grown(A, king)) { delete R.ruler.regent; view(A, R); if (R.cities > 5) T.tell('herrscher', cap.cell, 1, `${nameRef(king)} ist volljährig und regiert {r:${R.id}} nun selbst.`, [R.id]); }
      else if (!living(person(A, R.ruler.regent))) { R.ruler.regent = nextRegent(A, T, R, king).id; view(A, R); }
    }
    const lead = court.filter((p) => p.hero === FELDHERR).reduce((m, p) => Math.max(m, p.stats[KAMPF]), 0);
    if (lead) R.might = 1 + 0.25 * lead; else delete R.might;
    const h = housesOf(A)[king.house];
    if (h) h.fame += 0.04 * Math.sqrt(R.cities);
    if (!inherits(R.gov) && self?.at !== R.id) continue;

    for (const p of court) {
      if (!single(A, p) || mine(A, p) || ageOf(A, p) > lifeOf(A, p) * (p === king ? 0.75 : 0.6)) continue;
      const near = rank(A, p);
      if (near > 5 || r() > NEAR[near] / slow(A, p) ** 0.8) continue;
      const list = free.filter((q) => fits(A, p, q) && (q.at === p.at || (A.ties[tieKey(q.at, p.at)]?.mood ?? -99) > -12) && (A.cultures[q.folk].race === A.cultures[p.folk].race || r() < 0.08));
      let q = list.length && r() < 0.75 ? list.map((x) => ({ x, v: (housesOf(A)[x.house]?.fame ?? 0) ** 0.5 * 0.2 + (x.at === p.at ? 0 : A.ties[tieKey(x.at, p.at)].mood / 40 + (rank(A, x) < 3 ? 0.8 : 0)) + r() * 2.5 })).reduce((a, b) => (b.v > a.v ? b : a)).x : undefined;
      const abroad = q && q.at !== p.at ? A.realms[q.at] : undefined;
      if (!q) { if (near > 1 && r() < 0.4) continue; q = noble(A, T, R.culture, R.id, p.sex ? 0 : 1, clamp(ageOf(A, p) / lifeOf(A, p) + (r() - 0.5) * 0.16, grownAt(lifeOf(A, p)) / lifeOf(A, p) + 0.02, 0.6)); }
      const high = near === 0 || heirs(A, R, king)[0] === p, top = abroad && rank(A, q) <= 1;
      wed(A, p, q);
      if (abroad) {
        const t = tie(A, R.id, abroad.id), pact = !t.pact && t.mood > 18 && r() < 0.4 && !warOf(A, R.id).some((w) => w.sides.flat().includes(abroad.id));
        if (pact) { t.pact = 'bund'; t.since = A.year; }
        if (R.cities + abroad.cities > 4 && (high || top || pact)) T.tell('familie', cap.cell, pact && R.cities + abroad.cities > 14 ? 2 : 1, `${nameRef(p)} aus {r:${R.id}} heiratet ${nameRef(q)} aus {r:${abroad.id}}${pact ? '. Die Hochzeit besiegelt ein Bündnis' : ''}.`, [R.id, abroad.id]);
      } else if (near === 0 && R.cities > 7) T.tell('familie', cap.cell, 1, `${nameRef(p)} von {r:${R.id}} heiratet ${nameRef(q)} aus dem Haus {h:${q.house}}.`, [R.id]);
    }

    // Lehnsleute leben auf ihren Burgen und zählen am Hof nicht mit
    const away = A.play ? new Set(A.cities.flatMap((c) => (c.lord !== undefined && c.realm === R.id ? [person(A, c.lord)?.house] : []))) : undefined;
    const crowd = clamp(1.6 - (away?.size ? court.filter((p) => !away.has(p.house) || rank(A, p) < 4).length : court.length) / 22, 0.08, 1);
    for (const w of court) {
      const m = w.sex ? mateOf(A, w) : undefined;
      if (!m || m.sex || m.at !== w.at || !grown(A, w) || ageOf(A, w) > lifeOf(A, w) * 0.66) continue;
      const near = w === self || m === self ? 0 : Math.min(rank(A, w), rank(A, m));
      if (r() > (NEAR[near] ? [0.25, 0.2, 0.12, 0.07, 0, 0][near] ?? 0 : 0) * (w.kids > 3 ? 0.4 : 1) * crowd * spring(lifeOf(A, w)) / slow(A, w) * (A.cultures[w.folk].race === A.cultures[m.folk].race ? 1 : 0.4)) continue;
      const own = rank(A, w) < rank(A, m) || (w === self && rank(A, w) === rank(A, m)) ? w : m;
      for (let i = r() < 0.015 ? 2 : 1; i > 0; i--) {
        const c = addPerson(A, T, { folk: own.folk, house: own.house, born: A.year, at: w.at, dad: m, mom: w });
        if (near === 0 && king.kids === 1 && R.cities > 7) T.tell('familie', cap.cell, 1, `In {r:${R.id}} kommt ${nameRef(c)} zur Welt, das erste Kind von ${nameRef(king)}.`, [R.id]);
      }
      if (r() < 0.012 && (reign || !seatOf(A, w)) && w !== self) { const throne = seatOf(A, w); kill(A, w, 'im Kindbett'); if (throne) T.tell('herrscher', cap.cell, throne.cities > 7 ? 2 : 1, `${nameRef(w)} von {r:${throne.id}} stirbt im Kindbett.`, [throne.id]); }
    }
    if (living(king) && king !== self && grown(A, king) && ageOf(A, king) < lifeOf(A, king) * 0.62 && r() < (0.0025 + 0.004 * king.stats[CHARME]) / slow(A, king) && court.length < 34) {
      const c = addPerson(A, T, { folk: king.folk, house: king.house, born: A.year, at: R.id, ...(king.sex ? { mom: king } : { dad: king }) });
      c.bast = true;
      if (R.cities > 7) T.tell('intrige', cap.cell, 1, `Am Hof von {r:${R.id}} wird geflüstert: ${nameRef(c)} sei ein uneheliches Kind von ${nameRef(king)}.`, [R.id]);
    }
  }
  // Ohne Hof: Wer kann, findet bei Verwandten Zuflucht
  for (const p of P) if (living(p) && p.at < 0 && r() < 0.06 && p !== self && !(self && (mine(A, p) || p.id === self.mate))) { const host = A.realms.find((x) => alive(x) && (() => { const k = rulerOf(A, x); return !!k && (kin(p, k) > 0 || kin(k, p) > 0 || k.id === p.mate); })()); if (host) p.at = host.id; }
  // Häuser ohne lebende Mitglieder sind erloschen
  if (A.year % 5 === 0) {
    const count = new Set(P.filter(living).map((p) => p.house));
    for (const h of housesOf(A)) {
      h.fame *= 0.985;
      if (h.low || h.gone !== undefined || count.has(h.id)) continue;
      h.gone = A.year;
      if (h.fame > 12) T.tell('familie', lastSeat(A, h), h.fame > 30 ? 2 : 1, `Das Haus {h:${h.id}} erlischt nach ${A.year - h.since} Jahren.`);
    }
  }
}
const lastSeat = (A: Age, h: House) => { const r = A.realms.filter((x) => x.ruler.house === h.name).at(-1) ?? A.realms[0]; return cityOf(A, r).cell; };

/* ---------- Intrigen ---------- */

const POISON = ['durch Gift', 'durch einen gedungenen Mörder', 'unter ungeklärten Umständen', 'durch einen Dolch im Schlaf', 'bei einem Sturz von der Treppe, der keiner war'];
/** Wie schwer jemand zu überlisten ist */
export const guard = (p: Person) => 0.25 + 0.35 * p.stats[LIST] + 0.2 * p.stats[KLUG] + (p.traits.includes(MISSTRAUISCH) ? 0.2 : 0);

export function plotYear(A: Age, G: Ground, T: Teller) {
  const { r } = T;
  for (const R of [...A.realms]) {
    if (!alive(R) || !inherits(R.gov) || r() > 0.009 + Math.min(0.008, R.cities * 0.0004)) continue;
    const king = rulerOf(A, R), cap = cityOf(A, R), big = R.cities > 9 ? 2 : 1;
    if (!living(king) || isMe(A, king)) continue;
    const court = peopleOf(A).filter((p) => p.at === R.id && living(p) && grown(A, p) && p !== king && !seatOf(A, p) && !isMe(A, p)), next = heirs(A, R, king);
    // Wer am meisten zu gewinnen hat und durchtrieben genug ist, wird zuerst schwach
    const lust = (p: Person) => p.stats[LIST] * (p.traits.includes(EHRGEIZ) ? 2.2 : p.traits.includes(GENUEGSAM) ? 0.2 : 1) * (p.traits.includes(GRAUSAM) ? 1.4 : p.traits.includes(GUETIG) ? 0.3 : 1) * (p === next[0] ? 1.2 : next.indexOf(p) > 0 ? 1.4 : p.id === R.ruler.regent ? 2 : p.id === king.mate ? 0.6 : 0.8) * (0.4 + r());
    const p = court.length ? court.reduce((a, b) => (lust(b) > lust(a) ? b : a)) : undefined;
    if (!p || lust(p) < 0.55) {
      // Verfeindete Höfe schicken Mörder
      const foe = Object.entries(A.ties).filter(([k, t]) => t.mood < -40 && A.year - t.touch < 5 && k.split('-').map(Number).includes(R.id)).map(([k]) => A.realms[k.split('-').map(Number).find((x) => x !== R.id)!]).find((q) => alive(q) && !played(A, q) && (rulerOf(A, q)?.stats[LIST] ?? 0) > 0.6);
      if (foe && r() < 0.3) {
        const boss = rulerOf(A, foe)!, hit = boss.stats[LIST] * (0.4 + r()) > guard(king) + 0.25, t = tie(A, foe.id, R.id);
        t.mood = clamp(t.mood - 25, -100, 100);
        if (hit) { kill(A, king, T.pick(POISON)); T.tell('intrige', cap.cell, R.cities > 9 ? 3 : 2, `${nameRef(king)} von {r:${R.id}} stirbt ${king.end}. Die Spur führt nach {r:${foe.id}}.`, [R.id, foe.id]); t.grudge ??= [R.id, foe.capital, A.year]; }
        else T.tell('intrige', cap.cell, big, `Ein Anschlag auf ${nameRef(king)} von {r:${R.id}} schlägt fehl. ${nameRef(boss)} von {r:${foe.id}} steht unter Verdacht.`, [R.id, foe.id]);
      }
      continue;
    }
    const place = next.indexOf(p), tag = kinWord(p, king) || (p.id === king.mate ? by(p, 'Ehemann', 'Ehefrau') : p.id === R.ruler.regent ? by(p, 'Regent', 'Regentin') : ''), who = `${nameRef(p)}${tag ? `, ${tag} von ${nameRef(king)},` : ` aus dem Haus {h:${p.house}}`}`, skill = p.stats[LIST] * (0.5 + 0.9 * r()), found_ = r() < 0.55 - 0.35 * p.stats[LIST];
    if (place === 0 || (p.id === R.ruler.regent && place > 0 && place < 3) || (p.id === king.mate && r() < 0.5)) {
      if (skill > guard(king)) {
        kill(A, king, T.pick(POISON));
        T.tell('intrige', cap.cell, big + (R.cities > 20 ? 1 : 0), `${nameRef(king)} von {r:${R.id}} stirbt ${king.end}. ${found_ ? `Jeder am Hof weiß, dass ${nameRef(p)} dahintersteckt.` : 'Die Schuldigen findet man nie.'}`, [R.id]);
        if (found_) for (const c of citiesOf(A, R.id)) c.unrest += 0.15 * r();
      } else fall(A, T, R, p, `${who} plant einen Mord und wird entdeckt`, big);
    } else if (place > 0 && place < 6) {
      // Geschwister räumen einander aus dem Weg
      const prey = next[place - 1];
      if (seatOf(A, prey) || isMe(A, prey)) continue;
      if (skill > guard(prey) * (grown(A, prey) ? 1 : 0.6)) { kill(A, prey, T.pick(POISON)); T.tell('intrige', cap.cell, big, `${nameRef(prey)} aus dem Haus {h:${prey.house}} stirbt ${prey.end}. ${found_ ? `Verdächtigt wird ${nameRef(p)}` : `Nun steht ${nameRef(p)} dem Thron von {r:${R.id}} näher`}.`, [R.id]); }
      else fall(A, T, R, p, `${who} trachtet ${nameRef(prey)} nach dem Leben und wird gefasst`, big);
    } else if ((p.hero === FELDHERR || p.id === R.ruler.regent || r() < 0.4) && R.cities > 2) {
      const weak = king.stats[CHARME] * 0.3 + king.stats[KLUG] * 0.35 + (grown(A, king) ? 0.2 : 0) + (p.hero === FELDHERR ? -0.1 : 0.05);
      if (skill + p.stats[KAMPF] * 0.25 > weak + 0.45) {
        const dead = r() < 0.5, old = king.house;
        if (dead) kill(A, king, `beim Umsturz durch ${nameRef(p)}`);
        enthrone(A, T, R, p); household(A, T, p);
        for (const x of peopleOf(A)) if (living(x) && x.at === R.id && x.house === old && x !== p) x.at = -1;
        T.tell('intrige', cap.cell, R.cities > 9 ? 3 : 2, `${who} stürzt ${nameRef(king)} von {r:${R.id}}. Das Haus {h:${old}} verliert den Thron an das Haus {h:${p.house}}.`, [R.id]);
        shake(T, R, citiesOf(A, R.id), 0.3);
      } else fall(A, T, R, p, `${who} plant einen Umsturz und wird verraten`, big);
    } else { king.stats[CHARME] = Math.max(0, king.stats[CHARME] - 0.05); if (big > 1) T.tell('intrige', cap.cell, 1, `Ein Skandal um ${nameRef(p)} erschüttert den Hof von {r:${R.id}}.`, [R.id]); }
  }
  mourn(A, G, T);
}
/** Verschwörer enden auf dem Richtplatz oder in der Fremde. */
function fall(A: Age, T: Teller, R: Realm, p: Person, text: string, weight: number) {
  const king = rulerOf(A, R)!, dies = T.r() < (king.traits.includes(GRAUSAM) ? 0.9 : king.traits.includes(GUETIG) ? 0.15 : 0.5);
  if (dies) kill(A, p, 'auf dem Richtplatz'); else p.at = -1;
  T.tell('intrige', cityOf(A, R).cell, weight, `${text}. ${dies ? 'Das Urteil lautet Tod' : 'Es folgt die Verbannung'}.`, [R.id]);
}

/** Wer sein Heer selbst führt, kann fallen. Die Nachfolge regelt `mourn` am Ende des Jahres. */
export function battleFate(A: Age, T: Teller, side: Realm, city: City, won: boolean) {
  for (const p of [rulerOf(A, side), peopleOf(A).find((x) => x.hero === FELDHERR && x.at === side.id && living(x))]) {
    if (!living(p) || !grown(A, p) || (isMe(A, p) ? !inField(A, side) : p.hero !== FELDHERR && p.stats[KAMPF] < 0.55) || T.r() > (won ? 0.006 : 0.022)) continue;
    kill(A, p, `in der Schlacht um {c:${city.id}}`);
    if (p.id === side.ruler.id && !p.nick && T.r() < 0.4) p.nick = NICKS.tapfer[p.sex];
    T.tell('held', city.cell, side.cities > 8 ? 2 : 1, `${nameRef(p)} von {r:${side.id}} fällt in der Schlacht um {c:${city.id}}.`, [side.id]);
  }
}
/** Ein Thronkrieg ist gewonnen: Das Haus der Sieger besetzt den Thron der Verlierer. */
export function claimThrone(A: Age, T: Teller, win: Realm, lose: Realm): string {
  const boss = rulerOf(A, win), last = rulerOf(A, lose);
  if (!living(boss) || !last) return '';
  const p = peopleOf(A).filter((x) => living(x) && x.house === boss.house && x !== boss && grown(A, x) && !seatOf(A, x) && ageOf(A, x) < lifeOf(A, x) * 0.7 && kin(x, boss)).sort((a, b) => kin(a, boss) - kin(b, boss) || a.born - b.born)[Number(T.r() < 0.6)] ?? undefined;
  // Ohne Verwandte zum Einsetzen trägt die gespielte Person beide Kronen selbst
  if (!p) { if (!played(A, win)) return ''; absorb(A, lose.id, win.id); return `${nameRef(boss)} trägt nun beide Kronen.`; }
  const old = last.house;
  enthrone(A, T, lose, p);
  for (const x of peopleOf(A)) if (living(x) && x.at === lose.id && x.house === old && x !== p) x.at = -1;
  const t = tie(A, win.id, lose.id); t.pact = 'bund'; t.since = A.year; t.mood = 55; t.claim = undefined; t.grudge = undefined;
  return `${nameRef(p)}, ${kinWord(p, boss)} von ${nameRef(boss)}, besteigt den Thron von {r:${lose.id}}.`;
}

/* ---------- Große Leute ---------- */

const BEASTS: [string, string][] = [['Ein Lindwurm', 'den Lindwurm'], ['Ein Riese', 'den Riesen'], ['Eine Chimäre', 'die Chimäre'], ['Ein Basilisk', 'den Basilisken'], ['Ein Greif', 'den Greif'], ['Eine Hydra', 'die Hydra'], ['Ein Werwolf', 'den Werwolf'], ['Ein uralter Drache', 'den Drachen']];
const WORKS: Record<number, string[]> = {
  [GELEHRT]: ['vermisst den Lauf der Sterne', 'schreibt eine Geschichte aller Völker', 'gründet eine Schule für Heilkunst', 'findet ein besseres Verfahren, Metall zu schmelzen', 'zeichnet eine Karte der bekannten Welt'],
  [BAUMEISTER]: ['baut eine Brücke, die als Wunder gilt', 'legt einen Kanal an', 'errichtet neue Speicher und Märkte', 'entwirft eine Wasserleitung für die ganze Stadt'],
  [ENTDECKER]: ['kehrt von einer langen Reise mit fremden Waren zurück', 'findet einen sicheren Weg durch die Wildnis', 'bringt Kunde von fernen Küsten', 'erschließt eine neue Handelsstraße'],
  [DICHTER]: ['dichtet ein Heldenlied, das jeder mitsingt', 'schreibt ein Schauspiel über die alten Herrscher', 'besingt die Schönheit des Landes', 'sammelt die Sagen des Volks'],
};
export function heroYear(A: Age, T: Teller) {
  const { r } = T, towns = A.cities.filter(alive);
  if (!towns.length) return;
  const heroes = peopleOf(A).filter((p) => living(p) && p.hero !== undefined && p.at >= 0);
  if (r() < 0.05 * Math.min(1, towns.length / 80) && heroes.length < 24) {
    const c = T.pick([...towns].sort((a, b) => b.pop - a.pop).slice(0, Math.max(5, Math.ceil(towns.length / 3)))), R = A.realms[c.realm], role = warOf(A, R.id).length && r() < 0.45 ? FELDHERR : 1 + Math.floor(r() * 4), p = noble(A, T, c.culture, R.id, undefined, 0.3 + 0.12 * r()), top = [KAMPF, KLUG, KLUG, LEIB, CHARME][role];
    p.hero = role; p.stats[top] = 0.85 + 0.15 * r();
    heroes.push(p);
    T.tell('held', c.cell, 1, `${nameRef(p)} aus {c:${c.id}} macht sich als ${HEROES[role][p.sex]} einen Namen.`, [R.id]);
  }
  for (const p of heroes) {
    const R = A.realms[p.at], own = p.hero === FELDHERR || p.hero === TOETER ? [] : WORKS[p.hero!].filter((_, i) => !p.did?.includes(i));
    if (!own.length || !alive(R) || seatOf(A, p) || ageOf(A, p) > lifeOf(A, p) * 0.85 || r() > 0.05 / slow(A, p)) continue;
    const C = citiesOf(A, R.id), c = C.length ? T.pick(C.sort((a, b) => b.pop - a.pop).slice(0, 6)) : undefined;
    if (!c) continue;
    if (p.hero === GELEHRT) A.cultures[p.folk].tech = Math.min(1.1, A.cultures[p.folk].tech + 0.003); else if (p.hero === DICHTER) for (const x of C) x.unrest *= 0.8; else c.wealth *= 1.25;
    housesOf(A)[p.house].fame += 1;
    const work = T.pick(own);
    (p.did ??= []).push(WORKS[p.hero!].indexOf(work));
    const book = / (schreibt|dichtet|sammelt) /.test(` ${work} `) && r() < 0.35 ? forge(A, T, BUCH, c, p) : undefined;
    T.tell('held', c.cell, book ? 2 : 1, book ? `${nameRef(p)} ${work}. Das Buch {s:${book.id}} liegt in {c:${c.id}}, und Gelehrte reisen weit, um es zu lesen.` : `${nameRef(p)} ${work}. In {c:${c.id}} spricht man noch lange davon.`, [R.id]);
  }
  if (r() < 0.009 * Math.min(1, towns.length / 80)) {
    const c = T.pick(towns), R = A.realms[c.realm], [what, it] = T.pick(BEASTS), brave = peopleOf(A).filter((p) => living(p) && p.at === R.id && !seatOf(A, p) && grown(A, p) && ageOf(A, p) < lifeOf(A, p) * 0.6 && p.stats[KAMPF] > 0.6 && p.traits.includes(MUTIG))[0];
    c.pop *= 0.94; c.unrest += 0.15;
    if (r() < 0.3) { T.tell('held', c.cell, 2, `${what} verwüstet das Land um {c:${c.id}}. Niemand wagt sich in seine Nähe.`.replace('seine Nähe', what.startsWith('Eine') ? 'ihre Nähe' : 'seine Nähe'), [R.id]); return; }
    const p = brave ?? noble(A, T, c.culture, R.id), dies = r() < 0.25;
    p.hero ??= TOETER; p.stats[KAMPF] = Math.max(p.stats[KAMPF], 0.8 + 0.2 * r()); housesOf(A)[p.house].fame += 6;
    const sword = r() < 0.6 ? forge(A, T, WAFFE, c, p) : undefined;
    if (dies) kill(A, p, `im Kampf gegen ${it} bei {c:${c.id}}`);
    T.tell('held', c.cell, 2, `${what} verwüstet das Land um {c:${c.id}}, bis ${nameRef(p)} aus dem Haus {h:${p.house}} ${it} erschlägt${dies ? ' und dabei selbst den Tod findet' : ''}.${sword ? ` Die Waffe heißt seitdem {s:${sword.id}}.` : ''}`, [R.id]);
  }
}

/** Alles, was an den Höfen in einem Jahr geschieht. */
export function courtYear(A: Age, G: Ground, T: Teller, on: Runs = runs()) {
  if (on('familien')) familyYear(A, T, on('herrscher'));
  if (on('helden')) heroYear(A, T);
  if (on('intrigen')) plotYear(A, G, T);
  mourn(A, G, T, on('familien'));
}

/** Der Herrscher tritt ab, und jemand Erwachsenes aus demselben Haus folgt. Fehlt so jemand, taucht ein Verwandter auf. */
export function crownKin(A: Age, T: Teller, r: Realm): Person {
  ensure(A);
  const last = rulerOf(A, r)!, L = lifeOf(A, last), p = heirs(A, r, last).find((x) => grown(A, x) && !seatOf(A, x) && ageOf(A, x) < L * 0.7 && x.house === last.house)
    ?? addPerson(A, T, { folk: last.folk, house: last.house, born: Math.round(A.year - Math.max(grownAt(L) + 2, L * (0.3 + 0.2 * T.r()))), at: r.id });
  // Ein bisher unbekanntes Geschwister
  if (p.dad === undefined && p.mom === undefined && last.dad !== undefined) { p.dad = last.dad; p.mom = last.mom; p.old = last.old; }
  enthrone(A, T, r, p);
  return p;
}
