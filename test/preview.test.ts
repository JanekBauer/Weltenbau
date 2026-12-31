import { expect, it } from 'vitest';
import { buildNature } from '../src/core/nature';
import { MINI_H, MINI_W, landMiddle, miniGrid, paintMini, previewFacts } from '../src/core/preview';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { factsText } from '../src/ui/preview';

const S = buildSphere(8000), params = { layout: 'erde' as const, land: 0.32, plates: 14, mountains: 1, prehistory: 50 };
const make = (name: string) => { const w = createWorld(S, name, 'vorschau', params); for (let i = 0; i < 10; i++) driftStep(S, w); return w; };
const w = make(''), N = buildNature(S, { cells: S.n, seed: w.seed, f: w.f, sea: 0, params: w.climate });

it('Der Name ändert nichts, die Vorschau gleicht also der Welt', () => { expect(make('Anders').f.height).toEqual(w.f.height); });
it('Das Bild ist gefüllt, oben liegt Norden, und Land hebt sich vom Meer ab', () => {
  const grid = miniGrid(S), px = paintMini(grid, w.f.height, 0, N);
  expect(px.length).toBe(MINI_W * MINI_H * 4);
  expect(S.at(grid[5])[1]).toBeGreaterThan(0.9); expect(S.at(grid[grid.length - 5])[1]).toBeLessThan(-0.9);
  let blue = 0, sea = 0; for (let i = 0; i < grid.length; i++) if (w.f.height[grid[i]] <= -500) { sea++; if (px[i * 4 + 2] > px[i * 4]) blue++; }
  expect(blue).toBe(sea);
});
it('Die Mitte des Bildes liegt beim Land', () => {
  const crust = Array.from({ length: S.n }, (_, c) => (S.at(c)[2] < -0.8 ? 1 : 0));
  expect(S.at(miniGrid(S, landMiddle(S, crust))[MINI_W * (MINI_H / 2) + MINI_W / 2])[2]).toBeLessThan(-0.9);
});
it('Die Angaben passen zur Welt', () => {
  const f = previewFacts(S, w, N);
  expect(f.land).toBeGreaterThan(0.2); expect(f.land).toBeLessThan(0.45); expect(f.continents).toBeGreaterThan(0); expect(f.mean).toBeGreaterThan(5); expect(f.mean).toBeLessThan(22);
  expect(factsText(f)).toMatch(/^\d+ % Land, .* im Mittel \d+ °C\. Am häufigsten: \S+/);
  expect(factsText({ ...f, continents: 0, ice: 0.5 })).toContain('nur Inseln');
});
