/** Naturwunder: einzelne Orte, an denen Gestein, Wasser, Klima und Feuer etwas Seltenes schaffen. Folgt aus der Natur, wird nie gespeichert. */
import { Biome as B } from './land';
import type { Nature } from './nature';
import { Rock } from './rocks';
import type { Sphere } from './sphere';
import { dot } from './vec';
import { Cone, Volcano, coneOf } from './volcanoes';
import { Cause, type World } from './world';

export const WonderKind = { Wasserfall: 0, Schlucht: 1, Geysire: 2, Hoehle: 3, Tafelberg: 4, Salzebene: 5, Felsbogen: 6, Sandmeer: 7, Riesenbaeume: 8, Gletscher: 9, Basaltsaeulen: 10, Fossilien: 11 } as const;
/** `size`: Höhe oder Tiefe in m, bei Höhlen die Länge in km, bei Salzebenen die Fläche in km² */
export interface Wonder { kind: number; cell: number; size: number; /** Wasser in m³ je Sekunde, nur bei Wasserfällen */ flow: number }
/** Feste Zahl von 0 bis 1 je Zelle und Frage `k`, ohne die Würfel der Welt zu benutzen */
function dice(c: number, k = 0): number { let v = Math.imul(c + 1, 2654435769) ^ Math.imul(k + 1, 1597334677); v = Math.imul(v ^ (v >>> 15), 2246822519); v = Math.imul(v ^ (v >>> 13), 3266489917); return ((v ^ (v >>> 16)) >>> 0) / 2 ** 32; }
/** Höchstens so viele je Art */
const MOST = 5, APART = 900;

export function findWonders(S: Sphere, w: Pick<World, 'f' | 'sea'>, N: Nature): Wonder[] {
  const { height, cause, crust } = w.f, { rock, biome, volcano } = N.land, R = N.rivers, k = N.climate, { off, nb } = S, one = S.spacingKm ** 2 * 0.87;
  const h = (c: number) => height[c] - w.sea, step = (v: number, to: number) => Math.round(v / to) * to;
  const share = (c: number, f: (m: number) => boolean) => { let n = 0; for (let q = off[c]; q < off[c + 1]; q++) if (f(nb[q])) n++; return n / (off[c + 1] - off[c]); };
  const rough = (c: number) => { let hi = h(c), lo = hi; for (let q = off[c]; q < off[c + 1]; q++) { const v = Math.max(0, h(nb[q])); hi = Math.max(hi, v); lo = Math.min(lo, v); } return hi - lo; };
  const out: Wonder[] = [], taken = new Set<number>(), cos = Math.cos(APART / 6371);
  /** Die eindrucksvollsten Orte einer Art mit Abstand zueinander. Kein Ort trägt zwei Wunder. */
  const pick = (kind: number, score: (c: number) => number, size: (c: number, score: number) => number, flow = (_: number) => 0) => {
    const list: [number, number][] = [], got: number[] = [];
    for (let c = 0; c < S.n; c++) if (h(c) > 0 && !R.lake[c]) { const v = score(c); if (v > 0) list.push([v, c]); }
    list.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    // Mal ist eine Art häufig, mal selten
    const most = list.length ? 2 + Math.floor(dice(list[0][1], 20 + kind) * (MOST - 1)) : 0;
    for (const [v, c] of list) {
      if (got.length >= most) break;
      if (taken.has(c) || got.some((g) => dot(S.at(g), S.at(c)) > cos)) continue;
      got.push(c); taken.add(c); out.push({ kind, cell: c, size: size(c, v), flow: flow(c) });
    }
  };
  // Eine Salzebene ist im Raster der Flüsse eine Pfanne, sie zählt deshalb vor allen anderen
  const pan = new Uint8Array(S.n);
  for (let c = 0; c < S.n; c++) if (R.lake[c] === 3 && !pan[c]) {
    const part = [c]; pan[c] = 1;
    for (let i = 0; i < part.length; i++) for (let q = off[part[i]]; q < off[part[i] + 1]; q++) if (R.lake[nb[q]] === 3 && !pan[nb[q]]) { pan[nb[q]] = 1; part.push(nb[q]); }
    out.push({ kind: WonderKind.Salzebene, cell: part.reduce((a, b) => (height[b] < height[a] ? b : a)), size: step(Math.min(12000 - 3000 * dice(c, 2), part.length * one * (0.04 + 0.7 * dice(c, 1) ** 2)), 100), flow: 0 });
  }
  out.sort((a, b) => b.size - a.size || a.cell - b.cell).splice(MOST);
  for (const p of out) taken.add(p.cell);
  // Nur ein kleiner Teil des Gefälles fällt frei, der Rest sind Stromschnellen. Große Ströme fallen nie so tief wie Bäche:
  // Am Salto Ángel fließt wenig Wasser, an den Niagarafällen über 2.000 m³ je Sekunde.
  const drop = (c: number) => (R.to[c] >= 0 && !(R.lake[R.to[c]] === 3) ? Math.max(0, h(c) - Math.max(0, h(R.to[c]))) : 0);
  const fall = (c: number) => Math.min(drop(c) * 0.25, 940 * (120 / R.flow[c]) ** 0.9 * (0.35 + 0.65 * dice(c)));
  pick(WonderKind.Wasserfall, (c) => (R.flow[c] > 120 && k.sea[c] > -2 && drop(c) > 250 && rock[c] !== Rock.Locker && biome[c] !== B.Eis ? fall(c) * R.flow[c] ** 0.75 : 0), (c) => Math.max(20, step(fall(c), 5)), (c) => R.flow[c]);
  pick(WonderKind.Schlucht, (c) => (R.flow[c] > 220 && -R.carve[c] > 500 && biome[c] !== B.Eis ? -R.carve[c] * (k.rain[c] < 700 ? 1.4 : 1) : 0), (c) => step(-R.carve[c], 50));
  pick(WonderKind.Geysire, (c) => { if (volcano[c] || k.rain[c] < 450) return 0; let heat = 0; for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; if (volcano[m] === Volcano.Aktiv) heat += coneOf(w.f, m) === Cone.Caldera ? 3 : 1; } return heat && heat + dice(c); }, (c, v) => step(15 + 55 * dice(c, 7) * Math.min(1, v / 3), 5));
  pick(WonderKind.Hoehle, (c) => (rock[c] === Rock.Kalk && k.rain[c] > 650 && h(c) > 150 && biome[c] !== B.Eis ? share(c, (m) => rock[m] === Rock.Kalk) * Math.min(2, k.rain[c] / 1000) + 0.6 * dice(c) : 0), (c, v) => step(20 + 190 * v * dice(c, 3), 5));
  pick(WonderKind.Tafelberg, (c) => (rock[c] === Rock.Sandstein && (cause[c] === Cause.Kern || cause[c] === Cause.Hand) && h(c) > 450 && h(c) < 2600 && rough(c) > 120 && R.flow[c] < 220 && biome[c] !== B.Eis ? Math.min(900, rough(c)) + 400 * dice(c) : 0), (c) => Math.min(1000, step(200 + rough(c) * 0.6, 50)));
  pick(WonderKind.Sandmeer, (c) => (biome[c] === B.Wueste && k.rain[c] < 150 && k.sea[c] > 8 && rough(c) < 500 ? share(c, (m) => biome[m] === B.Wueste && h(m) > 0) + dice(c) - Math.min(0.9, k.rain[c] / 170) : 0), (c) => step(120 + 280 * dice(c, 5), 10));
  pick(WonderKind.Felsbogen, (c) => (rock[c] === Rock.Sandstein && k.rain[c] < 380 && h(c) > 300 && biome[c] !== B.Eis ? 1 + dice(c) : 0), (c) => step(20 + 70 * dice(c, 9), 5));
  pick(WonderKind.Riesenbaeume, (c) => { const winter = k.sea[c] - k.swing[c] - h(c) * 0.006; return (biome[c] === B.Mischwald || biome[c] === B.Laubwald || biome[c] === B.Nadelwald) && k.rain[c] > 1100 && winter > 0 && k.swing[c] < 9 ? k.rain[c] / 1000 + (share(c, (m) => h(m) <= 0) > 0 ? 0.6 : 0) : 0; }, (c) => step(75 + 40 * dice(c), 5));
  pick(WonderKind.Gletscher, (c) => (biome[c] === B.Eis || biome[c] === B.Fels ? (Math.abs(S.pos[c * 3 + 1]) < 0.9 && h(c) > 1500 && k.rain[c] > 400 && k.sea[c] - h(c) * 0.006 < -1 ? k.rain[c] / 1000 + h(c) / 3000 : 0) : 0), (c) => step(150 + 600 * dice(c, 2), 50));
  pick(WonderKind.Basaltsaeulen, (c) => (rock[c] === Rock.Vulkan && !volcano[c] && share(c, (m) => h(m) <= 0) > 0.15 ? 1 + dice(c) + (crust[c] ? 0.5 : 0) : 0), (c) => step(10 + 25 * dice(c, 4), 5));
  pick(WonderKind.Fossilien, (c) => ((rock[c] === Rock.Sandstein || rock[c] === Rock.Kalk) && k.rain[c] < 450 && h(c) > 120 && rough(c) > 100 && biome[c] !== B.Eis ? 1 + dice(c, 11) : 0), () => 0);
  return out;
}
