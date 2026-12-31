/** Farberklärung als Streifen unter einem gesicherten Kartenbild. Quelle ist dieselbe Legende, die links im Bereich steht. */
import type { Age } from '../core/history/types';
import type { MapStyle } from '../view/styles';
import { legend, type Layer, type Row } from './layers';

export interface KeyRow { color: string; text: string }
export interface Key { title: string; rows: KeyRow[]; more: number }
const MOST = 24;
export function keyOf(l: Layer, A?: Age, fauna?: Row[]): Key | null {
  const e = legend(l, A, undefined, fauna);
  if (!e) return null;
  const rows = [...e.querySelectorAll<HTMLElement>('.swatches > *, .scale > *')].flatMap((x) => {
    const c = x.querySelectorAll<HTMLElement>('i, em'), mark = c[0]?.tagName === 'EM' ? c[0].textContent ?? '' : '', text = (x.textContent ?? '').slice(mark.length).trim();
    return c.length === 1 && (text || x.closest('.scale')) ? [{ color: c[0].style.background, text }] : [];
  });
  const title = (e.querySelector('figcaption')?.textContent ?? '').replace(/, das größte zuerst|, Pfeile zeigen den Wind/, '');
  return rows.length ? { title, rows: rows.slice(0, MOST), more: Math.max(0, rows.length - MOST) } : null;
}
/** Zeichnet den Streifen ab `top` und liefert seine Höhe. Ohne `g` wird nur gemessen. */
export function drawKey(m: CanvasRenderingContext2D, k: Key, W: number, top: number, s: MapStyle, paint: boolean): number {
  const u = W / 1000, pad = 22 * u, box = 13 * u, high = 23 * u, font = `500 ${15 * u}px "Alegreya Sans", sans-serif`;
  m.save(); m.setTransform(1, 0, 0, 1, 0, 0); m.textBaseline = 'middle'; m.textAlign = 'left'; m.lineJoin = 'round';
  const list = [...k.rows, ...(k.more ? [{ color: '', text: `und ${k.more} weitere` }] : [])], at: [number, number, KeyRow][] = [];
  m.font = font;
  let x = pad, y = pad + 26 * u;
  for (const r of list) { const w = (r.color ? box + 6 * u : 0) + m.measureText(r.text).width + 18 * u; if (x > pad && x + w > W - pad) { x = pad; y += high; } at.push([x, y, r]); x += w; }
  const H = Math.ceil(y + high / 2 + pad * 0.7);
  if (paint) {
    m.fillStyle = s.paper; m.fillRect(0, top, W, H); m.fillStyle = s.ink; m.fillRect(0, top, W, Math.max(1, 1.5 * u));
    m.font = `700 ${17 * u}px "Alegreya Sans", sans-serif`; m.fillText(k.title, pad, top + pad);
    m.font = font; m.lineWidth = Math.max(0.5, 0.8 * u); m.strokeStyle = s.ink;
    for (const [a, b, r] of at) {
      if (r.color) { m.fillStyle = r.color; m.fillRect(a, top + b - box / 2, box, box); m.strokeRect(a, top + b - box / 2, box, box); }
      m.fillStyle = s.ink; m.fillText(r.text, a + (r.color ? box + 6 * u : 0), top + b);
    }
  }
  m.restore();
  return H;
}
/** Wie groß das Bild auf Papier wird. 300 Punkte je Zoll gelten als scharf, 150 reichen für ein Plakat an der Wand. */
export function paperText(w: number, h: number): string {
  const cm = (px: number, dpi: number) => Math.round((px / dpi) * 2.54), a = cm(w, 300), b = cm(h, 300);
  const fits = ([['A5', 21, 14.8], ['A4', 29.7, 21], ['A3', 42, 29.7], ['A2', 59.4, 42], ['A1', 84.1, 59.4]] as const).filter(([, x]) => x <= cm(w, 150) + 1).at(-1);
  return `Gedruckt gestochen scharf bis ${a} mal ${b} cm.${fits ? ` Als Plakat reicht es bis ${fits[0]} quer.` : ''}`;
}
