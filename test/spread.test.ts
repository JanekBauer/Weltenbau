import { expect, it } from 'vitest';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

it('Völker breiten sich auf groben und feinen Netzen etwa gleich schnell aus', () => {
  const share = (cells: number, seed: string) => {
    const S = buildSphere(cells), W = createWorld(S, 'P', seed, { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
    for (let i = 0; i < 4; i++) driftStep(S, W);
    const G = buildGround(S, W, buildNature(S, { cells, seed, f: W.f, sea: W.sea, params: W.climate })), A = begin(G, W, defaultStart(cells)).now, H = new Historian(A, G);
    while (A.year < 300) H.year();
    return G.land.filter((c) => A.pop[c] > 0).length / G.land.length;
  };
  const mean = (cells: number) => ['netz1', 'netz2'].reduce((s, x) => s + share(cells, x) / 2, 0), ratio = mean(24000) / mean(8000);
  // Vor dem Ausgleich lag das Verhältnis bei etwa 0,6
  expect(ratio).toBeGreaterThan(0.75); expect(ratio).toBeLessThan(1.35);
}, 60000);
