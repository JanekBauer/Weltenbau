import type { Climate } from './climate';
import { LAPSE } from './climate';
import type { Sphere } from './sphere';

export interface Rivers {
  /** Zelle, in die das Wasser abfließt; −1 im Meer */
  to: Int32Array;
  /** Wasser, das durch die Zelle fließt, in m³ je Sekunde */
  flow: Float32Array;
  /** So viele Meter haben Flüsse das Gelände eingetieft (negativ) oder aufgeschüttet */
  carve: Float32Array;
  /** Zellen von der Quelle zur Mündung sortiert */
  order: Int32Array;
}

/** Ab dieser Wassermenge gilt es als Fluss und wird gezeichnet, in m³ je Sekunde */
export const RIVER = 220;

/** Kleine Halde: gibt immer die niedrigste Zelle zurück */
class Heap {
  private k: Float64Array; private v: Int32Array; size = 0;
  constructor(n: number) { this.k = new Float64Array(n + 1); this.v = new Int32Array(n + 1); }
  push(key: number, val: number) {
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.k[p] <= key) break;
      this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p;
    }
    this.k[i] = key; this.v[i] = val;
  }
  pop(): number {
    const top = this.v[0], key = this.k[--this.size], val = this.v[this.size];
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= this.size) break;
      if (c + 1 < this.size && this.k[c + 1] < this.k[c]) c++;
      if (this.k[c] >= key) break;
      this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c;
    }
    this.k[i] = key; this.v[i] = val;
    return top;
  }
}

/** Zufall je Zelle, damit Flüsse in Ebenen nicht schnurgerade laufen */
const wobble = (c: number) => { let x = Math.imul(c + 1, 0x9e3779b1); x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; return (x >>> 0) / 4294967296; };

/**
 * Sucht jeder Landzelle ihren Abfluss, sammelt das Wasser und lässt es Täler graben.
 * Vom Meer aus wird immer die niedrigste erreichbare Zelle angeschlossen, so endet jeder Weg an einer Küste.
 */
export function buildRivers(S: Sphere, height: Float32Array, sea: number, k: Climate): Rivers {
  const { n, off, nb } = S, h = height.slice(), carve = new Float32Array(n), to = new Int32Array(n).fill(-1), flow = new Float32Array(n);
  const order = new Int32Array(n), area = S.spacingKm ** 2, runoff = new Float32Array(n);
  let count = 0;
  for (let c = 0; c < n; c++) if (height[c] > sea) {
    const p = k.rain[c], t = k.sea[c] - LAPSE * (height[c] - sea), l = Math.max(150, 300 + 25 * t + 0.05 * t ** 3);
    // Ein Teil des Regens verdunstet (nach Turc), der Rest fließt ab: mm im Jahr mal km² in m³ je Sekunde
    runoff[c] = Math.max(-0.12 * p, p - p / Math.sqrt(0.9 + (p / l) ** 2)) * area / 31557.6;
  }
  const route = () => {
    const heap = new Heap(n), seen = new Uint8Array(n);
    count = 0;
    for (let c = 0; c < n; c++) if (height[c] <= sea) {
      seen[c] = 1;
      for (let q = off[c]; q < off[c + 1]; q++) if (height[nb[q]] > sea) { heap.push(sea, c); break; }
    }
    const level = new Float32Array(n).fill(sea);
    while (heap.size) {
      const c = heap.pop();
      if (height[c] > sea) order[count++] = c;
      for (let q = off[c]; q < off[c + 1]; q++) {
        const m = nb[q];
        if (seen[m]) continue;
        seen[m] = 1;
        to[m] = c;
        level[m] = Math.max(level[c] + 0.1, h[m] + 50 * wobble(m));
        heap.push(level[m], m);
      }
    }
    flow.fill(0);
    for (let i = count - 1; i >= 0; i--) {
      const c = order[i];
      // In Trockengebieten versickert ein Teil des Flusses
      flow[c] = Math.max(0, flow[c] + runoff[c]) * (runoff[c] < 1 ? 0.97 : 1);
      if (to[c] >= 0) flow[to[c]] += flow[c];
    }
  };
  // Mehrmals abwechselnd: Wasser suchen, dann Täler eintiefen. Mehr Wasser und mehr Gefälle graben tiefer.
  for (let round = 0; round < 3; round++) {
    route();
    for (let i = 0; i < count; i++) {
      const c = order[i], d = to[c], base = Math.max(sea, height[d] <= sea ? sea : h[d]), cut = 0.045 * Math.sqrt(Math.min(flow[c], 20000) / 100);
      if (h[c] > base) h[c] = Math.max(sea + 3, (h[c] + cut * base) / (1 + cut));
    }
  }
  route();
  for (let c = 0; c < n; c++) carve[c] = height[c] > sea ? h[c] - height[c] : 0;
  return { to, flow, carve, order: order.slice(0, count).reverse() };
}

/** Folgt dem Wasser bis zum Meer. */
export function downstream(r: Rivers, c: number): number[] {
  const path = [c];
  while (r.to[c] >= 0) path.push((c = r.to[c]));
  return path;
}
