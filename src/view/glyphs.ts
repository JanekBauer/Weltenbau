/**
 * Gezeichnete Berge, Hügel, Bäume und was auf dem Meer zu sehen ist, für alte Karten. Die Vorlagen malt dieses Modul selbst,
 * der Shader stellt sie an gleichmäßig verteilte Orte der Kugel und wählt nach Gelände und Landschaft.
 */
import { mulberry32 } from '../core/random';

/** Vorlagen je Reihe und Reihen des Bogens: Berg, Hügel, Nadelbäume, Laubbäume, Urwald, Einzelnes, Wellen, Schiffe und Seeungeheuer, Grasbüschel */
export const GLYPH_COLS = 8, GLYPH_ROWS = 9;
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
  /** Glatte Linie durch wenige Punkte */
  const curve = (p: Point[]): Point[] => { const q = [p[0], ...p, p[p.length - 1]], out: Point[] = []; for (let i = 1; i < q.length - 2; i++) for (let k = 0; k < 8; k++) { const t = k / 8, f = (n: 0 | 1) => 0.5 * (2 * q[i][n] + (q[i + 1][n] - q[i - 1][n]) * t + (2 * q[i - 1][n] - 5 * q[i][n] + 4 * q[i + 1][n] - q[i + 2][n]) * t * t + (3 * q[i][n] - q[i - 1][n] - 3 * q[i + 1][n] + q[i + 2][n]) * t ** 3); out.push([f(0), f(1)]); } out.push(p[p.length - 1]); return out; };
  const swell = (x: number, y: number, w: number, k = 3) => { const a: Point[] = []; for (let i = 0; i <= k * 2; i++) a.push([x + (i / (k * 2) - 0.5) * w, y - (i % 2 ? w * 0.09 : 0)]); stroke(curve(a), 3, 0.5); };
  const shape = (pts: Point[], w = 3.4, color = BODY) => { fill(pts, color); stroke([...pts, pts[0]], w, 0.9); };
  /** Segelschiff, `s` = 1 fährt nach rechts, -1 nach links */
  const ship = (m: number, s: number, masts: number) => {
    const X = (x: number): number => m + x * s, y = BASE - 14, at = (l: Point[]) => l.map(([a, b]): Point => [X(a), y + b]);
    for (let i = 0; i < masts; i++) {
      const x = masts === 1 ? 2 : -20 + i * (masts === 2 ? 34 : 21), high = 66 - Math.abs(i - (masts - 1) / 2) * 12, wide = masts === 1 ? 26 : 16;
      stroke(at([[x, -14], [x, -high - 12]]), 3.4, 0.7);
      const sail = curve(at([[x - wide * 0.8, -high], [x + wide * 0.5, -high + 1], [x + wide * 1.05, -high * 0.62], [x + wide * 0.75, -26], [x - wide * 0.9, -25], [x - wide * 0.45, -high * 0.62], [x - wide * 0.8, -high]]));
      shape(sail, 3); fill(curve(at([[x + wide * 0.35, -high + 3], [x + wide * 0.95, -high * 0.62], [x + wide * 0.65, -28], [x + wide * 0.1, -28], [x + wide * 0.4, -high * 0.62], [x + wide * 0.35, -high + 3]])), SHADE);
      shape(at([[x, -high - 12], [x - 17, -high - 9], [x, -high - 5]]), 2.2, 'rgb(255,0,0)');
    }
    shape(curve(at([[-42, -26], [-38, -10], [-26, 4], [16, 5], [34, -8], [48, -20], [26, -14], [-22, -13], [-28, -25], [-42, -26]])));
    fill(curve(at([[-36, -8], [-24, 2], [16, 3], [32, -8], [-36, -8]])), SHADE); stroke(at([[-34, -9], [30, -10]]), 2.4, 0.7);
    swell(m - 26, BASE + 2, 44, 2); swell(m + 26, BASE - 2, 46, 2);
  };
  /** Seeschlange: Bögen, die aus dem Wasser ragen, vorn der Kopf */
  const serpent = (m: number, s: number) => {
    const X = (x: number): number => m + x * s;
    for (const [x, w, hi] of [[-34, 12, 20], [-6, 15, 32]]) { const out = curve([[X(x - w), BASE], [X(x - w * 0.8), BASE - hi * 0.8], [X(x), BASE - hi - 6], [X(x + w * 0.8), BASE - hi * 0.8], [X(x + w), BASE]]), inn = curve([[X(x + w - 9), BASE], [X(x + w * 0.3), BASE - hi * 0.6], [X(x), BASE - hi + 6], [X(x - w * 0.3), BASE - hi * 0.6], [X(x - w + 9), BASE]]); shape([...out, ...inn], 3); for (let i = 5; i < 28; i += 5) stroke([out[i], [out[i][0], out[i][1] - 6]], 2.6, 0.4); }
    const neck: Point[] = curve([[X(18), BASE], [X(16), BASE - 30], [X(24), BASE - 58], [X(38), BASE - 68], [X(54), BASE - 58], [X(56), BASE - 52], [X(42), BASE - 52], [X(34), BASE - 42], [X(32), BASE - 24], [X(34), BASE]]);
    shape(neck, 3.4); fill(curve([[X(27), BASE], [X(26), BASE - 28], [X(32), BASE - 46], [X(33), BASE - 24], [X(33), BASE]]), SHADE);
    stroke([[X(38), BASE - 60], [X(40), BASE - 60]], 5, 1); stroke([[X(55), BASE - 54], [X(62), BASE - 50]], 2.6, 0.5); stroke([[X(30), BASE - 65], [X(24), BASE - 76]], 3, 0.4);
    swell(m - 20, BASE + 3, 80, 4); swell(X(34), BASE + 1, 40, 2);
  };
  const whale = (m: number, s: number) => {
    const X = (x: number): number => m + x * s;
    shape(curve([[X(50), BASE - 4], [X(46), BASE - 26], [X(20), BASE - 40], [X(-10), BASE - 30], [X(-34), BASE - 12], [X(-44), BASE - 30], [X(-56), BASE - 38], [X(-46), BASE - 42], [X(-40), BASE - 38], [X(-34), BASE - 46], [X(-28), BASE - 42], [X(-36), BASE - 26], [X(-28), BASE], [X(50), BASE - 2]]), 3.6);
    fill(curve([[X(46), BASE - 8], [X(20), BASE - 14], [X(-20), BASE - 8], [X(-24), BASE - 1], [X(46), BASE - 2]]), SHADE);
    stroke([[X(36), BASE - 20], [X(38), BASE - 20]], 5, 1); stroke(curve([[X(49), BASE - 13], [X(36), BASE - 9], [X(26), BASE - 13]]), 2.6, 0.6);
    for (const k of [-1, 1]) stroke(curve([[X(22), BASE - 42], [X(22 + k * 4), BASE - 62], [X(22 + k * 14), BASE - 66], [X(22 + k * 18), BASE - 56]]), 3, 0.5);
    swell(m, BASE + 4, 104, 5);
  };
  /** Krake mit Armen aus dem Wasser */
  const kraken = (m: number) => {
    for (const [x, h, k] of [[-40, 44, -1], [-24, 62, 1], [26, 58, -1], [42, 40, 1]]) { const l = curve([[m + x, BASE], [m + x + k * 7, BASE - h * 0.45], [m + x - k * 2, BASE - h * 0.85], [m + x + k * 7, BASE - h], [m + x + k * 12, BASE - h * 0.86]]); stroke(l, 9, 0.35); g.strokeStyle = BODY; for (let i = 1; i < l.length - 8; i++) { g.lineWidth = 5 * (1 - i / l.length); g.beginPath(); g.moveTo(...l[i - 1]); g.lineTo(...l[i]); g.stroke(); } }
    shape(curve([[m - 18, BASE], [m - 15, BASE - 20], [m - 20, BASE - 44], [m, BASE - 68], [m + 20, BASE - 44], [m + 15, BASE - 20], [m + 18, BASE]]), 3.6);
    fill(curve([[m + 6, BASE - 2], [m + 6, BASE - 24], [m + 12, BASE - 46], [m + 3, BASE - 62], [m + 17, BASE - 44], [m + 12, BASE - 20], [m + 14, BASE - 2]]), SHADE);
    for (const k of [-7, 7]) { g.fillStyle = 'rgb(255,0,0)'; g.beginPath(); g.arc(m + k, BASE - 20, 4, 0, 7); g.fill(); }
    swell(m, BASE + 3, 108, 5);
  };
  /** Büschel Gras, für Steppe, Grasland und Tundra */
  const tuft = (x: number, y: number) => { for (const dx of [-26, 20]) for (let i = -2; i <= 2; i++) stroke([[x + dx + i * 3, y - (dx > 0 ? 14 : 0)], [x + dx + i * 9, y - (dx > 0 ? 14 : 0) - rnd(18, 28) + Math.abs(i) * 4]], 5, 0.4); };
  for (let row = 0; row < GLYPH_ROWS; row++) for (let i = 0; i < GLYPH_COLS; i++) {
    g.save(); g.beginPath(); g.rect(i * CELL, row * CELL, CELL, CELL); g.clip(); g.translate(i * CELL, row * CELL);
    const m = CELL / 2;
    if (row === 0) { if (i > 3) mountain(m + rnd(18, 26) * (i % 2 ? 1 : -1), 58, rnd(48, 62)); mountain(m, rnd(84, 100), rnd(82, 104)); }
    if (row === 1) { if (i % 2) hill(m + 20, 60, rnd(20, 26)); hill(m - (i % 2 ? 12 : 0), rnd(70, 86), rnd(28, 38)); }
    if (row === 2) for (const [x, y] of [[-24, -12], [22, -14], [-2, -4], [-34, 0], [32, 0]].slice(i % 3)) fir(m + x + rnd(-3, 3), BASE + y, rnd(46, 60));
    if (row === 3) for (const [x, y] of [[-20, -12], [22, -10], [0, 0]].slice(i % 3 === 2 ? 1 : 0)) crown(m + x + rnd(-3, 3), BASE + y, rnd(27, 33));
    if (row === 4) { crown(m - 22, BASE - 10, 28, 0.35); crown(m + 24, BASE - 8, 30, 0.35); if (i % 2) palm(m + rnd(-6, 6), BASE, rnd(62, 74)); else crown(m, BASE, 32, 0.4); }
    if (row === 5) { if (i < 3) dune(m, BASE - 6, 88); else if (i < 5) reeds(m, BASE - 4); else acacia(m, BASE, rnd(40, 48)); }
    if (row === 6) { swell(m + rnd(-6, 6), BASE - 30, rnd(48, 64), 2 + (i % 2)); if (i % 3) swell(m + rnd(-26, 26), BASE - 12, rnd(36, 48), 2); }
    if (row === 7) [() => ship(m, 1, 2), () => ship(m, -1, 3), () => serpent(m, 1), () => whale(m, -1), () => ship(m, -1, 1), () => kraken(m), () => ship(m, 1, 3), () => serpent(m, -1)][i]();
    if (row === 8) tuft(m + rnd(-6, 6), BASE - 8);
    g.restore();
  }
  return c;
}
