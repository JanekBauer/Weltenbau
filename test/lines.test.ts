import { expect, it } from 'vitest';
import { RADIUS_KM } from '../src/core/sphere';
import { add, norm, scale, type Vec3 } from '../src/core/vec';
import { LINES_GRID as G, LineTable } from '../src/view/lines';

it('findet an jeder Stelle eines Flusses alle Bögen, auch an Kanten des Würfels', () => {
  const T = new LineTable(), step = 11 / RADIUS_KM, lines: Vec3[][] = [];
  // Läufe quer über Kanten, Ecken und Pole und zwei, die spitz zusammenkommen
  for (const [p, q] of [[[1, 1, 0.1], [0, 1, 1]], [[1, 1, 1], [1, -1, 0]], [[0, 1, 0], [1, 0, 0]], [[-1, 0.2, -1], [0, 1, 0.1]], [[0.3, 0.2, -1], [1, 0, 0]], [[0.3, 0.2, -1], [1, 0.1, 0]]] as [Vec3, Vec3][])
    lines.push(Array.from({ length: 41 }, (_, i) => norm(add(norm(p), scale(q, (i - 20) * step)))));
  lines.forEach((l, i) => T.add(l, () => [i / 6, 1]));
  const t = T.build(), grid = t[0] * 4, lists = t[1] * 4;
  let k = 1;
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      const arc = k + 1 + i, p = norm(add(line[i], [2 / RADIUS_KM, -2 / RADIUS_KM, 1 / RADIUS_KM])), a = p.map(Math.abs), m = a[0] > a[1] && a[0] > a[2] ? 0 : a[1] > a[2] ? 1 : 2, face = m * 2 + (p[m] < 0 ? 1 : 0), u = p[(m + 1) % 3] / a[m], v = p[(m + 2) % 3] / a[m];
      const cell = (x: number) => Math.min(G - 1, Math.floor((x * 0.5 + 0.5) * G)), found: number[] = [];
      let at = t[grid + (face * G + cell(v)) * G + cell(u)];
      expect(at).toBeGreaterThan(0);
      for (; ; at++) { const x = t[lists + at]; found.push(Math.abs(x)); if (x < 0) break; }
      expect(found).toContain(arc);
      expect(found.length).toBeLessThan(40);
      expect(Math.fround(line[i][0])).toBe(t[arc * 4]);
    }
    k += line.length + 2;
  }
});
