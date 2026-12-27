import { describe, expect, it } from 'vitest';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep, landShare, oceanDepth, plateCenters, velocityAt, withVelocity } from '../src/core/tectonics';
import { len, norm, sub, type Vec3 } from '../src/core/vec';
import { Cause, type Layout, type Params } from '../src/core/world';

const S = buildSphere(12000);
const params = (layout: Layout = 'erde'): Params => ({ layout, land: 0.35, plates: 12, mountains: 1, prehistory: 0 });
const run = (seed: string, steps: number, p = params()) => {
  const w = createWorld(S, 'Test', seed, p);
  for (let i = 0; i < steps; i++) driftStep(S, w);
  return w;
};

describe('Kugelnetz', () => {
  it('ist geschlossen: jede Nachbarschaft gilt in beide Richtungen, im Mittel knapp sechs Nachbarn', () => {
    expect(S.tri.length / 3).toBe(2 * S.n - 4);
    for (let c = 0; c < S.n; c++) for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q];
      expect(S.nb.subarray(S.off[m], S.off[m + 1]).includes(c)).toBe(true);
    }
  });
  it('findet die nächste Zelle auch an den Polen und an der Datumsgrenze', () => {
    const dirs: Vec3[] = [[0, 1, 0], [0, -1, 0], [0, 0, -1], [1e-6, 0, -1], norm([0.3, -0.95, 0.1]), norm([-1, 1, 1])];
    for (const d of dirs) {
      let best = 0, bd = 9;
      for (let c = 0; c < S.n; c++) { const e = len(sub(S.at(c), d)); if (e < bd) { bd = e; best = c; } }
      expect(S.locate(...d)).toBe(best);
    }
  });
});

describe('Plattentektonik', () => {
  it('gleicher Startwert ergibt dieselbe Welt, anderer eine andere', () => {
    const a = run('alpha', 6), b = run('alpha', 6), c = run('beta', 6);
    expect(a.f.height).toEqual(b.f.height);
    expect(a.events).toEqual(b.events);
    expect(a.f.height).not.toEqual(c.f.height);
  });
  // Auf diesem groben Testnetz liegen von einer Inselwelt mehr Küstenzellen unter Wasser als in der App.
  it.each([['erde', 0.15], ['pangaea', 0.15], ['inseln', 0.05]] as [Layout, number][])('bleibt über 400 Mio. Jahre glaubwürdig: %s', (layout, minLand) => {
    const w = run('lang' + layout, 80, params(layout));
    let min = 0, max = 0;
    for (const h of w.f.height) { expect(Number.isFinite(h)).toBe(true); min = Math.min(min, h); max = Math.max(max, h); }
    expect(max).toBeGreaterThan(2500);
    expect(max).toBeLessThan(9500);
    expect(min).toBeLessThan(-5500);
    expect(min).toBeGreaterThan(-12000);
    expect(landShare(w)).toBeGreaterThan(minLand);
    expect(landShare(w)).toBeLessThan(0.5);
    const c = plateCenters(S, w.f.plate);
    expect(c.size).toBeGreaterThanOrEqual(4);
    for (const id of c.keys()) expect(w.plates[id].alive).toBe(true);
    for (const p of w.plates) if (p.alive) expect(c.has(p.id)).toBe(true);
  });
  it('hohe Berge haben eine Ursache', () => {
    const w = run('warum', 40);
    let high = 0, explained = 0;
    for (let c = 0; c < S.n; c++) if (w.f.height[c] > 2500) { high++; if (w.f.cause[c] !== Cause.Kern && w.f.cause[c] !== Cause.Ruecken) explained++; }
    expect(high).toBeGreaterThan(10);
    expect(explained / high).toBeGreaterThan(0.95);
  });
  it('Richtung und Tempo einer Platte lassen sich setzen und wieder ablesen', () => {
    const c = norm([1, 0.4, -0.2]), v = sub([0, 5, 0], [0, 0, 0]), t = sub(v, [c[0] * 5 * c[1], c[1] * 5 * c[1], c[2] * 5 * c[1]]);
    const got = velocityAt(withVelocity([0.001, 0.002, 0], c, t), c);
    for (let i = 0; i < 3; i++) expect(got[i]).toBeCloseTo(t[i], 6);
  });
  it('junger Ozeanboden liegt höher als alter', () => {
    expect(oceanDepth(0)).toBe(-2600);
    expect(oceanDepth(100)).toBeLessThan(oceanDepth(10));
  });
});
