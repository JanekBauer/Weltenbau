import Delaunator from 'delaunator';
import { mulberry32 } from './random';
import type { Vec3 } from './vec';

export const RADIUS_KM = 6371;

/**
 * Netz aus etwa gleich großen Zellen auf einer Kugel.
 * Gleiche Zellenzahl ergibt immer dasselbe Netz, deshalb muss es nicht gespeichert werden.
 */
export interface Sphere {
  n: number;
  /** x, y, z je Zelle */
  pos: Float32Array;
  /** Nachbarn der Zelle c: nb[off[c]] bis nb[off[c + 1] − 1] */
  off: Int32Array;
  nb: Int32Array;
  /** Dreiecke zwischen je drei Zellmitten, von außen gesehen gegen den Uhrzeigersinn */
  tri: Uint32Array;
  /** mittlerer Abstand benachbarter Zellen in km */
  spacingKm: number;
  at(c: number): Vec3;
  /** nächstgelegene Zelle zu einer Richtung */
  locate(x: number, y: number, z: number): number;
}

const FACE = 128;

function faceIndex(x: number, y: number, z: number): number {
  const ax = Math.abs(x), ay = Math.abs(y), az = Math.abs(z);
  let f: number, u: number, v: number;
  if (ax >= ay && ax >= az) { f = x > 0 ? 0 : 1; u = y / ax; v = z / ax; }
  else if (ay >= az) { f = y > 0 ? 2 : 3; u = x / ay; v = z / ay; }
  else { f = z > 0 ? 4 : 5; u = x / az; v = y / az; }
  const i = Math.min(FACE - 1, ((u + 1) * 0.5 * FACE) | 0);
  const j = Math.min(FACE - 1, ((v + 1) * 0.5 * FACE) | 0);
  return (f * FACE + j) * FACE + i;
}

/** Nummeriert Zellen zeilenweise hin und her. Nachbarn liegen so im Speicher nah beieinander, Dateien werden kleiner. */
function sortInBands(pos: Float32Array, count: number) {
  const step = Math.sqrt((4 * Math.PI) / count), key = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const row = Math.floor(Math.acos(pos[i * 3 + 1]) / step), lon = Math.atan2(pos[i * 3], pos[i * 3 + 2]) / 7 + 0.5;
    key[i] = row + (row % 2 ? 1 - lon : lon);
  }
  const order = Array.from(key.keys()).sort((a, b) => key[a] - key[b]), old = pos.slice();
  order.forEach((o, i) => { for (let k = 0; k < 3; k++) pos[i * 3 + k] = old[o * 3 + k]; });
}

export function buildSphere(n: number): Sphere {
  const rand = mulberry32(n);
  const pos = new Float32Array(n * 3);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const jitter = 0.9 / Math.sqrt(n);
  // Spirale mit leichtem Versatz: gleichmäßig, aber ohne sichtbares Muster
  for (let i = 0; i < n - 1; i++) {
    const y0 = 1 - ((i + 0.5) / n) * 2;
    const r0 = Math.sqrt(1 - y0 * y0), a = golden * i;
    const x = Math.cos(a) * r0 + (rand() - 0.5) * jitter * 1.6;
    const y = y0 + (rand() - 0.5) * jitter * 1.6 * r0;
    const z = Math.sin(a) * r0 + (rand() - 0.5) * jitter * 1.6;
    const l = Math.hypot(x, y, z);
    pos[i * 3] = x / l; pos[i * 3 + 1] = y / l; pos[i * 3 + 2] = z / l;
  }
  sortInBands(pos, n - 1);
  pos[(n - 1) * 3 + 1] = -1; // letzte Zelle liegt genau auf dem Südpol …
  // … und ist das Zentrum der stereografischen Projektion. So wird aus der Kugel eine Ebene.
  const flat = new Float64Array((n - 1) * 2);
  for (let i = 0; i < n - 1; i++) {
    const d = 1 + pos[i * 3 + 1];
    flat[i * 2] = pos[i * 3] / d;
    flat[i * 2 + 1] = pos[i * 3 + 2] / d;
  }
  const d = new Delaunator(flat);
  const T = d.triangles, hull = d.hull;
  const tri = new Uint32Array(T.length + hull.length * 3);
  tri.set(T);
  for (let i = 0; i < hull.length; i++) {
    const o = T.length + i * 3;
    tri[o] = hull[i]; tri[o + 1] = hull[(i + 1) % hull.length]; tri[o + 2] = n - 1;
  }
  for (let t = 0; t < tri.length; t += 3) {
    const a = tri[t] * 3, b = tri[t + 1] * 3, c = tri[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const s = (uy * vz - uz * vy) * pos[a] + (uz * vx - ux * vz) * pos[a + 1] + (ux * vy - uy * vx) * pos[a + 2];
    if (s < 0) { const q = tri[t + 1]; tri[t + 1] = tri[t + 2]; tri[t + 2] = q; }
  }
  // Auf einer geschlossenen Fläche kommt jede Kante in jeder Richtung genau einmal vor.
  const off = new Int32Array(n + 1);
  for (let e = 0; e < tri.length; e++) off[tri[e] + 1]++;
  for (let i = 0; i < n; i++) off[i + 1] += off[i];
  const fill = off.slice(0, n), nb = new Int32Array(tri.length);
  for (let e = 0; e < tri.length; e++) nb[fill[tri[e]]++] = tri[e % 3 === 2 ? e - 2 : e + 1];

  const walk = (x: number, y: number, z: number, c: number): number => {
    let best = pos[c * 3] * x + pos[c * 3 + 1] * y + pos[c * 3 + 2] * z;
    for (;;) {
      let next = c;
      for (let q = off[c]; q < off[c + 1]; q++) {
        const m = nb[q], s = pos[m * 3] * x + pos[m * 3 + 1] * y + pos[m * 3 + 2] * z;
        if (s > best) { best = s; next = m; }
      }
      if (next === c) return c;
      c = next;
    }
  };
  const start = new Int32Array(6 * FACE * FACE);
  let last = 0;
  for (let f = 0; f < 6; f++) for (let j = 0; j < FACE; j++) for (let i = 0; i < FACE; i++) {
    const u = ((i + 0.5) / FACE) * 2 - 1, v = ((j + 0.5) / FACE) * 2 - 1, s = f % 2 === 0 ? 1 : -1;
    const p: Vec3 = f < 2 ? [s, u, v] : f < 4 ? [u, s, v] : [u, v, s];
    const l = Math.hypot(...p);
    if (i === 0 && j > 0) last = start[(f * FACE + j - 1) * FACE];
    last = walk(p[0] / l, p[1] / l, p[2] / l, last);
    start[(f * FACE + j) * FACE + i] = last;
  }
  return {
    n, pos, off, nb, tri,
    spacingKm: RADIUS_KM * Math.sqrt((4 * Math.PI) / n),
    at: (c) => [pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]],
    locate: (x, y, z) => walk(x, y, z, start[faceIndex(x, y, z)]),
  };
}
