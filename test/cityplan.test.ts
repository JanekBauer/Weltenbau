import { describe, expect, it } from 'vitest';
import { W, cityPlan, urban, type PlanInput } from '../src/core/history/cityplan';

const base: PlanInput = { seed: 7, pop: 60000, sea: 0.4, river: 0.2, roads: [2.6, 4.2], walls: true, castle: true, wonder: 'Große Bibliothek', trees: 0.5, farms: true };
const city = (o: Partial<PlanInput>, e = {}) => cityPlan({ ...base, ...o }, e);
const built = (p: ReturnType<typeof cityPlan>) => p.wards.filter((w) => urban(w.kind));

describe('Stadtplan', () => {
  it('ist bei gleicher Stadt immer gleich und für viele Städte vollständig', () => {
    expect(city({})).toEqual(city({}));
    for (let seed = 0; seed < 40; seed++) {
      const p = city({ seed, pop: 300 * 2 ** (seed % 13), sea: seed % 3 ? seed : undefined, river: seed % 2 ? seed * 1.7 : undefined });
      expect(built(p).some((w) => w.kind === W.Markt)).toBe(true);
      expect(built(p).some((w) => w.kind === W.Burg)).toBe(true);
      expect(p.blocks.length).toBeGreaterThan(40);
      expect(p.blocks.every((b) => b.poly.every(([x, y]) => Number.isFinite(x) && Number.isFinite(y)))).toBe(true);
      expect(p.gates.length).toBeGreaterThan(0);
      expect(p.walls.length).toBeGreaterThan(0);
    }
  });
  it('wächst mit der Bevölkerung, ohne die Lage der Viertel zu ändern', () => {
    const a = city({ pop: 5000 }), b = city({ pop: 200000 }), at = new Map(b.wards.map((w) => [w.id, w]));
    expect(built(b).length).toBeGreaterThan(built(a).length * 2);
    for (const w of built(a)) { expect(at.get(w.id)!.at).toEqual(w.at); expect(urban(at.get(w.id)!.kind)).toBe(true); }
  });
  it('übernimmt Änderungen von Hand', () => {
    const p = city({}), out = p.wards.find((w) => w.kind === W.Feld)!, inn = built(p).at(-1)!;
    const q = city({}, { wards: { [out.id]: W.Park, [inn.id]: W.Feld }, names: { [out.id]: 'Königsgarten' }, walls: false, castle: false, moved: { [p.wards[3].id]: [0.9, -1] } }), of = (id: number) => q.wards.find((w) => w.id === id)!;
    expect(of(out.id)).toMatchObject({ kind: W.Park, name: 'Königsgarten' });
    expect(of(inn.id).kind).toBe(W.Feld);
    expect(of(p.wards[3].id).at).toEqual([0.9, -1]);
    expect(q.walls).toHaveLength(0);
    expect(q.wards.some((w) => w.kind === W.Burg)).toBe(false);
  });
});
