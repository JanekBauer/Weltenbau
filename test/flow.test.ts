import { expect, it } from 'vitest';
import { buildClimate } from '../src/core/climate';
import { seaFlow } from '../src/core/flow';
import { buildSphere } from '../src/core/sphere';

const S = buildSphere(12000), D = 180 / Math.PI, lat = (c: number) => Math.asin(S.pos[c * 3 + 1]) * D, lon = (c: number) => Math.atan2(S.pos[c * 3], S.pos[c * 3 + 2]) * D;
/** Ein Ozean von 60° West bis 0° zwischen zwei Kontinenten, dazu ein freies Südmeer um eine Insel am Pol */
const H = Float32Array.from({ length: S.n }, (_, c) => (lat(c) < -72 || (lat(c) > -45 && !(lon(c) > -60 && lon(c) < 0)) ? 400 : -4000)), k = buildClimate(S, H, 0, { warm: 0, wet: 1 }), F = seaFlow(S, H, 0, new Uint8Array(S.n), k);
const mean = (v: Float32Array, a: number, b: number, s: number, n: number) => { let t = 0, m = 0; for (let c = 0; c < S.n; c++) if (H[c] < 0 && lon(c) > a && lon(c) < b && lat(c) > s && lat(c) < n) { t += v[c]; m++; } return t / m; };
it('Im Norden kreist das Wasser rechtsherum, am Westrand schmal und schnell', () => {
  const west = mean(F.north, -60, -54, 22, 36), rest = mean(F.north, -30, -5, 22, 36);
  expect(west).toBeGreaterThan(0.2); expect(rest).toBeLessThan(0); expect(west).toBeGreaterThan(3.5 * -rest);
});
it('Im Süden kreist es andersherum', () => { expect(mean(F.north, -60, -54, -36, -22)).toBeLessThan(-0.15); expect(mean(F.north, -30, -5, -36, -22)).toBeGreaterThan(0); });
it('Um das Land am Südpol läuft ein Strom nach Osten', () => { for (const a of [-180, -90, 0, 90]) expect(mean(F.east, a, a + 90, -60, -50)).toBeGreaterThan(0.05); });
it('An Land steht das Wasser still, nichts ist schneller als 1', () => { for (let c = 0; c < S.n; c++) { const v = Math.hypot(F.east[c], F.north[c]); expect(v).toBeLessThan(1.001); if (H[c] > 0) expect(v).toBe(0); } });
