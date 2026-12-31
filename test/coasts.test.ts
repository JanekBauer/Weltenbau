import { expect, it } from 'vitest';
import { COAST_NAMES, Coast, buildCoasts, coastShares } from '../src/core/coasts';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { PlaceKind, findPlaces } from '../src/core/places';
import { BASIN_NAMES, lakeOf, lakeText } from '../src/ui/laketexts';
import { COAST_COLORS, COAST_TEXTS } from '../src/ui/coasttexts';

const S = buildSphere(20000), w = createWorld(S, 'K', 'kueste', { layout: 'erde', land: 0.32, plates: 15, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, w);
const N = buildNature(S, { cells: S.n, seed: w.seed, f: w.f, sea: 0, params: w.climate }), K = buildCoasts(S, w, N);

it('Eine Art hat jede Landzelle am offenen Meer und keine andere', () => {
  for (let c = 0; c < S.n; c++) {
    const at = w.f.height[c] > 0 && [...S.nb.subarray(S.off[c], S.off[c + 1])].some((m) => w.f.height[m] <= 0 && !N.rivers.lake[m]);
    expect(K[c] > 0).toBe(at);
  }
});
it('Fjorde liegen in kühlen Breiten, Mangroven in warmen', () => {
  let warm = 0;
  for (let c = 0; c < S.n; c++) {
    if (K[c] === Coast.Fjord) { expect(Math.abs(S.at(c)[1])).toBeGreaterThan(Math.sin(0.7)); expect(N.climate.sea[c]).toBeLessThan(9); }
    if (K[c] === Coast.Mangroven) { warm++; expect(N.climate.sea[c] - N.climate.swing[c]).toBeGreaterThan(15); }
  }
  expect(warm).toBeGreaterThan(0);
});
it('Seen haben eine Entstehung, und nur Seen ohne Abfluss sind salzig', () => {
  const lakes = findPlaces(S, w, N).list.filter((p) => p.kind === PlaceKind.See);
  expect(lakes.length).toBeGreaterThan(5);
  for (const p of lakes) { const L = lakeOf(S, w, N, p), t = lakeText(L); expect(L.salt > 0).toBe(p.cells.some((c) => N.rivers.lake[c] >= 2)); expect(L.salt).toBeLessThanOrEqual(340); expect(L.ice).toBeGreaterThanOrEqual(0); expect(L.ice).toBeLessThanOrEqual(12); expect(t.facts.find(([a]) => a === 'Entstehung')?.[1]).toBe(BASIN_NAMES[L.basin]); }
});
it('Keine Art verdrängt alle anderen, und jede hat Text und Farbe', () => {
  const s = coastShares(K);
  expect(s.reduce((a, [, v]) => a + v, 0)).toBeCloseTo(1); expect(s[0][1]).toBeLessThan(0.65); expect(s.length).toBeGreaterThanOrEqual(7);
  expect(COAST_TEXTS.length).toBe(COAST_NAMES.length); expect(new Set(COAST_COLORS).size).toBe(COAST_NAMES.length);
});
