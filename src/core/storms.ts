/**
 * Tropische Wirbelstürme. Sie entstehen über Wasser ab 26,5 °C, ziehen mit dem Passat nach Westen, biegen polwärts ab und treiben in der Westwindzone
 * nach Osten. Über Land und kaltem Wasser vergehen sie. Gerechnet werden viele Bahnen mit eigenen Würfeln, an der Welt ändert das nichts.
 * Maßstab ist die Erde: rund 86 im Jahr, 87 % entstehen zwischen 20° Nord und 20° Süd, fast keine nah am Äquator.
 */
import type { Climate } from './climate';
import { hashStr, mulberry32 } from './random';
import type { Sphere } from './sphere';
import { D2R, R2D, clamp, fromLonLat, smooth, toLonLat, type Vec3 } from './vec';

/** Eine Bahn, ein Punkt je zwölf Stunden. `wind` in km/h */
export interface Track { at: Vec3[]; wind: number[] }
export interface Storms {
  /** Stürme im Jahr auf der ganzen Welt */
  yearly: number;
  /** Wie viele Stürme im Jahr eine Zelle treffen, und der stärkste Wind dabei in km/h */
  hits: Float32Array; worst: Float32Array;
  tracks: Track[];
}
/** Ab dieser Stärke heißt ein Sturm Orkan, Hurrikan oder Taifun */
export const HURRICANE = 119;
/** So viele Bahnen werden gerechnet, und so breit ist die Spur der Zerstörung in km nach jeder Seite */
const RUNS = 1800, REACH = 170;
/** Stürme je Mio. km² gut geeigneten Meeres im Jahr, an der Erde geeicht */
const RATE = 3;

/** Wie gut sich ein Stück Meer für die Entstehung eignet, 0 bis 1 */
export function cradle(lat: number, water: number): number {
  const a = Math.abs(lat);
  return smooth(26, 28.3, water) * smooth(3.5, 10, a) * (1 - smooth(17, 27, a));
}
export function buildStorms(S: Sphere, H: ArrayLike<number>, sea: number, lake: ArrayLike<number>, k: Climate, seed: string): Storms {
  const { n, off, nb, pos } = S, r = mulberry32(hashStr(seed + '/wirbelstürme')), wet = (c: number) => H[c] <= sea && !lake[c], cell = 510.07 / n;
  /** Wärmster Monat, etwas gedämpft, denn die Saison dauert länger als er */
  const warm = (c: number) => k.sea[c] + 0.8 * k.swing[c];
  const sum = new Float64Array(n), hits = new Float32Array(n), worst = new Float32Array(n), last = new Int32Array(n).fill(-1), tracks: Track[] = [];
  let all = 0;
  for (let c = 0; c < n; c++) {
    if (wet(c)) { let open = 1; for (let q = off[c]; q < off[c + 1]; q++) if (!wet(nb[q])) open -= 0.12; all += cradle(Math.asin(clamp(pos[c * 3 + 1], -1, 1)) * R2D, warm(c)) * Math.max(0, open); }
    sum[c] = all;
  }
  const yearly = all * cell * RATE;
  if (yearly < 0.5) return { yearly: 0, hits, worst, tracks };
  for (let i = 0; i < RUNS; i++) {
    const want = r() * all; let a = 0, b = n - 1; while (a < b) { const m = (a + b) >> 1; if (sum[m] > want) b = m; else a = m + 1; }
    let [lon, lat] = toLonLat(S.at(a)); lon *= R2D; lat *= R2D;
    // Jeder Sturm hat eigene Luft um sich: mal zieht er geradeaus nach Westen, mal biegt er früh ab
    const turn = 25 + 7 * (r() - 0.5) + 6 * (r() - 0.5), climb = 0.7 + 0.9 * r(), top = 140 + 210 * r() ** 1.6;
    let wind = 65, wobble = 0; const t: Track = { at: [], wind: [] };
    for (let step = 0; step < 60; step++) {
      const at = fromLonLat(lon * D2R, lat * D2R), c = S.locate(...at), pole = Math.sign(lat) || 1, high = Math.abs(lat);
      t.at.push(at); t.wind.push(wind);
      const line = [c]; for (let e = 0, far = REACH; far > S.spacingKm * 0.8 && e < line.length; far -= S.spacingKm) for (const end = line.length; e < end; e++) for (let q = off[line[e]]; q < off[line[e] + 1]; q++) if (!line.includes(nb[q])) line.push(nb[q]);
      for (const m of line) { if (last[m] !== i) { last[m] = i; hits[m]++; } worst[m] = Math.max(worst[m], wind); }
      const heat = wet(c) ? warm(c) + clamp(k.current[c], -3, 1) * 0.5 : -99;
      if (heat < 0) wind *= 0.62; else if (heat > 26) wind += 0.24 * (top * smooth(25, 28.5, heat) + 20 - wind); else wind *= 0.95 - 0.016 * clamp(26 - heat, 0, 12);
      if (wind < 45 || high > 62) break;
      wobble = 0.8 * wobble + 0.5 * (r() - 0.5);
      const west = 1 - smooth(turn - 7, turn + 8, high), u = -5.5 * west + (4 + 0.35 * Math.max(0, high - turn)) * (1 - west), v = climb * (1.1 + 0.16 * high) + wobble * 3, km = 43.2;
      lon += (u * km) / (111.2 * Math.cos(lat * D2R)); lat += (pole * v * km) / 111.2;
    }
    if (t.at.length > 3) tracks.push(t);
  }
  for (let c = 0; c < n; c++) hits[c] *= yearly / RUNS;
  return { yearly, hits, worst, tracks };
}
