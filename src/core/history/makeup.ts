/** Woraus ein Reich besteht: wie viele Menschen welches Volks, welcher Rasse und welchen Glaubens in ihm leben. */
import { NO_CITY, NO_REALM, alive, type Age } from './types';

/** Köpfe je Nummer von Volk, Rasse und Glauben, dazu alle zusammen */
export interface Makeup { folk: Map<number, number>; race: Map<number, number>; faith: Map<number, number>; all: number }
export type Side = Exclude<keyof Makeup, 'all'>;

/** Zählt Land und Städte aller Reiche. Läuft einmal über die ganze Karte, also nicht in jedem Jahr rufen. */
export function makeupOf(A: Age): Map<number, Makeup> {
  const out = new Map<number, Makeup>();
  const count = (realm: number, folk: number, faith: number, n: number) => {
    if (realm === NO_REALM || n <= 0) return;
    let m = out.get(realm);
    if (!m) out.set(realm, (m = { folk: new Map(), race: new Map(), faith: new Map(), all: 0 }));
    const race = A.cultures[folk].race;
    m.all += n; m.folk.set(folk, (m.folk.get(folk) ?? 0) + n); m.race.set(race, (m.race.get(race) ?? 0) + n); m.faith.set(faith, (m.faith.get(faith) ?? 0) + n);
  };
  for (let c = 0; c < A.pop.length; c++) if (A.pop[c] > 0) count(A.owner[c], A.folk[c], faithAt(A, c), A.pop[c]);
  for (const c of A.cities) if (alive(c)) count(c.realm, c.culture, c.faith, c.pop);
  return out;
}
/** Glaube des Landvolks einer Zelle: der seiner Stadt, sonst der seines Volks */
export const faithAt = (A: Age, c: number) => (A.home[c] === NO_CITY ? A.cultures[A.folk[c]].faith : A.cities[A.home[c]].faith);
/** Anteile von 0 bis 1, die größten zuerst */
export const shares = (m: Makeup | undefined, side: Side): [id: number, share: number][] => (m ? [...m[side]].map(([id, n]): [number, number] => [id, n / m.all]).sort((a, b) => b[1] - a[1] || a[0] - b[0]) : []);
