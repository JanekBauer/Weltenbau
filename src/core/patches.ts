/** Beruhigt Karten aus Arten je Zelle (Gestein, Böden): glatte Ränder und keine Splitter. 0 = Meer und bleibt immer. */
import type { Sphere } from './sphere';

export type Keep = (c: number) => boolean;
/** Jede Zelle nimmt die Art an, die ringsum überwiegt. `keep` nennt Zellen, die ihre Art behalten und nicht mitzählen. */
export function calm(S: Sphere, kind: Uint8Array, rounds: number, keep: Keep): void {
  const { n, off, nb } = S, count = new Uint8Array(256);
  for (let k = 0; k < rounds; k++) {
    const raw = kind.slice();
    for (let c = 0; c < n; c++) {
      const g = raw[c];
      if (!g || keep(c)) continue;
      // Die eigene Art zählt mit, sonst lösen sich schmale Züge auf
      let best = g;
      count[g] = 2;
      for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q], x = raw[m]; if (x && !keep(m) && ++count[x] > count[best]) best = x; }
      count[g] = 0;
      for (let q = off[c]; q < off[c + 1]; q++) count[raw[nb[q]]] = 0;
      kind[c] = best;
    }
  }
}
/** Zusammenhängende Flecken einer Art: Nummer je Zelle (-1 im Meer) und Größe je Fleck in Zellen */
export function patchesOf(S: Sphere, kind: Uint8Array): { of: Int32Array; size: number[] } {
  const { n, off, nb } = S, of = new Int32Array(n).fill(-1), size: number[] = [], stack: number[] = [];
  for (let s = 0; s < n; s++) if (kind[s] && of[s] < 0) {
    const id = size.length;
    let k = 0;
    of[s] = id; stack.push(s);
    while (stack.length) { const c = stack.pop()!; k++; for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; if (of[m] < 0 && kind[m] === kind[s]) { of[m] = id; stack.push(m); } } }
    size.push(k);
  }
  return { of, size };
}
/** Flecken unter `km2` gehen in dem Nachbarn auf, mit dem sie die längste Grenze teilen, die kleinsten zuerst. Ganze Inseln bleiben. */
export function absorb(S: Sphere, kind: Uint8Array, km2: number, keep: Keep): void {
  const { n, off, nb } = S, least = km2 / (510.07e6 / n);
  for (let round = 0; round < 3; round++) {
    const { of, size } = patchesOf(S, kind), cells: number[][] = size.map(() => []), held = new Set<number>();
    for (let c = 0; c < n; c++) if (of[c] >= 0 && size[of[c]] < least) { if (keep(c)) held.add(of[c]); else cells[of[c]].push(c); }
    const small = size.map((_, i) => i).filter((i) => cells[i].length && !held.has(i)).sort((a, b) => size[a] - size[b]);
    let done = 0;
    for (const i of small) {
      const count = new Map<number, number>(), own = kind[cells[i][0]];
      for (const c of cells[i]) for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q], x = kind[m]; if (x && x !== own && !keep(m)) count.set(x, (count.get(x) ?? 0) + 1); }
      let best = 0;
      for (const [x, k] of count) if (!best || k > count.get(best)!) best = x;
      if (best) { for (const c of cells[i]) kind[c] = best; done++; }
    }
    if (!done) return;
  }
}
