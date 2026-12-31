import { describe, expect, it } from 'vitest';
import { buildNature } from '../src/core/nature';
import { LEAST_RISE, RISE, findPeaks } from '../src/core/peaks';
import { PlaceKind as K, findPlaces } from '../src/core/places';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(12000), W = createWorld(S, 'Test', 'orte', { layout: 'erde', land: 0.32, plates: 12, mountains: 1, prehistory: 0 });
for (let i = 0; i < 24; i++) driftStep(S, W);
const H = W.f.height, G = findPeaks(S, H, W.sea);

/** Alle Zellen, die man von `from` aus erreicht, ohne unter `floor` zu steigen */
function above(from: number, floor: number): Set<number> {
  const seen = new Set([from]), line = [from];
  for (const c of line) for (let q = S.off[c]; q < S.off[c + 1]; q++) { const d = S.nb[q]; if (H[d] >= floor && !seen.has(d)) { seen.add(d); line.push(d); } }
  return seen;
}

describe('Gipfel und Pässe', () => {
  it('misst die Schartenhöhe richtig', () => {
    expect(G.peaks.length).toBeGreaterThan(10);
    const some = [...G.peaks].sort((a, b) => b.rise - a.rise).filter((p) => p.col >= 0).slice(0, 12);
    expect(some.length).toBeGreaterThan(3);
    for (const p of some) {
      expect(p.rise).toBeCloseTo(H[p.cell] - H[p.col], 2);
      // Bis zur Scharte hinab kommt man zu einem höheren Berg, darüber zu keinem
      expect([...above(p.cell, H[p.col])].some((c) => H[c] > H[p.cell])).toBe(true);
      expect([...above(p.cell, H[p.col] + 0.01)].some((c) => H[c] > H[p.cell])).toBe(false);
    }
  });
  it('gibt jeder Landmasse genau einen höchsten Berg ohne Scharte', () => {
    for (const p of G.peaks.filter((x) => x.col < 0)) for (const c of above(p.cell, W.sea + 1e-6)) expect(H[c]).toBeLessThanOrEqual(H[p.cell]);
  });
  it('legt Pässe zwischen zwei Berge, die beide weit aufragen', () => {
    expect(G.passes.length).toBeGreaterThan(0);
    for (const c of G.passes) expect(G.peaks.some((p) => p.col === c && p.rise >= RISE)).toBe(true);
  });
  it('benennt nur Berge und Pässe in Gebirgen und stellt sie ans Ende der Liste', () => {
    const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }), P = findPlaces(S, W, N), marks = P.list.filter((p) => p.kind >= K.Gipfel);
    expect(marks.length).toBeGreaterThan(0);
    expect(P.list.slice(-marks.length)).toEqual(marks);
    for (const p of marks) {
      expect(P.of(p.cell).some((q) => q.kind === K.Gebirge)).toBe(true);
      if (p.kind === K.Gipfel) expect(p.width).toBeGreaterThanOrEqual(LEAST_RISE);
    }
  });
});
