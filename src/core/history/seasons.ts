/** Was über die Völker hereinbricht: warme und kalte Jahrhunderte, Seuchen und ihre Rückkehr. */
import { Biome } from '../land';
import { clamp } from '../vec';
import { lawful } from './acts';
import { km, type Ground } from './ground';
import { gifts } from './lore';
import type { Teller } from './teller';
import { alive, type Age, type Plague } from './types';
import { boonsOf } from './works';

/** So stark schwanken die Ernten mit dem Klima. Im Norden und im Gebirge fehlen warme Tage, am Rand der Wüsten der Regen. */
const SWAY: number[] = [];
SWAY[Biome.Tundra] = 0.4; SWAY[Biome.Nadelwald] = 0.3; SWAY[Biome.Fels] = 0.3; SWAY[Biome.Mischwald] = 0.2; SWAY[Biome.Steppe] = 0.24; SWAY[Biome.Laubwald] = 0.13; SWAY[Biome.Grasland] = 0.14; SWAY[Biome.Savanne] = 0.12; SWAY[Biome.Hartlaub] = 0.1; SWAY[Biome.Wueste] = 0.1;
/** Vielfaches der Ernte durch das Klima dieses Jahrhunderts */
export const yieldOf = (A: Age, biome: number) => (A.weather ? 1 + A.weather.now * (SWAY[biome] ?? 0.05) : 1);
export const weatherName = (now: number) => (now > 0.35 ? 'milde Zeit, reiche Ernten' : now < -0.35 ? 'kalte Zeit, karge Ernten' : 'wie üblich');

/** Warme und kalte Zeiten lösen einander alle 60 bis 220 Jahre ab, wie auf der Erde die mittelalterliche Warmzeit und die Kleine Eiszeit. */
export function weatherYear(A: Age, T: Teller) {
  const w = (A.weather ??= { now: 0, goal: 0, till: A.year + 100 + Math.floor(T.r() * 200) });
  if (A.year >= w.till) {
    const v = (0.3 + 0.7 * T.r()) * (w.goal > 0 ? -1 : w.goal < 0 ? 1 : T.r() < 0.5 ? 1 : -1), hard = v < -0.75;
    w.goal = v; w.till = A.year + 60 + Math.floor(T.r() * (v < 0 ? 100 : 160));
    const c = A.cities.reduce<(typeof A.cities)[number] | undefined>((b, x) => (alive(x) && (!b || x.pop > b.pop) ? x : b), undefined);
    if (c && Math.abs(v) > 0.45) T.tell('not', c.cell, hard ? 3 : 2, v > 0 ? 'Die Winter werden milder. In vielen Ländern reift das Korn, wo früher nur Vieh weidete.' : `Die Winter werden länger${hard ? ', und die Gletscher wachsen. Im Norden und in den Bergen verfault die Ernte auf den Feldern.' : ' und die Ernten kleiner, vor allem im Norden und in den Bergen.'}`);
  }
  w.now += (w.goal - w.now) * 0.05;
}

const NAMES: [string, string][] = [['das', 'Rote Fieber'], ['der', 'Schwarze Husten'], ['der', 'Graue Tod'], ['die', 'Schwitzende Seuche'], ['das', 'Blasse Fieber'], ['die', 'Beulenseuche'], ['der', 'Blutende Schlaf']];
const nameOf = (T: Teller) => T.pick(NAMES);
export const articleOf = (name: string) => NAMES.find((x) => x[1] === name)?.[0] ?? 'die';

/** `kill`: Anteil der Menschen, die in einer betroffenen Stadt sterben, solange niemand etwas dagegen weiß */
export function outbreak(A: Age, T: Teller, city: number, kill: number, name = nameOf(T)[1], wave = 0) {
  const p: Plague = { name, now: [city], done: [], kill, wave, dead: 0 };
  A.plagues.push(p);
  const c = A.cities[city], again = wave ? `${articleOf(name)[0].toUpperCase()}${articleOf(name).slice(1)} ${name} kehrt zurück und wütet in {c:${city}}.` : `In {c:${city}} bricht eine Seuche aus: ${articleOf(name)} ${name}. Sie folgt den Handelswegen.`;
  T.tell('seuche', c.cell, wave ? 2 : 3, again, [c.realm]);
}

export const headcount = (n: number) => (n > 2e6 ? `${Math.round(n / 1e6)} Millionen` : n > 1.5e3 ? `${Math.round(n / 1000)} Tausend` : 'einige Hundert');

/**
 * Seuchen brechen in großen Handelsstädten aus und laufen die Wege entlang. Die meisten bleiben örtlich.
 * Etwa jede dritte ist so tödlich wie die Pest und kommt danach alle 10 bis 30 Jahre schwächer wieder.
 */
export function plagueYear(A: Age, G: Ground, T: Teller) {
  const { r } = T, towns = A.cities.filter(alive);
  if (towns.length > 25 && !A.plagues.length && r() < 0.006) {
    const start = T.pick([...towns].sort((a, b) => b.pop - a.pop).slice(0, 12)), great = r() < 0.35;
    outbreak(A, T, start.id, great ? 0.4 + 0.2 * r() : 0.12 + 0.14 * r());
  }
  for (const e of A.echoes ?? []) if (e.year <= A.year && towns.length) outbreak(A, T, T.pick([...towns].sort((a, b) => b.pop - a.pop).slice(0, 30)).id, e.kill, e.name, e.wave);
  if (A.echoes) A.echoes = A.echoes.filter((e) => e.year > A.year);
  for (const p of A.plagues) {
    const next = new Set<number>(), done = new Set([...p.done, ...p.now]), kill = p.kill ?? 0.26, toll = new Map<number, number>();
    for (const id of p.now) {
      const c = A.cities[id], share = clamp(kill * (0.65 + 0.7 * r()) * gifts(A.cultures[c.culture]).plague * (1 - Math.min(0.8, boonsOf(c).health + lawful(A, A.realms[c.realm]).health)), 0, 0.8), realm = A.realms[c.realm];
      toll.set(id, share * 0.8); p.dead = (p.dead ?? 0) + c.pop * share;
      c.pop *= 1 - share; c.unrest += 0.12 + 0.3 * share;
      // Wo Hände fehlen, können Knechte Lohn und Freiheit fordern
      if (alive(realm)) { const freed = Math.min(realm.strata[5] - 0.004, (realm.strata[5] * share * c.rural) / (realm.pop + 1)); if (freed > 0) { realm.strata[5] -= freed; realm.strata[4] += freed; } }
    }
    for (const c of G.land) { const t = toll.get(A.home[c]); if (t) { p.dead = (p.dead ?? 0) + A.pop[c] * t; A.pop[c] *= 1 - t; } }
    const pace = kill > 0.3 ? 0.85 : 0.5;
    for (const w of A.routes) if (w.worth > 0.4) for (const [a, b] of [[w.a, w.b], [w.b, w.a]]) if (toll.has(a) && !done.has(b) && r() < pace) next.add(b);
    p.done = [...done]; p.now = [...next];
    if (!p.now.length || p.done.length > towns.length * 0.8) {
      const dead = p.dead ?? 0;
      if (p.done.length > 5) T.tell('seuche', A.cities[p.done[0]].cell, dead > 3e7 ? 3 : 2, `${articleOf(p.name)[0].toUpperCase()}${articleOf(p.name).slice(1)} ${p.name} erlischt. ${p.done.length} Städte waren betroffen, etwa ${headcount(dead)} Menschen sind gestorben.`);
      if (kill > 0.14 && p.done.length > 12 && (p.wave ?? 0) < 6) (A.echoes ??= []).push({ name: p.name, year: A.year + 10 + Math.floor(r() * 20), kill: kill * (0.5 + 0.2 * r()), wave: (p.wave ?? 0) + 1 });
      p.now = [];
    }
  }
  A.plagues = A.plagues.filter((p) => p.now.length);
}

/** Dürren und Vulkane treffen einzelne Gegenden. */
export function mishapYear(A: Age, G: Ground, T: Teller) {
  const { r } = T, towns = A.cities.filter(alive);
  if (r() < 0.03 && towns.length) {
    const c = T.pick(towns), dry = [4, 5, 6, 7].includes(G.biome[c.cell]) || r() < 0.3;
    if (dry) {
      let hurt = 0;
      for (const m of G.land) if (A.pop[m] && km(G.S, m, c.cell) < 750) { hurt += A.pop[m] * 0.1; A.pop[m] *= 0.9; }
      if (hurt > 40000) T.tell('not', c.cell, 2, `Eine Dürre trifft das Land um {c:${c.id}}. Etwa ${headcount(hurt)} Menschen verhungern oder ziehen fort.`, [c.realm]);
    }
  }
  for (const c of towns) if (r() < 0.0006) {
    const hot = [c.cell, ...G.S.nb.slice(G.S.off[c.cell], G.S.off[c.cell + 1])].some((m) => G.volcano[m]);
    if (hot) { c.pop *= 0.45; c.wealth *= 0.4; T.tell('not', c.cell, c.pop > 9000 ? 3 : 2, `Der Vulkan bei {c:${c.id}} bricht aus und begräbt Teile der Stadt.`, [c.realm]); }
  }
}
