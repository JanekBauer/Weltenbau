import { describe, expect, it } from 'vitest';
import { dab } from '../src/core/edit';
import { Biome, Ore } from '../src/core/land';
import { buildNature } from '../src/core/nature';
import { RIVER, downstream } from '../src/core/rivers';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(8000);
const W = createWorld(S, 'Test', 'natur', { layout: 'pangaea', land: 0.32, plates: 12, mountains: 1, prehistory: 0 });
for (let i = 0; i < 24; i++) driftStep(S, W);
const build = () => buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate });
const N = build(), land = (c: number) => W.f.height[c] > W.sea;

describe('Flüsse', () => {
  it('führen von jeder Landzelle ohne Kreis bis ans Wasser', () => {
    for (let c = 0; c < S.n; c++) {
      if (!land(c)) { expect(N.rivers.to[c]).toBe(-1); continue; }
      const path = downstream(N.rivers, c);
      expect(path.length).toBeLessThan(400);
      expect(land(path[path.length - 1])).toBe(false);
    }
  });
  it('fließen nie bergauf, nachdem sie ihr Tal gegraben haben, außer durch flache Senken', () => {
    let up = 0, all = 0;
    for (let c = 0; c < S.n; c++) if (land(c) && N.rivers.flow[c] > RIVER) {
      const d = N.rivers.to[c], h = (x: number) => W.f.height[x] + N.rivers.carve[x];
      all++;
      if (land(d) && h(d) > h(c) + 80) up++;
    }
    expect(all).toBeGreaterThan(50);
    expect(up / all).toBeLessThan(0.08);
  });
  it('graben, ohne Land unter den Meeresspiegel zu drücken', () => {
    for (let c = 0; c < S.n; c++) if (land(c)) expect(W.f.height[c] + N.rivers.carve[c]).toBeGreaterThan(W.sea);
  });
});

describe('Landschaft', () => {
  it('bedeckt genau das Land und ist verschieden', () => {
    const kinds = new Set<number>();
    for (let c = 0; c < S.n; c++) { expect(N.land.biome[c] === Biome.Meer).toBe(!land(c)); kinds.add(N.land.biome[c]); if (!land(c)) expect(N.land.ore[c]).toBe(0); }
    expect(kinds.size).toBeGreaterThan(7);
  });
  it('ist an Flüssen fruchtbarer', () => {
    let a = 0, an = 0, b = 0, bn = 0;
    for (let c = 0; c < S.n; c++) if (land(c)) { if (N.rivers.flow[c] > 5 * RIVER) { a += N.land.fertile[c]; an++; } else { b += N.land.fertile[c]; bn++; } }
    expect(a / an).toBeGreaterThan(b / bn);
  });
  it('wiederholt sich bei gleichem Startwert', () => expect(build()).toEqual(N));
  it('übernimmt Gemaltes und lässt es wieder los', () => {
    let c = 0;
    while (!land(c) || N.land.biome[c] === Biome.Sumpf || N.land.ore[c]) c++;
    dab(S, W, 'biome', S.at(c), 50, 1, Biome.Sumpf);
    dab(S, W, 'ore', S.at(c), 50, 1, Ore.Gold);
    const M = build();
    expect(M.land.biome[c]).toBe(Biome.Sumpf);
    expect(M.land.ore[c]).toBe(Ore.Gold);
    dab(S, W, 'biome', S.at(c), 50, 1, Biome.Auto);
    dab(S, W, 'ore', S.at(c), 50, 1, Ore.Auto);
    expect(build()).toEqual(N);
  });
});
