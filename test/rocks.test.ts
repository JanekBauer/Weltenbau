import { expect, it } from 'vitest';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { crustKm, rockShare, rockText, slices, ROCK_COLORS, ROCK_TEXTS } from '../src/ui/rocktexts';
import { ROCK_NAMES, Rock, karst, quakes } from '../src/core/rocks';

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
  expect(p(Rock.Vulkan)).toBeGreaterThan(0.03); expect(p(Rock.Vulkan)).toBeLessThan(0.13);
});
it('Texte und Querschnitt passen zum Ort', () => {
  const W = createWorld(S, 'P', 'schnitt', { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 0 }); for (let i = 0; i < 20; i++) driftStep(S, W);
  const N = buildNature(S, { cells: S.n, seed: 'schnitt', f: W.f, sea: 0, params: W.climate }), top = W.f.height.reduce((a, h, c) => (h > W.f.height[a] ? c : a), 0);
  const P = slices(S, W, N, S.at(top), 3000), mid = P[P.length >> 1];
  expect(ROCK_COLORS.length).toBe(ROCK_NAMES.length); expect(ROCK_TEXTS.length).toBe(ROCK_NAMES.length);
  expect(P[0].x).toBe(0); expect(P.at(-1)!.x).toBe(3000); expect(mid.height).toBeGreaterThan(1000);
  // Unter Gebirgen ist die Kruste dicker, unter dem Ozean dünn
  expect(crustKm({ height: 5000, land: true })).toBeGreaterThan(60); expect(crustKm({ height: -4000, land: false })).toBe(7);
  expect(rockText(S, W, N, top).length).toBeGreaterThan(40); expect(rockText(S, W, N, W.f.height.findIndex((h) => h < 0))).toBe('');
  expect(karst(Rock.Kalk, 900)).toBe(true); expect(karst(Rock.Kalk, 200)).toBe(false); expect(karst(Rock.Granit, 900)).toBe(false);
  expect(rockShare(N.land.rock, [...N.land.rock.keys()]).reduce((a, x) => a + x.share, 0)).toBeLessThanOrEqual(1);
  const danger = [0, 0, 0, 0]; for (let c = 0; c < S.n; c += 7) if (W.f.height[c] > 0) danger[quakes(S, W, c)]++;
  expect(danger[3]).toBeGreaterThan(0); expect(danger[0]).toBeGreaterThan(danger[3]);
});
