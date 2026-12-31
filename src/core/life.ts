/**
 * Tierreiche und Artenvielfalt. Die Tierwelt der Erde zerfällt in große Reiche, weil Ozeane, hohe Gebirge und Wüsten Tiere lange trennen (Wallace 1876,
 * Holt 2013). Hier entstehen solche Reiche aus der Karte. Sie erklären nur, was wo lebt, und verändern weder Boden noch Geschichte.
 */
import { Biome } from './land';
import type { Nature } from './nature';
import { RADIUS_KM, type Sphere } from './sphere';
import { norm, type Vec3 } from './vec';
import type { World } from './world';

/** Vorbilder auf der Erde. Jedes Tierreich folgt einem davon. */
export const Model = { Palaearktis: 0, Nearktis: 1, Afrotropis: 2, Orientalis: 3, Neotropis: 4, Australis: 5, Insel: 6, Antarktis: 7 } as const;
export interface Fauna {
  id: number;
  /** Zelle in der Mitte */
  cell: number;
  cells: number[];
  mid: Vec3;
  area: number;
  model: number;
  /** Weg über offenes Meer bis zum nächsten anderen Tierreich in km, 0 = über Land verbunden */
  apart: number;
  /** Nachbarn über Land und was dazwischen liegt */
  near: { id: number; wall: 'gebirge' | 'wueste' | 'weite' }[];
}
export interface Life {
  realms: Fauna[];
  /** Tierreich je Zelle, −1 im Meer */
  realm: Int16Array;
  /** Artenvielfalt an Land von 0 bis 1 */
  rich: Float32Array;
}
/** In einer Eiszeit lag das Meer 120 m tiefer. So weit konnten Tiere zu Fuß gehen. */
const DRY = 125;

export function buildLife(S: Sphere, W: Pick<World, 'sea' | 'f'>, N: Nature): Life {
  const { n, off, nb } = S, H = W.f.height, B = N.land.biome, one = (4 * Math.PI * RADIUS_KM ** 2) / n, step = S.spacingKm;
  const realm = new Int16Array(n).fill(-1), rich = new Float32Array(n), land = (c: number) => H[c] > W.sea, walk = (c: number) => H[c] > W.sea - DRY;
  // Landmassen der letzten Eiszeit
  const mass = new Int32Array(n).fill(-1), masses: number[][] = [];
  for (let s = 0; s < n; s++) if (walk(s) && mass[s] < 0) { const p = [s]; mass[s] = masses.length; for (let i = 0; i < p.length; i++) for (let q = off[p[i]]; q < off[p[i] + 1]; q++) { const m = nb[q]; if (mass[m] < 0 && walk(m)) { mass[m] = masses.length; p.push(m); } } masses.push(p); }
  // Berge und Wüsten kosten viel: Dort verlaufen später die Grenzen zwischen den Reichen
  const cost = (c: number) => { const h = H[c] - W.sea; return h > 2800 ? 6 : h > 1800 ? 3.2 : B[c] === Biome.Wueste ? 3 : B[c] === Biome.Eis ? 3 : h < 0 ? 1.6 : 1; };
  const travel = (from: number[][], inside: (c: number) => boolean, price: (c: number) => number) => {
    const d = new Float64Array(n).fill(Infinity), who = new Int16Array(n).fill(-1), bins: number[][] = [];
    const push = (c: number, v: number, k: number) => { d[c] = v; who[c] = k; (bins[Math.floor(v * 2)] ??= []).push(c); };
    from.forEach((l, k) => l.forEach((c) => push(c, 0, k)));
    for (let b = 0; b < bins.length; b++) for (let i = 0; i < (bins[b]?.length ?? 0); i++) { const c = bins[b][i]; if (Math.floor(d[c] * 2) !== b) continue; for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; if (!inside(m)) continue; const v = d[c] + (price(c) + price(m)) / 2; if (v < d[m] - 1e-9) push(m, v, who[c]); } }
    return { d, who };
  };
  const groups: number[][] = [], reach = 7500 / step;
  for (const p of masses) {
    const dry = p.filter(land);
    if (dry.length * one < 1.2e6) continue;
    const id = mass[p[0]], inside = (c: number) => mass[c] === id, seeds = [dry.reduce((a, b) => (S.pos[b * 3 + 1] > S.pos[a * 3 + 1] ? b : a))];
    // Immer der Ort, der am schwersten zu erreichen ist, wird Kern eines weiteren Reichs. Der erste Kern war nur ein Anfang.
    let way = travel([[seeds[0]]], inside, cost);
    seeds[0] = dry.reduce((a, b) => (way.d[b] > way.d[a] ? b : a));
    for (let k = 1; k < Math.ceil((dry.length * one) / 1.5e7); k++) { way = travel(seeds.map((s) => [s]), inside, cost); const far = dry.reduce((a, b) => (way.d[b] > way.d[a] ? b : a)); if (way.d[far] < reach) break; seeds.push(far); }
    // Kerne in die Mitte rücken, damit die Grenzen auf den Hindernissen liegen
    for (let turn = 0; turn < 2; turn++) { const mid = seeds.map((_, k) => { const own = dry.filter((c) => way.who[c] === k), m = [0, 1, 2].map((x) => own.reduce((a, c) => a + S.pos[c * 3 + x], 0)); return own.reduce((a, b) => (m[0] * S.pos[b * 3] + m[1] * S.pos[b * 3 + 1] + m[2] * S.pos[b * 3 + 2] > m[0] * S.pos[a * 3] + m[1] * S.pos[a * 3 + 1] + m[2] * S.pos[a * 3 + 2] ? b : a), own[0]); }); way = travel(mid.map((s) => [s]), inside, cost); }
    seeds.forEach((_, k) => { const own = dry.filter((c) => way.who[c] === k); if (own.length) groups.push(own); });
  }
  // Inseln gehören zum nächsten Reich, wenn der Weg übers Meer kurz ist. Weit draußen entsteht eine eigene Tierwelt.
  const big = travel(groups, () => true, () => 1), loose: number[][] = [];
  for (const p of masses) {
    const dry = p.filter(land);
    if (!dry.length || dry.length * one >= 1.2e6) continue;
    const gate = dry.reduce((a, b) => (big.d[b] < big.d[a] ? b : a));
    if (big.who[gate] >= 0 && big.d[gate] * step < 900) groups[big.who[gate]].push(...dry); else loose.push(dry);
  }
  // Ferne Inseln nahe beieinander teilen ihre Tierwelt
  const far: number[][] = [], close = (a: number, b: number) => S.pos[a * 3] * S.pos[b * 3] + S.pos[a * 3 + 1] * S.pos[b * 3 + 1] + S.pos[a * 3 + 2] * S.pos[b * 3 + 2] > Math.cos(1300 / RADIUS_KM);
  for (const p of loose.sort((a, b) => b.length - a.length)) { const home = far.find((g) => g.some((c) => close(c, p[0]))); if (home) home.push(...p); else far.push([...p]); }
  for (const g of far) { const c = g[0]; if (g.length * one < 40000 && big.who[c] >= 0) groups[big.who[c]].push(...g); else groups.push(g); }
  groups.sort((a, b) => b.length - a.length);
  groups.forEach((g, i) => { for (const c of g) realm[c] = i; });

  const realms: Fauna[] = groups.map((cells, id) => {
    const m = [0, 1, 2].map((x) => cells.reduce((a, c) => a + S.pos[c * 3 + x], 0)), near = (c: number) => m[0] * S.pos[c * 3] + m[1] * S.pos[c * 3 + 1] + m[2] * S.pos[c * 3 + 2];
    return { id, cells, cell: cells.reduce((a, b) => (near(b) > near(a) ? b : a)), mid: norm(m as Vec3), area: cells.length * one, model: 0, apart: 0, near: [] };
  });
  // Nachbarn über Land: Was steht an der Grenze?
  const lines = new Map<string, { a: number; b: number; high: number; dry: number; all: number }>();
  for (let c = 0; c < n; c++) if (realm[c] >= 0) for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; if (realm[m] > realm[c]) { const k = `${realm[c]}/${realm[m]}`, l = lines.get(k) ?? { a: realm[c], b: realm[m], high: 0, dry: 0, all: 0 }; l.all++; if (Math.max(H[c], H[m]) - W.sea > 1500) l.high++; if (B[c] === Biome.Wueste || B[m] === Biome.Wueste) l.dry++; lines.set(k, l); } }
  for (const l of lines.values()) { const wall = l.high > l.all * 0.4 ? 'gebirge' : l.dry > l.all * 0.4 ? 'wueste' : 'weite'; realms[l.a].near.push({ id: l.b, wall }); realms[l.b].near.push({ id: l.a, wall }); }
  for (const r of realms) if (!r.near.length && realms.length > 1) { const d = travel([r.cells], () => true, () => 1).d; let best = Infinity; for (let c = 0; c < n; c++) if (realm[c] >= 0 && realm[c] !== r.id) best = Math.min(best, d[c]); r.apart = best * step; }

  // Vorbilder: Jedes Reich nimmt das passendste, das noch frei ist, das größte Reich zuerst
  const used = new Array(8).fill(0);
  for (const r of realms) {
    const part = (...l: number[]) => r.cells.filter((c) => l.includes(B[c])).length / r.cells.length, cold = part(Biome.Nadelwald, Biome.Tundra, Biome.Mischwald, Biome.Eis), mild = part(Biome.Laubwald, Biome.Grasland, Biome.Mischwald), wet = part(Biome.Regenwald, Biome.Sumpf), dry = part(Biome.Savanne, Biome.Wueste, Biome.Steppe), ice = part(Biome.Eis, Biome.Tundra), alone = r.near.length ? 0 : Math.min(1, r.apart / 800);
    const fit = [1.1 * cold + mild + 0.2 - 0.6 * alone, cold + 1.1 * mild + 0.15 * dry, 1.1 * dry + 0.6 * wet + 0.1, 1.2 * wet + 0.8 * part(Biome.Trockenwald) + 0.15 - 0.4 * alone, 1.3 * wet + 0.3 * part(Biome.Savanne) + 0.1 + 0.2 * alone, 0.8 * alone + 0.7 * dry - 0.3 * cold, -9, ice > 0.8 && alone ? 9 : -9];
    if (r.area < 1.2e6) { fit.fill(-5); fit[Model.Insel] = 9; if (ice > 0.8) fit[Model.Antarktis] = 10; }
    const open = fit.map((v, k) => v - (k < Model.Insel ? 0.9 * used[k] : 0));
    r.model = open.indexOf(Math.max(...open)); used[r.model]++;
  }

  // Vielfalt: Wärme und Wasser zusammen erklären das meiste, Berge bringen viele Lebensräume auf engen Raum, kleine Inseln haben wenige Arten
  for (let c = 0; c < n; c++) if (realm[c] >= 0) {
    const h = Math.max(0, H[c] - W.sea), t = N.climate.sea[c] - 0.006 * h, warm = Math.min(1, Math.max(0, (t + 8) / 34)), water = Math.min(1, N.climate.rain[c] / 1900) ** 0.7;
    let lo = h, hi = h;
    for (let q = off[c]; q < off[c + 1]; q++) { const o = Math.max(0, H[nb[q]] - W.sea); lo = Math.min(lo, o); hi = Math.max(hi, o); }
    const size = realms[realm[c]].area, isle = size < 1.2e6 ? Math.max(0.35, (size / 1.2e6) ** 0.2) : 1;
    rich[c] = B[c] === Biome.Eis ? 0.01 : Math.min(1, (warm ** 1.4 * (0.12 + 0.88 * water)) * (1 + 0.35 * Math.min(1, (hi - lo) / 2000)) * isle);
  }
  return { realms, realm, rich };
}
