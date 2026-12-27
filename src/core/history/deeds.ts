/** Taten: was die gespielte Person aus eigenem Entschluss tun kann. Jede kostet Tatkraft, die meisten einen Wurf. */
import { enthrone, guard, household, kill, mayWed, noble, wed } from './dynasty';
import { km } from './ground';
import { POSTS, check, fame, favor, feel, isMe, learn, mine, moodOf, myWars, price, rest, tell, tired, unrest, wound, type Choice, type Ctx, type Deed } from './me';
import { CHARME, GRAUSAM, GUETIG, KAMPF, KLUG, LAWS, LEIB, LINES, LIST, STATS, addPerson, addTrait, ageOf, bonus, by, calledOf, grown, heirs, inherits, kin, kinWord, lifeOf, living, mateOf, nameRef, person, rulerOf, score, seatOf, slow, type Person } from './persons';
import { TITLES, absorb, addRealm, borders, checkRealm, citiesOf, endWar, handOver, motives, power, revolt, startWar, tie, warOf } from './politics';
import { addCity, paintOwners } from './settle';
import { MISSIONS, noMission, spy } from './shadow';
import { alive, tieKey, type City, type Realm, type War } from './types';

export type Group = 'reich' | 'familie' | 'welt' | 'krieg' | 'intrige' | 'selbst';
export const GROUPS: [Group, string][] = [['reich', 'Dein Reich'], ['familie', 'Familie'], ['welt', 'Andere Reiche'], ['krieg', 'Krieg'], ['intrige', 'Heimliches'], ['selbst', 'Du selbst']];
/** Was vor der Tat zu wählen ist, in dieser Reihenfolge */
export type Ask = 'who' | 'who2' | 'realm' | 'city' | 'war' | 'n';
export interface DeedDef {
  id: string; group: Group; name: string; hint: string;
  /** Tatkraft */
  will: number;
  asks: [Ask, string][];
  /** Ohne Eintrag gibt es die Tat gerade nicht, sie wird nicht gezeigt. */
  fits(x: Ctx): boolean;
  /** Warum sie gerade nicht geht */
  off?(x: Ctx): string | undefined;
  options?(x: Ctx, key: Ask, d: Deed): [number, string][];
  plan(x: Ctx, d: Deed): Omit<Choice, 'text'>;
}

/* ---------- Nachschlagen ---------- */

const ruling = (x: Ctx) => !!x.R, guest = (x: Ctx) => !x.R;
const years = (n: number) => (n === 1 ? 'ein Jahr' : `${n} Jahre`);
/** Reiche, mit denen es gerade Kontakt gibt, die nächsten zuerst */
export function neighbors(x: Ctx): Realm[] {
  const own = x.R ?? x.H;
  if (!own) return [];
  return x.A.realms.filter((q) => { if (!alive(q) || q === own) return false; const t = x.A.ties[tieKey(own.id, q.id)]; return !!t && x.A.year - t.touch < 12; }).sort((a, b) => b.pop - a.pop);
}
const foeOf = (x: Ctx, q: Realm) => !!x.R && warOf(x.A, x.R.id).some((w) => { const i = w.sides[0].includes(x.R!.id) ? 0 : 1; return w.sides[1 - i].includes(q.id); });
const word = (m: number) => (m > 45 ? 'eng befreundet' : m > 18 ? 'freundlich' : m > -12 ? 'kühl' : m > -40 ? 'gespannt' : 'verfeindet');
const stand = (x: Ctx, q: Realm) => { const t = tie(x.A, x.R!.id, q.id); return foeOf(x, q) ? 'im Krieg' : t.pact === 'bund' ? 'verbündet' : t.pact === 'handel' ? 'Handelsvertrag' : word(t.mood); };
/** „Tochter von König Alrich von Thal“ */
export function rankText(x: Ctx, p: Person): string {
  const { A } = x, seat = seatOf(A, p), court = p.at >= 0 ? A.realms[p.at] : undefined, k = court && alive(court) ? rulerOf(A, court) : undefined;
  if (seat) return `${TITLES[seat.gov][p.sex]} von ${seat.name}`;
  if (k && court && kin(p, k)) return `${kinWord(p, k)} von ${TITLES[court.gov][k.sex]} ${calledOf(k)}, ${court.name}`;
  return `Haus ${A.houses![p.house].name}${court ? `, ${court.name}` : ''}`;
}
export const kidsOf = (x: Ctx) => (x.A.people ?? []).filter((p) => living(p) && (p.dad === x.m.id || p.mom === x.m.id)).sort((a, b) => a.born - b.born);
const family = (x: Ctx) => (x.A.people ?? []).filter((p) => living(p) && mine(x.A, p) && grown(x.A, p) && !mateOf(x.A, p) && (p === x.m || !seatOf(x.A, p)) && ageOf(x.A, p) < lifeOf(x.A, p) * 0.75);
const callMine = (x: Ctx, p: Person) => (p === x.m ? 'Du selbst' : `${kinWord(p, x.m)} ${calledOf(p)}, ${ageOf(x.A, p)}`);
/** Wer eine gute Partie wäre, die besten zuerst */
export function suitors(x: Ctx, p: Person): Person[] {
  const { A } = x, near = new Set([...neighbors(x).map((q) => q.id), (x.R ?? x.H)?.id]), value = (q: Person) => (q.sex === p.sex ? -100 : 0) + (A.houses![q.house].fame ?? 0) * 0.4 + (seatOf(A, q) ? 14 : q.at >= 0 && kin(q, rulerOf(A, A.realms[q.at]) ?? q) === 1 ? 9 : 0) + moodOf(x, q.at) * 0.12 + (near.has(q.at) ? 5 : 0) + (q.stats[0] + q.stats[1] + q.stats[2] + q.stats[4]) * 2;
  return (A.people ?? []).filter((q) => mayWed(A, p, q) && !isMe(A, q) && !mine(A, q) && Math.abs(ageOf(A, q) / lifeOf(A, q) - ageOf(A, p) / lifeOf(A, p)) < 0.27 && (q.at < 0 || near.has(q.at)) && !(x.R && q.at >= 0 && foeOf(x, A.realms[q.at])))
    .sort((a, b) => value(b) - value(a)).slice(0, 40);
}
/** Wie hoch die Hürde ist, damit diese Familie zustimmt */
export function wooing(x: Ctx, p: Person, q: Person): number {
  const { A } = x, court = q.at >= 0 ? A.realms[q.at] : undefined, k = court && alive(court) ? rulerOf(A, court) : undefined, own = k && court!.id !== (x.R ?? x.H)?.id ? moodOf(x, court!.id) : 10;
  const first = k && heirs(A, court!, k)[0] === q, high = seatOf(A, q) ? 4 : first ? 3 : k && kin(q, k) === 1 ? 1 : k && kin(q, k) ? 0 : -3, mineHigh = seatOf(A, p) ? 3 : x.R && heirs(A, x.R, x.m)[0] === p ? 2 : x.R ? 0 : -3;
  return Math.max(4, Math.min(20, Math.round(11 + high - mineHigh + Math.max(-3, Math.min(4, (A.houses![q.house].fame - A.houses![p.house].fame) / 8)) - Math.max(-4, Math.min(4, own / 14)) + (A.cultures[p.folk].race === A.cultures[q.folk].race ? 0 : 2) + (p.bast ? 2 : 0) - (p.traits.includes(21) ? 1 : 0) + (p.sex === q.sex ? 1 : 0))));
}
/** Hochzeit mit allem, was sie zwischen den Höfen bewirkt */
export function join(x: Ctx, p: Person, q: Person, grand = false): string {
  const { A } = x, from = q.at, was = p.at, own = (x.R ?? x.H)?.id, abroad = from >= 0 && from !== own && alive(A.realms[from]) ? A.realms[from] : undefined;
  wed(A, p, q);
  fame(x, 0.5 + (A.houses![q.house].fame ?? 0) * 0.04);
  let more = '';
  if (abroad && x.R) {
    const t = tie(A, x.R.id, abroad.id);
    if (grand && !t.pact && !foeOf(x, abroad)) { t.pact = 'bund'; t.since = A.year; more = ` Die Hochzeit besiegelt ein Bündnis mit {r:${abroad.id}}.`; }
  }
  tell(x, 'familie', p === x.m || abroad ? 2 : 1, `${nameRef(p)} heiratet ${nameRef(q)} aus dem Haus {h:${q.house}}.${more}`, abroad ? [abroad.id] : []);
  return `${p === x.m ? `Du heiratest ${nameRef(q)}` : `${nameRef(p)} und ${nameRef(q)} heiraten`}.${q.at !== from ? ` ${nameRef(q)} zieht an ${x.R || p === x.m ? 'deinen' : 'den'} Hof.` : p.at !== was && p.at >= 0 && p !== x.m ? ` ${nameRef(p)} zieht an den Hof von {r:${p.at}}.` : ''}${more}`;
}
/** Die Suche geht über das ganze Land. Solange sich nichts ändert, gilt das letzte Ergebnis. */
let found: { of: City[]; key: string; list: number[] } | undefined;
/** Leere Plätze im eigenen Land, die am weitesten von allen Städten liegen und Menschen ernähren */
function sites(x: Ctx): number[] {
  const { A, G } = x, towns = A.cities.filter(alive), list: [number, number][] = [], key = `${A.year}|${x.R!.id}|${A.cities.length}`;
  if (found?.of === A.cities && found.key === key) return found.list;
  for (const c of G.land) {
    if (A.owner[c] !== x.R!.id || A.pop[c] < G.area * 0.3) continue;
    let d = Infinity;
    for (const t of towns) d = Math.min(d, km(G.S, t.cell, c));
    if (d > 160) list.push([Math.min(d, 700) * (0.4 + G.fertile[c]) * (1 + 0.5 * G.river[c] + 0.4 * G.coast[c]), c]);
  }
  const out: number[] = [];
  for (const [, c] of list.sort((a, b) => b[0] - a[0])) { if (out.length >= 4) break; if (out.every((o) => km(G.S, o, c) > 250)) out.push(c); }
  found = { of: A.cities, key, list: out };
  return out;
}
const nearest = (x: Ctx, cell: number): City => x.A.cities.filter(alive).reduce((a, b) => (km(x.G.S, b.cell, cell) < km(x.G.S, a.cell, cell) ? b : a));
/** Wie sicher sich eine Person fühlt, als Zahl gegen den Würfel */
export const wary = (p: Person) => Math.round(8 + guard(p) * 7);

/** Ein Reich zieht mit Ehepartner und unverheirateten Kindern um. */
export function moveTo(x: Ctx, realm: number) {
  const { A, m } = x;
  for (const p of A.people ?? []) if (living(p) && !seatOf(A, p) && (p === m || p.id === m.mate || ((p.dad === m.id || p.mom === m.id) && !mateOf(A, p) && p.at === m.at))) p.at = realm;
  x.P.favor = 0;
}
/** Wer auffliegt, zahlt dafür. */
export function exposed(x: Ctx, victim: Person | undefined): string {
  const { A, P } = x, court = victim && victim.at >= 0 && alive(A.realms[victim.at]) ? A.realms[victim.at] : undefined;
  P.plot = undefined;
  fame(x, -4);
  if (court && court.id !== x.R?.id) { feel(x, court.id, -55); const t = x.R && tie(A, x.R.id, court.id); if (t) { t.pact = undefined; t.grudge ??= [court.id, x.R!.capital, A.year]; } }
  if (x.R) unrest(x, 0.12);
  tell(x, 'intrige', 2, `${nameRef(x.m)}${x.R ? ` von {r:${x.R.id}}` : ''} ist in eine Verschwörung${victim ? ` gegen ${nameRef(victim)}` : ''} verstrickt.`, court ? [court.id] : []);
  if (!x.R && x.H) {
    // Am fremden Hof geht es um den Kopf
    const boss = rulerOf(A, x.H), hard = boss?.traits.includes(GRAUSAM) ? 4 : boss?.traits.includes(GUETIG) ? -4 : 0, r = check(x, CHARME, 9 + hard);
    if (!r.ok) { kill(A, x.m, 'auf dem Richtplatz'); return `Man schleppt dich vor ${boss ? nameRef(boss) : 'das Gericht'}. Du redest um dein Leben, aber vergeblich.`; }
    moveTo(x, -1);
    return `Man schleppt dich vor ${boss ? nameRef(boss) : 'das Gericht'}. Du redest um dein Leben und kommst mit der Verbannung davon.`;
  }
  return 'Alle Welt weiß jetzt, was du vorhattest. Dein Ansehen leidet.';
}

/* ---------- Taten ---------- */

const WORKS_OF: [string, string, number, number][] = [['Markt und Speicher', 'Mehr Wohlstand, weniger Hunger.', 1, 9], ['Stadtmauer', 'Macht die Stadt schwerer zu erobern.', 1, 9], ['Schule', 'Dein Volk lernt schneller.', 1.5, 11], ['Wunderwerk', 'Noch in tausend Jahren spricht man davon. Bringt viel Ansehen.', 6, 14]];
const WONDERS = ['Himmelsturm', 'Großer Tempel', 'Hängende Gärten', 'Königsgrab', 'Große Bibliothek', 'Triumphbogen', 'Leuchtturm', 'Sternwarte'];

/** Was in dieser Stadt gerade gebaut werden kann. Märkte und Schulen brauchen Zeit, bis sich die nächsten lohnen. */
const works = (x: Ctx, id: number): [number, string][] => { const c = x.A.cities[id]; return WORKS_OF.map(([n], i): [number, string] => [i, n]).filter(([i]) => (i === 0 ? !tired(x, `markt:${id}`) : i === 1 ? !c.walls : i === 2 ? !tired(x, 'schule') : !c.wonder)); };

export const DEEDS: DeedDef[] = [
  { id: 'bauen', group: 'reich', name: 'Bauen lassen', hint: 'Märkte, Mauern, Schulen oder ein Wunderwerk', will: 1, asks: [['city', 'In welcher Stadt?'], ['n', 'Was soll entstehen?']], fits: ruling, off: (x) => (citiesOf(x.A, x.R!.id).some((c) => works(x, c.id).length) ? undefined : 'In deinen Städten ist gerade alles gebaut, was sie brauchen.'),
    options: (x, key, d) => key === 'city' ? citiesOf(x.A, x.R!.id).filter((c) => works(x, c.id).length).sort((a, b) => b.pop - a.pop).slice(0, 60).map((c) => [c.id, c.name + (c.id === x.R!.capital ? ' (Hauptstadt)' : '')]) : works(x, d.city ?? x.R!.capital),
    plan: (x, d) => { const c = x.A.cities[d.city!], [name, hint, cost, dc] = WORKS_OF[d.n!]; return { stat: KLUG, dc, cost, hint: `${name}: ${hint}`, go: (ok, die) => {
      if (!ok) { c.unrest += 0.05; return die === 1 ? `Der Baumeister verschwindet mit dem Geld. In {c:${c.id}} lacht man über dich.` : `Der Bau in {c:${c.id}} kommt nicht voran, und das Geld ist weg.`; }
      const k = x.A.cultures[c.culture], great = die === 20;
      if (d.n === 0) { rest(x, `markt:${c.id}`, 8); c.wealth += c.pop * (great ? 0.5 : 0.3); c.unrest = Math.max(0, c.unrest - 0.2); return `In {c:${c.id}} füllen sich Markt und Speicher.${great ? ' Händler kommen von weit her.' : ''}`; }
      if (d.n === 1) { c.walls = x.A.year; tell(x, 'bau', 1, `{c:${c.id}} bekommt eine Mauer.`); return `{c:${c.id}} hat jetzt eine Mauer.`; }
      if (d.n === 2) { rest(x, 'schule', 6); k.tech = Math.min(1.1, k.tech + (great ? 0.02 : 0.009)); tell(x, 'wissen', 1, `${nameRef(x.m)} gründet in {c:${c.id}} eine Schule.`); return `Die Schule in {c:${c.id}} öffnet ihre Tore. Dein Volk lernt dazu.`; }
      c.wonder = WONDERS[(c.id + x.A.year) % WONDERS.length]; fame(x, great ? 14 : 9);
      tell(x, 'bau', 3, `${nameRef(x.m)} von {r:${x.R!.id}} vollendet in {c:${c.id}} ein Wunderwerk: ${c.wonder}.`);
      return `Es ist vollbracht. In {c:${c.id}} steht ein Wunderwerk: ${c.wonder}.`;
    } }; } },
  { id: 'fest', group: 'reich', name: 'Ein Fest geben', hint: 'Beruhigt das Land und hebt dein Ansehen', will: 1, asks: [], fits: ruling, off: (x) => (tired(x, 'fest') ? 'Das letzte Fest ist noch nicht lange her.' : undefined),
    plan: (x) => ({ stat: CHARME, dc: 10, cost: 1.2, go: (ok, die) => {
      rest(x, 'fest', 3);
      if (!ok) { if (die === 1) { unrest(x, 0.1); fame(x, -1); return 'Das Fest endet in einer Schlägerei zwischen deinen Gästen. Noch Jahre später macht man Witze darüber.'; } unrest(x, -0.05); return 'Das Fest ist teuer und langweilig. Die Gäste gehen früh.'; }
      unrest(x, die === 20 ? -0.4 : -0.22); fame(x, die === 20 ? 3 : 1.2); for (const q of neighbors(x)) feel(x, q.id, 5);
      return die === 20 ? 'Drei Tage lang tanzt die ganze Stadt. Selbst deine Feinde loben dein Fest.' : 'Es wird gegessen, getanzt und gelacht. Das Land ist dir gewogen.';
    } }) },
  { id: 'reise', group: 'reich', name: 'Eine unruhige Stadt besuchen', hint: 'Bevor daraus ein Aufstand wird', will: 1, asks: [['city', 'Welche Stadt?'], ['n', 'Wie trittst du auf?']], fits: ruling, off: (x) => (citiesOf(x.A, x.R!.id).some((c) => c.unrest > 0.2) ? undefined : 'Überall ist es ruhig.'),
    options: (x, key) => key === 'city' ? citiesOf(x.A, x.R!.id).filter((c) => c.unrest > 0.2).sort((a, b) => b.unrest - a.unrest).slice(0, 20).map((c) => [c.id, `${c.name}, ${c.unrest > 0.9 ? 'kurz vor dem Aufstand' : c.unrest > 0.5 ? 'sehr unruhig' : 'unruhig'}`]) : [[0, 'Zuhören und versprechen'], [1, 'Mit Soldaten durchgreifen']],
    plan: (x, d) => { const c = x.A.cities[d.city!], hard = d.n === 1; return { stat: hard ? KAMPF : CHARME, dc: Math.round(8 + c.unrest * 5), hint: hard ? 'Wirkt gründlich, macht dich aber nicht beliebt.' : 'Wirkt sanft und hält länger.', go: (ok, die) => {
      if (ok) { c.unrest = Math.max(0, c.unrest - (hard ? 0.9 : die === 20 ? 1.2 : 0.6)); if (hard) { fame(x, -0.5); unrest(x, 0.03); return `In {c:${c.id}} herrscht wieder Ruhe. Es ist eine ängstliche Ruhe.`; } return `Du hörst dir in {c:${c.id}} jede Klage an. Am Ende jubeln sie dir zu.`; }
      c.unrest = Math.min(1.4, c.unrest + (die === 1 ? 0.5 : hard ? 0.3 : 0.05));
      return hard ? `Deine Soldaten gehen in {c:${c.id}} zu weit. Jetzt sind alle gegen dich.` : `In {c:${c.id}} glaubt dir niemand ein Wort.`;
    } }; } },
  { id: 'rat', group: 'reich', name: 'Einen klugen Kopf suchen', hint: 'Holt jemanden mit einer besonderen Gabe an deinen Hof', will: 1, asks: [['n', 'Wofür?']], fits: ruling, off: (x) => (tired(x, 'rat') ? 'Deine Boten sind noch unterwegs.' : undefined),
    options: () => POSTS.map(([a, b], i): [number, string] => [i, `${a} oder ${b}, stark in ${STATS[i === LEIB ? KLUG : i]}`]),
    plan: (x, d) => ({ stat: CHARME, dc: 10, cost: 0.6, go: (ok, die) => {
      rest(x, 'rat', 3);
      if (!ok) return die === 1 ? 'Ein Schwindler lebt drei Monate auf deine Kosten und verschwindet mit dem Silber.' : 'Niemand Brauchbares will an deinen Hof.';
      const n = d.n!, p = noble(x.A, x.T, x.R!.culture, x.R!.id, undefined, 0.32), s = n === LEIB ? KLUG : n;
      p.stats[s] = Math.max(p.stats[s], die === 20 ? 1 : 0.7 + die * 0.012);
      const last = person(x.A, x.P.council[n] ?? undefined);
      if (!living(last) || last.stats[s] < p.stats[s]) x.P.council[n] = p.id;
      return `${nameRef(p)} kommt an deinen Hof. ${STATS[s]} ${score(p.stats[s])}, das sieht man nicht oft.${x.P.council[n] === p.id ? ` Ab jetzt berät dich ${nameRef(p)}.` : ''}`;
    } }) },
  { id: 'gruenden', group: 'reich', name: 'Eine Stadt gründen', hint: 'Schickt Siedler in leeres Land deines Reichs', will: 2, asks: [['n', 'Wo?']], fits: ruling, off: (x) => (tired(x, 'gruenden') ? 'Deine Siedler sind gerade erst angekommen.' : x.A.cities.length > 60000 || !sites(x).length ? 'In deinem Land ist kein guter Platz mehr frei.' : undefined),
    options: (x) => sites(x).map((c) => { const t = nearest(x, c); return [c, `${Math.round(km(x.G.S, t.cell, c) / 10) * 10} km von ${t.name}${x.G.coast[c] ? ', an der Küste' : x.G.river[c] ? ', an einem Fluss' : ''}`]; }),
    plan: (x, d) => ({ stat: KLUG, dc: 10, cost: 1.5, go: (ok, die) => {
      rest(x, 'gruenden', 6);
      if (!ok) return die === 1 ? 'Die Siedler verirren sich in der Wildnis. Nur wenige kehren zurück.' : 'Nach einem harten Winter geben die Siedler auf und kehren heim.';
      const c = addCity(x.A, x.G, x.T, d.n!, x.R!.culture, x.R!.id);
      c.pop = die === 20 ? 4000 : 1800; c.wealth = 400; c.faith = x.R!.faith; c.under = [[x.A.year, x.R!.id]]; x.R!.cities++; x.A.dirty = true;
      fame(x, 1); tell(x, 'stadt', 2, `${nameRef(x.m)} von {r:${x.R!.id}} gründet {c:${c.id}}.`);
      return `Am Abend brennen die ersten Feuer. Die Siedler nennen den Ort {c:${c.id}}.`;
    } }) },

  { id: 'antrag', group: 'familie', name: 'Um eine Hand anhalten', hint: 'Für dich oder jemanden aus deiner Familie', will: 1, asks: [['who', 'Wer soll heiraten?'], ['who2', 'Wen?']], fits: () => true, off: (x) => (family(x).length ? undefined : 'In deiner Familie ist gerade niemand frei.'),
    options: (x, key, d) => { if (key === 'who') return family(x).map((p) => [p.id, callMine(x, p)]); const p = person(x.A, d.who); return [...(p ? suitors(x, p).map((q): [number, string] => [q.id, `${calledOf(q)}, ${ageOf(x.A, q)}, ${rankText(x, q)}`]) : []), [-1, 'Jemand aus einem kleinen Haus']]; },
    plan: (x, d) => {
      const { A } = x, p = person(A, d.who)!, q = d.who2 === -1 ? undefined : person(A, d.who2);
      if (!q) return { hint: 'Sagt sicher zu. Ein großer Name kommt so nicht in die Familie.', go: () => join(x, p, noble(A, x.T, p.folk, p.at, p.sex ? 0 : 1, Math.min(0.6, Math.max(0.28, ageOf(A, p) / lifeOf(A, p))))) };
      const key = `antrag:${q.id}`;
      return { stat: CHARME, dc: wooing(x, p, q), off: tired(x, key) ? 'Diese Familie hat gerade erst abgelehnt.' : undefined, hint: q.at >= 0 && q.at !== (x.R ?? x.H)?.id ? 'Eine Hochzeit bringt beide Höfe näher. Bei einem sehr guten Wurf entsteht gleich ein Bündnis.' : undefined, go: (ok, die) => {
        if (ok) return join(x, p, q, die >= 17);
        rest(x, key, 3); if (q.at >= 0 && die === 1) feel(x, q.at, -12);
        return die === 1 ? `Dein Bote vergreift sich im Ton. Die Familie von ${nameRef(q)} ist tief gekränkt.` : `Die Familie von ${nameRef(q)} lehnt höflich ab.`;
      } };
    } },
  { id: 'erziehen', group: 'familie', name: 'Ein Kind unterrichten', hint: 'Du gibst weiter, was du selbst gut kannst', will: 1, asks: [['who', 'Welches Kind?'], ['n', 'Worin?']], fits: (x) => (x.A.people ?? []).some((p) => pupil(x, p)), off: (x) => ((x.A.people ?? []).some((p) => pupil(x, p) && !tired(x, `lehre:${p.id}`)) ? undefined : 'Die Kinder brauchen erst einmal eine Pause.'),
    options: (x, key) => key === 'who' ? (x.A.people ?? []).filter((p) => pupil(x, p) && !tired(x, `lehre:${p.id}`)).map((p) => [p.id, `${calledOf(p)}, ${ageOf(x.A, p)}`]) : STATS.map((n, i) => [i, n]),
    plan: (x, d) => { const c = person(x.A, d.who)!, n = d.n!; return { stat: n, dc: 10, hint: `${calledOf(c)} hat ${STATS[n]} ${score(c.stats[n])}.`, go: (ok, die) => {
      rest(x, `lehre:${c.id}`, 2);
      if (ok) { learn(c, n, die === 20 ? 3 : 1.5); return `${nameRef(c)} lernt schnell.${die === 20 ? ` Die Lehrer staunen, so ein Talent haben sie noch nicht gesehen.` : ''}`; }
      if (die === 1) { learn(c, n, -1); return `${nameRef(c)} weint, und du verlierst die Geduld. So wird das nichts.`; }
      return `${nameRef(c)} schaut lieber aus dem Fenster.`;
    } }; } },
  { id: 'erbrecht', group: 'familie', name: 'Das Erbrecht ändern', hint: 'Bestimmt, wer nach dir herrscht', will: 1, asks: [['n', 'Wer soll erben?']], fits: (x) => !!x.R && inherits(x.R.gov), off: (x) => (tired(x, 'erbrecht') ? 'Erst vor Kurzem wurde darüber gestritten.' : undefined),
    options: (x) => LAWS.flatMap((l, i) => (i === 0 || i === 3 ? LINES.map((v, j): [number, string] => [i * 3 + j, `${l}, ${v}`]) : [[i * 3, l] as [number, string]])).filter(([n]) => n !== (x.R!.law ?? 0) * 3 + ((x.R!.law ?? 0) % 3 ? 0 : x.R!.line ?? 0)),
    plan: (x, d) => { const law = Math.floor(d.n! / 3), line = d.n! % 3, first = heirs(x.A, { ...x.R!, law, line }, x.m).find((p) => !seatOf(x.A, p)); return { stat: CHARME, dc: 10 + Math.min(4, Math.floor(x.R!.cities / 8)), hint: first ? `Dann stünde ${calledOf(first)} an erster Stelle.` : 'Im Augenblick gäbe es niemanden, der erben könnte.', go: (ok, die) => {
      rest(x, 'erbrecht', 5);
      if (!ok) { unrest(x, die === 1 ? 0.2 : 0.06); return 'Die Großen des Landes schütteln die Köpfe. Alles bleibt, wie es ist.'; }
      x.R!.law = law; if (law % 3 === 0) x.R!.line = line;
      tell(x, 'herrscher', 1, `${nameRef(x.m)} ändert das Erbrecht von {r:${x.R!.id}}: ${LAWS[law]}.`);
      return `So sei es: ${LAWS[law]}.`;
    } }; } },
  { id: 'adoptieren', group: 'familie', name: 'Ein Kind annehmen', hint: 'Gehört danach zu deinem Haus und kann dich beerben', will: 1, asks: [['who', 'Wen?']], fits: (x) => grown(x.A, x.m) && !kidsOf(x).some((p) => !p.bast),
    options: (x) => [[-1, 'Ein Waisenkind aus der Stadt'], ...(x.A.people ?? []).filter((p) => living(p) && p.at === x.m.at && p.id !== x.m.mate && !seatOf(x.A, p) && !mateOf(x.A, p) && p.dad !== x.m.id && p.mom !== x.m.id && p.born - x.m.born > lifeOf(x.A, x.m) * 0.22).map((p): [number, string] => [p.id, `${calledOf(p)}, ${ageOf(x.A, p)}, ${rankText(x, p)}`])],
    plan: (x, d) => ({ stat: CHARME, dc: d.who === -1 ? 6 : 10, go: (ok) => {
      if (!ok) return 'Daraus wird nichts. Der Hof findet Blut wichtiger als Herz.';
      const { A, m } = x, p = d.who === -1 ? addPerson(A, x.T, { folk: m.folk, house: m.house, born: Math.round(A.year - lifeOf(A, m) * 0.12), at: m.at }) : person(A, d.who)!;
      p.house = m.house; delete p.dad; delete p.mom; delete p.bast; if (m.sex) p.mom = m.id; else p.dad = m.id;
      const k = mateOf(A, m); if (k && k.sex !== m.sex) { if (k.sex) p.mom = k.id; else p.dad = k.id; k.kids++; }
      m.kids++; p.old = [m.dad, m.mom].filter((v) => v !== undefined);
      tell(x, 'familie', 1, `${nameRef(m)} nimmt ${nameRef(p)} als eigenes Kind an.`);
      return `${nameRef(p)} gehört jetzt zu deiner Familie.`;
    } }) },
  { id: 'anerkennen', group: 'familie', name: 'Ein uneheliches Kind anerkennen', hint: 'Damit erbt es wie seine Geschwister', will: 1, asks: [['who', 'Welches Kind?']], fits: (x) => kidsOf(x).some((p) => p.bast),
    options: (x) => kidsOf(x).filter((p) => p.bast).map((p) => [p.id, `${calledOf(p)}, ${ageOf(x.A, p)}`]),
    plan: (x, d) => { const c = person(x.A, d.who)!; return { stat: CHARME, dc: 10, go: (ok) => { if (!ok) { fame(x, -1); return `Der Hof tuschelt. ${nameRef(c)} gilt weiter als ${by(c, 'Bastard', 'Bastardin')}.`; } delete c.bast; tell(x, 'familie', 1, `${nameRef(x.m)} erkennt ${nameRef(c)} als ${by(c, 'Sohn', 'Tochter')} an.`); return `Vor allen Leuten nennst du ${nameRef(c)} ${by(c, 'deinen Sohn', 'deine Tochter')}.`; } }; } },

  { id: 'bote', group: 'welt', name: 'Geschenke schicken', hint: 'Verbessert das Verhältnis zu einem Reich', will: 1, asks: [['realm', 'Wohin?']], fits: ruling, off: (x) => (neighbors(x).some((q) => !foeOf(x, q)) ? undefined : 'Es gibt niemanden, mit dem du reden könntest.'),
    options: (x) => neighbors(x).filter((q) => !foeOf(x, q)).map((q) => [q.id, `${q.name}, ${stand(x, q)}`]),
    plan: (x, d) => ({ stat: CHARME, dc: Math.round(9 + Math.max(-2, Math.min(5, -moodOf(x, d.realm!) / 14))), cost: 0.4, go: (ok, die) => {
      feel(x, d.realm!, ok ? (die === 20 ? 40 : 14 + die * 0.6) : die === 1 ? -18 : -2);
      const k = rulerOf(x.A, x.A.realms[d.realm!]);
      return ok ? `${k ? nameRef(k) : 'Der Hof'} von {r:${d.realm}} freut sich über deine Geschenke.` : die === 1 ? `Ausgerechnet dieses Geschenk gilt in {r:${d.realm}} als böses Zeichen. Man fühlt sich verhöhnt.` : `In {r:${d.realm}} nimmt man deine Geschenke und vergisst sie.`;
    } }) },
  { id: 'vertrag', group: 'welt', name: 'Einen Vertrag aushandeln', hint: 'Handel bringt Geld, Verbündete kommen im Krieg zu Hilfe', will: 1, asks: [['realm', 'Mit wem?'], ['n', 'Was für einen?']], fits: ruling, off: (x) => (neighbors(x).some((q) => !foeOf(x, q) && tie(x.A, x.R!.id, q.id).pact !== 'bund') ? undefined : 'Es gibt niemanden, mit dem noch etwas zu vereinbaren wäre.'),
    options: (x, key, d) => key === 'realm' ? neighbors(x).filter((q) => !foeOf(x, q) && tie(x.A, x.R!.id, q.id).pact !== 'bund').map((q) => [q.id, `${q.name}, ${stand(x, q)}`]) : d.realm !== undefined && tie(x.A, x.R!.id, d.realm).pact ? [[1, 'Bündnis']] : [[0, 'Handelsvertrag'], [1, 'Bündnis']],
    plan: (x, d) => { const { A } = x, q = A.realms[d.realm!], t = tie(A, x.R!.id, q.id), bund = d.n === 1, k = rulerOf(A, q), related = !!k && (A.people ?? []).some((p) => living(p) && p.at === q.id && mine(A, p)), enemy = warOf(A, q.id).some((w) => w.sides.flat().some((r) => r !== q.id && moodOf(x, r) < -30)); return {
      stat: CHARME, dc: Math.round((bund ? 15 : 11) - Math.max(-6, Math.min(6, t.mood / 8))), plus: [['Verwandt', related ? 3 : 0], ['Gemeinsamer Feind', enemy ? 2 : 0]], off: tired(x, `vertrag:${q.id}`) ? 'Dort will man gerade nicht verhandeln.' : undefined, go: (ok, die) => {
        if (!ok) { rest(x, `vertrag:${q.id}`, 2); feel(x, q.id, die === 1 ? -15 : -2); return die === 1 ? `Die Verhandlungen mit {r:${q.id}} enden im Streit.` : `{r:${q.id}} will sich nicht binden.`; }
        t.pact = bund ? 'bund' : 'handel'; t.since = A.year; t.mood = Math.max(t.mood, bund ? 40 : 22); fame(x, bund ? 1 : 0.4);
        tell(x, 'bund', bund ? 2 : 1, bund ? `{r:${x.R!.id}} und {r:${q.id}} verbünden sich.` : `{r:${x.R!.id}} und {r:${q.id}} schließen einen Handelsvertrag.`, [q.id]);
        return bund ? `{r:${q.id}} steht jetzt an deiner Seite.` : `Der Handel mit {r:${q.id}} blüht auf.`;
      } }; } },
  { id: 'kuendigen', group: 'welt', name: 'Einen Vertrag brechen', hint: 'Damit bist du frei, aber niemand vergisst es', will: 0, asks: [['realm', 'Welchen?']], fits: (x) => !!x.R && neighbors(x).some((q) => tie(x.A, x.R!.id, q.id).pact),
    options: (x) => neighbors(x).filter((q) => tie(x.A, x.R!.id, q.id).pact).map((q) => [q.id, `${q.name}, ${stand(x, q)}`]),
    plan: (x, d) => ({ go: () => { const t = tie(x.A, x.R!.id, d.realm!); t.pact = undefined; feel(x, d.realm!, -28); fame(x, -1.5); tell(x, 'bund', 1, `{r:${x.R!.id}} kündigt den Vertrag mit {r:${d.realm}}.`, [d.realm!]); return `In {r:${d.realm}} nennt man dich jetzt wortbrüchig.`; } }) },
  { id: 'huldigen', group: 'welt', name: 'Unterwerfung verlangen', hint: 'Kleine Nachbarn schließen sich vielleicht ohne Krieg an', will: 2, asks: [['realm', 'Wen?'], ['n', 'Wie?']], fits: ruling, off: (x) => (small(x).length ? undefined : 'Keiner deiner Nachbarn ist klein genug, um sich zu beugen.'),
    options: (x, key) => key === 'realm' ? small(x).map((q) => [q.id, `${q.name}, ${q.cities === 1 ? 'eine Stadt' : `${q.cities} Städte`}, ${stand(x, q)}`]) : [[0, 'Mit Drohungen'], [1, 'Mit Versprechen']],
    plan: (x, d) => { const { A } = x, q = A.realms[d.realm!], might = power(A, x.R!) / (power(A, q) + 1), soft = d.n === 1; return {
      stat: soft ? CHARME : KAMPF, dc: Math.round(17 + Math.min(4, q.cities / 2) - Math.min(6, soft ? moodOf(x, q.id) / 9 : Math.log2(might) * 1.6) - (q.culture === x.R!.culture ? 2 : 0)), off: tired(x, `huldigen:${q.id}`) ? 'Die Antwort von neulich gilt noch.' : undefined, go: (ok, die) => {
        if (!ok) { rest(x, `huldigen:${q.id}`, 6); feel(x, q.id, die === 1 ? -50 : soft ? -8 : -25); return die === 1 ? `{r:${q.id}} schickt dir deinen Boten barfuß zurück. Alle Nachbarn lachen.` : `{r:${q.id}} bleibt lieber frei.`; }
        const n = q.cities; tell(x, 'reich', n > 3 ? 3 : 2, `{r:${q.id}} beugt sich ${nameRef(x.m)} und geht ohne Krieg in {r:${x.R!.id}} auf.`, [q.id]);
        absorb(A, q.id, x.R!.id); paintOwners(A, x.G); fame(x, 2 + n); for (const o of neighbors(x)) feel(x, o.id, -5);
        return `{r:${q.id}} öffnet dir die Tore. ${n === 1 ? 'Eine Stadt gehört' : `${n} Städte gehören`} jetzt zu deinem Reich.`;
      } }; } },
  { id: 'anspruch', group: 'welt', name: 'Einen Thron beanspruchen', hint: 'Gibt dir einen Grund, um die Krone selbst zu kämpfen', will: 1, asks: [['realm', 'Welchen?']], fits: ruling, off: (x) => (neighbors(x).some((q) => inherits(q.gov) && tie(x.A, x.R!.id, q.id).claim !== x.R!.id) ? undefined : 'Es gibt keinen Thron in Reichweite.'),
    options: (x) => neighbors(x).filter((q) => inherits(q.gov) && tie(x.A, x.R!.id, q.id).claim !== x.R!.id).map((q) => [q.id, `${q.name}, ${related(x, q) ? 'mit dir verwandt' : stand(x, q)}`]),
    plan: (x, d) => { const q = x.A.realms[d.realm!], rel = related(x, q); return { stat: rel ? KLUG : LIST, dc: rel ? 9 : 14, cost: 0.4, hint: rel ? 'Ihr habt gemeinsame Vorfahren. Das lässt sich belegen.' : 'Ihr seid nicht verwandt. Jemand müsste alte Urkunden fälschen.', off: tired(x, `anspruch:${q.id}`) ? 'Deine Schreiber suchen noch.' : undefined, go: (ok, die) => {
      rest(x, `anspruch:${q.id}`, 4);
      if (!ok) { if (die === 1 || !rel) feel(x, q.id, -16); return rel ? 'Die alten Bücher geben nichts her.' : 'Die Fälschung ist so schlecht, dass man darüber lacht.'; }
      const t = tie(x.A, x.R!.id, q.id); t.claim = x.R!.id; t.claimed = x.A.year; feel(x, q.id, -20);
      tell(x, 'herrscher', 1, `${nameRef(x.m)} von {r:${x.R!.id}} erhebt Anspruch auf den Thron von {r:${q.id}}.`, [q.id]);
      return `Vor Zeugen verliest dein Herold deinen Anspruch auf den Thron von {r:${q.id}}. Jetzt hättest du einen Kriegsgrund.`;
    } }; } },

  { id: 'krieg', group: 'krieg', name: 'Krieg erklären', hint: 'Der Wurf zeigt, wie gut dein Heer vorbereitet ist', will: 2, asks: [['realm', 'Gegen wen?'], ['n', 'Warum?']], fits: ruling, off: (x) => (targets(x).length ? undefined : 'Kein Nachbar, gegen den du ziehen könntest. Verbündete und Waffenruhen halten dich zurück.'),
    options: (x, key, d) => key === 'realm' ? targets(x).map((q) => { const f = power(x.A, q) / (power(x.A, x.R!) + 1); return [q.id, `${q.name}, ${f > 1.6 ? 'viel stärker als du' : f > 1.1 ? 'stärker als du' : f > 0.8 ? 'etwa gleich stark' : f > 0.45 ? 'schwächer als du' : 'viel schwächer als du'}`]; }) : d.realm === undefined ? [] : [...reasons(x, d.realm).map((m, i): [number, string] => [i, REASONS[m.reason] ?? 'Ein alter Streit']), [-1, 'Ohne Grund, einfach erobern']],
    plan: (x, d) => { const { A } = x, q = A.realms[d.realm!], m = d.n! >= 0 ? reasons(x, q.id)[d.n!] : undefined; return { stat: KAMPF, dc: 11, plus: [['Ohne Grund', m ? 0 : -3]], hint: m ? undefined : 'Alle Nachbarn werden dir misstrauen, und dein Volk murrt.', go: (ok, die) => {
      const w = startWar(A, x.T, x.R!.id, q.id, m?.reason ?? 'beute', m?.why ?? `${nameRef(x.m)} will schlicht mehr Land.`, m?.goal);
      if (!m) { unrest(x, 0.12); for (const o of neighbors(x)) feel(x, o.id, -14); }
      x.P.fronts[w.id] = { plan: 0, hit: 1, hold: 1 }; x.R!.army *= ok ? (die === 20 ? 1.35 : 1.15) : die === 1 ? 0.75 : 0.95;
      const allies = w.sides[0].length - 1;
      return `${ok ? 'Dein Heer steht bereit, ehe der Gegner es merkt.' : die === 1 ? 'Der Nachschub kommt nicht, und viele Männer und Frauen laufen davon.' : 'Es fehlt an Karren, Brot und Stiefeln, aber es geht los.'}${allies ? ` ${allies === 1 ? 'Ein Verbündeter zieht' : `${allies} Verbündete ziehen`} mit dir.` : ''} Wähle unten einen Schlachtplan.`;
    } }; } },
  { id: 'frieden', group: 'krieg', name: 'Über Frieden verhandeln', hint: 'Je besser der Krieg steht, desto leichter', will: 1, asks: [['war', 'Welcher Krieg?'], ['n', 'Was bietest du an?']], fits: (x) => leading(x).length > 0,
    options: (x, key, d) => key === 'war' ? leading(x).map((w) => { const s = tally(x, w); return [w.id, `gegen ${x.A.realms[w.sides[side(x, w) ? 0 : 1][0]].name}, ${Math.abs(s) < 1 ? 'unentschieden' : s > 0 ? 'du bist im Vorteil' : 'du bist im Nachteil'}`]; }) : [[0, 'Jeder behält, was er hat'], ...(d.war !== undefined && tally(x, x.A.wars[d.war]) >= 1 ? [[1, 'Der Gegner zahlt Tribut'] as [number, string]] : []), [2, 'Du zahlst Tribut']],
    plan: (x, d) => { const { A } = x, w = A.wars[d.war!], s = side(x, w), foe = A.realms[w.sides[1 - s][0]], me_ = tally(x, w); return { stat: CHARME, dc: Math.round((d.n === 2 ? 8 : d.n === 1 ? 14 : 12) - Math.max(-6, Math.min(6, me_ * 1.6)) - Math.min(4, foe.tired * 4)), cost: d.n === 2 ? 2.5 : undefined, off: tired(x, `frieden:${w.id}`) ? 'Der Gegner will gerade nicht reden.' : undefined, go: (ok, die) => {
      if (!ok) { rest(x, `frieden:${w.id}`, 1); if (d.n === 2) x.R!.gold += price(x, 2.5); return die === 1 ? `Dein Bote kommt ohne Pferd und ohne Hut zurück. {r:${foe.id}} will weiterkämpfen.` : `{r:${foe.id}} lehnt ab.`; }
      if (d.n === 1) w.score = (s ? -1 : 1) * Math.max(1, Math.abs(w.score)); else if (d.n === 2) foe.gold += price(x, 2.5);
      endWar(A, x.T, w, d.n !== 1);
      if (d.n === 1) fame(x, 2);
      return d.n === 1 ? `{r:${foe.id}} zahlt, und du hast gesiegt.` : `Ihr legt die Waffen nieder. Der Krieg mit {r:${foe.id}} ist vorbei.`;
    } }; } },
  { id: 'soeldner', group: 'krieg', name: 'Söldner anwerben', hint: 'Das Heer wächst sofort', will: 1, asks: [], fits: ruling, off: (x) => (tired(x, 'soeldner') ? 'Im Augenblick ist niemand mehr anzuwerben.' : undefined),
    plan: (x) => ({ cost: 1.8, go: () => { rest(x, 'soeldner', 2); const n = Math.round(200 + x.R!.pop * 0.0028); x.R!.army += n; return `Raue Gesellen ziehen in dein Lager ein. Dein Heer wächst um ${n > 2000 ? `${Math.round(n / 1000)} Tausend` : n}.`; } }) },

  { id: 'mord', group: 'intrige', name: 'Einen Mord planen', hint: 'Ein Komplott über mehrere Jahre. Je länger du vorbereitest, desto besser stehen die Würfel', will: 1, asks: [['who', 'Wer soll sterben?']], fits: (x) => !x.P.plot, options: (x) => victims(x).map((p) => [p.id, `${calledOf(p)}, ${ageOf(x.A, p)}, ${rankText(x, p)}`]), off: (x) => (victims(x).length ? undefined : 'Niemand steht dir im Weg.'),
    plan: (x, d) => { const p = person(x.A, d.who)!; return { hint: `${calledOf(p)} ist ${wary(p) > 14 ? 'sehr vorsichtig' : wary(p) > 12 ? 'wachsam' : 'arglos'}.`, go: () => { x.P.plot = { id: 'mord', who: p.id, since: x.A.year, step: 0, seen: 0 }; return `Leise fragst du herum, wer ${nameRef(p)} nicht leiden kann. Es melden sich mehr, als du dachtest.`; } }; } },
  { id: 'umsturz', group: 'intrige', name: 'Einen Umsturz planen', hint: 'Der Thron dieses Hofs könnte deiner sein', will: 1, asks: [], fits: (x) => guest(x) && !!x.H && !x.P.plot && grown(x.A, x.m),
    plan: (x) => { const k = rulerOf(x.A, x.H!)!; return { hint: `${calledOf(k)} sitzt ${wary(k) > 13 ? 'fest' : 'nicht sehr fest'} auf dem Thron.`, go: () => { x.P.plot = { id: 'umsturz', who: k.id, since: x.A.year, step: 0, seen: 0 }; return `Nachts, bei verhängten Fenstern, redet ihr zum ersten Mal über ein Leben ohne ${nameRef(k)}.`; } }; } },
  { id: 'aufstand', group: 'intrige', name: 'Eine Stadt aufwiegeln', hint: 'Sammle Getreue, bis die Stadt sich erhebt', will: 1, asks: [['city', 'Welche Stadt?']], fits: (x) => !x.P.plot && grown(x.A, x.m), off: (x) => (restless(x).length ? undefined : 'Nirgends ist die Stimmung schlecht genug.'),
    options: (x) => restless(x).map((c) => [c.id, `${c.name} (${x.A.realms[c.realm].name}), ${c.unrest > 0.7 ? 'brodelt' : c.unrest > 0.35 ? 'unzufrieden' : 'noch ruhig'}`]),
    plan: (x, d) => ({ hint: x.R ? 'Gelingt es, schließt sich die Stadt deinem Reich an.' : 'Gelingt es, wirst du dort gekrönt.', go: () => { x.P.plot = { id: 'aufstand', city: d.city, since: x.A.year, step: 0, seen: 0 }; return `In den Schenken von {c:${d.city}} erzählt man sich plötzlich nur Gutes über dich.`; } }) },
  { id: 'zuschlagen', group: 'intrige', name: 'Jetzt zuschlagen', hint: 'Der entscheidende Wurf', will: 1, asks: [['n', 'Wie?']], fits: (x) => !!x.P.plot,
    options: (x) => (x.P.plot!.id === 'umsturz' ? [[0, 'Verbannen'], [1, 'Töten']] : x.P.plot!.id === 'mord' ? [[0, 'Mit Gift'], [1, 'Mit dem Dolch']] : [[0, 'Mit einer Rede'], [1, 'Mit der Waffe in der Hand']]),
    plan: (x, d) => strike(x, d.n!) },
  { id: 'abblasen', group: 'intrige', name: 'Die Sache abblasen', hint: 'Alle Spuren verschwinden', will: 0, asks: [], fits: (x) => !!x.P.plot, plan: (x) => ({ go: () => { x.P.plot = undefined; return 'Du verbrennst die Briefe. Es ist nie etwas gewesen.'; } }) },
  { id: 'spion', group: 'intrige', name: 'Einen Spion schicken', hint: 'Sabotage, Unruhe, gestohlenes Wissen oder ein Kaperbrief', will: 1, asks: [['realm', 'Wohin?'], ['n', 'Was soll er tun?']], fits: ruling, off: (x) => (tired(x, 'spion') ? 'Dein Spion ist noch unterwegs.' : neighbors(x).some((q) => missions(x, q.id).length) ? undefined : 'Es gibt gerade nichts auszuspähen.'),
    options: (x, key, d) => key === 'realm' ? neighbors(x).filter((q) => missions(x, q.id).length).map((q) => [q.id, `${q.name}, ${stand(x, q)}`]) : d.realm === undefined ? [] : missions(x, d.realm),
    plan: (x, d) => { const m = MISSIONS[d.n!], k = rulerOf(x.A, x.A.realms[d.realm!]); return { stat: LIST, dc: 11 + (k ? Math.max(0, bonus(k.stats[LIST])) : 0), cost: 0.4, hint: m.hint, go: (ok, die) => {
      rest(x, 'spion', 2);
      const caught = ok ? die < 9 : die < 11;
      spy(x.A, x.T, m.id, x.R!.id, d.realm!, { done: ok, caught });
      return `${ok ? `Der Auftrag in {r:${d.realm}} gelingt.` : `Der Auftrag in {r:${d.realm}} misslingt.`} ${caught ? 'Leider hat man deinen Spion gefasst, und jeder weiß, wer ihn geschickt hat.' : 'Niemand hat etwas bemerkt.'}`;
    } }; } },
  { id: 'spitzel', group: 'intrige', name: 'Spitzel ausschicken', hint: 'Schützt dich ein paar Jahre vor Gift und Verrat', will: 1, asks: [], fits: () => true, off: (x) => ((x.P.watch ?? 0) > x.A.year ? `Deine Leute passen noch ${years(x.P.watch! - x.A.year)} auf.` : undefined),
    plan: (x) => ({ stat: LIST, dc: 9, cost: x.R ? 0.5 : undefined, go: (ok, die) => { if (!ok) return die === 1 ? 'Deine Spitzel lassen sich gleich am ersten Abend erkennen. Peinlich.' : 'Deine Spitzel hören nur Klatsch.'; x.P.watch = x.A.year + Math.round((die === 20 ? 12 : 6) * slow(x.A, x.m) ** 0.5); return 'In jeder Küche und in jedem Stall sitzt jetzt jemand, der dir berichtet.'; } }) },

  { id: 'dienst', group: 'selbst', name: 'Dem Hof dienen', hint: 'Gewinnt die Gunst des Throns', will: 1, asks: [['n', 'Womit?']], fits: (x) => guest(x) && !!x.H, off: (x) => (x.P.favor >= 10 ? 'Mehr Gunst gibt es nicht.' : undefined),
    options: () => [[KAMPF, 'Im Heer'], [KLUG, 'In der Verwaltung'], [CHARME, 'Als Gesandtschaft']],
    plan: (x, d) => ({ stat: d.n!, dc: 10, hint: `Gunst bisher: ${Math.round(x.P.favor)} von 10.`, go: (ok, die) => { favor(x, ok ? (die === 20 ? 4 : 2) : die === 1 ? -3 : -0.5); if (ok) fame(x, 0.8); const k = rulerOf(x.A, x.H!); return ok ? `${k ? nameRef(k) : 'Der Hof'} lobt dich vor allen anderen.` : die === 1 ? 'Deinetwegen geht alles schief, und jeder weiß es.' : 'Niemand bemerkt deine Mühe.'; } }) },
  { id: 'lehen', group: 'selbst', name: 'Um eine eigene Stadt bitten', hint: 'Der erste Schritt zum eigenen Reich', will: 2, asks: [['city', 'Um welche?']], fits: (x) => guest(x) && !!x.H && grown(x.A, x.m), off: (x) => (x.H!.cities < 3 ? 'Dieses Reich ist zu klein, um etwas abzugeben.' : x.P.favor < 4 ? 'Dafür brauchst du mehr Gunst am Hof, mindestens 4.' : undefined),
    options: (x) => citiesOf(x.A, x.H!.id).filter((c) => c.id !== x.H!.capital).sort((a, b) => a.pop - b.pop).slice(0, 8).map((c) => [c.id, c.name]),
    plan: (x, d) => ({ stat: CHARME, dc: Math.round(18 - x.P.favor), go: (ok, die) => {
      const { A, T, G, m } = x, H = x.H!, c = A.cities[d.city!];
      if (!ok) { favor(x, die === 1 ? -5 : -1.5); return 'Man lacht freundlich und wechselt das Thema.'; }
      const n = addRealm(A, T, c, undefined, m); handOver(A, c, n.id); n.gov = 1; n.cities = 1; H.cities--; x.P.favor = 0; checkRealm(A, T, H.id); paintOwners(A, G);
      const t = tie(A, H.id, n.id); t.pact = 'bund'; t.since = A.year; t.mood = 45; t.touch = A.year;
      tell({ ...x, R: n }, 'reich', 2, `${nameRef(m)} erhält für treue Dienste {c:${c.id}} und regiert dort als {r:${n.id}}.`, [H.id]);
      return `Man reicht dir den Schlüssel von {c:${c.id}}. Du hast ein eigenes Reich: {r:${n.id}}.`;
    } }) },
  { id: 'umziehen', group: 'selbst', name: 'An einen anderen Hof ziehen', hint: 'Ehepartner und Kinder kommen mit', will: 1, asks: [['realm', 'Wohin?']], fits: guest,
    options: (x) => { const near = neighbors(x); return (near.length ? near : x.A.realms.filter((q) => alive(q) && q.culture === x.m.folk).concat(x.A.realms.filter((q) => alive(q) && q.culture !== x.m.folk)).slice(0, 20)).map((q) => [q.id, `${q.name}, ${q.cities === 1 ? 'eine Stadt' : `${q.cities} Städte`}`]); },
    plan: (x, d) => ({ stat: CHARME, dc: 8, go: (ok) => { if (!ok) return `Der Hof von {r:${d.realm}} hat keinen Platz für dich.`; moveTo(x, d.realm!); x.P.plot = undefined; tell({ ...x, H: x.A.realms[d.realm!] }, 'familie', 1, `${nameRef(x.m)} zieht an den Hof von {r:${d.realm}}.`); return `Du packst deine Truhen. {r:${d.realm}} nimmt dich auf.`; } }) },
  { id: 'lernen', group: 'selbst', name: 'An dir arbeiten', hint: 'Hebt einen deiner Werte auf Dauer', will: 1, asks: [['n', 'Was willst du üben?']], fits: () => true, off: (x) => (tired(x, 'lernen') ? 'Du brauchst eine Pause vom Üben.' : x.m.stats.every((v) => score(v) >= 18) ? 'Besser kannst du nicht mehr werden.' : undefined),
    options: (x) => STATS.map((n, i): [number, string] => [i, `${n}, jetzt ${score(x.m.stats[i])}`]).filter(([i]) => score(x.m.stats[i]) < 18),
    plan: (x, d) => ({ stat: KLUG, dc: 7 + Math.round(score(x.m.stats[d.n!]) * 0.45), go: (ok, die) => { rest(x, 'lernen', 2); if (ok) { learn(x.m, d.n!, die === 20 ? 2 : 1); return `Du spürst, wie du besser wirst. ${STATS[d.n!]} ist jetzt ${score(x.m.stats[d.n!])}.`; } if (die === 1 && (d.n === KAMPF || d.n === LEIB)) { wound(x, 1); return 'Beim Üben zerrst du dir etwas. Das dauert.'; } return 'Es will nicht in deinen Kopf und nicht in deine Hände.'; } }) },
  { id: 'jagd', group: 'selbst', name: 'Auf die Jagd gehen', hint: 'Bringt Ansehen, ist aber nicht ungefährlich', will: 1, asks: [], fits: (x) => grown(x.A, x.m), off: (x) => (tired(x, 'jagd') ? 'Das Wild braucht Zeit, sich zu erholen.' : undefined),
    plan: (x) => ({ stat: KAMPF, dc: 9, go: (ok, die) => {
      rest(x, 'jagd', 2);
      if (ok) { fame(x, die === 20 ? 3 : 1); if (die === 20 && !x.m.traits.includes(0) && !x.m.traits.includes(1)) { addTrait(x.m, 0); return 'Allein, nur mit dem Speer, erlegst du einen Eber so groß wie ein Kalb. Seitdem gilt dein Mut als sprichwörtlich.'; } return 'Reiche Beute, müde Pferde und am Abend Geschichten am Feuer.'; }
      if (die > 1) return 'Ihr reitet den ganzen Tag im Regen und seht nichts als Bäume.';
      wound(x, 3); return 'Dein Pferd scheut, und du schlägst hart auf. Es wird lange dauern, bis das verheilt.';
    } }) },
  { id: 'ruhe', group: 'selbst', name: 'Dich auskurieren', hint: 'Heilt Verletzungen', will: 1, asks: [], fits: (x) => (x.P.hurt ?? 0) > x.A.year,
    plan: (x) => ({ stat: LEIB, dc: 9, go: (ok) => { if (!ok) return 'Du liegst im Bett und wirst nur ungeduldig.'; x.P.hurt = undefined; return 'Schlaf, Suppe und Ruhe. Du bist wieder ganz bei Kräften.'; } }) },
];
const pupil = (x: Ctx, p: Person) => living(p) && !grown(x.A, p) && ageOf(x.A, p) > lifeOf(x.A, p) * 0.07 && !isMe(x.A, p) && (p.dad === x.m.id || p.mom === x.m.id || (p.at === x.m.at && !!p.old?.includes(x.m.id)));
const missions = (x: Ctx, realm: number) => MISSIONS.map((m, i): [number, string] => [i, m.name]).filter(([i]) => !noMission(x.A, MISSIONS[i].id, x.R!.id, realm));
const small = (x: Ctx) => neighbors(x).filter((q) => q.pop < x.R!.pop * 0.35 && q.cities <= 6 && !foeOf(x, q) && !warOf(x.A, x.R!.id).length);
const related = (x: Ctx, q: Realm) => { const k = rulerOf(x.A, q), m = k && mateOf(x.A, k), mate = mateOf(x.A, x.m); return !!k && (kin(k, x.m) > 0 || k.house === x.m.house || (!!m && kin(m, x.m) > 0) || (!!mate && kin(mate, k) > 0)); };
export const side = (x: Ctx, w: War): 0 | 1 => (w.sides[0].includes(x.R!.id) ? 0 : 1);
/** Stand eines Kriegs aus der Sicht des gespielten Reichs */
export const tally = (x: Ctx, w: War) => (side(x, w) ? -w.score : w.score);
const leading = (x: Ctx) => (x.R ? myWars(x.A, x.R).filter((w) => w.sides[side(x, w)][0] === x.R!.id) : []);
export const REASONS: Record<string, string> = { land: 'Fruchtbares Land', schatz: 'Bodenschätze', rache: 'Eine verlorene Stadt zurückholen', volk: 'Das eigene Volk befreien', glaube: 'Der wahre Glaube', thron: 'Dein Anspruch auf den Thron', zoll: 'Zu hohe Zölle', beute: 'Beute' };
function targets(x: Ctx): Realm[] {
  if (warOf(x.A, x.R!.id).length > 1) return [];
  const edge = borders(x.A);
  return neighbors(x).filter((q) => { const t = tie(x.A, x.R!.id, q.id); return edge.has(tieKey(x.R!.id, q.id)) && !foeOf(x, q) && t.pact !== 'bund' && (t.truce ?? 0) <= x.A.year; });
}
export function reasons(x: Ctx, realm: number) {
  const e = borders(x.A).get(tieKey(x.R!.id, realm));
  return e ? motives(x.A, x.R!, x.A.realms[realm], e.pairs, e.worth, tie(x.A, x.R!.id, realm)).sort((a, b) => b.w - a.w) : [];
}
/** Wer im Weg steht: Herrscher ringsum, die Familie vor einem und Rivalen am Hof */
function victims(x: Ctx): Person[] {
  const { A, m } = x, own = x.R ?? x.H, kings = neighbors(x).map((q) => rulerOf(A, q)), k = x.H && !x.R ? rulerOf(A, x.H) : undefined, line = x.H && !x.R && k ? heirs(A, x.H, k) : [], before = line.slice(0, line.indexOf(m) + 1);
  const kinfolk = own ? (A.people ?? []).filter((p) => p.at === own.id && (kin(p, m) === 3 || kin(p, m) === 6 || kin(p, m) === 4 || p.id === m.mate)) : [];
  return [...new Set([k, ...before, ...kinfolk, ...kings])].filter((p): p is Person => living(p) && p !== m).slice(0, 30);
}
const restless = (x: Ctx): City[] => { const own = x.R?.id, near = new Set(neighbors(x).map((q) => q.id)); if (x.H && !x.R) near.add(x.H.id); return x.A.cities.filter((c) => alive(c) && c.realm !== own && near.has(c.realm) && x.A.realms[c.realm].capital !== c.id && (c.unrest > 0.12 || c.culture === x.m.folk)).sort((a, b) => b.unrest - a.unrest).slice(0, 25); };

/** Der letzte Schritt eines Komplotts */
function strike(x: Ctx, how: number): Omit<Choice, 'text'> {
  const { A, P } = x, plot = P.plot!, p = person(A, plot.who), c = plot.city === undefined ? undefined : A.cities[plot.city], ready: [string, number][] = [['Vorbereitung', plot.step * 2], ['Verdacht', -plot.seen]];
  const lost = (plot.id !== 'aufstand' && !living(p)) || (c && (!alive(c) || c.realm === x.R?.id));
  if (lost) return { go: () => { P.plot = undefined; return 'Die Sache hat sich von selbst erledigt.'; } };
  if (plot.id === 'mord') return { stat: how ? KAMPF : LIST, dc: wary(p!) + (how ? 1 : 2), plus: ready, go: (ok, die) => {
    P.plot = undefined;
    if (!ok) return `${nameRef(p!)} überlebt. ${die < 14 - plot.step * 2 || plot.seen ? exposed(x, p) : 'Zum Glück ahnt niemand, wer dahintersteckt.'}`;
    const seat = seatOf(A, p!), close = kin(p!, x.m) > 0, open = die < 12 && plot.seen > 0;
    kill(A, p!, how ? 'durch einen Dolch im Schlaf' : 'durch Gift');
    if (close) fame(x, -2);
    tell(x, 'intrige', seat ? 2 : 1, `${nameRef(p!)}${seat ? ` von {r:${seat.id}}` : ''} stirbt ${p!.end}. ${open ? `Man verdächtigt ${nameRef(x.m)}.` : 'Die Schuldigen findet man nie.'}`, seat ? [seat.id] : []);
    if (open && seat) feel(x, seat.id, -40);
    return `Am Morgen läuten die Glocken. ${nameRef(p!)} ist tot${open ? ', und einige Blicke gehen in deine Richtung' : ', und niemand verdächtigt dich'}.`;
  } };
  if (plot.id === 'umsturz') { const H = x.H; if (!H || rulerOf(A, H) !== p) return { go: () => { P.plot = undefined; return 'Auf dem Thron sitzt inzwischen jemand anderes. Ihr müsst von vorn beginnen.'; } }; return { stat: LIST, dc: wary(p!) + 5, plus: [...ready, ['Gunst', Math.floor(P.favor / 3)]], hint: 'Misslingt es, geht es um deinen Kopf.', go: (ok) => {
    P.plot = undefined;
    if (!ok) return `Die Wachen stehen schon hinter der Tür. ${exposed(x, p)}`;
    if (how) kill(A, p!, `beim Umsturz durch ${nameRef(x.m)}`); else p!.at = -1;
    const old = p!.house;
    enthrone(A, x.T, H, x.m); household(A, x.T, x.m);
    for (const q of A.people ?? []) if (living(q) && q.at === H.id && q.house === old && !kin(q, x.m) && q !== x.m) q.at = -1;
    P.favor = 0; fame(x, 5); unrest({ ...x, R: H }, 0.3);
    tell({ ...x, R: H }, 'intrige', H.cities > 8 ? 3 : 2, `${nameRef(x.m)} stürzt ${nameRef(p!)} von {r:${H.id}}. Das Haus {h:${old}} verliert den Thron an das Haus {h:${x.m.house}}.`);
    return `${nameRef(p!)} ${how ? 'ist tot' : 'flieht im Nachthemd'}, und du sitzt auf dem Thron von {r:${H.id}}. Jetzt musst du ihn nur noch behalten.`;
  } }; }
  const from = A.realms[c!.realm];
  return { stat: how ? KAMPF : CHARME, dc: Math.round(18 - c!.unrest * 6 - (c!.culture === x.m.folk ? 1 : 0)), plus: ready, go: (ok, die) => {
    P.plot = undefined;
    if (!ok) { c!.unrest = Math.max(0, c!.unrest - 0.3); return `Der Funke springt nicht über. In {c:${c!.id}} gehen alle nach Hause. ${die < 14 - plot.step * 2 ? exposed(x, rulerOf(A, from)) : ''}`.trim(); }
    if (x.R) {
      handOver(A, c!, x.R.id); c!.unrest = 0.2; x.R.cities++; checkRealm(A, x.T, from.id, x.R.id); paintOwners(A, x.G); feel(x, from.id, -50); fame(x, 2);
      tell(x, 'aufstand', 2, `{c:${c!.id}} sagt sich von {r:${from.id}} los und schließt sich {r:${x.R.id}} an.`, [from.id]);
      return `Über {c:${c!.id}} weht dein Banner. {r:${from.id}} tobt.`;
    }
    const n = revolt(A, x.G, x.T, c!, x.m); paintOwners(A, x.G); fame(x, 3);
    return `Sie heben dich auf ihre Schultern. {c:${c!.id}} ist frei, und du herrschst über {r:${n.id}}.`;
  } };
}

/** Ergänzt fehlende Angaben mit der ersten Möglichkeit und verwirft unmögliche. */
export function fill(x: Ctx, def: DeedDef, d: Deed): Deed {
  const out: Deed = { ...d, id: def.id };
  for (const [key] of def.asks) { const l = def.options!(x, key, out); if (!l.some(([v]) => v === out[key])) out[key] = l[0]?.[0]; }
  return out;
}
export const ready = (def: DeedDef, d: Deed) => def.asks.every(([key]) => d[key] !== undefined);
