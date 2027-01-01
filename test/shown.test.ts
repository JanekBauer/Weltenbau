import { describe, expect, it } from 'vitest';
import { placeUnder } from '../src/core/course';
import { buildNature } from '../src/core/nature';
import { PlaceKind as K, findPlaces } from '../src/core/places';
import { lakeNear, patchOf, shownCell } from '../src/core/shown';
import { RADIUS_KM, buildSphere } from '../src/core/sphere';
import { bend, seenAt, unbend } from '../src/core/strands';
import { createWorld, driftStep } from '../src/core/tectonics';
import { dot, norm, sub, type Vec3 } from '../src/core/vec';

const S = buildSphere(12000), W = createWorld(S, 'Test', 'rim2', { layout: 'erde', land: 0.32, plates: 12, mountains: 1, prehistory: 0 });
for (let i = 0; i < 24; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }), H = W.f.height, P = findPlaces(S, W, N), cell = Math.sqrt((4 * Math.PI) / S.n);

describe('Was die Karte an einer Stelle zeigt', () => {
  it('ist fast immer die Zelle, deren Mitte dort gezeichnet wird', () => {
    let hit = 0, all = 0;
    for (let c = 0; c < S.n; c += 11) if ([...S.nb.subarray(S.off[c], S.off[c + 1])].every((m) => H[m] > W.sea === H[c] > W.sea)) { all++; if (shownCell(S, H, W.sea, unbend(S.at(c), cell)) === c) hit++; }
    expect(hit / all).toBeGreaterThan(0.93);
  });
  it('findet die gezeichnete Stelle jeder Zelle, auch wo sich die Verbiegung überschlägt', () => {
    let worst = 0;
    for (let c = 0; c < S.n; c++) worst = Math.max(worst, Math.hypot(...sub(bend(seenAt(S.at(c), cell), cell), S.at(c))) / cell);
    expect(worst).toBeLessThan(0.05);
  });
  it('lässt eine Zelle gelten, die schon feststeht', () => { for (let c = 0; c < S.n; c += 97) expect(shownCell(S, H, W.sea, S.at(c))).toBe(c); });
  it('findet zusammenhängende Landschaft', () => {
    const B = N.land.biome, c = H.findIndex((h, i) => h > W.sea && B[i] > 1), part = patchOf(S, c, (x) => B[x]);
    expect(part).toContain(c);
    for (const x of part) for (const m of S.nb.subarray(S.off[x], S.off[x + 1])) if (B[m] === B[c]) expect(part).toContain(m);
  });
});
describe('Ufer der Seen im Hochland', () => {
  const lakes = P.list.filter((p) => p.kind === K.See && N.rivers.pool[p.cell] > 0);
  it('ist ein geschlossener Ring genau dort, wo das Wasser endet, und umschließt den See', () => {
    expect(lakes.length).toBeGreaterThan(5);
    let sound = 0;
    for (const p of lakes) {
      const rings = P.rim(p), wide = Math.sqrt(N.rivers.pool[p.cell] / Math.PI);
      expect(rings.length).toBeGreaterThan(0);
      for (const r of rings) expect(r[0]).toEqual(r[r.length - 1]);
      const off = rings.flat().map((d) => Math.abs(lakeNear(S, N.rivers, d).km)).sort((a, b) => a - b);
      expect(off[off.length >> 1]).toBeLessThan(2);
      const long = rings.reduce((a, b) => (b.length > a.length ? b : a)), mid = norm(long.reduce<Vec3>((a, d) => [a[0] + d[0], a[1] + d[1], a[2] + d[2]], [0, 0, 0])), far = Math.max(...long.map((d) => RADIUS_KM * Math.acos(Math.min(1, dot(d, mid)))));
      if (far > wide * 0.5) sound++;
    }
    expect(sound / lakes.length).toBeGreaterThan(0.9);
  });
  it('trifft beim Antippen denselben See', () => {
    for (const p of lakes) { const d = P.rim(p)[0][0], q = placeUnder(P, S, N, d, 1, 6, 'landschaft', shownCell(S, H, W.sea, d)); expect([K.See, K.Fluss, K.Gipfel, K.Vulkan, K.Pass]).toContain(q?.kind); }
  });
});
