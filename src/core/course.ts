/** Lauf eines Flusses: Höhe, Tiefe und Breite an jeder Stelle, gezählt ab der Mündung. Wird nie gespeichert. */
import type { Nature } from './nature';
import { PlaceKind, isMark, type Place, type Places } from './places';
import { RADIUS_KM, type Sphere } from './sphere';
import { dot, norm, type Vec3 } from './vec';
import type { World } from './world';

export interface Spot {
  /** Kilometer bis zur Mündung */ km: number;
  /** Höhe des Wassers über dem Meer in m */ up: number;
  /** Wasser in m³ je Sekunde */ flow: number;
  /** in m */ wide: number;
  /** in m */ deep: number;
  cell: number; at: Vec3;
}
/** Breite wächst mit der Wurzel der Wassermenge, die Tiefe etwas langsamer: Leopold und Maddock 1953, Exponenten rund 0,5 und 0,4. */
export const widthOf = (q: number) => 7.2 * q ** 0.5;
export const depthOf = (q: number) => 0.27 * q ** 0.39;

export type Course = Spot[];
/** Stützpunkte von der Quelle bis zur Mündung */
export function courseOf(S: Sphere, w: Pick<World, 'f' | 'sea'>, N: Nature, p: Place): Course {
  const { to, flow, carve } = N.rivers, H = w.f.height, end = to[p.cell], all = [...p.cells, ...(end >= 0 ? [end] : [])], out: Course = [];
  // Das Bett liegt tiefer als das Land ringsum, und Wasser fließt nie bergauf
  let low = Infinity, km = 0;
  all.forEach((c, i) => {
    low = Math.min(low, Math.max(0, H[c] + carve[c] - w.sea));
    const q = flow[i < p.cells.length ? c : p.cell], at = S.at(c);
    if (i) km += RADIUS_KM * Math.acos(Math.min(1, dot(out[i - 1].at, at)));
    out.push({ km, up: low, flow: q, wide: widthOf(q), deep: depthOf(q), cell: c, at });
  });
  for (const x of out) x.km = km - x.km;
  return out;
}
/** Stelle so viele Kilometer vor der Mündung */
export function spotAt(run: Course, km: number): Spot {
  let i = run.findIndex((x) => x.km <= km);
  if (i < 0) i = run.length - 1;
  if (!i) return run[0];
  const a = run[i - 1], b = run[i], t = Math.min(1, Math.max(0, (a.km - km) / (a.km - b.km || 1))), mix = (x: number, y: number) => x + (y - x) * t;
  return { km: mix(a.km, b.km), up: mix(a.up, b.up), flow: mix(a.flow, b.flow), wide: mix(a.wide, b.wide), deep: mix(a.deep, b.deep), cell: t < 0.5 ? a.cell : b.cell, at: norm([0, 1, 2].map((k) => mix(a.at[k], b.at[k])) as Vec3) };
}
/** Nächster Punkt der Linie `path` zu `d`: Abstand in km und Lage als Zahl zwischen den Stützpunkten */
export function nearLine(path: Vec3[], d: Vec3): { km: number; i: number } {
  let km = Infinity, at = 0;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i], x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], t = Math.max(0, Math.min(1, ((d[0] - a[0]) * x + (d[1] - a[1]) * y + (d[2] - a[2]) * z) / (x * x + y * y + z * z || 1)));
    const e = Math.hypot(a[0] + x * t - d[0], a[1] + y * t - d[1], a[2] + z * t - d[2]) * RADIUS_KM;
    if (e < km) { km = e; at = i - 1 + t; }
  }
  return { km, i: at };
}
/** Die gezeichneten Bögen laufen durch die Mitten zwischen den Zellen und schneiden die Ecken ab. */
const bent = new WeakMap<Place, Vec3[]>();
function drawn(p: Place): Vec3[] {
  let l = bent.get(p);
  if (!l) {
    const P = p.path, n = P.length - 1, m = (a: Vec3, b: Vec3, t = 0.5): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    l = [P[0]];
    for (let i = 1; i < n; i++) { const a = m(P[i - 1], P[i]), b = m(P[i], P[i + 1]); l.push(a, m(P[i], m(a, b)), b); }
    l.push(P[n]); bent.set(p, l);
  }
  return l;
}
/** Kilometer bis zur Mündung für die Stelle des Flusses, die `d` am nächsten liegt */
export function kmAt(run: Course, d: Vec3): number { const { i } = nearLine(run.map((x) => x.at), d), k = Math.min(run.length - 2, Math.floor(i)); return k < 0 ? 0 : run[k].km + (run[k + 1].km - run[k].km) * (i - k); }

/** So viele km steht das Zeichen eines Gipfels oder Passes für: hohe Berge sieht man schon von weiter weg */
export const signReach = (p: Place) => (p.kind === PlaceKind.Pass ? 70 : Math.min(260, 60 + p.width / 20));
/** Was zuerst gemeint ist, wenn eine Stelle zu mehreren Orten gehört. Ein Kontinent allein ist kein Ziel, dort zählt die Stelle selbst. */
const FIRST = [PlaceKind.Sumpf, PlaceKind.Gebirge, PlaceKind.Eis, PlaceKind.Wueste, PlaceKind.Wald, PlaceKind.Riff, PlaceKind.Meerenge, PlaceKind.Bucht, PlaceKind.Landenge, PlaceKind.Insel, PlaceKind.Hochebene, PlaceKind.Tundra, PlaceKind.Grasland, PlaceKind.Halbinsel, PlaceKind.Tiefebene, PlaceKind.Meer, PlaceKind.Ozean];
/**
 * Ort der Natur unter dem Finger. `kmPerPx` ist der Maßstab, `reach` die Treffweite in Bildpunkten.
 * Seen, Flüsse und Vulkane gelten überall, Flächen wie Gebirge und Meere nur mit `areas`.
 */
export function placeUnder(P: Places, S: Sphere, N: Nature, d: Vec3, kmPerPx: number, reach: number, areas: boolean): Place | null {
  const c = S.locate(...d), far = (a: Vec3) => RADIUS_KM * Math.acos(Math.max(-1, Math.min(1, dot(a, d)))), km = reach * kmPerPx;
  const hill = P.list.filter((p) => (p.kind === PlaceKind.Vulkan || (isMark(p.kind) && signReach(p) / kmPerPx > 26)) && far(p.at) < Math.min(km * 1.2, 60)).sort((a, b) => far(a.at) - far(b.at))[0];
  if (hill && areas) return hill;
  for (const x of [c, ...S.nb.subarray(S.off[c], S.off[c + 1])]) { const r = Math.sqrt(N.rivers.pool[x] / Math.PI); if (r > 0 && r / kmPerPx > 2 && far(S.at(x)) < Math.max(r * 1.15, Math.min(km, r * 2))) { const p = P.of(x).find((q) => q.kind === PlaceKind.See); if (p) return p; } }
  const here = P.of(c), lake = here.find((p) => p.kind === PlaceKind.See && p.cells.length > 0 && !N.rivers.pool[c]);
  if (lake) return lake;
  // Aus der Ferne lägen überall Flüsse unter dem Finger, darum zählen nur solche, die lang genug zu sehen sind
  let best: Place | null = null, gap = Math.min(km, S.spacingKm * 0.45);
  for (const p of P.list) if (p.kind === PlaceKind.Fluss && p.length / kmPerPx > 45) {
    if (far(p.at) > p.length + 300) continue;
    const e = nearLine(drawn(p), d).km;
    if (e > Math.min(km, S.spacingKm * 0.45)) continue;
    // An einer Mündung liegen beide unter dem Finger, dann ist der größere gemeint
    const same = best && Math.abs(e - gap) < km * 0.4;
    if (same ? p.area > best!.area : e < gap) { gap = e; best = p; }
  }
  if (best) return best;
  return areas ? here.filter((p) => FIRST.includes(p.kind as never)).sort((a, b) => FIRST.indexOf(a.kind as never) - FIRST.indexOf(b.kind as never))[0] ?? null : null;
}
