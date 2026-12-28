import type { Climate } from './climate';
import { RIVER, type Rivers } from './rivers';
import type { Sphere } from './sphere';
import { R2D, clamp, smooth } from './vec';

/** Ab hier lohnt es sich, von reichen Fischgründen zu sprechen */
export const RICH = 1.15;

/**
 * Wie viel Fisch das Meer hergibt, an einer durchschnittlichen Küste etwa 1. Fische brauchen Nährstoffe im Licht: über dem Schelf,
 * wo kaltes Tiefenwasser aufsteigt (Peru, Namibia), wo Winterstürme das Wasser durchmischen (Nordsee, Neufundland) und vor großen Flüssen.
 * Der offene Ozean ist fast leer.
 */
export function fishery(S: Sphere, height: Float32Array, sea: number, k: Climate, r: Rivers): Float32Array {
  const { n, off, nb, pos } = S, fish = new Float32Array(n);
  for (let c = 0; c < n; c++) {
    const deep = sea - height[c];
    if (deep < 0 && !r.lake[c]) continue;
    const lat = Math.abs(Math.asin(clamp(pos[c * 3 + 1], -1, 1))) * R2D;
    let mouth = 0, shore = 0;
    for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; if (height[m] > sea) shore = 1; if (r.to[m] === c) mouth += r.flow[m]; }
    const shelf = 1 - smooth(150, 1200, deep), rising = shore * smooth(1.2, 5, -k.current[c]) * (1 - smooth(38, 46, lat));
    fish[c] = 0.08 + shelf * (0.45 + 0.75 * smooth(36, 50, lat) * (1 - smooth(66, 76, lat))) + 1.5 * rising + 0.35 * clamp(Math.log10(1 + mouth / RIVER), 0, 1.5);
  }
  return fish;
}
