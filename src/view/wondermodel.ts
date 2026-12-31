/** Naturwunder mit der Feder gezeichnet, für Pergament und Tusche. In allen anderen Stilen formt `scapes.ts` das Gelände selbst. Der Fuß liegt etwas unter null. */
import { WonderKind as K } from '../core/wonders';

type G = CanvasRenderingContext2D;
export interface Pen { ink: string; paper: string }

class Brush {
  constructor(readonly g: G, readonly pen: Pen) { g.lineJoin = g.lineCap = 'round'; }
  /** Papier mit Umriss. `shade` von 0 bis 1 ist die Dunkelheit, `edge` die Breite des Umrisses. */
  fill(d: string, shade = 0, edge = 0.9) {
    const { g, pen } = this, p = new Path2D(d);
    g.fillStyle = pen.paper; g.fill(p);
    if (shade) { g.save(); g.globalAlpha *= shade; g.fillStyle = pen.ink; g.fill(p); g.restore(); }
    if (edge) this.line(d, edge);
  }
  line(d: string, width: number) { const { g, pen } = this; g.strokeStyle = pen.ink; g.lineWidth = Math.min(width, 0.9); g.stroke(new Path2D(d)); }
  /** Dampf oder Gischt */
  puff(x: number, y: number, r: number) { const { g, pen } = this; g.fillStyle = pen.paper; g.strokeStyle = pen.ink; g.lineWidth = 0.8; g.beginPath(); g.arc(x, y, r * 0.8, 0, 7); g.fill(); g.beginPath(); g.arc(x, y, r * 0.8, 2.4, 6.6); g.stroke(); }
  /** Zeichnet nur innerhalb dieser Fläche */
  within(d: string, f: () => void) { this.g.save(); this.g.clip(new Path2D(d)); f(); this.g.restore(); }
}
const oval = (x: number, y: number, rx: number, ry: number) => `M${x - rx} ${y}A${rx} ${ry} 0 1 0 ${x + rx} ${y}A${rx} ${ry} 0 1 0 ${x - rx} ${y}Z`;

const DRAW: ((b: Brush) => void)[] = [];
DRAW[K.Wasserfall] = (b) => {
  const rock = 'M-21 4L-18 -8L-14 -17L-4 -18L5 -18L14 -16L18 -7L21 4Q0 9 -21 4Z';
  b.fill(rock); b.fill('M4 -18L14 -16L18 -7L21 4Q12 6.5 4 6.6Z', 0.22, 0);
  b.fill('M-14 -17L-9 -22L10 -22L14 -16L5 -18L-4 -18Z');
  for (const [x, y] of [[-15, -9], [-10, -12], [9, -10], [13, -4], [-12, -3], [-17, -1]]) b.line(`M${x} ${y}l1.2 4.5l-1 3`, 0.8);
  // Der Fluss kommt über die Kante, fällt und sammelt sich in einem Becken
  b.fill('M-1.5 -22L2.5 -22L4.6 -17.6L-4.6 -17.6Z', 0, 0.7);
  b.fill('M-4.6 -17.8L4.6 -17.8L5.6 3L-5.6 3Z', 0, 0.7);
  for (const x of [-3, -0.8, 1.6, 3.6]) b.line(`M${x} -16.5L${x * 1.2} 1`, 0.8);
  b.fill(oval(0, 4.4, 11, 3), 0, 0.8);
  b.puff(-5, 2.4, 5); b.puff(4.5, 2.6, 5.5); b.puff(0, 1, 5);
};
DRAW[K.Schlucht] = (b) => {
  const left = 'M-19 -13.4L-7 -15L-6.4 -10L-4.6 -9.4L-4 -4L-2.8 -3.4L-3 5Q-14 7.4 -28 5L-24.6 0L-23.4 -5L-21 -7Z', right = 'M19 -13.4L8 -15.4L7 -10L5 -9.4L4.6 -4L3.2 -3.4L4.4 5Q15 7.4 28 5L25 -0.4L23.6 -5L21 -7.4Z';
  b.fill('M-7 -15L8 -15.4L4.4 5L-3 5Z', 0.3, 0);
  // Der Fluss kommt von hinten durch die Enge
  b.fill('M0.2 -11Q-1.6 -7 0.6 -4.4Q2.4 -1 -2 5L4 5Q4.6 -1 2.2 -4.6Q0.4 -7.4 1.4 -11Z', 0, 0.7);
  for (const d of [left, right]) {
    b.fill(d);
    b.within(d, () => { for (let y = -11.5; y < 5; y += 3.6) b.line(`M-29 ${y}L29 ${y}`, 0.6); });
  }
  b.fill('M-19 -13.4L-7 -15L-10 -17.4L-17 -16.6Z'); b.fill('M19 -13.4L8 -15.4L11 -17.8L17 -16.6Z');
};
DRAW[K.Geysire] = (b) => {
  b.fill(oval(-11, 2.5, 8, 3), 0.12); b.fill(oval(-11, 2.5, 6.2, 2.1), 0, 0.6); b.fill(oval(-11, 2.7, 3.4, 1.1), 0.3, 0);
  b.fill(oval(12, 5.4, 4.4, 1.6), 0.12); b.fill(oval(12, 5.4, 3.2, 1.05), 0, 0.5);
  b.fill('M-2 3Q2 0.6 3 -1L7 -1Q8 1 12 3Q5 6 -2 3Z');
  b.fill('M3.6 -0.6Q3.8 -14 1 -23Q5 -28 9 -23Q6.4 -14 6.6 -0.6Z', 0, 0.8);
  for (const d of ['M4.6 -3Q4.4 -14 3 -21', 'M5.6 -3Q6 -14 7 -21']) b.line(d, 0.7);
  b.puff(5, -25, 6); b.puff(9.5, -29, 7); b.puff(15, -33, 8); b.puff(1.5, -23, 4.5); b.puff(5, 0, 4); b.puff(-11, -1.5, 4.5);
};
DRAW[K.Hoehle] = (b) => {
  b.fill('M-22 5Q-20 -8 -11 -14Q-3 -19 6 -16Q17 -12 21 5Q0 9 -22 5Z'); b.fill('M6 -16Q17 -12 21 5Q15 6.6 9 7Q14 -6 6 -16Z', 0.2, 0);
  b.fill('M-19 -4Q-15 -12 -9 -15Q-2 -19.4 6 -16.4Q12 -14 16 -8Q9 -12.4 2 -12Q-3 -15 -8 -10.6Q-14 -10 -19 -4Z', 0, 0.7);
  const mouth = 'M-9 6.4Q-10.5 -5 -2 -8Q7 -9 9 6.6Q0 8 -9 6.4Z';
  b.fill(mouth, 0.85);
  b.within(mouth, () => {
    b.fill('M-7 7Q0 1.4 8 7Z', 0, 0.5);
    for (const [x, y, l] of [[-6, -6.5, 5], [-3, -8.4, 6.4], [0.4, -9, 4.6], [3.4, -8, 6], [6, -5.6, 4]]) b.fill(`M${x - 0.9} ${y}L${x} ${y + l}L${x + 0.9} ${y}Z`, 0, 0.3);
    for (const [x, l] of [[-5.4, 4], [4.8, 4.6]]) b.fill(`M${x - 1.2} 7L${x} ${7 - l}L${x + 1.2} 7Z`, 0, 0.3);
  });
};
DRAW[K.Tafelberg] = (b) => {
  const mesa = (x: number, y: number, w: number, h: number) => {
    const t = y - h;
    // Schutthang, Wand, flacher Gipfel
    b.fill(`M${x - w - 5} ${y}Q${x - w - 2} ${y - 1.6} ${x - w} ${y - h * 0.3}L${x + w} ${y - h * 0.3}Q${x + w + 2} ${y - 1.6} ${x + w + 5} ${y}Q${x} ${y + 3} ${x - w - 5} ${y}Z`);
    b.fill(`M${x - w} ${y - h * 0.28}L${x - w * 0.92} ${t}L${x + w * 0.94} ${t}L${x + w} ${y - h * 0.28}Z`);
    b.fill(`M${x + w * 0.3} ${t}L${x + w * 0.94} ${t}L${x + w} ${y - h * 0.28}L${x + w * 0.36} ${y - h * 0.28}Z`, 0.25, 0);
    for (let i = 1; i < 7; i++) { const u = x - w + (i * 2 * w) / 7; b.line(`M${u} ${t + 1.6}L${u + (i % 2) * 0.5} ${y - h * (0.34 + 0.12 * (i % 3))}`, 0.6); }
    b.fill(`M${x - w * 0.92} ${t}L${x - w * 0.6} ${t - 2.2}L${x + w * 0.66} ${t - 2.2}L${x + w * 0.94} ${t}Z`);
  };
  mesa(13, 1, 6.5, 13); mesa(-7, 5, 10, 20);

};
DRAW[K.Salzebene] = (b) => {
  const pan = oval(0, 0, 24, 8.6);
  b.fill(pan); b.within(pan, () => {
    b.fill('M-24 -9H24V-3.4Q8 -5 -2 -3.2Q-14 -1.6 -24 -3Z', 0.08, 0);
    // Vielecke, zum Horizont hin flacher
    let d = ''; for (const [y, h, n] of [[-2, 2, 11], [0.4, 3, 9], [4, 4, 7]]) for (let i = 0; i < n; i++) { const w = 50 / n, x = -25 + i * w + (n % 4 === 1 ? 0 : w / 2); d += `M${x} ${y}l${w * 0.5} ${-h * 0.32}l${w * 0.5} ${h * 0.32}v${h * 0.55}M${x} ${y}v${h * 0.55}l${w * 0.5} ${h * 0.32}l${w * 0.5} ${-h * 0.32}`; }
    b.line(d, 0.7);
  });
};
DRAW[K.Felsbogen] = (b) => {
  b.fill('M13 5L14 -9Q13 -12 15 -14Q18 -15 18.6 -11Q18 -8 19.6 5Q16 6.4 13 5Z'); b.fill('M17 -14.4Q18.4 -14 18.6 -11Q18 -8 19.6 5L17 5.8Q17.6 -6 17 -14.4Z', 0.25, 0);
  const arch = 'M-20 5Q-19 -8 -15 -15Q-9 -22 0 -20.6Q8 -19 9.4 -9Q9 -2 11.4 5Q8 6.6 4 5.4Q5.4 -4 2.6 -9Q-1.4 -14.4 -6.6 -11.6Q-11 -8 -10 5.4Q-15 7 -20 5Z';
  b.fill(arch); b.within(arch, () => {
    b.fill('M0 -21Q8 -19 9.4 -9Q9 -2 11.4 5L7 6Q7 -6 5 -10Q2 -16 -6 -15Q-1 -19 0 -21Z', 0.25, 0);
    for (const y of [-16, -10, -5, 0]) b.line(`M-20 ${y}Q-8 ${y - 2.4} 12 ${y + 0.6}`, 0.7);
  });
  b.fill('M-6 6Q-3 3.4 0 5.8Q-3 7.4 -6 6Z', 0, 0.7);
};
DRAW[K.Sandmeer] = (b) => {
  // Jede Düne: heller Hang links, scharfer Kamm, dunkler Hang rechts
  for (const [x, y, s] of [[10, -3, 0.72], [-13, -1.5, 0.85], [2, 5, 1.15]]) {
    const at = (u: number, v: number) => `${(x + u * s).toFixed(1)} ${(y + v * s).toFixed(1)}`;
    b.fill(`M${at(-15, 0)}Q${at(-7, -4)} ${at(0, -13)}Q${at(-1, -7)} ${at(3, -4)}Q${at(1, -1)} ${at(4, 2)}Q${at(-6, 2.6)} ${at(-15, 0)}Z`);
    b.fill(`M${at(0, -13)}Q${at(-1, -7)} ${at(3, -4)}Q${at(1, -1)} ${at(4, 2)}Q${at(12, 2)} ${at(16, 0)}Q${at(7, -4)} ${at(0, -13)}Z`, 0.22);
    for (const v of [0, 1]) b.line(`M${at(-9 + v * 3, -1.2 + v * 1.4)}Q${at(-5 + v * 3, -2.4 + v)} ${at(-1, -1.4 + v * 1.6)}`, 0.6);
  }
};
DRAW[K.Riesenbaeume] = (b) => {
  const tree = (x: number, y: number, h: number) => {
    const w = h * 0.045;
    b.fill(`M${x - w * 1.7} ${y}L${x - w} ${y - h * 0.4}L${x + w} ${y - h * 0.4}L${x + w * 1.7} ${y}Z`, 0, 0.7);
    b.fill(`M${x + w * 0.2} ${y}L${x + w * 0.1} ${y - h * 0.4}L${x + w} ${y - h * 0.4}L${x + w * 1.7} ${y}Z`, 0.3, 0);
    for (let i = 0; i < 5; i++) {
      const v = y - h * (0.26 + i * 0.145), r = h * (0.17 - i * 0.025), t = v - h * 0.2;
      b.fill(`M${x - r} ${v}Q${x - r * 0.4} ${v - h * 0.06} ${x} ${t}Q${x + r * 0.4} ${v - h * 0.06} ${x + r} ${v}Q${x} ${v + h * 0.035} ${x - r} ${v}Z`, 0, 0.7);
      b.fill(`M${x + r * 0.15} ${v + h * 0.012}Q${x + r * 0.25} ${v - h * 0.08} ${x} ${t}Q${x + r * 0.4} ${v - h * 0.06} ${x + r} ${v}Z`, 0.25, 0);
    }
  };
  for (const [x, y, h] of [[-3, -1, 28], [11, 0, 27], [-14, 1.5, 29], [4, 4, 36], [17, 4, 24], [-7, 5.4, 31]]) tree(x, y, h);

};
DRAW[K.Gletscher] = (b) => {
  for (const [d, s] of [['M-25 5L-15 -13L-11 -18L-6 -10L-1 -13L2 5Z', 'M-11 -18L-6 -10L-1 -13L2 5L-9 5L-8 -7Z'], ['M-2 5L6 -13L11 -20L17 -10L25 5Z', 'M11 -20L17 -10L25 5L14 5L13 -8Z']]) { b.fill(d); b.fill(s, 0.22, 0); }
  b.fill('M-15 -13L-11 -18L-6 -10L-9 -9.4L-11 -12L-13 -9.6Z', 0, 0.6); b.fill('M6 -13L11 -20L17 -10L13.4 -11.6L11.4 -9L9 -12.6Z', 0, 0.6);
  // Der Strom aus Eis quillt zwischen den Gipfeln hervor und wird unten breit
  const ice = 'M-6 -10Q0 -14 6 -12Q5 -7 1 -4Q3 0 13 5.4Q2 10 -13 6.4Q-7 1 -6.4 -3Q-6 -6 -6 -10Z';
  b.fill(ice); b.within(ice, () => {
    b.line('M0.4 -13Q0 -7 -2.4 -3.4Q-2 2 0 9', 1.1);
    for (const y of [-9, -5.6, -2, 1.4, 4.4]) b.line(`M${-8 - y * 0.3} ${y}Q-1 ${y + 2.6} ${7 + y * 0.6} ${y - 0.4}`, 0.7);
    b.fill('M-13 6.6Q0 10 13 5.4L12 3.8Q0 7.6 -11.6 4.8Z', 0.1, 0);
  });
};
DRAW[K.Basaltsaeulen] = (b) => {
  const col = (x: number, y: number, h: number) => {
    const r = 2.3, t = y - h;
    b.fill(`M${x - r} ${t}L${x - r} ${y - 0.6}L${x - r * 0.4} ${y + 0.4}L${x - r * 0.4} ${t + 1}Z`, 0, 0.5);
    b.fill(`M${x - r * 0.4} ${t + 1}L${x - r * 0.4} ${y + 0.4}L${x + r * 0.5} ${y + 0.4}L${x + r * 0.5} ${t + 1}Z`, 0.12, 0.5);
    b.fill(`M${x + r * 0.5} ${t + 1}L${x + r * 0.5} ${y + 0.4}L${x + r} ${y - 0.6}L${x + r} ${t}Z`, 0.4, 0.5);
    b.fill(`M${x - r} ${t}L${x - r * 0.5} ${t - 1}L${x + r * 0.5} ${t - 1}L${x + r} ${t}L${x + r * 0.5} ${t + 1}L${x - r * 0.4} ${t + 1}Z`, 0, 0.5);
  };
  const high = [[9, 14, 18, 21, 22, 20, 17, 12], [5, 9, 13, 16, 17, 14, 11, 7, 4], [2, 5, 8, 10, 11, 8, 6, 3]];
  high.forEach((row, j) => row.forEach((h, i) => col((i - (row.length - 1) / 2) * 4.4, -2 + j * 2.6, h)));
  for (const d of ['M-20 5.4q3 -2 6 0t6 0t6 0', 'M2 6.6q3 -2 6 0t6 0t6 0']) b.line(d, 1.2);
};
DRAW[K.Fossilien] = (b) => {
  b.fill('M-23 5Q-20 -3 -12 -4Q-2 -6 6 -4Q18 -4 23 5Q0 10 -23 5Z'); b.fill('M8 -4Q18 -4 23 5Q16 6.8 10 7.4Q14 1 8 -4Z', 0.2, 0);
  // Rückgrat, Rippen und Schädel ragen aus dem Fels
  for (let i = 0; i < 7; i++) { const x = -7 + i * 3.3, h = 13 - Math.abs(i - 2.4) * 2.1; b.line(`M${x} 2.6Q${x - 4} ${-h * 0.7} ${x + 2} ${-h}`, 1.7); }
  b.line('M-9 -9.4Q0 -15 9 -9Q16 -4 20 2.4', 3); b.line('M-9 -9.4Q0 -15 9 -9Q16 -4 20 2.4', 2);
  b.fill('M-8 -7Q-10 -12.6 -15 -11.6Q-19 -9 -22.6 -4.6L-21.6 -2.6L-17 -3L-15.4 -1.4L-10 -3Z'); b.fill(oval(-13.4, -7.8, 1.5, 1.2), 0.9, 0); b.line('M-21.6 -4L-15 -4.6', 0.7);
};

/** Zeichnet das Wunder um null herum, etwa 50 Einheiten breit */
export function wonderModel(g: G, kind: number, pen: Pen) { DRAW[kind]?.(new Brush(g, pen)); }
/** Höhe über dem Fuß, damit Zeichen darüber Platz finden */
export const WONDER_HIGH = [23, 18, 36, 18, 18, 10, 22, 14, 34, 21, 25, 16];
