/** Naturwunder aus der Nähe gezeichnet: bei Tag, bei Nacht und mit der Feder. Der Fuß liegt etwas unter null, das Licht kommt von links. */
import { WonderKind as K } from '../core/wonders';

type G = CanvasRenderingContext2D;
export type WonderLook = 1 | 2 | { ink: string; paper: string };

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Farbe bei Nacht: dunkel und bläulich, Helles bleibt im Mondlicht erkennbar */
export const moonlit = (hex: string) => `rgb(${rgb(hex).map((v, i) => Math.round(v * 0.3 + [14, 20, 42][i])).join(',')})`;

/** Ein Stift für alle drei Arten zu zeichnen, damit jedes Wunder nur einmal beschrieben ist */
class Brush {
  readonly pen: { ink: string; paper: string } | null;
  constructor(readonly g: G, readonly look: WonderLook) { this.pen = typeof look === 'object' ? look : null; g.lineJoin = g.lineCap = 'round'; }
  tone(hex: string) { return this.look === 2 ? moonlit(hex) : hex; }
  /** Fläche. `shade` von 0 bis 1 ist die Dunkelheit mit der Feder, `edge` die Breite des Umrisses dort. */
  fill(d: string, hex: string, shade = 0, edge = 0.9) {
    const { g, pen } = this, p = new Path2D(d);
    if (!pen) { g.fillStyle = this.tone(hex); g.fill(p); return; }
    g.fillStyle = pen.paper; g.fill(p);
    if (shade) { g.save(); g.globalAlpha *= shade; g.fillStyle = pen.ink; g.fill(p); g.restore(); }
    if (edge) this.line(d, hex, edge);
  }
  line(d: string, hex: string, width: number) { const { g, pen } = this; g.strokeStyle = pen?.ink ?? this.tone(hex); g.lineWidth = pen ? Math.min(width, 0.9) : width; g.stroke(new Path2D(d)); }
  /** Boden, der weich ins Land übergeht */
  ground(rx: number, ry: number, hex: string, y = 2) {
    const { g } = this; if (this.pen) return;
    const t = this.tone(hex), clear = t.startsWith('rgb') ? t.replace('rgb', 'rgba').replace(')', ',0)') : `${t}00`, r = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    r.addColorStop(0, t); r.addColorStop(0.6, t); r.addColorStop(1, clear);
    g.save(); g.translate(0, y); g.scale(rx, ry); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
  }
  /** Dampf oder Gischt */
  puff(x: number, y: number, r: number, alpha = 0.8) {
    const { g, pen } = this;
    if (pen) { g.fillStyle = pen.paper; g.strokeStyle = pen.ink; g.lineWidth = 0.8; g.beginPath(); g.arc(x, y, r * 0.8, 0, 7); g.fill(); g.beginPath(); g.arc(x, y, r * 0.8, 2.4, 6.6); g.stroke(); return; }
    const c = this.look === 2 ? '150,165,195' : '255,255,255', f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, `rgba(${c},${alpha})`); f.addColorStop(0.55, `rgba(${c},${alpha * 0.6})`); f.addColorStop(1, `rgba(${c},0)`);
    g.fillStyle = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  /** Nebel über dem Land, mit der Feder weggelassen */
  mist(x: number, y: number, r: number, alpha: number) { if (!this.pen) this.puff(x, y, r, alpha); }
  /** Zeichnet nur innerhalb dieser Fläche */
  within(d: string, f: () => void) { this.g.save(); this.g.clip(new Path2D(d)); f(); this.g.restore(); }
}
const oval = (x: number, y: number, rx: number, ry: number) => `M${x - rx} ${y}A${rx} ${ry} 0 1 0 ${x + rx} ${y}A${rx} ${ry} 0 1 0 ${x - rx} ${y}Z`;

const DRAW: ((b: Brush) => void)[] = [];
DRAW[K.Wasserfall] = (b) => {
  b.ground(26, 8, '#6f8a55');
  const rock = 'M-21 4L-18 -8L-14 -17L-4 -18L5 -18L14 -16L18 -7L21 4Q0 9 -21 4Z';
  b.fill(rock, '#8c8577'); b.fill('M4 -18L14 -16L18 -7L21 4Q12 6.5 4 6.6Z', '#5f5b55', 0.22, 0);
  b.fill('M-14 -17L-9 -22L10 -22L14 -16L5 -18L-4 -18Z', '#7d9a58');
  for (const [x, y] of [[-15, -9], [-10, -12], [9, -10], [13, -4], [-12, -3], [-17, -1]]) b.line(`M${x} ${y}l1.2 4.5l-1 3`, '#5a554d', 0.8);
  // Der Fluss kommt über die Kante, fällt und sammelt sich in einem Becken
  b.fill('M-1.5 -22L2.5 -22L4.6 -17.6L-4.6 -17.6Z', '#4f93ba', 0, 0.7);
  b.fill('M-4.6 -17.8L4.6 -17.8L5.6 3L-5.6 3Z', '#d9ecf5', 0, 0.7);
  for (const x of [-3, -0.8, 1.6, 3.6]) b.line(`M${x} -16.5L${x * 1.2} 1`, x < 0 ? '#ffffff' : '#8fbdd6', 0.8);
  b.fill(oval(0, 4.4, 11, 3), '#4f93ba', 0, 0.8);
  b.puff(-5, 2.4, 5); b.puff(4.5, 2.6, 5.5); b.puff(0, 1, 5, 0.7);
};
DRAW[K.Schlucht] = (b) => {
  b.ground(28, 9, '#c58a5a', 0);
  const bands = ['#d9a06c', '#b8653f', '#cf8c5a', '#9c4f35', '#b36a47'], left = 'M-19 -13.4L-7 -15L-6.4 -10L-4.6 -9.4L-4 -4L-2.8 -3.4L-3 5Q-14 7.4 -28 5L-24.6 0L-23.4 -5L-21 -7Z', right = 'M19 -13.4L8 -15.4L7 -10L5 -9.4L4.6 -4L3.2 -3.4L4.4 5Q15 7.4 28 5L25 -0.4L23.6 -5L21 -7.4Z';
  b.fill('M-7 -15L8 -15.4L4.4 5L-3 5Z', '#8d4a34', 0.3, 0);
  // Der Fluss kommt von hinten durch die Enge
  b.fill('M0.2 -11Q-1.6 -7 0.6 -4.4Q2.4 -1 -2 5L4 5Q4.6 -1 2.2 -4.6Q0.4 -7.4 1.4 -11Z', '#4a93a8', 0, 0.7);
  for (const [d, dark] of [[left, 0], [right, 1]] as const) {
    b.fill(d, bands[0]);
    b.within(d, () => { bands.forEach((c, i) => { const y = -11.5 + i * 3.6; if (b.pen) b.line(`M-29 ${y}L29 ${y}`, c, 0.6); else b.fill(`M-29 ${y}L29 ${y}L29 ${y + 3.7}L-29 ${y + 3.7}Z`, c, 0, 0); }); });
    if (dark && !b.pen) { b.g.save(); b.g.globalAlpha *= 0.3; b.fill(d, '#4a2418'); b.g.restore(); }
  }
  b.fill('M-19 -13.4L-7 -15L-10 -17.4L-17 -16.6Z', '#dcb27c'); b.fill('M19 -13.4L8 -15.4L11 -17.8L17 -16.6Z', '#cfa06b');
};
DRAW[K.Geysire] = (b) => {
  b.ground(25, 9, '#dcd2be');
  b.fill(oval(-11, 2.5, 8, 3), '#d98a3a', 0.12); b.fill(oval(-11, 2.5, 6.2, 2.1), '#3aa7a8', 0, 0.6); b.fill(oval(-11, 2.7, 3.4, 1.1), '#1d7387', 0.3, 0);
  b.fill(oval(12, 5.4, 4.4, 1.6), '#d98a3a', 0.12); b.fill(oval(12, 5.4, 3.2, 1.05), '#3aa7a8', 0, 0.5);
  b.fill('M-2 3Q2 0.6 3 -1L7 -1Q8 1 12 3Q5 6 -2 3Z', '#b9ab92');
  b.fill('M3.6 -0.6Q3.8 -14 1 -23Q5 -28 9 -23Q6.4 -14 6.6 -0.6Z', '#eef7fb', 0, 0.8);
  for (const d of ['M4.6 -3Q4.4 -14 3 -21', 'M5.6 -3Q6 -14 7 -21']) b.line(d, '#9cc6da', 0.7);
  b.puff(5, -25, 6, 0.95); b.puff(9.5, -29, 7, 0.85); b.puff(15, -33, 8, 0.65); b.puff(1.5, -23, 4.5, 0.8); b.puff(5, 0, 4, 0.6); b.puff(-11, -1.5, 4.5, 0.45);
};
DRAW[K.Hoehle] = (b) => {
  b.ground(26, 8, '#6f8a55');
  b.fill('M-22 5Q-20 -8 -11 -14Q-3 -19 6 -16Q17 -12 21 5Q0 9 -22 5Z', '#b9b6a4'); b.fill('M6 -16Q17 -12 21 5Q15 6.6 9 7Q14 -6 6 -16Z', '#87857a', 0.2, 0);
  b.fill('M-19 -4Q-15 -12 -9 -15Q-2 -19.4 6 -16.4Q12 -14 16 -8Q9 -12.4 2 -12Q-3 -15 -8 -10.6Q-14 -10 -19 -4Z', '#7d9a58', 0, 0.7);
  const mouth = 'M-9 6.4Q-10.5 -5 -2 -8Q7 -9 9 6.6Q0 8 -9 6.4Z';
  b.fill(mouth, '#241f2b', 0.85);
  b.within(mouth, () => {
    b.fill('M-7 7Q0 1.4 8 7Z', '#3c6f86', 0, 0.5);
    for (const [x, y, l] of [[-6, -6.5, 5], [-3, -8.4, 6.4], [0.4, -9, 4.6], [3.4, -8, 6], [6, -5.6, 4]]) b.fill(`M${x - 0.9} ${y}L${x} ${y + l}L${x + 0.9} ${y}Z`, '#d8d1ba', 0, 0.3);
    for (const [x, l] of [[-5.4, 4], [4.8, 4.6]]) b.fill(`M${x - 1.2} 7L${x} ${7 - l}L${x + 1.2} 7Z`, '#b9b199', 0, 0.3);
  });
};
DRAW[K.Tafelberg] = (b) => {
  b.ground(29, 9, '#6f8a4a');
  const mesa = (x: number, y: number, w: number, h: number) => {
    const t = y - h;
    // Schutthang, Wand, flacher Gipfel
    b.fill(`M${x - w - 5} ${y}Q${x - w - 2} ${y - 1.6} ${x - w} ${y - h * 0.3}L${x + w} ${y - h * 0.3}Q${x + w + 2} ${y - 1.6} ${x + w + 5} ${y}Q${x} ${y + 3} ${x - w - 5} ${y}Z`, '#8a8a52');
    b.fill(`M${x - w} ${y - h * 0.28}L${x - w * 0.92} ${t}L${x + w * 0.94} ${t}L${x + w} ${y - h * 0.28}Z`, '#c08a5c');
    b.fill(`M${x + w * 0.3} ${t}L${x + w * 0.94} ${t}L${x + w} ${y - h * 0.28}L${x + w * 0.36} ${y - h * 0.28}Z`, '#85563d', 0.25, 0);
    for (let i = 1; i < 7; i++) { const u = x - w + (i * 2 * w) / 7; b.line(`M${u} ${t + 1.6}L${u + (i % 2) * 0.5} ${y - h * (0.34 + 0.12 * (i % 3))}`, '#7a4c36', 0.6); }
    b.fill(`M${x - w * 0.92} ${t}L${x - w * 0.6} ${t - 2.2}L${x + w * 0.66} ${t - 2.2}L${x + w * 0.94} ${t}Z`, '#6f9550');
  };
  mesa(13, 1, 6.5, 13); mesa(-7, 5, 10, 20);
  b.mist(-17, -1, 4, 0.55); b.mist(-12, 0.4, 5, 0.6); b.mist(4, 1.5, 4.4, 0.5);
};
DRAW[K.Salzebene] = (b) => {
  b.ground(30, 12, '#f2f0ea', 0);
  const pan = oval(0, 0, 24, 8.6);
  b.fill(pan, '#fbfaf6'); b.within(pan, () => {
    b.fill('M-24 -9H24V-3.4Q8 -5 -2 -3.2Q-14 -1.6 -24 -3Z', '#b8d6e6', 0.08, 0);
    // Vielecke, zum Horizont hin flacher
    let d = ''; for (const [y, h, n] of [[-2, 2, 11], [0.4, 3, 9], [4, 4, 7]]) for (let i = 0; i < n; i++) { const w = 50 / n, x = -25 + i * w + (n % 4 === 1 ? 0 : w / 2); d += `M${x} ${y}l${w * 0.5} ${-h * 0.32}l${w * 0.5} ${h * 0.32}v${h * 0.55}M${x} ${y}v${h * 0.55}l${w * 0.5} ${h * 0.32}l${w * 0.5} ${-h * 0.32}`; }
    b.line(d, '#c9c2b2', 0.7);
  });
};
DRAW[K.Felsbogen] = (b) => {
  b.ground(26, 8, '#d09a63');
  b.fill('M13 5L14 -9Q13 -12 15 -14Q18 -15 18.6 -11Q18 -8 19.6 5Q16 6.4 13 5Z', '#b9623a'); b.fill('M17 -14.4Q18.4 -14 18.6 -11Q18 -8 19.6 5L17 5.8Q17.6 -6 17 -14.4Z', '#84412b', 0.25, 0);
  const arch = 'M-20 5Q-19 -8 -15 -15Q-9 -22 0 -20.6Q8 -19 9.4 -9Q9 -2 11.4 5Q8 6.6 4 5.4Q5.4 -4 2.6 -9Q-1.4 -14.4 -6.6 -11.6Q-11 -8 -10 5.4Q-15 7 -20 5Z';
  b.fill(arch, '#cf7543'); b.within(arch, () => {
    b.fill('M0 -21Q8 -19 9.4 -9Q9 -2 11.4 5L7 6Q7 -6 5 -10Q2 -16 -6 -15Q-1 -19 0 -21Z', '#9a4c30', 0.25, 0);
    for (const y of [-16, -10, -5, 0]) b.line(`M-20 ${y}Q-8 ${y - 2.4} 12 ${y + 0.6}`, '#a9552f', 0.7);
  });
  b.fill('M-6 6Q-3 3.4 0 5.8Q-3 7.4 -6 6Z', '#b9623a', 0, 0.7);
};
DRAW[K.Sandmeer] = (b) => {
  b.ground(30, 10, '#e2bd74', 1);
  // Jede Düne: heller Hang links, scharfer Kamm, dunkler Hang rechts
  for (const [x, y, s] of [[10, -3, 0.72], [-13, -1.5, 0.85], [2, 5, 1.15]]) {
    const at = (u: number, v: number) => `${(x + u * s).toFixed(1)} ${(y + v * s).toFixed(1)}`;
    b.fill(`M${at(-15, 0)}Q${at(-7, -4)} ${at(0, -13)}Q${at(-1, -7)} ${at(3, -4)}Q${at(1, -1)} ${at(4, 2)}Q${at(-6, 2.6)} ${at(-15, 0)}Z`, '#f0d08b');
    b.fill(`M${at(0, -13)}Q${at(-1, -7)} ${at(3, -4)}Q${at(1, -1)} ${at(4, 2)}Q${at(12, 2)} ${at(16, 0)}Q${at(7, -4)} ${at(0, -13)}Z`, '#b98848', 0.22);
    for (const v of [0, 1]) b.line(`M${at(-9 + v * 3, -1.2 + v * 1.4)}Q${at(-5 + v * 3, -2.4 + v)} ${at(-1, -1.4 + v * 1.6)}`, '#cfa45c', 0.6);
  }
};
DRAW[K.Riesenbaeume] = (b) => {
  b.ground(24, 8, '#3f6b3f');
  const tree = (x: number, y: number, h: number) => {
    const w = h * 0.045;
    b.fill(`M${x - w * 1.7} ${y}L${x - w} ${y - h * 0.4}L${x + w} ${y - h * 0.4}L${x + w * 1.7} ${y}Z`, '#a35a38', 0, 0.7);
    b.fill(`M${x + w * 0.2} ${y}L${x + w * 0.1} ${y - h * 0.4}L${x + w} ${y - h * 0.4}L${x + w * 1.7} ${y}Z`, '#6d3826', 0.3, 0);
    for (let i = 0; i < 5; i++) {
      const v = y - h * (0.26 + i * 0.145), r = h * (0.17 - i * 0.025), t = v - h * 0.2;
      b.fill(`M${x - r} ${v}Q${x - r * 0.4} ${v - h * 0.06} ${x} ${t}Q${x + r * 0.4} ${v - h * 0.06} ${x + r} ${v}Q${x} ${v + h * 0.035} ${x - r} ${v}Z`, ['#2c5a3a', '#32663f', '#397146', '#407c4c', '#4a8855'][i], 0, 0.7);
      b.fill(`M${x + r * 0.15} ${v + h * 0.012}Q${x + r * 0.25} ${v - h * 0.08} ${x} ${t}Q${x + r * 0.4} ${v - h * 0.06} ${x + r} ${v}Z`, '#1f4430', 0.25, 0);
    }
  };
  for (const [x, y, h] of [[-3, -1, 28], [11, 0, 27], [-14, 1.5, 29], [4, 4, 36], [17, 4, 24], [-7, 5.4, 31]]) tree(x, y, h);
  b.mist(-12, -3, 6, 0.4); b.mist(9, -4, 7, 0.4);
};
DRAW[K.Gletscher] = (b) => {
  b.ground(27, 8, '#8b9096');
  for (const [d, s] of [['M-25 5L-15 -13L-11 -18L-6 -10L-1 -13L2 5Z', 'M-11 -18L-6 -10L-1 -13L2 5L-9 5L-8 -7Z'], ['M-2 5L6 -13L11 -20L17 -10L25 5Z', 'M11 -20L17 -10L25 5L14 5L13 -8Z']]) { b.fill(d, '#99a0a8'); b.fill(s, '#5f6873', 0.22, 0); }
  b.fill('M-15 -13L-11 -18L-6 -10L-9 -9.4L-11 -12L-13 -9.6Z', '#ffffff', 0, 0.6); b.fill('M6 -13L11 -20L17 -10L13.4 -11.6L11.4 -9L9 -12.6Z', '#ffffff', 0, 0.6);
  // Der Strom aus Eis quillt zwischen den Gipfeln hervor und wird unten breit
  const ice = 'M-6 -10Q0 -14 6 -12Q5 -7 1 -4Q3 0 13 5.4Q2 10 -13 6.4Q-7 1 -6.4 -3Q-6 -6 -6 -10Z';
  b.fill(ice, '#dff0f8'); b.within(ice, () => {
    b.line('M0.4 -13Q0 -7 -2.4 -3.4Q-2 2 0 9', '#8a97a3', 1.1);
    for (const y of [-9, -5.6, -2, 1.4, 4.4]) b.line(`M${-8 - y * 0.3} ${y}Q-1 ${y + 2.6} ${7 + y * 0.6} ${y - 0.4}`, '#7fb6d2', 0.7);
    b.fill('M-13 6.6Q0 10 13 5.4L12 3.8Q0 7.6 -11.6 4.8Z', '#8ec4de', 0.1, 0);
  });
};
DRAW[K.Basaltsaeulen] = (b) => {
  b.ground(25, 7, '#5f93ab', 4);
  const col = (x: number, y: number, h: number) => {
    const r = 2.3, t = y - h;
    b.fill(`M${x - r} ${t}L${x - r} ${y - 0.6}L${x - r * 0.4} ${y + 0.4}L${x - r * 0.4} ${t + 1}Z`, '#767d89', 0, 0.5);
    b.fill(`M${x - r * 0.4} ${t + 1}L${x - r * 0.4} ${y + 0.4}L${x + r * 0.5} ${y + 0.4}L${x + r * 0.5} ${t + 1}Z`, '#535a67', 0.12, 0.5);
    b.fill(`M${x + r * 0.5} ${t + 1}L${x + r * 0.5} ${y + 0.4}L${x + r} ${y - 0.6}L${x + r} ${t}Z`, '#363c48', 0.4, 0.5);
    b.fill(`M${x - r} ${t}L${x - r * 0.5} ${t - 1}L${x + r * 0.5} ${t - 1}L${x + r} ${t}L${x + r * 0.5} ${t + 1}L${x - r * 0.4} ${t + 1}Z`, '#a7adb5', 0, 0.5);
  };
  const high = [[9, 14, 18, 21, 22, 20, 17, 12], [5, 9, 13, 16, 17, 14, 11, 7, 4], [2, 5, 8, 10, 11, 8, 6, 3]];
  high.forEach((row, j) => row.forEach((h, i) => col((i - (row.length - 1) / 2) * 4.4, -2 + j * 2.6, h)));
  for (const d of ['M-20 5.4q3 -2 6 0t6 0t6 0', 'M2 6.6q3 -2 6 0t6 0t6 0']) b.line(d, '#ffffff', 1.2);
};
DRAW[K.Fossilien] = (b) => {
  b.ground(26, 8, '#c9a878');
  b.fill('M-23 5Q-20 -3 -12 -4Q-2 -6 6 -4Q18 -4 23 5Q0 10 -23 5Z', '#c2a070'); b.fill('M8 -4Q18 -4 23 5Q16 6.8 10 7.4Q14 1 8 -4Z', '#94754d', 0.2, 0);
  // Rückgrat, Rippen und Schädel ragen aus dem Fels
  for (let i = 0; i < 7; i++) { const x = -7 + i * 3.3, h = 13 - Math.abs(i - 2.4) * 2.1; for (const [c, w, o] of [['#8a7452', 2.6, 0.5], ['#f3ead2', 1.7, 0]] as const) if (!b.pen || !o) b.line(`M${x + o} 2.6Q${x - 4 + o} ${-h * 0.7} ${x + 2 + o} ${-h}`, c, w); }
  b.line('M-9 -9.4Q0 -15 9 -9Q16 -4 20 2.4', '#8a7452', 3); b.line('M-9 -9.4Q0 -15 9 -9Q16 -4 20 2.4', '#f3ead2', 2);
  b.fill('M-8 -7Q-10 -12.6 -15 -11.6Q-19 -9 -22.6 -4.6L-21.6 -2.6L-17 -3L-15.4 -1.4L-10 -3Z', '#f3ead2'); b.fill(oval(-13.4, -7.8, 1.5, 1.2), '#4d3c28', 0.9, 0); b.line('M-21.6 -4L-15 -4.6', '#8a7452', 0.7);
};

/** Zeichnet das Wunder um null herum, etwa 50 Einheiten breit */
export function wonderModel(g: G, kind: number, look: WonderLook) { DRAW[kind]?.(new Brush(g, look)); }
/** Höhe über dem Fuß, damit Zeichen darüber Platz finden */
export const WONDER_HIGH = [23, 18, 36, 18, 18, 10, 22, 14, 34, 21, 25, 16];
