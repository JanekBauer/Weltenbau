import { expect, test } from 'vitest';
import { Pace } from '../src/view/pace';

const run = (p: Pace, frames: number, cost: (q: number) => number) => { for (let i = 0; i < frames; i++) p.frame(cost(p.quality)); };

test('ein flüssiges Gerät zeichnet immer in voller Auflösung', () => {
  const p = new Pace();
  run(p, 500, () => 16.7);
  expect(p.quality).toBe(1);
});

test('ein langsames Gerät wird gröber, bis es flüssig läuft, und bleibt dort', () => {
  const p = new Pace();
  run(p, 40, (q) => 60 * q * q);
  expect(60 * p.quality ** 2).toBeLessThan(28);
  expect(p.quality).toBeGreaterThan(0.5);
  p.rest();
  expect(p.quality).toBeLessThan(1);
});

test('hilft gröberes Zeichnen nicht, bleibt das Bild scharf', () => {
  const p = new Pace();
  run(p, 200, () => 33.4);
  expect(p.quality).toBe(1);
});

test('war es nur kurz langsam, wird das Bild wieder fein', () => {
  const p = new Pace();
  run(p, 20, (q) => 50 * q);
  expect(p.quality).toBeLessThan(1);
  run(p, 2000, () => 12);
  expect(p.quality).toBe(1);
});
