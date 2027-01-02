import { describe, expect, it } from 'vitest';
import { courseOf, kmAt, nearLine, placeUnder, spotAt } from '../src/core/course';
import { buildNature } from '../src/core/nature';
import { PlaceKind as K, findPlaces } from '../src/core/places';
import { RIVER, lakeBed } from '../src/core/rivers';
import { RADIUS_KM, buildSphere } from '../src/core/sphere';
import { STEPS, bend, strandsOf } from '../src/core/strands';
import { createWorld, driftStep } from '../src/core/tectonics';
import { dot, sub, type Vec3 } from '../src/core/vec';

const S = buildSphere(12000), W = createWorld(S, 'Test', 'orte', { layout: 'erde', land: 0.32, plates: 12, mountains: 1, prehistory: 0 });
for (let i = 0; i < 24; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }), H = W.f.height, R = N.rivers, L = strandsOf(S, H, W.sea, R), P = findPlaces(S, W, N), rivers = P.list.filter((p) => p.kind === K.Fluss);
const cell = Math.sqrt((4 * Math.PI) / S.n), gap = (a: Vec3, b: Vec3) => Math.acos(Math.min(1, dot(a, b))) / cell;

describe('Lauf der Flüsse', () => {
  it('hört nie mitten im Land auf', () => {
    for (const c of R.order) if (R.flow[c] >= RIVER && H[c] > W.sea) {
      const d = R.to[c];
      if (d < 0) expect(R.lake[c]).toBe(3); else if (H[d] > W.sea) expect(R.flow[d]).toBeGreaterThanOrEqual(RIVER);
    }
  });
  it('fließt nie bergauf, weder im Netz noch auf der gezeichneten Linie', () => {
    for (const c of R.order) { const d = R.to[c]; if (d >= 0 && R.flow[c] >= RIVER && H[c] > W.sea && H[d] > W.sea) expect(H[d] + R.carve[d]).toBeLessThanOrEqual(H[c] + R.carve[c] + 0.01); }
    for (const { level, line } of L) { expect(level.length).toBe(line.length); for (let i = 1; i < level.length; i++) expect(level[i]).toBeLessThanOrEqual(level[i - 1]); }
  });
  it('mündet in Seen, die man sieht, und verlässt sie ohne Lücke', () => {
    for (let c = 0; c < S.n; c++) if (R.lake[c] && H[c] <= W.sea) expect(lakeBed(S, H, W.sea, R, c)).toBeLessThanOrEqual(W.sea - 40);
    for (const { line, inlets } of L) for (const x of inlets) { expect(gap(x.line[x.line.length - 1], line[x.at])).toBeLessThan(0.01); expect(H[S.locate(...bend(x.line[0], cell))]).toBeLessThanOrEqual(W.sea); }
    const fed = R.order.filter((c) => H[c] <= W.sea && R.to[c] >= 0 && H[R.to[c]] > W.sea && R.flow[c] >= RIVER).length;
    expect(fed).toBeGreaterThan(0);
    expect(L.reduce((n, x) => n + x.inlets.length, 0)).toBeGreaterThanOrEqual(fed);
  });
  it('ist eine zusammenhängende Linie, die sich nicht zum Kreis schließt', () => {
    expect(L.length).toBeGreaterThan(50);
    for (const { line } of L) for (let i = 1; i < line.length; i++) {
      expect(gap(line[i], line[i - 1])).toBeLessThan(0.7);
      for (let j = i + STEPS * 2; j < Math.min(line.length, i + STEPS * 8); j++) expect(gap(line[i], line[j])).toBeGreaterThan(0.02);
    }
  });
  it('hat keine scharfen Knicke', () => {
    for (const { line } of L) for (let i = 1; i < line.length - 1; i++) {
      const u = sub(line[i], line[i - 1]), v = sub(line[i + 1], line[i]);
      expect(dot(u, v) / (Math.hypot(...u) * Math.hypot(...v))).toBeGreaterThan(0.8);
    }
  });
  it('liegt dort, wo die Karte sein Tal zeigt', () => {
    const off = L.flatMap(({ cells, line }) => cells.map((c, i) => gap(bend(line[i * STEPS], cell), S.at(c)))).sort((a, b) => a - b);
    expect(off[Math.floor(off.length * 0.95)]).toBeLessThan(0.45);
  });
  it('trifft als Nebenfluss genau auf den größeren Fluss', () => {
    const lines = L.map((x) => x.line), owner = new Map(L.flatMap((x, i) => x.cells.map((c) => [c, i] as const)));
    let met = 0;
    for (const { cells, line } of L) { const i = owner.get(R.to[cells[cells.length - 1]]); if (i === undefined) continue; met++; expect(nearLine(lines[i], line[line.length - 1]).km).toBeLessThan(1); }
    expect(met).toBeGreaterThan(10);
  });
  it('ist dieselbe Linie für Hervorhebung, Antippen und Höhenprofil', () => {
    for (const p of rivers.slice(0, 40)) {
      const run = courseOf(S, W, N, p), mid = p.path[p.path.length >> 1], at = spotAt(run, kmAt(run, mid)).at;
      expect(gap(at, mid) * cell * RADIUS_KM).toBeLessThan(5);
      expect(nearLine(L.find((x) => x.cells.includes(p.cell))!.line, mid).km).toBeLessThan(0.1);
    }
    const long = rivers.reduce((a, b) => (b.length > a.length ? b : a));
    expect(placeUnder(P, S, N, long.path[STEPS * 3], 1, 6, false, long.cells[3])?.kind).toBe(K.Fluss);
  });
});
