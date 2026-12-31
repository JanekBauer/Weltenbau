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

/** Vulkan mit Krater. Der Fuß liegt etwas unter null, die Mitte bei null. Tätige rauchen, und nachts glüht ihr Krater. */
/** Nicht jeder tätige Vulkan bricht gerade aus: 0 ruht, 0.5 dampft, 1 raucht kräftig */
const plume = (dice: number) => { const r = (dice * 7.31) % 1; return r < 0.42 ? 0 : r < 0.76 ? 0.5 : 1; };
/** Umriss je Bauart: halbe Breite, Gipfel tätig und erloschen, halber Krater */
const SHAPES = [[36, -8, -6, 3.6], [25, -14, -9, 4.2], [31, -8, -6, 12]];
export function volcano(g: G, live: boolean, night: boolean, dice: number, white = false, cone = 1) {
  const [light, mid, dark, deep] = night ? ['#565c70', '#3e4358', '#2b3044', '#1b1e2d'] : live ? ['#a5907f', '#836d60', '#5f4d47', '#3a2d2b'] : ['#aaa285', '#8b866b', '#686551', '#57533f'];
  // Erloschene sind abgetragen und flacher
  const [wide, high, low, rim] = SHAPES[cone], top = live ? high : low, flat = cone !== 1, sx = wide / 25;
  // Hang mit weichem Fuß, damit er in den Berg übergeht
  const slope = g.createLinearGradient(-22, 0, 22, 0); slope.addColorStop(0, light); slope.addColorStop(0.42, mid); slope.addColorStop(0.62, dark); slope.addColorStop(1, dark);
  g.save(); g.beginPath(); g.moveTo(-wide, 5);
  if (flat) { g.bezierCurveTo(-wide * 0.7, 3, -rim - 9, top + 2, -rim, top); g.quadraticCurveTo(0, top + 1.6, rim, top); g.bezierCurveTo(rim + 9, top + 2, wide * 0.7, 3, wide, 5); }
  else { g.bezierCurveTo(-14, 3, -9, -7, -rim, top); g.quadraticCurveTo(0, top + 1.6, rim, top); g.bezierCurveTo(9, -7, 14, 3, wide, 5); }
  g.quadraticCurveTo(0, 10, -wide, 5); g.closePath(); g.fillStyle = slope; g.fill(); g.clip();
  g.lineWidth = 0.7; g.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9 - 0.5; g.strokeStyle = t < 0 ? `rgba(40,30,30,${0.18 + 0.1 * (i % 2)})` : `rgba(255,240,225,${night ? 0.05 : 0.10 + 0.06 * (i % 2)})`; g.beginPath(); g.moveTo(t * 1.7 * rim, top + 2); g.quadraticCurveTo(t * (flat ? 2.2 * rim + 20 : 15), flat ? 0 : -3, t * 1.84 * wide, 7); g.stroke(); }
  if (white && cone !== 2) {
    g.scale(sx, 1);
    const cap = g.createLinearGradient(-9, 0, 9, 0); cap.addColorStop(0, night ? '#98a2ba' : '#ffffff'); cap.addColorStop(1, night ? '#5d6780' : '#c3cfdb');
    const y = top * 0.42; g.fillStyle = cap; g.beginPath(); g.moveTo(-14, y); g.lineTo(-8.6, y); g.lineTo(-5.6, y - 2.6); g.lineTo(-3.4, y + 1.2); g.lineTo(-0.9, y - 2); g.lineTo(1.6, y + 1.6); g.lineTo(4, y - 2.2); g.lineTo(6.4, y + 0.6); g.lineTo(14, y - 1); g.lineTo(6, top - 3); g.lineTo(-6, top - 3); g.fill();
  }
  g.restore();
  g.beginPath(); g.ellipse(0, top, rim, rim * (cone === 2 ? 0.28 : 0.33), 0, 0, 7); g.fillStyle = deep; g.fill(); g.lineWidth = 0.7; g.strokeStyle = light; g.stroke();
  // In eingestürzten Gipfeln sammelt sich Regen zu einem runden See
  if (cone === 2) { g.beginPath(); g.ellipse(0, top + 0.9, rim * 0.8, rim * 0.17, 0, 0, 7); g.fillStyle = night ? '#24405e' : '#3f86a8'; g.fill(); if (live) { g.beginPath(); g.moveTo(-1, top + 1.6); g.lineTo(2, top - 0.8); g.lineTo(5, top + 1.6); g.closePath(); g.fillStyle = mid; g.fill(); } }
  const smoke = live ? (cone === 2 ? Math.min(0.5, plume(dice)) : plume(dice)) : 0; if (!smoke) return;
  g.translate(0, top + 14);
  if (night) { const glow = g.createRadialGradient(0, -14, 0, 0, -14, 24); glow.addColorStop(0, 'rgba(255,150,60,.75)'); glow.addColorStop(0.3, 'rgba(240,80,30,.35)'); glow.addColorStop(1, 'rgba(220,60,20,0)'); g.fillStyle = glow; g.fillRect(-24, -39, 48, 48); }
  if (cone !== 2) { g.beginPath(); g.ellipse(0, -13.9, 2.9, 0.8, 0, 0, 7); g.fillStyle = night ? '#ffc05a' : '#f0732e'; g.fill(); }
  // Aus Schildvulkanen läuft dünne Lava in langen Strömen den Hang hinab
  if (cone === 0) { g.strokeStyle = night ? '#ff8a3a' : '#d9541f'; g.lineWidth = 1; g.beginPath(); g.moveTo(1.5, -13.4); g.bezierCurveTo(7, -12, 11, -11.4, 15 + 4 * dice, -9); if (smoke === 1) { g.moveTo(-2, -13.3); g.bezierCurveTo(-7, -11.6, -9, -10.4, -13, -8.6); } g.stroke(); }
  else if (smoke === 1) { g.strokeStyle = night ? '#ff8a3a' : '#e0622a'; g.lineWidth = 1.1; g.beginPath(); g.moveTo(1.2, -12.8); g.quadraticCurveTo(2.6, -8, 5.4 + 2 * dice, -4); g.stroke(); }
  // Rauch: Ballen, die nach oben größer und blasser werden und mit dem Wind abdriften
  g.translate(0, -14); g.scale(smoke === 1 ? 1 : 0.6, smoke === 1 ? 1 : 0.62); g.translate(0, 14);
  for (let i = 0; i < 15; i++) {
    const t = i / 14, x = 24 * t ** 1.7 + 2.6 * Math.sin(i * 1.9 + dice * 20) * (0.25 + t), y = -15.5 - 40 * t ** 0.85, r = 2.6 + 9.5 * t, tone = night ? 62 + 30 * t : 112 + 96 * t, warm = Math.max(0, 1 - 4 * t) * (night ? 1 : 0.4);
    const c = (l: number, o: number) => `rgba(${Math.round(Math.min(255, l + 130 * warm))},${Math.round(l + 25 * warm)},${Math.round(l + (night ? 16 : 5))},${o})`, o = 0.85 * (1 - t) ** 0.6, puff = g.createRadialGradient(x - r * 0.35, y - r * 0.35, 0, x, y, r);
    puff.addColorStop(0, c(tone + 30, o)); puff.addColorStop(0.65, c(tone, o * 0.8)); puff.addColorStop(1, c(tone, 0));
    g.fillStyle = puff; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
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
