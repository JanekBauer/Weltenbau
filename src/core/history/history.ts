import { hashStr } from '../random';
import type { Nature } from '../nature';
import { runs, type Power, type Runs } from '../powers';
import { clamp } from '../vec';
import type { World } from '../world';
import { faithYear } from './faith';
import { habitableOf, km, type Ground } from './ground';
import { courtYear, ensure } from './dynasty';
import { envoyYear } from './envoys';
import { aid, barriers, hoards, storeYear } from './estate';
import { gifts, loreYear } from './lore';
import { relicYear } from './relics';
import { RACES, folkName, newSpeech, faithName, type Race } from './peoples';
import { freshColor } from './distinct';
import { faithAt, makeupOf } from './makeup';
import { newTownName, wane } from './ruins';
import { addRealm, checkRealm, cityOf, politicsYear, realmYear } from './politics';
import { harborYear, landingYear, trafficOf } from './harbors';
import { WHY, reasons, whyAt } from './sites';
import { addCity, digYear, findSites, growYear, room, sailYear, spread } from './settle';
import { ctx } from './me';
import { fresh, playYear } from './play';
import { provinceYear } from './provinces';
import { villageYear } from './villages';
import { mishapYear, plagueYear, weatherYear } from './seasons';
import { shadowYear } from './shadow';
import { splitYear } from './split';
import { phrase, Teller } from './teller';
import { GOODS, needOf, tradeYear } from './trade';
import { TROOPS, forget, troopsOf, troopsYear } from './troops';
import { NO_CITY, NO_FOLK, NO_REALM, STEP, STRATA, alive, type Age, type City, type Happening, type Series } from './types';

export interface Start { races: Race[]; /** Zahl der Völker, die sich von selbst verteilen. 0: Sie werden von Hand angesiedelt. */ cultures: number; /** höchste Zahl der Städte */ cities: number; /** Bis zu diesem Jahr läuft die Vorgeschichte, dann steht die Zeit */ origin?: number; /** Platz in `MAGIC` */ magic?: number }
export const defaultStart = (cells: number): Start => ({ races: RACES.map((r) => ({ ...r, likes: [...r.likes], tongues: [...r.tongues] })), cultures: 16, cities: cells > 50000 ? 340 : 260, magic: 1 });
export type Site = Pick<Nature, 'land' | 'rivers' | 'fish'>;

/** Setzt die ersten Stämme an die besten Plätze, weit voneinander entfernt. */
export function begin(G: Ground, w: Pick<World, 'seed'>, o: Start): { now: Age; log: Happening[] } {
  const n = G.S.n, races = o.races.filter((r) => r.on);
  const A: Age = {
    year: 1, dice: hashStr(w.seed + ':volk') | 0, races: o.races, cultures: [], faiths: [], cities: [], realms: [], ties: {}, wars: [], routes: [], plagues: [], found: o.cities, strata: [...STRATA], magic: o.magic ?? 0,
    pop: new Float32Array(n), folk: new Uint8Array(n).fill(NO_FOLK), home: new Uint16Array(n).fill(NO_CITY), owner: new Uint16Array(n).fill(NO_REALM), claim: new Uint16Array(n).fill(NO_REALM),
  };
  const T = new Teller(A), spots: number[] = [];
  if (!races.length || !G.land.length) return { now: A, log: [] };
  for (let i = 0; i < Math.min(24, o.cultures); i++) {
    const race = races[i % races.length], id = A.cultures.length;
    const speech = newSpeech(T.r, race);
    A.cultures.push({ id, race: race.id, name: folkName(T.r, speech), color: freshColor(A.cultures.map((x) => x.color), [], id), speech, faith: 0, tech: 0.1 });
    let best = -1, most = 0;
    for (let k = 0; k < 500; k++) {
      const c = G.land[Math.floor(T.r() * G.land.length)], near = spots.reduce((m, s) => Math.min(m, km(G.S, s, c)), 1e9);
      const v = room(A, G, c, id) * (1 + 0.6 * G.river[c]) * clamp(near / 2800, 0.02, 1) ** 1.5;
      if (v > most) { most = v; best = c; }
    }
    if (best < 0) { A.cultures.pop(); continue; }
    spots.push(best);
    const like = A.faiths.find((f) => f.id < i && T.r() < 0.12);
    if (like) A.cultures[id].faith = like.id;
    else { A.faiths.push({ id: A.faiths.length, name: faithName(T.r, A.faiths.map((f) => f.name)), color: freshColor(A.faiths.map((x) => x.color), [], A.faiths.length), since: 1 }); A.cultures[id].faith = A.faiths.length - 1; }
    // Die Heimat reicht in jedem Netz etwa 400 km weit
    const ring = [best], near = new Set(ring);
    for (let x = 0; x < ring.length; x++) for (let q = G.S.off[ring[x]]; q < G.S.off[ring[x] + 1]; q++) { const m = G.S.nb[q]; if (!near.has(m) && (!x || km(G.S, best, m) < 400)) { near.add(m); ring.push(m); } }
    for (const c of ring) if (!G.wet[c] && A.folk[c] === NO_FOLK) { A.folk[c] = id; A.pop[c] = room(A, G, c, id) * 0.35; }
    T.tell('reich', best, 2, `Die {k:${id}} (${race.name}) werden sesshaft.`);
  }
  return { now: A, log: T.log };
}

export const ageName = (tech: number) => (tech < 0.18 ? 'Bronzezeit' : tech < 0.35 ? 'Eisenzeit' : tech < 0.6 ? 'Mittelalter' : tech < 0.85 ? 'Zeit der Entdeckungen' : 'Zeit der Maschinen');

/** Städte wachsen mit Umland und Handel und schrumpfen bei Hunger. */
function cityYear(A: Age, G: Ground, T: Teller, on: Runs) {
  // Wer schon größer ist als die Städte, mit denen er handelt, zieht deren Leute an. So entstehen wenige Metropolen und viele Kleinstädte.
  const near = new Float64Array(A.cities.length), links = new Uint16Array(A.cities.length);
  for (const w of A.routes) { near[w.a] += A.cities[w.b].pop; near[w.b] += A.cities[w.a].pop; links[w.a]++; links[w.b]++; }
  for (const c of A.cities) {
    if (!alive(c)) continue;
    const k = A.cultures[c.culture], food = [0, 1, 2].reduce((s, g) => s + Math.max(0, c.has[g]) * [1, 0.8, 1.2][g], 0) / (c.pop / 1000 + 0.01), cap = A.realms[c.realm].capital === c.id, plus = aid(A, c);
    const lure = links[c.id] ? clamp(c.pop / (near[c.id] / links[c.id] + 1), 0.12, 2.2) : 0.5;
    const goal = (c.rural * (0.024 + 0.05 * k.tech) * lure + Math.sqrt(Math.max(0, c.wealth)) * 55) * gifts(k).city * (cap ? clamp(1.1 + 0.2 * Math.sqrt(A.realms[c.realm].cities), 1.3, 2.3) : 1) * clamp(0.35 + (food + (plus?.food ?? 0)) * 0.65, 0.3, 1.25) * (1 + (plus?.room ?? 0)) * (c.fades ? 0.02 : 1) + 200;
    if (on('leute')) c.pop += (goal - c.pop) * (goal > c.pop ? 0.028 : 0.05);
    // Wohlstand aus Gebäuden und Gesetzen: Das Geld bleibt länger in der Stadt, am Ende sammelt sich genau dieser Anteil mehr an
    if (on('wirtschaft')) c.wealth = c.wealth * (1 - 0.05 / (1 + (plus?.wealth ?? 0))) + c.pop * 0.012;
    c.peak = Math.max(c.peak ?? 0, Math.round(c.pop));
    if (on('staedte')) wane(A, G, T, c, cap);
    if (!alive(c)) continue;
    // Die Stadt gleicht sich langsam ihrem Reich an
    const r = A.realms[c.realm];
    if (on('glaube') && c.culture !== r.culture && T.r() < (A.cultures[r.culture].race === k.race ? 0.006 : 0.0012) * (A.year - c.under.at(-1)![0] > 40 ? 1 : 0)) c.culture = r.culture;
  }
  if (on('staedte') && A.year % 5 === 0) crown(A, T);
}
/** Erzählt, wenn eine Stadt die bisher größte der Welt deutlich überholt. */
function crown(A: Age, T: Teller) {
  const top = A.cities.reduce<City | undefined>((m, c) => (alive(c) && !(m && m.pop >= c.pop) ? c : m), undefined), old = A.prime === undefined ? undefined : A.cities[A.prime];
  if (!top || top === old || top.pop < 20000 || (old && alive(old) && top.pop < old.pop * 1.2)) return;
  A.prime = top.id;
  if (old) T.tell('stadt', top.cell, 2, `{c:${top.id}} ist jetzt die größte Stadt der Welt${alive(old) ? ` und überholt {c:${old.id}}` : `, seit es {c:${old.id}} nicht mehr gibt`}.`, [top.realm]);
}

function foundCities(A: Age, G: Ground, T: Teller, habitable: number): boolean {
  const traffic = trafficOf(A, G), room = A.found - A.cities.filter(alive).length, docks = landingYear(A, G, traffic).slice(0, Math.max(0, Math.min(2, room)));
  digYear(A, G, T);
  for (const cell of docks) found(A, G, T, cell, [WHY.Landeplatz, ...reasons(G, cell, traffic[cell])]);
  villageYear(A, G, A.found, habitable, traffic);
  const sites = findSites(A, G, A.found, habitable, traffic);
  for (const cell of sites) found(A, G, T, cell, reasons(G, cell, traffic[cell]));
  harborYear(A, G, T);
  return docks.length + sites.length > 0;
}
/** Gründet eine Stadt aus den genannten Gründen, das Wichtigste zuerst. */
function found(A: Age, G: Ground, T: Teller, cell: number, why: number[]) {
  const folk = A.folk[cell], k = A.cultures[folk], reach = 350 + 1100 * k.tech, dock = why[0] === WHY.Landeplatz;
  let realm = A.owner[cell];
  if (realm === NO_REALM) {
    let near = reach;
    for (const c of A.cities) if (alive(c) && c.culture === folk) { const d = km(G.S, c.cell, cell); if (d < near) { near = d; realm = c.realm; } }
    if (realm !== NO_REALM && T.r() < 0.3) realm = NO_REALM;
  }
  const c = addCity(A, G, T, cell, folk, 0, newTownName(A, G, cell, folk)), grown = c.hamlet !== undefined, at = whyAt(G, cell, why[0]);
  c.why = why.slice(0, 3);
  if (dock) { c.port = true; A.landings = A.landings?.filter((l) => l.cell !== cell); }
  if (realm === NO_REALM) {
    const r = addRealm(A, T, c);
    c.realm = r.id; c.under = [[A.year, r.id]];
    T.tell('reich', cell, 2, dock ? `Von hier stechen so viele Boote in See, dass aus dem Fischerdorf die Hafenstadt {c:${c.id}} wird. Daraus wächst {r:${r.id}}.` : grown ? phrase(A, c.id, [`Das Dorf {c:${c.id}} der {k:${folk}}, ${at}, wird zur Stadt. Daraus wächst {r:${r.id}}.`, `Aus dem Dorf {c:${c.id}}, ${at}, ist eine Stadt geworden. Die {k:${folk}} dort nennen ihr Reich {r:${r.id}}.`, `Mehrere Sippen der {k:${folk}} schließen sich zusammen: Ihr Dorf {c:${c.id}}, ${at}, wird Hauptstadt von {r:${r.id}}.`]) : phrase(A, c.id, [`Die {k:${folk}} gründen {c:${c.id}}, ${at}. Daraus wächst {r:${r.id}}.`, `Die {k:${folk}} bauen die Stadt {c:${c.id}}, ${at}. Sie nennen ihr Reich {r:${r.id}}.`, `Mehrere Sippen der {k:${folk}} schließen sich zusammen: {c:${c.id}} wird Hauptstadt von {r:${r.id}}.`, `{r:${r.id}} entsteht. Erste Stadt der {k:${folk}} dort ist {c:${c.id}}, ${at}.`]), [r.id]);
  } else { c.realm = realm; c.under = [[A.year, realm]]; T.tell('stadt', cell, 1, dock ? `Von hier stechen so viele Boote in See, dass aus dem Fischerdorf die Hafenstadt {c:${c.id}} wird.` : grown ? `Das Dorf {c:${c.id}} in {r:${realm}}, ${at}, wächst zur Stadt heran.` : `{r:${realm}} gründet {c:${c.id}}, ${at}.`, [realm]); }
}

/** Rechnet Jahr für Jahr weiter. Verändert `A` und meldet, was geschah. */
export class Historian {
  private T: Teller;
  private habitable: number;
  private on: Runs;
  /** `self`: im Handbetrieb nur, was in der Liste steht */
  constructor(private A: Age, private G: Ground, self?: Power[]) {
    this.on = runs(self);
    this.T = new Teller(A);
    this.flood();
    ensure(A);
    this.habitable = habitableOf(G);
  }
  /** Das Gelände kann sich seit dem letzten Jahr geändert haben: Was jetzt unter Wasser liegt, ist verloren. */
  private flood() {
    const { A, G } = this;
    for (let c = 0; c < A.pop.length; c++) if (G.wet[c] && (A.folk[c] !== NO_FOLK || A.owner[c] !== NO_REALM)) { A.pop[c] = 0; A.folk[c] = NO_FOLK; A.owner[c] = A.claim[c] = NO_REALM; A.dirty = true; }
    for (const c of A.cities) if (alive(c)) { if (G.wet[c.cell]) { c.gone = A.year; A.dirty = true; this.T.tell('not', c.cell, 3, `Das Meer verschlingt {c:${c.id}}.`, [c.realm]); } else c.port &&= G.haven[c.cell] > 0; }
    // Ältere Weltdateien können Städte enthalten, deren Reich als untergegangen gilt. Dann lebt es noch.
    for (const c of A.cities) if (alive(c) && !alive(A.realms[c.realm])) { A.realms[c.realm].gone = undefined; checkRealm(A, this.T, c.realm); A.dirty = true; }
    this.lost = this.T.log;
  }
  private lost: Happening[] = [];
  year(): Happening[] {
    const { A, G, T, on } = this;
    A.year++;
    T.log = this.lost;
    this.lost = [];
    fresh(A);
    if (on('unglueck')) weatherYear(A, T);
    if (on('leute')) { growYear(A, G, T); sailYear(A, G, T); }
    if (A.year % 5 === 0 || A.dirty) {
      if ((on('staedte') && foundCities(A, G, T, this.habitable)) || A.dirty || A.year % 10 === 0) spread(A, G);
      A.dirty = false;
    }
    if (A.cities.length) {
      tradeYear(A, barriers(A), hoards(A) ? () => { const x = ctx(A, G, T); if (x) storeYear(x); } : undefined); cityYear(A, G, T, on); realmYear(A, G, T, on); troopsYear(A, on); courtYear(A, G, T, on); if (on('familien')) envoyYear(A, T); if (on('helden')) relicYear(A, G, T); politicsYear(A, G, T, on);
      // Zerstörte und verlassene Städte haben ab sofort kein Umland und keine Wege mehr
      if (A.dirty) { spread(A, G); A.dirty = false; }
      provinceYear(A, G, T, on);
      if (on('glaube')) faithYear(A, G, T, on);
      if (on('schatten')) shadowYear(A, G, T);
      if (on('unglueck')) { plagueYear(A, G, T); mishapYear(A, G, T); }
    }
    if (on('glaube')) loreYear(A, T);
    if (on('sprachen') && A.year % 10 === 0) splitYear(A, G, T);
    playYear(A, G, T);
    // Vergessene Verhältnisse und alte Kriege sollen den Stand nicht aufblähen
    if (A.year % 50 === 0) forget(A);
    if (A.year % 50 === 0) for (const [k, t] of Object.entries(A.ties)) if (A.year - t.touch > 60 && !t.pact) delete A.ties[k];
    return T.log;
  }
}

/** Trägt alle fünf Jahre jede zählbare Größe ein. */
export function record(A: Age, put: (key: string, value: number) => void) {
  const race = A.races.map(() => 0), folk = A.cultures.map(() => 0), faith = A.faiths.map(() => 0);
  const count = (k: number, f: number, p: number) => { folk[k] += p; race[A.cultures[k].race] += p; faith[f] += p; };
  for (let c = 0; c < A.pop.length; c++) if (A.pop[c] > 0) count(A.folk[c], faithAt(A, c), A.pop[c]);
  let urban = 0, wealth = 0;
  const made = GOODS.map(() => 0), sold = GOODS.map(() => 0), price = GOODS.map(() => 0), used = GOODS.map(() => 0), realmMade = new Map<string, number>(), towns = A.cities.filter(alive);
  for (const c of towns) {
    count(c.culture, c.faith, c.pop); urban += c.pop; wealth += c.wealth;
    c.made.forEach((v, g) => { v += c.extra?.[g] ?? 0; made[g] += v; const n = needOf(c, g); price[g] += c.price[g] * n; used[g] += n; const key = `r${c.realm}.ware.${g}`; realmMade.set(key, (realmMade.get(key) ?? 0) + v); });
  }
  for (const w of A.routes) w.flow.forEach((f, g) => { sold[g] += Math.abs(f); });
  const all = race.reduce((a, b) => a + b, 0), strata = A.strata.map(() => 0), arms = TROOPS.map(() => 0);
  race.forEach((v, i) => put(`rasse.${i}`, v)); folk.forEach((v, i) => put(`volk.${i}`, v)); faith.forEach((v, i) => put(`glaube.${i}`, v)); for (const k of A.cultures) if (k.gone === undefined) put(`wissen.${k.id}`, k.tech * 100);
  for (const r of A.realms) {
    if (!alive(r)) continue;
    r.strata.forEach((s, i) => { strata[i] += s * r.pop; put(`r${r.id}.schicht.${i}`, s * r.pop); });
    troopsOf(A, r).forEach((v, i) => { arms[i] += v * r.army; });
    put(`r${r.id}.leute`, r.pop); put(`r${r.id}.land`, r.cells * 510.07e6 / A.pop.length); put(`r${r.id}.gold`, Math.max(0, r.gold)); put(`r${r.id}.heer`, r.army); put(`r${r.id}.staedte`, r.cities); put(`r${r.id}.handel`, r.trade);
  }
  strata[4] += Math.max(0, all - strata.reduce((a, b) => a + b, 0));
  strata.forEach((v, i) => put(`schicht.${i}`, v));
  arms.forEach((v, i) => { if (v > 0) put(`truppe.${i}`, v); });
  for (const [k, v] of realmMade) put(k, v);
  for (const [r, m] of makeupOf(A)) for (const [name, side] of [['rasse', m.race], ['volk', m.folk], ['glaube', m.faith]] as const) for (const [k, v] of side) put(`r${r}.${name}.${k}`, v);
  GOODS.forEach((_, g) => { put(`ware.${g}`, made[g]); put(`handel.${g}`, sold[g]); put(`preis.${g}`, used[g] ? price[g] / used[g] : 0); });
  put('stadtvolk', urban); put('landvolk', Math.max(0, all - urban)); put('staedte', towns.length); put('reiche', A.realms.filter(alive).length); put('kriege', A.wars.filter((w) => w.end === undefined).length); put('tote', A.wars.reduce((a, w) => a + w.dead, 0)); put('vermoegen', wealth);
  if (A.weather) put('witterung', 100 + 100 * A.weather.now * 0.2);
}
export function recordTo(series: Series, A: Age) {
  const at = Math.floor(A.year / STEP);
  record(A, (key, value) => {
    const s = (series[key] ??= { from: at, v: [] });
    while (s.from + s.v.length < at) s.v.push(0);
    s.v[at - s.from] = value >= 1000 ? Math.round(value) : +value.toPrecision(3);
  });
}
export { cityOf };
