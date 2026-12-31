/** Flussgebiete: wohin der Regen jeder Landzelle fließt. Folgt aus den Flüssen, wird nie gespeichert. */
import type { Nature } from './nature';
import type { Sphere } from './sphere';
import type { World } from './world';

export interface Basin {
  /** Letzte Landzelle vor dem Meer, ohne Weg zum Meer der tiefste Punkt */ mouth: number;
  /** Meereszelle vor der Mündung, -1 ohne Weg zum Meer */ sea: number;
  /** Zahl der Zellen */ size: number;
  /** Wasser an der Mündung in m³ je Sekunde */ flow: number;
  /** Farbton 0 bis 4, Nachbarn haben verschiedene */ tone: number;
}
export interface Basins {
  /** Nummer des Gebiets je Zelle, -1 im Meer */ of: Int32Array;
  /** Das größte zuerst */ list: Basin[];
}
export const TONES = 5;

export function findBasins(S: Sphere, w: Pick<World, 'f' | 'sea'>, N: Nature): Basins {
  const { to, order, lake, flow } = N.rivers, H = w.f.height, { off, nb } = S, wet = (c: number) => H[c] <= w.sea && !lake[c], raw = new Int32Array(S.n).fill(-1), found: Basin[] = [];
  // Endsee und Salzpfanne bestehen aus mehreren Zellen, zusammen sind sie ein Ziel
  for (let c = 0; c < S.n; c++) if (raw[c] < 0 && !wet(c) && to[c] < 0) {
    const id = found.length, part = [c]; raw[c] = id;
    for (let i = 0; i < part.length; i++) for (let q = off[part[i]]; q < off[part[i] + 1]; q++) { const m = nb[q]; if (raw[m] < 0 && !wet(m) && to[m] < 0) { raw[m] = id; part.push(m); } }
    found.push({ mouth: part.reduce((a, b) => (H[b] < H[a] ? b : a)), sea: -1, size: 0, flow: part.reduce((a, b) => a + flow[b], 0), tone: 0 });
  }
  // Von der Mündung zur Quelle: Jede Zelle gehört dorthin, wohin die nächste gehört
  for (let i = order.length - 1; i >= 0; i--) {
    const c = order[i], d = to[c];
    if (raw[c] >= 0 || wet(c)) continue;
    if (d < 0) continue;
    if (wet(d)) { raw[c] = found.length; found.push({ mouth: c, sea: d, size: 0, flow: flow[c], tone: 0 }); } else raw[c] = raw[d];
  }
  for (let c = 0; c < S.n; c++) if (raw[c] >= 0) found[raw[c]].size++;
  const rank = found.map((_, i) => i).sort((a, b) => found[b].size - found[a].size || found[a].mouth - found[b].mouth), at = new Int32Array(found.length);
  rank.forEach((old, i) => { at[old] = i; });
  const of = raw.map((v) => (v < 0 ? -1 : at[v])), list = rank.map((i) => found[i]), near = list.map(() => new Set<number>());
  for (let c = 0; c < S.n; c++) if (of[c] >= 0) for (let q = off[c]; q < off[c + 1]; q++) { const o = of[nb[q]]; if (o >= 0 && o !== of[c]) near[of[c]].add(o); }
  list.forEach((b, i) => { const used = new Set([...near[i]].filter((o) => o < i).map((o) => list[o].tone)); for (let k = 0; k < TONES; k++) { const t = (i + k) % TONES; if (!used.has(t)) { b.tone = t; break; } } });
  return { of, list };
}
/** Weg des Wassers von hier bis zum Meer oder bis dorthin, wo es verdunstet, in km */
export function wayOut(S: Sphere, N: Nature, c: number): number {
  let km = 0;
  for (let d = N.rivers.to[c]; d >= 0; c = d, d = N.rivers.to[c]) { let s = 0; for (let k = 0; k < 3; k++) s += S.pos[c * 3 + k] * S.pos[d * 3 + k]; km += Math.acos(Math.min(1, s)) * 6371; }
  return km;
}
