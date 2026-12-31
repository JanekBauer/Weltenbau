import { expect, it } from 'vitest';
import { Rim, buildQuakes, strongest } from '../src/core/quakes';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { AGE_STOPS, RISK_STOPS, ageColor, riskColor } from '../src/ui/quaketexts';

const S = buildSphere(12000), W = createWorld(S, 'P', 'boden', { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 0 });
for (let i = 0; i < 30; i++) driftStep(S, W);

it('Beben gibt es vor allem an Plattenrändern, die stärksten beim Abtauchen', () => {
  const Q = buildQuakes(S, W), seen = new Set(Q.kind); let calm = 0, rim = 0, edge = 0, inner = 0, far = 0;
  for (const k of [Rim.Abtauchen, Rim.Gleiten, Rim.Reissen]) expect(seen.has(k)).toBe(true);
  for (let c = 0; c < S.n; c++) {
    expect(Q.risk[c]).toBeGreaterThanOrEqual(0); expect(Q.risk[c]).toBeLessThanOrEqual(1);
    if (Q.risk[c] < 0.12) calm++;
    if ([...S.nb.subarray(S.off[c], S.off[c + 1])].some((m) => W.f.plate[m] !== W.f.plate[c])) { rim += Q.risk[c]; edge++; } else { inner += Q.risk[c]; far++; }
    if (Q.kind[c]) expect(strongest(Q, c)).toBeLessThanOrEqual(Q.kind[c] === Rim.Abtauchen ? 9.4 : 8.5);
  }
  expect(calm / S.n).toBeGreaterThan(0.4); expect(rim / edge).toBeGreaterThan((3 * inner) / far);
});
it('Farbskalen treffen ihre Stufen', () => {
  for (const [v, c] of AGE_STOPS) expect(ageColor(v)).toBe(parseInt(c.slice(1), 16));
  for (const [v, c] of RISK_STOPS) expect(riskColor(v)).toBe(parseInt(c.slice(1), 16));
  expect(ageColor(400)).toBe(ageColor(180));
});
