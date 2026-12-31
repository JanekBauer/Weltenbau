import { describe, expect, it } from 'vitest';
import { WARDS, cityPlan } from '../src/core/history/cityplan';
import type { Age } from '../src/core/history/types';
import { WARD_TEXTS, likeOnEarth, popCurve, sights, wardPeople } from '../src/ui/citytexts';

describe('Texte zur Stadt', () => {
  const plan = cityPlan({ seed: 7, pop: 60000, sea: 0.4, roads: [2.6], walls: true, castle: true, trees: 0.5, farms: true }, {});
  it('gibt es für jede Art Viertel, und die Bewohner ergeben zusammen die Stadt', () => {
    expect(WARD_TEXTS.length).toBe(WARDS.length);
    const n = wardPeople(plan, 60000);
    expect([...n.values()].reduce((a, b) => a + b, 0)).toBeCloseTo(60000, 0);
    const kinds = sights(plan).map((w) => w.kind);
    expect(new Set(kinds).size).toBe(kinds.length); expect(kinds.length).toBeGreaterThan(4);
  });
  it('vergleichen mit Städten der Erde', () => {
    expect(likeOnEarth(2000)).toContain('klein'); expect(likeOnEarth(95000)).toContain('Venedig'); expect(likeOnEarth(2e7)).toContain('Größer als London');
  });
  it('kennen nur Jahre, in denen es die Stadt gab', () => {
    const at = (year: number, pop: number) => ({ year, cities: [{ founded: 100, pop }] }) as unknown as Age;
    expect(popCurve([at(50, 1), at(150, 20), at(300, 99)], at(200, 30), 0)).toEqual([[150, 20], [200, 30]]);
  });
});
