/** Das Schlachtfeld schräg von oben: Jede Figur steht für viele Kämpfer. Der Angreifer kommt von unten. */
import { FLANKE, HALT, SCHUSS, STURM, VOR, type Fight } from '../core/history/battle';
import { mulberry32 } from '../core/random';
import { figure, scenery } from './tin';

const DOTS = 130, INK = '#14303f';
interface Dot { s: 0 | 1; k: number; /** Platz in der Aufstellung, quer und nach hinten */ u: number; v: number; j: number; /** Abschnitt, in dem er fällt */ dies: number; wing: number; /** trägt eine Fahne */ flag?: boolean }
interface Spot { x: number; y: number }
/** Reihe je Truppenart, 0 ist vorne */
const ROW = [1, 0, 2.4, 1, 0.5, 3.6, 3];

export class Field {
  private dots: Dot[] = [];
  private g: CanvasRenderingContext2D;
  private land?: HTMLCanvasElement;
  private frame = 0;
  private counted = 0;
  /** Fertig gemalte Figuren, damit die Bewegung flüssig bleibt */
  private tin = new Map<string, HTMLCanvasElement>();
  private unit = 0;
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
      // Drei Fahnen je Heer, bei den Leuten zu Fuß
      const foot = this.dots.filter((d) => d.s === s && d.k !== 3 && d.k !== 5);
      for (const u of [-0.3, 0, 0.3]) { const d = foot.filter((q) => !q.flag).sort((a, b) => Math.abs(a.u - u) + a.v * 0.02 - Math.abs(b.u - u) - b.v * 0.02)[0]; if (d) d.flag = true; }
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
  /** Bild einer Figur, die Füße stehen bei 24, 36 von 48 mal 44 Einheiten */
  private piece(d: Dot, pose: 'steht' | 'liegt'): HTMLCanvasElement {
    const key = `${d.s}${d.k}${d.flag ? 'f' : ''}${pose}`; let c = this.tin.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = Math.ceil(48 * this.unit); c.height = Math.ceil(44 * this.unit);
      const g = c.getContext('2d')!; g.scale(this.unit, this.unit); g.translate(24, 36);
      figure(g, d.k, this.colors[d.s], { back: !d.s, flag: d.flag, down: pose === 'liegt' }); this.tin.set(key, c);
    }
    return c;
  }
  private paint(F: Fight, n: number, t: number) {
    const { canvas: c, g } = this, box = c.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.max(200, Math.round(box.width * dpr)), h = Math.max(200, Math.round(box.height * dpr));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; this.land = undefined; }
    const unit = Math.max(1.05 * dpr, Math.min(w * 0.7, h) * 0.0043);
    if (unit !== this.unit) { this.unit = unit; this.tin.clear(); }
    this.land ??= scenery(F.told.field, !!F.told.walls, w, h, unit, this.seed);
    g.drawImage(this.land, 0, 0);
    const ease = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, x = F.rounds[n], put = (d: Dot, p: Spot, pose: 'steht' | 'liegt') => g.drawImage(this.piece(d, pose), Math.round(p.x - 24 * unit), Math.round(p.y - 36 * unit));
    const falls = (d: Dot) => d.dies < n || (d.dies === n && t > 0.45 + d.j * 0.5), up: { d: Dot; p: Spot; far: number }[] = [];
    // Gefallene bleiben liegen, wo sie standen
    g.globalAlpha = 0.72;
    for (const d of this.dots) {
      const a = this.at(F, d, n - 1), b = this.at(F, d, n), p = { x: (a.x + (b.x - a.x) * ease) * w, y: (a.y + (b.y - a.y) * ease) * h };
      if (!falls(d)) up.push({ d, p, far: Math.hypot((b.x - a.x) * w, (b.y - a.y) * h) });
      else if (d.dies === n) put(d, p, 'liegt');
      else { const q = this.at(F, d, d.dies); put(d, { x: q.x * w, y: q.y * h }, 'liegt'); }
    }
    g.globalAlpha = 1;
    const run = t < 1 ? 4 * t * (1 - t) : 0;
    // Staub hinter allem, was weit läuft
    if (run > 0.05) for (const { d, p, far } of up) if (far > h * 0.08 && (d.k === 3 || d.j < 0.3)) {
      g.fillStyle = `rgba(236,224,196,${0.3 * run})`; g.beginPath(); g.ellipse(p.x + (d.j - 0.5) * 8 * unit, p.y + (d.s ? -1 : 2) * unit, (5 + 5 * d.j) * unit, (2 + 2 * d.j) * unit, 0, 0, 7); g.fill();
    }
    // Wer weiter unten steht, steht weiter vorne
    up.sort((a, b) => a.p.y - b.p.y);
    for (const { d, p, far } of up) put(d, { x: p.x, y: p.y - (far > unit * 4 && d.k !== 5 ? Math.abs(Math.sin(t * 22 + d.j * 9)) * run * 1.8 * unit : 0) }, 'steht');
    if (!x || t >= 1) return;
    // Pfeile, Steine und Zauber fliegen im Bogen
    if (t > 0.12 && t < 0.9) for (const { d, p } of up) if ([2, 5, 6].includes(d.k) && (x.orders[d.s] === SCHUSS || d.j < 0.35)) {
      const f = (t * 3 + d.j) % 1, to = (d.s ? 0.55 : F.told.walls ? 0.2 : 0.38) * h, from = p.y - 8 * unit, high = h * (d.k === 5 ? 0.16 : 0.1), spot = (q: number) => ({ x: p.x + (d.j - 0.5) * 16 * unit * q, y: from + (to - from) * q - Math.sin(q * Math.PI) * high }), q = spot(f), o = spot(Math.max(0, f - 0.035));
      g.fillStyle = 'rgba(20,48,63,.2)'; g.beginPath(); g.ellipse(q.x, from + (to - from) * f + 8 * unit, 1.6 * unit, 0.8 * unit, 0, 0, 7); g.fill();
      if (d.k === 2) { const l = Math.hypot(q.x - o.x, q.y - o.y) || 1, e = (6 * unit) / l; g.strokeStyle = INK; g.lineWidth = 0.9 * unit; g.beginPath(); g.moveTo(q.x, q.y); g.lineTo(q.x - (q.x - o.x) * e, q.y - (q.y - o.y) * e); g.stroke(); }
      else if (d.k === 5) { g.fillStyle = '#6d6a62'; g.strokeStyle = INK; g.lineWidth = 0.6 * unit; g.beginPath(); g.arc(q.x, q.y, 2.2 * unit, 0, 7); g.fill(); g.stroke(); }
      else { const glow = g.createRadialGradient(q.x, q.y, 0, q.x, q.y, 6 * unit); glow.addColorStop(0, '#fff'); glow.addColorStop(0.3, 'rgba(150,120,255,.9)'); glow.addColorStop(1, 'rgba(106,76,226,0)'); g.fillStyle = glow; g.beginPath(); g.arc(q.x, q.y, 6 * unit, 0, 7); g.fill(); }
    }
    // Klingen blitzen, wo die Reihen aufeinandertreffen
    if (t > 0.6 && x.orders.some((o) => o === VOR || o === STURM || o === FLANKE)) for (const { d, p } of up) if (d.v < 1.2 && d.k !== 2 && !(d.s && F.told.walls) && (d.j * 7 + t * 5) % 1 < 0.16) {
      const e = (2 + 2 * d.j) * unit, X = p.x + 3 * unit, Y = p.y - 9 * unit;
      g.strokeStyle = '#fffbe6'; g.lineWidth = 0.9 * unit; g.beginPath(); g.moveTo(X - e, Y); g.lineTo(X + e, Y); g.moveTo(X, Y - e); g.lineTo(X, Y + e); g.stroke();
    }
  }
}
/** Zeichen einer Truppenart für die Legende */
export function sign(k: number): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = c.height = 66; c.className = 'sign'; g.scale(2.6, 2.6); g.translate(k === 5 ? 12.5 : 12, 22); figure(g, k, '#7d93a0', {});
  return c;
}
