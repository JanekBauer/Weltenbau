/** Kleine Weltkarte für das Fenster „Neue Welt“. Gemalt wird aus denselben Feldern wie die große Karte, nur grob und als Rechteck. */
import { BIOME_COLORS, TINTS } from '../view/shaders';
import { LAPSE } from './climate';
import { heightAt } from './export';
import { BIOME_NAMES, Biome } from './land';
import type { Nature } from './nature';
import type { Sphere } from './sphere';
import type { Params, World, ClimateParams } from './world';

export const MINI_W = 420, MINI_H = 210;
/** So viel feiner ist das fertige Bild, damit man hineinzoomen kann */
export const FINE = 3;
export interface PreviewAsk { cells: number; seed: string; params: Params; climate: ClimateParams; sea: number }
export interface PreviewFacts { /** Anteil des Landes, 0 bis 1 */ land: number; continents: number; /** °C im Mittel über die ganze Welt, am Boden */ mean: number; /** häufigste Landschaft */ most: string; ice: number }
export interface PreviewReply { pixels: Uint8ClampedArray<ArrayBuffer>; /** Breite in Bildpunkten, die Höhe ist die Hälfte */ width: number; t: number; facts?: PreviewFacts }

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const STEPS = TINTS.map(([v, c]) => [v, rgb(c)] as const), WILD = BIOME_COLORS.map(rgb);
function tint(m: number): number[] {
  let i = 1; while (i < STEPS.length - 1 && STEPS[i][0] < m) i++;
  const [a, x] = STEPS[i - 1], [b, y] = STEPS[i], k = Math.max(0, Math.min(1, (m - a) / (b - a)));
  return x.map((v, j) => v + (y[j] - v) * k);
}
/** Längengrad, um den sich das Land sammelt. Er kommt in die Mitte, damit der Bildrand keinen Kontinent zerschneidet. */
export function landMiddle(S: Sphere, crust: ArrayLike<number>): number {
  let x = 0, z = 0;
  for (let c = 0; c < S.n; c++) if (crust[c]) { x += S.pos[c * 3]; z += S.pos[c * 3 + 2]; }
  return Math.atan2(x, z);
}
/** Zelle unter jedem Bildpunkt, `mid` ist der Längengrad der Bildmitte */
export function miniGrid(S: Sphere, mid = 0): Int32Array {
  const out = new Int32Array(MINI_W * MINI_H);
  for (let y = 0; y < MINI_H; y++) for (let x = 0; x < MINI_W; x++) {
    const lat = (0.5 - (y + 0.5) / MINI_H) * Math.PI, lon = mid + ((x + 0.5) / MINI_W - 0.5) * 2 * Math.PI, r = Math.cos(lat);
    out[y * MINI_W + x] = S.locate(r * Math.sin(lon), Math.sin(lat), r * Math.cos(lon));
  }
  return out;
}
/** Ohne `N` nur Höhen und Tiefen, mit `N` auch die Landschaft */
export function paintMini(grid: Int32Array, height: Float32Array, sea: number, N?: Nature): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(grid.length * 4), tone = new Map<number, number[]>();
  for (let i = 0; i < grid.length; i++) {
    const c = grid[i], h = height[c] - sea, land = h > 0, x = i % MINI_W;
    let t = tone.get(c);
    if (!t) { t = land && N ? WILD[N.land.biome[c]] ?? tint(h) : tint(land ? h : Math.min(-1, h)); tone.set(c, t); }
    // Licht von links oben, wie auf der Karte
    const west = height[grid[x ? i - 1 : i]], north = height[grid[i >= MINI_W ? i - MINI_W : i]], light = 1 + Math.max(-0.22, Math.min(0.22, (height[c] * 2 - west - north) / (land ? 5000 : 14000)));
    for (let k = 0; k < 3; k++) out[i * 4 + k] = t[k] * light;
    out[i * 4 + 3] = 255;
  }
  return out;
}
/** Das fertige Bild: Höhen verlaufen zwischen den Zellen, so bekommen Küsten und Berge glatte Formen statt Wabenrändern. */
export function paintFine(S: Sphere, w: World, N: Nature, mid = 0, W = MINI_W * FINE): Uint8ClampedArray<ArrayBuffer> {
  const H = W / 2, out = new Uint8ClampedArray(W * H * 4), at = (x: number, y: number): [number, number, number] => { const lat = (0.5 - (y + 0.5) / H) * Math.PI, lon = mid + ((x + 0.5) / W - 0.5) * 2 * Math.PI, r = Math.cos(lat); return [r * Math.sin(lon), Math.sin(lat), r * Math.cos(lon)]; };
  let above = new Float32Array(W);
  for (let y = 0; y < H; y++) {
    const row = new Float32Array(W);
    for (let x = 0; x < W; x++) row[x] = heightAt(S, w, at(x, y));
    for (let x = 0; x < W; x++) {
      const h = row[x], i = (y * W + x) * 4; let t: readonly number[];
      if (h > 0) {
        // Die Landschaft wechselt an einer leicht verwackelten Grenze. Ragt Wasser hinein, zählt das nächste Land.
        const c = S.locate(...at(x + ((x * 7 + y * 13) % 5) - 2, y + ((x * 11 + y * 5) % 5) - 2)); let b = N.land.biome[c];
        if (w.f.height[c] <= w.sea) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (w.f.height[S.nb[q]] > w.sea) { b = N.land.biome[S.nb[q]]; break; }
        t = WILD[b] ?? tint(h);
      } else t = tint(Math.min(-1, h));
      const west = row[x ? x - 1 : x], north = y ? above[x] : h, light = 1 + Math.max(-0.3, Math.min(0.3, ((h * 2 - west - north) * W) / MINI_W / (h > 0 ? 3200 : 12000)));
      for (let k = 0; k < 3; k++) out[i + k] = t[k] * light;
      out[i + 3] = 255;
    }
    above = row;
  }
  return out;
}
export function previewFacts(S: Sphere, w: World, N: Nature): PreviewFacts {
  const h = w.f.height, seen = new Uint8Array(S.n), wild = new Array<number>(BIOME_NAMES.length).fill(0);
  let land = 0, continents = 0, heat = 0;
  for (let c = 0; c < S.n; c++) {
    const up = h[c] - w.sea;
    heat += N.climate.sea[c] - Math.max(0, up) * LAPSE;
    if (up <= 0) continue;
    land++; wild[N.land.biome[c]]++;
    if (seen[c]) continue;
    // Grönland hat rund 0,4 % der Erdoberfläche, Australien 1,5 %
    const run = [c]; seen[c] = 1;
    for (let i = 0; i < run.length; i++) for (let q = S.off[run[i]]; q < S.off[run[i] + 1]; q++) { const n = S.nb[q]; if (!seen[n] && h[n] > w.sea) { seen[n] = 1; run.push(n); } }
    if (run.length > S.n * 0.013) continents++;
  }
  return { land: land / S.n, continents, mean: heat / S.n, most: land ? BIOME_NAMES[wild.indexOf(Math.max(...wild))] : '', ice: land ? wild[Biome.Eis] / land : 0 };
}
