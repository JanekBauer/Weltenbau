import { expect, it } from 'vitest';
import { buildSphere } from '../src/core/sphere';
import { findShapes } from '../src/core/shapes';
import { outline } from '../src/core/places';

const S = buildSphere(20000);
/** Erdachtes Land aus Länge und Breite in Grad */
const world = (land: (lon: number, lat: number) => boolean) => {
  const H = Float32Array.from({ length: S.n }, (_, c) => (land((Math.atan2(S.pos[c * 3], S.pos[c * 3 + 2]) * 180) / Math.PI, (Math.asin(S.pos[c * 3 + 1]) * 180) / Math.PI) ? 500 : -500)), out: { kind: string; cell: number; cells: number[]; width: number }[] = [];
  const seen = new Uint8Array(S.n), parts: number[][] = [];
  for (let c = 0; c < S.n; c++) if (H[c] > 0 && !seen[c]) { const p = [c]; seen[c] = 1; for (let i = 0; i < p.length; i++) for (const m of S.nb.subarray(S.off[p[i]], S.off[p[i] + 1])) if (H[m] > 0 && !seen[m]) { seen[m] = 1; p.push(m); } parts.push(p); }
  findShapes(S, H, 0, new Uint8Array(S.n), parts.filter((p) => p.length < 20), (kind, cell, cells, width) => out.push({ kind, cell, cells, width }));
  return out;
};
const box = (x: number, y: number, a: number, b: number, c: number, d: number) => x > a && x < b && y > c && y < d;
const lonOf = (c: number) => (Math.atan2(S.pos[c * 3], S.pos[c * 3 + 2]) * 180) / Math.PI, latOf = (c: number) => (Math.asin(S.pos[c * 3 + 1]) * 180) / Math.PI;

it('Ein Zipfel ist eine Halbinsel, ein Einschnitt eine Bucht', () => {
  const l = world((x, y) => (box(x, y, -40, 0, -25, 25) && !box(x, y, -45, -20, -3, 3)) || box(x, y, -1, 18, -3, 3));
  const spit = l.filter((q) => q.kind === 'halbinsel'), bay = l.filter((q) => q.kind === 'bucht');
  expect(spit.length).toBe(1); expect(lonOf(spit[0].cell)).toBeGreaterThan(12);
  expect(bay.length).toBe(1); expect(lonOf(bay[0].cell)).toBeLessThan(-18); expect(lonOf(bay[0].cell)).toBeGreaterThan(-27);
  expect(l.some((q) => q.kind === 'enge' || q.kind === 'landenge')).toBe(false);
  // Die gestrichelte Grenze läuft nur dort, wo die Halbinsel am Land hängt
  const rim = outline(S, new Set(spit[0].cells), (_a, b) => box(lonOf(b), latOf(b), -40, 18, -25, 25) && (lonOf(b) < 0 || Math.abs(latOf(b)) < 3));
  expect(rim.length).toBe(1);
});
it('Zwischen zwei Ländern liegt eine Meerenge, eine schmale Brücke ist eine Landenge', () => {
  const gate = world((x, y) => box(x, y, -40, 40, -22, -1.6) || box(x, y, -40, 40, 1.6, 22)).filter((q) => q.kind === 'enge');
  expect(gate.length).toBeGreaterThan(0); expect(Math.abs(latOf(gate[0].cell))).toBeLessThan(1.7);
  const neck = world((x, y) => box(x, y, -40, -8, -20, 20) || box(x, y, 8, 40, -20, 20) || box(x, y, -9, 9, -1.2, 1.2)).filter((q) => q.kind === 'landenge');
  expect(neck.length).toBe(1); expect(Math.abs(lonOf(neck[0].cell))).toBeLessThan(10); expect(neck[0].width).toBeLessThan(450);
});
it('Viele kleine Inseln nebeneinander sind eine Gruppe', () => {
  const l = world((x, y) => [0, 4, 8, 12, 16].some((a) => Math.hypot(x - a, y - a / 3) < 1.3));
  expect(l.filter((q) => q.kind === 'inseln').map((q) => q.width)).toEqual([5]);
});
