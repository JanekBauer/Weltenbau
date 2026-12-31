import { expect, it } from 'vitest';
import { buildSphere } from '../src/core/sphere';
import { buildNature } from '../src/core/nature';
import { Ore } from '../src/core/land';
import { createWorld, driftStep } from '../src/core/tectonics';
import { DEPOSITS, depositOf } from '../src/ui/oretexts';

const S = buildSphere(16000), seen = new Map<string, number>();
for (const seed of ['erz', 'stollen', 'grube']) {
  const W = createWorld(S, 'P', seed, { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 200 });
  for (let i = 0; i < 30; i++) driftStep(S, W);
  const N = buildNature(S, { cells: S.n, seed, f: W.f, sea: W.sea, params: { warm: 0, wet: 1 } });
  for (let c = 0; c < S.n; c++) { const k = depositOf(S, W, N, c); expect(!!k).toBe(N.land.ore[c] >= Ore.Eisen); if (k) seen.set(k, (seen.get(k) ?? 0) + 1); }
}
it('Jede Art von Lagerstätte kommt vor, keine verdrängt alle anderen', () => {
  const all = [...seen.values()].reduce((a, b) => a + b, 0);
  expect(seen.size).toBeGreaterThan(15);
  expect(Math.max(...seen.values()) / all).toBeLessThan(0.3);
});
it('Texte sind ganze Sätze', () => {
  for (const d of Object.values(DEPOSITS)) for (const x of [d.how, d.sign, d.dig, d.earth]) { expect(x).toMatch(/^[A-ZÄÖÜ].*\.$/); expect(x).not.toMatch(/—/); }
});
