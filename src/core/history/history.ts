import { hashStr } from '../random';
import type { Nature } from '../nature';
import { runs, type Power, type Runs } from '../powers';
import { clamp } from '../vec';
import type { World } from '../world';
import { faithYear } from './faith';
import { km, type Ground } from './ground';
import { courtYear, ensure } from './dynasty';
import { aid, barriers, hoards, storeYear } from './estate';
import { gifts, loreYear } from './lore';
import { RACES, folkName, newSpeech, faithName, type Race } from './peoples';
import { addRealm, checkRealm, cityOf, politicsYear, realmColor, realmYear } from './politics';
import { addCity, findSites, growYear, room, sailYear, spread } from './settle';
import { ctx } from './me';
import { fresh, playYear } from './play';
import { provinceYear } from './provinces';
import { shadowYear } from './shadow';
import { splitYear } from './split';
import { Teller } from './teller';
import { GOODS, needOf, tradeYear } from './trade';
import { lawful } from './acts';
import { TROOPS, forget, troopsOf, troopsYear } from './troops';
import { boonsOf } from './works';
import { NO_CITY, NO_FOLK, NO_REALM, STEP, STRATA, alive, type Age, type Happening, type Series } from './types';

export interface Start { races: Race[]; /** Zahl der Völker, die sich von selbst verteilen. 0: Sie werden von Hand angesiedelt. */ cultures: number; /** höchste Zahl der Städte */ cities: number; /** Bis zu diesem Jahr läuft die Vorgeschichte, dann steht die Zeit */ origin?: number; /** Platz in `MAGIC` */ magic?: number }
export const defaultStart = (cells: number): Start => ({ races: RACES.map((r) => ({ ...r, likes: [...r.likes], tongues: [...r.tongues] })), cultures: 16, cities: cells > 50000 ? 300 : 220, magic: 1 });
export type Site = Pick<Nature, 'land' | 'rivers'>;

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
    A.cultures.push({ id, race: race.id, name: folkName(T.r, speech), color: realmColor(id * 4 + 1), speech, faith: 0, tech: 0.1 });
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
    else { A.faiths.push({ id: A.faiths.length, name: faithName(T.r, A.faiths.map((f) => f.name)), color: realmColor(A.faiths.length * 5 + 2), since: 1 }); A.cultures[id].faith = A.faiths.length - 1; }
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
function cityYear(A: Age, T: Teller, on: Runs) {
  // Wer schon größer ist als die Städte, mit denen er handelt, zieht deren Leute an. So entstehen wenige Metropolen und viele Kleinstädte.
  const near = new Float64Array(A.cities.length), links = new Uint16Array(A.cities.length);
  for (const w of A.routes) { near[w.a] += A.cities[w.b].pop; near[w.b] += A.cities[w.a].pop; links[w.a]++; links[w.b]++; }
  for (const c of A.cities) {
    if (!alive(c)) continue;
    const k = A.cultures[c.culture], food = [0, 1, 2].reduce((s, g) => s + Math.max(0, c.has[g]) * [1, 0.8, 1.2][g], 0) / (c.pop / 1000 + 0.01), cap = A.realms[c.realm].capital === c.id, plus = aid(A, c);
    const lure = links[c.id] ? clamp((c.pop / (near[c.id] / links[c.id] + 1)) ** 0.6, 0.25, 1.6) : 0.7;
    const goal = (c.rural * (0.024 + 0.05 * k.tech) * lure + Math.sqrt(Math.max(0, c.wealth)) * 55) * gifts(k).city * (cap ? 1.5 : 1) * clamp(0.35 + (food + (plus?.food ?? 0)) * 0.65, 0.3, 1.25) * (1 + (plus?.room ?? 0)) + 200;
    if (on('leute')) c.pop += (goal - c.pop) * (goal > c.pop ? 0.028 : 0.05);
    // Wohlstand aus Gebäuden und Gesetzen: Das Geld bleibt länger in der Stadt, am Ende sammelt sich genau dieser Anteil mehr an
    if (on('wirtschaft')) c.wealth = c.wealth * (1 - 0.05 / (1 + (plus?.wealth ?? 0))) + c.pop * 0.012;
    if (on('staedte') && c.pop < 160 && c.rural < 2000 && A.year - c.founded > 40) { c.gone = A.year; T.tell('not', c.cell, 1, `{c:${c.id}} wird verlassen.`, [c.realm]); }
    // Die Stadt gleicht sich langsam ihrem Reich an
    const r = A.realms[c.realm];
    if (on('glaube') && c.culture !== r.culture && T.r() < (A.cultures[r.culture].race === k.race ? 0.006 : 0.0012) * (A.year - c.under.at(-1)![0] > 40 ? 1 : 0)) c.culture = r.culture;
  }
}

function troubleYear(A: Age, G: Ground, T: Teller) {
  const { r } = T, towns = A.cities.filter(alive);
  if (towns.length > 25 && !A.plagues.length && r() < 0.006) {
    const start = T.pick([...towns].sort((a, b) => b.pop - a.pop).slice(0, 12)), name = T.pick(['Rote Fieber', 'Schwarze Husten', 'Graue Tod', 'Schwitzende Seuche', 'Blasse Fieber']);
    A.plagues.push({ name, now: [start.id], done: [] });
    T.tell('seuche', start.cell, 3, `In {c:${start.id}} bricht eine Seuche aus: ${name.startsWith('Schw') && name.endsWith('Seuche') ? 'die' : name.endsWith('Fieber') ? 'das' : 'der'} ${name}. Sie folgt den Handelswegen.`, [start.realm]);
  }
  for (const p of A.plagues) {
    const next = new Set<number>(), hit = new Set(p.now), done = new Set([...p.done, ...p.now]);
    for (const id of p.now) { const c = A.cities[id]; c.pop *= 1 - (0.38 - 0.24 * r()) * gifts(A.cultures[c.culture]).plague * (1 - Math.min(0.8, boonsOf(c).health + lawful(A, A.realms[c.realm]).health)); c.unrest += 0.12; }
    for (const c of G.land) if (hit.has(A.home[c])) A.pop[c] *= 0.86;
    for (const w of A.routes) if (w.worth > 0.4) for (const [a, b] of [[w.a, w.b], [w.b, w.a]]) if (hit.has(a) && !done.has(b) && r() < 0.62) next.add(b);
    p.done = [...done]; p.now = [...next];
    if (!p.now.length || p.done.length > towns.length * 0.7) { if (p.done.length > 5) T.tell('seuche', A.cities[p.done[0]].cell, 2, `Die Seuche erlischt, ${p.done.length} Städte waren betroffen.`); p.now = []; }
  }
  A.plagues = A.plagues.filter((p) => p.now.length);
  if (r() < 0.03 && towns.length) {
    const c = T.pick(towns), dry = [4, 5, 6, 7].includes(G.biome[c.cell]) || r() < 0.3;
    if (dry) {
      let hurt = 0;
      for (const m of G.land) if (A.pop[m] && km(G.S, m, c.cell) < 750) { hurt += A.pop[m] * 0.1; A.pop[m] *= 0.9; }
      if (hurt > 40000) T.tell('not', c.cell, 2, `Eine Dürre trifft das Land um {c:${c.id}}. Etwa ${hurt > 2e6 ? `${Math.round(hurt / 1e6)} Millionen` : `${Math.round(hurt / 1000)} Tausend`} Menschen verhungern oder ziehen fort.`, [c.realm]);
    }
  }
  for (const c of towns) if (r() < 0.0006) {
    const hot = [c.cell, ...G.S.nb.slice(G.S.off[c.cell], G.S.off[c.cell + 1])].some((m) => G.volcano[m]);
    if (hot) { c.pop *= 0.45; c.wealth *= 0.4; T.tell('not', c.cell, c.pop > 9000 ? 3 : 2, `Der Vulkan bei {c:${c.id}} bricht aus und begräbt Teile der Stadt.`, [c.realm]); }
  }
}

function foundCities(A: Age, G: Ground, T: Teller, habitable: number): boolean {
  const sites = findSites(A, G, A.found, habitable);
  for (const cell of sites) {
    const folk = A.folk[cell], k = A.cultures[folk], reach = 350 + 1100 * k.tech;
    let realm = A.owner[cell];
    if (realm === NO_REALM) {
      let near = reach;
      for (const c of A.cities) if (alive(c) && c.culture === folk) { const d = km(G.S, c.cell, cell); if (d < near) { near = d; realm = c.realm; } }
      if (realm !== NO_REALM && T.r() < 0.3) realm = NO_REALM;
    }
    const c = addCity(A, G, T, cell, folk, 0);
    if (realm === NO_REALM) {
      const r = addRealm(A, T, c);
      c.realm = r.id; c.under = [[A.year, r.id]];
      T.tell('reich', cell, 2, `Die {k:${folk}} gründen {c:${c.id}}. Daraus wächst {r:${r.id}}.`, [r.id]);
    } else { c.realm = realm; c.under = [[A.year, realm]]; T.tell('stadt', cell, 1, `{r:${realm}} gründet {c:${c.id}}${c.port ? ' an der Küste' : G.river[cell] ? ' am Fluss' : ''}.`, [realm]); }
  }
  return sites.length > 0;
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
    this.habitable = Math.max(1, G.land.reduce((a, c) => a + (G.fertile[c] > 0.12 ? G.area : 0), 0));
  }
  /** Das Gelände kann sich seit dem letzten Jahr geändert haben: Was jetzt unter Wasser liegt, ist verloren. */
  private flood() {
    const { A, G } = this;
    for (let c = 0; c < A.pop.length; c++) if (G.wet[c] && (A.folk[c] !== NO_FOLK || A.owner[c] !== NO_REALM)) { A.pop[c] = 0; A.folk[c] = NO_FOLK; A.owner[c] = A.claim[c] = NO_REALM; A.dirty = true; }
    for (const c of A.cities) if (alive(c)) { if (G.wet[c.cell]) { c.gone = A.year; A.dirty = true; this.T.tell('not', c.cell, 3, `Das Meer verschlingt {c:${c.id}}.`, [c.realm]); } else c.port = !!G.coast[c.cell]; }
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
    if (on('leute')) { growYear(A, G, T); sailYear(A, G, T); }
    if (A.year % 5 === 0 || A.dirty) {
      if ((on('staedte') && foundCities(A, G, T, this.habitable)) || A.dirty || A.year % 10 === 0) spread(A, G);
      A.dirty = false;
    }
    if (A.cities.length) {
      tradeYear(A, barriers(A), hoards(A) ? () => { const x = ctx(A, G, T); if (x) storeYear(x); } : undefined); cityYear(A, T, on); realmYear(A, G, T, on); troopsYear(A, on); courtYear(A, G, T, on); politicsYear(A, G, T, on);
      provinceYear(A, G, T, on);
      if (on('glaube')) faithYear(A, G, T, on);
      if (on('schatten')) shadowYear(A, G, T);
      if (on('unglueck')) troubleYear(A, G, T);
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
  const race = A.races.map(() => 0), folk = A.cultures.map(() => 0), faith = A.faiths.map(() => 0), realmRace = new Map<string, number>();
  const count = (k: number, realm: number, p: number) => {
    folk[k] += p; race[A.cultures[k].race] += p;
    if (realm !== NO_REALM) { const key = `r${realm}.rasse.${A.cultures[k].race}`; realmRace.set(key, (realmRace.get(key) ?? 0) + p); }
  };
  for (let c = 0; c < A.pop.length; c++) if (A.pop[c] > 0) { count(A.folk[c], A.owner[c], A.pop[c]); const h = A.home[c]; faith[h === NO_CITY ? A.cultures[A.folk[c]].faith : A.cities[h].faith] += A.pop[c]; }
  let urban = 0, wealth = 0;
  const made = GOODS.map(() => 0), sold = GOODS.map(() => 0), price = GOODS.map(() => 0), used = GOODS.map(() => 0), realmMade = new Map<string, number>(), towns = A.cities.filter(alive);
  for (const c of towns) {
    count(c.culture, c.realm, c.pop); faith[c.faith] += c.pop; urban += c.pop; wealth += c.wealth;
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
  for (const m of [realmRace, realmMade]) for (const [k, v] of m) put(k, v);
  GOODS.forEach((_, g) => { put(`ware.${g}`, made[g]); put(`handel.${g}`, sold[g]); put(`preis.${g}`, used[g] ? price[g] / used[g] : 0); });
  put('stadtvolk', urban); put('landvolk', Math.max(0, all - urban)); put('staedte', towns.length); put('reiche', A.realms.filter(alive).length); put('kriege', A.wars.filter((w) => w.end === undefined).length); put('tote', A.wars.reduce((a, w) => a + w.dead, 0)); put('vermoegen', wealth);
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
