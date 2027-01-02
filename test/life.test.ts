import { expect, it } from 'vitest';
import { Biome } from '../src/core/land';
import { Model, buildLife } from '../src/core/life';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { INSTEAD, LIFE } from '../src/ui/wildtable';
import { livingIn, richColor } from '../src/ui/wildtexts';
import { BEASTS } from '../src/ui/beasttexts';
import { PLANTS } from '../src/ui/planttexts';
import { WONDERS } from '../src/ui/wondertexts';
import { WONDER_LIFE } from '../src/ui/wonderlife';
import { LOOKS } from '../src/ui/herds';
import { BEASTS_MAX, Build, HERDS, glades, herdData, type Herd } from '../src/view/beasts';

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
it('Jede Art hat einen eigenen Text, und jede gezeichnete kommt auch vor', () => {
  const names = [0, 1].map((k) => new Set(Object.values(LIFE).flatMap((t) => Object.values(t).flatMap((x) => x!.split('|')[k].trim().split(', ')))));
  expect(Object.keys(PLANTS).sort()).toEqual([...names[0]].sort()); expect(Object.keys(BEASTS).sort()).toEqual([...names[1]].sort());
  for (const t of [...Object.values(PLANTS), ...Object.values(BEASTS)]) { expect(t.length, t).toBeGreaterThan(50); expect(t.length, t).toBeLessThan(160); expect(t).toMatch(/\.$/); expect(t).not.toMatch(/[–—!]/); }
  for (const n of Object.keys(LOOKS)) expect(names[1].has(n), n).toBe(true);
  expect(WONDER_LIFE.length).toBe(WONDERS.length);
});
it('Herden passen in die Tabelle des Shaders', () => {
  const list: Herd[] = Object.values(Build).concat(Object.values(Build)).slice(0, HERDS).map((build, i) => ({ at: [0, 0, 1], build, name: 'x', color: 0x123456, coat: 0, dice: i / HERDS, cell: 0 })), out = new Float32Array(BEASTS_MAX * 12), n = herdData(list, out);
  expect(n).toBeGreaterThan(HERDS * 2); expect(n).toBeLessThanOrEqual(BEASTS_MAX);
  for (let i = 0; i < n; i++) { const a = out.subarray(i * 12, i * 12 + 7); expect(Math.hypot(a[0], a[1], a[2])).toBeCloseTo(1, 4); expect(a[0] * a[4] + a[1] * a[5] + a[2] * a[6]).toBeCloseTo(0, 4); }
  expect(glades(list).count).toBeLessThan(HERDS);
});
