import { expect, it } from 'vitest';
import { buildClimate } from '../src/core/climate';
import { buildSphere } from '../src/core/sphere';
import { HURRICANE, buildStorms, cradle } from '../src/core/storms';
import { HIT_STOPS, hitColor, wetColor } from '../src/ui/stormtexts';

const S = buildSphere(12000), D = 180 / Math.PI, lat = (c: number) => Math.asin(S.pos[c * 3 + 1]) * D, lon = (c: number) => Math.atan2(S.pos[c * 3], S.pos[c * 3 + 2]) * D;
/** Ein Ozean von 120° West bis 0°, sonst Land */
const H = Float32Array.from({ length: S.n }, (_, c) => (lon(c) > -120 && lon(c) < 0 && Math.abs(lat(c)) < 75 ? -4000 : 300)), none = new Uint8Array(S.n), k = buildClimate(S, H, 0, { warm: 0, wet: 1 }), Q = buildStorms(S, H, 0, none, k, 'orkan');

it('Stürme entstehen über warmem Meer, nie am Äquator', () => {
  expect(cradle(0, 30)).toBe(0); expect(cradle(14, 25)).toBe(0); expect(cradle(14, 29)).toBe(1); expect(cradle(40, 29)).toBe(0);
  expect(Q.yearly).toBeGreaterThan(20); expect(Q.yearly).toBeLessThan(250);
  for (const t of Q.tracks) expect(Math.abs(Math.asin(t.at[0][1]) * D)).toBeGreaterThan(3);
});
it('Sie ziehen erst nach Westen und dann polwärts', () => {
  let west = 0, pole = 0;
  for (const t of Q.tracks) { const l = (i: number) => Math.atan2(t.at[i][0], t.at[i][2]), a = Math.min(4, t.at.length - 1); if (l(a) < l(0)) west++; if (Math.abs(t.at[t.at.length - 1][1]) > Math.abs(t.at[0][1])) pole++; }
  expect(west / Q.tracks.length).toBeGreaterThan(0.9); expect(pole / Q.tracks.length).toBeGreaterThan(0.95);
});
it('Tief im Land trifft kein Sturm, viele werden zum Orkan', () => {
  for (let c = 0; c < S.n; c++) if (lon(c) > 60 && lon(c) < 170) expect(Q.hits[c]).toBe(0);
  const big = Q.tracks.filter((t) => Math.max(...t.wind) >= HURRICANE).length / Q.tracks.length;
  expect(big).toBeGreaterThan(0.35); expect(big).toBeLessThan(0.85);
});
it('Ein kaltes Weltmeer hat keine', () => { const cold = buildClimate(S, H, 0, { warm: -12, wet: 1 }); expect(buildStorms(S, H, 0, none, cold, 'orkan').yearly).toBe(0); });
it('Farben treffen ihre Stufen', () => { for (const [v, c] of HIT_STOPS) expect(hitColor(v)).toBe(parseInt(c.slice(1), 16)); expect(wetColor(0.9, 50)).toBe(wetColor(0.1, 50)); expect(wetColor(0.9, 900)).not.toBe(wetColor(0.1, 900)); });
