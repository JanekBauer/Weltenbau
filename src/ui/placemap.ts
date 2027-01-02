/** Schreibt die Namen der Natur auf die Karte: Flüsse entlang ihres Laufs, Gebirge und Meere weit gesperrt über ihre ganze Länge. */
import { PlaceKind as K, isMark, isWater, type Place } from '../core/places';
import { signReach } from '../core/course';
import type { Vec3 } from '../core/vec';
import type { Camera } from '../view/camera';
import { STYLES } from '../view/styles';
import type { Atlasse } from './places';

type Box = [number, number, number, number];
/** Was auf die Karte kommt: alles, nur die Namen des Wassers für die ruhigen Flächenkarten, oder nichts */
export type Naming = 'alles' | 'wasser' | 'nichts';
interface Look { size: number; most: number; wide: number; tone: [string, string]; weight: number; rank: number }
/** Schriftgröße in Bildpunkten, größte Sperrung als Vielfaches der Schrift, Farbe auf hellem und auf dunklem Grund, Vorrang */
const LOOKS: Record<number, Look> = {
  [K.Kontinent]: { size: 19, most: 26, wide: 1.5, tone: ['#3a3224', '#efe7d2'], weight: 700, rank: 6 },
  [K.Ozean]: { size: 17, most: 24, wide: 0.9, tone: ['#1d4f68', '#a9d3e6'], weight: 500, rank: 7 },
  [K.Meer]: { size: 14, most: 20, wide: 0.6, tone: ['#1d4f68', '#a9d3e6'], weight: 500, rank: 5 },
  [K.See]: { size: 12, most: 15, wide: 0.15, tone: ['#1d4f68', '#a9d3e6'], weight: 500, rank: 2 },
  [K.Fluss]: { size: 12, most: 15, wide: 0.12, tone: ['#1b5474', '#a9d3e6'], weight: 500, rank: 2.5 },
  [K.Gebirge]: { size: 13, most: 19, wide: 0.7, tone: ['#5b3517', '#f0d2b0'], weight: 700, rank: 4 },
  [K.Wueste]: { size: 13, most: 18, wide: 0.6, tone: ['#7a4a12', '#f3d9a4'], weight: 500, rank: 3 },
  [K.Wald]: { size: 12, most: 16, wide: 0.4, tone: ['#23482c', '#bfe0b8'], weight: 500, rank: 1.5 },
  [K.Sumpf]: { size: 12, most: 15, wide: 0.4, tone: ['#2f4b3c', '#bfe0c8'], weight: 500, rank: 1 },
  [K.Insel]: { size: 12, most: 16, wide: 0.3, tone: ['#3a3224', '#efe7d2'], weight: 700, rank: 2.2 },
  [K.Halbinsel]: { size: 13, most: 18, wide: 0.5, tone: ['#3a3224', '#efe7d2'], weight: 700, rank: 2.6 },
  [K.Bucht]: { size: 13, most: 17, wide: 0.3, tone: ['#1d4f68', '#a9d3e6'], weight: 500, rank: 3 },
  [K.Meerenge]: { size: 11, most: 14, wide: 0.1, tone: ['#1d4f68', '#a9d3e6'], weight: 500, rank: 2 },
  [K.Landenge]: { size: 11, most: 14, wide: 0.1, tone: ['#3a3224', '#efe7d2'], weight: 700, rank: 2 },
  [K.Hochebene]: { size: 13, most: 18, wide: 0.7, tone: ['#6b4524', '#ecd0b0'], weight: 500, rank: 2.4 },
  [K.Tiefebene]: { size: 13, most: 18, wide: 0.7, tone: ['#4b5a28', '#dbe3b4'], weight: 500, rank: 2.1 },
  [K.Inselgruppe]: { size: 13, most: 17, wide: 0.6, tone: ['#3a3224', '#efe7d2'], weight: 700, rank: 2.4 },
  [K.Gipfel]: { size: 11, most: 13, wide: 0, tone: ['#5b3517', '#f0d2b0'], weight: 700, rank: 0.45 },
  [K.Pass]: { size: 11, most: 12, wide: 0, tone: ['#5b3517', '#f0d2b0'], weight: 500, rank: 0.4 },
  [K.Eis]: { size: 13, most: 18, wide: 0.7, tone: ['#2b5d78', '#d5edf7'], weight: 500, rank: 2.6 },
  [K.Grasland]: { size: 12, most: 16, wide: 0.5, tone: ['#5d5418', '#ece2ab'], weight: 500, rank: 1.3 },
  [K.Tundra]: { size: 12, most: 16, wide: 0.5, tone: ['#4a554c', '#d3dccf'], weight: 500, rank: 1.3 },
  [K.Riff]: { size: 11, most: 14, wide: 0.2, tone: ['#a03a4a', '#ffc4bd'], weight: 500, rank: 0.9 },
  [K.Vulkan]: { size: 11, most: 13, wide: 0, tone: ['#8a2a14', '#ffb59c'], weight: 700, rank: 0.5 },
};
const FACE = 'Alegreya, Georgia, serif';

export class PlaceMap {
  private g: CanvasRenderingContext2D;
  private spots: { id: number; at: [number, number, number][] }[] = [];
  constructor(canvas: HTMLCanvasElement, private cam: Camera) {
    this.g = canvas.getContext('2d')!;
    // Solange die Schrift noch lädt, gelten die Breiten einer Ersatzschrift
    document.fonts?.addEventListener?.('loadingdone', () => this.known.clear());
  }

  /** `taken`: Flächen, die schon mit Städten und anderen Namen belegt sind */
  draw(A: Atlasse | null, o: { show: Naming; style: number; dark?: boolean; taken: Box[]; chosen?: number; more?: number }) {
    this.spots = [];
    if (!A) return;
    const { g, cam } = this, near = cam.kmPerPx, look = STYLES[o.style], night = look.key === 'nacht' || !!o.dark, boxes = [...o.taken], chosen = A.places.byId.get(o.chosen ?? -1);
    if (chosen) this.course(chosen.kind === K.Fluss ? [chosen.path] : this.rim(A, chosen), look.mark, look.halo, chosen.kind !== K.Fluss);
    if (chosen && (chosen.kind === K.Vulkan || isMark(chosen.kind))) this.target(chosen, look.mark, look.halo);
    if (o.show === 'nichts' && !chosen) return;
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const list = this.order(A).filter(({ p, reach }) => p === chosen || reach / near > (p.kind === K.Wald || p.kind === K.Grasland || p.kind === K.Tundra ? 150 : p.kind === K.Fluss ? 90 : 26) && (o.show === 'alles' || (isWater(p.kind) && p.kind !== K.Fluss) || p === chosen));
    if (o.show === 'alles') for (const { p, reach } of list) if (isMark(p.kind)) this.sign(p, reach / near, p === chosen ? look.mark : LOOKS[p.kind].tone[night ? 1 : 0], night ? '10,24,35' : look.halo, boxes);
    const m = g.getTransform();
    let left = Math.round((cam.w * cam.h) / 17000 + 10) * (o.more ?? 1);
    for (const { p, reach } of chosen ? [...list.filter((x) => x.p === chosen), ...list.filter((x) => x.p !== chosen)] : list) {
      if (left <= 0) break;
      if (o.show === 'nichts' && p !== chosen) break;
      const L = LOOKS[p.kind], mid = cam.toScreen(p.at), name = A.names.get(p.id), long = reach / near;
      if (!name || (p.kind !== K.Fluss && (!mid || mid[0] < -80 || mid[1] < -40 || mid[0] > cam.w + 80 || mid[1] > cam.h + 40))) continue;
      // Ein Name, der größer wäre als sein Gebiet, gehört nicht auf die Karte. Wer nah heran ist, braucht keinen Kontinent mehr.
      if (p.kind === K.Kontinent && long > cam.w * 1.6) continue;
      const size = Math.min(L.most, L.size * Math.max(1, (long / 260) ** 0.35)), text = p.kind === K.Kontinent || p.kind === K.Ozean ? name.toUpperCase() : name;
      const font = `${isWater(p.kind) ? 'italic ' : ''}${L.weight} ${size}px ${FACE}`, { letters, widths, bare } = this.measure(font, text);
      const small = isMark(p.kind) || p.kind === K.Insel || p.kind === K.Vulkan || p.kind === K.See || p.kind === K.Meerenge || p.kind === K.Landenge;
      if (bare > long * (small ? 2.2 : 0.95) && p !== chosen) continue;
      const gap = Math.max(0, Math.min(L.wide * size, (long * 0.72 - bare) / Math.max(1, letters.length - 1))), full = bare + gap * (letters.length - 1);
      // Der gewählte Ort zeigt seinen Namen immer, auch über anderen
      const busy = p === chosen ? [] : boxes;
      let put = small && bare > long * 0.8 ? null : this.along(p, full, widths, gap, size, busy);
      if (!put && small && mid) put = this.beside(mid, widths, size, p.kind === K.See || p.kind === K.Meerenge || p.kind === K.Landenge ? 0 : Math.min(14, long / 2) + size * 0.7, busy);
      if (!put || (p !== chosen && [put[0], put[put.length - 1]].some(([x, y]) => !cam.onGround([x - size * 0.4, y - size * 0.4, x + size * 0.4, y + size * 0.4])))) continue;
      g.font = font;
      const tone = p === chosen ? look.mark : L.tone[night ? 1 : 0];
      g.globalAlpha = 1; g.strokeStyle = `rgba(${night ? '10,24,35' : look.halo},${isWater(p.kind) && p.kind !== K.Fluss ? 0.35 : 0.72})`; g.lineWidth = 3; g.fillStyle = tone;
      for (const fill of [false, true]) put.forEach(([x, y, turn], i) => { const c = Math.cos(turn), s = Math.sin(turn); g.setTransform(m.a * c + m.c * s, m.b * c + m.d * s, m.c * c - m.a * s, m.d * c - m.b * s, m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f); if (fill) g.fillText(letters[i], 0, 0); else g.strokeText(letters[i], 0, 0); });
      g.setTransform(m);
      for (const [x, y] of put) boxes.push([x - size * 0.5, y - size * 0.6, x + size * 0.5, y + size * 0.6]);
      this.spots.push({ id: p.id, at: put.map(([x, y]) => [x, y, size * 0.7]) });
      left--;
    }
    g.restore();
  }
  /** Der gewählte Gipfel, Pass oder Vulkan: ein kräftiger Ring mit vier Strichen darum und das Zeichen in derselben Farbe */
  private target(p: Place, color: string, halo: string) {
    const { g, cam } = this, q = cam.toScreen(p.at);
    if (!q) return;
    g.save(); g.lineCap = 'round'; g.beginPath();
    g.arc(q[0], q[1], 17, 0, 7);
    for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { g.moveTo(q[0] + x * 21, q[1] + y * 21); g.lineTo(q[0] + x * 28, q[1] + y * 28); }
    g.strokeStyle = `rgba(${halo},.85)`; g.lineWidth = 7; g.stroke(); g.strokeStyle = color; g.lineWidth = 3; g.stroke();
    g.restore();
    if (isMark(p.kind)) this.sign(p, 140, color, halo, []);
  }
  /** Kleines Dreieck für einen Gipfel, zwei Bögen für einen Pass */
  private sign(p: Place, long: number, color: string, halo: string, boxes: Box[]) {
    const { g, cam } = this, q = cam.toScreen(p.at);
    if (!q || q[0] < -10 || q[1] < -10 || q[0] > cam.w + 10 || q[1] > cam.h + 10) return;
    const [x, y] = q, r = Math.min(7, 3.4 + long / 40);
    // Steht dort schon ein Dorf oder sein Name, verdeckte das Zeichen die Schrift
    if (boxes.some((b) => x + r > b[0] && x - r < b[2] && y + r > b[1] && y - r < b[3])) return;
    g.beginPath();
    if (p.kind === K.Gipfel) { g.moveTo(x - r, y + r * 0.7); g.lineTo(x, y - r); g.lineTo(x + r, y + r * 0.7); g.closePath(); } else for (const k of [-1, 1]) { g.moveTo(x + k * r, y - r * 0.8); g.quadraticCurveTo(x + k * r * 0.1, y, x + k * r, y + r * 0.8); }
    g.strokeStyle = `rgba(${halo},.85)`; g.lineWidth = 3.6; g.stroke();
    if (p.kind === K.Gipfel) { g.fillStyle = color; g.fill(); } else { g.strokeStyle = color; g.lineWidth = 1.8; g.stroke(); }
    boxes.push([x - r, y - r, x + r, y + r]);
  }
  private known = new Map<string, { letters: string[]; widths: number[]; bare: number }>();
  /** Breite je Buchstabe. Beim Verschieben bleibt die Schrift gleich, dann muss niemand neu messen. */
  private measure(font: string, text: string) {
    const key = `${font}|${text}`;
    let k = this.known.get(key);
    if (!k) {
      if (this.known.size > 1500) this.known.clear();
      this.g.font = font;
      const letters = [...text], widths = letters.map((c) => this.g.measureText(c).width);
      this.known.set(key, (k = { letters, widths, bare: widths.reduce((a, b) => a + b, 0) }));
    }
    return k;
  }
  private sorted?: { of: Atlasse['places']; list: { p: Place; reach: number }[] };
  /** Wichtige Orte zuerst. `reach` ist die Länge in km, die für den Namen da ist. */
  private order(A: Atlasse) {
    if (this.sorted?.of !== A.places) {
      const reach = (p: Place) => (p.kind === K.Vulkan ? 130 : isMark(p.kind) ? signReach(p) : p.kind === K.Fluss ? p.length * 0.8 : Math.max(p.length, Math.sqrt(p.area)));
      this.sorted = { of: A.places, list: A.places.list.map((p) => ({ p, reach: reach(p) })).sort((a, b) => b.reach * LOOKS[b.p.kind].rank - a.reach * LOOKS[a.p.kind].rank) };
    }
    return this.sorted.list;
  }
  private drawn?: { p: Place; rim: Vec3[][] };
  private rim(A: Atlasse, p: Place) { if (this.drawn?.p !== p) this.drawn = { p, rim: A.places.rim(p) }; return this.drawn.rim; }
  /** Der gewählte Fluss mit seinem ganzen Lauf oder, gestrichelt, die Grenze eines gewählten Gebiets */
  private course(lines: Vec3[][], color: string, halo: string, dashed: boolean) {
    const { g, cam } = this;
    g.save(); g.lineCap = g.lineJoin = 'round'; g.beginPath();
    // Weiche Bögen durch die Mitten zwischen den Zellen
    for (const line of lines) { let last: [number, number] | null = null; for (const d of line) { const q = cam.toScreen(d); if (q && last && Math.hypot(q[0] - last[0], q[1] - last[1]) < cam.w * 0.5) g.quadraticCurveTo(last[0], last[1], (last[0] + q[0]) / 2, (last[1] + q[1]) / 2); else if (q) g.moveTo(q[0], q[1]); last = q; }
    if (last) g.lineTo(last[0], last[1]); }
    if (dashed) g.setLineDash([7, 6]);
    g.strokeStyle = `rgba(${halo},.75)`; g.lineWidth = 6; g.stroke(); g.strokeStyle = color; g.lineWidth = 2.4; g.stroke(); g.restore();
  }
  /** Verteilt die Buchstaben auf der Linie des Orts. Null, wenn kein freies Stück lang und gerade genug ist. */
  private along(p: Place, full: number, widths: number[], gap: number, size: number, boxes: Box[]): [number, number, number][] | null {
    const { cam } = this, river = p.kind === K.Fluss, runs: [number, number][][] = [[]];
    for (const d of river ? p.path.filter((_, i) => i % 4 === 0) : p.path) {
      const q = cam.toScreen(d), run = runs[runs.length - 1], a = run[run.length - 1];
      if (!q || (a && Math.hypot(q[0] - a[0], q[1] - a[1]) > cam.w * 0.5)) { if (run.length) runs.push(q ? [q] : []); } else run.push(q);
    }
    for (let line of runs) {
      if (line.length < 2) continue;
      // Liegt der ganze Lauf auf einer Seite außerhalb des Bilds, passt dort auch kein Name hin
      const pad = size, out = (k: 0 | 1, far: number) => line.every((q) => q[k] < -pad) || line.every((q) => q[k] > far + pad);
      if (out(0, cam.w) || out(1, cam.h)) continue;
      // Zacken der Zellen glätten, sonst tanzen die Buchstaben
      for (let k = 0; k < (river ? 3 : 1); k++) line = line.map((q, i) => (i && i < line.length - 1 ? [(line[i - 1][0] + 2 * q[0] + line[i + 1][0]) / 4, (line[i - 1][1] + 2 * q[1] + line[i + 1][1]) / 4] : q));
      const at = [0];
      for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
      const total = at[at.length - 1];
      if (total < full) continue;
      const point = (s: number) => { let i = 1, end = at.length - 1; while (i < end) { const half = (i + end) >> 1; if (at[half] < s) i = half + 1; else end = half; } const t = (s - at[i - 1]) / (at[i] - at[i - 1] || 1), [a, b] = [line[i - 1], line[i]]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
      const turnAt = (s: number, w: number) => { const a = point(Math.max(0, s - w)), b = point(Math.min(total, s + w)); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
      for (const share of river ? [0.5, 0.35, 0.65, 0.2, 0.8] : [0.5, 0.42, 0.58]) {
        const from = (total - full) * share, back = point(from)[0] > point(from + full)[0], out: [number, number, number][] = [];
        let s = 0, fits = true;
        // Sobald ein Buchstabe nicht passt, ist die Stelle verloren, der Rest muss nicht mehr gerechnet werden
        for (let i = 0; i < widths.length && fits; i++) {
          const w = widths[i], m = from + (back ? full - s - w / 2 : s + w / 2), [x, y] = point(m), turn = turnAt(m, size * 1.1) + (back ? Math.PI : 0), up = river ? size * 0.75 : 0;
          const r = Math.atan2(Math.sin(turn), Math.cos(turn)), old = out[i - 1], here: [number, number, number] = [x + Math.sin(r) * up, y - Math.cos(r) * up, r];
          if (Math.abs(r) > 1.75) fits = false;
          if (old) {
            // In engen Schleifen rücken Buchstaben ineinander oder auseinander, dann lieber eine andere Stelle
            const want = (widths[i - 1] + w) / 2 + gap, is = Math.hypot(here[0] - old[0], here[1] - old[1]), kink = r - old[2];
            if (Math.abs(Math.atan2(Math.sin(kink), Math.cos(kink))) > 0.5 || is < want * 0.8 || is > want * 1.3) fits = false;
          }
          out.push(here);
          s += w + gap;
          fits &&= this.free([here], size, boxes);
        }
        if (fits) return out;
      }
    }
    return null;
  }
  private beside(mid: [number, number], widths: number[], size: number, down: number, boxes: Box[]): [number, number, number][] | null {
    const full = widths.reduce((a, b) => a + b, 0);
    for (const y of down ? [down, -down] : [0]) {
      let x = mid[0] - full / 2;
      const out = widths.map((w): [number, number, number] => { x += w; return [x - w / 2, mid[1] + y, 0]; });
      if (this.free(out, size, boxes)) return out;
    }
    return null;
  }
  private free(at: [number, number, number][], size: number, boxes: Box[]) {
    const { w, h } = this.cam, r = size * 0.5;
    return at.every(([x, y]) => x > 4 && y > 4 && x < w - 4 && y < h - 4 && boxes.every((b) => x + r < b[0] || x - r > b[2] || y + r < b[1] || y - r > b[3]));
  }
  /** Ort, dessen Name unter dem Finger liegt, oder -1 */
  hit(x: number, y: number, reach: number): number {
    let best = -1, d = reach;
    for (const s of this.spots) for (const [a, b, r] of s.at) { const e = Math.hypot(a - x, b - y) - r; if (e < d) { d = e; best = s.id; } }
    return best;
  }
}
