import { expect, it } from 'vitest';
import { Biome } from '../src/core/land';
import { buildNature } from '../src/core/nature';
import { RIVER } from '../src/core/rivers';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { WATER_NAMES, Water, waters } from '../src/core/waters';

const S = buildSphere(12000), W = createWorld(S, 'P', 'boden', { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 0 });
for (let i = 0; i < 30; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: 'boden', f: W.f, sea: W.sea, params: W.climate }), tone = waters(S, W.f.height, W.sea, N);

it('Es gibt jede Wasserfarbe, und keine beherrscht alle Flüsse', () => {
  const n = WATER_NAMES.map(() => 0); let all = 0;
  for (let c = 0; c < S.n; c++) if (N.rivers.flow[c] >= RIVER && W.f.height[c] > W.sea) { n[tone[c]]++; all++; }
  for (const x of n) { expect(x).toBeGreaterThan(0); expect(x / all).toBeLessThan(0.75); }
});
it('Schwarzwasser kommt aus Sümpfen, trübes Wasser aus trockenem Land', () => {
  const share = (b: number, t: number) => { let a = 0, m = 0; for (let c = 0; c < S.n; c++) if (N.land.biome[c] === b && !N.rivers.lake[c]) { a++; if (tone[c] === t) m++; } return m / Math.max(1, a); };
  expect(share(Biome.Sumpf, Water.Schwarz)).toBeGreaterThan(share(Biome.Steppe, Water.Schwarz) + 0.2);
  expect(share(Biome.Steppe, Water.Trueb)).toBeGreaterThan(share(Biome.Laubwald, Water.Trueb) + 0.2);
});
