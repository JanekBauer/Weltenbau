/** Truppenarten: womit ein Reich kämpft, und was das auf welchem Boden gegen wen wert ist. `Realm.army` bleibt die Kopfzahl, `Realm.troops` sind Anteile daran. */
import { Biome } from '../land';
import { clamp } from '../vec';
import type { Ground } from './ground';
import { ARTS, knows } from './lore';
import type { Runs } from '../powers';
import { alive, type Age, type City, type Culture, type Realm } from './types';

export interface Troop { name: string; hint: string; color: string; /** Sold je Kopf, 1 = üblich */ cost: number; /** Kraft in offenem Land, unwegsamem Land, Wald oder Sumpf, beim Sturm auf Mauern, hinter eigenen Mauern */ on: [number, number, number, number, number]; /** Kampfkunst oder Zauber, ohne den es sie nicht gibt */ art?: number }
/** Weltdateien merken sich Plätze in dieser Liste: neue nur hinten anfügen. */
export const TROOPS: Troop[] = [
  { name: 'Fußvolk', color: '#257de0', cost: 0.6, on: [0.88, 0.95, 0.95, 0.9, 1], hint: 'Bauern mit Speer und Beil. Billig, überall zu gebrauchen, nirgends stark.' },
  { name: 'Spießträger', color: '#f47230', cost: 0.9, on: [1.05, 1, 0.9, 0.85, 1.15], hint: 'Dichte Reihen mit langen Spießen. Sie halten Reiter auf.' },
  { name: 'Schützen', color: '#00b894', cost: 1, on: [0.9, 1.05, 1.05, 0.75, 1.3], hint: 'Stark aus der Höhe, aus dem Wald und von Mauern. Reiter überrennen sie.' },
  { name: 'Reiter', color: '#f2a600', cost: 1.8, on: [1.45, 0.75, 0.6, 0.45, 0.7], hint: 'Im offenen Land gefürchtet, im Gebirge und vor Mauern kaum zu gebrauchen.' },
  { name: 'Schwere Truppen', color: '#ee7fac', cost: 2, on: [1.35, 1.1, 0.95, 1.25, 1.25], hint: 'Gepanzert und geübt. Sie brauchen Eisen und viel Gold.' },
  { name: 'Belagerungszug', color: '#008a17', cost: 1.8, on: [0.7, 0.45, 0.4, 2.6, 1], art: 7, hint: 'Rammen, Türme und Schleudern, später Kanonen. Gegen Mauern unersetzlich.' },
  { name: 'Magier', color: '#6a4ce2', cost: 5, on: [1.9, 1.9, 1.9, 1.9, 1.9], art: 21, hint: 'Wenige, aber jeder zählt für viele. Nur in Welten mit Magie.' },
];
const [FUSS, SPIESS, SCHUETZE, REITER, SCHWER, ZUG, MAGIER] = [0, 1, 2, 3, 4, 5, 6];
/** Was die Rassen selbst dazu sagen, und wozu sie neigen */
const OWN: { names: string[]; taste: number[] }[] = [
  { names: ['Aufgebot', 'Spießträger', 'Bogenschützen', 'Ritter', 'Schwertkämpfer', 'Belagerungszug', 'Kampfmagier'], taste: [1, 1, 1, 1.2, 1, 1, 1] },
  { names: ['Waldläufer', 'Speersänger', 'Langbogner', 'Hirschreiter', 'Klingentänzer', 'Baumschleudern', 'Zauberweber'], taste: [0.6, 0.9, 2.4, 1, 1, 0.5, 1.8] },
  { names: ['Bergwacht', 'Schildwall', 'Armbrustschützen', 'Widderreiter', 'Axtkämpfer', 'Tunnelgräber', 'Runenmeister'], taste: [0.6, 1.4, 1, 0.25, 2.4, 2, 0.9] },
  { names: ['Meute', 'Hauer', 'Knochenbogner', 'Wolfsreiter', 'Schlächter', 'Steinschleudern', 'Schamanen'], taste: [1.8, 0.6, 0.6, 1.7, 1.2, 0.9, 0.7] },
  { names: ['Dorfwehr', 'Heugabelwehr', 'Steinschleuderer', 'Ponyreiter', 'Bürgergarde', 'Katapulte', 'Kräuterhexer'], taste: [1.5, 1, 2, 0.6, 0.4, 0.7, 1] },
  { names: ['Schwarm', 'Dreizackträger', 'Giftpfeilschützen', 'Echsenreiter', 'Panzerschuppen', 'Dornenwerfer', 'Sumpfrufer'], taste: [1.2, 1.3, 1.4, 0.8, 1.1, 0.5, 1.3] },
];
const POWDER = 10;
export const troopName = (A: Age, k: Culture, i: number) => (i === ZUG && knows(k, POWDER) ? 'Kanonen' : (OWN[A.races[k.race].id]?.names[i] ?? TROOPS[i].name));
export const canRaise = (k: Culture, i: number) => TROOPS[i].art === undefined || knows(k, TROOPS[i].art!);
export const lackOf = (i: number) => ARTS[TROOPS[i].art!].name;

/** Bringt Anteile auf die Summe 1 und streicht, was dieses Volk nicht aufstellen kann. */
export function even(k: Culture, mix: readonly number[]): number[] {
  const m = TROOPS.map((_, i) => (canRaise(k, i) && Number.isFinite(mix[i]) ? Math.max(0, mix[i]) : 0)), all = m.reduce((a, b) => a + b, 0);
  return all > 0 ? m.map((v) => v / all) : TROOPS.map((_, i) => (i === FUSS ? 1 : 0));
}
/** Wie voll die Schatzkammer ist, gemessen am Volk: 0 leer, 1 mit rund 15 Jahreseinnahmen randvoll */
export const wealthy = (r: Realm) => clamp(r.gold / (r.pop * 0.057 + 1), 0, 1);
/** Was Land, Schatz, Wissen und Rasse nahelegen: Vieh gibt Reiter, Eisen Rüstungen, Holz Bögen. */
export function goalOf(A: Age, r: Realm, C?: City[]): number[] {
  const k = A.cultures[r.culture], own = C ?? A.cities.filter((c) => alive(c) && c.realm === r.id), taste = OWN[A.races[k.race].id]?.taste ?? [];
  if (r.wish) return even(k, r.wish);
  const per = (good: number) => own.reduce((a, c) => a + (c.has[good] ?? c.made[good] ?? 0), 0) / Math.max(1, own.reduce((a, c) => a + c.pop + c.rural, 0) / 1000);
  const rich = wealthy(r), t = k.tech;
  const base = [0.9 - 0.5 * t, 0.2 + 0.5 * t, 0.2 + 0.25 * clamp(per(3) / 0.5, 0, 1), 0.08 + 0.5 * clamp(per(2) / 0.4, 0, 1), 0.05 + 0.35 * clamp(per(5) / 0.1, 0, 1) * (0.4 + 0.6 * rich) + 0.25 * t * rich, 0.06 + 0.1 * t, 0.05];
  return even(k, base.map((v, i) => v * (taste[i] ?? 1) * (r.drill?.[i] ?? 1)));
}
/** Anteile von heute; alte Dateien haben keine und bekommen, was zum Reich passt. */
export const troopsOf = (A: Age, r: Realm): number[] => (r.troops ? even(A.cultures[r.culture], r.troops) : goalOf(A, r));

export function troopsYear(A: Age, on: Runs) {
  const own: City[][] = A.realms.map(() => []);
  for (const c of A.cities) if (alive(c)) own[c.realm].push(c);
  for (const r of A.realms) if (alive(r) && (on('wirtschaft') || !r.troops)) {
    const goal = goalOf(A, r, own[r.id]), now = r.troops;
    r.troops = goal.map((g, i) => +(now ? (now[i] ?? 0) + (g - (now[i] ?? 0)) * 0.08 : g).toFixed(4));
  }
}

/** Sold des ganzen Heers im Vergleich zu einem gewöhnlichen gleicher Größe */
export const pay = (A: Age, r: Realm) => troopsOf(A, r).reduce((a, v, i) => a + v * TROOPS[i].cost, 0) / 1.1;

/* ---------- Auf dem Schlachtfeld ---------- */

/** 0 offenes Land, 1 unwegsam, 2 Wald oder Sumpf */
export type Field = 0 | 1 | 2;
export const FIELDS = ['offenes Land', 'unwegsames Bergland', 'Wald und Sumpf'];
export function fieldOf(G: Pick<Ground, 'biome' | 'days' | 'S'>, cell: number): Field {
  const b = G.biome[cell];
  if (b === Biome.Fels || G.days[cell] / (G.S.spacingKm / 28) > 2.3) return 1;
  return [Biome.Regenwald, Biome.Laubwald, Biome.Mischwald, Biome.Nadelwald, Biome.Sumpf].includes(b as never) ? 2 : 0;
}
/** Wen eine Truppenart besonders gut bekämpft: [wen, wie sehr] */
const BEATS: Record<number, [number, number][]> = { [SPIESS]: [[REITER, 0.7]], [SCHUETZE]: [[FUSS, 0.35], [SPIESS, 0.4]], [REITER]: [[SCHUETZE, 0.6], [ZUG, 0.8], [MAGIER, 0.5]], [SCHWER]: [[FUSS, 0.35], [SPIESS, 0.25]], [ZUG]: [[SCHWER, 0.2]], [MAGIER]: [[SCHWER, 0.4]] };
export const beats = (i: number) => (BEATS[i] ?? []).map(([j]) => j);
/** Kraft je Kopf einer Art gegen diese Mischung */
export function worth(i: number, foe: readonly number[], field: Field, walls: boolean, attacks: boolean): number {
  const on = TROOPS[i].on, place = walls ? (attacks ? on[3] : on[4]) : on[field];
  return place * (1 + (BEATS[i] ?? []).reduce((a, [j, v]) => a + v * (foe[j] ?? 0), 0));
}
/** Ein Heer aus vielen Arten kämpft besser, weil jede die Schwächen der anderen deckt. */
export const blend = (mix: readonly number[]) => 0.9 + 0.2 * (1 - mix.reduce((a, v) => a + v * v, 0));
export const strength = (mix: readonly number[], foe: readonly number[], field: Field, walls: boolean, attacks: boolean) => blend(mix) * mix.reduce((a, v, i) => a + v * worth(i, foe, field, walls, attacks), 0);
/** Vorteil des Angreifers aus der Zusammensetzung beider Heere, 1 = ausgeglichen */
export const edge = (atk: readonly number[], def: readonly number[], field: Field, walls: boolean) => {
  // Der Vorteil von Mauern selbst steckt schon in der Verteidigung, hier zählt nur, wer besser aufgestellt ist als ein gewöhnliches Heer
  const mean = [0.4, 0.2, 0.17, 0.12, 0.09, 0.02, 0], usual = strength(mean, mean, field, walls, true) / strength(mean, mean, field, walls, false);
  return clamp(strength(atk, def, field, walls, true) / strength(def, atk, field, walls, false) / usual, 0.65, 1.5);
};
/** Gemeinsame Aufstellung mehrerer Reiche, nach Köpfen gewichtet */
export function pool(A: Age, realms: readonly number[]): number[] {
  const m = TROOPS.map(() => 0); let all = 0;
  for (const id of realms) { const r = A.realms[id]; if (!alive(r)) continue; all += r.army; troopsOf(A, r).forEach((v, i) => { m[i] += v * r.army; }); }
  return all > 0 ? m.map((v) => v / all) : m.map((_, i) => (i ? 0 : 1));
}

const FRESH = 150, FAMOUS = 40;
/** Einzelheiten alter Schlachten geraten in Vergessenheit, nur die größten bleiben. Sonst wüchsen die Weltdateien immer weiter. */
export function forget(A: Age) {
  const old = A.wars.flatMap((w) => w.battles).filter((b) => b.told && b.year < A.year - FRESH).sort((a, b) => b.told!.men[0] + b.told!.men[1] - a.told!.men[0] - a.told!.men[1]);
  for (const b of old.slice(FAMOUS)) delete b.told;
}
