/** Kleine Stadtmodelle für das Relief und die gezeichneten Karten: Weiler, Marktstadt, Stadt mit Mauer, Hauptstadt mit Burg */
import { mulberry32 } from '../core/random';

export interface ModelLook { ink: string; /** Wände und Mauern, Licht- und Schattenseite */ wall: string; shade: string; stone: string; dark: string; roofs: string[]; flag: string; /** Licht in Türen und Fenstern */ lamp?: string }
type G = CanvasRenderingContext2D;
/** Farben im Relief. Auf Papier genügt Tinte mit einem Hauch Farbe. */
export const lookOf = (style: string, flag: string): ModelLook =>
  style === 'pergament' ? { ink: '#3b2412', wall: '#f6ead0', shade: '#dcc79d', stone: '#eadbb6', dark: '#cdb68a', roofs: ['#c98d62', '#bd7d55', '#d09c70'], flag }
  : style === 'tusche' ? { ink: '#17191b', wall: '#ffffff', shade: '#dcdcd8', stone: '#f4f4f1', dark: '#cfcfca', roofs: ['#8d8d88', '#a3a39e', '#77776f'], flag }
  : style === 'mondlicht' ? { ink: '#0c1420', wall: '#8d8a92', shade: '#55586b', stone: '#747a8c', dark: '#474d62', roofs: ['#6b4648', '#5d4147', '#764e4b'], flag, lamp: '#ffc862' }
  : { ink: '#22323b', wall: '#f3e8d2', shade: '#cdbd9f', stone: '#c9c5b9', dark: '#9d998d', roofs: ['#b5573a', '#a5663f', '#c1703c', '#8f4a38'], flag };

const poly = (g: G, p: number[], fill: string, look: ModelLook, edge = 0.8) => {
  g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
  g.closePath(); g.fillStyle = fill; g.fill(); if (edge) { g.strokeStyle = look.ink; g.lineWidth = edge; g.stroke(); }
};
/** Haus schräg von vorn: Giebelseite links, Dachfläche rechts */
function house(g: G, x: number, y: number, a: number, b: number, high: number, roof: string, L: ModelLook) {
  const top = high + a * 0.95;
  poly(g, [x + a, y, x + a + b, y - 1.2, x + a + b, y - high - 1.2, x + a, y - high], L.shade, L);
  poly(g, [x - a, y - 0.6, x + a, y, x + a, y - high, x, y - top, x - a, y - high - 0.6], L.wall, L);
  poly(g, [x, y - top - 0.4, x + b, y - top - 1.4, x + a + b + 0.7, y - high - 0.4, x + a + 0.5, y - high + 0.8], roof, L);
  g.fillStyle = L.lamp ?? L.ink; if (!L.lamp) g.globalAlpha *= 0.75; g.fillRect(x - 0.7, y - high * 0.62, 1.4, high * 0.62); g.globalAlpha = 1;
}
function tower(g: G, x: number, y: number, a: number, high: number, roof: string | null, L: ModelLook) {
  poly(g, [x - a, y, x + a, y, x + a, y - high, x - a, y - high], L.stone, L); g.fillStyle = L.dark; g.fillRect(x + a * 0.2, y - high + 0.4, a * 0.8 - 0.4, high - 0.8);
  if (roof) poly(g, [x - a - 0.8, y - high, x + a + 0.8, y - high, x, y - high - a * 2.5], roof, L);
  else for (const k of [-1, 0, 1]) poly(g, [x + k * a * 0.8 - 0.8, y - high, x + k * a * 0.8 + 0.8, y - high, x + k * a * 0.8 + 0.8, y - high - 1.8, x + k * a * 0.8 - 0.8, y - high - 1.8], L.stone, L, 0.6);
  g.fillStyle = L.lamp ?? L.ink; g.fillRect(x - 0.45, y - high * 0.72, 0.9, 2.2);
}
const flag = (g: G, x: number, y: number, L: ModelLook) => { g.strokeStyle = L.ink; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 8); g.stroke(); poly(g, [x, y - 8, x + 7, y - 6.4, x + 5, y - 5.2, x + 7, y - 3.6, x, y - 3.4], L.flag, L, 0.7); };

/** Größe der Vorlage in Einheiten. Der Fuß liegt bei `FOOT`, die Mitte bei der halben Breite. */
export const MODEL = 56, FOOT = 46;
/** Zeichnet eine Vorlage: 0 Weiler, 1 Marktstadt, 2 Stadt mit Mauer, 3 Hauptstadt. `seed` ändert die Häuser. */
export function townModel(kind: number, look: ModelLook, seed: number, scale: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, r = mulberry32(seed + 5), roof = () => look.roofs[Math.floor(r() * look.roofs.length)];
  c.width = c.height = Math.ceil(MODEL * scale); g.scale(scale, scale); g.translate(MODEL / 2, FOOT); g.lineJoin = 'round';
  const wide = [12, 16, 22, 25][kind];
  g.fillStyle = 'rgba(20,40,50,.22)'; g.beginPath(); g.ellipse(1.5, 1, wide + 1.5, wide * 0.3, 0, 0, 7); g.fill();
  const row = (y: number, from: number, to: number, size: number) => { for (let x = from + 2 * r(); x < to;) { const a = size * (0.85 + 0.3 * r()), b = size * (0.9 + 0.8 * r()); if (x + a + b > to + 2) break; house(g, x + a, y + r() * 1.2, a, b, size * (1.2 + 0.4 * r()), roof(), look); x += 2 * a + b + 0.4; } };
  if (kind === 0) { row(-2.5, -9, 9, 2.3); row(1.5, -11, 11, 2.6); }
  else if (kind === 1) { row(-4.5, -14, 14, 2.4); tower(g, 1, -2.5, 2, 12, look.roofs[0], look); row(-1, -16, -2, 2.6); row(-1, 3, 16, 2.6); row(3, -12, 13, 2.8); }
  else {
    const n = kind === 3 ? 3 : 2, half = wide - 3;
    if (kind === 3) { tower(g, -7, -9, 2.6, 15, look.roofs[0], look); tower(g, 7.5, -9, 2.6, 14, look.roofs[0], look); tower(g, 0, -8, 4.6, 19, null, look); flag(g, 0, -28.6, look); }
    row(-7.5, -half, half, 2.5); if (kind === 2) tower(g, -3, -5.5, 2.1, 14, look.roofs[0], look); row(-3.5, -half, half, 2.7);
    // Mauer vorne herum, mit Tor in der Mitte
    for (const s of [-1, 1]) { poly(g, [s * 3, 3.6, s * half, 0, s * half, -5.4, s * 3, -2], s < 0 ? look.stone : look.dark, look); for (let i = 0; i < 4; i++) { const t = (i + 0.5) / 4, x = s * (3 + (half - 3) * t), y = -2 - 3.4 * t; poly(g, [x - 1, y + 0.2, x + 1, y + 0.2, x + 1, y - 1.5, x - 1, y - 1.5], look.stone, look, 0.55); } }
    for (const s of [-1, 1]) { tower(g, s * half, 0.6, 2.4, 9.5, n > 2 ? look.roofs[1] : null, look); tower(g, s * 4, 4.2, 2, 9, look.roofs[1], look); }
    poly(g, [-2.2, 4, 2.2, 4, 2.2, -1, 0, -3, -2.2, -1], look.lamp ?? look.ink, look);
    if (kind === 2) flag(g, -3, -24, look);
  }
  return c;
}

/** Segelschiff von der Seite, der Bug zeigt nach rechts, der Kiel liegt bei null */
export function drawShip(g: G, pennant: string, dark = false) {
  g.strokeStyle = dark ? '#0c1420' : '#14303f'; g.lineWidth = 0.8; g.lineJoin = 'round';
  const part = (d: string, fill: string) => { const q = new Path2D(d); g.fillStyle = fill; g.fill(q); g.stroke(q); }, sail = dark ? '#7d8290' : '#f6ead0';
  part('M-8 -4H9L6 1H-6Z', dark ? '#4a3a38' : '#8a5f3c'); part('M0 -4V-20', 'none'); part('M0 -18Q8 -13 7 -6H0Z', sail); part('M-1 -16Q-6 -11 -6 -6H-1Z', sail); part('M0 -20L-5 -18.6L0 -17.4Z', pennant);
  if (dark) { g.fillStyle = '#ffc862'; g.beginPath(); g.arc(-6.6, -5.4, 1.1, 0, 7); g.fill(); }
}

/** Nicht jeder tätige Vulkan bricht gerade aus: 0 ruht, 0.5 dampft, 1 raucht kräftig */
const plume = (dice: number) => { const r = (dice * 7.31) % 1; return r < 0.42 ? 0 : r < 0.76 ? 0.5 : 1; };
/** Je Bauart (Schild, Kegel, eingestürzt): halbe Breite, Höhe tätig und erloschen, Krater als Anteil der Breite, wie hohl der Hang ist */
const SHAPES = [[34, 9, 7, 0.09, 1.25], [23, 18, 11, 0.12, 1.75], [29, 11, 8, 0.4, 1.5]];
const FINE = 3, LEAN = 0.44, bergs = new Map<string, HTMLCanvasElement>();
/** Der Berg selbst: ein kleines Höhenfeld mit Rinnen und Krater, schräg von Süden gesehen und von links oben beleuchtet. Sein Fuß läuft in die Karte aus. */
function berg(live: boolean, night: boolean, form: number, white: boolean, cone: number): HTMLCanvasElement {
  const key = [live, night, form, white, cone].join(), old = bergs.get(key);
  if (old) return old;
  const [wide, high, low, hole, hollow] = SHAPES[cone], tall = live ? high : low, W = Math.ceil(wide * 2 * FINE), up = Math.ceil((tall + wide * LEAN + 3) * FINE), H = up + Math.ceil(wide * LEAN * FINE), c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = W; c.height = H;
  const img = g.createImageData(W, H), px = img.data, r = mulberry32(form * 97 + cone * 13 + 3), waves = Array.from({ length: 7 }, (_, i) => [3 + i * 2 + Math.floor(r() * 3), r() * 6.28, 1 / (1.4 + i * 0.55)]);
  // Rinnen laufen vom Gipfel nach unten und werden dabei zahlreicher
  const cuts = (a: number, q: number) => { let v = 0; waves.forEach(([n, p, w], i) => { v += w * Math.sin(a * n + p + q * (i % 2 ? 1.6 : -1.2)) * Math.min(1, q * (2.2 + i * 0.4)); }); return 0.7 - Math.abs(v) * 0.75; };
  const lake = cone === 2 ? tall * 0.5 : -1;
  const z = (x: number, y: number) => {
    const q = Math.hypot(x, y), a = Math.atan2(y, x), jag = hole * (1 + 0.13 * Math.sin(a * 3 + form) + 0.08 * Math.sin(a * 7 + 2 * form)), brim = tall * (1 + 0.05 * Math.sin(a * 2 + form * 1.7) + 0.03 * Math.sin(a * 9 + form));
    if (q >= 1) return 0;
    if (q < jag) return Math.max(lake, brim - (cone === 2 ? tall * 0.75 : tall * 0.22) * (1 - (q / jag) ** 2));
    const t = (q - jag) / (1 - jag); return Math.max(0, brim * (1 - t) ** hollow + cuts(a, q) * tall * 0.10 * Math.sin(Math.PI * Math.min(1, t * 1.15)) * (live ? 1 : 1.35));
  };
  const rock = night ? [66, 72, 94] : live ? [146, 126, 111] : [150, 143, 116], snow = night ? [138, 148, 172] : [246, 249, 252], sea = night ? [34, 60, 88] : [70, 128, 156], e = 0.6 / (wide * FINE);
  for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / (W / 2) - 1; let last = -1;
    for (let k = 0, n = Math.ceil(wide * FINE * 1.6); k <= n; k++) {
      const y = (2 * k) / n - 1, q = Math.hypot(x, y);
      if (q >= 1) { last = -1; continue; }
      const v = z(x, y), row = Math.round(up + (y * wide * LEAN - v) * FINE), dx = (z(x + e, y) - z(x - e, y)) / (2 * e * wide), dy = (z(x, y + e) - z(x, y - e)) / (2 * e * wide), d = Math.hypot(dx, dy, 1), pool = lake > 0 && v <= lake + 0.01 && q < hole;
      const light = pool ? 0.95 : Math.max(0, (0.85 * dx + 0.30 * dy + 0.62) / d), grain = (white ? 0.97 : 0.93) + (white ? 0.05 : 0.14) * ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1), cover = white && !pool ? Math.max(0, Math.min(1, (v / tall - 0.06 + 0.10 * Math.sin(Math.atan2(y, x) * 9 + form)) * 4)) * (d > 1.75 ? 0.6 : 1) : 0;
      const ash = !pool && q < hole * 0.92 ? 0.55 : 1, tone = (0.42 + 0.78 * light) * grain * ash, edge = 1 - Math.max(0, Math.min(1, (q - 0.62 - 0.08 * Math.sin(Math.atan2(y, x) * 5 + form)) / 0.34)), base = pool ? sea : rock;
      for (let m = last < 0 ? row : Math.min(row, last); m <= Math.max(row, last); m++) { if (m < 0 || m >= H) continue; const o = (m * W + i) * 4; for (let h = 0; h < 3; h++) px[o + h] = Math.min(255, (base[h] + (snow[h] - base[h]) * cover) * tone); px[o + 3] = 255 * edge; }
      last = row;
    }
  }
  g.putImageData(img, 0, 0); bergs.set(key, c);
  return c;
}
/** Vulkan mit Krater. Der Fuß liegt etwas unter null, die Mitte bei null. Tätige dampfen, und nachts glüht ihr Krater. */
export function volcano(g: G, live: boolean, night: boolean, dice: number, white = false, cone = 1) {
  const [wide, high, , hole] = SHAPES[cone], c = berg(live, night, Math.floor(dice * 5), white, cone), foot = c.height - Math.ceil(wide * LEAN * FINE);
  g.drawImage(c, -wide, -foot / FINE, c.width / FINE, c.height / FINE);
  const smoke = live ? (cone === 2 ? Math.min(0.5, plume(dice)) : plume(dice)) : 0; if (!smoke) return;
  const top = -high * (cone === 2 ? 0.55 : 0.86), wideHole = wide * hole;
  if (night || smoke === 1) { const s = night ? 20 : 5, glow = g.createRadialGradient(0, top, 0, 0, top, s); glow.addColorStop(0, `rgba(255,140,60,${night ? 0.8 : 0.75})`); glow.addColorStop(0.35, `rgba(225,75,30,${night ? 0.35 : 0.3})`); glow.addColorStop(1, 'rgba(210,60,20,0)'); g.fillStyle = glow; g.save(); if (!night) g.scale(1, 1); g.beginPath(); g.ellipse(0, top, s, night ? s : Math.min(s, wideHole * 0.5), 0, 0, 7); g.fill(); g.restore(); }
  // Aus Schildvulkanen läuft dünne Lava in langen Strömen den Hang hinab
  if (cone === 0 && smoke === 1) { const flow = g.createLinearGradient(2, 0, 20, 0); flow.addColorStop(0, night ? '#ff9a45' : 'rgba(205,85,35,.85)'); flow.addColorStop(1, 'rgba(120,45,25,0)'); g.strokeStyle = flow; g.lineWidth = 0.9; g.lineCap = 'round'; g.beginPath(); g.moveTo(2, top + 1); g.bezierCurveTo(7, top + 2, 10, top + 4, 19 + 3 * dice, top + 9); g.stroke(); }
  // Dampf: ein schmaler Schleier, der aufsteigt, breiter und blasser wird und mit dem Wind abdriftet
  const n = 26, long = smoke === 1 ? 34 : 17;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), x = long * 0.75 * t ** 1.6 + (0.6 + 2.2 * t) * Math.sin(i * 1.3 + dice * 20), y = top - long * t ** 0.8, r = (smoke === 1 ? 1.8 : 1.2) + (smoke === 1 ? 7 : 4) * t, tone = night ? 78 + 30 * t : 150 + 70 * t, o = (smoke === 1 ? 0.34 : 0.24) * (1 - t) ** 0.8, puff = g.createRadialGradient(x, y, 0, x, y, r), hue = (a: number) => `rgba(${Math.round(tone)},${Math.round(tone * 0.985)},${Math.round(tone * (night ? 1.15 : 0.98))},${a})`;
    puff.addColorStop(0, hue(o)); puff.addColorStop(0.5, hue(o * 0.6)); puff.addColorStop(1, hue(0));
    g.fillStyle = puff; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
}

/** Derselbe Vulkan mit der Feder gezeichnet, für Pergament und Tusche */
export function inkVolcano(g: G, ink: string, paper: string, live: boolean, dice: number, cone = 1) {
  if (cone !== 1) return inkFlat(g, ink, paper, live, dice, cone === 2);
  const top = live ? -13 : -8;
  g.lineJoin = g.lineCap = 'round'; g.strokeStyle = ink; g.lineWidth = 1.1;
  g.beginPath(); g.moveTo(-13, 4); g.quadraticCurveTo(-5, 1, -3.4, top); g.quadraticCurveTo(-1.5, top + 1.6, 0, top + 0.6); g.quadraticCurveTo(1.6, top + 1.8, 3.4, top); g.quadraticCurveTo(5, 1, 13, 4);
  g.save(); g.lineTo(9, 5.5); g.lineTo(-9, 5.5); g.closePath(); g.fillStyle = paper; g.fill(); g.restore();
  g.beginPath(); g.moveTo(-13, 4); g.quadraticCurveTo(-5, 1, -3.4, top); g.quadraticCurveTo(-1.5, top + 1.6, 0, top + 0.6); g.quadraticCurveTo(1.6, top + 1.8, 3.4, top); g.quadraticCurveTo(5, 1, 13, 4); g.stroke();
  // Schraffur auf der Schattenseite
  g.lineWidth = 0.7; g.beginPath(); for (let i = 0; i < 5; i++) { const t = i / 4; g.moveTo(1.4 + 1.6 * t, top + 3 + t * 5); g.lineTo(2.6 + 6.6 * t, top + 8 + t * (-top - 5)); } g.stroke();
  if (live) inkSmoke(g, ink, paper, plume(dice), dice, top);
}
function inkSmoke(g: G, ink: string, paper: string, smoke: number, dice: number, top: number) {
  if (!smoke) return;
  // Rauch als aufgerollte Wolke
  g.strokeStyle = ink;
  g.lineWidth = 0.95; g.fillStyle = paper; const lean = 2 + 3 * dice, puffs = smoke === 1 ? 0 : 2;
  for (const [x, y, r] of [[lean + 4, top - 15, 4.4], [lean, top - 11, 3.7], [lean * 0.4, top - 6.6, 2.9], [0, top - 3, 2]].slice(puffs) as [number, number, number][]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.beginPath(); g.arc(x, y, r, 1.9, 6.6); g.stroke(); g.beginPath(); g.arc(x + r * 0.15, y + r * 0.1, r * 0.45, 2.6, 6); g.stroke(); }
}
/** Flacher Schild oder eingestürzter Gipfel mit der Feder */
function inkFlat(g: G, ink: string, paper: string, live: boolean, dice: number, broken: boolean) {
  const top = live ? -7 : -5, r = broken ? 9 : 2.6, w = broken ? 21 : 25;
  g.lineJoin = g.lineCap = 'round'; g.strokeStyle = ink; g.fillStyle = paper; g.lineWidth = 1.1;
  g.beginPath(); g.moveTo(-w, 4); g.bezierCurveTo(-w * 0.6, 2.4, -r - 6, top + 1.6, -r, top); if (!broken) g.quadraticCurveTo(0, top + 1.4, r, top); else g.lineTo(r, top); g.bezierCurveTo(r + 6, top + 1.6, w * 0.6, 2.4, w, 4); g.fill(); g.stroke();
  if (broken) { g.beginPath(); g.ellipse(0, top, r, 2.6, 0, 0, 7); g.fill(); g.stroke(); g.lineWidth = 0.7; g.beginPath(); g.moveTo(-5, top + 0.4); g.quadraticCurveTo(0, top + 1.2, 5, top + 0.4); g.stroke(); }
  g.lineWidth = 0.7; g.beginPath(); for (let i = 0; i < 5; i++) { const t = i / 4; g.moveTo(r + 1 + 6 * t, top + 3.4 + 2 * t); g.lineTo(r + 4 + (w - r - 9) * t, Math.min(3.4, top + 7 + 3 * t)); } g.stroke();
  if (live) inkSmoke(g, ink, paper, broken ? Math.min(0.5, plume(dice)) : plume(dice), dice, top);
}
