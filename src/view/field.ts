/** Das Schlachtfeld von oben: Jeder Punkt steht für viele Kämpfer. Der Angreifer kommt von unten. */
import { FLANKE, HALT, SCHUSS, STURM, VOR, type Fight } from '../core/history/battle';
import { mulberry32 } from '../core/random';

const DOTS = 150, INK = '#14303f', PAPER = '#f7fafa';
interface Dot { s: 0 | 1; k: number; /** Platz in der Aufstellung, quer und nach hinten */ u: number; v: number; j: number; /** Abschnitt, in dem er fällt */ dies: number; wing: number }
interface Spot { x: number; y: number }
/** Reihe je Truppenart, 0 ist vorne */
const ROW = [1, 0, 2.4, 1, 0.5, 3.6, 3];

export class Field {
  private dots: Dot[] = [];
  private g: CanvasRenderingContext2D;
  private land?: HTMLCanvasElement;
  private frame = 0;
  private counted = 0;
  constructor(readonly canvas: HTMLCanvasElement, private colors: [string, string], private seed: number) { this.g = canvas.getContext('2d')!; }

  /** Stellt beide Heere auf. */
  muster(F: Fight) {
    const r = mulberry32(this.seed), most = Math.max(...F.told.men, 1);
    this.dots = []; this.land = undefined; this.counted = 0;
    for (const s of [0, 1] as const) {
      const all = Math.max(18, DOTS * (F.told.men[s] / most) ** 0.7), rows = new Map<number, Dot[]>();
      F.told.mix[s].forEach((share, k) => {
        const n = share > 0 ? Math.max(share > 1 ? 2 : 1, Math.round((all * share) / 100)) : 0;
        for (let i = 0; i < n; i++) {
          const d: Dot = { s, k, u: 0, v: ROW[k] + (k === 3 ? 0 : (i % 2) * 0.55), j: r(), dies: Infinity, wing: k === 3 ? (i % 2 ? 1 : -1) : 0 };
          this.dots.push(d);
          const key = k === 3 ? 100 + d.wing : d.v; rows.set(key, [...(rows.get(key) ?? []), d]);
        }
      });
      // Die Reiter stehen auf beiden Flügeln, alle übrigen in Reihen über die Mitte verteilt
      for (const [key, list] of rows) list.forEach((d, i) => { if (key > 50) { d.u = d.wing * (0.74 + 0.05 * (i % 4)); d.v = 0.3 + Math.floor(i / 4) * 0.55; } else { const wide = Math.min(0.62, 0.05 + list.length * 0.022); d.u = list.length === 1 ? 0 : -wide + (2 * wide * i) / (list.length - 1); } });
    }
    this.count(F);
  }
  /** Bestimmt, welche Punkte in den gespielten Abschnitten fallen. */
  private count(F: Fight) {
    for (; this.counted < F.rounds.length; this.counted++) {
      const x = F.rounds[this.counted];
      for (const s of [0, 1] as const) x.lost[s].forEach((_, k) => {
        const mine = this.dots.filter((d) => d.s === s && d.k === k), start = (F.told.mix[s][k] / 100) * F.told.men[s];
        const gone = F.rounds.slice(0, this.counted + 1).reduce((a, q) => a + q.lost[s][k], 0), want = Math.min(mine.length, Math.round((gone / Math.max(1, start)) * mine.length));
        const live = mine.filter((d) => d.dies === Infinity).sort((a, b) => a.v - b.v || a.j - b.j);
        for (let n = mine.length - live.length; n < want; n++) live.shift()!.dies = this.counted;
      });
    }
  }
  /** Wo ein Punkt nach Abschnitt `n` steht (−1 = Aufstellung). */
  private at(F: Fight, d: Dot, n: number): Spot {
    const walls = F.told.walls, dir = d.s ? -1 : 1, base = d.s ? (walls ? 0.2 : 0.27) : 0.74, gap = 0.043;
    const home = { x: 0.5 + d.u * 0.46, y: base + dir * d.v * gap };
    if (n < 0) return home;
    const x = F.rounds[Math.min(n, F.rounds.length - 1)], o = x.orders[d.s], over = F.winner !== undefined && n >= F.rounds.length - 1;
    const line = walls ? 0.335 : 0.5, wob = (d.j - 0.5) * 0.03, sway = Math.sin((n + 1) * 2.3 + d.j * 6) * 0.012;
    if (over && F.winner !== d.s) return { x: home.x + (home.x - 0.5) * 0.35 + wob * 3, y: d.s ? (walls ? 0.02 + d.j * 0.12 : -0.04 + d.j * 0.13) : 0.92 + d.j * 0.13 };
    if (over && F.winner === 0) return { x: 0.5 + d.u * 0.4, y: (walls ? 0.23 : 0.33) + d.v * gap + wob };
    if (over) return { x: home.x, y: home.y + wob };
    // Hinter Mauern bleibt stehen, wer nicht ausfällt
    const front = d.s ? (walls && o !== STURM && o !== FLANKE ? base : line - 0.022) : line + 0.022;
    if (d.k === 3 && o === FLANKE) return { x: 0.5 + d.wing * (0.36 - 0.05 * (d.v % 1)) + wob, y: d.s ? 0.62 + d.v * 0.03 : (walls ? 0.36 : 0.3) - d.v * 0.02 };
    const melee = d.k === 0 || d.k === 1 || d.k === 4 || d.k === 3;
    const y = (o === VOR || o === STURM) && (melee || o === STURM) ? front + dir * d.v * gap * (o === STURM ? 0.55 : 0.75) : o === SCHUSS && !melee ? front + dir * (0.09 + d.v * gap * 0.6) : (home.y + front + dir * d.v * gap) / 2 + (o === HALT ? dir * 0.05 : 0);
    return { x: home.x + sway, y: y + wob * 0.5 };
  }
  stop() { cancelAnimationFrame(this.frame); }
  /** Zeigt den Abschnitt `n`, mit Bewegung vom vorigen her. */
  show(F: Fight, n: number, move: boolean): Promise<void> {
    this.stop(); this.count(F);
    return new Promise((done) => {
      if (!move) { this.paint(F, n, 1); done(); return; }
      const t0 = performance.now(), tick = () => { const t = Math.min(1, (performance.now() - t0) / 1500); this.paint(F, n, t); if (t < 1 && this.canvas.isConnected) this.frame = requestAnimationFrame(tick); else done(); };
      tick();
    });
  }
  private paint(F: Fight, n: number, t: number) {
    const { canvas: c, g } = this, box = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(200, Math.round(box.width * dpr)), h = Math.max(200, Math.round(box.height * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.land = undefined; }
    this.land ??= this.ground(F, w, h);
    g.drawImage(this.land, 0, 0);
    const ease = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, size = Math.max(2.4 * dpr, Math.min(w, h) * 0.0085), now = new Map<Dot, Spot>();
    for (const d of this.dots) { const a = this.at(F, d, n - 1), b = this.at(F, d, n); now.set(d, { x: (a.x + (b.x - a.x) * ease) * w, y: (a.y + (b.y - a.y) * ease) * h }); }
    // Gefallene bleiben liegen, wo sie standen
    g.globalAlpha = 0.45; g.lineWidth = dpr * 1.3; g.lineCap = 'round';
    for (const d of this.dots) if (d.dies < n || (d.dies === n && t > 0.45 + d.j * 0.5)) {
      const p = this.at(F, d, d.dies), q = d.dies === n ? now.get(d)! : { x: p.x * w, y: p.y * h }, e = size * 0.7;
      g.strokeStyle = this.colors[d.s]; g.beginPath(); g.moveTo(q.x - e, q.y - e); g.lineTo(q.x + e, q.y + e); g.moveTo(q.x + e, q.y - e); g.lineTo(q.x - e, q.y + e); g.stroke();
    }
    g.globalAlpha = 1;
    const x = F.rounds[n];
    if (x && t > 0.12 && t < 0.9) for (const d of this.dots) if ([2, 5, 6].includes(d.k) && d.dies >= n && (x.orders[d.s] === SCHUSS || d.j < 0.35)) {
      const f = (t * 3 + d.j) % 1, p = now.get(d)!, to = (d.s ? 0.55 : F.told.walls ? 0.24 : 0.38) * h, y = p.y + (to - p.y) * f, bend = Math.sin(f * Math.PI) * h * 0.03;
      g.fillStyle = d.k === 6 ? '#6a4ce2' : d.k === 5 ? INK : PAPER; g.strokeStyle = INK; g.lineWidth = dpr * 0.6; g.beginPath(); g.arc(p.x + bend, y, dpr * (d.k === 2 ? 1.1 : 2.4), 0, 7); g.fill(); if (d.k !== 5) g.stroke();
    }
    for (const d of this.dots) if (d.dies > n || (d.dies === n && t <= 0.45 + d.j * 0.5)) {
      const p = now.get(d)!;
      g.fillStyle = this.colors[d.s]; g.strokeStyle = INK; g.lineWidth = dpr * 1.1;
      shape(g, d.k, p.x, p.y, size); g.fill(); g.stroke();
    }
  }
  private ground(F: Fight, w: number, h: number): HTMLCanvasElement {
    const c = document.createElement('canvas'), g = c.getContext('2d')!, r = mulberry32(this.seed + 9), f = F.told.field, u = Math.min(w, h);
    c.width = w; c.height = h;
    g.fillStyle = ['#c3cf8f', '#cfc7ae', '#a9c08a'][f]; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.07)' : 'rgba(20,48,63,.045)'; g.beginPath(); g.ellipse(r() * w, r() * h, u * (0.03 + 0.1 * r()), u * (0.015 + 0.03 * r()), r() * 3, 0, 7); g.fill(); }
    // Bäume oder Felsen am Rand, vereinzelt auch im Feld
    const n = [14, 34, 62][f];
    for (let i = 0; i < n; i++) {
      const side = r() < 0.72, x = (side ? (r() < 0.5 ? r() * 0.1 : 1 - r() * 0.1) : r()) * w, y = (0.36 + r() * 0.6) * h, s = u * (0.012 + 0.012 * r());
      if (f === 1) { g.fillStyle = '#8f8a7c'; g.beginPath(); g.moveTo(x - s * 1.6, y + s); g.lineTo(x - s * 0.4, y - s * 1.6); g.lineTo(x + s * 1.7, y + s); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.moveTo(x - s * 0.4, y - s * 1.6); g.lineTo(x - s * 1.6, y + s); g.lineTo(x - s * 0.5, y + s); g.fill(); }
      else { g.fillStyle = 'rgba(20,48,63,.18)'; g.beginPath(); g.arc(x + s * 0.4, y + s * 0.5, s, 0, 7); g.fill(); g.fillStyle = r() < 0.5 ? '#5f8f4a' : '#4c7a44'; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
    }
    if (F.told.walls) {
      const y = 0.29 * h, tall = u * 0.028;
      g.fillStyle = '#d9d2c0'; g.fillRect(0, 0, w, y);
      for (let i = 0; i < 90; i++) { const x = r() * w, v = r() * 0.13 * h, s = u * (0.018 + 0.016 * r()); g.fillStyle = ['#b5673f', '#a8714c', '#c07a3e', '#8d6b56'][i % 4]; g.fillRect(x, v, s * 1.4, s); g.strokeStyle = 'rgba(20,48,63,.35)'; g.lineWidth = 1; g.strokeRect(x, v, s * 1.4, s); }
      g.fillStyle = '#7c7a73'; g.fillRect(0, y, w, tall); g.fillStyle = '#a5a297'; g.fillRect(0, y, w, tall * 0.45);
      g.fillStyle = '#7c7a73'; for (let x = 0; x < w; x += tall * 1.1) g.fillRect(x, y - tall * 0.35, tall * 0.6, tall * 0.4);
      for (const p of [0.08, 0.36, 0.64, 0.92]) { g.fillStyle = '#8f8d84'; g.strokeStyle = INK; g.lineWidth = Math.max(1, u * 0.003); g.beginPath(); g.arc(p * w, y + tall / 2, tall * 1.05, 0, 7); g.fill(); g.stroke(); }
      g.fillStyle = '#5c3a20'; g.fillRect(0.5 * w - tall, y - 1, tall * 2, tall + 2);
    }
    return c;
  }
}
/** Form je Truppenart, damit man sie auch ohne Farbe unterscheidet */
function shape(g: CanvasRenderingContext2D, k: number, x: number, y: number, r: number) {
  g.beginPath();
  if (k === 1) { g.moveTo(x, y - r * 1.25); g.lineTo(x + r, y + r * 0.8); g.lineTo(x - r, y + r * 0.8); g.closePath(); }
  else if (k === 2) { g.moveTo(x, y + r * 1.15); g.lineTo(x + r, y - r * 0.8); g.lineTo(x - r, y - r * 0.8); g.closePath(); }
  else if (k === 3) { g.moveTo(x, y - r * 1.4); g.lineTo(x + r * 1.15, y); g.lineTo(x, y + r * 1.4); g.lineTo(x - r * 1.15, y); g.closePath(); }
  else if (k === 4) g.rect(x - r, y - r, 2 * r, 2 * r);
  else if (k === 5) g.rect(x - r * 1.7, y - r, 3.4 * r, 2 * r);
  else if (k === 6) { for (let i = 0; i < 10; i++) { const a = (i / 5) * Math.PI - Math.PI / 2, q = i % 2 ? r * 0.65 : r * 1.55; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
  else g.arc(x, y, r, 0, 7);
}
/** Zeichen einer Truppenart für die Legende */
export function sign(k: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 40; c.className = 'sign'; shape(g, k, 20, 20, 10); g.fillStyle = INK; g.fill();
  return c;
}
