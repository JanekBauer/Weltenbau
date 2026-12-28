import type { Climate } from './climate';
import { LAPSE } from './climate';
import type { Sphere } from './sphere';

export interface Rivers {
  /** Zelle, in die das Wasser abfließt; −1 im Meer und dort, wo das Wasser nur noch verdunstet: in Endseen und Salzpfannen */
  to: Int32Array;
  /** Wasser, das durch die Zelle fließt, in m³ je Sekunde */
  flow: Float32Array;
  /** So viele Meter haben Flüsse das Gelände eingetieft (negativ) oder aufgeschüttet */
  carve: Float32Array;
  /** Zellen von der Quelle zur Mündung sortiert */
  order: Int32Array;
  /** 1 = See mit Abfluss, 2 = Endsee, dessen Wasser nur verdunstet, 3 = Salzpfanne an Land, in der Flüsse der Trockengebiete enden */
  lake: Uint8Array;
}

/** Abgeschlossene Wasserflächen unter diesem Anteil der Kugel sind Seen (0,4 % sind 2 Mio. km²), größere sind Meere */
const LAKE = 0.004;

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

/** Nummer des Sees je Zelle ab 1, 0 für Land und Meer. Die größte Wasserfläche ist immer Meer. */
function findLakes(S: Sphere, height: Float32Array, sea: number): Int32Array {
  const { n, off, nb } = S, id = new Int32Array(n), parts: number[][] = [];
  for (let c = 0; c < n; c++) if (height[c] <= sea && !id[c]) {
    const part = [c];
    parts.push(part);
    id[c] = parts.length;
    for (let i = 0; i < part.length; i++) for (let q = off[part[i]]; q < off[part[i] + 1]; q++) if (height[nb[q]] <= sea && !id[nb[q]]) { id[nb[q]] = parts.length; part.push(nb[q]); }
  }
  const most = parts.reduce((m, p) => Math.max(m, p.length), 0);
  for (const p of parts) if (p.length === most || p.length > LAKE * n) for (const c of p) id[c] = 0;
  return id;
}

/**
 * Sucht jeder Landzelle ihren Abfluss, sammelt das Wasser und lässt es Täler graben.
 * Vom Meer aus wird immer die niedrigste erreichbare Zelle angeschlossen, so endet jeder Weg an einer Küste.
 * Seen laufen an ihrer niedrigsten Stelle über, außer es verdunstet mehr, als hineinfließt.
 */
export function buildRivers(S: Sphere, height: Float32Array, sea: number, k: Climate): Rivers {
  const { n, off, nb } = S, h = height.slice(), carve = new Float32Array(n), to = new Int32Array(n).fill(-1), flow = new Float32Array(n);
  const order = new Int32Array(n), area = S.spacingKm ** 2, runoff = new Float32Array(n), id = findLakes(S, height, sea), lake = new Uint8Array(n);
  /** Verdunstung über Wasser abzüglich Regen, m³ je Sekunde und Zelle */
  const thirst = new Float32Array(n);
  let count = 0, pans: number[] = [];
  for (let c = 0; c < n; c++) if (height[c] > sea || id[c]) {
    const p = k.rain[c], t = k.sea[c] - LAPSE * Math.max(0, height[c] - sea), l = Math.max(150, 300 + 25 * t + 0.05 * t ** 3);
    // Ein Teil des Regens verdunstet (nach Turc), der Rest fließt ab: mm im Jahr mal km² in m³ je Sekunde.
    // Über offenem Wasser verdunstet, was die Wärme hergibt, das kann mehr sein als der Regen.
    thirst[c] = (l - p) * area / 31557.6;
    runoff[c] = (id[c] ? p - l : Math.max(-0.12 * p, p - p / Math.sqrt(0.9 + (p / l) ** 2))) * area / 31557.6;
  }
  const route = () => {
    const heap = new Heap(n), seen = new Uint8Array(n), level = new Float32Array(n).fill(sea);
    count = 0;
    lake.fill(0);
    for (const c of pans) { seen[c] = 1; to[c] = -1; lake[c] = 3; heap.push(level[c] = h[c], c); }
    for (let c = 0; c < n; c++) if (height[c] <= sea && !id[c]) {
      seen[c] = 1;
      for (let q = off[c]; q < off[c + 1]; q++) if (height[nb[q]] > sea) { heap.push(sea, c); break; }
    }
    while (heap.size) {
      const c = heap.pop();
      if (height[c] > sea || id[c]) order[count++] = c;
      for (let q = off[c]; q < off[c + 1]; q++) {
        const m = nb[q];
        if (seen[m]) continue;
        seen[m] = 1;
        to[m] = c;
        level[m] = Math.max(level[c] + 0.1, id[m] ? sea : h[m] + 50 * wobble(m));
        heap.push(level[m], m);
        // Ein See wird auf einmal erschlossen, so hat er genau einen Abfluss
        if (id[m]) for (let part = [m], i = 0; i < part.length; i++) for (let w = off[part[i]]; w < off[part[i] + 1]; w++) {
          const o = nb[w];
          if (seen[o] || id[o] !== id[m]) continue;
          seen[o] = 1; to[o] = part[i]; level[o] = level[part[i]] + 0.1; heap.push(level[o], o); part.push(o);
        }
      }
    }
    flow.fill(0);
    for (let i = count - 1; i >= 0; i--) {
      const c = order[i], d = to[c];
      if (id[c]) {
        flow[c] += runoff[c];
        lake[c] = 1;
        if (id[d] === id[c]) { flow[d] += flow[c]; continue; }
        // Hier läuft der See über, wenn genug Wasser da ist
        if (flow[c] < RIVER / 4) { to[c] = -1; lake[c] = 2; continue; }
      }
      // In Trockengebieten versickert ein Teil des Flusses
      else flow[c] = Math.max(0, flow[c] + runoff[c]) * (runoff[c] < 1 ? 0.97 : 1);
      if (d >= 0) flow[d] += flow[c];
    }
    for (let i = 0; i < count; i++) { const c = order[i]; if (id[c]) { if (to[c] >= 0 && id[to[c]] === id[c]) lake[c] = lake[to[c]]; flow[c] = Math.max(0, flow[c]); } }
    return level;
  };
  // Tiefe Senken in Trockengebieten laufen nie voll. Bekommt eine mehr Wasser, als dort verdunsten kann, ist sie keine.
  {
    const level = route(), low = (c: number) => { for (let q = off[c]; q < off[c + 1]; q++) if (h[nb[q]] < h[c]) return false; return true; };
    for (let c = 0; c < n; c++) if (height[c] > sea + 20 && !id[c] && thirst[c] > 0 && level[c] - h[c] > 220 && k.rain[c] < 420 && low(c)) pans.push(c);
    route();
    pans = pans.filter((c) => flow[c] < 9 * thirst[c]);
  }
  // Mehrmals abwechselnd: Wasser suchen, dann Täler eintiefen. Mehr Wasser und mehr Gefälle graben tiefer.
  for (let round = 0; round < 3; round++) {
    route();
    for (let i = 0; i < count; i++) {
      const c = order[i], d = to[c];
      if (id[c] || d < 0) continue;
      const base = Math.max(sea, height[d] <= sea ? sea : h[d]), cut = 0.045 * Math.sqrt(Math.min(flow[c], 20000) / 100);
      if (h[c] > base) h[c] = Math.max(sea + 12, (h[c] + cut * base) / (1 + cut));
    }
  }
  route();
  // Wo ein Fluss eine Senke oder einen See verlässt, hat er die Schwelle davor längst durchbrochen
  for (let i = count - 1; i >= 0; i--) {
    const c = order[i], d = to[c];
    if (flow[c] >= RIVER && d >= 0 && height[d] > sea) h[d] = Math.max(sea + 12, h[d] - 700, Math.min(h[d], id[c] ? sea + 12 : h[c]));
  }
  for (let c = 0; c < n; c++) carve[c] = height[c] > sea ? h[c] - height[c] : 0;
  return { to, flow, carve, order: order.slice(0, count).reverse(), lake };
}

/**
 * Ströme, die ihre Mündung mit Schlamm zuschütten: Zelle an der Küste und Größe des Deltas von 0 bis 1.
 * Dazu braucht es viel Wasser, flaches Land und ein flaches Meer davor. Wo die Flut zu stark ist, bleibt ein Trichter wie an Elbe und Themse.
 */
export function deltas(S: Sphere, height: Float32Array, sea: number, r: Rivers): Map<number, number> {
  const out = new Map<number, number>();
  for (const c of r.order) {
    const d = r.to[c];
    if (d < 0 || r.flow[c] < 1200 || height[c] <= sea || height[c] - sea > 350 || height[d] > sea || r.lake[d] || height[d] - sea < -500 || wobble(c) < 0.25) continue;
    // Nur an offener Küste ist Platz, in einer Bucht oder Meerenge nicht
    let shut = 0;
    for (let q = S.off[d]; q < S.off[d + 1]; q++) if (height[S.nb[q]] > sea) shut++;
    if (shut > 3) continue;
    out.set(c, Math.min(1, Math.log10(r.flow[c] / 1200) / 1.4 + 0.25));
  }
  return out;
}

/** Folgt dem Wasser durch alle Seen, bis zum Meer, in einen Endsee oder eine Salzpfanne. */
export function downstream(r: Rivers, c: number): number[] {
  const path = [c];
  while (r.to[c] >= 0) path.push((c = r.to[c]));
  return path;
}
