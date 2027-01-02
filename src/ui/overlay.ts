import type { Session } from '../app/session';
import { plateHearts } from '../core/plates';
import { velocityAt } from '../core/tectonics';
import { cross, dot, eastNorth, fromLonLat, type Vec3 } from '../core/vec';
import { divides } from './basintexts';
import { WonderKind } from '../core/wonders';
import { WONDERS, WONDER_SIGNS, wondersOf } from './wondertexts';
import { MOVE_COLORS, MOVE_SIGNS, migrationsOf, moverName, whereNow } from './movetexts';
import { Rim } from '../core/quakes';
import { rimsOf } from '../core/rims';
import { RIM_COLORS } from '../view/shaders';
import { HURRICANE } from '../core/storms';
import { stormsOf, windColor, yearOf } from './stormtexts';
import { STREAM_COLORS, streams } from './seatexts';
import { drawPin } from './notes';
import { SIGNS, type Mark } from './focus';
import { ORE_NAMES } from '../core/land';
import { coneHigh, coneShow, coneWide } from '../view/cones';
import { fume, inkVolcano } from '../view/model';
import { RADIUS_KM } from '../core/sphere';
import { ventsOf } from './vents';
import { SCAPE_HIGH, scapeSize } from '../view/scapes';
import { herdHigh, herdWide, herdsIn, type Herd } from '../view/beasts';
import { WONDER_HIGH, wonderModel, type Pen } from '../view/wondermodel';
import { scapesOf } from './scapelist';
import { oreMark } from '../view/oremarks';
import { STYLES } from '../view/styles';
import { Camera, ahead, heading } from '../view/camera';

const INK = '#14303f', PAPER = '#f7fafa', MAGENTA = '#a3195b';
/** Pfeillänge in Bildpunkten: Sockel plus Strecke je Zentimeter im Jahr */
const ARROW0 = 16, ARROW1 = 10;

/** Farben der Bodenschätze in der Reihenfolge von `Ore` */
export const ORE_COLORS = ['', '', '#6d4a3a', '#b8622f', '#c9d3d8', '#e0b52e', '#2b2f33', '#ffffff', '#8a3fa0', '#1d6fb8'];

export interface OverlayState {
  plates: boolean;
  selected: number;
  marker: Vec3 | null;
  /** Windpfeile zeigen */
  wind?: boolean;
  /** Meeresströmungen zeigen */
  streams?: boolean;
  /** Bahnen von Wirbelstürmen zeigen */
  storms?: boolean;
  /** Naturwunder zeigen */
  wonders?: boolean;
  /** Tierwanderungen zeigen, dazu der Stand des Jahres von 0 bis 1 oder null für das ganze Jahr */
  herds?: number | null;
  /** Tierherden, die im Relief gezeichnet sind und sich antippen lassen */
  beasts?: Herd[];
  /** Große Wasserscheiden zeigen */
  divides?: boolean;
  /** Bodenschätze zeigen */
  ores?: boolean;
  /** Vulkane zeigen: 1 bei Tag, 2 bei Nacht, sonst mit der Feder in diesen Farben */
  vents?: 0 | 1 | 2 | { ink: string; paper: string };
  /** Nur dieser Eintrag der Legende tritt hervor, die übrigen Zeichen verblassen */
  only?: Mark | null;
  /** gewählte Notiz */
  note?: number;
  brush: { x: number; y: number; km: number; value: string } | null;
}

/** Wie Vulkane und gezeichnete Naturwunder in dieser Ansicht erscheinen, 0 heißt gar nicht */
export function ventsFor(layer: string, style: number, cam: Camera, night = false): NonNullable<OverlayState['vents']> {
  const map = STYLES[style], flat = cam.mode !== 'relief';
  if ((layer !== 'landschaft' && layer !== 'gelaende' && layer !== 'wunder') || map.key === 'nacht') return 0;
  if (map.drawn) return flat && cam.scale > 1500 ? map : 0;
  return !flat || cam.scale > 800 ? (night ? 2 : 1) : 0;
}

/** Ein Zeichen auf der Karte, das man antippen kann. Es reicht vom Punkt (`x`, `y`) um `high` nach oben, `r` ist seine halbe Breite. */
export interface Sight { x: number; y: number; r: number; high: number; kind: 'wunder' | 'tiere' | 'sturm' | 'schatz' | 'vulkan'; name: string; at: Vec3 }
const FAINT = 0.16;

/** Pfeile, Namen, Pinselkreis und Ortsmarke über der Karte. */
export class Overlay {
  private g: CanvasRenderingContext2D;
  private centers = new Map<number, { c: Vec3; cells: number }>();
  private centersOf?: Uint8Array;

  constructor(readonly canvas: HTMLCanvasElement, private cam: Camera, private s: Session) {
    this.g = canvas.getContext('2d')!;
  }
  /** Mitte der Platte: Dort sitzen Name und Pfeil */
  centerOf(plate: number): Vec3 | null {
    const f = this.s.world.f.plate;
    if (this.centersOf !== f) { this.centers = plateHearts(this.s.sphere, f); this.centersOf = f; }
    return this.centers.get(plate)?.c ?? null;
  }
  forgetCenters() { this.centersOf = undefined; }

  /** Alles Antippbare aus dem letzten Bild, das zuletzt Gezeichnete liegt oben */
  private sights: Sight[] = [];
  private only: Mark | null = null;
  /** Verblasst ein Zeichen, weil in der Legende ein anderes gewählt ist? */
  private faint(layer: Mark['layer'], id: number) { return !!this.only && this.only.layer === layer && (layer === 'wunder' || layer === 'wanderungen' || this.only.id >= SIGNS) && this.only.id !== id; }
  /** Zeichen unter dem Finger. Bei mehreren zählt das nächste, verblasste zählen nicht. */
  sightAt(x: number, y: number, room: number): Sight | null {
    let hit: Sight | null = null, near = room;
    for (const q of this.sights) { const d = Math.hypot(Math.max(0, Math.abs(q.x - x) - q.r), Math.max(0, y - q.y - q.r, q.y - q.high - q.r - y)) + 0.01 * Math.hypot(q.x - x, q.y - q.high - y); if (d <= near + 0.5) { near = d; hit = q; } }
    return hit;
  }
  drawVents(way: 1 | 2 | Pen) {
    const { g, cam } = this, vents = ventsOf(this.s), { high } = coneShow(cam), pen = typeof way === 'object', size = this.modelSize(), seen: { y: number; draw: () => void }[] = [];
    /** Merkt sich eine Zeichnung an diesem Ort. Im Relief wird sie zum Horizont hin kleiner. */
    const put = (at: Vec3, big: number, draw: () => void) => {
      const p = cam.toScreen(at);
      if (!p || p[0] < -60 || p[1] < -20 || p[0] > cam.w + 60 || p[1] > cam.h + 90) return;
      const q = cam.mode === 'relief' ? cam.toScreen(ahead(at, eastNorth(at)[0], 0.01)) : null, near = q ? Math.hypot(q[0] - p[0], q[1] - p[1]) / (0.01 * cam.scale) : 1, k = size * big * Math.max(0.5, Math.min(1.15, near));
      seen.push({ y: p[1], draw: () => { g.save(); g.translate(p[0], p[1]); g.scale(k, k); draw(); g.restore(); } });
    };
    // Rauch reicht gut zwei Bergbreiten weit
    const inView = (p: [number, number], room: number) => p[0] > -room && p[1] > -room && p[0] < cam.w + room && p[1] < cam.h + room;
    for (const v of vents) {
      if (pen) { const q = cam.toScreen(v.at), k = size * (0.7 + 0.5 * v.dice); if (q) this.sights.push({ x: q[0], y: q[1], r: 12 * k, high: 24 * k, kind: 'vulkan', name: 'Vulkan', at: v.at }); put(v.at, 0.7 + 0.5 * v.dice, () => inkVolcano(g, way.ink, way.paper, v.live, v.dice, v.cone)); continue; }
      // Der Berg selbst gehört zum Gelände (`view/cones.ts`), hier kommen nur Glut und Dampf dazu
      const q = cam.toScreen(v.at), top = cam.toScreen(v.at, coneHigh(v, high)), r = (coneWide(v) / RADIUS_KM) * cam.scale;
      if (!q || !top) continue;
      this.sights.push({ x: q[0], y: q[1], r: 0.7 * r, high: Math.max(0, q[1] - top[1]), kind: 'vulkan', name: 'Vulkan', at: v.at });
      if (v.live && inView(top, 2.1 * r)) seen.push({ y: q[1], draw: () => { g.save(); g.translate(top[0], top[1]); const k = r / 23; g.scale(k, k); fume(g, way === 2, v.dice, v.cone); g.restore(); } });
    }
    if (!pen) for (const v of scapesOf(this.s)) {
      // Auch das Wunder selbst gehört zum Gelände (`view/scapes.ts`)
      const s = scapeSize(v, cam), q = cam.toScreen(v.at), top = cam.toScreen(v.at, s.high * SCAPE_HIGH[v.kind]), r = (s.km / RADIUS_KM) * cam.scale;
      if (!q || !top) continue;
      this.sights.push({ x: q[0], y: q[1], r: 0.6 * r, high: Math.max(0, q[1] - top[1]), kind: 'wunder', name: WONDERS[v.kind].name, at: v.at });
      if (v.kind === WonderKind.Geysire && inView(q, 1.4 * r)) seen.push({ y: q[1], draw: () => { g.save(); g.globalAlpha = s.show; g.translate(q[0], q[1]); const k = r / 34; g.scale(k, k); fume(g, way === 2, v.dice, 1, true); g.restore(); } });
    } else for (const w of wondersOf(this.s)) {
      const at = this.s.sphere.at(w.cell), q = cam.toScreen(at), k = this.wonderSize();
      if (q) this.sights.push({ x: q[0], y: q[1], r: 12 * k, high: Math.max(0, (WONDER_HIGH[w.kind] - 12) * k), kind: 'wunder', name: WONDERS[w.kind].name, at });
      put(at, k / size, () => wonderModel(g, w.kind, way));
    }
    for (const v of seen.sort((a, b) => a.y - b.y)) v.draw();
  }
  /** Größe der Federzeichnungen: Sie wachsen beim Heranholen, aber nur bis zu einer Grenze */
  private modelSize() { return Math.min(1.6, this.cam.scale / 1500); }
  private wonderSize() { return Math.min(2, this.cam.scale / 1700); }

  private screenDir(at: Vec3, v: Vec3): [number, number] | null {
    const a = this.cam.toScreen(at), b = this.cam.toScreen(ahead(at, v, 0.01));
    if (!a || !b) return null;
    const x = b[0] - a[0], y = b[1] - a[1], l = Math.hypot(x, y);
    return l > 1e-6 ? [x / l, y / l] : null;
  }
  /** Spitze des Pfeils der gewählten Platte */
  tip(st: OverlayState): [number, number] | null {
    const p = this.s.world.plates.find((q) => q.id === st.selected), mid = p && this.centerOf(p.id);
    if (!p || !mid) return null;
    const v = velocityAt(p.w, mid), a = this.cam.toScreen(mid), speed = Math.hypot(...v);
    if (!a) return null;
    const d = speed > 0.01 ? this.screenDir(mid, v) : ([0, -1] as [number, number]);
    if (!d) return null;
    const l = ARROW0 + ARROW1 * speed;
    return [a[0] + d[0] * l, a[1] + d[1] * l];
  }
  /** Umkehrung: Welche Bewegung ergibt einen Pfeil vom Anker zu diesem Bildpunkt? */
  motionTo(anchor: Vec3, x: number, y: number): { deg: number; speed: number } | null {
    const a = this.cam.toScreen(anchor);
    if (!a) return null;
    const dx = x - a[0], dy = y - a[1], l = Math.hypot(dx, dy), [e, n] = eastNorth(anchor);
    let best = 0, score = -2;
    for (let deg = 0; deg < 360; deg += 2) {
      const r = (deg * Math.PI) / 180, s = Math.sin(r), c = Math.cos(r);
      const d = this.screenDir(anchor, [e[0] * s + n[0] * c, e[1] * s + n[1] * c, e[2] * s + n[2] * c]);
      const m = d ? (d[0] * dx + d[1] * dy) / (l || 1) : -2;
      if (m > score) { score = m; best = deg; }
    }
    return { deg: best, speed: Math.max(0, Math.min(9, (l - ARROW0) / ARROW1)) };
  }

  draw(st: OverlayState) {
    const { g, cam, canvas } = this, k = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(cam.w * k), h = Math.round(cam.h * k);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, cam.w, cam.h);
    this.sights = []; this.only = st.only ?? null;
    if (st.beasts) for (const v of herdsIn(st.beasts, cam, fromLonLat(cam.lon, cam.lat))) {
      const p = cam.toScreen(v.at), k = cam.scale / RADIUS_KM;
      if (p) this.sights.push({ x: p[0], y: p[1], r: 0.7 * herdWide(v) * k, high: herdHigh(v) * k, kind: 'tiere', name: v.name, at: v.at });
    }
    if (st.vents) this.drawVents(st.vents);
    if (st.wind) this.drawWind();
    if (st.streams) this.drawStreams();
    if (st.storms) this.drawStorms();
    if (st.wonders) this.drawWonders(st.vents);
    if (st.herds !== undefined) this.drawHerds(st.herds);
    if (st.divides) this.drawDivides();
    if (st.ores) this.drawOres();
    if (st.plates) this.drawPlates(st);
    this.drawNotes(st.note ?? -1);
    if (st.marker) {
      const p = cam.toScreen(st.marker);
      if (p) {
        for (const [r, lw, col] of [[8, 4, PAPER], [8, 2, MAGENTA]] as const) {
          g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.lineWidth = lw; g.strokeStyle = col; g.stroke();
        }
      }
    }
    if (st.brush) this.drawBrush(st.brush);
  }

  /** Platz, den Nadeln und ihre Namen brauchen. Städtenamen weichen ihm aus. */
  noteBoxes: [number, number, number, number][] = [];
  private pins: [number, number, number][] = [];
  /** Notiz unter dem Bildpunkt oder -1. Die Nadel steht über ihrem Ort. */
  noteAt(x: number, y: number, reach: number): number {
    let best = -1, d = reach;
    for (const [id, px, py] of this.pins) { const e = Math.max(0, Math.hypot(px - x, py - 16 - y) - 13); if (e < d) { d = e; best = id; } }
    return best;
  }
  private drawNotes(chosen: number) {
    const { g, cam } = this;
    this.pins = []; this.noteBoxes = [];
    for (const n of this.s.world.notes) {
      const p = cam.toScreen(n.at);
      if (!p || p[0] < -20 || p[1] < -10 || p[0] > cam.w + 20 || p[1] > cam.h + 40) continue;
      drawPin(g, p[0], p[1], n.kind, n.id === chosen);
      this.pins.push([n.id, p[0], p[1]]);
      this.noteBoxes.push([p[0] - 13, p[1] - 32, p[0] + 13, p[1]]);
      if (n.id !== chosen && cam.kmPerPx > 12) continue;
      g.font = '500 15px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      { const w = g.measureText(n.title).width / 2 + 2; this.noteBoxes.push([p[0] - w, p[1] + 3, p[0] + w, p[1] + 21]); }
      g.lineWidth = 3.5; g.strokeStyle = 'rgba(247,250,250,.9)'; g.strokeText(n.title, p[0], p[1] + 12);
      g.fillStyle = n.id === chosen ? MAGENTA : INK; g.fillText(n.title, p[0], p[1] + 12);
    }
  }
  private drawOres() {
    const { cam, g } = this, S = this.s.sphere, L = this.s.nature?.land, chosen = this.only?.layer === 'boden' && this.only.id >= SIGNS, near = cam.kmPerPx < 14;
    if (!L) return;
    g.lineWidth = 1.2; g.strokeStyle = 'rgba(20,48,63,.8)';
    for (let c = 0; c < L.ore.length; c++) if (L.ore[c]) {
      const p = cam.toScreen(S.at(c));
      if (!p || p[0] < -10 || p[1] < -10 || p[0] > cam.w + 10 || p[1] > cam.h + 10) continue;
      g.globalAlpha = this.faint('boden', SIGNS + L.ore[c]) ? FAINT : 1;
      if (g.globalAlpha === 1) this.sights.push({ x: p[0], y: p[1], r: near || chosen ? 9 : 5, high: 0, kind: 'schatz', name: ORE_NAMES[L.ore[c]], at: S.at(c) });
      if (near || (chosen && g.globalAlpha === 1)) { g.save(); g.translate(p[0], p[1]); oreMark(g, L.ore[c], Math.min(12, 8 + 12 / cam.kmPerPx)); g.restore(); continue; }
      g.beginPath(); g.arc(p[0], p[1], 3.4, 0, 7); g.fillStyle = ORE_COLORS[L.ore[c]]; g.fill(); g.stroke();
    }
    g.globalAlpha = 1;
  }
  drawWind() {
    const { cam, g } = this, S = this.s.sphere, k = this.s.nature?.climate, gap = 74;
    if (!k) return;
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = 'rgba(20,48,63,.55)'; g.lineWidth = 1.5;
    for (let y = gap / 2; y < cam.h; y += gap) for (let x = gap / 2; x < cam.w; x += gap) {
      const d = cam.toDir(x, y);
      if (!d) continue;
      const c = S.locate(...d), e = k.east[c], n = k.north[c], s = Math.min(1, Math.hypot(e, n));
      if (s < 0.12) continue;
      const [E, N] = eastNorth(d), v = this.screenDir(d, [E[0] * e + N[0] * n, E[1] * e + N[1] * n, E[2] * e + N[2] * n]);
      if (!v) continue;
      const l = 7 + 9 * s, x1 = x + v[0] * l, y1 = y + v[1] * l, a = 5;
      g.beginPath(); g.moveTo(x - v[0] * l, y - v[1] * l); g.lineTo(x1, y1);
      g.moveTo(x1 - (v[0] - v[1] * 0.6) * a, y1 - (v[1] + v[0] * 0.6) * a); g.lineTo(x1, y1); g.lineTo(x1 - (v[0] + v[1] * 0.6) * a, y1 - (v[1] - v[0] * 0.6) * a);
      g.stroke();
    }
  }
  /** Meeresströmungen als Linien, die mit dem Strom dicker werden: rot bringt Wärme, blau Kälte */
  drawStreams() {
    const { cam, g } = this, sort = (v: number) => SIGNS + (v > 0.3 ? 0 : v < -0.3 ? 1 : 2), tone = (v: number) => (v > 0.3 ? STREAM_COLORS.warm : v < -0.3 ? STREAM_COLORS.kalt : STREAM_COLORS.gleich);
    g.save(); g.lineCap = g.lineJoin = 'round';
    for (const l of streams(this.s)) {
      if (l.gap < 800 && l.gap / cam.kmPerPx < 26) continue;
      const p = l.at.map((d) => cam.toScreen(d)), far = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (p.every((q) => !q || q[0] < -60 || q[1] < -60 || q[0] > cam.w + 60 || q[1] > cam.h + 60)) continue;
      let run = 0;
      for (const pass of [0, 1]) for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i];
        // Am Kartenrand springt die Linie auf die andere Seite
        if (!a || !b || far(a, b) > cam.w * 0.4) continue;
        const wide = 1.2 + 3 * Math.min(1, l.fast[i]) * Math.min(1, i / 6);
        g.globalAlpha = this.faint('stroemung', sort(l.warm[i])) ? FAINT * 0.7 : 1; g.lineWidth = pass ? wide : wide + 2; g.strokeStyle = pass ? tone(l.warm[i]) : 'rgba(247,250,250,.5)';
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
        run += pass ? far(a, b) : 0;
        const end = i === p.length - 1;
        if (pass && (end || run > 150)) {
          const o = p[Math.max(0, i - 2)] ?? a, v = far(o, b);
          run = 0;
          if (v < 3 || v > cam.w * 0.4) continue;
          const x = (b[0] - o[0]) / v, y = (b[1] - o[1]) / v, r = 4.5 + wide;
          g.fillStyle = tone(l.warm[i]); g.beginPath(); g.moveTo(b[0] + x * r, b[1] + y * r); g.lineTo(b[0] - x * r * 0.5 - y * r * 0.75, b[1] - y * r * 0.5 + x * r * 0.75); g.lineTo(b[0] - x * r * 0.5 + y * r * 0.75, b[1] - y * r * 0.5 - x * r * 0.75); g.closePath(); g.fill();
        }
      }
    }
    g.restore();
  }
  /** Bahnen eines Jahres, gefärbt nach dem Wind. Wo ein Sturm am stärksten ist, steht sein Wirbel. */
  drawStorms() {
    const { cam, g } = this, Q = stormsOf(this.s);
    if (!Q) return;
    g.save(); g.lineCap = g.lineJoin = 'round';
    for (const t of yearOf(Q)) {
      const p = t.at.map((d) => cam.toScreen(d)), most = Math.max(...t.wind);
      g.globalAlpha = this.faint('stuerme', SIGNS + (most < HURRICANE ? 0 : most < 178 ? 1 : most < 209 ? 2 : 3)) ? FAINT : 1;
      if (p.every((q) => !q || q[0] < -40 || q[1] < -40 || q[0] > cam.w + 40 || q[1] > cam.h + 40)) continue;
      for (const pass of [0, 1]) for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i];
        if (!a || !b || Math.hypot(a[0] - b[0], a[1] - b[1]) > cam.w * 0.4) continue;
        const wide = 1 + t.wind[i] / 130;
        g.lineWidth = pass ? wide : wide + 1.8; g.strokeStyle = pass ? windColor(t.wind[i]) : 'rgba(250,251,250,.75)';
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      }
      const top = t.wind.indexOf(most), q = p[top];
      if (!q || t.wind[top] < HURRICANE) continue;
      // Zwei Arme, im Norden gegen den Uhrzeigersinn, im Süden andersherum
      const r = Math.min(9, 3.4 + 26 / cam.kmPerPx), way = t.at[top][1] > 0 ? 1 : -1;
      if (g.globalAlpha === 1) this.sights.push({ x: q[0], y: q[1], r: r * 1.4, high: 0, kind: 'sturm', name: `Wirbelsturm, bis ${Math.round(most / 5) * 5} km/h`, at: t.at[top] });
      g.fillStyle = windColor(t.wind[top]); g.strokeStyle = '#fbfcfb'; g.lineWidth = 1.2;
      g.beginPath();
      for (const s of [0, Math.PI]) { for (let j = 0; j <= 8; j++) { const w = s + way * j * 0.25, d = r * (0.75 + 0.1 * j); g[j || s ? 'lineTo' : 'moveTo'](q[0] + Math.cos(w) * d, q[1] + Math.sin(w) * d); } for (let j = 0; j <= 4; j++) { const w = s + way * (2 + (j / 4) * (Math.PI - 2)); g.lineTo(q[0] + Math.cos(w) * r * 0.75, q[1] + Math.sin(w) * r * 0.75); } }
      g.closePath(); g.stroke(); g.fill();
      g.beginPath(); g.arc(q[0], q[1], r * 0.28, 0, 7); g.fillStyle = '#fbfcfb'; g.fill();
    }
    g.restore();
  }
  /** Wege der Tiere als gestrichelte Linien, darauf ihr Zeichen dort, wo sie gerade sind */
  drawHerds(year: number | null) {
    const { cam, g } = this, big = Math.min(1.35, 0.82 + 6 / cam.kmPerPx);
    g.save(); g.lineCap = g.lineJoin = 'round';
    const all = migrationsOf(this.s).map((m) => ({ m, p: m.at.map((d) => cam.toScreen(d)) })).filter(({ p }) => p.some((q) => q && q[0] > -40 && q[1] > -40 && q[0] < cam.w + 40 && q[1] < cam.h + 40));
    for (const { m, p } of all) for (const pass of [0, 1]) {
      g.globalAlpha = this.faint('wanderungen', m.kind) ? FAINT : 1;
      g.beginPath(); let pen = false;
      p.forEach((b, i) => { const a = i ? p[i - 1] : null; if (!b) { pen = false; return; } if (!a || !pen || Math.hypot(a[0] - b[0], a[1] - b[1]) > cam.w * 0.4) g.moveTo(b[0], b[1]); else g.lineTo(b[0], b[1]); pen = true; });
      g.setLineDash(pass ? [7, 5] : []); g.lineWidth = pass ? 2.3 : 5; g.strokeStyle = pass ? MOVE_COLORS[m.kind] : 'rgba(250,251,250,.62)'; g.stroke();
    }
    g.setLineDash([]);
    for (const { m, p } of all) {
      g.globalAlpha = this.faint('wanderungen', m.kind) ? FAINT : 1;
      const at = whereNow(m, year), i = Math.min(p.length - 2, Math.floor(at)), a = p[i], b = p[i + 1];
      for (const e of [p[0], p[p.length - 1]]) if (e) { g.beginPath(); g.arc(e[0], e[1], 3.6, 0, 7); g.fillStyle = PAPER; g.fill(); g.lineWidth = 2; g.strokeStyle = MOVE_COLORS[m.kind]; g.stroke(); }
      if (!a || !b || Math.hypot(a[0] - b[0], a[1] - b[1]) > cam.w * 0.4) continue;
      const t = at - i, sign = (this.moveSigns ??= MOVE_SIGNS.map((d) => new Path2D(d)))[m.kind];
      const x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t;
      if (g.globalAlpha === 1) this.sights.push({ x, y, r: 12.5 * big, high: 0, kind: 'tiere', name: moverName(m), at: m.at[Math.round(at)] });
      g.save(); g.translate(x, y); g.scale(big, big);
      g.beginPath(); g.arc(0, 0, 12.5, 0, 7); g.fillStyle = PAPER; g.fill(); g.lineWidth = 2; g.strokeStyle = MOVE_COLORS[m.kind]; g.stroke();
      g.scale(0.92, 0.92); g.lineWidth = m.kind === 0 ? 1.9 : 1.1; if (m.kind) { g.fillStyle = MOVE_COLORS[m.kind]; g.fill(sign); } g.stroke(sign); g.restore();
    }
    g.restore();
  }
  private moveSigns?: Path2D[];
  private wonderSigns?: Path2D[];
  /** Zeichen aller Wunder. Sind die Wunder selbst gezeichnet, schwebt das Zeichen darüber. */
  drawWonders(vents: OverlayState['vents'] = 0) {
    const formed = typeof vents === 'number' && vents > 0, all = formed ? scapesOf(this.s).map((v) => ({ kind: v.kind, at: v.at, high: scapeSize(v, this.cam).high * SCAPE_HIGH[v.kind] })) : wondersOf(this.s).map((w) => ({ kind: w.kind, at: this.s.sphere.at(w.cell), high: 0 }));
    const { cam, g } = this, big = Math.min(1.4, 0.8 + 6 / cam.kmPerPx), signs = (this.wonderSigns ??= WONDER_SIGNS.map((d) => new Path2D(d)));
    g.save(); g.lineCap = g.lineJoin = 'round';
    for (const w of [...all].sort((a, b) => +this.faint('wunder', b.kind) - +this.faint('wunder', a.kind))) {
      const p = cam.toScreen(w.at);
      if (!p || p[0] < -20 || p[1] < -20 || p[0] > cam.w + 20 || p[1] > cam.h + 20) continue;
      const y = (formed ? cam.toScreen(w.at, w.high)?.[1] ?? p[1] : p[1]) - (!vents ? 0 : 16 * big + (formed ? 0 : this.wonderSize() * WONDER_HIGH[w.kind])), dim = this.faint('wunder', w.kind);
      if (!dim) this.sights.push({ x: p[0], y, r: 12 * big, high: 0, kind: 'wunder', name: WONDERS[w.kind].name, at: w.at });
      g.save(); g.globalAlpha = dim ? FAINT * 1.5 : 1; g.translate(p[0], y); g.scale(big, big);
      g.beginPath(); g.roundRect(-12, -12, 24, 24, 6); g.fillStyle = WONDERS[w.kind].color; g.fill(); g.lineWidth = 1.6; g.strokeStyle = PAPER; g.stroke();
      g.scale(0.92, 0.92); g.lineWidth = 1.7; g.stroke(signs[w.kind]); g.restore();
    }
    g.restore();
  }
  /** Linien, an denen sich das Wasser zwischen zwei Meeren trennt */
  drawDivides() {
    const { cam, g } = this;
    g.save(); g.lineCap = g.lineJoin = 'round'; g.beginPath();
    for (const l of divides(this.s)) {
      let last: [number, number] | null = null;
      for (const v of l) { const p = cam.toScreen(v); if (p) { if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < cam.w * 0.4) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } last = p ? [p[0], p[1]] : null; }
    }
    const big = Math.min(1.5, 0.8 + 4 / cam.kmPerPx);
    g.strokeStyle = PAPER; g.lineWidth = 4.6 * big; g.stroke(); g.strokeStyle = INK; g.lineWidth = 2.2 * big; g.stroke(); g.restore();
  }
  /** Zeichen am Plattenrand wie auf Karten der Geologen: Zähne auf der oberen Platte, Pfeile weg vom Rand oder an ihm entlang */
  private drawRims() {
    const { cam, g } = this, S = this.s.sphere, r = 5.5, gap = Math.max(S.spacingKm * 1.2, 26 * 2 ** (Math.round(Math.log2(cam.kmPerPx) * 2) / 2)), view = fromLonLat(cam.lon, cam.lat);
    g.lineCap = g.lineJoin = 'round';
    for (const m of rimsOf(S, this.s.world, Math.round(gap))) {
      if (!m.kind || (cam.mode === 'globus' && dot(m.at, view) < 0.2)) continue;
      const p = cam.toScreen(m.at), d = p && p[0] > -20 && p[1] > -20 && p[0] < cam.w + 20 && p[1] < cam.h + 20 ? this.screenDir(m.at, m.over) : null;
      if (!p || !d) continue;
      const tone = RIM_COLORS[m.kind === Rim.Reissen ? 3 : m.kind === Rim.Gleiten ? 2 : 1], [x, y] = d, at = (a: number, b: number): [number, number] => [p[0] + x * a - y * b, p[1] + y * a + x * b];
      const path = (l: [number, number][], shut: boolean) => { g.beginPath(); l.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...q)); if (shut) { g.closePath(); g.strokeStyle = PAPER; g.lineWidth = 1.6; g.stroke(); g.fillStyle = tone; g.fill(); } else for (const [w, c] of [[4, PAPER], [2, tone]] as const) { g.strokeStyle = c; g.lineWidth = w; g.stroke(); } };
      if (m.kind === Rim.Abtauchen || m.kind === Rim.Falten) for (const s of m.kind === Rim.Falten ? [1, -1] : [1]) path([at(0, -r), at(s * r * 1.7, 0), at(0, r)], true);
      else if (m.kind === Rim.Reissen) for (const s of [1, -1]) { path([at(s * 3, 0), at(s * 12, 0)], false); path([at(s * 8.5, -3.2), at(s * 12, 0), at(s * 8.5, 3.2)], false); }
      else {
        const along = cross(m.at, m.over), way = dot(m.move, along) > 0 ? 1 : -1, t = this.screenDir(m.at, along), k = t && t[0] * -y + t[1] * x < 0 ? -1 : 1;
        for (const s of [1, -1]) { const v = way * k * s; path([at(s * 4.5, -v * 8), at(s * 4.5, v * 8), at(s * 8.5, v * 3.5)], false); }
      }
    }
  }
  private drawPlates(st: OverlayState) {
    this.drawRims();
    const w = this.s.world, view = fromLonLat(this.cam.lon, this.cam.lat);
    for (const p of w.plates) {
      const c = this.centerOf(p.id);
      if (!p.alive || !c || p.id === st.selected) continue;
      if (this.cam.mode === 'globus' && dot(c, view) < 0.25) continue;
      const v = velocityAt(p.w, c), at = this.cam.toScreen(c), d = this.screenDir(c, v);
      if (!at) continue;
      if (d) this.arrow(at, d, ARROW0 + ARROW1 * heading(c, v).speed, 2.5, INK, false);
      if (this.centers.get(p.id)!.cells / w.cells > 0.012) this.label(p.name, at[0], at[1] + (d && d[1] > 0.2 ? -14 : 20), false);
    }
    const p = w.plates.find((q) => q.id === st.selected), tip = this.tip(st);
    if (p && tip) {
      const a = this.cam.toScreen(this.centerOf(p.id)!)!, x = tip[0] - a[0], y = tip[1] - a[1], l = Math.hypot(x, y) || 1;
      this.arrow(a, [x / l, y / l], l, 4, MAGENTA, true);
      this.label(p.name, a[0], a[1] + (y > 0 ? -18 : 26), true);
    }
  }
  private arrow([x, y]: [number, number], [dx, dy]: [number, number], l: number, w: number, color: string, handle: boolean) {
    const g = this.g, tx = x + dx * l, ty = y + dy * l, s = w * 2.8;
    g.lineCap = g.lineJoin = 'round';
    for (const [lw, col] of [[w + 3, PAPER], [w, color]] as const) {
      g.strokeStyle = g.fillStyle = col; g.lineWidth = lw;
      g.beginPath(); g.moveTo(x, y); g.lineTo(tx, ty); g.stroke();
      if (!handle) {
        g.beginPath(); g.moveTo(tx - (dx - dy * 0.6) * s, ty - (dy + dx * 0.6) * s); g.lineTo(tx, ty); g.lineTo(tx - (dx + dy * 0.6) * s, ty - (dy - dx * 0.6) * s); g.stroke();
      }
    }
    g.beginPath(); g.arc(x, y, w, 0, 7); g.fillStyle = color; g.fill();
    if (!handle) return;
    // Großer Griff, damit ihn auch ein Finger trifft
    g.beginPath(); g.arc(tx, ty, 13, 0, 7); g.fillStyle = color; g.fill(); g.lineWidth = 2; g.strokeStyle = PAPER; g.stroke();
    g.beginPath(); g.moveTo(tx - dx * 5 + dy * 5, ty - dy * 5 - dx * 5); g.lineTo(tx + dx * 4, ty + dy * 4); g.lineTo(tx - dx * 5 - dy * 5, ty - dy * 5 + dx * 5); g.lineWidth = 2.5; g.stroke();
  }
  private label(text: string, x: number, y: number, strong: boolean) {
    const g = this.g;
    g.font = `italic ${strong ? 700 : 500} ${strong ? 19 : 16}px "Alegreya", Georgia, serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 4; g.strokeStyle = 'rgba(247,250,250,.85)'; g.strokeText(text, x, y);
    g.fillStyle = strong ? MAGENTA : INK; g.fillText(text, x, y);
  }
  private drawBrush(b: NonNullable<OverlayState['brush']>) {
    const g = this.g, r = Math.max(5, b.km / this.cam.kmPerPx);
    for (const [lw, col] of [[4, 'rgba(20,48,63,.55)'], [1.8, PAPER]] as const) {
      g.beginPath(); g.arc(b.x, b.y, r, 0, 7); g.lineWidth = lw; g.strokeStyle = col; g.stroke();
    }
    if (!b.value) return;
    g.font = '500 14px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 4; g.strokeStyle = 'rgba(20,48,63,.8)'; g.lineJoin = 'round'; g.strokeText(b.value, b.x, b.y - r - 12);
    g.fillStyle = PAPER; g.fillText(b.value, b.x, b.y - r - 12);
  }
}
