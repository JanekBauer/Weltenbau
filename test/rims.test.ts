import { expect, it } from 'vitest';
import { Rim } from '../src/core/quakes';
import { rimMarks, thin } from '../src/core/rims';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { dot } from '../src/core/vec';

const S = buildSphere(12000), W = createWorld(S, 'P', 'rand', { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const L = rimMarks(S, W);

it('Alle vier Arten von Rändern kommen vor, und die Richtung liegt flach auf der Kugel', () => {
  expect(new Set(L.map((m) => m.kind)).size).toBeGreaterThanOrEqual(4);
  for (const m of L) { expect(Math.abs(dot(m.at, m.over))).toBeLessThan(1e-6); expect(Math.hypot(...m.over)).toBeCloseTo(1, 5); }
});
it('Beim Abtauchen zeigt der Zahn auf den Kontinent', () => {
  let right = 0, all = 0;
  for (const m of L) if (m.kind === Rim.Abtauchen) {
    const step = (s: number) => S.locate(...(m.at.map((v, i) => v + m.over[i] * s * 0.03) as [number, number, number])), a = W.f.crust[step(1)], b = W.f.crust[step(-1)];
    if (a !== b) { all++; if (a > b) right++; }
  }
  expect(all).toBeGreaterThan(20); expect(right / all).toBeGreaterThan(0.9);
});
it('Auseinander und zusammen passen zur Bewegung', () => {
  for (const m of L) { const v = dot(m.move, m.over); if (m.kind === Rim.Reissen) expect(v).toBeGreaterThan(0); if (m.kind === Rim.Falten || m.kind === Rim.Abtauchen) expect(v).toBeLessThan(0); }
});
it('Ausgedünnte Punkte halten Abstand', () => {
  const t = thin(L, 900), near = Math.cos(900 / 6371);
  expect(t.length).toBeGreaterThan(30);
  for (let i = 0; i < t.length; i++) for (let j = 0; j < i; j++) expect(dot(t[i].at, t[j].at)).toBeLessThanOrEqual(near + 1e-9);
});
