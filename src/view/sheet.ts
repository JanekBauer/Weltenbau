/** Maße und Spielraster für die Karte als großes Bild. */
import { toLonLat } from '../core/vec';
import type { Camera } from './camera';

export type Grid = 'keins' | 'quadrate' | 'sechsecke';
/** Was aufs Bild soll: `width` in Bildpunkten, `cell` ist die Breite eines Felds */
export interface Cut { part: 'welt' | 'ausschnitt'; width: number; grid: Grid; cell: number }
export interface Sheet { w: number; h: number; /** Bildpunkte je Radiant */ scale: number; lon: number; lat: number; /** Größe von Schrift und Linien */ zoom: number }

/** Maße des Bildes. Mit Raster gehen Breite und Höhe in ganzen Feldern auf. */
export function sheet(o: Cut, view: Camera, seam: number): Sheet {
  const whole = o.part === 'welt', wide = whole ? 2 * Math.PI : Math.min(2 * Math.PI, view.freeW / view.scale), high = whole ? Math.PI : Math.min(Math.PI, view.freeH / view.scale);
  const fit = (v: number) => (o.grid === 'keins' ? Math.round(v) : Math.max(1, Math.round(v / o.cell)) * o.cell);
  const w = fit(o.width), h = fit((o.width * high) / wide), scale = Math.max(w / wide, h / high), half = h / 2 / scale, at = whole ? null : view.toDir(view.cx, view.cy), [lon, lat] = at ? toLonLat(at) : [seam + Math.PI, 0];
  return { w, h, scale, lon, lat: Math.max(half - Math.PI / 2, Math.min(Math.PI / 2 - half, lat)), zoom: 1.4 * Math.sqrt(o.width / 2048) };
}
/** Linien des Rasters als Strecken. Sechsecke stehen auf der Spitze, `cell` ist ihre Breite. */
export function gridLines(kind: Grid, cell: number, w: number, hi: number): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  if (kind === 'quadrate') {
    for (let x = 0; x <= w; x += cell) out.push([x, 0, x, hi]);
    for (let y = 0; y <= hi; y += cell) out.push([0, y, w, y]);
  } else if (kind === 'sechsecke') {
    const side = cell / Math.sqrt(3), step = side * 1.5;
    for (let j = 0; j * step <= hi; j++) for (let i = -1; i * cell <= w; i++) {
      const x = i * cell + (j % 2 ? cell / 2 : 0), y = j * step;
      out.push([x, y + side / 2, x + cell / 2, y], [x + cell / 2, y, x + cell, y + side / 2], [x, y + side / 2, x, y + side * 1.5]);
    }
  }
  return out;
}
