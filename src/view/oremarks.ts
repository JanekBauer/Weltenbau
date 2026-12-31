/** Zeichen der Bodenschätze: Metall als Klumpen, Kohle als Brocken, Salz als Würfel, Edelsteine geschliffen, Sternerz als Stern */
type G = CanvasRenderingContext2D;
const INK = 'rgba(20,48,63,.85)';
/** Klumpen: Fläche, Licht, Schatten */
const LUMPS: Record<number, [string, string, string]> = { 2: ['#7c4a38', '#b27a5e', '#4b2a20'], 3: ['#c46a34', '#f0a56b', '#7e3b17'], 4: ['#c3ced4', '#ffffff', '#84949d'], 5: ['#e3b52a', '#fff0a0', '#a3770f'], 6: ['#33373c', '#747c85', '#15181b'] };
/** Zeichnet das Zeichen der Art `ore` um den Nullpunkt, etwa `r` groß */
export function oreMark(g: G, ore: number, r: number) {
  const k = r / 9, poly = (p: number[], fill: string) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) if (i) g.lineTo(p[i] * k, p[i + 1] * k); else g.moveTo(p[0] * k, p[1] * k); g.closePath(); g.fillStyle = fill; g.fill(); };
  const edge = (p: number[]) => { poly(p, 'rgba(0,0,0,0)'); g.strokeStyle = INK; g.lineWidth = 1.1; g.lineJoin = 'round'; g.stroke(); };
  if (LUMPS[ore]) {
    const [mid, light, dark] = LUMPS[ore], rim = ore === 6 ? [-9, 2, -6, -6, 0, -9, 7, -6, 9, 1, 5, 7, -4, 8] : [-9, 1, -7, -5, -2, -8, 4, -7, 9, -2, 8, 4, 3, 8, -5, 7];
    poly(rim, mid);
    if (ore === 6) { poly([-6, -6, 0, -9, 1, -2, -4, 0], light); poly([1, -2, 9, 1, 5, 7, -4, 8, -4, 0], dark); }
    else { poly([-7, -5, -2, -8, 4, -7, 1, -3, -4, -2], light); poly([1, -3, 4, -7, 9, -2, 8, 4, 4, 1], mid); poly([8, 4, 3, 8, -5, 7, -9, 1, -2, 3, 4, 1], dark); g.globalAlpha = 0.9; poly([-4.5, -5.2, -2, -6.4, -1.5, -5, -3.6, -4.2], '#fff'); g.globalAlpha = 1; }
    edge(rim);
  } else if (ore === 7) {
    poly([-8, -3, 0, -8, 8, -3, 0, 1], '#ffffff'); poly([-8, -3, 0, 1, 0, 9, -8, 4], '#e3ecf0'); poly([8, -3, 0, 1, 0, 9, 8, 4], '#b9c9d1');
    edge([-8, -3, 0, -8, 8, -3, 8, 4, 0, 9, -8, 4]);
  } else if (ore === 8) {
    poly([-9, -3, -5, -8, 5, -8, 9, -3, 0, 9], '#b0469f'); poly([-5, -8, 5, -8, 3, -3, -3, -3], '#f0b6e6'); poly([-9, -3, -5, -8, -3, -3], '#d983cb'); poly([3, -3, 9, -3, 0, 9], '#7c2672'); poly([-9, -3, -3, -3, 0, 9], '#c45bb3');
    edge([-9, -3, -5, -8, 5, -8, 9, -3, 0, 9]);
  } else if (ore === 9) {
    const p: number[] = []; for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 - Math.PI / 2, q = i % 2 ? 4 : 10; p.push(Math.cos(a) * q, Math.sin(a) * q); }
    const glow = g.createRadialGradient(0, 0, 0, 0, 0, 14 * k); glow.addColorStop(0, 'rgba(120,200,255,.8)'); glow.addColorStop(1, 'rgba(120,200,255,0)'); g.fillStyle = glow; g.beginPath(); g.arc(0, 0, 14 * k, 0, 7); g.fill();
    poly(p, '#2a86d8'); for (let i = 0; i < 20; i += 4) poly([0, 0, p[i], p[i + 1], p[(i + 2) % 20], p[(i + 3) % 20]], '#8fd0ff');
    edge(p);
  }
}
/** Dasselbe Zeichen als kleines Bild für die Legende */
export function oreIcon(ore: number, size = 22): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = c.height = size * 2; c.style.width = c.style.height = `${size}px`; c.className = 'oreicon';
  g.scale(2, 2); g.translate(size / 2, size / 2); oreMark(g, ore, size * 0.4);
  return c;
}
