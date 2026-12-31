/** Plattenränder als Reihe von Punkten, damit die Karte zeigen kann, was dort geschieht. Folgt allein aus Lage und Bewegung der Platten. */
import { Rim } from './quakes';
import type { Sphere } from './sphere';
import { velocityAt } from './tectonics';
import { add, dot, norm, scale, sub, type Vec3 } from './vec';
import type { World } from './world';

export interface RimMark {
  at: Vec3; kind: number;
  /** Zeigt über den Rand hinweg. Beim Abtauchen von der sinkenden Platte zur oberen. */
  over: Vec3;
  /** Bewegung der Seite, auf die `over` zeigt, gegen die andere, in cm im Jahr */
  move: Vec3;
}
const flat = (v: Vec3, at: Vec3): Vec3 => norm(sub(v, scale(at, dot(v, at))));
export function rimMarks(S: Sphere, w: World): RimMark[] {
  const { plate, crust, age } = w.f, turn = new Map(w.plates.map((p) => [p.id, p.w])), old = new Map<number, [number, number]>(), raw: (RimMark & { a: number; b: number; c: number; up: number })[] = [], here = new Map<number, number[]>();
  for (let c = 0; c < S.n; c++) if (!crust[c]) { const e = old.get(plate[c]) ?? [0, 0]; e[0] += age[c]; e[1]++; old.set(plate[c], e); }
  const mean = (p: number) => { const e = old.get(p); return e ? e[0] / e[1] : 0; };
  for (let c = 0; c < S.n; c++) {
    const near = new Map<number, { at: Vec3; dir: Vec3; land: number; n: number }>(), p = S.at(c);
    // Jeder Rand zählt nur von der Platte mit der kleineren Nummer aus
    for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q], o = plate[m];
      if (o <= plate[c] || !turn.has(o) || !turn.has(plate[c])) continue;
      const e = near.get(o) ?? { at: [0, 0, 0] as Vec3, dir: [0, 0, 0] as Vec3, land: 0, n: 0 }, d = S.at(m);
      e.at = add(e.at, add(p, d)); e.dir = add(e.dir, norm(sub(d, p))); e.land += crust[m]; e.n++; near.set(o, e);
    }
    for (const [o, e] of near) {
      const at = norm(e.at), far = e.land / e.n > 0.5 ? 1 : 0, own = crust[c] ? 1 : 0;
      (here.get(c) ?? here.set(c, []).get(c)!).push(raw.length);
      // Kontinent schwimmt oben, von zwei Meeresböden der jüngere
      raw.push({ at, over: e.dir, move: velocityAt(sub(turn.get(o)!, turn.get(plate[c])!), at), kind: 0, a: plate[c], b: o, c, up: far !== own ? far - own : mean(o) <= mean(plate[c]) ? 1 : -1 });
    }
  }
  return raw.map((r) => {
    // Der Rand läuft in Zacken um die Zellen, seine Richtung ist das Mittel mit den Nachbarn
    let dir = norm(r.over), up = r.up;
    for (let q = S.off[r.c]; q < S.off[r.c + 1]; q++) for (const i of here.get(S.nb[q]) ?? []) { const o = raw[i]; if (o.a === r.a && o.b === r.b) { dir = add(dir, norm(o.over)); up += o.up; } }
    dir = flat(dir, r.at);
    const fast = Math.hypot(...r.move), part = dot(r.move, dir) / Math.max(1e-9, fast), both = crust[r.c] && [...S.nb.subarray(S.off[r.c], S.off[r.c + 1])].some((m) => plate[m] === r.b && crust[m]);
    const kind = fast < 0.3 ? Rim.Keiner : part < -0.4 ? (both ? Rim.Falten : Rim.Abtauchen) : part > 0.4 ? Rim.Reissen : Rim.Gleiten, flip = kind === Rim.Abtauchen && up < 0 ? -1 : 1;
    return { at: r.at, kind, over: scale(dir, flip), move: scale(r.move, flip) };
  });
}
/** Wählt Punkte aus, die mindestens `km` auseinanderliegen */
export function thin(list: RimMark[], km: number): RimMark[] {
  const near = Math.cos(km / 6371), step = km / 6371, grid = new Map<string, Vec3[]>(), out: RimMark[] = [], id = (v: number) => Math.floor(v / step);
  for (const r of list) {
    const [x, y, z] = r.at.map(id); let free = true;
    for (let a = -1; a < 2 && free; a++) for (let b = -1; b < 2 && free; b++) for (let c = -1; c < 2 && free; c++) if (grid.get(`${x + a},${y + b},${z + c}`)?.some((o) => dot(o, r.at) > near)) free = false;
    if (!free) continue;
    out.push(r); const k = `${x},${y},${z}`, g = grid.get(k); if (g) g.push(r.at); else grid.set(k, [r.at]);
  }
  return out;
}
let kept: { key: string; plate: unknown; list: RimMark[]; by: Map<number, RimMark[]> } | undefined;
/** Punkte im Abstand `km`, Pfeile doppelt so weit wie Zähne, gemerkt, bis sich Platten ändern */
export function rimsOf(S: Sphere, w: World, km: number): RimMark[] {
  const key = `${w.seed}/${w.t}/${w.cells}/${w.plates.map((p) => p.w.map((v) => v.toFixed(5)))}`;
  if (kept?.key !== key || kept.plate !== w.f.plate) kept = { key, plate: w.f.plate, list: rimMarks(S, w), by: new Map() };
  let got = kept.by.get(km);
  if (!got) { if (kept.by.size > 8) kept.by.clear(); const teeth = (r: RimMark) => r.kind === Rim.Abtauchen || r.kind === Rim.Falten; kept.by.set(km, (got = [...thin(kept.list.filter(teeth), km), ...thin(kept.list.filter((r) => r.kind && !teeth(r)), km * 2)])); }
  return got;
}
