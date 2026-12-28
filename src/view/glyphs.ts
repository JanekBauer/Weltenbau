/**
 * Gezeichnete Berge, Hügel und Bäume für alte Karten. Die Vorlagen malt dieses Modul selbst,
 * der Shader stellt sie an gleichmäßig verteilte Orte der Kugel und wählt nach Gelände und Landschaft.
 */
import { mulberry32 } from '../core/random';

/** Vorlagen je Reihe und Reihen des Bogens: Berg, Hügel, Nadelbäume, Laubbäume, Urwald, Einzelnes */
export const GLYPH_COLS = 8, GLYPH_ROWS = 6;
const CELL = 128, BASE = 116;
type Point = [number, number];

/** Bogen mit allen Zeichen: rot = Tinte, grün = Schatten, Deckkraft = was dahinter liegt, wird verdeckt */
export function glyphSheet(): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, r = mulberry32(1848);
  c.width = GLYPH_COLS * CELL; c.height = GLYPH_ROWS * CELL;
  g.lineCap = g.lineJoin = 'round';
  const rnd = (a: number, b: number) => a + (b - a) * r();
  /** Strich mit leicht zitternder Hand, der zum Ende dünner wird */
  const stroke = (pts: Point[], w: number, end = 0.35) => {
    g.strokeStyle = 'rgb(255,0,0)';
    for (let i = 1; i < pts.length; i++) { g.lineWidth = w * (1 - (1 - end) * (i / pts.length)); g.beginPath(); g.moveTo(...pts[i - 1]); g.lineTo(...pts[i]); g.stroke(); }
  };
  const fill = (pts: Point[], color: string) => { g.fillStyle = color; g.beginPath(); pts.forEach((p) => g.lineTo(...p)); g.closePath(); g.fill(); };
  /** Gezackte Linie von a nach b */
  const jag = (a: Point, b: Point, n: number, wild: number): Point[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, k = i && i < n ? wild : 0; return [a[0] + (b[0] - a[0]) * t + rnd(-k, k), a[1] + (b[1] - a[1]) * t + rnd(-k, k)] as Point; });
  const BODY = 'rgb(0,0,0)', SHADE = 'rgb(0,150,0)';
  const mountain = (cx: number, wide: number, high: number) => {
    const top: Point = [cx + rnd(-8, 8), BASE - high], L: Point = [cx - wide / 2, BASE], R: Point = [cx + wide / 2, BASE - rnd(0, 4)];
    const left = jag(top, L, 7, 3.2), right = jag(top, R, 7, 3.2), foot: Point = [cx + rnd(-4, 10), BASE + 1], ridge = jag(top, foot, 7, 5);
    fill([...left, ...right.slice().reverse()], BODY);
    fill([...ridge, ...right.slice().reverse()], SHADE);
    stroke(left, 5, 0.5); stroke(right, 6.5, 0.6); stroke(ridge.slice(0, 5), 3.2, 0.3);
    // Schraffur auf der Schattenseite, in Fallrichtung
    for (let i = 1; i < 6; i++) { const a = ridge[i], b = right[i], t = rnd(0.25, 0.75), p: Point = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 5]; stroke(jag(p, [p[0] + rnd(4, 10), p[1] + rnd(12, 22)], 3, 1), 2.8, 0.3); }
    for (let i = 2; i < 5; i++) if (r() < 0.6) { const a = left[i]; stroke(jag([a[0] + rnd(5, 10), a[1] + 3], [a[0] + rnd(2, 8), a[1] + rnd(12, 18)], 2, 1), 2.2, 0.3); }
  };
  const hill = (cx: number, wide: number, high: number) => {
    const arc = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [cx + (t - 0.5) * wide, BASE - high * Math.sin(Math.PI * Math.min(1, t * 0.97 + 0.03)) ** 0.8 + rnd(-0.8, 0.8)] as Point; });
    fill(arc, BODY); stroke(arc.slice().reverse(), 4.6, 0.4);
    for (let i = 7; i < 11; i++) { const a = arc[i]; stroke([[a[0] - 3, a[1] + 6], [a[0] - 1, a[1] + 6 + high * 0.28]], 2.4, 0.4); }
  };
  const fir = (x: number, y: number, h: number) => {
    const w = h * 0.27, body: Point[] = [[x, y - h], [x + w, y - h * 0.12], [x - w, y - h * 0.12]];
    stroke([[x, y], [x, y - h * 0.15]], 4, 1); fill(body, BODY); fill([[x, y - h], [x + w, y - h * 0.12], [x, y - h * 0.12]], SHADE);
    for (const s of [-1, 1]) { const e: Point[] = [[x, y - h]]; for (let i = 1; i <= 3; i++) { const v = y - h + (h * 0.88 * i) / 3; e.push([x + (s * w * i) / 3, v], [x + (s * w * i) / 3 - s * w * 0.18, v - 1]); } stroke(e, 3.4, 0.8); }
    stroke([[x - w, y - h * 0.12], [x + w, y - h * 0.12]], 3, 1);
  };
  const crown = (x: number, y: number, s: number, trunk = 0.5) => {
    stroke([[x, y], [x, y - s * trunk]], 4.5, 0.9);
    const cy = y - s * (trunk + 0.62), n = 9, ring = Array.from({ length: n }, (_, i) => { const a = (i / n) * 2 * Math.PI; return [x + Math.cos(a) * s * 0.62, cy + Math.sin(a) * s * 0.55] as Point; });
    const puff = (grow: number) => { g.beginPath(); for (const [px, py] of ring) { g.moveTo(px + s * 0.27 + grow, py); g.arc(px, py, s * 0.27 + grow, 0, 7); } g.moveTo(x, cy); g.arc(x, cy, s * 0.6, 0, 7); g.fill(); };
    g.fillStyle = 'rgb(255,0,0)'; puff(2.4); g.fillStyle = BODY; puff(-0.9);
    g.save(); g.beginPath(); g.arc(x + s * 0.34, cy + s * 0.22, s * 0.5, 0, 7); g.clip(); g.fillStyle = SHADE; puff(-0.9); g.restore();
    for (let i = 0; i < 3; i++) { const a = rnd(-0.4, 1.3), q = rnd(0.2, 0.5) * s; g.strokeStyle = 'rgb(255,0,0)'; g.lineWidth = 2.2; g.beginPath(); g.arc(x + Math.cos(a) * q, cy + Math.sin(a) * q, s * 0.14, 0.2, 2); g.stroke(); }
  };
  const palm = (x: number, y: number, h: number) => {
    const lean = rnd(-9, 9); stroke([[x, y], [x + lean * 0.3, y - h * 0.5], [x + lean, y - h]], 4.6, 0.7);
    for (let i = 0; i < 7; i++) { const a = Math.PI * (1.05 + (i / 6) * 0.9) + rnd(-0.1, 0.1), l = h * 0.42, ex = x + lean + Math.cos(a) * l, ey = y - h + Math.sin(a) * l * 0.6; stroke([[x + lean, y - h], [(x + lean + ex) / 2, ey - 3], [ex, ey + 9]], 4, 0.4); }
  };
  const dune = (x: number, y: number, w: number) => { const a = Array.from({ length: 9 }, (_, i) => { const t = i / 8; return [x + (t - 0.5) * w, y - Math.sin(t * Math.PI) ** 1.4 * w * 0.2 * (t < 0.6 ? 1 : 0.8)] as Point; }); stroke(a, 3.6, 0.35); stroke([a[4], [x + w * 0.1, y - w * 0.07], [x + w * 0.03, y]], 2.4, 0.3); };
  const reeds = (x: number, y: number) => { for (let i = -3; i <= 3; i++) stroke([[x + i * 5, y], [x + i * 6.5, y - rnd(16, 30)]], 3, 0.4); stroke([[x - 28, y + 2], [x + 28, y + 2]], 2.6, 0.6); };
  const acacia = (x: number, y: number, s: number) => {
    stroke([[x, y], [x - s * 0.1, y - s * 0.6]], 4, 0.8); stroke([[x - s * 0.05, y - s * 0.35], [x + s * 0.35, y - s * 0.7]], 3, 0.8);
    g.fillStyle = 'rgb(255,0,0)'; g.beginPath(); g.ellipse(x, y - s * 0.85, s * 0.78, s * 0.24, 0, 0, 7); g.fill(); g.fillStyle = BODY; g.beginPath(); g.ellipse(x, y - s * 0.86, s * 0.7, s * 0.17, 0, 0, 7); g.fill();
    g.fillStyle = SHADE; g.beginPath(); g.ellipse(x + s * 0.12, y - s * 0.82, s * 0.52, s * 0.11, 0, 0, 7); g.fill();
  };
  for (let row = 0; row < GLYPH_ROWS; row++) for (let i = 0; i < GLYPH_COLS; i++) {
    g.save(); g.beginPath(); g.rect(i * CELL, row * CELL, CELL, CELL); g.clip(); g.translate(i * CELL, row * CELL);
    const m = CELL / 2;
    if (row === 0) { if (i > 3) mountain(m + rnd(18, 26) * (i % 2 ? 1 : -1), 58, rnd(48, 62)); mountain(m, rnd(84, 100), rnd(82, 104)); }
    if (row === 1) { if (i % 2) hill(m + 20, 60, rnd(20, 26)); hill(m - (i % 2 ? 12 : 0), rnd(70, 86), rnd(28, 38)); }
    if (row === 2) for (const [x, y] of [[-24, -12], [22, -14], [-2, -4], [-34, 0], [32, 0]].slice(i % 3)) fir(m + x + rnd(-3, 3), BASE + y, rnd(46, 60));
    if (row === 3) for (const [x, y] of [[-20, -12], [22, -10], [0, 0]].slice(i % 3 === 2 ? 1 : 0)) crown(m + x + rnd(-3, 3), BASE + y, rnd(27, 33));
    if (row === 4) { crown(m - 22, BASE - 10, 28, 0.35); crown(m + 24, BASE - 8, 30, 0.35); if (i % 2) palm(m + rnd(-6, 6), BASE, rnd(62, 74)); else crown(m, BASE, 32, 0.4); }
    if (row === 5) { if (i < 3) dune(m, BASE - 6, 88); else if (i < 5) reeds(m, BASE - 4); else acacia(m, BASE, rnd(40, 48)); }
    g.restore();
  }
  return c;
}
