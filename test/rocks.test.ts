import { expect, it } from 'vitest';
import { buildNature } from '../src/core/nature';
import { patchesOf } from '../src/core/patches';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { crustKm, rockShare, rockText, slices, ROCK_COLORS, ROCK_TEXTS } from '../src/ui/rocktexts';
import { ROCK_NAMES, Rock, karst } from '../src/core/rocks';

const S = buildSphere(8000), sum = new Array(9).fill(0); let all = 0;
for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
  const W = createWorld(S, 'P', seed, { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 0 }); for (let i = 0; i < 40; i++) driftStep(S, W);
  const N = buildNature(S, { cells: S.n, seed, f: W.f, sea: 0, params: W.climate });
  N.land.rock.forEach((r, c) => { if (r) { sum[r]++; all++; } expect(r > 0).toBe(W.f.height[c] > 0); });
}
const p = (...l: number[]) => l.reduce((a, k) => a + sum[k], 0) / all;
it('Gesteine sind ähnlich verteilt wie auf der Erde', () => {
  // Ohne Eis und Wasser: 71 % Ablagerungen, davon ein Drittel Kalk, 14 % umgewandelt, 8 % Granit, 7 % Vulkangestein
  expect(p(Rock.Locker, Rock.Sandstein, Rock.Kalk, Rock.Salz)).toBeGreaterThan(0.6); expect(p(Rock.Locker, Rock.Sandstein, Rock.Kalk, Rock.Salz)).toBeLessThan(0.8);
  expect(p(Rock.Kalk)).toBeGreaterThan(0.16); expect(p(Rock.Kalk)).toBeLessThan(0.32);
  expect(p(Rock.Schild, Rock.Schiefer)).toBeGreaterThan(0.09); expect(p(Rock.Schild, Rock.Schiefer)).toBeLessThan(0.21);
  expect(p(Rock.Granit)).toBeGreaterThan(0.03); expect(p(Rock.Granit)).toBeLessThan(0.13);
  expect(p(Rock.Vulkan)).toBeGreaterThan(0.03); expect(p(Rock.Vulkan)).toBeLessThan(0.145); // im Mittel aus 48 Welten 0,133
});
it('Gesteine bilden Flächen statt Splitter', () => {
  const T = buildSphere(20000), W = createWorld(T, 'P', 'fleck', { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 0 }); for (let i = 0; i < 10; i++) driftStep(T, W);
  const N = buildNature(T, { cells: T.n, seed: 'fleck', f: W.f, sea: 0, params: W.climate }), { of, size } = patchesOf(T, N.land.rock); let land = 0, lone = 0;
  // Einzelne Zellen bleiben nur Vulkane, Salzseen und kleine Inseln
  of.forEach((p, c) => { if (p < 0) return; land++; let edge = N.land.volcano[c] > 0 || N.rivers.lake[c] === 3; for (let q = T.off[c]; q < T.off[c + 1]; q++) { const m = T.nb[q]; if (of[m] < 0 || N.land.volcano[m]) edge = true; } if (size[p] === 1 && !edge) lone++; });
  expect(lone / land).toBeLessThan(0.002);
});
it('Texte und Querschnitt passen zum Ort', () => {
  const W = createWorld(S, 'P', 'schnitt', { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 0 }); for (let i = 0; i < 20; i++) driftStep(S, W);
  const N = buildNature(S, { cells: S.n, seed: 'schnitt', f: W.f, sea: 0, params: W.climate }), top = W.f.height.reduce((a, h, c) => (h > W.f.height[a] ? c : a), 0);
  const P = slices(S, W, N, S.at(top), 3000), mid = P[P.length >> 1];
  expect(ROCK_COLORS.length).toBe(ROCK_NAMES.length); expect(ROCK_TEXTS.length).toBe(ROCK_NAMES.length);
  expect(P[0].x).toBe(0); expect(P.at(-1)!.x).toBe(3000); expect(mid.height).toBeGreaterThan(1000);
  // Unter Gebirgen ist die Kruste dicker, unter dem Ozean dünn
  expect(crustKm({ height: 5000, land: true })).toBeGreaterThan(60); expect(crustKm({ height: -4000, land: false })).toBe(7);
  expect(rockText(N, top).length).toBeGreaterThan(40); expect(rockText(N, W.f.height.findIndex((h) => h < 0))).toBe('');
  expect(karst(Rock.Kalk, 900)).toBe(true); expect(karst(Rock.Kalk, 200)).toBe(false); expect(karst(Rock.Granit, 900)).toBe(false);
  expect(rockShare(N.land.rock, [...N.land.rock.keys()]).reduce((a, x) => a + x.share, 0)).toBeLessThanOrEqual(1);
});
