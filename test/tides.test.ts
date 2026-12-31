import { expect, it } from 'vitest';
import type { Session } from '../src/app/session';
import { Coast, coastsOf } from '../src/core/coasts';
import { LUNA, cycle, distance, looks, makeMoons, moonEvent, moonsOf, neap, pull, readMoons, spring, tideOn } from '../src/core/moons';
import { buildNature } from '../src/core/nature';
import { decodeFile, encodeFile } from '../src/core/pack';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { CALM, buildTides, tidesOf } from '../src/core/tides';
import { moonText, tideSum } from '../src/ui/moons';
import { TIDE_STOPS, tideColor, tideText } from '../src/ui/tidetexts';

const S = buildSphere(20000), w = createWorld(S, 'K', 'kueste', { layout: 'erde', land: 0.32, plates: 15, mountains: 1, prehistory: 0 }), luna = { name: 'Mond', size: LUNA.size, days: LUNA.days };
for (let i = 0; i < 20; i++) driftStep(S, w);
const N = buildNature(S, { cells: S.n, seed: w.seed, f: w.f, sea: 0, params: w.climate }), bad = /undefined|NaN|Infinity|  /;

it('Unser Mond verhält sich wie unser Mond', () => {
  expect(pull(luna)).toBeCloseTo(1); expect(looks(luna)).toBeCloseTo(1); expect(distance(luna)).toBeCloseTo(LUNA.far);
  expect(cycle(luna, 365.24)).toBeCloseTo(29.53, 1); expect(spring([luna])).toBeCloseTo(1); expect(neap([luna])).toBeCloseTo(0.54 / 1.46, 1);
  // Springflut bei Neumond und Vollmond, Nippflut dazwischen
  expect(tideOn([luna], 0, 365.24)).toBeCloseTo(1); expect(tideOn([luna], 29.53 / 4, 365.24)).toBeLessThan(0.4); expect(tideOn([luna], 29.53 / 2, 365.24)).toBeCloseTo(1, 2);
});
it('Jede Welt hat Monde, dieselben bei gleichem Samenwort', () => {
  for (let i = 0; i < 200; i++) {
    const M = makeMoons(`s${i}`);
    expect(M).toEqual(makeMoons(`s${i}`)); expect(M.length).toBeGreaterThan(0); expect(new Set(M.map((m) => m.name)).size).toBe(M.length);
    expect(readMoons(M)).toEqual(M); expect(spring(M)).toBeGreaterThan(0.6); expect(spring(M)).toBeLessThan(1.9);
    expect(`${M.map((m) => moonText(m, 360))}${tideSum(M, 360)}`).not.toMatch(bad);
  }
});
it('Angaben aus Dateien werden geprüft, eine leere Liste bleibt leer', () => {
  expect(readMoons(undefined)).toBeUndefined(); expect(readMoons([])).toEqual([]); expect(moonsOf({ seed: 'x', moons: [] })).toEqual([]);
  expect(readMoons([null, { size: 1e9, days: 'x' }])).toEqual([{ name: '1. Mond', size: 8000, days: 27.3 }]);
  expect(tideSum([], 365)).toContain('Ohne Mond');
});
it('Voll- und Neumond wechseln sich ab', () => {
  const seen = Array.from({ length: 295 }, (_, d) => moonEvent(luna, 0, d, 365)).filter((x) => x >= 0);
  expect(seen.length).toBeGreaterThanOrEqual(19); for (let i = 1; i < seen.length; i++) expect(seen[i]).not.toBe(seen[i - 1]);
});
it('Im Ozean ist die Flut niedrig, auf dem Schelf höher, in Binnenmeeren fast null', () => {
  const T = buildTides(S, w.f.height, 0, N.rivers.lake), deep: number[] = [], shelf: number[] = [];
  for (let c = 0; c < S.n; c++) { if (w.f.height[c] > 0 || N.rivers.lake[c]) expect(T[c]).toBe(0); else { expect(T[c]).toBeGreaterThanOrEqual(CALM - 1e-6); expect(T[c]).toBeLessThanOrEqual(15); if (w.f.height[c] < -3000) deep.push(T[c]); else if (w.f.height[c] > -150 && T[c] > CALM * 1.01) shelf.push(T[c]); } }
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  expect(mean(deep)).toBeLessThan(1.4); expect(mean(shelf)).toBeGreaterThan(mean(deep) * 1.5);
});
it('Ohne Mond gibt es weniger Watt, und die Texte bleiben heil', () => {
  const watt = (moons: typeof luna[]) => coastsOf(S, { ...w, moons }, N).reduce((a, k) => a + (k === Coast.Watt ? 1 : 0), 0);
  expect(watt([luna])).toBeGreaterThan(watt([])); expect(tidesOf(S, { ...w, moons: [] }, N)).toBe(tidesOf(S, { ...w, moons: [] }, N));
  for (const moons of [[luna], [], [{ ...luna, size: 8000 }]]) { const s = { sphere: S, world: { ...w, moons }, nature: N } as unknown as Session; let n = 0; for (let c = 0; c < S.n; c += 3) { const t = tideText(s, c); if (t.length) n++; expect(t.join('|')).not.toMatch(bad); } expect(n).toBeGreaterThan(1000); }
});
it('Die Farbe springt nirgends und trifft in der Mitte einer Stufe die der Legende', () => {
  const far = (a: number, b: number) => Math.max(...[16, 8, 0].map((s) => Math.abs(((a >> s) & 255) - ((b >> s) & 255))));
  for (let v = 0.02; v < 20; v *= 1.01) expect(far(tideColor(v), tideColor(v * 1.01))).toBeLessThan(12);
  for (const [v, i] of [[0.2, 0], [0.7, 1], [1.35, 2], [2.7, 3], [5.5, 4], [12, 5]]) expect(tideColor(v)).toBe(parseInt(TIDE_STOPS[i][1].slice(1), 16));
});
it('Eigene Monde stehen in der Weltdatei', async () => {
  const own = { ...w, moons: [{ name: 'Selm', size: 1200, days: 9.5 }] }, back = await decodeFile(await encodeFile(own, []));
  expect(back.world.moons).toEqual(own.moons); expect((await decodeFile(await encodeFile(w, []))).world.moons).toBeUndefined();
});
