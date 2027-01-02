import { expect, it } from 'vitest';
import { buildNature } from '../src/core/nature';
import { SOIL_NAMES, Soil, buildSoils } from '../src/core/soils';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { SOIL_COLORS, SOIL_TEXTS, climateTwin, dangers, dayLength, dayText, months } from '../src/ui/climatetexts';

const S = buildSphere(12000), W = createWorld(S, 'P', 'boden', { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 0 });
for (let i = 0; i < 30; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: 'boden', f: W.f, sea: W.sea, params: W.climate });

it('Jedes Land hat eine Bodenart, keine beherrscht die Welt', () => {
  const l = buildSoils(S, W, N), n = new Array(SOIL_NAMES.length).fill(0); let land = 0;
  expect(SOIL_COLORS.length).toBe(SOIL_NAMES.length); expect(SOIL_TEXTS.length).toBe(SOIL_NAMES.length);
  l.forEach((s, c) => { expect(s > 0).toBe(W.f.height[c] > W.sea); if (s) { n[s]++; land++; } });
  for (const x of n.slice(1)) expect(x / land).toBeLessThan(0.35);
  // Im Mittel aus 24 Welten 0,8 %, diese hier hat 0,3 %
  expect(n[Soil.Schwarzerde] / land).toBeGreaterThan(0.001); expect(n[Soil.Asche] / land).toBeLessThan(0.08); expect(n.filter((x) => x > 0).length).toBeGreaterThan(12);
});
it('Monate ergeben zusammen das Jahr und passen zur Halbkugel', () => {
  for (let c = 0; c < S.n; c += 50) if (W.f.height[c] > W.sea) for (const lat of [50, -50]) {
    const m = months(N.climate, W.f.height[c] - W.sea, lat, c);
    expect(m.r.reduce((a, b) => a + b, 0)).toBeCloseTo(N.climate.rain[c], 1); expect(m.t.indexOf(Math.max(...m.t)) > 3 && m.t.indexOf(Math.max(...m.t)) < 9).toBe(lat > 0);
  }
});
it('Vergleich, Tageslänge und Gefahren stimmen für bekannte Orte', () => {
  expect(climateTwin(10, 9.3, 580, 0.57)).toContain('Berlin'); expect(climateTwin(27.4, 1, 2350, 0.5)).toMatch(/Singapur|Manaus/); expect(climateTwin(60, 0, 9000, 0)).toBe('');
  // Berlin: 16 h 50 min und 7 h 40 min, geometrisch gerechnet etwas weniger
  expect(dayLength(52.5)[0]).toBeGreaterThan(16); expect(dayLength(52.5)[0]).toBeLessThan(17); expect(dayText(0)).toContain('gleich lang'); expect(dayText(-78)).toContain('nicht unter');
  let some = 0; for (let c = 0; c < S.n; c += 9) { const t = dangers(S, W, N, c); expect(!!t).toBe(W.f.height[c] > W.sea); if (t.startsWith('Gefahren')) some++; }
  expect(some).toBeGreaterThan(20);
});
