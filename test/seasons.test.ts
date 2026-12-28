import { beforeAll, describe, expect, it } from 'vitest';
import { buildGround, type Ground } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { outbreak, plagueYear, weatherYear, yieldOf } from '../src/core/history/seasons';
import { spread } from '../src/core/history/settle';
import { Teller } from '../src/core/history/teller';
import { alive, type Age } from '../src/core/history/types';
import { Biome } from '../src/core/land';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(4000);
let G: Ground, base: Age;
const people = (A: Age) => A.pop.reduce((a, b) => a + b, 0) + A.cities.filter(alive).reduce((a, c) => a + c.pop, 0);
beforeAll(() => {
  const W = createWorld(S, 'P', 'seuche', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
  for (let i = 0; i < 10; i++) driftStep(S, W);
  G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
  base = begin(G, W, defaultStart(S.n)).now;
  const H = new Historian(base, G);
  while (base.year < 800) H.year();
}, 60000);

describe('Klima und Seuchen', () => {
  it('wechselt zwischen milden und kalten Zeiten und trifft den Norden härter', () => {
    const A = structuredClone(base), T = new Teller(A), seen: number[] = [];
    for (let i = 0; i < 2000; i++) { A.year++; weatherYear(A, T); seen.push(A.weather!.now); expect(Math.abs(A.weather!.now)).toBeLessThanOrEqual(1); }
    expect(Math.min(...seen)).toBeLessThan(-0.4); expect(Math.max(...seen)).toBeGreaterThan(0.4);
    A.weather!.now = -1;
    expect(yieldOf(A, Biome.Tundra)).toBeLessThan(yieldOf(A, Biome.Laubwald)); expect(yieldOf(A, Biome.Laubwald)).toBeLessThan(1);
    delete A.weather; expect(yieldOf(A, Biome.Tundra)).toBe(1);
  });
  it('lässt eine große Seuche durch die Handelswege ziehen und später wiederkehren', () => {
    const A = structuredClone(base), T = new Teller(A), big = [...A.cities].filter(alive).sort((a, b) => b.pop - a.pop);
    let worst = 0, again = 0;
    A.plagues = []; A.echoes = [];
    // Nicht jede kommt weit, eine von mehreren aber schon
    for (let k = 0; k < 8; k++) {
      const before = people(A);
      outbreak(A, T, big[k].id, 0.5);
      for (let i = 0; i < 60 && A.plagues.length; i++) { A.year++; plagueYear(A, G, T); for (const e of A.echoes) { again++; expect(e.kill).toBeLessThan(0.4); } }
      worst = Math.max(worst, 1 - people(A) / before);
    }
    expect(worst).toBeGreaterThan(0.005); expect(worst).toBeLessThan(0.6);
    expect(again).toBeGreaterThan(0);
    for (const r of A.realms.filter(alive)) { expect(r.strata.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5); expect(Math.min(...r.strata)).toBeGreaterThanOrEqual(0); }
  });
  it('behält den Wert der Handelswege, wenn das Wegenetz neu entsteht', () => {
    const A = structuredClone(base), sum = () => A.routes.reduce((a, w) => a + w.worth, 0), before = sum();
    spread(A, G);
    expect(before).toBeGreaterThan(1); expect(sum()).toBeGreaterThan(before * 0.7);
  });
  it('kann Seuchen aus älteren Dateien zu Ende führen', () => {
    const A = structuredClone(base); delete A.echoes; A.plagues = [{ name: 'Rote Fieber', now: [A.cities.find(alive)!.id], done: [] }];
    const T = new Teller(A);
    for (let i = 0; i < 80 && A.plagues.length; i++) { A.year++; plagueYear(A, G, T); }
    expect(A.plagues.every((p) => p.name)).toBe(true); expect(people(A)).toBeGreaterThan(0);
  });
});
