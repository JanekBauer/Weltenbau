import { describe, expect, it } from 'vitest';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { setArt } from '../src/core/history/lore';
import { TROOPS, canRaise, edge, even, forget, goalOf, pool, troopsOf, troopsYear, worth } from '../src/core/history/troops';
import { alive } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { decodeFile, encodeFile } from '../src/core/pack';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { setShare } from '../src/ui/army';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'truppen', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }), G = buildGround(S, W, N);
const start = begin(G, W, defaultStart(S.n)).now, H = new Historian(start, G);
while (start.year < 900) H.year();
const fresh = () => structuredClone(start), sum = (a: number[]) => a.reduce((x, y) => x + y, 0), only = (i: number) => TROOPS.map((_, j) => Number(i === j));

describe('Truppenarten', () => {
  it('geben jedem Reich ein Heer aus Anteilen, die zusammen eins ergeben', () => {
    for (const r of start.realms.filter(alive)) {
      const m = troopsOf(start, r), k = start.cultures[r.culture];
      expect(sum(m)).toBeCloseTo(1, 5);
      m.forEach((v, i) => { expect(v).toBeGreaterThanOrEqual(0); if (!canRaise(k, i)) expect(v).toBe(0); });
    }
    expect(sum(pool(start, start.realms.filter(alive).slice(0, 3).map((r) => r.id)))).toBeCloseTo(1, 5);
  });
  it('unterscheiden sich nach Rasse', () => {
    const A = fresh(), r = A.realms.find(alive)!, at = (race: number) => { A.cultures[r.culture].race = race; return goalOf(A, r); };
    expect(at(1)[2]).toBeGreaterThan(at(0)[2]); expect(at(2)[4]).toBeGreaterThan(at(0)[4]); expect(at(2)[3]).toBeLessThan(at(0)[3]); expect(at(3)[3]).toBeGreaterThan(at(0)[3]);
  });
  it('sind je nach Gelände und Gegner verschieden viel wert', () => {
    expect(worth(3, only(2), 0, false, true)).toBeGreaterThan(worth(3, only(1), 0, false, true));
    expect(worth(1, only(3), 0, false, false)).toBeGreaterThan(worth(1, only(4), 0, false, false));
    expect(edge(only(3), only(2), 0, false)).toBeGreaterThan(1.2);
    expect(edge(only(3), only(1), 1, false)).toBeLessThan(0.8);
    expect(edge(only(5), only(0), 0, true)).toBeGreaterThan(edge(only(3), only(0), 0, true) + 0.4);
    for (const f of [0, 1, 2] as const) for (const w of [true, false]) { const m = [0.4, 0.2, 0.17, 0.12, 0.09, 0.02, 0]; expect(edge(m, m, f, w)).toBeCloseTo(1, 5); }
  });
  it('folgen Wunsch und Ausbildung, aber nur mit dem nötigen Wissen', () => {
    const A = fresh(), r = A.realms.find(alive)!, k = A.cultures[r.culture];
    setArt(k, 7, false, A.year); expect(even(k, only(5))).toEqual(only(0));
    setArt(k, 7, true, A.year); r.wish = only(5); const before = troopsOf(A, r)[5];
    troopsYear(A, () => true); expect(r.troops![5]).toBeGreaterThan(before + 0.05);
    delete r.wish; const g = goalOf(A, r)[2]; r.drill = [1, 1, 3, 1, 1, 1, 1]; expect(goalOf(A, r)[2]).toBeGreaterThan(g * 1.4);
    expect(setShare([0.5, 0.3, 0.2], 1, 0.6).map((v) => +v.toFixed(3))).toEqual([0.286, 0.6, 0.114]); expect(sum(setShare([0, 1, 0], 1, 0.4))).toBeCloseTo(1);
  });
  it('schreiben Schlachten so auf, dass man sie nachspielen kann, und überstehen Speichern', async () => {
    const told = start.wars.flatMap((w) => w.battles.map((b) => ({ w, b }))).filter((x) => x.b.told);
    expect(told.length).toBeGreaterThan(5);
    for (const { w, b } of told) {
      const t = b.told!, side = w.sides.findIndex((s) => s.includes(t.who[0]));
      if (side >= 0) expect(b.cell).toBe(start.cities[t.city].cell);
      for (const i of [0, 1]) { expect(t.lost[i]).toBeLessThanOrEqual(t.men[i]); expect(Math.abs(sum(t.mix[i]) - 100)).toBeLessThan(5); }
    }
    const back = (await decodeFile(await encodeFile(W, [], { now: fresh(), frames: [], log: [], series: {}, origin: 1 } as never))).story!.now;
    const bare = (A: typeof start) => A.wars.map((w) => w.battles.map((b) => ({ ...b, told: b.told && { ...b.told, odds: 0 } })));
    expect(bare(back)).toEqual(bare(start)); // Kommazahlen werden in der Datei gerundet
    back.realms.forEach((r, i) => r.troops?.forEach((v, j) => expect(v).toBeCloseTo(start.realms[i].troops![j], 2)));
    const A = fresh(); A.year += 1000; forget(A); expect(A.wars.flatMap((w) => w.battles).filter((b) => b.told).length).toBeLessThanOrEqual(40);
  });
});
