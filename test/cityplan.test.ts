import { describe, expect, it } from 'vitest';
import { STYLES } from '../src/core/history/townstyle';
import { CANAL, W, WALL, WARDS, canMove, cityPlan, inside, middle, toLine, urban, type P, type PlanInput } from '../src/core/history/cityplan';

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
  it('baut für jede Rasse anders, aber mit denselben Vierteln am selben Platz', () => {
    const plain = city({ pop: 200000 }), kinds = (p: typeof plain) => p.wards.map((w) => [w.id, w.kind]);
    expect(city({ pop: 200000, race: 0 })).toEqual(plain); expect(city({ pop: 200000, race: 17 })).toEqual(plain);
    for (const race of [1, 2, 3, 4, 5]) {
      const p = city({ pop: 200000, race }), names = built(p).map((w) => w.name).filter(Boolean);
      expect(kinds(p)).toEqual(kinds(plain)); expect(new Set(names).size).toBe(names.length); expect(names.length).toBeGreaterThan(20);
      expect(names).not.toEqual(built(plain).map((w) => w.name).filter(Boolean));
      expect(p.blocks.length).toBeGreaterThan(plain.blocks.length * 0.35); expect(p.blocks.every((b) => b.poly.length > 2 && b.poly.flat().every(Number.isFinite))).toBe(true);
      expect(p.blocks.some((b) => b.step === 4)).toBe(race === 5);
    }
    for (const [race, x] of Object.entries(STYLES)) for (const [k, l] of Object.entries(x.names)) { expect(WARDS as readonly string[]).toContain(k); expect(new Set(l).size, `${race} ${k}`).toBe(l!.length); }
  });
  it('stellt Burg und Tempel an Land und verbindet beide Ufer mit einer Brücke', () => {
    let both = 0;
    for (let seed = 0; seed < 40; seed++) {
      const p = city({ seed, pop: 60000, sea: undefined, river: seed * 1.7 }), of = (k: number) => p.wards.find((w) => w.kind === k)!;
      for (const k of [W.Burg, W.Tempel]) expect(toLine(middle(of(k).poly), p.river!), `Stadt ${seed}`).toBeGreaterThan(p.stream / 2);
      expect(p.blocks.filter((b) => b.great).length).toBeGreaterThan(2);
      both += Number(p.bridges.some(([a, b]) => Math.hypot(a[0] + b[0], a[1] + b[1]) / 2 < p.reach));
    }
    expect(both).toBeGreaterThan(36);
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
  it('gemalte Wege verdrängen Häuser, queren Wasser und öffnen Mauern', () => {
    const pts: P[] = [[0.2, 0.1], [1, 4], [2, 9]], plain = city({ sea: undefined }), p = city({ sea: undefined }, { ways: [{ kind: 0, pts, name: 'Königsweg' }] }), line = p.ways[0].line;
    expect(p.ways[0]).toMatchObject({ id: 0, kind: 0, name: 'Königsweg' });
    expect(plain.blocks.some((b) => !b.great && toLine(middle(b.poly), line) < 0.05)).toBe(true);
    expect(p.blocks.some((b) => !b.great && b.poly.some((q) => toLine(q, line) < 0.05))).toBe(false);
    expect(p.gates.length).toBe(plain.gates.length + 1);
    const across: P[] = [[-2, -3], [3, 3]], canal = city({ sea: undefined, river: undefined }, { ways: [{ kind: CANAL, pts: [[-2, 3], [3, -3]] }, { kind: 1, pts: across }] });
    expect(canal.bridges.length).toBeGreaterThan(0);
    const wall = city({ walls: false }, { ways: [{ kind: WALL, pts: across }, { kind: 2, pts: [[-1, 1], [1, -1]] }, { kind: 99, pts: across }] });
    expect(wall.walls).toHaveLength(1);
    expect(wall.gates.length).toBeGreaterThan(0);
    expect(wall.ways).toHaveLength(2);
  });
  it('verschobene Ecken gelten für alle Viertel, die sich dort treffen, und verknoten nichts', () => {
    for (let seed = 0; seed < 12; seed++) {
      const p = city({ seed }), w = built(p)[seed % 5], key = w.keys[0], from = w.poly[0], to: P = [from[0] + (w.at[0] - from[0]) * 0.75, from[1] + (w.at[1] - from[1]) * 0.75], ok = canMove(p.wards, key, to), q = city({ seed }, { corners: { [key]: to } });
      for (const v of q.wards) v.keys.forEach((k, i) => { if (k === key) expect(v.poly[i]).toEqual(ok ? to : from); });
      if (ok) for (const b of q.blocks) expect(q.wards.some((v) => inside(middle(b.poly), v.poly))).toBe(true);
      const mad: P = [from[0] + 9, from[1] + 9];
      expect(canMove(p.wards, key, mad)).toBe(false);
      expect(city({ seed }, { corners: { [key]: mad, 'gibt-es-nicht': [0, 0] } }).blocks).toEqual(p.blocks);
    }
  });
  it('setzt Bauwerke, reißt Häuser ab und blendet Hauptstraßen aus', () => {
    const p = city({}), house = p.blocks.find((b) => b.kind === W.Handwerker)!, at = middle(house.poly);
    expect(city({}, { gone: [at] }).blocks).toHaveLength(p.blocks.length - 1);
    const q = city({}, { roads: false, things: [{ kind: 1, at, turn: 0.4 }, { kind: 3, at: [3, 3], turn: 0 }] });
    expect(q.blocks.at(-1)!.great).toBe(true);
    expect(q.wells).toEqual([[3, 3]]);
    expect(q.roads).toHaveLength(0);
  });
});
