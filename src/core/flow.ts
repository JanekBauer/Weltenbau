/**
 * Meeresströmungen nach Stommel (1948): Der Wind dreht das Wasser zu großen Wirbeln. Weil sich die Erde am Äquator schneller dreht als an den Polen,
 * drängen sich diese Wirbel an ihren Westrand. Darum sind Golfstrom und Kuroshio schmal und schnell, der Rückweg im Osten breit und träge.
 * Gerechnet wird eine Stromfunktion ψ mit R·∇²ψ + β·∂ψ/∂x = rot τ. Das Klima hat eine eigene, gröbere Näherung (`Climate.current`) und bleibt unberührt.
 */
import type { Climate } from './climate';
import type { Sphere } from './sphere';
import { clamp } from './vec';

export interface SeaFlow {
  /** Strömung nach Osten und Norden. 1 ist so schnell wie die schnellsten Ströme der Welt. */
  east: Float32Array; north: Float32Array;
  /** Drehsinn und Stärke der Wirbel */
  psi: Float32Array;
}

export function seaFlow(S: Sphere, H: ArrayLike<number>, sea: number, lake: ArrayLike<number>, k: Climate): SeaFlow {
  const { n, off, nb, pos } = S, h = S.spacingKm / 6371, east = new Float32Array(n), north = new Float32Array(n), psi = new Float32Array(n), wet: number[] = [];
  const de = new Float32Array(nb.length), dn = new Float32Array(nb.length), id = new Int32Array(n).fill(-1), masses: number[][] = [];
  for (let c = 0; c < n; c++) {
    const x = pos[c * 3], y = pos[c * 3 + 1], z = pos[c * 3 + 2], r = Math.hypot(x, z) || 1, ex = z / r, ez = -x / r;
    for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q] * 3, a = pos[m] - x, b = pos[m + 1] - y, d = pos[m + 2] - z; de[q] = a * ex + d * ez; dn[q] = r > 1e-6 ? (b - y * (a * x + b * y + d * z)) / r : 0; }
    if (H[c] <= sea && !lake[c]) wet.push(c);
  }
  const water = new Uint8Array(n);
  for (const c of wet) water[c] = 1;
  // Jede Landmasse hat ringsum denselben Wert. Er stellt sich so ein, dass Wasser auch um Kontinente kreisen kann, wie um die Antarktis.
  for (let s = 0; s < n; s++) if (!water[s] && id[s] < 0) { const p = [s]; id[s] = masses.length; for (let i = 0; i < p.length; i++) for (let q = off[p[i]]; q < off[p[i] + 1]; q++) { const m = nb[q]; if (!water[m] && id[m] < 0) { id[m] = masses.length; p.push(m); } } masses.push(p); }
  const main = masses.reduce((a, b, i) => (b.length > masses[a].length ? i : a), 0), shores = masses.map((p) => p.flatMap((c) => [...nb.subarray(off[c], off[c + 1])].filter((m) => water[m]))), level = new Float64Array(masses.length);
  // Reibung so stark, dass der schnelle Randstrom gerade noch breiter ist als eine Zelle
  const R = Math.max(1.25 * h, 0.03) * 1.6, force = new Float32Array(n), self = new Float32Array(n), pull = new Float32Array(nb.length);
  for (const c of wet) {
    const deg = off[c + 1] - off[c], s = 2 / (deg * h * h), beta = 2 * Math.sqrt(Math.max(0, 1 - pos[c * 3 + 1] ** 2));
    let curl = 0;
    for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; curl += s * ((k.north[m] - k.north[c]) * de[q] - (k.east[m] - k.east[c]) * dn[q]); const w = Math.max(0, s * (2 * R + beta * de[q])); pull[q] = w; self[c] += w; }
    force[c] = clamp(curl, -12, 12);
  }
  // Der Reihe nach von allen Seiten, etwas über das Ziel hinaus: So steht das Ergebnis nach wenigen Hundert Runden
  const rounds = Math.round(130 * Math.sqrt(150 / S.spacingKm));
  for (let i = 0; i < rounds; i++) {
    for (let j = 0; j < wet.length; j++) { const c = wet[i % 2 ? wet.length - 1 - j : j]; let v = -force[c]; for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; v += pull[q] * (water[m] ? psi[m] : level[id[m]]); } psi[c] += 1.35 * (v / self[c] - psi[c]); }
    if (i % 4 === 3) shores.forEach((l, m) => { if (m !== main && l.length) level[m] = l.reduce((a, c) => a + psi[c], 0) / l.length; });
  }
  const speed: number[] = [];
  for (const c of wet) {
    const s = 2 / ((off[c + 1] - off[c]) * h * h);
    let a = 0, b = 0;
    for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q], d = (water[m] ? psi[m] : level[id[m]]) - psi[c]; a += s * d * de[q]; b += s * d * dn[q]; }
    east[c] = -b; north[c] = a; speed.push(Math.hypot(a, b));
  }
  const top = speed.sort((a, b) => a - b)[Math.floor(speed.length * 0.985)] || 1;
  for (const c of wet) { const v = Math.hypot(east[c], north[c]) / top, cut = v > 1 ? 1 / v / top : 1 / top; east[c] *= cut; north[c] *= cut; }
  return { east, north, psi };
}
