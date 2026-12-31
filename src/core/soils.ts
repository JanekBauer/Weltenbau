/** Bodenarten. Sie folgen aus Klima, Pflanzen, Gestein und Wasser und erklären die Fruchtbarkeit, die `land.ts` rechnet. Sie verändern selbst nichts. */
import { Biome } from './land';
import type { Nature } from './nature';
import { RIVER } from './rivers';
import { Rock } from './rocks';
import type { Sphere } from './sphere';
import type { World } from './world';

export const Soil = { Meer: 0, Schwarzerde: 1, Braunerde: 2, Bleicherde: 3, Tropenerde: 4, Savanne: 5, Terra: 6, Steppe: 7, Wueste: 8, Salz: 9, Aue: 10, Moor: 11, Asche: 12, Kalk: 13, Frost: 14, Roh: 15, Eis: 16 } as const;
export const SOIL_NAMES = ['Meer', 'Schwarzerde', 'Braunerde', 'Bleicherde', 'Rote Tropenerde', 'Savannenboden', 'Rote Mittelmeererde', 'Steppenboden', 'Wüstenboden', 'Salzboden', 'Auenboden', 'Moorboden', 'Vulkanboden', 'Kalkboden', 'Dauerfrostboden', 'Steiniger Rohboden', 'Eis'];

export function buildSoils(S: Sphere, W: Pick<World, 'sea' | 'f'>, N: Nature): Uint8Array {
  const { n, off, nb } = S, out = new Uint8Array(n), H = W.f.height, { biome, rock, volcano } = N.land, k = N.climate;
  for (let c = 0; c < n; c++) {
    const h = H[c] - W.sea, b = biome[c];
    if (b <= Biome.Meer) continue;
    let ash = volcano[c] > 0, slope = 0;
    for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; if (volcano[m]) ash = true; slope = Math.max(slope, Math.abs(H[c] - Math.max(W.sea, H[m]))); }
    const t = k.sea[c] - 0.006 * h, rain = k.rain[c], steep = slope / S.spacingKm;
    out[c] = b === Biome.Eis ? Soil.Eis
      : N.rivers.lake[c] === 3 || rock[c] === Rock.Salz ? Soil.Salz
      : b === Biome.Sumpf ? Soil.Moor
      : N.rivers.flow[c] >= RIVER * 5 && steep < 5 && t + k.swing[c] > 8 ? Soil.Aue
      : t < -5 || b === Biome.Tundra ? Soil.Frost
      : b === Biome.Fels || steep > 16 ? Soil.Roh
      : ash && rain > 350 ? Soil.Asche
      : b === Biome.Wueste ? Soil.Wueste
      : rock[c] === Rock.Kalk && steep > 5 && b !== Biome.Regenwald ? Soil.Kalk
      : b === Biome.Nadelwald || (b === Biome.Mischwald && t < 4) ? Soil.Bleicherde
      : b === Biome.Grasland ? Soil.Schwarzerde
      : b === Biome.Steppe ? (rain > 330 && t < 12 ? Soil.Schwarzerde : Soil.Steppe)
      : b === Biome.Regenwald ? Soil.Tropenerde
      : b === Biome.Savanne || b === Biome.Trockenwald ? Soil.Savanne
      : b === Biome.Hartlaub ? Soil.Terra : t > 17 ? Soil.Tropenerde : Soil.Braunerde;
  }
  return out;
}
