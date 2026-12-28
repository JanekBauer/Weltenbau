import { describe, expect, it } from 'vitest';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { marketOf } from '../src/core/history/market';
import { GOODS } from '../src/core/history/trade';
import { alive } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { plain } from '../src/ui/storytext';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'markt', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
const { now: A } = begin(G, W, defaultStart(S.n)), H = new Historian(A, G);
while (A.year < 400) H.year();

describe('Markt einer Ware', () => {
  it('rechnet für jede Ware mit echten Städten und Wegen und lässt die Welt, wie sie ist', () => {
    const before = JSON.stringify([A.cities, A.routes]), towns = new Set(A.cities.filter(alive));
    GOODS.forEach((_, g) => {
      const m = marketOf(A, g);
      for (const v of [m.made, m.need, m.traded, m.price]) { expect(Number.isFinite(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); }
      for (const x of [...m.makers, ...m.takers, ...m.dear]) expect(towns.has(x.c)).toBe(true);
      for (const w of m.ways) { expect(w.v).toBeGreaterThan(0); const r = A.routes.find((q) => (q.a === w.a.id && q.b === w.b.id) || (q.a === w.b.id && q.b === w.a.id))!; expect(Math.sign(r.flow[g])).toBe(r.a === w.a.id ? 1 : -1); }
      expect(m.makers.every((x, i, l) => !i || l[i - 1].v >= x.v)).toBe(true);
    });
    expect(JSON.stringify([A.cities, A.routes])).toBe(before);
    expect(GOODS.some((_, g) => marketOf(A, g).ways.length > 3)).toBe(true);
  });
  it('steht in Texten mit seinem Namen', () => { expect(plain(A, 'Es fehlt an {g:0} und {g:4}.')).toBe('Es fehlt an Getreide und Salz.'); });
});
