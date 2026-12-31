/**
 * Gestein an der Oberfläche. Es folgt aus der Entstehung des Orts, dem Alter und dem Wasser und verändert selbst nichts.
 * Maßstab sind die Anteile der Erde (GLiM, Hartmann und Moosdorf 2012): 64 % Ablagerungen, davon ein Drittel Kalk, 13 % umgewandelte
 * Gesteine, 7 % Granit und Verwandte, 6 % Vulkangestein, der Rest Eis und Wasser.
 */
import { hashStr, makeNoise, mulberry32 } from './random';
import { RIVER, type Rivers } from './rivers';
import type { Climate } from './climate';
import type { Sphere } from './sphere';
import { Cause, type Fields } from './world';

/** Reihenfolge wie in `ROCK_NAMES`, 0 = Meer */
export const Rock = { Meer: 0, Locker: 1, Sandstein: 2, Kalk: 3, Schild: 4, Granit: 5, Schiefer: 6, Vulkan: 7, Salz: 8 } as const;
export const ROCK_NAMES = ['Meer', 'Sand, Kies und Ton', 'Sandstein und Schieferton', 'Kalkstein', 'Uralter Gneis und Granit', 'Granit', 'Schiefer und Marmor', 'Basalt und Lava', 'Salz und Gips'];

export function buildRocks(S: Sphere, f: Pick<Fields, 'height' | 'cause' | 'causeT' | 'crust'>, sea: number, seed: string, k: Climate, r: Rivers, volcano: Uint8Array): Uint8Array {
  const { n, off, nb, pos } = S, out = new Uint8Array(n), noise = makeNoise(mulberry32(hashStr(seed + '/gestein')));
  const at = (c: number, z: number, o: number) => noise(pos[c * 3] * z + o, pos[c * 3 + 1] * z - o, pos[c * 3 + 2] * z + 2 * o);
  let now = 0;
  for (const t of f.causeT) now = Math.max(now, t);
  for (let c = 0; c < n; c++) {
    const h = f.height[c] - sea;
    if (h <= 0) continue;
    const K = f.cause[c], old = now - f.causeT[c], big = at(c, 2.2, 0), mid = at(c, 7, 11), fine = at(c, 19, 5), dry = k.rain[c] < 300;
    let fire = volcano[c] > 0, wet = r.flow[c] >= RIVER, coast = false;
    for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; if (volcano[m] && fine > 0) fire = true; if (f.height[m] <= sea) coast = true; if (r.flow[m] >= RIVER * 6 && f.height[m] > sea) wet = true; }
    // Ablagerungen eines flachen Landes: Kalk aus warmen Meeren, Sandstein aus Flüssen und Dünen
    const layers = mid + 0.35 * fine > -0.08 ? Rock.Kalk : Rock.Sandstein;
    let g: number;
    if (r.lake[c] === 3 || ((K === Cause.Riss || K === Cause.Senke) && dry && fine > 0.1)) g = Rock.Salz;
    else if (fire || K === Cause.Hotspot || (!f.crust[c] && K !== Cause.Hand && (old < 60 || mid > 0))) g = Rock.Vulkan;
    else if (h < 420 && (wet || (coast && h < 160)) && fine + 0.5 * mid > -0.18) g = Rock.Locker;
    else if (K === Cause.Vulkanbogen || K === Cause.Inselbogen) g = old > 45 ? (mid > -0.15 ? Rock.Granit : layers) : mid > 0.3 ? Rock.Vulkan : mid > -0.12 ? Rock.Granit : layers;
    else if (K === Cause.Kollision) g = h > 1500 ? (mid > -0.28 ? Rock.Schiefer : Rock.Kalk) : mid > 0.22 ? Rock.Schiefer : mid < -0.36 ? Rock.Granit : fine > 0 ? Rock.Kalk : Rock.Sandstein;
    else if (K === Cause.Riss && mid > 0.25) g = Rock.Vulkan;
    // Nur ein Teil der alten Kerne liegt offen, sonst decken jüngere Schichten sie zu
    else if (K === Cause.Kern && big + 0.35 * mid > 0.24 && h > 120) g = Rock.Schild;
    else g = h < 200 && fine > 0.12 ? Rock.Locker : layers;
    out[c] = g;
  }
  // Gesteine liegen in Zügen und Becken. Was ganz allein liegt, gehört zum häufigsten Nachbarn.
  const raw = out.slice(), count = new Uint8Array(ROCK_NAMES.length);
  for (let c = 0; c < n; c++) {
    const g = raw[c];
    if (!g || g === Rock.Salz || volcano[c]) continue;
    count.fill(0);
    let best = g;
    for (let q = off[c]; q < off[c + 1]; q++) { const m = raw[nb[q]]; if (m && m !== Rock.Salz && ++count[m] > count[best]) best = m; }
    if (count[g] < 2) out[c] = best;
  }
  return out;
}

/** Kalk löst sich in Regenwasser: Dort gibt es Höhlen, Dolinen und Bäche, die im Boden verschwinden. */
export const karst = (rock: number, rain: number) => rock === Rock.Kalk && rain > 550;
/** Erdbebengefahr von 0 bis 3: Ränder, an denen sich Platten gerade jetzt bewegen, sind am gefährlichsten. */
export function quakes(S: Sphere, W: { t: number; f: Pick<Fields, 'cause' | 'causeT' | 'plate'> }, c: number): number {
  const edge = (m: number) => { const K = W.f.cause[m]; return W.t - W.f.causeT[m] <= 10 && (K === Cause.Kollision || K === Cause.Vulkanbogen || K === Cause.Inselbogen || K === Cause.Graben || K === Cause.Riss); };
  // Beben entstehen bis einige Hundert Kilometer hinter dem Rand
  let ring = [c], seen = new Set(ring);
  for (let d = 0; d * S.spacingKm < 450; d++) {
    const next: number[] = [];
    for (const m of ring) for (let q = S.off[m]; q < S.off[m + 1]; q++) { const o = S.nb[q]; if (W.f.plate[o] !== W.f.plate[m] && (edge(m) || edge(o))) return d * S.spacingKm < 170 ? 3 : 2; if (!seen.has(o)) { seen.add(o); next.push(o); } }
    ring = next;
  }
  return edge(c) ? 1 : 0;
}
