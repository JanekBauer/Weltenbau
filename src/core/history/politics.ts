import { runs, type Runs } from '../powers';
import { clamp } from '../vec';
import { km, type Ground } from './ground';
import { battleFate, claimThrone, couple, deathOf, found, mourn, risk, scatter, succeed, wed } from './dynasty';
import { voice } from './envoys';
import { schism, temper, welcome, zealous } from './faith';
import { gifts } from './lore';
import { lawful } from './acts';
import { bookYear, musterOf, stir } from './estate';
import { ask, campaign, ctx, isMe, me, offer, played } from './me';
import { freshName, realmTint } from './distinct';
import { landName } from './peoples';
import { AELTESTE, ERSTGEBURT, TEILUNG, WAHL, grown, living, nameRef, person, rulerOf, seatOf, type Person } from './persons';
import { dawn, rust, rustYear } from './rust';
import { razed } from './ruins';
import { addCity, paintOwners } from './settle';
import { akin } from './split';
import { phrase, type Teller } from './teller';
import { DEAR, GOODS, HUNGER, warPairs } from './trade';
import { treasuryYear } from './treasury';
import { edge, fieldOf, pool, wealthy } from './troops';
import { boonsOf } from './works';
import { GOVS, NO_REALM, alive, tieKey, type Age, type City, type Realm, type Reason, type Tie, type War } from './types';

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

export const TITLES: [string, string][] = [['Stammesfürst', 'Stammesfürstin'], ['Bürgermeister', 'Bürgermeisterin'], ['König', 'Königin'], ['Erster Rat', 'Erste Rätin'], ['Kaiser', 'Kaiserin'], ['Hohepriester', 'Hohepriesterin']];
export const titleOf = (A: Age, r: Realm) => TITLES[r.gov][rulerOf(A, r)?.sex ?? 0];

/** `lead` regiert das neue Reich, sonst erhebt sich ein Haus aus der Stadt. */
export function addRealm(A: Age, T: Teller, city: City, name?: string, lead?: Person): Realm {
  const k = A.cultures[city.culture];
  const n = name ?? freshName(() => landName(T.r, k.speech), A.realms.filter(alive).map((r) => r.name), new Set(A.realms.map((r) => r.name)));
  const r: Realm = {
    id: A.realms.length, name: n, color: realmTint(A, city), culture: city.culture, faith: city.faith, capital: city.id, founded: A.year, gov: k.tech < 0.22 ? 0 : 1,
    ruler: { name: '', house: '', born: A.year, since: A.year, war: 0, wise: 0 }, law: T.r() < 0.6 - k.tech ? T.pick([TEILUNG, TEILUNG, WAHL, AELTESTE]) : ERSTGEBURT, line: T.pick([0, 0, 0, 1, 1, 2]), gold: 100, army: city.pop * 0.05, tired: 0, strata: [0.01, 0.01, 0.01, 0.02, 0.9, 0.05], pop: city.pop, cities: 1, cells: 0, trade: 0,
  };
  A.realms.push(r);
  found(A, T, r, lead);
  return r;
}
export function handOver(A: Age, c: City, to: number) {
  if (c.realm === to) return;
  c.realm = to; c.under.push([A.year, to]);
  // Ein neuer Herr erkennt alte Lehen nicht an
  delete c.lord;
}
/** Wechselt eine Stadt in Frieden den Herrscher, behält ihr Lehnsmann, was er hat. */
export function passOn(A: Age, c: City, to: number) { const lord = c.lord; handOver(A, c, to); if (lord !== undefined) c.lord = lord; }
/** Das Land eines untergegangenen Reichs fällt an die Städte, die davon leben. */
function leaveLand(A: Age, id: number) {
  for (let c = 0; c < A.owner.length; c++) {
    if (A.claim[c] === id) A.claim[c] = NO_REALM;
    if (A.owner[c] === id) { const h = A.cities[A.home[c]]; A.owner[c] = h && h.realm !== id && alive(h) ? h.realm : NO_REALM; }
  }
}
const agesText = (n: number, start = false) => (n < 1 ? (start ? 'Kein ganzes Jahr' : 'weniger als einem Jahr') : n === 1 ? (start ? 'Ein Jahr' : 'einem Jahr') : `${n} ${start ? 'Jahre' : 'Jahren'}`);
/** Ein Reich ohne Städte ist Geschichte. Verliert es nur die Hauptstadt, zieht der Hof um. */
export function checkRealm(A: Age, T: Teller, id: number, by?: number) {
  const r = A.realms[id];
  if (r.gone !== undefined) return;
  const own = citiesOf(A, id), cap = cityOf(A, r);
  if (!own.length) {
    r.gone = A.year;
    T.tell('reich', cap.cell, r.founded < A.year - 250 ? 3 : 2, by === undefined ? `{r:${id}} geht nach ${agesText(A.year - r.founded)} unter.` : phrase(A, id, [`{r:${id}} geht nach ${agesText(A.year - r.founded)} unter, {r:${by}} übernimmt den Rest.`, `Mit dem Fall der letzten Stadt endet {r:${id}} nach ${agesText(A.year - r.founded)}. Das Land gehört nun zu {r:${by}}.`, `${agesText(A.year - r.founded, true)} hat {r:${id}} bestanden, nun wehen überall die Fahnen von {r:${by}}.`, `{r:${id}} verschwindet von der Karte, ${agesText(A.year - r.founded)} nach der Gründung. Beamte aus {r:${by}} ziehen ein.`]), by === undefined ? [id] : [id, by]);
    leaveLand(A, id);
    scatter(A, T, r, by);
    for (const w of warOf(A, id)) for (const s of w.sides) if (s.length > 1 && s.includes(id)) s.splice(s.indexOf(id), 1);
    return;
  }
  if (cap.realm !== id || !alive(cap)) {
    r.capital = own.reduce((a, b) => (b.pop > a.pop ? b : a)).id;
    // Fiel die Hauptstadt eben erst, gehört die Flucht des Hofs in denselben Satz
    const fell = T.log.at(-1), to = `{c:${r.capital}}`;
    if (fell?.kind === 'schlacht' && fell.year === A.year && fell.text.includes(`{c:${cap.id}}`)) fell.text += ` ${phrase(A, id, [`Der Hof flieht nach ${to}.`, `Der Hof rettet sich nach ${to}.`, `Von ${to} aus geht der Kampf weiter.`, `Neue Hauptstadt wird ${to}.`, `Mit dem Schatz und den Akten zieht der Hof nach ${to}.`])}`;
    else T.tell('reich', cityOf(A, r).cell, 2, `{r:${id}} verlegt den Hof nach ${to}.`, [id]);
  }
}

/** Fremdes Gold kommt in den Schatz. Reiche horten über Jahrhunderte: Was über `most` geht, schließt der Hof der gespielten Person im Kronschatz weg. */
function plunder(A: Age, r: Realm, gold: number, most: number) {
  const books = played(A, r) ? A.play!.books : undefined, free = books?.vault === undefined ? gold : Math.min(gold, most);
  r.gold += free;
  if (books && gold > free) books.vault! += gold - free;
}

/** Ein Reich geht friedlich in einem anderen auf. */
export function absorb(A: Age, small: number, big: number) {
  const s = A.realms[small];
  for (const c of citiesOf(A, small)) passOn(A, c, big);
  s.gone = A.year; leaveLand(A, small); scatter(A, undefined, s, big, true);
  plunder(A, A.realms[big], Math.max(0, s.gold), 200 + s.pop * 0.004);
  for (const w of warOf(A, small)) for (const x of w.sides) if (x.length > 1 && x.includes(small)) x.splice(x.indexOf(small), 1);
  A.dirty = true;
}

/** So viele Städte kann ein Hof zusammenhalten. Ein kluger Herrscher trägt ein Weltreich, sein schwacher Erbe verliert es. */
export const grip = (A: Age, r: Realm) => (10 + 20 * A.cultures[r.culture].tech) * (0.5 + 0.9 * r.ruler.wise) * (r.gov === 4 ? 1.3 : 1) * gifts(A.cultures[r.culture]).grip * (1 - 0.3 * rust(A, r));

/** Kennzahlen, Steuern, Heer, Schichten und Herrscher */
export function realmYear(A: Age, G: Ground, T: Teller, on: Runs = runs()) {
  const { r: dice } = T, own: City[][] = A.realms.map(() => []);
  for (const c of A.cities) if (alive(c)) own[c.realm].push(c);
  for (const r of A.realms) { r.cells = 0; r.trade = 0; }
  let held = 0;
  for (const c of G.land) if (A.owner[c] !== NO_REALM) { A.realms[A.owner[c]].cells++; held++; }
  for (const w of A.routes) { A.realms[A.cities[w.a].realm].trade += w.worth / 2; A.realms[A.cities[w.b].realm].trade += w.worth / 2; }
  // Beim Tod eines Herrschers können Reiche dazukommen oder verschwinden
  for (const r of A.realms.slice()) {
    if (!alive(r)) continue;
    let C = own[r.id];
    // Auch wenn die Hauptstadt verlassen oder überflutet ist, braucht das Reich eine neue
    checkRealm(A, T, r.id);
    if (!C.length) continue;
    const k = A.cultures[r.culture], race = A.races[k.race], urban = C.reduce((a, c) => a + c.pop, 0), rural = C.reduce((a, c) => a + c.rural, 0), wars = warOf(A, r.id).length;
    r.pop = urban + rural; r.cities = C.length;
    if (on('wirtschaft')) {
      // Im gespielten Reich gilt der Haushalt der gespielten Person
      const books = played(A, r) ? ctx(A, G, T) : undefined;
      if (books) bookYear(books); else treasuryYear(A, T, r, C, (urban * 0.02 + rural * 0.0016 + r.trade * 0.7) * (0.8 + 0.4 * r.ruler.wise) - fiefLoss(A, C), wars);
      const want = r.pop * 0.0075 * (0.7 + 0.5 * race.war) * (0.6 + 0.8 * r.ruler.war) * (wars ? 1.7 : 1) * (r.gold < 0 ? (played(A, r) || r.broke === A.year ? 0.45 : 0.65) : played(A, r) ? 1 : 0.8 + 0.5 * wealthy(r)) * musterOf(A, r);
      r.army += (want - r.army) * (wars ? 0.22 : 0.12);
      r.gold = clamp(r.gold, -r.pop * 0.02 - 200, r.pop * (played(A, r) ? 0.5 : 0.12) + 2000);
      r.tired = Math.max(0, r.tired - (wars ? 0 : 0.06));

      // Schichten bewegen sich langsam auf das zu, was Herrschaft, Handel und Kriege hergeben
      const u = urban / (r.pop + 1), rich = wealthy(r), S = r.strata;
      const goal = [0.012 + (r.gov === 2 || r.gov === 4 ? 0.018 : 0.004) + 0.01 * rich, 0.008 + (r.gov === 5 ? 0.03 : 0.006) + 0.004 * r.ruler.wise, u * (0.3 + 0.35 * rich), u * (0.45 + 0.15 * race.craft), 0, clamp(0.03 + 0.16 * (race.war - 0.9) + (r.gov === 3 ? -0.02 : 0.02), 0.004, 0.3) * (k.tech > 0.75 ? 0.3 : 1) * (1 - lawful(A, r).free)];
      goal[4] = 1 - goal.reduce((a, b) => a + b, 0);
      // Fast nur Städter: Auch dann bleibt ein kleiner Rest Bauern, und alle Anteile ergeben zusammen eins
      if (goal[4] < 0.02) { const f = (goal[2] + goal[3] + goal[4] - 0.02) / (goal[2] + goal[3]); goal[2] *= f; goal[3] *= f; goal[4] = 0.02; }
      for (let i = 0; i < 6; i++) S[i] += (goal[i] - S[i]) * 0.03;
    }

    // Herrscher
    if (on('herrscher')) {
      const p = rulerOf(A, r);
      if (p && (!living(p) || dice() < risk(A, p))) { if (living(p)) deathOf(A, T, p); succeed(A, G, T, r, on('familien')); if (!alive(r)) continue; C = citiesOf(A, r.id); if (!C.length) continue; }
      rustYear(A, T, r);
      if (r.gov === 0 && k.tech > 0.24 && C.length > 1) setGov(A, T, r, 2);
      else if (r.gov === 0 && k.tech > 0.24) r.gov = 1;
      else if (r.gov === 1 && C.length > 3) setGov(A, T, r, r.trade > urban * MERCHANT && dice() < 0.5 && !played(A, r) ? 3 : 2);
      // Kaiser ist nur, wer die Nachbarn deutlich überragt. Schrumpft das Reich, geht der Titel mit dem nächsten Herrscher verloren.
      else if (r.gov === 2 && C.length >= 16 && r.cells > held * 0.1 && dice() < 0.05) setGov(A, T, r, 4);
      else if (r.gov === 4 && (C.length < 10 || r.cells < held * 0.05) && r.ruler.since === A.year) setGov(A, T, r, 2);
    }
    if (!on('staedte')) continue;

    if (r.gold > r.pop * 0.027 && r.pop > 8e5 && dice() < 0.012 && !cityOf(A, r).wonder && !played(A, r)) {
      const c = cityOf(A, r), what = T.pick(['Himmelsturm', 'Großer Tempel', 'Hängende Gärten', 'Königsgrab', 'Große Bibliothek', 'Triumphbogen', 'Leuchtturm', 'Sternwarte']);
      c.wonder = what; r.gold *= 0.5;
      T.tell('bau', c.cell, 2, `{r:${r.id}} ist reich und baut in {c:${c.id}} ein Wunderwerk: ${what}.`, [r.id]);
    }
    for (const c of C) if (!c.walls && c.pop > 6000 && k.tech > 0.15 && dice() < (wars ? 0.08 : 0.015)) { c.walls = A.year; if (c.pop > 20000) T.tell('bau', c.cell, 1, `{c:${c.id}} umgibt sich mit einer Mauer.`, [r.id]); }
  }
}
/** Was die gespielte Person als Lehen hält, zahlt nur noch einen Teil an den Hof. */
const fiefLoss = (A: Age, C: City[]) => { const p = A.play && !A.play.over ? A.play.who : undefined; return p === undefined ? 0 : C.reduce((s, c) => s + (c.lord === p ? (c.pop * 0.02 + c.rural * 0.0016) * 0.7 : 0), 0); };
export function setGov(A: Age, T: Teller, r: Realm, gov: number) {
  const last = r.gov, ruler = rulerOf(A, r);
  r.gov = gov;
  T.tell('reich', cityOf(A, r).cell, gov === 4 ? 3 : 2, `{r:${r.id}} wird ${gov === 2 && last === 4 ? 'wieder zum Königreich' : gov === 3 ? 'eine Republik der Kaufleute' : gov === 4 ? 'zum Kaiserreich' : gov === 5 ? 'ein Priesterstaat' : 'ein Königreich'}, regiert von ${ruler ? nameRef(ruler) : r.ruler.name}${gov === 3 ? '' : ` aus dem Haus ${ruler ? `{h:${ruler.house}}` : r.ruler.house}`}.`, [r.id]);
}
/** So viel Handel je Stadtbewohner macht Kaufleute mächtiger als Fürsten, etwa jedes dritte Reich erreicht das. */
export const MERCHANT = 0.0085;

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

const REASON: Record<Reason, string> = { land: 'Kampf um Ackerland', schatz: 'Kampf um Bodenschätze', rache: 'Rache', volk: 'Befreiung des eigenen Volks', glaube: 'Glaubenskrieg', thron: 'Streit um den Thron', zoll: 'Handelsstreit', beute: 'Raubzug', aufstand: 'Aufstand', hand: 'Wille des Weltenbauers', spion: 'Vergeltung für Spione' };
export const reasonName = (r: Reason) => REASON[r];
const ORE_OF = [[4, 'Salz'], [5, 'Eisen'], [6, 'Kupfer'], [7, 'Silber'], [8, 'Gold'], [10, 'Edelsteinen'], [11, 'Sternerz']] as const;

/** Sucht, was `a` von `b` wollen könnte. Jeder Krieg braucht so einen Grund. */
export function motives(A: Age, a: Realm, b: Realm, pairs: [City, City][], worth: number, t: Tie): { reason: Reason; why: string; goal?: number; w: number }[] {
  const out: { reason: Reason; why: string; goal?: number; w: number }[] = [], theirs = pairs.map(([x, y]) => (x.realm === b.id ? x : y)), mine = pairs.map(([x, y]) => (x.realm === a.id ? x : y));
  const hungry = mine.find((c) => c.price[0] > DEAR), full = theirs.reduce((p, c) => (c.made[0] > p.made[0] ? c : p));
  if (hungry && full.made[0] > hungry.made[0]) out.push({ reason: 'land', goal: full.id, w: 1.2, why: phrase(A, a.id, [`In {c:${hungry.id}} wird das Brot knapp, und um {c:${full.id}} liegt fruchtbares Land.`, `Die Speicher von {c:${hungry.id}} sind leer. Um {c:${full.id}} steht das Korn hoch.`, `Hunger treibt die Leute aus {c:${hungry.id}} über die Grenze, auf die Felder von {c:${full.id}}.`]) });
  const cap = cityOf(A, a);
  for (const [g, name] of ORE_OF) {
    const need = (cap.price[g] ?? 0) / GOODS[g].base, has = theirs.find((c) => c.made[g] > 5);
    if (need > 2 && has) { out.push({ reason: 'schatz', goal: has.id, w: 0.9, why: phrase(A, a.id, [`{r:${a.id}} fehlt es an ${name}, und bei {c:${has.id}} liegen reiche Vorkommen.`, `Es geht um ${name}: Die Gruben bei {c:${has.id}} sind reich, die Lager von {r:${a.id}} leer.`, `Ohne ${name} stehen in {c:${cap.id}} die Werkstätten still. Bei {c:${has.id}} gibt es genug davon.`]) }); break; }
  }
  if (t.grudge?.[0] === a.id && A.cities[t.grudge[1]].realm === b.id) out.push({ reason: 'rache', goal: t.grudge[1], w: 1.7, why: `{r:${a.id}} will {c:${t.grudge[1]}} zurück, das im Jahr ${t.grudge[2]} verloren ging.` });
  const kin = theirs.find((c) => c.culture === a.culture && b.culture !== a.culture);
  if (kin) out.push({ reason: 'volk', goal: kin.id, w: 1.4, why: phrase(A, a.id, [`In {c:${kin.id}} leben {k:${a.culture}} unter fremder Herrschaft.`, `Die {k:${a.culture}} in {c:${kin.id}} rufen um Hilfe.`, `Alle {k:${a.culture}} sollen unter einer Krone leben, auch die in {c:${kin.id}}.`]) });
  if (schism(A, a.faith, b.faith)) out.push({ reason: 'glaube', w: 1.2, why: `Der Glaube ist zerbrochen: {r:${a.id}} folgt „{f:${a.faith}}“, {r:${b.id}} hält zu „{f:${b.faith}}“, und jeder nennt den anderen einen Ketzer.` });
  else if (a.faith !== b.faith && (a.gov === 5 || a.ruler.war > 0.7 || zealous(A, a))) out.push({ reason: 'glaube', w: 0.7, why: phrase(A, a.id, [`{r:${a.id}} folgt dem Glauben „{f:${a.faith}}“ und will ihn {r:${b.id}} aufzwingen, das an „{f:${b.faith}}“ festhält.`, `Prediger von „{f:${a.faith}}“ rufen zum Kampf gegen „{f:${b.faith}}“.`, `In {r:${b.id}} werden Anhänger von „{f:${a.faith}}“ verfolgt. Das ist der Anlass.`]) });
  if (t.spy?.[0] === b.id && A.year - t.spy[1] < 12) out.push({ reason: 'spion', w: 0.8, why: `{r:${a.id}} hat Spione von {r:${b.id}} gefasst und will Vergeltung.` });
  for (const x of A.relics ?? []) if (x.due?.[0] === a.id && x.realm === b.id && x.lost === undefined) { out.push({ reason: 'rache', goal: x.city, w: 0.9, why: `{r:${a.id}} will {s:${x.id}} zurück, das kostbare Stück liegt in {c:${x.city}}.` }); break; }
  if (t.claim === a.id) out.push({ reason: 'thron', goal: b.capital, w: 3.2, why: `${king(A, a)} von {r:${a.id}} erhebt Anspruch auf den Thron von {r:${b.id}}.` });
  if (worth > 60 && t.mood < 0 && !t.pact) out.push({ reason: 'zoll', goal: theirs[0].id, w: 0.4, why: phrase(A, a.id, [`{r:${b.id}} verlangt hohe Zölle auf der Handelsstraße nach {c:${theirs[0].id}}.`, `Seit Jahren klagen Kaufleute über die Zöllner von {c:${theirs[0].id}}.`, `Wer {c:${theirs[0].id}} hält, bestimmt den Handel. Das will {r:${a.id}} nicht länger {r:${b.id}} überlassen.`]) });
  const race = A.races[A.cultures[a.culture].race], prey = theirs.reduce((p, c) => (c.wealth > p.wealth ? c : p));
  if (race.war > 1.2 || (a.gold < 0 && race.war >= 1)) out.push({ reason: 'beute', goal: prey.id, w: race.war * 0.35, why: a.gold < 0 ? `Die Kassen von {r:${a.id}} sind leer, und {c:${prey.id}} ist reich.` : phrase(A, a.id, [`Die Krieger von {r:${a.id}} wollen Beute, und {c:${prey.id}} ist reich.`, `{r:${a.id}} braucht keinen Vorwand. Die Schatzkammern von {c:${prey.id}} genügen.`, `Man erzählt sich Wunderdinge vom Reichtum von {c:${prey.id}}.`]) });
  return out;
}
const king = (A: Age, r: Realm) => { const p = rulerOf(A, r); return p ? nameRef(p) : r.ruler.name; };
export const power = (A: Age, r: Realm) => (r.might ?? 1) * r.army * (0.55 + A.cultures[r.culture].tech) * (0.75 + 0.5 * r.ruler.war) * A.races[A.cultures[r.culture].race].war ** 0.25 * gifts(A.cultures[r.culture]).power * clamp(1.25 - r.tired * 0.4, 0.5, 1.2) * (1 + lawful(A, r).power);

/** Lust auf Krieg je nach Übermacht: Mit gutem Vorteil am größten. Wer hoffnungslos unterlegen ist, bringt weder Ruhm noch viel Beute. */
const prize = (ratio: number) => Math.min(1.8, ratio) * Math.min(1, 3 / ratio);
/** Landwehr: Wer die eigene Stadt verteidigt, hat auch die Leute von dort auf den Mauern, gleich ob das Volk kriegerisch ist oder nicht. */
const militia = (A: Age, r: Realm) => r.pop * 0.004 * (0.55 + A.cultures[r.culture].tech);
/** So stark ist ein Reich, wenn man es im eigenen Land angreift, noch ohne Mauern und Gelände. */
export const defence = (A: Age, r: Realm) => power(A, r) * (1 + 0.35 * dawn(A, r)) + militia(A, r);
/** Ab diesem Vorsprung fürchten sich die Nachbarn und helfen dem Opfer. */
export const LOOMING = 1.4;

export function startWar(A: Age, T: Teller, a: number, b: number, reason: Reason, why: string, goal?: number, allies = true): War {
  const t = tie(A, a, b), w: War = { id: A.wars.length, name: '', sides: [[a], [b]], start: A.year, reason, why, goal, score: 0, dead: 0, battles: [] };
  if (t.pact) T.tell('bund', cityOf(A, A.realms[a]).cell, 1, `{r:${a}} bricht den Vertrag mit {r:${b}}.`, [a, b]);
  t.pact = undefined; t.claim = undefined; t.mood = Math.min(t.mood, -45);
  const before = A.wars.filter((x) => x.sides.flat().includes(a) && x.sides.flat().includes(b)).length;
  w.name = reason === 'aufstand' ? `Aufstand gegen {r:${a}}` : reason === 'thron' ? `Erbfolgekrieg um {r:${b}}` : reason === 'glaube' ? `Glaubenskrieg gegen {r:${b}}` : reason === 'beute' ? `Raubzug gegen {r:${b}}` : before ? `${before + 1}. Krieg zwischen {r:${Math.min(a, b)}} und {r:${Math.max(a, b)}}` : goal === undefined ? `Krieg zwischen {r:${a}} und {r:${b}}` : `Krieg um {c:${goal}}`;
  A.wars.push(w);
  T.tell('krieg', cityOf(A, A.realms[b]).cell, A.realms[a].cities + A.realms[b].cities > 60 ? 3 : 2, `${phrase(A, w.id, [`{r:${a}} erklärt {r:${b}} den Krieg.`, `{r:${a}} greift {r:${b}} an.`, `Heere von {r:${a}} überschreiten die Grenze zu {r:${b}}.`, `Zwischen {r:${a}} und {r:${b}} bricht Krieg aus.`])} ${why}`, [a, b]);
  if (played(A, A.realms[b])) ask(A, { id: 'ueberfallen', realm: a, war: w.id });
  if (allies) for (const [key, x] of Object.entries(A.ties)) {
    if (x.pact !== 'bund') continue;
    const pair = key.split('-').map(Number);
    for (const [side, lead, chance] of [[1, b, 0.75], [0, a, 0.4]] as const) {
      if (!pair.includes(lead)) continue;
      const ally = pair[0] === lead ? pair[1] : pair[0];
      if (alive(A.realms[ally]) && played(A, A.realms[ally]) && !w.sides.flat().includes(ally)) { offer(A, 'hilferuf', 6, { realm: lead, war: w.id, n: side ? a : b }); continue; }
      if (ally === a || ally === b || !alive(A.realms[ally]) || w.sides.flat().includes(ally) || warOf(A, ally).length || T.r() > chance) continue;
      const foe = side ? a : b, foes = w.sides[1 - side];
      // Auch die Helfer der Gegenseite dürfen keine eigenen Verbündeten sein
      if (foes.some((f) => tie(A, ally, f).pact === 'bund')) continue;
      w.sides[side].push(ally); tie(A, ally, foe).mood -= 40;
      for (const f of foes) tie(A, ally, f).pact = undefined;
      T.tell('krieg', cityOf(A, A.realms[ally]).cell, A.realms[ally].cities > 6 ? 2 : 1, phrase(A, ally, [`{r:${ally}} hält zum Bündnis und tritt an der Seite von {r:${lead}} in den Krieg ein.`, `{r:${ally}} steht zu seinem Wort und schickt {r:${lead}} ein Heer.`, `Auch {r:${ally}} zieht ins Feld, als Verbündeter von {r:${lead}}.`]), [ally, lead, foe]);
    }
  }
  if (allies) counterweight(A, T, w);
  return w;
}

/** Gleichgewicht der Kräfte: Greift ein übermächtiges Reich an, helfen Nachbarn dem Opfer, die sonst selbst als Nächste dran wären. */
function counterweight(A: Age, T: Teller, w: War) {
  const a = w.sides[0][0], b = w.sides[1][0], might = power(A, A.realms[a]), rest = () => w.sides[1].reduce((s, id) => s + power(A, A.realms[id]), 0);
  if (might < LOOMING * rest()) return;
  const near = [...borders(A).values()].filter((e) => e.a === a || e.b === a).map((e) => A.realms[e.a === a ? e.b : e.a]);
  for (const n of near.sort((x, y) => tie(A, x.id, a).mood - tie(A, y.id, a).mood)) {
    if (w.sides[1].length > 3 || might < LOOMING * rest()) return;
    if (!alive(n) || played(A, n) || w.sides.flat().includes(n.id) || warOf(A, n.id).length || n.tired > 0.5) continue;
    const ta = tie(A, n.id, a), tb = tie(A, n.id, b);
    if (ta.pact || (ta.truce ?? 0) > A.year || ta.mood > 5 || tb.mood < ta.mood || power(A, n) > might * 0.9 || T.r() > 0.4) continue;
    // Gegen eigene Verbündete, die dem Angreifer helfen, zieht niemand
    if (w.sides[0].some((f) => tie(A, n.id, f).pact === 'bund')) continue;
    for (const f of w.sides[0]) tie(A, n.id, f).pact = undefined;
    w.sides[1].push(n.id); ta.mood -= 25; tb.mood += 25;
    T.tell('krieg', cityOf(A, n).cell, 2, phrase(A, n.id, [`{r:${n.id}} will nicht zusehen, wie {r:${a}} noch mächtiger wird, und stellt sich an die Seite von {r:${b}}.`, `Aus Furcht vor {r:${a}} hilft {r:${n.id}} dem Nachbarn {r:${b}}.`, `{r:${n.id}} rechnet damit, als Nächstes dran zu sein, und kämpft deshalb für {r:${b}}.`]), [n.id, a, b]);
  }
}

const LONG: Record<number, string> = { 7: 'Sieben', 8: 'Acht', 9: 'Neun', 10: 'Zehn', 11: 'Elf', 12: 'Zwölf', 13: 'Dreizehn', 14: 'Vierzehn', 15: 'Fünfzehn', 16: 'Sechzehn', 17: 'Siebzehn', 18: 'Achtzehn', 19: 'Neunzehn', 20: 'Zwanzig', 21: 'Einundzwanzig', 22: 'Zweiundzwanzig', 23: 'Dreiundzwanzig', 24: 'Vierundzwanzig', 25: 'Fünfundzwanzig', 30: 'Dreißig' };
export function endWar(A: Age, T: Teller, w: War, white = false) {
  if (w.end !== undefined) return;
  w.end = A.year;
  const [a, b] = [w.sides[0][0], w.sides[1][0]], ra = A.realms[a], rb = A.realms[b], win = white || Math.abs(w.score) < 1 ? null : w.score > 0 ? ra : rb, lose = win === ra ? rb : ra;
  const taken = win ? A.cities.filter((c) => alive(c) && c.realm === win.id && c.under.length > 1 && c.under.at(-1)![0] >= w.start && c.under.at(-2)![1] === lose.id) : [];
  for (const x of w.sides[0]) for (const y of w.sides[1]) { const t = tie(A, x, y); t.truce = A.year + 8 + Math.floor(T.r() * 22); }
  const t = tie(A, a, b);
  if (win && alive(lose)) {
    const pay = Math.max(0, lose.gold * 0.4);
    lose.gold -= pay; plunder(A, win, pay, 400 + win.pop * 0.005);
    if (taken.length) { const best = taken.reduce((p, c) => (c.pop > p.pop ? c : p)); t.grudge = [lose.id, best.id, A.year]; }
  }
  const crowned = win && win === ra && w.reason === 'thron' && alive(lose) ? claimThrone(A, T, win, lose) : '';
  const years = Math.max(1, A.year - w.start);
  // Lange Kriege heißen später nach ihrer Dauer
  if (years >= 7 && LONG[years] && w.reason !== 'aufstand' && w.reason !== 'thron' && !/jährig|^Heilig/.test(w.name)) w.name = `${LONG[years]}jähriger Krieg ${w.goal !== undefined ? `um {c:${w.goal}}` : `zwischen {r:${a}} und {r:${b}}`}`;
  w.result = !win ? phrase(A, w.id, ['Unentschieden, die Grenzen bleiben.', 'Niemand hat gewonnen, die Grenzen bleiben.', 'Beide Seiten sind erschöpft, und alles bleibt, wie es war.']) : !alive(lose) ? `{r:${win.id}} siegt, {r:${lose.id}} hört auf zu bestehen.` : `{r:${win.id}} siegt${taken.length ? ` und behält ${taken.length > 3 ? `${taken.length} Städte` : taken.map((c) => `{c:${c.id}}`).join(', ').replace(/, ([^,]*)$/, ' und $1')}` : ' und erhält Tribut'}.${crowned ? ` ${crowned}` : ''}`;
  T.tell('frieden', cityOf(A, win ?? rb).cell, w.dead > 2.5e6 ? 3 : win && !alive(lose) ? 1 : 2, `Nach ${years === 1 ? 'einem Jahr' : `${years} Jahren`} endet der Krieg zwischen {r:${a}} und {r:${b}}. ${w.result}`, [a, b]);
}

/** Kriege, in denen ein Gegner untergegangen ist, sind vorbei. */
export function endLost(A: Age, T: Teller) {
  for (const w of A.wars) if (w.end === undefined) { const [a, b] = w.sides.map((x) => alive(A.realms[x[0]])); if (!a || !b) { w.score = a ? 9 : -9; endWar(A, T, w); } }
}

function fight(A: Age, G: Ground, T: Teller, w: War) {
  for (const s of w.sides) for (let i = s.length - 1; i > 0; i--) if (!alive(A.realms[s[i]])) s.splice(i, 1);
  const [L, R] = w.sides, lead = [A.realms[L[0]], A.realms[R[0]]];
  if (!alive(lead[0]) || !alive(lead[1])) { w.score = alive(lead[0]) ? 9 : -9; endWar(A, T, w); return; }
  // Wer sein Reich selbst spielt, entscheidet auch selbst über den Frieden, solange das Volk noch mitmacht
  if (w.start === A.year && lead.some((x) => played(A, x))) return;
  const own_ = campaign(A, G, T, w), chosen = !!own_ && played(A, lead[own_.side]);
  const peace = () => { if (!chosen || lead[own_!.side].tired > 1.25) endWar(A, T, w); else offer(A, 'friede', 1, { war: w.id }); };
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
    const rough = clamp((G.days[city.cell] / (G.S.spacingKm / 28) - 1) * 0.18, 0, 0.5), fort = 1 + rough + (city.walls ? 0.3 : 0) + boonsOf(city).hold + (city.id === main[1].capital ? 0.5 : 0), guard = pw[1 - push] * (own_?.side === 1 - push ? own_.hold : 1) + militia(A, A.realms[city.realm]), hold = guard * (0.75 + 0.8 * T.r()) * fort, hit = pw[push] * (own_?.side === push ? own_.hit : 1) * (0.5 + 0.8 * T.r()), field = fieldOf(G, city.cell), walls = !!city.walls, mix = [pool(A, atk), pool(A, def)], won = hit * edge(mix[0], mix[1], field, walls) > hold;
    const lost = Math.round(Math.min(hit, hold) * (0.12 + 0.12 * T.r())) + 20;
    w.dead += lost * 2; const own = A.realms[from.realm], foe = A.realms[city.realm];
    const men = [atk, def].map((s) => Math.round(s.reduce((a, id) => a + A.realms[id].army / Math.max(1, warOf(A, id).length), 0))), fell = [won ? 0.8 : 1.3, won ? 1.3 : 0.8].map((f, i) => Math.min(men[i], Math.round(lost * f)));
    w.battles.push({ year: A.year, cell: city.cell, won: (won ? push : 1 - push) as 0 | 1, told: { city: city.id, who: [own.id, foe.id], men: men as [number, number], lost: fell as [number, number], mix: mix.map((m) => m.map((v) => Math.round(v * 100))) as [number[], number[]], field, walls, odds: +((pw[push] * (own_?.side === push ? own_.hit : 1) * 0.9) / (guard * 1.15 * fort)).toFixed(2) } });
    own.army = Math.max(10, own.army - lost * (won ? 0.8 : 1.3)); foe.army = Math.max(10, foe.army - lost * (won ? 1.3 : 0.8));
    own.tired += 0.04 + (won ? 0 : 0.06); foe.tired += 0.04 + (won ? 0.06 : 0);
    w.score += (push ? -1 : 1) * (won ? 1 : -0.4);
    battleFate(A, T, own, city, won); battleFate(A, T, foe, city, !won);
    if (!won) { if (city.pop > 15000) T.tell('schlacht', city.cell, 1, `{c:${city.id}} hält der Belagerung durch {r:${own.id}} stand.`, [own.id, foe.id]); continue; }
    const loot = city.wealth * 0.4, dead = city.pop * (0.05 + 0.13 * T.r());
    city.wealth -= loot; plunder(A, own, loot, 200 + own.pop * 0.0012); city.pop -= dead; w.dead += Math.round(dead);
    city.unrest = city.culture === own.culture ? 0.1 : 0.45;
    own.strata[5] = Math.min(0.4, own.strata[5] + 0.01 * (A.races[A.cultures[own.culture].race].war - 0.5)); own.strata[4] = 1 - own.strata.reduce((x, y, i) => (i === 4 ? x : x + y), 0);
    handOver(A, city, own.id);
    for (const c of G.land) if (A.home[c] === city.id) A.claim[c] = NO_REALM;
    if (razed(A, G, T, city, own, foe, w)) { checkRealm(A, T, foe.id, own.id); continue; }
    T.tell('schlacht', city.cell, foe.capital !== city.id ? 1 : foe.cities > 8 ? 3 : 2, foe.capital === city.id ? phrase(A, city.id, [`{r:${own.id}} erobert {c:${city.id}}, die Hauptstadt von {r:${foe.id}}.`, `{c:${city.id}} fällt. Die Hauptstadt von {r:${foe.id}} ist in der Hand von {r:${own.id}}.`, `Ausgehungert öffnet {c:${city.id}}, die Hauptstadt von {r:${foe.id}}, dem Heer von {r:${own.id}} die Tore.`, `{r:${own.id}} stürmt {c:${city.id}}, die Hauptstadt von {r:${foe.id}}.`]) : `{r:${own.id}} erobert {c:${city.id}} von {r:${foe.id}}.`, [own.id, foe.id]);
    checkRealm(A, T, foe.id, own.id);
    if (w.end === undefined && city.id === w.goal && !push && T.r() < 0.3) { peace(); return; }
  }
  if (!alive(lead[0]) || !alive(lead[1])) { w.score = alive(lead[0]) ? 9 : -9; endWar(A, T, w); return; }
  // Hat ein Krieg sein Ziel erreicht oder genug eingebracht, lenken beide Seiten ein. Große Eroberer hören später auf.
  const gain = Math.abs(w.score), chief = lead[w.score > 0 ? 0 : 1].ruler;
  if (gain >= 2 && T.r() < 0.16 * (gain - 1) * (1.35 - chief.war)) { peace(); return; }
  const sick = Math.max(lead[0].tired, lead[1].tired);
  if (sick > 0.9 && T.r() < (sick - 0.8) * 1.4) peace();
}
/** Eine Stadt sagt sich los und reißt unruhige Nachbarn mit. `lead` führt den Aufstand an, sonst jemand von dort. Mit `calm` bleibt es dabei, niemand greift zu den Waffen. */
export function revolt(A: Age, G: Ground, T: Teller, c: City, lead?: Person, calm = false): Realm {
  const { r } = T, x = A.realms[c.realm], cap = cityOf(A, x);
  // Hält jemand die Stadt als Lehen, führt diese Person den Aufstand an und nimmt ihr ganzes Land mit
  const holder = lead ? undefined : person(A, c.lord), lord = living(holder) && grown(A, holder) && !isMe(A, holder) && !seatOf(A, holder) ? holder : undefined;
  lead ??= lord;
  const with_ = citiesOf(A, x.id).filter((d) => d.id !== cap.id && d.id !== c.id && ((lord && d.lord === lord.id) || d.unrest > 0.7 || (d.prov !== undefined && d.prov === c.prov && d.unrest > 0.2) || (d.unrest > 0.35 && d.culture === c.culture && c.culture !== x.culture)) && km(G.S, c.cell, d.cell) < 1700).slice(0, 9);
  const old = lead ? undefined : A.realms.find((q) => !alive(q) && q.culture === c.culture && c.under.some(([, u]) => u === q.id));
  let n: Realm, back: Person | undefined;
  if (old && r() < 0.6) { old.gone = undefined; old.capital = c.id; old.gold = 200; old.army = c.pop * 0.06; old.tired = 0; n = old; back = exiled(A, old); found(A, T, old, back); } else n = addRealm(A, T, c, undefined, lead);
  n.gov = Math.max(1, x.gov === 0 ? 0 : 2);
  for (const d of [c, ...with_]) { handOver(A, d, n.id); d.unrest = 0; }
  n.army = with_.concat(c).reduce((s, d) => s + (d.pop + d.rural) * 0.018 * PEOPLE, 0);
  n.cities = with_.length + 1;
  const why = back ? `${nameRef(back)} aus dem alten Haus {h:${back.house}} kehrt aus der Verbannung zurück.` : lead ? `${nameRef(lead)} lässt sich dort krönen.` : c.culture !== x.culture ? `Die {k:${c.culture}} wollen nicht länger von {r:${x.id}} beherrscht werden.` : c.price[0] > HUNGER ? 'Der Hunger treibt die Menschen auf die Straße.' : x.tired > 0.4 ? 'Das Volk ist der Kriege müde.' : 'Der Hof ist weit weg und die Steuern sind hoch.';
  T.tell('aufstand', c.cell, with_.length > 6 ? 3 : 2, `{c:${c.id}}${with_.length ? ` und ${with_.length === 1 ? 'eine weitere Stadt' : `${with_.length} weitere Städte`}` : ''} ${with_.length ? 'erheben' : 'erhebt'} sich. {r:${n.id}} ${n === old ? 'ersteht wieder' : 'entsteht'}. ${why}`, [n.id, x.id]);
  if (calm || played(A, x)) { tie(A, x.id, n.id).truce = A.year + 15; if (!calm) ask(A, { id: 'abfall', realm: n.id, city: c.id }); }
  else if (r() < 0.65) startWar(A, T, x.id, n.id, 'aufstand', `{r:${x.id}} will die abgefallenen Städte zurückholen.`, c.id);
  else tie(A, x.id, n.id).truce = A.year + 15;
  return n;
}

/** Lebender Nachkomme des Hauses, das zuletzt über dieses untergegangene Reich herrschte */
function exiled(A: Age, r: Realm): Person | undefined {
  const h = (A.houses ?? []).find((x) => x.name === r.ruler.house);
  return h && (A.people ?? []).filter((p) => living(p) && p.house === h.id && p !== me(A) && A.year - p.born > A.races[A.cultures[p.folk].race].life * 0.2 && !A.realms.some((q) => alive(q) && q.ruler.id === p.id)).sort((a, b) => a.born - b.born)[0];
}

/** Woraus sich das Verhältnis zweier Nachbarn ergibt: Grund und Gewicht. Die Oberfläche zeigt dieselben Gründe. Die Reihenfolge bestimmt die Rundung, nicht ändern. */
export function tieParts(A: Age, a: Realm, b: Realm, t: Tie, e: { pairs: [City, City][]; worth: number }): [string, number][] {
  const ka = A.cultures[a.culture], kb = A.cultures[b.culture], near = ka.id === kb.id ? 22 : akin(A, ka.id, kb.id) ? 11 : ka.race === kb.race ? 4 : -12, faith = a.faith === b.faith ? 10 : schism(A, a.faith, b.faith) ? -20 : -10;
  return [
    [near === 22 ? 'dasselbe Volk' : near === 11 ? 'verwandte Völker' : near === 4 ? 'dieselbe Rasse' : 'fremde Rasse', near], [faith === 10 ? 'derselbe Glaube' : faith === -20 ? 'Streit um die Abspaltung des Glaubens' : 'anderer Glaube', faith],
    ['Gastfreundschaft als Gebot', welcome(A, a, b, e.worth)], ['reger Handel', Math.min(28, e.worth * 0.25)], ['ein kriegerischer Herrscher', -10 * Math.max(a.ruler.war, b.ruler.war)], ['eine lange gemeinsame Grenze', -Math.min(18, e.pairs.length * 2)],
    ['eine verlorene Stadt', t.grudge ? -14 : 0], ['ihr Vertrag', t.pact === 'bund' ? 14 : t.pact ? 6 : 0],
  ];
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
    const goal = tieParts(A, a, b, t, e).reduce((x, [, v]) => x + v, 0);
    t.mood += (goal - t.mood) * 0.05 + (r() - 0.5) * 7;
    t.mood = clamp(t.mood, -100, 100);
    if (t.grudge && A.year - t.grudge[2] > 120) t.grudge = undefined;
    if (t.claim !== undefined && A.year - (t.claimed ?? 0) > 60) t.claim = undefined;
    const cell = cityOf(A, a).cell, big = a.cities + b.cities > 6;
    const self = played(A, a) ? b : played(A, b) ? a : undefined;
    if (self && ((!t.pact && t.mood > 16 && e.worth > 3 && r() < 0.12) || (t.pact === 'handel' && t.mood > 32 && r() < 0.08))) offer(A, 'angebot', 6, { realm: self.id, n: t.pact ? 1 : 0 });
    else if (self && !(t.pact && t.mood < (t.pact === 'bund' ? 4 : -6))) { /* Alles andere entscheidet die gespielte Person */ }
    else if (!t.pact && t.mood > 16 && e.worth > 3 && r() < 0.06) { t.pact = 'handel'; t.since = A.year; T.tell('bund', cell, 1, `{r:${a.id}} und {r:${b.id}} schließen einen Handelsvertrag.`, [a.id, b.id]); }
    else if (t.pact === 'handel' && t.mood > 32 && r() < 0.035) { t.pact = 'bund'; t.since = A.year; const pair = on('familien') && r() < 0.6 ? couple(A, a.id, b.id) : undefined; if (pair) wed(A, ...pair); T.tell('bund', cell, 2, `${phrase(A, a.id, [`{r:${a.id}} und {r:${b.id}} verbünden sich`, `{r:${a.id}} und {r:${b.id}} schwören einander Beistand`, `Gesandte von {r:${a.id}} und {r:${b.id}} besiegeln ein Bündnis`])}${pair ? `. Dazu heiraten ${nameRef(pair[0])} und ${nameRef(pair[1])}` : ''}.`, [a.id, b.id]); }
    else if (t.pact && t.mood < (t.pact === 'bund' ? 4 : -6)) { t.pact = undefined; T.tell('bund', cell, big ? 2 : 1, `Der Vertrag zwischen {r:${a.id}} und {r:${b.id}} zerbricht.`, [a.id, b.id]); }
    // Kleine Nachbarn desselben Volks schließen sich friedlich an
    if (ka.id === kb.id && !warOf(A, a.id).length && !warOf(A, b.id).length && t.mood > 14) {
      const [big, small] = a.pop > b.pop ? [a, b] : [b, a];
      if (small.cities <= 3 && big.pop > small.pop * 1.7 && !played(A, small) && r() < 0.03) {
        T.tell('reich', cityOf(A, small).cell, small.cities > 1 ? 2 : 1, `{r:${small.id}} schließt sich friedlich {r:${big.id}} an, beide gehören zum Volk der {k:${ka.id}}.`, [small.id, big.id]);
        absorb(A, small.id, big.id); changed = true;
        continue;
      }
    }
    if (t.pact === 'bund' || (t.truce ?? 0) > A.year) continue;
    for (const [x, y] of [[a, b], [b, a]]) {
      if (!alive(x) || !alive(y) || warOf(A, x.id).length || x.tired > 0.3 || played(A, x)) continue;
      const ratio = power(A, x) / (power(A, y) + 1);
      if (ratio < 0.85) continue;
      const m = motives(A, x, y, e.pairs, e.worth, t);
      if (!m.length) continue;
      const best = m.reduce((p, q) => (q.w * (0.6 + r()) > p.w ? q : p)), race = A.races[A.cultures[x.culture].race];
      const urge = 0.05 * (x.gold < 0 && best.reason !== 'beute' ? 0.5 : 1) * temper(A, x) * best.w * race.war ** 1.1 * (0.4 + 1.2 * x.ruler.war) * prize(ratio) * clamp(1 - t.mood / 45, 0.05, 2.2);
      if (r() < urge) { startWar(A, T, x.id, y.id, best.reason, best.why, best.goal); break; }
    }
  }
  if (!on('kriege')) endLost(A, T);
  else for (const w of A.wars) if (w.end === undefined) {
    const n = w.battles.length; fight(A, G, T, w); if (w.battles.length > n) changed = true; }
  // Aufstände
  // Reiche, die in dieser Runde erst entstehen, stehen noch nicht darin und sind jung
  const stale = A.realms.map((x) => (alive(x) ? rust(A, x) : 0));
  if (on('politik')) for (const c of A.cities) {
    if (!alive(c)) continue;
    const x = A.realms[c.realm], cap = cityOf(A, x);
    const far = km(G.S, c.cell, cap.cell) / (900 + 2600 * A.cultures[x.culture].tech);
    c.unrest = clamp(c.unrest + (c.culture !== x.culture ? 0.022 * voice(x, c.culture) : 0) + (c.faith !== x.faith ? 0.006 : 0) + Math.min(0.03, far * 0.012) + Math.min(0.08, Math.max(0, x.cities - grip(A, x)) * 0.003) + x.tired * 0.012 + (c.price[0] > HUNGER ? 0.03 : 0) - 0.034 + stir(A, c, x) + 0.014 * (stale[x.id] ?? 0) - 0.012 * x.ruler.wise - 0.016 * Math.min(1, (A.year - c.under.at(-1)![0]) / 120), 0, 1.4);
    if (c.id === cap.id || c.unrest < 1 || r() > 0.09 || x.cities < 2) continue;
    revolt(A, G, T, c);
    changed = true;
  }
  mourn(A, G, T, on('familien'));
  if (changed) paintOwners(A, G);
}

export { GOVS, addCity, warPairs };
