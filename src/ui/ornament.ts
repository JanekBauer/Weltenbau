/** Schmuck für Karten als Bild: Rahmen mit Gradleiste, Titelschild, Windrose und Maßstab. */
import { RADIUS_KM } from '../core/sphere';
import type { MapStyle } from '../view/styles';

export interface Plate { title: string; under: string; /** Länge und Breite der Bildmitte im Bogenmaß, Bildpunkte je Radiant */ lon: number; lat: number; scale: number }
const serif = '"Alegreya", Georgia, serif';
/** Meer und wenig Beschriftung in einem Feld des Bildes: 0 = nur Land, 1 = nur Meer */
type Calm = (x: number, y: number, w: number, h: number) => number;

/** Zeichnet in Bildpunkten. `w` und `H` sind die Maße des Bildes. */
export function ornament(g: CanvasRenderingContext2D, w: number, H: number, s: MapStyle, p: Plate, calm: Calm) {
  const u = Math.sqrt(w * H) / 1000, band = 15 * u, gap = 5 * u, line = Math.max(0.6, 1.3 * u);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.lineJoin = 'round'; g.lineCap = 'butt';
  // Rahmen: außen Papier, darin die Gradleiste im Wechsel hell und dunkel
  const edge = band + 2 * gap;
  g.fillStyle = s.paper; g.beginPath(); g.rect(0, 0, w, H); g.rect(edge, edge, w - 2 * edge, H - 2 * edge); g.fill('evenodd');
  g.strokeStyle = g.fillStyle = s.ink; g.lineWidth = line;
  for (const [d, k] of [[gap, 2], [gap + band, 1], [edge, 2.2]]) { g.lineWidth = line * k; g.strokeRect(d, d, w - 2 * d, H - 2 * d); }
  const turn = Math.PI / 180, steps = [1, 2, 5, 10, 15, 30], step = steps.find((x) => x * turn * p.scale > 46 * u) ?? 30, a = gap, b = gap + band;
  g.font = `600 ${9.5 * u}px ${serif}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const degrees = (v: number, plus: string, minus: string) => { const x = Math.round(((v + 540) % 360) - 180); return `${Math.abs(x)}°${x === 0 || Math.abs(x) === 180 ? '' : x > 0 ? plus : minus}`; };
  const side = (across: boolean) => {
    const long = across ? w : H, mid = across ? p.lon : p.lat, sign = across ? 1 : -1, at = (deg: number) => long / 2 + sign * (deg * turn - mid) * p.scale;
    const ends = [0, long].map((x) => (mid + (sign * (x - long / 2)) / p.scale) / turn), lo = Math.floor(Math.min(...ends) / step), hi = Math.ceil(Math.max(...ends) / step);
    for (let i = lo; i <= hi; i++) {
      const x0 = Math.max(b, Math.min(long - b, Math.min(at((i - 0.5) * step), at((i + 0.5) * step)))), x1 = Math.max(b, Math.min(long - b, Math.max(at((i - 0.5) * step), at((i + 0.5) * step)))), m = (x0 + x1) / 2;
      if (x1 - x0 < 1) continue;
      for (const d of [a, (across ? H : w) - b]) {
        const dark = i % 2 === 0;
        if (dark) { g.fillStyle = s.ink; if (across) g.fillRect(x0, d, x1 - x0, band); else g.fillRect(d, x0, band, x1 - x0); }
        if (x1 - x0 < 34 * u) continue;
        g.save(); g.fillStyle = dark ? s.paper : s.ink;
        if (across) g.translate(m, d + band * 0.54); else { g.translate(d + band * 0.5, m); g.rotate(-Math.PI / 2); }
        g.fillText(across ? degrees(i * step, ' O', ' W') : degrees(i * step, ' N', ' S'), 0, 0); g.restore();
      }
    }
  };
  if (step > 1 || p.scale * turn > 34 * u) { side(true); side(false); }
  for (const x of [a, w - b]) for (const y of [a, H - b]) { g.fillStyle = s.paper; g.fillRect(x, y, band, band); g.strokeStyle = s.ink; g.lineWidth = line; g.strokeRect(x, y, band, band); star(g, x + band / 2, y + band / 2, band * 0.42, 4, s.ink, s.paper); }

  // Schild und Windrose kommen dorthin, wo am meisten Meer ist
  const big = Math.min(46 * u, (w * 0.42) / Math.max(4, p.title.length) / 0.5);
  g.font = `italic 700 ${big}px ${serif}`;
  const tw = g.measureText(p.title).width; g.font = `500 ${big * 0.38}px ${serif}`;
  const km = (100 * u * RADIUS_KM) / (p.scale * Math.max(0.2, Math.cos(p.lat))) * Math.cos(p.lat), round = [1, 2, 5].flatMap((x) => [1, 10, 100, 1000].map((y) => x * y)).sort((x, y) => x - y).filter((x) => x <= km * 1.4).pop() ?? 1, bar = (round / RADIUS_KM) * p.scale;
  const sw = Math.max(tw, g.measureText(p.under).width, bar) + big * 1.5, sh = big * 2.85, pad = edge + 18 * u;
  const corners = (cw: number, ch: number) => [[pad, H - pad - ch], [w - pad - cw, H - pad - ch], [pad, pad], [w - pad - cw, pad]].map(([x, y], i) => ({ x, y, i, good: calm(x, y, cw, ch) - i * 0.02 })).sort((c, d) => d.good - c.good);
  const plate = corners(sw, sh)[0], r = 62 * u, rose = corners(r * 2, r * 2).find((c) => c.i !== plate.i)!;
  shield(g, plate.x, plate.y, sw, sh, s, u);
  const cx = plate.x + sw / 2; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillStyle = s.ink;
  g.font = `italic 700 ${big}px ${serif}`; g.fillText(p.title, cx, plate.y + big * 1.18);
  g.font = `500 ${big * 0.38}px ${serif}`; g.fillText(p.under, cx, plate.y + big * 1.72);
  // Maßstab, gilt in der Bildmitte
  const by = plate.y + big * 2.1, bh = Math.max(2, 4.5 * u);
  for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? s.paper : s.ink; g.fillRect(cx - bar / 2 + (bar * i) / 4, by, bar / 4, bh); }
  g.strokeStyle = s.ink; g.lineWidth = line * 0.8; g.strokeRect(cx - bar / 2, by, bar, bh);
  g.fillStyle = s.ink; g.font = `500 ${big * 0.28}px ${serif}`; g.fillText(`${new Intl.NumberFormat('de').format(round)} km`, cx, by + bh + big * 0.3);
  compass(g, rose.x + r, rose.y + r, r, s, line);
  g.restore();
}
function star(g: CanvasRenderingContext2D, x: number, y: number, r: number, n: number, ink: string, paper: string, from = 0, waist = 0.2) {
  for (let i = 0; i < n; i++) for (const k of [-1, 1]) {
    const a = from + (i / n) * 2 * Math.PI - Math.PI / 2, b = a + (k * Math.PI) / n;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x + Math.cos(b) * r * waist, y + Math.sin(b) * r * waist); g.closePath();
    g.fillStyle = k > 0 ? ink : paper; g.fill(); g.strokeStyle = ink; g.lineWidth = Math.max(0.5, r * 0.014); g.stroke();
  }
}
function compass(g: CanvasRenderingContext2D, x: number, y: number, r: number, s: MapStyle, line: number) {
  g.strokeStyle = s.ink; g.fillStyle = s.paper; g.globalAlpha = 0.82; g.beginPath(); g.arc(x, y, r * 0.66, 0, 7); g.fill(); g.globalAlpha = 1;
  for (const [k, w] of [[0.66, 1.4], [0.6, 0.7], [0.3, 0.7]]) { g.lineWidth = line * w; g.beginPath(); g.arc(x, y, r * k, 0, 7); g.stroke(); }
  for (let i = 0; i < 32; i++) { const a = (i / 32) * 2 * Math.PI; g.lineWidth = line * 0.7; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.6, y + Math.sin(a) * r * 0.6); g.lineTo(x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66); g.stroke(); }
  star(g, x, y, r * 0.42, 8, s.ink, s.paper, Math.PI / 8, 0.3); star(g, x, y, r * 0.56, 4, s.ink, s.paper, Math.PI / 4, 0.24); star(g, x, y, r * 0.78, 4, s.mark, s.paper);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${r * 0.24}px ${serif}`; g.lineWidth = r * 0.07; g.strokeStyle = s.paper; g.fillStyle = s.ink;
  for (const [t, a] of [['N', -0.5], ['O', 0], ['S', 0.5], ['W', 1]] as const) { const q = [x + Math.cos(a * Math.PI) * r * 0.9, y + Math.sin(a * Math.PI) * r * 0.9 + r * 0.02] as const; g.strokeText(t, ...q); g.fillText(t, ...q); }
}
/** Schild mit eingezogenen Ecken und doppelter Linie */
function shield(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, s: MapStyle, u: number) {
  const path = (d: number, c: number) => { const [l, t, r, b] = [x + d, y + d, x + w - d, y + h - d]; g.beginPath(); g.moveTo(l + c, t); g.lineTo(r - c, t); g.arc(r, t, c, Math.PI, Math.PI / 2, true); g.lineTo(r, b - c); g.arc(r, b, c, -Math.PI / 2, Math.PI, true); g.lineTo(l + c, b); g.arc(l, b, c, 0, -Math.PI / 2, true); g.lineTo(l, t + c); g.arc(l, t, c, Math.PI / 2, 0, true); g.closePath(); };
  path(0, 13 * u); g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = 8 * u; g.shadowOffsetY = 2 * u; g.fillStyle = s.paper; g.fill(); g.restore();
  g.strokeStyle = s.ink; g.lineWidth = 2.2 * u; g.stroke(); path(5 * u, 12 * u); g.lineWidth = 0.9 * u; g.stroke();
}
