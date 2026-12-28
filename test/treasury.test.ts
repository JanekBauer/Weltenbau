import { beforeAll, describe, expect, it } from 'vitest';
import { buildGround, type Ground } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { citiesOf } from '../src/core/history/politics';
import { Teller } from '../src/core/history/teller';
import { incomeOf, treasuryYear } from '../src/core/history/treasury';
import { alive, type Age } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(4000);
let G: Ground, base: Age;
beforeAll(() => {
  const W = createWorld(S, 'P', 'kasse', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
  for (let i = 0; i < 10; i++) driftStep(S, W);
  G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
  base = begin(G, W, defaultStart(S.n)).now;
  const H = new Historian(base, G);
  while (base.year < 500) H.year();
}, 60000);
const big = (A: Age) => A.realms.filter(alive).sort((a, b) => b.cities - a.cities)[0];

describe('Staatskasse', () => {
  it('füllt sich im Frieden und leert sich im Krieg', () => {
    const run = (wars: number) => { const A = structuredClone(base), T = new Teller(A), r = big(A), own = citiesOf(A, r.id); r.gold = incomeOf(r) * 0.5; r.strata[0] = 0.02; r.ruler.wise = 0.6; delete r.broke; const was = r.gold; r.army = r.pop * 0.005 * (wars ? 1.7 : 1); for (let i = 0; i < 5; i++) { A.year++; treasuryYear(A, T, r, own, incomeOf(r), wars); } return r.gold - was; };
    expect(run(0)).toBeGreaterThan(0); expect(run(1)).toBeLessThan(run(0));
  });
  it('geht nach zu vielen Schulden bankrott und bekommt danach lange keinen Kredit', () => {
    const A = structuredClone(base), T = new Teller(A), r = big(A), own = citiesOf(A, r.id), men = r.army, income = incomeOf(r);
    r.gold = -income * 4; delete r.broke; A.year++;
    treasuryYear(A, T, r, own, income, 1);
    expect(r.broke).toBe(A.year); expect(r.gold).toBe(0); expect(r.army).toBeLessThan(men); expect(T.log.some((e) => e.text.includes('Schulden'))).toBe(true);
    r.army = r.pop; A.year++; treasuryYear(A, T, r, own, income, 1);
    expect(r.gold).toBeGreaterThanOrEqual(-income * 0.41); expect(r.broke).toBe(A.year - 1);
    for (const x of A.realms) expect(Number.isFinite(x.gold)).toBe(true);
  });
});
