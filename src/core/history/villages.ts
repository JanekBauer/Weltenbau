/**
 * Dörfer entstehen nach denselben Regeln wie Städte (sites.ts): Wasser, Leute und ein Grund für genau diesen Ort. Städte wachsen aus ihnen heraus.
 * Ihre Bewohner zählen zum Landvolk der Zelle und werden nirgends ein zweites Mal gezählt.
 */
import { hashStr, mulberry32 } from '../random';
import { clamp } from '../vec';
import { freshName } from './distinct';
import { isOre, km, type Ground } from './ground';
import { HAMLET } from './harbors';
import { cityName } from './peoples';
import { newTownName } from './ruins';
import { gapOf, placeOf } from './settle';
import { WHY, hasWater, merits, reasons, worth } from './sites';
import { NO_FOLK, alive, type Age, type Village } from './types';

/** So lange muss ein Dorf bestehen, ehe es zur Stadt werden kann */
export const RIPE = 10;
export const villageAt = (A: Age, cell: number) => A.villages?.find((v) => v.cell === cell);
/** Einwohner eines Dorfs, ein kleiner Teil des Landvolks seiner Zelle */
export const villagers = (A: Age, v: Village) => Math.round(clamp(A.pop[v.cell] * 0.02, 30, 1500) / 10) * 10;

/** Alle fünf Jahre: Verlassene Dörfer verschwinden, neue entstehen an den besten freien Orten. */
export function villageYear(A: Age, G: Ground, most: number, habitable: number, traffic?: Float32Array) {
  const { S } = G, towns = A.cities.filter(alive), docks = new Set((A.landings ?? []).filter((l) => l.use >= HAMLET && hasWater(G, l.cell)).map((l) => l.cell)), busy = new Set(towns.map((c) => c.cell));
  const special = (c: number) => isOre(G.ore[c]) || docks.has(c);
  const lives = (c: number, need: number) => !G.wet[c] && A.folk[c] !== NO_FOLK && A.pop[c] >= (special(c) ? 5 : G.area * need);
  const list = (A.villages ?? []).filter((v) => lives(v.cell, 0.15) && !busy.has(v.cell));
  const old = new Set(list.map((v) => v.cell));
  // Wo schon jemand siedelt, ist für ein weiteres Dorf kein Platz
  const taken = new Uint8Array(S.n), rings = Math.max(1, Math.round((gapOf(A, most, habitable) * 0.45) / S.spacingKm));
  const block = (cell: number, far: number) => {
    let edge = [cell]; const seen = new Set(edge); taken[cell] = 1;
    for (let r = 0; r < far; r++) { const next: number[] = []; for (const c of edge) for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; if (!seen.has(m)) { seen.add(m); taken[m] = 1; next.push(m); } } edge = next; }
  };
  for (const c of towns) block(c.cell, 1);
  const beside = taken.slice(); // Ein Fischerdorf darf nahe an anderen Dörfern liegen, nur nicht vor den Toren einer Stadt
  for (const v of list) block(v.cell, rings);
  const spots: [number, number][] = [];
  for (const c of G.land) {
    const dock = docks.has(c);
    if ((dock ? beside[c] || old.has(c) : taken[c]) || !lives(c, 0.35)) continue;
    const good = worth(G, c, merits(G, c, traffic?.[c]));
    if (good || dock) spots.push([(special(c) ? Math.max(1.1, A.pop[c] / G.area) : A.pop[c] / G.area) * (0.55 + 0.7 * good) + (dock ? 3 : 0), c]);
  }
  spots.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  const names = new Set<string>();
  if (spots.length) { for (const c of A.cities) names.add(c.name); for (const v of list) names.add(v.name); }
  for (const [, cell] of spots) {
    if (list.length >= most * 2.5) break;
    if (taken[cell] && !docks.has(cell)) continue;
    block(cell, rings);
    // Eigener Zufall aus Ort und Jahr: Namen von Dörfern verschieben die Geschichte nicht
    const r = mulberry32(hashStr(`dorf:${cell}:${A.year}`)), k = A.cultures[A.folk[cell]], at = placeOf(G, cell);
    const near = [...towns, ...list].filter((t) => km(S, t.cell, cell) < 900).map((t) => t.name), again = newTownName(A, G, cell, A.folk[cell]), name = again && !names.has(again) ? again : freshName(() => cityName(r, k.speech, at), near, names);
    names.add(name);
    list.push({ cell, name, since: A.year, why: [...(docks.has(cell) ? [WHY.Landeplatz] : []), ...reasons(G, cell, traffic?.[cell])].slice(0, 3) });
  }
  A.villages = list;
}
