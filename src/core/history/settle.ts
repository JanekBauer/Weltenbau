import { clamp } from '../vec';
import { Heap, isOre, km, type Ground } from './ground';
import { gifts } from './lore';
import { HAVEN, WHY, isHarsh, merits, reasons, whyAt, worth } from './sites';
import { Biome } from '../land';
import { freshName } from './distinct';
import { cityName, type Place } from './peoples';
import { yieldOf } from './seasons';
import { GOODS, harvest } from './trade';
import { NO_CITY, NO_FOLK, NO_REALM, alive, type Age, type City, type Route } from './types';
import type { Teller } from './teller';
import { RIPE } from './villages';

/** Menschen, die eine Zelle ernährt */
export function room(A: Age, G: Ground, c: number, folk: number): number {
  const k = A.cultures[folk], like = A.races[k.race].likes[G.biome[c]], f = G.fertile[c];
  return G.area * like * yieldOf(A, G.biome[c]) * (f ** 1.15 * (6 + 8 * k.tech) * gifts(k).feed + (G.coast[c] ? 0.7 : 0) + (isOre(G.ore[c]) ? 0.5 : 0) + 0.12);
}

/** Landvolk wächst, bis der Boden voll ist, und zieht dann weiter. */
export function growYear(A: Age, G: Ground, T: Teller) {
  // Jede neue Zelle muss sich erst füllen, ehe es weitergeht. Kleine Zellen bräuchten für dieselbe Strecke länger, das gleicht der Nenner aus.
  const { S } = G, { pop, folk, home } = A, dx = S.spacingKm, wander = clamp(10 / dx / clamp(1.28 - 66.7 / dx, 0.25, 1), 0.01, 0.6);
  for (const c of G.land) {
    const p = pop[c];
    if (p <= 0) continue;
    const f = folk[c], race = A.races[A.cultures[f].race], cap = room(A, G, c, f) + 1;
    pop[c] = p * (1 + clamp(0.022 * race.growth * (1 - p / cap), -0.05, 0.03));
    if (pop[c] < 5) { pop[c] = 0; folk[c] = NO_FOLK; continue; }
    if (p < 0.1 * cap || T.r() > wander) continue;
    const m = S.nb[S.off[c] + Math.floor(T.r() * (S.off[c + 1] - S.off[c]))];
    if (G.wet[m]) continue;
    const there = room(A, G, m, f), go = p * 0.14;
    if (folk[m] === NO_FOLK) { if (there > G.area * 0.12) { pop[m] = go; folk[m] = f; pop[c] -= go; } }
    else if (folk[m] === f) { if (pop[m] / there < (p / cap) * 0.7) { pop[m] += go; pop[c] -= go; } }
    else if (pop[m] < go) { pop[m] += go; folk[m] = f; pop[c] -= go; }
    else if (home[m] !== NO_CITY && home[c] !== NO_CITY) {
      // An der Sprachgrenze setzt sich langsam das Volk der Herrscher durch
      const mine = A.realms[A.cities[home[m]].realm].culture === f, same = A.cultures[folk[m]].race === A.cultures[f].race;
      if (mine && T.r() < (same ? 0.22 : 0.05)) folk[m] = f;
    }
  }
}

/** Hafenstädte schicken Siedler an leere Küsten. */
export function sailYear(A: Age, G: Ground, T: Teller) {
  const ports = A.cities.filter((c) => alive(c) && c.port && c.pop > 2500);
  for (const c of ports) {
    const k = A.cultures[c.culture];
    if (T.r() > 0.05 * (0.3 + k.tech)) continue;
    const far = 500 + 5200 * k.tech ** 1.5 * gifts(k).sail;
    let best = -1, most = G.area * 0.35;
    for (let i = 0; i < 60; i++) {
      const m = G.land[Math.floor(T.r() * G.land.length)];
      if (!G.coast[m] || A.folk[m] !== NO_FOLK || km(G.S, c.cell, m) > far) continue;
      const v = room(A, G, m, c.culture) * (0.6 + 0.8 * G.haven[m]);
      if (v > most) { most = v; best = m; }
    }
    if (best < 0) continue;
    A.folk[best] = c.culture; A.pop[best] = Math.min(4000, most * 0.3);
    if (km(G.S, c.cell, best) > 1500) T.tell('stadt', best, 1, `Siedler aus {c:${c.id}} landen an einer fernen Küste.`, [c.realm]);
  }
}

const WOODS = new Set<number>([Biome.Regenwald, Biome.Laubwald, Biome.Mischwald, Biome.Nadelwald]);
export const placeOf = (G: Ground, c: number): Place => ({ coast: G.haven[c] >= HAVEN, river: !!G.river[c], hill: G.height[c] > 600 || G.biome[c] === Biome.Fels, wood: WOODS.has(G.biome[c]) });
export function addCity(A: Age, G: Ground, T: Teller, cell: number, culture: number, realm: number, name?: string): City {
  const k = A.cultures[culture], taken = new Set([...A.cities, ...(A.villages ?? [])].map((c) => c.name)), old = A.villages?.find((v) => v.cell === cell);
  const at = placeOf(G, cell);
  const n = old?.name ?? name ?? freshName(() => cityName(T.r, k.speech, at), A.cities.filter((c) => alive(c) && km(G.S, c.cell, cell) < 1600).map((c) => c.name), taken);
  const c: City = {
    id: A.cities.length, name: n, cell, founded: A.year, culture, faith: k.faith, realm, pop: 400 + 0.02 * A.pop[cell], wealth: 100, unrest: 0, port: G.haven[cell] >= HAVEN,
    under: [[A.year, realm]], made: GOODS.map(() => 0), has: GOODS.map(() => 0), price: GOODS.map((g) => g.base), rural: 0, why: reasons(G, cell),
  };
  if (old) { c.hamlet = old.since; A.villages = A.villages!.filter((v) => v !== old); }
  A.cities.push(c);
  return c;
}

/** Üblicher Abstand zwischen Städten in km. Er sinkt mit dem Wissen. */
export const gapOf = (A: Age, most: number, habitable: number) => 0.72 * Math.sqrt(habitable / most) * (1.3 - 0.5 * Math.min(1, Math.max(0, ...A.cultures.map((k) => k.tech)) * 1.4));
/** Welche Dörfer jetzt zu Städten werden. Es muss Wasser, Leute und einen Grund geben (sites.ts). Wo viel für eine Stadt spricht, liegen sie dichter. */
export function findSites(A: Age, G: Ground, most: number, habitable: number, traffic?: Float32Array): number[] {
  const { S } = G, towns = A.cities.filter(alive);
  if (towns.length >= most) return [];
  const gap = gapOf(A, most, habitable), from = A.villages?.filter((v) => A.year - v.since >= RIPE).map((v) => v.cell) ?? G.land, list: [number, number, number][] = [];
  for (const c of from) {
    const mine = isOre(G.ore[c]);
    if (A.pop[c] < (mine ? 5 : G.area * 0.6)) continue;
    let p = A.pop[c], k = 1;
    for (let q = S.off[c]; q < S.off[c + 1]; q++) { p += A.pop[S.nb[q]]; k++; }
    const folk = p / k / G.area;
    if (!mine && folk < 0.4) continue;
    const good = worth(G, c, merits(G, c, traffic?.[c]));
    if (!good) continue;
    // Zum Erz ziehen die Leute, auch wenn dort vorher kaum jemand lebte
    const v = (mine ? Math.max(1.1, folk) : folk) * (0.55 + 0.7 * good) * (G.height[c] > 2500 ? 0.6 : 1);
    if (v > 1.3) list.push([v, c, clamp(1.4 - 0.32 * good, 0.65, 1.3)]);
  }
  list.sort((a, b) => b[0] - a[0]);
  const out: number[] = [], spots = towns.map((t) => t.cell), room = Math.max(2, Math.round(most / 30));
  // Ein gutes Viertel der Plätze bleibt dem herrenlosen Land, sonst füllt sich nur die Mitte der Reiche
  const inner = most * 0.72;
  for (const [, c, wide] of list) {
    if (out.length >= room || towns.length + out.length >= most) break;
    if (A.owner[c] !== NO_REALM && spots.length >= inner) continue;
    if (spots.every((s) => km(S, s, c) > gap * wide)) { out.push(c); spots.push(c); }
  }
  return out;
}

const lodes = new WeakMap<Uint8Array, number[]>();
/** Schürfer ziehen dem Erz nach, auch an den einzigen See der Wüste. Aber nur, wenn es dort Wasser gibt. */
export function digYear(A: Age, G: Ground, T: Teller) {
  let list = lodes.get(G.ore);
  if (!list) lodes.set(G.ore, (list = [...G.land].filter((c) => isOre(G.ore[c]) && isHarsh(G.biome[c]) && worth(G, c) > 0)));
  for (const cell of list) {
    if (A.folk[cell] !== NO_FOLK || T.r() > 0.06) continue;
    let from: City | undefined, d = Infinity;
    for (const c of A.cities) if (alive(c)) { const e = km(G.S, c.cell, cell); if (e < d && e < 250 + 1100 * A.cultures[c.culture].tech) { d = e; from = c; } }
    if (!from) continue;
    A.folk[cell] = from.culture; A.pop[cell] = Math.max(300, G.area * 0.05);
    T.tell('stadt', cell, 1, `Schürfer aus {c:${from.id}} lassen sich in der Einöde nieder, ${whyAt(G, cell, WHY.Erz)}.`, [from.realm]);
  }
}

/** Verteilt das Land auf die nächste Stadt nach Reisezeit. Grenzen folgen dadurch Gebirgen und Wüsten. Findet nebenbei die Wege zwischen Nachbarstädten. */
// Reisezeiten werden als float32 verglichen, deshalb überall Math.fround: sonst gälte ein Weg als veraltet, nur weil er gerundet wurde.
export function spread(A: Age, G: Ground) {
  const { S } = G, n = S.n, dist = new Float32Array(n).fill(Infinity), from = new Int32Array(n).fill(-1), heap = new Heap(), towns = A.cities.filter((c) => alive(c) && !G.wet[c.cell]); // überflutete Städte haben kein Umland und keine Wege
  // Was für jede Zelle gleich ist, nur einmal je Stadt rechnen
  const pull = new Float64Array(A.cities.length), land = new Float64Array(A.cities.length), water = new Float64Array(A.cities.length);
  for (const c of towns) { const k = A.cultures[c.culture], g = gifts(k); pull[c.id] = 1.25 - 0.09 * Math.log10(c.pop + 10); land[c.id] = (9 + 20 * k.tech) * g.road; water[c.id] = (4 + 26 * k.tech) * g.sail; }
  A.home.fill(NO_CITY);
  for (const c of towns) { dist[c.cell] = 0; A.home[c.cell] = c.id; heap.push(0, c.cell); }
  while (heap.size) {
    const [d, c] = heap.pop();
    if (d > dist[c]) continue;
    const id = A.home[c], realm = A.cities[id].realm, slow = pull[id], reach = land[id];
    for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q];
      if (G.wet[m]) continue;
      const claim = A.claim[m];
      if (claim !== NO_REALM && claim !== realm) continue;
      const v = Math.fround(d + (G.days[c] + G.days[m]) * 0.5 * slow);
      if (v < dist[m] && v < reach) { dist[m] = v; from[m] = c; A.home[m] = id; heap.push(v, m); }
    }
  }
  const old = new Map(A.routes.map((r) => [r.a * 65536 + r.b, r])), best = new Map<number, [number, number, number, boolean]>();
  const meet = (where: ArrayLike<number>, D: Float32Array, sea: boolean) => {
    for (let c = 0; c < n; c++) {
      const a = where[c];
      if (a === NO_CITY || (sea ? !G.wet[c] : G.wet[c])) continue;
      for (let q = S.off[c]; q < S.off[c + 1]; q++) {
        const m = S.nb[q], b = where[m];
        if (b <= a || b === NO_CITY || (sea ? !G.wet[m] : G.wet[m])) continue;
        const v = D[c] + D[m] + (G.days[c] + G.days[m]) * 0.5 + (sea ? 5 : 0), key = a * 65536 + b, now = best.get(key);
        if (!now || v < now[0]) best.set(key, [v, c, m, sea]);
      }
    }
  };
  meet(A.home, dist, false);
  // Dasselbe über das Meer, von allen Häfen aus
  const seaDist = new Float32Array(n).fill(Infinity), seaFrom = new Int32Array(n).fill(-1), port = new Uint16Array(n).fill(NO_CITY);
  for (const c of towns) if (c.port) for (let q = S.off[c.cell]; q < S.off[c.cell + 1]; q++) {
    const m = S.nb[q];
    if (G.wet[m] && seaDist[m] > G.days[m]) { seaDist[m] = G.days[m]; seaFrom[m] = c.cell; port[m] = c.id; heap.push(G.days[m], m); }
  }
  while (heap.size) {
    const [d, c] = heap.pop();
    if (d > seaDist[c]) continue;
    const id = port[c], reach = water[id];
    for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q], v = Math.fround(d + (G.days[c] + G.days[m]) * 0.5);
      if (G.wet[m] && v < seaDist[m] && v < reach) { seaDist[m] = v; seaFrom[m] = c; port[m] = id; heap.push(v, m); }
    }
  }
  const landWays = new Map(best);
  best.clear();
  meet(port, seaDist, true);
  for (const [key, v] of landWays) { const s = best.get(key); if (!s || v[0] <= s[0]) best.set(key, v); }
  const walk = (c: number, back: Int32Array) => { const out = []; for (let x = c; x >= 0; x = back[x]) { out.push(x); if (!G.wet[x] && back === seaFrom) break; } return out; };
  A.routes = [...best].filter(([, [d]]) => d < 40).map(([key, [d, c, m, sea]]): Route => {
    const a = Math.floor(key / 65536), b = key % 65536, back = sea ? seaFrom : from, was = old.get(key);
    // Auch der Wert bleibt, sonst stünden Seuchen, Piraten und Karte bis zum nächsten Handelsjahr vor leeren Straßen
    return { a, b, cells: [...walk(c, back).reverse(), ...walk(m, back)], days: d, sea, flow: was?.flow ?? GOODS.map(() => 0), worth: was?.worth ?? 0 };
  });
  paintOwners(A, G);
  harvest(A, G);
}

export function paintOwners(A: Age, G: Ground) {
  for (const c of G.land) A.owner[c] = A.claim[c] !== NO_REALM ? A.claim[c] : A.home[c] === NO_CITY ? NO_REALM : A.cities[A.home[c]].realm;
}
