/** Farbe des Flusswassers, je nachdem, wo der Fluss herkommt. Nur Anschauung, die Simulation benutzt es nicht. */
import { Biome } from './land';
import type { Nature } from './nature';
import type { Sphere } from './sphere';

/** Von dunkel nach trüb geordnet, damit das Kartenbild dazwischen überblenden kann */
export const Water = { Schwarz: 0, Klar: 1, Milchig: 2, Trueb: 3 } as const;
export const WATER_NAMES = ['Schwarzwasser', 'klar', 'milchig', 'trüb'];

/** So viel Schlamm und Humus spült Regen aus dem Boden, von 0 bis 1 */
const MUD: Partial<Record<number, number>> = { [Biome.Steppe]: 1, [Biome.Savanne]: 0.6, [Biome.Wueste]: 1, [Biome.Hartlaub]: 0.6, [Biome.Trockenwald]: 0.5, [Biome.Grasland]: 0.5, [Biome.Fels]: 0.6 };
const HUMUS: Partial<Record<number, number>> = { [Biome.Sumpf]: 1, [Biome.Regenwald]: 0.75, [Biome.Nadelwald]: 0.45 };

/**
 * Art des Wassers je Zelle. Jede Zelle gibt ihrem Fluss mit, was ihr Boden hergibt, und das Wasser mischt sich flussabwärts.
 * Steile Hänge liefern viel Schlamm, Gletscher feines Steinmehl, Moore und flacher Regenwald Humus. In Seen setzt sich ab, was trübt.
 */
export function waters(S: Sphere, height: Float32Array, sea: number, N: Nature): Uint8Array {
  const { flow, to, order, lake, pool } = N.rivers, k = N.climate, n = S.n, came = new Float32Array(n), mud = new Float32Array(n), humus = new Float32Array(n), milk = new Float32Array(n), out = new Uint8Array(n).fill(Water.Klar);
  for (const c of order) {
    if (height[c] <= sea && !lake[c]) continue;
    const b = N.land.biome[c], d = to[c], own = Math.max(0, flow[c] - came[c]), drop = d >= 0 ? Math.max(0, height[c] - Math.max(sea, height[d])) / S.spacingKm : 0, steep = Math.min(1, drop / 14);
    const summer = k.sea[c] + k.swing[c] - 6 * Math.max(0, height[c] - sea) / 1000;
    mud[c] += own * ((MUD[b] ?? 0.12) + 0.8 * steep);
    humus[c] += own * (HUMUS[b] ?? 0.05) * (1 - steep);
    if (b === Biome.Eis || summer < 2) milk[c] += own;
    if (lake[c] || pool[c] > 300) { mud[c] *= 0.25; milk[c] *= 0.4; }
    const q = Math.max(1, flow[c]), m = mud[c] / q, h = humus[c] / q, i = milk[c] / q;
    out[c] = i > 0.3 && i > m * 0.6 ? Water.Milchig : m > 0.48 && m > h * 0.8 ? Water.Trueb : h > 0.42 ? Water.Schwarz : Water.Klar;
    if (d >= 0) { came[d] += flow[c]; mud[d] += mud[c]; humus[d] += humus[c]; milk[d] += milk[c]; }
  }
  return out;
}
