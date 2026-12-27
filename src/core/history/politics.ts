import { runs, type Runs } from '../powers';
import { clamp } from '../vec';
import { km, type Ground } from './ground';
import { faithName, landName, personName } from './peoples';
import { addCity, paintOwners } from './settle';
import { akin } from './split';
import type { Teller } from './teller';
import { GOODS, warPairs } from './trade';
import { GOVS, NO_REALM, alive, tieKey, type Age, type City, type Realm, type Reason, type Ruler, type Tie, type War } from './types';

/** Gut unterscheidbare Landkartenfarben */
export const realmColor = (id: number) => {
  const h = (id * 137.508 + 25) % 360, s = [58, 42, 66][id % 3], l = [58, 68, 48][Math.floor(id / 3) % 3], a = (s / 100) * Math.min(l / 100, 1 - l / 100);
  const f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${f(0)}${f(8)}${f(4)}`;
};
const PEOPLE = 1.6;
export const cityOf = (A: Age, r: Realm) => A.cities[r.capital];
export const citiesOf = (A: Age, r: number) => A.cities.filter((c) => c.realm === r && alive(c));
export const tie = (A: Age, a: number, b: number): Tie => (A.ties[tieKey(a, b)] ??= { mood: 0, touch: 0 });
export const warOf = (A: Age, r: number) => A.wars.filter((w) => w.end === undefined && w.sides.some((s) => s.includes(r)));

export function newRuler(A: Age, T: Teller, culture: number, house?: string): Ruler {
  const k = A.cultures[culture], race = A.races[k.race];
  return { name: personName(T.r, k.speech), house: house ?? personName(T.r, k.speech), born: Math.round(A.year - race.life * (0.3 + 0.2 * T.r())), since: A.year, war: clamp(0.5 * T.r() + 0.36 * race.war * T.r() + 0.1, 0, 1), wise: T.r() };
}
export const TITLES = ['Häuptling', 'Bürgermeister', 'Herrscher', 'Erster Rat', 'Kaiser', 'Hohepriester'];

export function addRealm(A: Age, T: Teller, city: City, name?: string): Realm {
  const k = A.cultures[city.culture];
  let n = name ?? landName(T.r, k.speech);
  for (let i = 0; !name && i < 8 && A.realms.some((r) => r.name === n); i++) n = landName(T.r, k.speech);
  const r: Realm = {
    id: A.realms.length, name: n, color: realmColor(A.realms.length), culture: city.culture, faith: city.faith, capital: city.id, founded: A.year, gov: k.tech < 0.22 ? 0 : 1,
    ruler: newRuler(A, T, city.culture), gold: 100, army: city.pop * 0.05, tired: 0, strata: [0.01, 0.01, 0.01, 0.02, 0.9, 0.05], pop: city.pop, cities: 1, cells: 0, trade: 0,
  };
  A.realms.push(r);
  return r;
}
export function handOver(A: Age, c: City, to: number) {
  if (c.realm === to) return;
  c.realm = to; c.under.push([A.year, to]);
}
/** Das Land eines untergegangenen Reichs fällt an die Städte, die davon leben. */
function leaveLand(A: Age, id: number) {
  for (let c = 0; c < A.owner.length; c++) {
    if (A.claim[c] === id) A.claim[c] = NO_REALM;
    if (A.owner[c] === id) { const h = A.cities[A.home[c]]; A.owner[c] = h && h.realm !== id && alive(h) ? h.realm : NO_REALM; }
  }
}
/** Ein Reich ohne Städte ist Geschichte. Verliert es nur die Hauptstadt, zieht der Hof um. */
export function checkRealm(A: Age, T: Teller, id: number, by?: number) {
  const r = A.realms[id];
  if (r.gone !== undefined) return;
  const own = citiesOf(A, id), cap = cityOf(A, r);
  if (!own.length) {
    r.gone = A.year;
    T.tell('reich', cap.cell, r.founded < A.year - 250 ? 3 : 2, `{r:${id}} geht nach ${A.year - r.founded} Jahren unter${by === undefined ? '' : `, {r:${by}} übernimmt den Rest`}.`, by === undefined ? [id] : [id, by]);
    leaveLand(A, id);
    for (const w of warOf(A, id)) for (const s of w.sides) if (s.length > 1 && s.includes(id)) s.splice(s.indexOf(id), 1);
    return;
  }
  if (cap.realm !== id || !alive(cap)) {
    r.capital = own.reduce((a, b) => (b.pop > a.pop ? b : a)).id;
    T.tell('reich', cityOf(A, r).cell, 2, `{r:${id}} verlegt den Hof nach {c:${r.capital}}.`, [id]);
  }
}

/** So viele Städte kann ein Hof zusammenhalten. Ein kluger Herrscher trägt ein Weltreich, sein schwacher Erbe verliert es. */
export const grip = (A: Age, r: Realm) => (10 + 20 * A.cultures[r.culture].tech) * (0.5 + 0.9 * r.ruler.wise) * (r.gov === 4 ? 1.3 : 1);

/** Kennzahlen, Steuern, Heer, Schichten und Herrscher */
export function realmYear(A: Age, G: Ground, T: Teller, on: Runs = runs()) {
  const { r: dice } = T, own: City[][] = A.realms.map(() => []);
  for (const c of A.cities) if (alive(c)) own[c.realm].push(c);
  for (const r of A.realms) { r.cells = 0; r.trade = 0; }
  let held = 0;
  for (const c of G.land) if (A.owner[c] !== NO_REALM) { A.realms[A.owner[c]].cells++; held++; }
  for (const w of A.routes) { A.realms[A.cities[w.a].realm].trade += w.worth / 2; A.realms[A.cities[w.b].realm].trade += w.worth / 2; }
  for (const r of A.realms) {
    if (!alive(r)) continue;
    const C = own[r.id];
    // Auch wenn die Hauptstadt verlassen oder überflutet ist, braucht das Reich eine neue
    checkRealm(A, T, r.id);
    if (!C.length) continue;
    const k = A.cultures[r.culture], race = A.races[k.race], urban = C.reduce((a, c) => a + c.pop, 0), rural = C.reduce((a, c) => a + c.rural, 0), wars = warOf(A, r.id).length;
    r.pop = urban + rural; r.cities = C.length;
    if (on('wirtschaft')) {
      r.gold += (urban * 0.02 + rural * 0.0016 + r.trade * 0.7) * (0.8 + 0.4 * r.ruler.wise) - r.army * 0.09 - C.length * 8 - Math.max(0, r.gold) * 0.035;
      const want = r.pop * 0.0075 * (0.45 + 0.75 * race.war) * (0.6 + 0.8 * r.ruler.war) * (wars ? 1.7 : 1) * (r.gold < 0 ? 0.45 : 1);
      r.army += (want - r.army) * (wars ? 0.22 : 0.12);
      r.gold = clamp(r.gold, -r.pop * 0.02 - 200, r.pop * 0.5 + 2000);
      r.tired = Math.max(0, r.tired - (wars ? 0 : 0.06));

      // Schichten bewegen sich langsam auf das zu, was Herrschaft, Handel und Kriege hergeben
      const u = urban / (r.pop + 1), rich = clamp(r.gold / (r.pop * 0.3 + 1), 0, 1), S = r.strata;
      const goal = [0.012 + (r.gov === 2 || r.gov === 4 ? 0.018 : 0.004) + 0.01 * rich, 0.008 + (r.gov === 5 ? 0.03 : 0.006) + 0.004 * r.ruler.wise, u * (0.3 + 0.35 * rich), u * (0.45 + 0.15 * race.craft), 0, clamp(0.03 + 0.16 * (race.war - 0.9) + (r.gov === 3 ? -0.02 : 0.02), 0.004, 0.3) * (k.tech > 0.75 ? 0.3 : 1)];
      goal[4] = 1 - goal.reduce((a, b) => a + b, 0);
      // Fast nur Städter: Auch dann bleibt ein kleiner Rest Bauern, und alle Anteile ergeben zusammen eins
      if (goal[4] < 0.02) { const f = (goal[2] + goal[3] + goal[4] - 0.02) / (goal[2] + goal[3]); goal[2] *= f; goal[3] *= f; goal[4] = 0.02; }
      for (let i = 0; i < 6; i++) S[i] += (goal[i] - S[i]) * 0.03;
    }

    // Herrscher
    if (on('herrscher')) {
      const old = A.year - r.ruler.born, risk = old < race.life * 0.6 ? 0.006 : 0.02 + 0.09 * (old / race.life - 0.6);
      if (dice() < risk * (62 / race.life) ** 0.5) succession(A, T, r, C);
      if (r.gov === 0 && k.tech > 0.24 && C.length > 1) setGov(A, T, r, 2);
      else if (r.gov === 0 && k.tech > 0.24) r.gov = 1;
      else if (r.gov === 1 && C.length > 3) setGov(A, T, r, r.trade > urban * MERCHANT && dice() < 0.5 ? 3 : 2);
      // Kaiser ist nur, wer die Nachbarn deutlich überragt. Schrumpft das Reich, geht der Titel mit dem nächsten Herrscher verloren.
      else if (r.gov === 2 && C.length >= 16 && r.cells > held * 0.1 && dice() < 0.05) setGov(A, T, r, 4);
      else if (r.gov === 4 && (C.length < 10 || r.cells < held * 0.05) && r.ruler.since === A.year) setGov(A, T, r, 2);
    }
    if (!on('staedte')) continue;

    if (r.gold > r.pop * 0.15 && r.pop > 8e5 && dice() < 0.012 && !cityOf(A, r).wonder) {
      const c = cityOf(A, r), what = T.pick(['Himmelsturm', 'Großer Tempel', 'Hängende Gärten', 'Königsgrab', 'Große Bibliothek', 'Triumphbogen', 'Leuchtturm', 'Sternwarte']);
      c.wonder = what; r.gold *= 0.5;
      T.tell('bau', c.cell, 2, `{r:${r.id}} ist reich und baut in {c:${c.id}} ein Wunderwerk: ${what}.`, [r.id]);
    }
    for (const c of C) if (!c.walls && c.pop > 6000 && k.tech > 0.15 && dice() < (wars ? 0.08 : 0.015)) { c.walls = A.year; if (c.pop > 20000) T.tell('bau', c.cell, 1, `{c:${c.id}} umgibt sich mit einer Mauer.`, [r.id]); }
  }
}
function setGov(A: Age, T: Teller, r: Realm, gov: number) {
  const last = r.gov;
  r.gov = gov;
  T.tell('reich', cityOf(A, r).cell, gov === 4 ? 3 : 2, `{r:${r.id}} wird ${gov === 2 && last === 4 ? 'wieder zum Königreich' : gov === 3 ? 'eine Republik der Kaufleute' : gov === 4 ? 'zum Kaiserreich' : gov === 5 ? 'ein Priesterstaat' : 'ein Königreich'}, regiert von ${r.ruler.name}${gov === 3 ? '' : ` aus dem Haus ${r.ruler.house}`}.`, [r.id]);
}
/** So viel Handel je Stadtbewohner macht Kaufleute mächtiger als Fürsten, etwa jedes dritte Reich erreicht das. */
const MERCHANT = 0.0085;
function succession(A: Age, T: Teller, r: Realm, C: City[]) {
  const last = r.ruler, chosen = r.gov === 3 || r.gov === 5, sure = chosen ? 0 : 0.84, same = T.r() < sure, cap = cityOf(A, r);
  r.ruler = newRuler(A, T, r.culture, same ? last.house : undefined);
  // Gewählte Ämter gehen ohne Streit weiter, bis jemand mehr daraus macht
  if (chosen) {
    if (r.ruler.war > 0.6 && T.r() < 0.2) setGov(A, T, r, 2);
    else if (C.length > 5 && T.r() < 0.5) T.tell('herrscher', cap.cell, 1, `In {r:${r.id}} folgt ${r.ruler.name} auf ${last.name}.`, [r.id]);
    return;
  }
  if (!same && C.length > 2) {
    T.tell('herrscher', cap.cell, 2, `${last.name} stirbt in {r:${r.id}} ohne Erben. ${r.ruler.name} gründet das Haus ${r.ruler.house}.`, [r.id]);
    for (const c of C) if (c.id !== cap.id) c.unrest += 0.35 * T.r() * (C.length > 8 ? 1.5 : 1);
    // Verbündete Höfe sind verwandt und melden Ansprüche an
    const heirs = Object.entries(A.ties).filter(([k, t]) => t.pact === 'bund' && k.split('-').map(Number).includes(r.id));
    if (heirs.length) { const [k, t] = T.pick(heirs), who = k.split('-').map(Number).find((x) => x !== r.id)!; t.claim = who; }
    // Ohne Erben greifen auch Kaufleute oder Priester nach der Macht
    if (C.length <= 16 && r.trade > C.reduce((a, c) => a + c.pop, 0) * MERCHANT && T.r() < 0.45) setGov(A, T, r, 3);
    else if (C.length <= 16 && T.r() < 0.12) setGov(A, T, r, 5);
  } else if (C.length > 5 && T.r() < 0.5) T.tell('herrscher', cap.cell, 1, `In {r:${r.id}} folgt ${r.ruler.name} auf ${last.name}.`, [r.id]);
}

/** Berührungspunkte zweier Reiche aus dem Wegenetz */
export function borders(A: Age): Map<string, { a: number; b: number; pairs: [City, City][]; worth: number }> {
  const out = new Map<string, { a: number; b: number; pairs: [City, City][]; worth: number }>();
  for (const w of A.routes) {
    let x = A.cities[w.a], y = A.cities[w.b];
    if (x.realm === y.realm) continue;
    if (x.realm > y.realm) [x, y] = [y, x];
    const key = tieKey(x.realm, y.realm), e = out.get(key) ?? { a: x.realm, b: y.realm, pairs: [], worth: 0 };
    e.pairs.push([x, y]); e.worth += w.worth; out.set(key, e);
  }
  return out;
}

const REASON: Record<Reason, string> = { land: 'Kampf um Ackerland', schatz: 'Kampf um Bodenschätze', rache: 'Rache', volk: 'Befreiung des eigenen Volks', glaube: 'Glaubenskrieg', thron: 'Streit um den Thron', zoll: 'Handelsstreit', beute: 'Raubzug', aufstand: 'Aufstand', hand: 'Wille des Weltenbauers' };
export const reasonName = (r: Reason) => REASON[r];
const ORE_OF = [[4, 'Salz'], [5, 'Eisen'], [6, 'Kupfer'], [7, 'Silber'], [8, 'Gold'], [10, 'Edelsteinen'], [11, 'Sternerz']] as const;

/** Sucht, was `a` von `b` wollen könnte. Jeder Krieg braucht so einen Grund. */
function motives(A: Age, a: Realm, b: Realm, pairs: [City, City][], worth: number, t: Tie): { reason: Reason; why: string; goal?: number; w: number }[] {
  const out: { reason: Reason; why: string; goal?: number; w: number }[] = [], theirs = pairs.map(([x, y]) => (x.realm === b.id ? x : y)), mine = pairs.map(([x, y]) => (x.realm === a.id ? x : y));
  const hungry = mine.find((c) => c.price[0] > 1.9), full = theirs.reduce((p, c) => (c.made[0] > p.made[0] ? c : p));
  if (hungry && full.made[0] > hungry.made[0]) out.push({ reason: 'land', goal: full.id, w: 1.2, why: `In {c:${hungry.id}} wird das Brot knapp, und um {c:${full.id}} liegt fruchtbares Land.` });
  const cap = cityOf(A, a);
  for (const [g, name] of ORE_OF) {
    const need = (cap.price[g] ?? 0) / GOODS[g].base, has = theirs.find((c) => c.made[g] > 5);
    if (need > 2 && has) { out.push({ reason: 'schatz', goal: has.id, w: 0.9, why: `{r:${a.id}} fehlt es an ${name}, und bei {c:${has.id}} liegen reiche Vorkommen.` }); break; }
  }
  if (t.grudge?.[0] === a.id && A.cities[t.grudge[1]].realm === b.id) out.push({ reason: 'rache', goal: t.grudge[1], w: 1.7, why: `{r:${a.id}} will {c:${t.grudge[1]}} zurück, das im Jahr ${t.grudge[2]} verloren ging.` });
  const kin = theirs.find((c) => c.culture === a.culture && b.culture !== a.culture);
  if (kin) out.push({ reason: 'volk', goal: kin.id, w: 1.4, why: `In {c:${kin.id}} leben {k:${a.culture}} unter fremder Herrschaft.` });
  if (a.faith !== b.faith && (a.gov === 5 || a.ruler.war > 0.7)) out.push({ reason: 'glaube', w: 0.7, why: `{r:${a.id}} folgt dem Glauben „{f:${a.faith}}“ und will ihn {r:${b.id}} aufzwingen, das an „{f:${b.faith}}“ festhält.` });
  if (t.claim === a.id) out.push({ reason: 'thron', goal: b.capital, w: 2, why: `${a.ruler.name} von {r:${a.id}} beansprucht nach dem Tod des letzten Herrschers den Thron von {r:${b.id}}.` });
  if (worth > 60 && t.mood < 0 && !t.pact) out.push({ reason: 'zoll', goal: theirs[0].id, w: 0.4, why: `{r:${b.id}} verlangt hohe Zölle auf der Handelsstraße nach {c:${theirs[0].id}}.` });
  const race = A.races[A.cultures[a.culture].race], prey = theirs.reduce((p, c) => (c.wealth > p.wealth ? c : p));
  if (race.war > 1.2 || (a.gold < 0 && race.war >= 1)) out.push({ reason: 'beute', goal: prey.id, w: race.war * 0.45, why: a.gold < 0 ? `Die Kassen von {r:${a.id}} sind leer, und {c:${prey.id}} ist reich.` : `Die Krieger von {r:${a.id}} wollen Beute, und {c:${prey.id}} ist reich.` });
  return out;
}
const power = (A: Age, r: Realm) => r.army * (0.55 + A.cultures[r.culture].tech) * (0.75 + 0.5 * r.ruler.war) * A.races[A.cultures[r.culture].race].war ** 0.5 * clamp(1.25 - r.tired * 0.4, 0.5, 1.2);

export function startWar(A: Age, T: Teller, a: number, b: number, reason: Reason, why: string, goal?: number, allies = true): War {
  const t = tie(A, a, b), w: War = { id: A.wars.length, name: '', sides: [[a], [b]], start: A.year, reason, why, goal, score: 0, dead: 0, battles: [] };
  if (t.pact) T.tell('bund', cityOf(A, A.realms[a]).cell, 1, `{r:${a}} bricht den Vertrag mit {r:${b}}.`, [a, b]);
  t.pact = undefined; t.claim = undefined; t.mood = Math.min(t.mood, -45);
  const before = A.wars.filter((x) => x.sides.flat().includes(a) && x.sides.flat().includes(b)).length;
  w.name = reason === 'aufstand' ? `Aufstand gegen {r:${a}}` : reason === 'thron' ? `Erbfolgekrieg um {r:${b}}` : reason === 'glaube' ? `Glaubenskrieg gegen {r:${b}}` : reason === 'beute' ? `Raubzug gegen {r:${b}}` : before ? `${before + 1}. Krieg zwischen {r:${Math.min(a, b)}} und {r:${Math.max(a, b)}}` : goal === undefined ? `Krieg zwischen {r:${a}} und {r:${b}}` : `Krieg um {c:${goal}}`;
  A.wars.push(w);
  T.tell('krieg', cityOf(A, A.realms[b]).cell, A.realms[a].cities + A.realms[b].cities > 60 ? 3 : 2, `{r:${a}} erklärt {r:${b}} den Krieg. ${why}`, [a, b]);
  if (allies) for (const [key, x] of Object.entries(A.ties)) {
    if (x.pact !== 'bund') continue;
    const pair = key.split('-').map(Number);
    for (const [side, lead, chance] of [[1, b, 0.75], [0, a, 0.4]] as const) {
      if (!pair.includes(lead)) continue;
      const ally = pair[0] === lead ? pair[1] : pair[0];
      if (ally === a || ally === b || !alive(A.realms[ally]) || w.sides.flat().includes(ally) || warOf(A, ally).length || T.r() > chance) continue;
      const foe = side ? a : b, foes = w.sides[1 - side];
      // Auch die Helfer der Gegenseite dürfen keine eigenen Verbündeten sein
      if (foes.some((f) => tie(A, ally, f).pact === 'bund')) continue;
      w.sides[side].push(ally); tie(A, ally, foe).mood -= 40;
      for (const f of foes) tie(A, ally, f).pact = undefined;
      T.tell('krieg', cityOf(A, A.realms[ally]).cell, 2, `{r:${ally}} hält zum Bündnis und tritt an der Seite von {r:${lead}} in den Krieg ein.`, [ally, lead, foe]);
    }
  }
  return w;
}

export function endWar(A: Age, T: Teller, w: War, white = false) {
  if (w.end !== undefined) return;
  w.end = A.year;
  const [a, b] = [w.sides[0][0], w.sides[1][0]], ra = A.realms[a], rb = A.realms[b], win = white || Math.abs(w.score) < 1 ? null : w.score > 0 ? ra : rb, lose = win === ra ? rb : ra;
  const taken = win ? A.cities.filter((c) => alive(c) && c.realm === win.id && c.under.length > 1 && c.under.at(-1)![0] >= w.start && c.under.at(-2)![1] === lose.id) : [];
  for (const x of w.sides[0]) for (const y of w.sides[1]) { const t = tie(A, x, y); t.truce = A.year + 8 + Math.floor(T.r() * 22); }
  const t = tie(A, a, b);
  if (win && alive(lose)) {
    const pay = Math.max(0, lose.gold * 0.4);
    lose.gold -= pay; win.gold += pay;
    if (taken.length) { const best = taken.reduce((p, c) => (c.pop > p.pop ? c : p)); t.grudge = [lose.id, best.id, A.year]; }
  }
  const years = Math.max(1, A.year - w.start);
  w.result = !win ? 'Unentschieden, die Grenzen bleiben.' : !alive(lose) ? `{r:${win.id}} siegt, {r:${lose.id}} hört auf zu bestehen.` : `{r:${win.id}} siegt${taken.length ? ` und behält ${taken.length > 3 ? `${taken.length} Städte` : taken.map((c) => `{c:${c.id}}`).join(', ')}` : ' und erhält Tribut'}.`;
  T.tell('frieden', cityOf(A, win ?? rb).cell, w.dead > 2.5e6 ? 3 : 2, `Nach ${years === 1 ? 'einem Jahr' : `${years} Jahren`} endet der Krieg zwischen {r:${a}} und {r:${b}}. ${w.result}`, [a, b]);
}

/** Kriege, in denen ein Gegner untergegangen ist, sind vorbei. */
export function endLost(A: Age, T: Teller) {
  for (const w of A.wars) if (w.end === undefined) { const [a, b] = w.sides.map((x) => alive(A.realms[x[0]])); if (!a || !b) { w.score = a ? 9 : -9; endWar(A, T, w); } }
}

function fight(A: Age, G: Ground, T: Teller, w: War) {
  for (const s of w.sides) for (let i = s.length - 1; i > 0; i--) if (!alive(A.realms[s[i]])) s.splice(i, 1);
  const [L, R] = w.sides, lead = [A.realms[L[0]], A.realms[R[0]]];
  if (!alive(lead[0]) || !alive(lead[1])) { w.score = alive(lead[0]) ? 9 : -9; endWar(A, T, w); return; }
  const pw = w.sides.map((s) => s.reduce((x, id) => x + power(A, A.realms[id]) / Math.max(1, warOf(A, id).length), 0));
  const push = pw[0] * (0.7 + 0.6 * T.r()) > pw[1] * (0.7 + 0.6 * T.r()) * 0.95 ? 0 : 1, atk = w.sides[push], def = w.sides[1 - push];
  // Front: feindliche Städte, die an eigene grenzen
  const front: [City, City, number][] = [];
  for (const q of A.routes) for (const [x, y] of [[q.a, q.b], [q.b, q.a]]) {
    const c = A.cities[x], e = A.cities[y];
    if (atk.includes(c.realm) && def.includes(e.realm)) front.push([c, e, q.days * (q.sea ? 1.8 : 1) * (e.id === w.goal ? 0.3 : 1)]);
  }
  const main = [A.realms[atk[0]], A.realms[def[0]]];
  if (!front.length) { for (const r of main) r.tired += 0.12; if (main.some((r) => r.tired > 0.6)) endWar(A, T, w, Math.abs(w.score) < 1); return; }
  const strike = 1 + (main[0].cities > 10 ? 1 : 0) + (pw[push] > 3 * pw[1 - push] ? 1 : 0), seen = new Set<number>();
  for (const [from, city] of front.sort((x, y) => x[2] - y[2])) {
    if (seen.size >= strike || !def.includes(city.realm)) break;
    if (seen.has(city.id)) continue;
    seen.add(city.id);
    const rough = clamp((G.days[city.cell] / (G.S.spacingKm / 28) - 1) * 0.18, 0, 0.5), hold = pw[1 - push] * (0.75 + 0.8 * T.r()) * (1 + rough + (city.walls ? 0.3 : 0) + (city.id === main[1].capital ? 0.5 : 0)), hit = pw[push] * (0.5 + 0.8 * T.r()), won = hit > hold;
    const lost = Math.round(Math.min(hit, hold) * (0.12 + 0.12 * T.r())) + 20;
    w.dead += lost * 2; w.battles.push({ year: A.year, cell: city.cell, won: (won ? push : 1 - push) as 0 | 1 });
    const own = A.realms[from.realm], foe = A.realms[city.realm];
    own.army = Math.max(10, own.army - lost * (won ? 0.8 : 1.3)); foe.army = Math.max(10, foe.army - lost * (won ? 1.3 : 0.8));
    own.tired += 0.04 + (won ? 0 : 0.06); foe.tired += 0.04 + (won ? 0.06 : 0);
    w.score += (push ? -1 : 1) * (won ? 1 : -0.4);
    if (!won) { if (city.pop > 15000) T.tell('schlacht', city.cell, 1, `{c:${city.id}} hält der Belagerung durch {r:${own.id}} stand.`, [own.id, foe.id]); continue; }
    const loot = city.wealth * 0.4, dead = city.pop * (0.05 + 0.13 * T.r());
    city.wealth -= loot; own.gold += loot; city.pop -= dead; w.dead += Math.round(dead);
    city.unrest = city.culture === own.culture ? 0.1 : 0.45;
    own.strata[5] = Math.min(0.4, own.strata[5] + 0.01 * (A.races[A.cultures[own.culture].race].war - 0.5)); own.strata[4] = 1 - own.strata.reduce((x, y, i) => (i === 4 ? x : x + y), 0);
    handOver(A, city, own.id);
    for (const c of G.land) if (A.home[c] === city.id) A.claim[c] = NO_REALM;
    T.tell('schlacht', city.cell, foe.capital !== city.id ? 1 : foe.cities > 8 ? 3 : 2, `{r:${own.id}} erobert {c:${city.id}}${foe.capital === city.id ? `, die Hauptstadt von {r:${foe.id}}` : ` von {r:${foe.id}}`}.`, [own.id, foe.id]);
    checkRealm(A, T, foe.id, own.id);
    if (w.end === undefined && city.id === w.goal && !push && T.r() < 0.45) { endWar(A, T, w); return; }
  }
  if (!alive(lead[0]) || !alive(lead[1])) { w.score = alive(lead[0]) ? 9 : -9; endWar(A, T, w); return; }
  // Hat ein Krieg sein Ziel erreicht oder genug eingebracht, lenken beide Seiten ein. Große Eroberer hören später auf.
  const gain = Math.abs(w.score), chief = lead[w.score > 0 ? 0 : 1].ruler;
  if (gain >= 2 && T.r() < 0.16 * (gain - 1) * (1.35 - chief.war)) { endWar(A, T, w); return; }
  const sick = Math.max(lead[0].tired, lead[1].tired);
  if (sick > 0.9 && T.r() < (sick - 0.8) * 1.4) endWar(A, T, w);
}
/** Eine Stadt sagt sich los und reißt unruhige Nachbarn mit. */
export function revolt(A: Age, G: Ground, T: Teller, c: City): Realm {
  const { r } = T, x = A.realms[c.realm], cap = cityOf(A, x);
  const with_ = citiesOf(A, x.id).filter((d) => d.id !== cap.id && d.id !== c.id && (d.unrest > 0.7 || (d.unrest > 0.35 && d.culture === c.culture && c.culture !== x.culture)) && km(G.S, c.cell, d.cell) < 1700).slice(0, 9);
  const old = A.realms.find((q) => !alive(q) && q.culture === c.culture && c.under.some(([, u]) => u === q.id));
  let n: Realm;
  if (old && r() < 0.6) { old.gone = undefined; old.capital = c.id; old.ruler = newRuler(A, T, old.culture); old.gold = 200; old.army = c.pop * 0.06; old.tired = 0; n = old; } else n = addRealm(A, T, c);
  n.gov = Math.max(1, x.gov === 0 ? 0 : 2);
  for (const d of [c, ...with_]) { handOver(A, d, n.id); d.unrest = 0; }
  n.army = with_.concat(c).reduce((s, d) => s + (d.pop + d.rural) * 0.018 * PEOPLE, 0);
  n.cities = with_.length + 1;
  const why = c.culture !== x.culture ? `Die {k:${c.culture}} wollen nicht länger von {r:${x.id}} beherrscht werden.` : c.price[0] > 2.6 ? 'Der Hunger treibt die Menschen auf die Straße.' : x.tired > 0.4 ? 'Das Volk ist der Kriege müde.' : 'Der Hof ist weit weg und die Steuern sind hoch.';
  T.tell('aufstand', c.cell, with_.length > 6 ? 3 : 2, `{c:${c.id}}${with_.length ? ` und ${with_.length === 1 ? 'eine weitere Stadt' : `${with_.length} weitere Städte`}` : ''} ${with_.length ? 'erheben' : 'erhebt'} sich. {r:${n.id}} ${n === old ? 'ersteht wieder' : 'entsteht'}. ${why}`, [n.id, x.id]);
  if (r() < 0.65) startWar(A, T, x.id, n.id, 'aufstand', `{r:${x.id}} will die abgefallenen Städte zurückholen.`, c.id);
  else tie(A, x.id, n.id).truce = A.year + 15;
  return n;
}

/** Verträge, Kriege, Aufstände und Vereinigungen eines Jahres */
export function politicsYear(A: Age, G: Ground, T: Teller, on: Runs = runs()) {
  const edges = borders(A), r = T.r;
  let changed = false;
  for (const e of edges.values()) {
    const a = A.realms[e.a], b = A.realms[e.b], t = tie(A, e.a, e.b), ka = A.cultures[a.culture], kb = A.cultures[b.culture];
    // In diesem Jahr kann sich eines der beiden schon angeschlossen haben
    if (!alive(a) || !alive(b)) continue;
    t.touch = A.year;
    if (!on('politik')) continue;
    if (warOf(A, a.id).some((w) => w.sides.flat().includes(b.id))) continue;
    const goal = (ka.id === kb.id ? 22 : akin(A, ka.id, kb.id) ? 11 : ka.race === kb.race ? 4 : -12) + (a.faith === b.faith ? 10 : -10) + Math.min(28, e.worth * 0.25) - 10 * Math.max(a.ruler.war, b.ruler.war) - Math.min(18, e.pairs.length * 2) - (t.grudge ? 14 : 0) + (t.pact === 'bund' ? 14 : t.pact ? 6 : 0);
    t.mood += (goal - t.mood) * 0.05 + (r() - 0.5) * 7;
    t.mood = clamp(t.mood, -100, 100);
    if (t.grudge && A.year - t.grudge[2] > 120) t.grudge = undefined;
    const cell = cityOf(A, a).cell, big = a.cities + b.cities > 6;
    if (!t.pact && t.mood > 16 && e.worth > 3 && r() < 0.06) { t.pact = 'handel'; t.since = A.year; T.tell('bund', cell, 1, `{r:${a.id}} und {r:${b.id}} schließen einen Handelsvertrag.`, [a.id, b.id]); }
    else if (t.pact === 'handel' && t.mood > 32 && r() < 0.035) { t.pact = 'bund'; t.since = A.year; T.tell('bund', cell, 2, `{r:${a.id}} und {r:${b.id}} verbünden sich${r() < 0.5 ? ' und besiegeln es mit einer Hochzeit' : ''}.`, [a.id, b.id]); }
    else if (t.pact && t.mood < (t.pact === 'bund' ? 4 : -6)) { t.pact = undefined; T.tell('bund', cell, big ? 2 : 1, `Der Vertrag zwischen {r:${a.id}} und {r:${b.id}} zerbricht.`, [a.id, b.id]); }
    // Kleine Nachbarn desselben Volks schließen sich friedlich an
    if (ka.id === kb.id && !warOf(A, a.id).length && !warOf(A, b.id).length && t.mood > 14) {
      const [big, small] = a.pop > b.pop ? [a, b] : [b, a];
      if (small.cities <= 3 && big.pop > small.pop * 1.7 && r() < 0.03) {
        T.tell('reich', cityOf(A, small).cell, small.cities > 1 ? 2 : 1, `{r:${small.id}} schließt sich friedlich {r:${big.id}} an, beide gehören zum Volk der {k:${ka.id}}.`, [small.id, big.id]);
        for (const c of citiesOf(A, small.id)) handOver(A, c, big.id);
        small.gone = A.year; leaveLand(A, small.id); big.gold += Math.max(0, small.gold); changed = true;
        continue;
      }
    }
    if (t.pact === 'bund' || (t.truce ?? 0) > A.year) continue;
    for (const [x, y] of [[a, b], [b, a]]) {
      if (!alive(x) || !alive(y) || warOf(A, x.id).length || x.tired > 0.3) continue;
      const ratio = power(A, x) / (power(A, y) + 1);
      if (ratio < 0.85) continue;
      const m = motives(A, x, y, e.pairs, e.worth, t);
      if (!m.length) continue;
      const best = m.reduce((p, q) => (q.w * (0.6 + r()) > p.w ? q : p)), race = A.races[A.cultures[x.culture].race];
      const urge = 0.034 * best.w * race.war ** 1.5 * (0.4 + 1.2 * x.ruler.war) * Math.min(1.8, ratio) * clamp(1 - t.mood / 45, 0.05, 2.2);
      if (r() < urge) { startWar(A, T, x.id, y.id, best.reason, best.why, best.goal); break; }
    }
  }
  if (!on('kriege')) endLost(A, T);
  else for (const w of A.wars) if (w.end === undefined) {
    const n = w.battles.length; fight(A, G, T, w); if (w.battles.length > n) changed = true; }
  // Aufstände
  if (on('politik')) for (const c of A.cities) {
    if (!alive(c)) continue;
    const x = A.realms[c.realm], cap = cityOf(A, x);
    const far = km(G.S, c.cell, cap.cell) / (900 + 2600 * A.cultures[x.culture].tech);
    c.unrest = clamp(c.unrest + (c.culture !== x.culture ? 0.022 : 0) + (c.faith !== x.faith ? 0.006 : 0) + Math.min(0.03, far * 0.012) + Math.min(0.08, Math.max(0, x.cities - grip(A, x)) * 0.003) + x.tired * 0.012 + (c.price[0] > 2.6 ? 0.02 : 0) - 0.034 - 0.012 * x.ruler.wise - 0.016 * Math.min(1, (A.year - c.under.at(-1)![0]) / 120), 0, 1.4);
    if (c.id === cap.id || c.unrest < 1 || r() > 0.09 || x.cities < 2) continue;
    revolt(A, G, T, c);
    changed = true;
  }
  if (changed) paintOwners(A, G);
}

/** Glaube breitet sich mit dem Handel aus, neue Lehren entstehen in großen Städten. */
export function faithYear(A: Age, T: Teller) {
  const { r } = T;
  for (const w of A.routes) {
    const a = A.cities[w.a], b = A.cities[w.b];
    if (a.faith === b.faith || r() > 0.004 + Math.min(0.01, w.worth * 0.0002)) continue;
    const sum = (c: City) => c.pop * (A.realms[c.realm].faith === c.faith ? 1.7 : 1) * r();
    if (sum(a) > sum(b)) b.faith = a.faith; else a.faith = b.faith;
  }
  for (const x of A.realms) if (alive(x)) {
    const cap = cityOf(A, x);
    if (cap.faith !== x.faith && r() < 0.05) { x.faith = cap.faith; T.tell('glaube', cap.cell, 2, `{r:${x.id}} nimmt den Glauben „{f:${x.faith}}“ an.`, [x.id]); }
    for (const c of A.cities) if (alive(c) && c.realm === x.id && c.faith !== x.faith && r() < 0.006) c.faith = x.faith;
  }
  if (A.faiths.length < 14 && r() < 0.0035) {
    const big = A.cities.filter((c) => alive(c) && c.pop > 15000);
    if (big.length) {
      const c = T.pick(big), f = { id: A.faiths.length, name: faithName(r, A.faiths.map((x) => x.name)), color: realmColor(A.faiths.length * 5 + 2), since: A.year };
      A.faiths.push(f); c.faith = f.id;
      T.tell('glaube', c.cell, 2, `In {c:${c.id}} predigt ${personName(r, A.cultures[c.culture].speech)} eine neue Lehre: „{f:${f.id}}“.`, [c.realm]);
      if (r() < 0.25 && A.realms[c.realm].capital === c.id) setGov(A, T, A.realms[c.realm], 5);
    }
  }
}
export { GOVS, addCity, warPairs };
