/** Wanderungen der Tiere zwischen Sommer und Winter. Folgt aus Landschaft, Klima und Meer, wird nie gespeichert und braucht keinen Zufall der Simulation. */
import { LAPSE } from './climate';
import { Biome as B } from './land';
import type { Nature } from './nature';
import { Heap } from './rivers';
import type { Sphere } from './sphere';
import { add, dot, norm, type Vec3 } from './vec';
import type { World } from './world';

export const Mover = { Vogel: 0, Wal: 1, Herde: 2, Lachs: 3 } as const;
export interface Migration {
  id: number; kind: number;
  /** Welches Tier es ist, Stelle in `MOVERS` */ who: number;
  /** Vom Sommer zum Winter, bei Lachsen vom Meer zur Quelle */ at: Vec3[]; cells: number[];
  km: number; /** Halbkugel des Sommers, 1 = Norden */ north: 1 | -1;
}
const between = (a: Vec3, b: Vec3) => Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * 6371;

/** Günstigster Weg von `from` zu dem Ziel, das für seine Entfernung am besten passt */
function travel(S: Sphere, from: number, cost: (c: number) => number, good: (c: number, km: number) => number, most: number): number[] {
  const far = new Float64Array(S.n).fill(Infinity), back = new Int32Array(S.n).fill(-1), heap = new Heap(S.n * 8), done = new Uint8Array(S.n), start = S.at(from);
  far[from] = 0; heap.push(0, from);
  let best = -1, top = 0;
  while (heap.size) {
    const c = heap.pop();
    if (done[c]) continue;
    done[c] = 1;
    if (far[c] > most) break;
    const v = good(c, between(start, S.at(c)));
    if (v > 0) { const w = v / (1 + far[c] / most); if (w > top) { top = w; best = c; } }
    for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; if (done[m]) continue; const p = cost(m); if (p === Infinity) continue; const d = far[c] + p * between(S.at(c), S.at(m)); if (d < far[m]) { far[m] = d; back[m] = c; heap.push(d, m); } }
  }
  const path: number[] = [];
  for (let c = best; c >= 0; c = back[c]) path.push(c);
  return path.reverse();
}
/** Glättet die Zacken der Zellen, Anfang und Ende bleiben */
function smooth(S: Sphere, cells: number[]): Vec3[] {
  let at = cells.map((c) => S.at(c));
  for (let r = 0; r < 4; r++) at = at.map((p, i) => (i && i < at.length - 1 ? norm(add(add(at[i - 1], p), add(p, at[i + 1]))) : p));
  return at;
}
export function findMigrations(S: Sphere, w: Pick<World, 'f' | 'sea'>, N: Nature): Migration[] {
  const { height } = w.f, k = N.climate, { biome } = N.land, R = N.rivers, out: Migration[] = [], lat = (c: number) => Math.asin(S.pos[c * 3 + 1]) * 57.3;
  const land = (c: number) => height[c] > w.sea, mean = (c: number) => k.sea[c] - LAPSE * Math.max(0, height[c] - w.sea), warm = (c: number) => mean(c) + k.swing[c], cold = (c: number) => mean(c) - k.swing[c];
  /** Beste Ausgangsorte mit genug Abstand */
  const seeds = (score: (c: number) => number, apart: number, count: number) => {
    const list: [number, number][] = [], got: number[] = [];
    for (let c = 0; c < S.n; c++) { const v = score(c); if (v > 0) list.push([v, c]); }
    list.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (const [, c] of list) { if (got.length >= count) break; if (got.every((g) => between(S.at(g), S.at(c)) > apart)) got.push(c); }
    return got;
  };
  /** So viele Nachbarn im Umkreis gleichen sich, damit ein Ziel nicht an einer einzelnen Zelle hängt */
  const share = (c: number, f: (m: number) => boolean) => { let n = 0; for (let q = S.off[c]; q < S.off[c + 1]; q++) if (f(S.nb[q])) n++; return n / (S.off[c + 1] - S.off[c]); };
  const put = (kind: number, who: number, cells: number[], least: number, side = lat(cells[0]) >= 0 ? 1 : -1) => {
    if (cells.length < 4) return;
    const at = smooth(S, cells); let km = 0; for (let i = 1; i < at.length; i++) km += between(at[i - 1], at[i]);
    if (km >= least) out.push({ id: out.length, kind, who, at, cells, km, north: side as 1 | -1 });
  };
  // Zugvögel brüten im kurzen, hellen Sommer des Nordens oder Südens und überwintern, wo es warm bleibt. Über Meer, Eis und Hochgebirge fliegen sie ungern.
  const nest = (c: number) => land(c) && (biome[c] === B.Tundra || biome[c] === B.Nadelwald || biome[c] === B.Mischwald || biome[c] === B.Sumpf) && cold(c) < -4 && warm(c) > 5, rest = (c: number) => land(c) && cold(c) > 14 && (biome[c] === B.Savanne || biome[c] === B.Trockenwald || biome[c] === B.Sumpf || biome[c] === B.Grasland);
  const fly = (c: number) => (land(c) ? (height[c] - w.sea > 3500 ? 3 : biome[c] === B.Eis ? 2.5 : biome[c] === B.Wueste ? 1.3 : 1) : 2.1);
  seeds((c) => (nest(c) ? share(c, nest) + (biome[c] === B.Tundra ? 0.3 : 0) + (biome[c] === B.Sumpf ? 0.5 : 0) : 0), 3200, 6)
    .forEach((c, i) => put(Mover.Vogel, i % 3, travel(S, c, fly, (m, km) => (km > 2200 && rest(m) ? 0.5 + share(m, rest) + (biome[m] === B.Sumpf ? 0.4 : 0) : 0), 19000), 2200));
  // Wale fressen im Sommer in kalten, reichen Meeren und bekommen ihre Kälber im warmen, flachen Wasser vor Küsten
  const open = (c: number) => !land(c) && !R.lake[c];
  seeds((c) => { const l = Math.abs(lat(c)); return open(c) && l > 48 && l < 72 && k.sea[c] > -7 && k.sea[c] < 6 && share(c, open) === 1 ? N.fish[c] + 0.1 : 0; }, 4200, 5)
    .forEach((c, i) => put(Mover.Wal, i % 2, travel(S, c, (m) => (open(m) ? 1 : Infinity), (m, km) => (km > 2200 && k.sea[m] > 20 && k.sea[m] < 27.5 && w.sea - height[m] < 1800 && share(m, land) > 0.15 ? 1 : 0), 15000), 2200));
  // Herden ziehen dem frischen Gras nach: im Norden vor dem Schnee in den Wald, in der Savanne mit dem Regen
  const range = (set: number[], goal: (from: number, to: number) => number, apart: number, count: number, who: number) => {
    const at = (c: number) => land(c) && set.includes(biome[c]) && height[c] - w.sea < 3000;
    seeds((c) => (at(c) ? share(c, at) : 0), apart, count).forEach((c) => put(Mover.Herde, who, travel(S, c, (m) => (land(m) && biome[m] !== B.Eis ? (height[m] - w.sea > 3000 ? 4 : R.flow[m] > 5000 ? 1.8 : 1) : Infinity), (m, km) => (km > 260 && km < 800 ? goal(c, m) : 0), 1100), 260));
  };
  range([B.Tundra], (a, b) => (biome[b] === B.Nadelwald ? 1 + Math.max(0, mean(b) - mean(a)) * 0.1 : 0), 2600, 3, 0);
  range([B.Savanne], (a, b) => ([B.Savanne, B.Grasland, B.Trockenwald].includes(biome[b] as never) ? Math.abs(k.rain[b] - k.rain[a]) / 400 : 0), 2600, 3, 1);
  range([B.Steppe, B.Grasland], (a, b) => ([B.Steppe, B.Grasland].includes(biome[b] as never) ? Math.max(0, cold(b) - cold(a)) / 6 + Math.abs(k.rain[b] - k.rain[a]) / 900 : 0), 2600, 3, 2);
  // Lachse steigen aus kaltem Meer zu den Quellen auf, an denen sie geschlüpft sind
  const up = new Int32Array(S.n).fill(-1);
  for (const c of R.order) { const d = R.to[c]; if (d >= 0 && (up[d] < 0 || R.flow[c] > R.flow[up[d]])) up[d] = c; }
  const course = (sea: number, c: number) => { const l = [sea, c]; while (up[l[l.length - 1]] >= 0 && R.flow[up[l[l.length - 1]]] > 60 && l.length < 60 && l.length * S.spacingKm < 3200) l.push(up[l[l.length - 1]]); return l; };
  seeds((c) => { const d = R.to[c]; return land(c) && d >= 0 && open(d) && R.flow[c] > 350 && k.sea[d] > -3 && k.sea[d] < 11 ? Math.min(3000, R.flow[c]) : 0; }, 2400, 4)
    .forEach((c) => put(Mover.Lachs, 0, course(R.to[c], c), 250, lat(c) >= 0 ? 1 : -1));
  return out;
}
/** Wo die Tiere stehen: 0 = Sommer (Lachse: im Meer), 1 = Winter (Lachse: an der Quelle). `year` von 0 (Mitte Januar) bis 1. */
export function stage(m: Pick<Migration, 'north'>, year: number): number {
  const t = (((m.north > 0 ? year : year + 0.5) % 1) + 1) % 1, ease = (v: number) => { const x = Math.max(0, Math.min(1, v)); return x * x * (3 - 2 * x); };
  return t < 0.5 ? 1 - ease((t - 0.16) / 0.2) : ease((t - 0.62) / 0.24);
}
