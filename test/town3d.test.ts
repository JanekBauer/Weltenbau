import { expect, it } from 'vitest';
import { cityPlan } from '../src/core/history/cityplan';
import { ground, project, townMesh } from '../src/view/town3d';
import { roof } from '../src/view/townart';

it('Tippen in 3D trifft genau den Ort, der dort zu sehen ist', () => {
  const cam = { x: 0.4, y: -0.7, zoom: 120, turn: 0.9, tilt: 0.6 };
  for (const p of [[0, 0], [1.5, -2], [-2, 1]] as [number, number][]) {
    const a = project(cam, 900, 600, p)!, b = ground(cam, 900, 600, ...a);
    expect(Math.hypot(b[0] - p[0], b[1] - p[1])).toBeLessThan(1e-6);
  }
});
it('Ein Dach deckt den ganzen Grundriss', () => {
  const area = (q: [number, number][]) => Math.abs(q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);
  for (const q of [[[0, 0], [3, 0], [3, 1], [0, 1]], [[0, 0], [2, 0.2], [2.4, 1.3], [1, 2], [-0.3, 1]]] as [number, number][][]) expect(roof(q).reduce((s, f) => s + area(f.pts), 0)).toBeCloseTo(area(q), 5);
});
it('Das Netz einer großen Stadt bleibt klein genug fürs Handy', () => {
  const m = townMesh(cityPlan({ seed: 5, pop: 800000, sea: 0, river: 2, roads: [1, 3], walls: true, castle: true, trees: 0.8, farms: true, wonder: 'Turm' }), false);
  expect(m.n / 3).toBeLessThan(450000);
  expect(m.at.every(Number.isFinite) && m.look.every(Number.isFinite)).toBe(true);
  console.log(m.n / 3);
});
