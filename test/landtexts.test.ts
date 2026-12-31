import { expect, it } from 'vitest';
import { Biome, BIOME_NAMES } from '../src/core/land';
import { LIVING, landLines } from '../src/ui/landtexts';

const land = { cells: 10, shares: [[Biome.Laubwald, 1]] as [number, number][], home: Biome.Laubwald, fire: [] };
it('Jede Landschaft kennt ihre Lebensweise', () => {
  for (let b = Biome.Regenwald; b < BIOME_NAMES.length; b++) { expect(LIVING[b]).toMatch(/^[A-ZÄÖÜ].*\.$/); expect(LIVING[b]).not.toMatch(/—/); }
});
it('Schätze und Gefahren stehen in ganzen Sätzen', () => {
  expect(landLines({ ...land, ores: ['baender', 'seife'], quake: 0, storm: 0 })).toEqual(['In ihrem Boden findet man vor allem Bändererz und Goldseife im Fluss.']);
  expect(landLines({ ...land, ores: [], quake: 0.44, storm: 0.87 })).toEqual(['44 % leben, wo die Erde stark beben kann, 87 % dort, wo Wirbelstürme durchziehen.']);
  expect(landLines({ ...land, ores: [], quake: 0, storm: 0.58 })).toEqual(['58 % leben dort, wo Wirbelstürme durchziehen.']);
  expect(landLines({ ...land, ores: [], quake: 0, storm: 0 })).toEqual([]);
});
