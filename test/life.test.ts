import { expect, it } from 'vitest';
import { Biome } from '../src/core/land';
import { Model, buildLife } from '../src/core/life';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { INSTEAD, LIFE } from '../src/ui/wildtable';
import { livingIn, richColor } from '../src/ui/wildtexts';

const S = buildSphere(12000);
const make = (seed: string) => { const W = createWorld(S, 'P', seed, { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 0 }); for (let i = 0; i < 30; i++) driftStep(S, W); const N = buildNature(S, { cells: S.n, seed, f: W.f, sea: W.sea, params: W.climate }); return { W, N, L: buildLife(S, W, N) }; };
const { W, N, L } = make('tiere');

it('Jedes Stück Land gehört zu genau einem Tierreich', () => {
  expect(L.realms.filter((r) => r.area > 1.2e6).length).toBeGreaterThan(4); expect(L.realms.length).toBeLessThan(40);
  for (let c = 0; c < S.n; c++) { expect(L.realm[c] >= 0).toBe(W.f.height[c] > W.sea); expect(L.rich[c]).toBeGreaterThanOrEqual(0); expect(L.rich[c]).toBeLessThanOrEqual(1); }
  expect(L.realms.reduce((a, r) => a + r.cells.length, 0)).toBe(W.f.height.filter((h) => h > W.sea).length);
  // Die sechs größten folgen verschiedenen Vorbildern
  expect(new Set(L.realms.slice(0, 6).map((r) => r.model)).size).toBeGreaterThan(4);
  for (const r of L.realms) for (const x of r.near) expect(L.realms[x.id].near.some((y) => y.id === r.id && y.wall === x.wall)).toBe(true);
});
it('Regenwald ist artenreicher als Wüste und Tundra', () => {
  const mean = (b: number) => { const l = [...L.rich].filter((_, c) => N.land.biome[c] === b); return l.reduce((a, x) => a + x, 0) / Math.max(1, l.length); };
  expect(mean(Biome.Regenwald)).toBeGreaterThan(2 * mean(Biome.Wueste)); expect(mean(Biome.Regenwald)).toBeGreaterThan(2 * mean(Biome.Tundra)); expect(mean(Biome.Laubwald)).toBeGreaterThan(mean(Biome.Tundra));
});
it('Für jede Landschaft gibt es Pflanzen und Tiere', () => {
  for (const m of Object.values(Model)) for (const b of Object.values(Biome)) if (b > Biome.Meer && m !== Model.Antarktis) { const l = livingIn(m, b); expect(l, `${m}/${b}`).not.toBeNull(); expect(l![0].length, `${m}/${b}`).toBeGreaterThan(1); expect(l![1].length, `${m}/${b}`).toBeGreaterThan(2); }
  for (const t of Object.values(LIFE)) for (const x of Object.values(t)) expect(x!.split('|').length).toBe(2);
  expect(Object.keys(INSTEAD).length).toBeGreaterThan(0); expect(richColor(0)).toBe('#f4efe2'); expect(richColor(1)).toBe('#0c4a3d');
});
