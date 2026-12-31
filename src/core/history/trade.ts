import { Biome, Ore } from '../land';
import type { Ground } from './ground';
import { gifts } from './lore';
import { alive, NO_CITY, tieKey, type Age, type City } from './types';
import { yieldOf } from './seasons';
import { worksOut } from './works';

/** `need` je 1.000 Menschen und Jahr, `heavy` erschwert den Transport, `luxury` kaufen vor allem reiche Städte */
export interface Good { name: string; color: string; base: number; need: number; heavy: number; luxury: boolean }
const g = (name: string, color: string, base: number, need: number, heavy: number, luxury = false): Good => ({ name, color, base, need, heavy, luxury });
/** Die Reihenfolge steht in Weltdateien: nur hinten anfügen. */
export const GOODS: Good[] = [
  g('Getreide', '#d9b44a', 1, 1, 0.05), g('Fisch', '#4b93b8', 1.4, 0.25, 0.09), g('Vieh', '#a8744f', 2, 0.35, 0.08), g('Holz', '#5f7d3a', 1, 0.4, 0.12),
  g('Salz', '#a9bcc4', 3, 0.12, 0.07), g('Eisen', '#6d4a3a', 5, 0.12, 0.1), g('Kupfer', '#b8622f', 5, 0.06, 0.1), g('Silber', '#8fa3ad', 14, 0.03, 0.06, true),
  g('Gold', '#e0b52e', 30, 0.015, 0.05, true), g('Kohle', '#2b2f33', 1.5, 0.1, 0.12), g('Edelsteine', '#8a3fa0', 40, 0.008, 0.04, true), g('Sternerz', '#1d6fb8', 70, 0.004, 0.04, true),
  g('Pelze', '#8b6b4d', 6, 0.05, 0.05, true), g('Wein', '#8c2f4e', 4, 0.12, 0.08, true), g('Gewürze', '#d1672a', 12, 0.04, 0.04, true),
  g('Tuch', '#4f7f8f', 6, 0.18, 0.05), g('Werkzeug', '#56636b', 8, 0.1, 0.07), g('Schmuck', '#c04d8c', 45, 0.01, 0.03, true),
];
/** Getreidepreis, ab dem Brot knapp ist, und ab dem Menschen hungern. In den meisten Städten liegt er zwischen 0,4 und 0,9. */
export const DEAR = 1, HUNGER = 1.3;
export const TUCH = 15, WERKZEUG = 16, SCHMUCK = 17;
const FROM_ORE: Record<number, number> = { [Ore.Eisen]: 5, [Ore.Kupfer]: 6, [Ore.Silber]: 7, [Ore.Gold]: 8, [Ore.Kohle]: 9, [Ore.Salz]: 4, [Ore.Edelsteine]: 10, [Ore.Sternerz]: 11 };
const DUG: Record<number, number> = { 4: 900, 5: 420, 6: 600, 7: 320, 8: 200, 9: 500, 10: 110, 11: 60 };

/** Was 1.000 Bauern je Landschaft zusätzlich zum Eigenbedarf liefern: [Ware, Menge] */
export const FIELDS: [number, number][][] = [];
FIELDS[Biome.Regenwald] = [[3, 0.6], [14, 0.14]]; FIELDS[Biome.Trockenwald] = [[3, 0.4], [14, 0.08], [0, 0.1]]; FIELDS[Biome.Savanne] = [[2, 0.55], [0, 0.12]];
FIELDS[Biome.Wueste] = [[2, 0.25], [4, 0.05]]; FIELDS[Biome.Steppe] = [[2, 0.75], [0, 0.12]]; FIELDS[Biome.Hartlaub] = [[13, 0.4], [0, 0.18], [3, 0.2]];
FIELDS[Biome.Laubwald] = [[3, 0.6], [0, 0.28]]; FIELDS[Biome.Mischwald] = [[3, 0.7], [0, 0.2], [12, 0.03]]; FIELDS[Biome.Nadelwald] = [[3, 0.9], [12, 0.13]];
FIELDS[Biome.Tundra] = [[12, 0.22], [2, 0.2]]; FIELDS[Biome.Fels] = [[2, 0.3]]; FIELDS[Biome.Sumpf] = [[1, 0.2], [0, 0.1]]; FIELDS[Biome.Grasland] = [[0, 0.42], [2, 0.45]];

/** So viel ihrer überschüssigen Lebensmittel bringen Bauern in die Stadt. An den Brotpreisen geeicht. */
const SPARE = 0.72;
/** Erträge des Umlands je Stadt. Läuft mit jeder Neuverteilung des Umlands. */
export function harvest(A: Age, G: Ground) {
  for (const c of A.cities) { c.made = GOODS.map(() => 0); c.rural = 0; }
  for (const c of G.land) {
    const h = A.home[c];
    if (h === NO_CITY) continue;
    const city = A.cities[h], p = A.pop[c] / 1000, ripe = yieldOf(A, G.biome[c]);
    city.rural += A.pop[c];
    for (const [good, much] of FIELDS[G.biome[c]] ?? []) city.made[good] += p * much * (good < 4 ? SPARE : 1) * (good === 0 || good === 13 ? ripe ** 2 : 1);
    city.made[0] += p * G.fertile[c] * 0.25 * SPARE * ripe ** 2;
    if (G.coast[c]) city.made[1] += p * 0.3 * SPARE * G.fish[c];
    const dug = FROM_ORE[G.ore[c]];
    if (dug !== undefined) city.made[dug] += DUG[dug] * (0.4 + A.cultures[city.culture].tech * 1.4) * gifts(A.cultures[city.culture]).mine;
  }
}

const SHY = 0.35;
export const priceOf = (base: number, need: number, has: number) => base * Math.min(6, Math.max(0.25, ((need + SHY) / (has + SHY)) ** 0.7));
const richOf = (c: City) => 0.35 + Math.min(2.2, c.wealth / (c.pop + 500) * 0.9);
export const needOf = (c: City, good: number, rich = richOf(c)) => {
  const x = GOODS[good];
  // Das Umland versorgt sich bei Lebensmitteln selbst, `made` ist schon der Überschuss
  return (x.need * (x.luxury ? rich : 1) * (c.pop + (good < 4 ? 0 : c.rural * 0.12))) / 1000;
};

/** Wurzel des Grundpreises */
const ROOT = GOODS.map((x) => x.base ** 0.5);
/** Zölle und Ausfuhrverbote eines einzelnen Reichs */
export interface Barrier { realm: number; toll: number; bans: Set<number> }
/** Ein Handelsjahr: Waren fließen dorthin, wo sie fehlen, solange sich der Weg lohnt. `stores` darf vorher Vorräte bewegen. */
export function tradeYear(A: Age, own?: Barrier, stores?: () => void) {
  const cities = A.cities, G = GOODS.length;
  for (const c of cities) {
    if (!alive(c)) continue;
    const race = A.races[A.cultures[c.culture].race], hands = (c.pop / 1000) * race.craft * gifts(A.cultures[c.culture]).craft;
    c.made[TUCH] = hands * 0.5; c.made[WERKZEUG] = Math.min(hands * 0.35, 0.02 * hands + (c.has[5] ?? 0) * 1.2); c.made[SCHMUCK] = Math.min(hands * 0.03, ((c.has[7] ?? 0) + (c.has[8] ?? 0) * 2 + (c.has[10] ?? 0) * 3) * 0.25);
    if (c.works) c.extra = worksOut(A, c);
    c.has = c.works ? c.made.map((v, g) => Math.max(0, v + c.extra![g])) : c.made.slice();
  }
  for (const r of A.routes) for (let k = 0; k < G; k++) { const f = r.flow[k]; if (f) { cities[r.a].has[k] -= f; cities[r.b].has[k] += f; } }
  stores?.();
  for (const c of cities) if (alive(c)) { const rich = richOf(c); c.price = GOODS.map((x, k) => priceOf(x.base, needOf(c, k, rich), Math.max(0, c.has[k]))); }
  const foes = warPairs(A);
  for (const r of A.routes) {
    const a = cities[r.a], b = cities[r.b], ka = A.cultures[a.culture], kb = A.cultures[b.culture], skill = (A.races[ka.race].trade * gifts(ka).trade + A.races[kb.race].trade * gifts(kb).trade) / 2;
    const ra = richOf(a), rb = richOf(b);
    r.worth = 0;
    const tie = a.realm === b.realm ? undefined : A.ties[tieKey(a.realm, b.realm)];
    const shut = a.realm !== b.realm && (foes.has(tieKey(a.realm, b.realm)) || (tie && tie.mood < -55));
    const mine = own && a.realm !== b.realm ? (a.realm === own.realm ? 1 : b.realm === own.realm ? -1 : 0) : 0;
    const toll = (a.realm === b.realm ? 0 : tie?.pact ? 0.04 : 0.15) * (mine ? own!.toll : 1);
    for (let k = 0; k < G; k++) {
      let f = r.flow[k];
      if (shut) { r.flow[k] = 0; continue; }
      const x = GOODS[k], cost = x.heavy * r.days * (r.sea ? 0.5 : 1) * Math.min(3, ROOT[k]) * 0.35 + toll * x.base, gap = b.price[k] - a.price[k];
      const room = Math.min(needOf(a, k, ra), needOf(b, k, rb)) * 0.25 + 0.02;
      if (gap > cost) f += Math.min(room, (room * (gap - cost)) / x.base); else if (f > 0) f *= 0.75;
      if (-gap > cost) f -= Math.min(room, (room * (-gap - cost)) / x.base); else if (f < 0) f *= 0.75;
      f = Math.min(Math.max(f, -Math.max(0, b.has[k]) * 0.45 + Math.min(0, f) * 0.4), Math.max(0, a.has[k]) * 0.45 + Math.max(0, f) * 0.4);
      if (Math.abs(f) < 0.002 || (mine && f * mine > 0 && own!.bans.has(k))) f = 0;
      r.flow[k] = f;
      r.worth += Math.abs(f) * Math.max(0.1 * x.base, Math.abs(gap)) * skill;
    }
    a.wealth += r.worth * 6; b.wealth += r.worth * 6;
  }
}

export const atWar = (A: Age, a: number, b: number) => A.wars.some((w) => w.end === undefined && ((w.sides[0].includes(a) && w.sides[1].includes(b)) || (w.sides[0].includes(b) && w.sides[1].includes(a))));
export function warPairs(A: Age): Set<string> {
  const out = new Set<string>();
  for (const w of A.wars) if (w.end === undefined) for (const a of w.sides[0]) for (const b of w.sides[1]) out.add(tieKey(a, b));
  return out;
}
