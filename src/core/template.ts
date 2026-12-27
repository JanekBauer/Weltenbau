/** Eine eigene Karte als Vorlage: macht aus einem Bild Land, Meer und Höhen für eine neue Welt. */
import { clamp, toLonLat, type Vec3 } from './vec';

/** Höhen eines Bildes in Metern über dem Meer. `rough`: Das Bild kennt nur Land und Meer, die Berge würfelt die Welt dazu. */
export interface Template {
  w: number; h: number; v: Float32Array; rough: boolean;
  /** Breite des Bildes auf der Kugel in Grad und seine Mitte zwischen Süd- und Nordpol. Fehlt es, zeigt das Bild die ganze Welt. */
  part?: { wide: number; lat: number };
}
export interface Picture { w: number; h: number; /** RGBA, 8 Bit */ rgba: Uint8ClampedArray }
export type Reading =
  | { kind: 'farben'; /** Farbe des Meeres */ sea: [number, number, number]; /** wie weit eine Farbe abweichen darf, 0 bis 100 */ wide: number }
  | { kind: 'hoehen'; /** Helligkeit des Meeresspiegels, 0 bis 255 */ level: number; /** Meter der hellsten Stelle */ peak: number; /** Meter der dunkelsten Stelle */ deep: number };

const LAND = 300, WATER = -3000;
const grey = (p: Uint8ClampedArray, i: number) => 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
/** Farbabstand: Helligkeit zählt weniger als der Farbton, damit Verläufe und Tiefenlinien im Meer zusammenbleiben. */
export function colorGap(r: number, g: number, b: number, s: readonly number[]): number {
  const y = 0.3 * r + 0.59 * g + 0.11 * b, t = 0.3 * s[0] + 0.59 * s[1] + 0.11 * s[2];
  return Math.hypot((y - t) * 0.6, (r - y - s[0] + t) * 1.1, (b - y - s[2] + t) * 1.1) / 2.2;
}

/** Schätzt die Farbe des Meeres: die häufigste Farbe am Rand des Bildes. */
export function guessSea({ w, h, rgba }: Picture): [number, number, number] {
  const bins = new Map<number, [number, number, number, number]>();
  const add = (x: number, y: number) => {
    const i = (y * w + x) * 4; if (rgba[i + 3] < 128) return;
    const k = ((rgba[i] >> 5) << 6) | ((rgba[i + 1] >> 5) << 3) | (rgba[i + 2] >> 5), b = bins.get(k) ?? [0, 0, 0, 0];
    b[0]++; b[1] += rgba[i]; b[2] += rgba[i + 1]; b[3] += rgba[i + 2]; bins.set(k, b);
  };
  const m = Math.max(1, Math.round(Math.min(w, h) * 0.04));
  for (let x = 0; x < w; x++) for (let k = 0; k < m; k++) { add(x, k); add(x, h - 1 - k); }
  for (let y = 0; y < h; y++) for (let k = 0; k < m; k++) { add(k, y); add(w - 1 - k, y); }
  let best: [number, number, number, number] = [1, 70, 120, 160];
  for (const b of bins.values()) if (b[0] > best[0]) best = b;
  return [best[1] / best[0], best[2] / best[0], best[3] / best[0]].map(Math.round) as [number, number, number];
}
/** Sind fast alle Bildpunkte grau, ist es wohl eine Höhenkarte. */
export function looksGrey({ rgba }: Picture): boolean {
  let n = 0, odd = 0; const seen = new Set<number>();
  for (let i = 0; i < rgba.length; i += 4 * 7) { n++; seen.add(rgba[i]); if (Math.max(Math.abs(rgba[i] - rgba[i + 1]), Math.abs(rgba[i + 1] - rgba[i + 2])) > 10) odd++; }
  // Eine Umrisszeichnung aus wenigen Tönen ist keine Höhenkarte
  return odd < n * 0.02 && seen.size > 24;
}
/** Helligkeit, unter der etwa `share` der Bildpunkte liegen. Liegt dort ein flacher Meeresboden, gleich darüber. */
export function guessLevel({ rgba }: Picture, share = 0.7): number {
  const bins = new Uint32Array(256); let n = 0;
  for (let i = 0; i < rgba.length; i += 4) { bins[Math.round(grey(rgba, i))]++; n++; }
  // Viele Höhenkarten haben einen einfarbigen Meeresboden: Das ist dann das Meer
  for (let k = 0, sum = 0; k < 200; k++) { sum += bins[k]; if (bins[k] > n * 0.2) return k + 1; if (sum > n * 0.8) break; }
  for (let k = 0, sum = 0; k < 256; k++) { sum += bins[k]; if (sum >= n * share) return clamp(k, 1, 250); }
  return 128;
}

/** Liest das Bild. Durchsichtige Stellen sind Meer. */
export function readPicture(p: Picture, how: Reading, part?: Template['part']): Template {
  const { w, h, rgba } = p, n = w * h, v = new Float32Array(n);
  if (how.kind === 'hoehen') {
    const { level, peak, deep } = how;
    for (let i = 0; i < n; i++) {
      if (rgba[i * 4 + 3] < 128) { v[i] = deep; continue; }
      const y = grey(rgba, i * 4);
      v[i] = y >= level ? 1 + ((y - level) / Math.max(1, 255 - level)) * peak : deep * ((level - y) / Math.max(1, level)) - 20;
    }
    return { w, h, v, rough: false, part };
  }
  const sea = new Uint8Array(n);
  for (let i = 0; i < n; i++) sea[i] = rgba[i * 4 + 3] < 128 || colorGap(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2], how.sea) <= how.wide ? 1 : 0;
  tidy(sea, w, h, Math.max(4, Math.round(n * 0.00012)));
  for (let i = 0; i < n; i++) v[i] = sea[i] ? WATER : LAND;
  return { w, h, v, rough: true, part };
}
/** Schrift, Linien und Zeichen sollen kein Land und kein Meer werden: Dünnes und Kleines geht in der Umgebung auf. */
function tidy(sea: Uint8Array, w: number, h: number, small: number) {
  // Mehrheit im Feld von fünf mal fünf nimmt Linien weg, die ein bis zwei Bildpunkte breit sind
  const old = sea.slice(), reach = Math.min(w, h) >= 200 ? 2 : 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let k = 0, m = 0;
    for (let b = Math.max(0, y - reach); b <= Math.min(h - 1, y + reach); b++) for (let a = Math.max(0, x - reach); a <= Math.min(w - 1, x + reach); a++) { k += old[b * w + a]; m++; }
    sea[y * w + x] = k * 2 > m ? 1 : 0;
  }
  const done = new Uint8Array(w * h), stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (done[s]) continue;
    const kind = sea[s], list = [s]; done[s] = 1; stack.push(s);
    while (stack.length) {
      const c = stack.pop()!, x = c % w;
      for (const m of [x ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w]) if (m >= 0 && m < w * h && !done[m] && sea[m] === kind) { done[m] = 1; stack.push(m); list.push(m); }
    }
    if (list.length < small) for (const c of list) sea[c] = 1 - kind;
  }
}

/** Höhe des Bildes an einer Stelle der Kugel, weich zwischen den Bildpunkten. Außerhalb des Bildes ist Meer. */
export function sample(T: Template, d: Vec3): number {
  const [x, y] = place(T, d);
  if (y < 0 || y > 1 || (T.part && (x < 0 || x > 1))) return WATER;
  const fx = x * T.w - 0.5, fy = clamp(y * T.h - 0.5, 0, T.h - 1), x0 = Math.floor(fx), y0 = Math.min(T.h - 1, Math.floor(fy)), u = fx - x0, t = fy - y0, y1 = Math.min(T.h - 1, y0 + 1);
  const at = (a: number, b: number) => T.v[b * T.w + (T.part ? clamp(a, 0, T.w - 1) : (a + T.w) % T.w)];
  return (at(x0, y0) * (1 - u) + at(x0 + 1, y0) * u) * (1 - t) + (at(x0, y1) * (1 - u) + at(x0 + 1, y1) * u) * t;
}
/** Lage im Bild von 0 bis 1, von links und von oben */
export function place(T: Pick<Template, 'w' | 'h' | 'part'>, d: Vec3): [number, number] {
  const [lon, lat] = toLonLat(d);
  if (!T.part) return [lon / (2 * Math.PI) + 0.5, 0.5 - lat / Math.PI];
  const box = frame(T);
  return [lon / box.lon + 0.5, 0.5 - (lat - box.mid) / box.lat];
}
/** Länge, Breite und Mitte des Bildes auf der Kugel in Radiant. Ein Ausschnitt bleibt in seiner Mitte unverzerrt und zwischen den Polen. */
export function frame(T: Pick<Template, 'w' | 'h' | 'part'>): { lon: number; lat: number; mid: number } {
  if (!T.part) return { lon: 2 * Math.PI, lat: Math.PI, mid: 0 };
  const r = Math.PI / 180, cap = 170 * r, m0 = T.part.lat * r;
  let wide = T.part.wide * r, tall = (wide * T.h) / T.w;
  if (tall > cap) { wide *= cap / tall; tall = cap; }
  const mid = clamp(m0, -cap / 2 + tall / 2, cap / 2 - tall / 2);
  return { lon: Math.min(2 * Math.PI, wide / Math.max(0.3, Math.cos(mid))), lat: tall, mid };
}
