/** Zinnfiguren und Landschaft für das Schlachtfeld, schräg von oben gesehen */
import { mulberry32 } from '../core/random';

const INK = '#14303f', STEEL = '#cfd6d8', WOOD = '#7a5230', SKIN = '#e3b98f';
type G = CanvasRenderingContext2D;

const tint = (hex: string, by: number) => `rgb(${[1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(by < 0 ? v * (1 + by) : v + (255 - v) * by); }).join(',')})`;
function shape(g: G, points: number[], fill: string, edge = 0.7) {
  g.beginPath(); for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.closePath(); g.fillStyle = fill; g.fill();
  if (edge) { g.strokeStyle = INK; g.lineWidth = edge; g.lineJoin = 'round'; g.stroke(); }
}
function round(g: G, x: number, y: number, a: number, b: number, fill: string, edge = 0.7) {
  g.beginPath(); g.ellipse(x, y, a, b, 0, 0, 7); g.fillStyle = fill; g.fill();
  if (edge) { g.strokeStyle = INK; g.lineWidth = edge; g.stroke(); }
}
function line(g: G, points: number[], color: string, wide: number) {
  g.beginPath(); for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
  g.strokeStyle = color; g.lineWidth = wide; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke();
}
const pole = (g: G, x: number, y: number, X: number, Y: number) => { line(g, [x, y, X, Y], INK, 1.5); line(g, [x, y, X, Y], WOOD, 0.8); };

/** Zeichnet eine Figur, die Füße stehen im Nullpunkt, ein Mensch ist etwa 12 hoch. */
export function figure(g: G, k: number, color: string, o: { back?: boolean; flag?: boolean; down?: boolean }) {
  const dark = tint(color, -0.3), light = tint(color, 0.35);
  g.save();
  if (o.down) { if (k === 5) g.rotate(0.35); else { g.translate(-4, 0); g.rotate(Math.PI / 2 - 0.12); g.scale(1, 0.9); } }
  else { g.fillStyle = 'rgba(20,48,63,.26)'; g.beginPath(); g.ellipse(1.4, 0.3, k === 5 ? 8 : k === 3 ? 7 : 3.8, k === 5 ? 2.6 : k === 3 ? 2 : 1.5, 0, 0, 7); g.fill(); }
  if (k === 5) machine(g, color);
  else if (k === 3) rider(g, color, dark, !!o.back);
  else {
    // Fahne und Waffen hinter dem Körper zuerst
    if (o.flag && !o.down) banner(g, color, light);
    if (k === 1) { pole(g, 3.4, 0, 3.4, -18); shape(g, [3.4, -21, 4.7, -17.6, 2.1, -17.6], STEEL, 0.6); }
    if (k === 6) { pole(g, 3.6, 0, 3.6, -13); round(g, 3.6, -14, 1.6, 1.6, '#b9a4ff', 0.6); }
    const wide = k === 4 ? 3.4 : 2.7;
    if (k === 6) shape(g, [-1.6, -8.4, 1.6, -8.4, 3.4, 0, -3.4, 0], color);
    else {
      shape(g, [-1.9, -4, -0.3, -4, -0.4, 0, -1.9, 0], k === 4 ? '#8d979b' : '#5a4a3c', 0.5); shape(g, [0.3, -4, 1.9, -4, 1.9, 0, 0.4, 0], k === 4 ? '#8d979b' : '#5a4a3c', 0.5);
      shape(g, [-wide * 0.8, -8.6, wide * 0.8, -8.6, wide, -3, -wide, -3], color); line(g, [-wide + 0.4, -4.6, wide - 0.4, -4.6], dark, 0.9);
    }
    round(g, 0, -10.2, 1.9, 2, o.back || k === 4 ? STEEL : SKIN, 0.7);
    if (k === 6) shape(g, [-2.7, -10.8, 2.7, -10.8, 0.4, -16.4], dark);
    else if (k === 2) shape(g, [-2.1, -10.4, 2.1, -10.4, 1.2, -12.8, -1.2, -12.8], dark, 0.6);
    else { g.beginPath(); g.arc(0, -10.6, 2.1, Math.PI, 0); g.closePath(); g.fillStyle = STEEL; g.fill(); g.strokeStyle = INK; g.lineWidth = 0.7; g.stroke(); }
    if (k === 4) { line(g, [0, -12.6, 0, -14.6], INK, 1.8); line(g, [0, -12.6, 0, -14.6], light, 1); line(g, [3.6, -5, 5.2, -13], INK, 1.7); line(g, [3.6, -5, 5.2, -13], STEEL, 0.9); }
    if (k === 0) { line(g, [3.2, -5.4, 4.6, -11], INK, 1.5); line(g, [3.2, -5.4, 4.6, -11], STEEL, 0.8); }
    if (k === 0 || k === 4) { round(g, -2.6, -5.8, 2.3, 2.7, light, 0.8); round(g, -2.6, -5.8, 0.7, 0.8, INK, 0); }
    if (k === 2) { g.beginPath(); g.arc(1.8, -6.4, 4.4, -1.15, 1.15); g.strokeStyle = INK; g.lineWidth = 1.6; g.stroke(); g.strokeStyle = '#a8733f'; g.lineWidth = 0.8; g.stroke(); line(g, [3.6, -10.4, 3.6, -2.4], INK, 0.35); }
  }
  g.restore();
}
function banner(g: G, color: string, light: string) {
  pole(g, -2.8, 0, -2.8, -24);
  g.beginPath(); g.moveTo(-2.8, -24); g.bezierCurveTo(1, -26, 4, -21.6, 9, -23.6); g.lineTo(7.2, -20); g.lineTo(9, -16.4); g.bezierCurveTo(4, -14.4, 1, -18.8, -2.8, -16.8); g.closePath();
  g.fillStyle = color; g.fill(); g.save(); g.clip(); line(g, [-3, -20.4, 1, -21.4, 4, -19, 9, -20], light, 2); g.restore(); g.strokeStyle = INK; g.lineWidth = 0.8; g.stroke();
}
function rider(g: G, color: string, dark: string, back: boolean) {
  const coat = '#8a5f3c', way = back ? 1 : -1;
  g.save(); g.scale(way, 1);
  line(g, [-5.6, -6.6, -7.6, -3], INK, 1.8); line(g, [-5.6, -6.6, -7.6, -3], '#4b3424', 1);
  for (const x of [-4.4, -2.6, 2.6, 4.4]) { line(g, [x, -4, x + 0.3, 0], INK, 1.9); line(g, [x, -4, x + 0.3, 0], '#5f4029', 1); }
  g.beginPath(); g.moveTo(-5.6, -7.4); g.quadraticCurveTo(0, -8.4, 3.6, -7.6); g.lineTo(6, -12.2); g.lineTo(9.4, -10); g.lineTo(8.8, -8.8); g.lineTo(6.9, -9.2); g.lineTo(5.6, -3.6); g.quadraticCurveTo(0, -2.6, -5.4, -3.8); g.closePath();
  g.fillStyle = coat; g.fill(); g.strokeStyle = INK; g.lineWidth = 0.8; g.stroke();
  shape(g, [-3, -7.8, 2.4, -7.8, 2.8, -3.4, -3.4, -3.4], color, 0.6);
  line(g, [1, -8.4, 9.6, -17.6], INK, 1.5); line(g, [1, -8.4, 9.6, -17.6], WOOD, 0.8);
  shape(g, [-2.2, -12.4, 1.6, -12.4, 1.8, -7.2, -2.4, -7.2], dark, 0.7); round(g, -0.3, -14, 1.8, 1.9, STEEL, 0.7); round(g, -1.8, -9.6, 1.8, 2.1, tint(color, 0.35), 0.7);
  g.restore();
}
/** Wurfmaschine auf Rädern */
function machine(g: G, color: string) {
  shape(g, [-8, -3.6, 8, -3.6, 8, -1.6, -8, -1.6], WOOD); shape(g, [-3.4, -3.6, 0, -11.4, 3.4, -3.6, 1.8, -3.6, 0, -8, -1.8, -3.6], '#8d6239');
  line(g, [-7, -5, 7, -14], INK, 2.2); line(g, [-7, -5, 7, -14], '#a8733f', 1.3); round(g, -6.4, -5, 2.2, 2, '#77736a'); round(g, 7.2, -14.2, 1.6, 1.3, '#5a4a3c');
  for (const x of [-5.6, 5.6]) { round(g, x, -1.4, 2.4, 2.4, '#5c3a20'); round(g, x, -1.4, 0.7, 0.7, STEEL, 0.4); }
  shape(g, [-0.6, -11.6, -0.6, -17, 5, -15.4, -0.6, -13.8], color, 0.6);
}

/** Landschaft: 0 Ebene, 1 Bergland, 2 Wald. `u` ist die Größe einer Einheit wie bei den Figuren. */
export function scenery(field: number, walls: boolean, w: number, h: number, u: number, seed: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, r = mulberry32(seed + 9), top = walls ? 0.31 * h : 0;
  c.width = w; c.height = h;
  const [far, near] = [['#ccd49c', '#b4c67d'], ['#d6cdb4', '#c2b795'], ['#b3c795', '#98b179']][field], sky = g.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, far); sky.addColorStop(1, near); g.fillStyle = sky; g.fillRect(0, 0, w, h);
  // Weiche Flecken, flach gedrückt wie der Boden selbst
  for (let i = 0; i < 46; i++) { const a = w * (0.05 + 0.12 * r()); g.fillStyle = i % 2 ? 'rgba(255,255,240,.07)' : 'rgba(40,70,40,.05)'; g.beginPath(); g.ellipse(r() * w, r() * h, a, a * 0.22, 0, 0, 7); g.fill(); }
  // Äcker am Rand der Ebene
  if (field === 0) for (const side of [0, 1]) {
    const y = h * (0.42 + 0.3 * r()), high = h * 0.13, wide = w * 0.13, X = side ? w - wide : 0, tilt = (side ? -1 : 1) * w * 0.03;
    g.save(); g.beginPath(); g.moveTo(X - (side ? 0 : tilt), y); g.lineTo(X + wide - tilt, y); g.lineTo(X + wide + tilt, y + high); g.lineTo(X + (side ? tilt : 0), y + high); g.closePath(); g.fillStyle = side ? '#d9c878' : '#b99f6b'; g.fill(); g.clip();
    for (let i = 0; i < 9; i++) line(g, [X - w * 0.02, y + (high * i) / 8, X + wide * 1.3, y + (high * i) / 8], 'rgba(90,65,30,.22)', 1.1 * u); g.restore();
  }
  // Der Weg führt zum Tor oder quer durch das Feld
  g.beginPath(); g.moveTo(0.5 * w, top); g.bezierCurveTo(0.5 * w, h * 0.55, 0.62 * w, h * 0.7, 0.56 * w, h * 1.05);
  for (const [color, wide] of [['rgba(110,85,50,.25)', 15], ['#d3c19a', 12], ['rgba(255,250,230,.25)', 4]] as const) { g.strokeStyle = color; g.lineWidth = wide * u; g.lineCap = 'butt'; g.stroke(); }
  // Grasbüschel und Steinchen
  for (let i = 0; i < 170; i++) {
    const x = r() * w, y = top + r() * (h - top);
    if (field === 1 && i % 2) round(g, x, y, (0.6 + r()) * u, (0.4 + 0.6 * r()) * u, 'rgba(90,85,72,.4)', 0);
    else { g.strokeStyle = field === 1 ? 'rgba(110,110,60,.45)' : 'rgba(60,95,45,.42)'; g.lineWidth = 0.6 * u; g.beginPath(); for (const e of [-1.2, 0, 1.2]) { g.moveTo(x + e * 0.5 * u, y); g.lineTo(x + e * u, y - (2.6 - Math.abs(e) * 0.6) * u); } g.stroke(); }
  }
  // Bäume und Felsen, die hinteren zuerst
  const props = Array.from({ length: [16, 34, 60][field] }, () => {
    const side = r() < (field === 0 ? 0.85 : 0.93), left = r() < 0.5, x = side ? (left ? r() ** 1.4 * 0.13 : 1 - r() ** 1.4 * 0.13) : 0.15 + r() * 0.7;
    return { x: x * w, y: (walls ? 0.4 : 0.06) * h + r() * h * (walls ? 0.6 : 0.96), s: (0.75 + 0.6 * r()) * u, q: r() };
  }).sort((a, b) => a.y - b.y);
  for (const p of props) { g.save(); g.translate(p.x, p.y); g.scale(p.s, p.s); if (field === 1 && p.q < 0.8) rock(g, p.q); else tree(g, p.q, field); g.restore(); }
  if (walls) town(g, w, h, u, r);
  return c;
}
function tree(g: G, q: number, field: number) {
  g.fillStyle = 'rgba(20,48,63,.2)'; g.beginPath(); g.ellipse(3, 0.4, 7, 2.4, 0, 0, 7); g.fill();
  shape(g, [-0.9, -5, 0.9, -5, 1.2, 0, -1.2, 0], '#6b4a2e', 0.6);
  if (field === 1 || q < 0.4) { const a = q < 0.2 ? '#3f6b48' : '#4b7a4c'; for (const [y, b] of [[-3, 6], [-8, 4.8], [-13, 3.4]]) shape(g, [-b, y, b, y, 0, y - 8], a); line(g, [-1.2, -18.4, -4, -8.6], 'rgba(255,255,220,.25)', 1.2); return; }
  const a = q < 0.7 ? '#5f8f4a' : '#74a055';
  g.beginPath(); g.arc(-3.4, -8.4, 4.2, 0, 7); g.arc(3.4, -8.4, 4.2, 0, 7); g.arc(0, -12.4, 5, 0, 7); g.strokeStyle = INK; g.lineWidth = 1.4; g.stroke(); g.fillStyle = a; g.fill();
  g.beginPath(); g.ellipse(-2.4, -13.4, 2.8, 2.2, -0.5, 0, 7); g.fillStyle = 'rgba(255,255,210,.24)'; g.fill();
}
function rock(g: G, q: number) {
  const t = 7 + q * 8, a = 7 + q * 3;
  g.fillStyle = 'rgba(20,48,63,.2)'; g.beginPath(); g.ellipse(3, 0.2, a + 1, 2.6, 0, 0, 7); g.fill();
  shape(g, [-a, 0.6, -a * 0.6, -t * 0.6, -1, -t, a * 0.5, -t * 0.7, a, 0.6, 1, 1.6], '#a19b8b', 0.9); shape(g, [-1, -t, a * 0.5, -t * 0.7, a, 0.6, 1, 1.6, 0.6, -t * 0.45], '#7f7a6d', 0);
  line(g, [-a * 0.6, -t * 0.6, -1, -t], 'rgba(255,255,255,.5)', 0.8);
}
/** Haus mit Giebel zur Seite: Wand vorne, darüber das Dach */
function house(g: G, a: number, wall: number, roof: string, r: () => number) {
  const top = wall + a * 0.55;
  g.fillStyle = 'rgba(20,48,63,.2)'; g.fillRect(-a + 2, -0.6, 2 * a + 1.4, 2);
  shape(g, [-a, 0, a, 0, a, -wall, -a, -wall], '#efe4cc'); for (const x of [-a * 0.5, 0, a * 0.5]) line(g, [x, -0.4, x, -wall], 'rgba(110,75,45,.55)', 0.7);
  shape(g, [-a - 1, -wall + 0.6, a + 1, -wall + 0.6, a - 0.8, -top, -a + 0.8, -top], roof); line(g, [-a + 1, -top + 0.8, a - 1, -top + 0.8], 'rgba(255,240,210,.4)', 0.8);
  g.fillStyle = '#5c4632'; g.fillRect(-a * 0.3, -wall * 0.62, 1.7, wall * 0.62); g.fillStyle = '#6f8796'; g.fillRect(a * 0.36, -wall * 0.7, 1.5, 1.7);
  if (r() < 0.5) shape(g, [a * 0.4, -top + 1, a * 0.4 + 1.8, -top + 1, a * 0.4 + 1.8, -top - 2.6, a * 0.4, -top - 2.6], '#8b7a6a', 0.6);
}
function town(g: G, w: number, h: number, u: number, r: () => number) {
  const foot = 0.31 * h, tall = 11 * u, roofs = ['#b5673f', '#a8714c', '#c07a3e', '#8d6b56', '#9c4f3a'];
  g.fillStyle = '#d8cdb3'; g.fillRect(0, 0, w, foot);
  for (let i = 0; i < 240; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.16)' : 'rgba(90,70,45,.1)'; g.beginPath(); g.ellipse(r() * w, r() * foot, 1.8 * u, 0.9 * u, 0, 0, 7); g.fill(); }
  // Häuserreihen rechts und links, der Markt in der Mitte und die Plätze der Reiter bleiben frei
  for (const y of [0.035, 0.1, 0.165]) for (let x = r() * 6 * u; x < w;) {
    const a = 6 + 3.5 * r(), at = x + a * u, off = Math.abs(at / w - 0.5), free = (y > 0.05 && off < 0.3) || (y > 0.12 && off < 0.445);
    if (!free) { g.save(); g.translate(at, y * h); g.scale(u, u); house(g, a, 5 + 2.5 * r(), roofs[Math.floor(r() * roofs.length)], r); g.restore(); }
    x += (2 * a + 2 + 4 * r() ** 3) * u;
  }
  // Mauer: Wehrgang, Zinnen und die Wand davor
  g.fillStyle = 'rgba(20,48,63,.22)'; g.fillRect(0, foot, w, 3 * u);
  g.fillStyle = '#b9b5a8'; g.fillRect(0, foot - tall - 3 * u, w, 3 * u); g.fillStyle = '#928e83'; g.fillRect(0, foot - tall, w, tall);
  g.strokeStyle = 'rgba(50,48,42,.3)'; g.lineWidth = 0.5 * u;
  for (let i = 0; i < 4; i++) { const y = foot - tall + (i * tall) / 4; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); for (let x = (i % 2) * 3 * u; x < w; x += 6 * u) { g.moveTo(x, y); g.lineTo(x, y + tall / 4); } g.stroke(); }
  for (let x = 0; x < w; x += 6 * u) { g.fillStyle = '#a5a196'; g.fillRect(x, foot - tall - 2.6 * u, 3.6 * u, 3.4 * u); g.strokeStyle = INK; g.lineWidth = 0.6 * u; g.strokeRect(x, foot - tall - 2.6 * u, 3.6 * u, 3.4 * u); }
  line(g, [0, foot, w, foot], INK, 0.8 * u);
  const tower = (x: number, a: number, high: number, roof: string) => {
    g.save(); g.translate(x, foot + 1.5 * u); g.scale(u, u);
    shape(g, [-a, 0, a, 0, a, -high, -a, -high], '#a29e92', 0.9); g.fillStyle = 'rgba(30,40,45,.2)'; g.fillRect(a * 0.25, -high, a * 0.75, high);
    g.fillStyle = INK; g.fillRect(-0.6, -high * 0.68, 1.2, 3.4); shape(g, [-a - 1.4, -high, a + 1.4, -high, 0, -high - a * 1.7], roof, 0.9); g.restore();
  };
  for (const p of [0.06, 0.28, 0.72, 0.94]) tower(p * w, 5.4, 17, '#7a5a52');
  for (const e of [-1, 1]) tower(0.5 * w + e * 9.5 * u, 4, 17, '#8f4a38');
  g.save(); g.translate(0.5 * w, foot + 0.8 * u); g.scale(u, u); g.beginPath(); g.moveTo(-5, 0); g.lineTo(-5, -6); g.arc(0, -6, 5, Math.PI, 0); g.lineTo(5, 0); g.closePath(); g.fillStyle = '#5c3a20'; g.fill(); g.strokeStyle = INK; g.lineWidth = 0.9; g.stroke(); for (const x of [-2.5, 0, 2.5]) line(g, [x, -0.6, x, -9.4], 'rgba(20,20,20,.35)', 0.5); g.restore();
}
