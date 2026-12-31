import type { Nature } from '../nature';
import { Biome, Ore } from '../land';
import { RIVER } from '../rivers';
import type { Sphere } from '../sphere';
import { Volcano } from '../volcanoes';
import type { World } from '../world';
import { lie } from './sites';

/** Alles am Gelände, was die Geschichte braucht. Einmal je Welt berechnet. */
export interface Ground {
  S: Sphere;
  land: Int32Array;
  wet: Uint8Array;
  coast: Uint8Array;
  river: Uint8Array;
  biome: Uint8Array;
  fertile: Float32Array;
  ore: Uint8Array;
  height: Float32Array;
  /** Fischfang je Küstenzelle, im Durchschnitt aller Küsten 1 */
  fish: Float32Array;
  /** 1 = hier steht ein aktiver Vulkan */
  volcano: Uint8Array;
  /** Reisetage durch eine Zelle, auf dem Wasser mit gutem Schiff */
  days: Float32Array;
  /** Wasser in m³ je Sekunde */
  flow: Float32Array;
  /** Schutz der Küste, 0 = kein Hafen möglich, ab `HAVEN` von Natur aus gut */
  haven: Float32Array;
  /** Zusammenfluss, Mündung, See, Pass: `Trait` in sites.ts */
  trait: Uint8Array;
  /** km² je Zelle */
  area: number;
}

const HARD: number[] = [1, 1, 2.2, 1.4, 1.1, 1.9, 1, 1.1, 1.3, 1.4, 1.7, 1.8, 6, 3.4, 2.5, 1];

export function buildGround(S: Sphere, w: Pick<World, 'f' | 'sea'>, N: Pick<Nature, 'land' | 'rivers' | 'fish'>): Ground {
  const n = S.n, h = w.f.height, list: number[] = [], wet = new Uint8Array(n), coast = new Uint8Array(n), river = new Uint8Array(n), days = new Float32Array(n), volcano = new Uint8Array(n), fish = new Float32Array(n);
  let caught = 0, shores = 0;
  for (let c = 0; c < n; c++) if (N.land.biome[c] <= Biome.Meer) wet[c] = 1; else list.push(c);
  for (let c = 0; c < n; c++) {
    if (wet[c]) { days[c] = S.spacingKm / 110; continue; }
    let steep = 0;
    for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; if (wet[m]) { coast[c] = 1; fish[c] = Math.max(fish[c], N.fish[m]); } else steep = Math.max(steep, Math.abs(h[m] - h[c])); }
    if (coast[c]) { caught += fish[c]; shores++; }
    river[c] = N.rivers.flow[c] > RIVER ? 1 : 0;
    volcano[c] = +(N.land.volcano[c] === Volcano.Aktiv);
    days[c] = (S.spacingKm / 28) * HARD[N.land.biome[c]] * (1 + Math.min(2, steep / 1200)) * (river[c] ? 0.75 : 1);
  }
  for (const c of list) fish[c] *= shores / (caught || 1);
  const area = 510.07e6 / n;
  return { S, ...lie(S, wet, coast, h, w.sea, N.land, N.rivers, area), flow: N.rivers.flow, land: Int32Array.from(list), wet, coast, river, fish, volcano, biome: N.land.biome, fertile: N.land.fertile, ore: N.land.ore, height: h, days, area };
}

/** Fläche in km², auf der sich leben lässt. Danach richtet sich der Abstand der Städte. */
export const habitableOf = (G: Pick<Ground, 'land' | 'fertile' | 'area'>) => Math.max(1, G.land.reduce((a, c) => a + (G.fertile[c] > 0.12 ? G.area : 0), 0));
export const isOre = (o: number) => o >= Ore.Eisen;
export function km(S: Sphere, a: number, b: number): number {
  const p = S.pos, d = p[a * 3] * p[b * 3] + p[a * 3 + 1] * p[b * 3 + 1] + p[a * 3 + 2] * p[b * 3 + 2];
  return Math.acos(Math.min(1, Math.max(-1, d))) * 6371;
}

/** Warteschlange nach kleinstem Wert */
export class Heap {
  private k: number[] = []; private v: number[] = [];
  get size() { return this.k.length; }
  push(key: number, val: number) {
    const { k, v } = this;
    let i = k.length;
    k.push(key); v.push(val);
    while (i) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = val;
  }
  pop(): [number, number] {
    const { k, v } = this, top: [number, number] = [k[0], v[0]], key = k.pop()!, val = v.pop()!, n = k.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= key) break; k[i] = k[c]; v[i] = v[c]; i = c; }
      k[i] = key; v[i] = val;
    }
    return top;
  }
}
