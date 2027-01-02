/** Zeichnet Städte, Wege, Schlachten und Namen der Geschichte über die Karte und liefert die Flächenfarben. */
import { basinColors } from './basintexts';
import { coastsOf } from '../core/coasts';
import { COAST_COLORS } from './coasttexts';
import { LAND_GREY, ageColor, riskColor } from './quaketexts';
import { quakesOf } from '../core/quakes';
import { SOIL_COLORS, soilsOf } from './climatetexts';
import { hitColor, stormsOf, wetColor } from './stormtexts';
import { isSeaTinted, type Layer } from './layers';
import { tideColor, tideField } from './tidetexts';
import { faunaColor, lifeOf, richColor } from './wildtexts';
import { ROCK_COLORS } from './rocktexts';
import type { Session } from '../app/session';
import { GOODS } from '../core/history/trade';
import { HAMLET } from '../core/history/harbors';
import { GRADES, gradeOf, worth } from '../core/history/sites';
import { faithAt } from '../core/history/makeup';
import { rulerOf } from '../core/history/persons';
import { countyOf } from '../core/history/provinces';
import { NO_CITY, NO_FOLK, NO_REALM, alive, type Age, type City, type Village } from '../core/history/types';
import { add, norm, scale, type Vec3 } from '../core/vec';
import type { Sphere } from '../core/sphere';
import type { Camera } from '../view/camera';
import type { WorldRenderer } from '../view/renderer';
import { figure } from '../view/tin';
import { FOOT, MODEL, drawShip, lookOf, townModel } from '../view/model';
import { STYLES } from '../view/styles';
import { armsOf } from '../core/history/arms';
import { drawArms } from './arms';
import type { Journey } from '../core/history/travel';
import type { Cover, Stripe } from './blend';
import type { StoryLayer } from './layers';
import { loreColor } from './arts';
import type { Ref } from './storytext';
import { wayId } from './ways';

let INK = STYLES[0].ink, PAPER = STYLES[0].paper, RED = STYLES[0].mark, HALO = STYLES[0].halo;
const num = (hex: string) => parseInt(hex.slice(1), 16);
export const DENSITY: [number, string][] = [[0.3, '#f3ead3'], [1, '#e8cf9a'], [3, '#dba65c'], [8, '#c4713b'], [16, '#96402f'], [30, '#5b1f2b']];
export const BREAD: [number, string][] = [[0, '#3f8f6b'], [0.6, '#9fc08a'], [1, '#ece2b0'], [1.6, '#dd9a57'], [2.4, '#b23f3a']];
const step = (s: [number, string][], v: number) => { let c = 0; for (const [at, hex] of s) if (v >= at) c = num(hex); return c; };

/** Abstufungen der Reichsfarbe: heller oder dunkler und ein Stück zu einem Nachbarton hin */
const SHADES: [number, number][] = [[0, 0], [0.42, 0.1], [-0.3, -0.1], [0.2, -0.32], [-0.12, 0.32], [0.6, -0.14], [-0.42, 0.16], [0.34, 0.42]];
function shade(color: number, k: number): number {
  const [t, hue] = SHADES[k], c = [16, 8, 0].map((sh) => (color >> sh) & 255), turned = c.map((v, i) => v + (c[(i + (hue > 0 ? 1 : 2)) % 3] - v) * Math.abs(hue));
  return turned.reduce((a, v) => (a << 8) | Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t), 0);
}
/** Vergibt Plätze so, dass Nachbarn verschiedene bekommen. Jeder behält möglichst den Platz, der aus seiner Nummer folgt. */
function apart(beside: Map<number, Set<number>>, most: number): Map<number, number> {
  const out = new Map<number, number>();
  for (const id of [...beside.keys()].sort((a, b) => a - b)) {
    const used = new Set([...beside.get(id)!].map((o) => out.get(o)));
    let k = id % most;
    for (let i = 0; i < most && used.has(k); i++) k = (k + 1) % most;
    out.set(id, k);
  }
  return out;
}
/** Farben der Provinzen und dazu je Zelle die Gruppe ihres Reichs (1 bis 63), damit Außengrenzen kräftiger werden als Provinzgrenzen */
export function countyColors(A: Age, S: Sphere, dry: (c: number) => boolean = () => true): { colors: Uint32Array; kin: Uint8Array } {
  const n = A.owner.length, colors = new Uint32Array(n), kin = new Uint8Array(n), of = Int32Array.from({ length: n }, (_, c) => countyOf(A, c)), lands = new Map<number, Set<number>>(), parts = new Map<number, Set<number>>();
  const set = (m: typeof lands, id: number) => { let s = m.get(id); if (!s) m.set(id, (s = new Set())); return s; };
  for (let c = 0; c < n; c++) if (A.owner[c] !== NO_REALM) {
    const a = set(lands, A.owner[c]), p = of[c] >= 0 ? set(parts, of[c]) : undefined;
    for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; if (A.owner[m] === NO_REALM) continue; if (A.owner[m] !== A.owner[c]) a.add(A.owner[m]); else if (p && of[m] >= 0 && of[m] !== of[c]) p.add(of[m]); }
  }
  const group = apart(lands, 63), tone = apart(parts, SHADES.length), color = A.realms.map((r) => num(r.color));
  for (let c = 0; c < n; c++) if (A.owner[c] !== NO_REALM && dry(c)) { colors[c] = shade(color[A.owner[c]], of[c] < 0 ? 0 : tone.get(of[c])!) || 1; kin[c] = group.get(A.owner[c])! + 1; }
  return { colors, kin };
}
/** Wozu eine Zelle gehört: Reich, Volk, Rasse oder Glaube, -1 = zu niemandem */
function belongs(A: Age, what: Cover): (c: number) => number {
  if (what === 'reiche') return (c) => (A.owner[c] === NO_REALM ? -1 : A.owner[c]);
  return (c) => (A.folk[c] === NO_FOLK ? -1 : what === 'voelker' ? A.folk[c] : what === 'rassen' ? A.cultures[A.folk[c]].race : faithAt(A, c));
}
/** Gruppe je Zelle (1 bis 63, 0 = keine) nach Reich, Volk, Rasse oder Glauben. Nachbarn haben immer verschiedene. */
export function kinOf(A: Age, S: Sphere, what: Cover = 'reiche', dry: (c: number) => boolean = () => true): Uint8Array {
  const n = A.owner.length, lands = new Map<number, Set<number>>(), kin = new Uint8Array(n), of = Int32Array.from({ length: n }, (_, c) => belongs(A, what)(c));
  for (let c = 0; c < n; c++) if (of[c] >= 0) {
    let a = lands.get(of[c]); if (!a) lands.set(of[c], (a = new Set()));
    for (let q = S.off[c]; q < S.off[c + 1]; q++) { const o = of[S.nb[q]]; if (o >= 0 && o !== of[c]) a.add(o); }
  }
  const group = apart(lands, 63);
  for (let c = 0; c < n; c++) if (of[c] >= 0 && dry(c)) kin[c] = group.get(of[c])! + 1;
  return kin;
}
/** Farben der Streifen: nur wo in einem Reich ein anderes Volk lebt oder ein anderer Glaube gilt als bei denen, die herrschen */
export function stripeColors(A: Age, what: Stripe, dry: (c: number) => boolean = () => true): Uint32Array {
  const of = belongs(A, what), own = A.realms.map((r) => (what === 'voelker' ? r.culture : what === 'rassen' ? A.cultures[r.culture].race : r.faith)), tone = (what === 'voelker' ? A.cultures : what === 'rassen' ? A.races : A.faiths).map((x) => num(x.color));
  return Uint32Array.from({ length: A.owner.length }, (_, c) => { const k = of(c); return A.owner[c] !== NO_REALM && k >= 0 && k !== own[A.owner[c]] && dry(c) ? tone[k] || 1 : 0; });
}
/** Farbe je Zelle für die gewählte Ebene */
export function storyColors(A: Age, layer: Exclude<StoryLayer, 'provinzen'>, area: number, dry: (c: number) => boolean = () => true, art = -1): Uint32Array {
  const lore = layer === 'wissen' ? A.cultures.map((k) => num(loreColor(A, k, art))) : [], out = new Uint32Array(A.pop.length), house = layer === 'haeuser', realm = A.realms.map((r) => num(house ? A.houses?.[rulerOf(A, r)?.house ?? -1]?.color ?? r.color : r.color)), folk = A.cultures.map((k) => num(k.color)), bread = A.cities.filter(alive).map((c) => c.price[0]).sort((a, b) => a - b), usual = bread[bread.length >> 1] || GOODS[0].base, race = A.races.map((r) => num(r.color)), faith = A.faiths.map((f) => num(f.color));
  for (let c = 0; c < out.length; c++) {
    if (!dry(c)) continue;
    if (layer === 'reiche' || layer === 'handel' || house) { if (A.owner[c] !== NO_REALM) out[c] = realm[A.owner[c]]; continue; }
    if (A.folk[c] === NO_FOLK) continue;
    const k = A.cultures[A.folk[c]];
    out[c] = layer === 'wissen' ? lore[k.id] : layer === 'voelker' ? folk[k.id] : layer === 'rassen' ? race[k.race] : layer === 'glaube' ? faith[faithAt(A, c)] : layer === 'menschen' ? step(DENSITY, A.pop[c] / area) : A.home[c] === NO_CITY ? 0 : step(BREAD, A.cities[A.home[c]].price[0] / usual);
  }
  return out;
}

/** Wo Städte liegen und wie groß sie sind, für ihre Lichter bei Nacht und die Felder ringsum */
export function townLights(s: Session, A?: Age) {
  const towns = A?.cities.filter(alive) ?? [], top = Math.max(1, ...towns.map((c) => c.pop));
  return towns.map((c) => ({ at: s.sphere.at(c.cell), size: Math.sqrt(c.pop / top) }));
}
/** Gezeichneter Lauf eines Handelswegs, leicht geglättet */
const wayLine = (S: Sphere, cells: ArrayLike<number>) => { const p = Array.from(cells, (c) => S.at(c)); return p.map((x, i) => (i && i < p.length - 1 ? norm(add(scale(x, 0.5), scale(add(p[i - 1], p[i + 1]), 0.25))) : x)); };
const MIN_WORTH = 0.4;
/** Straßen an Land, für die Schneisen im Wald */
export const roadLines = (s: Session, A?: Age): Vec3[][] => (A?.routes ?? []).filter((r) => !r.sea && r.worth > MIN_WORTH).map((r) => wayLine(s.sphere, r.cells));
/** Färbt jede Landzelle nach einer Eigenschaft der Natur. `bounds`: wessen Grenzen darüber laufen. */
export function paintNature(view: WorldRenderer, s: Session, layer: Layer, A?: Age, bounds: Cover | null = null) {
  if (isSeaTinted(layer)) {
    const { crust, age, height } = s.world.f, W = layer === 'stuerme' ? stormsOf(s) : null, F = layer === 'gezeiten' ? tideField(s) : null, Q = layer === 'beben' ? quakesOf(s.sphere, s.world) : null, grey = parseInt(LAND_GREY.slice(1), 16);
    view.paint(Uint32Array.from(age, (a, c) => (F ? (height[c] > s.world.sea || !F[c] ? grey : tideColor(F[c])) : W ? hitColor(W.hits[c]) : Q ? riskColor(Q.risk[c]) : crust[c] ? grey : ageColor(a))), A && bounds ? kinOf(A, s.sphere, bounds, (c) => height[c] > s.world.sea) : undefined);
    view.paintEdge = -1;
    return;
  }
  const { rock } = s.nature!.land, hex = (c: string) => parseInt(c.slice(1), 16), out = new Uint32Array(rock.length), life = layer === 'tierwelt' || layer === 'vielfalt' ? lifeOf(s) : null, ground = layer === 'bodenart' ? soilsOf(s.sphere, s.world, s.nature!) : rock, G = layer === 'lagen' ? s.ground! : null;
  const tint = !life ? (layer === 'bodenart' ? SOIL_COLORS : ROCK_COLORS).map(hex) : layer === 'tierwelt' ? life.realms.map((r) => hex(faunaColor(life, r.id))) : Array.from({ length: 101 }, (_, i) => hex(richColor(i / 100)));
  if (layer === 'regenzeit') { const k = s.nature!.climate; for (let c = 0; c < out.length; c++) if (rock[c]) out[c] = wetColor(k.summer[c], k.rain[c]); }
  else if (layer === 'kuesten') { const kind = coastsOf(s.sphere, s.world, s.nature!); for (let c = 0; c < out.length; c++) if (rock[c]) out[c] = hex(COAST_COLORS[kind[c]]); }
  else if (layer === 'flussgebiete') out.set(basinColors(s));
  else if (G) { const steps = GRADES.map(([, c]) => hex(c)); for (const c of G.land) out[c] = steps[gradeOf(worth(G, c))]; }
  else for (let c = 0; c < out.length; c++) if (rock[c]) out[c] = tint[!life ? ground[c] : layer === 'tierwelt' ? life.realm[c] : Math.round(life.rich[c] * 100)];
  view.paint(out, A && bounds ? kinOf(A, s.sphere, bounds, (c) => s.world.f.height[c] > s.world.sea) : undefined);
  view.paintEdge = 0;
}
/** Färbt die Karte eines Zeichners nach der gewählten Ebene. `bounds`: wessen Grenzen kräftig verlaufen, `stripes`: was als Streifen darüberliegt. */
export function paintStory(view: WorldRenderer, s: Session, A: Age, layer: StoryLayer, art = -1, bounds: Cover | null = null, stripes: Stripe | null = null) {
  const { f: { height }, sea } = s.world, dry = (c: number) => height[c] > sea, over = stripes ? stripeColors(A, stripes, dry) : undefined;
  if (layer === 'provinzen') { const { colors, kin } = countyColors(A, s.sphere, dry); view.paint(colors, kin, over); } else view.paint(storyColors(A, layer, 510.07e6 / s.world.cells, dry, art), bounds ? kinOf(A, s.sphere, bounds, dry) : undefined, over);
  view.paintEdge = layer === 'menschen' || layer === 'preise' ? 0 : 1;
}

interface Label { id: number; name: string; at: Vec3; size: number }
/** Mitte und Breite jeder Fläche. `of` nennt ihre Nummer je Zelle oder -1. Liegt die Mitte außerhalb, steht der Name in der Zelle `heart`. */
function labelsOf(A: Age, S: Sphere, P: { id: number; name: string; gone?: number }[], of: (c: number) => number, heart: (id: number) => number): Label[] {
  const sum = P.map(() => [0, 0, 0] as Vec3), n = P.map(() => 0);
  for (let c = 0; c < A.home.length; c++) { const p = of(c); if (p >= 0 && sum[p]) { for (let k = 0; k < 3; k++) sum[p][k] += S.pos[c * 3 + k]; n[p]++; } }
  return P.filter((p) => alive(p) && n[p.id]).map((p) => { const at = norm(sum[p.id]); return { id: p.id, name: p.name, at: of(S.locate(...at)) === p.id ? at : S.at(heart(p.id)), size: Math.sqrt(n[p.id] * 510.07e6 / A.home.length) }; }).sort((a, b) => b.size - a.size);
}
export class StoryMap {
  private g: CanvasRenderingContext2D;
  private of?: Age;
  private labels: Label[] = [];
  private counties: Label[] = [];
  private folks: Label[] = [];
  /** Völker, die noch keine Stadt haben */
  private camps = new Set<number>();
  private order: City[] = [];
  private ruins: City[] = [];
  private ways: { id: number; pts: Vec3[]; sea: boolean; worth: number; flow: number[] }[] = [];
  /** zuletzt gezeichnete Städte für das Antippen */
  private spots: [number, number, number, number][] = [];
  /** gezeichnete Namen und Schlachten, auch sie lassen sich antippen */
  private signs: { to: Ref; box: [number, number, number, number] }[] = [];

  /** Kartenstil, Platz in `STYLES` */
  style = 0;
  /** Städte als kleine Modelle, wo es passt */
  models = true;
  /** Nacht im Relief: In den Stadtmodellen brennt Licht */
  dark = false;
  /** Liegt an diesem Ort gerade Schnee? Dann sind auch die Dächer weiß. */
  frost: ((cell: number) => boolean) | null = null;
  /** Belegte Flächen der letzten Zeichnung, damit andere Namen ihnen ausweichen */
  taken: [number, number, number, number][] = [];
  private art = new Map<string, HTMLCanvasElement>();
  constructor(canvas: HTMLCanvasElement, private cam: Camera, private s: Session) { this.g = canvas.getContext('2d')!; }
  forget() { this.of = undefined; }

  private prepare(A: Age) {
    this.of = A;
    // Steigt das Meer, verschwinden überflutete Städte sofort von der Karte. Untergehen lässt sie erst die weitere Geschichte.
    const { f: { height }, sea } = this.s.world, dry = (c: number) => height[c] > sea;
    const S = this.s.sphere, sum = A.realms.map(() => [0, 0, 0] as Vec3), n = A.realms.map(() => 0);
    for (let c = 0; c < A.owner.length; c++) { const o = A.owner[c]; if (o !== NO_REALM && dry(c)) { const w = 1; sum[o][0] += S.pos[c * 3] * w; sum[o][1] += S.pos[c * 3 + 1] * w; sum[o][2] += S.pos[c * 3 + 2] * w; n[o]++; } }
    this.labels = A.realms.filter((r) => alive(r) && n[r.id]).map((r) => {
      // Liegt die Mitte im Ausland oder im Meer, rückt der Name zur nächsten eigenen Stadt
      let at = norm(sum[r.id]);
      const c = S.locate(...at);
      if (A.owner[c] !== r.id) { const own = A.cities.filter((x) => alive(x) && x.realm === r.id).map((x) => S.at(x.cell)); if (own.length) at = own.reduce((a, b) => (a[0] * at[0] + a[1] * at[1] + a[2] * at[2] > b[0] * at[0] + b[1] * at[1] + b[2] * at[2] ? a : b)); }
      return { id: r.id, name: r.name, at, size: Math.sqrt(n[r.id] * 510.07e6 / A.owner.length) };
    }).sort((a, b) => b.size - a.size);
    this.counties = labelsOf(A, S, A.provinces ?? [], (c) => countyOf(A, c), (id) => A.cities[A.provinces![id].seat].cell);
    const towns = new Map<number, City>();
    for (const c of A.cities) if (alive(c) && !((towns.get(c.culture)?.pop ?? 0) > c.pop)) towns.set(c.culture, c);
    this.folks = labelsOf(A, S, A.cultures, (c) => (A.folk[c] === NO_FOLK || !dry(c) ? -1 : A.folk[c]), (id) => { const t = towns.get(id)?.cell; return t !== undefined && A.folk[t] === id ? t : A.folk.indexOf(id); });
    this.camps = new Set(A.cultures.filter((k) => !towns.has(k.id)).map((k) => k.id));
    this.ruins = A.cities.filter((c) => !alive(c) && c.end && dry(c.cell) && !A.cities.some((x) => alive(x) && x.cell === c.cell));
    this.order = A.cities.filter((c) => alive(c) && dry(c.cell)).sort((a, b) => b.pop - a.pop);
    this.ways = A.routes.filter((r) => r.worth > MIN_WORTH).map((r) => ({ id: wayId(r), pts: wayLine(S, r.cells), sea: r.sea, worth: r.worth, flow: r.flow }));
  }
  /** Stadt unter dem Bildpunkt */
  cityAt(x: number, y: number, reach: number): number {
    let best = -1, d = reach;
    for (const [id, px, py, r] of this.spots) { const e = Math.hypot(px - x, py - y) - r; if (e < d) { d = e; best = id; } }
    return best;
  }

  /** Was unter dem Bildpunkt gemeint ist: Stadt, Name oder Schlacht. `reach` ist die Unschärfe des Fingers. */
  hit(x: number, y: number, reach: number): Ref | null {
    const sharp = this.cityAt(x, y, 5);
    if (sharp >= 0) return { kind: 'stadt', id: sharp };
    let best: Ref | null = null, d = reach;
    for (const { to, box: [l, t, r, b] } of this.signs) {
      // Ein Name zählt nur, wenn der Finger ihn wirklich trifft, sonst verdeckt er das Land ringsum
      const e = Math.hypot(Math.max(l - x, 0, x - r), Math.max(t - y, 0, y - b));
      if (e < Math.min(d, 6)) { d = e; best = to; }
    }
    if (best) return best;
    const near = this.cityAt(x, y, reach);
    return near >= 0 ? { kind: 'stadt', id: near } : null;
  }

  private flag(p: [number, number] | null) {
    const { g } = this;
    if (!p) return;
    g.beginPath(); g.arc(p[0], p[1], 11, 0, 7); g.strokeStyle = PAPER; g.lineWidth = 6; g.stroke(); g.strokeStyle = RED; g.lineWidth = 3; g.stroke();
  }
  /** Reiseweg: an Land durchgezogen, auf See gestrichelt */
  private drawTrip(j: Journey) {
    const { g, cam } = this;
    for (const [lw, c] of [[7, PAPER], [3.4, RED]] as const) for (const sea of [false, true]) {
      g.beginPath(); g.strokeStyle = c; g.lineWidth = lw; g.setLineDash(sea && c === RED ? [2, 7] : []);
      let last: [number, number] | null = null;
      j.pts.forEach((q, i) => {
        const p = cam.toScreen(q.at), wet = q.sea || !!j.pts[i - 1]?.sea;
        if (p && last && wet === sea && Math.hypot(p[0] - last[0], p[1] - last[1]) < cam.w * 0.5) { g.moveTo(last[0], last[1]); g.lineTo(p[0], p[1]); }
        last = p;
      });
      g.stroke();
    }
    g.setLineDash([]);
    for (const q of [j.pts[0], j.pts[j.pts.length - 1]]) this.flag(cam.toScreen(q.at));
  }

  private drawRider(r: { at: Vec3; sea: boolean; left: boolean }) {
    const { g } = this, p = this.cam.toScreen(r.at);
    if (!p) return;
    g.save(); g.translate(...p); g.scale(1.9, 1.9);
    g.beginPath(); g.ellipse(0, 0, 11, 4.4, 0, 0, 7); g.lineWidth = 3; g.strokeStyle = PAPER; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = RED; g.stroke();
    if (r.sea) {
      if (r.left) g.scale(-1, 1);
      drawShip(g, RED);
    } else { if (r.left) g.scale(-1, 1); figure(g, 3, '#a3195b', { back: true }); }
    g.restore();
  }

  /** Handelsweg unter dem Bildpunkt, oder -1. Nur sichtbare Wege zählen. */
  wayAt(x: number, y: number, reach: number): number {
    let best = -1, d = reach;
    for (const w of this.ways) {
      let last: [number, number] | null = null;
      for (const q of w.pts) {
        const p = this.cam.toScreen(q);
        if (p && last && Math.hypot(p[0] - last[0], p[1] - last[1]) < this.cam.w * 0.5) {
          const a = p[0] - last[0], b = p[1] - last[1], t = Math.max(0, Math.min(1, ((x - last[0]) * a + (y - last[1]) * b) / (a * a + b * b || 1))), e = Math.hypot(last[0] + a * t - x, last[1] + b * t - y);
          if (e < d) { d = e; best = w.id; }
        }
        last = p;
      }
    }
    return best;
  }
  private line(pts: Vec3[], dash: number[], color: string, wide: number) {
    const { g, cam } = this;
    g.beginPath();
    let last: [number, number] | null = null;
    for (const q of pts) { const p = cam.toScreen(q); if (p && last && Math.hypot(p[0] - last[0], p[1] - last[1]) < cam.w * 0.5) g.lineTo(p[0], p[1]); else if (p) g.moveTo(p[0], p[1]); last = p; }
    g.setLineDash([]); g.strokeStyle = PAPER; g.lineWidth = wide + 3.5; g.stroke(); g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = wide; g.stroke(); g.setLineDash([]);
  }
  private oneWay(id: number) { const w = this.ways.find((x) => x.id === id); if (w) this.line(w.pts, w.sea ? [7, 6] : [], RED, 3.4); }
  /** Verbindet die Orte eines Schatzes der Reihe nach, mit Nummern */
  private stations(cells: number[]) {
    const { g } = this, S = this.s.sphere, at = cells.map((c) => S.at(c));
    for (let i = 1; i < at.length; i++) this.line(Array.from({ length: 17 }, (_, k) => norm(add(scale(at[i - 1], 1 - k / 16), scale(at[i], k / 16)))), [3, 7], RED, 3);
    g.save(); g.font = '700 14px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const seen = new Map<number, number>();
    cells.forEach((c, i) => {
      const p = this.cam.toScreen(at[i]), k = seen.get(c) ?? 0;
      seen.set(c, k + 1);
      if (!p) return;
      // Kam er mehrmals an denselben Ort, stehen die Nummern nebeneinander
      const x = p[0] - 16 - 20 * k, y = p[1] - 16;
      g.beginPath(); g.arc(x, y, 10, 0, 7); g.fillStyle = RED; g.fill(); g.strokeStyle = PAPER; g.lineWidth = 2; g.stroke(); g.fillStyle = PAPER; g.fillText(String(i + 1), x, y + 1);
    });
    g.restore();
  }

  /** Schlachten eines Kriegs in ihrer Reihenfolge. Wurde ein Ort mehrmals umkämpft, trägt ein Schild alle Nummern. */
  private campaign(cells: number[], war: number) {
    const { g } = this, at = new Map<number, number[]>();
    cells.forEach((c, i) => at.set(c, [...(at.get(c) ?? []), i + 1]));
    g.save(); g.font = '700 14px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [c, list] of at) {
      const p = this.cam.toScreen(this.s.sphere.at(c));
      if (!p) continue;
      const text = list.length > 3 ? `${list[0]} bis ${list.at(-1)}` : list.join(', '), wide = Math.max(20, g.measureText(text).width + 12), x = p[0] - 6 - wide / 2, y = p[1] - 16;
      this.signs.push({ to: { kind: 'krieg', id: war }, box: [x - wide / 2, y - 10, x + wide / 2, y + 10] });
      g.beginPath(); g.roundRect(x - wide / 2, y - 10, wide, 20, 10); g.fillStyle = RED; g.fill(); g.strokeStyle = PAPER; g.lineWidth = 2; g.stroke(); g.fillStyle = PAPER; g.fillText(text, x, y + 1);
    }
    g.restore();
  }

  /** Wohin eine Ware fließt: je mehr, desto dicker, mit Pfeil in der Mitte */
  private goodWays(good: number, near: number) {
    const { g, cam } = this, list = this.ways.map((w) => ({ w, v: w.flow[good] ?? 0 })).filter((x) => x.v), top = Math.max(1e-6, ...list.map((x) => Math.abs(x.v))), tone = GOODS[good].color;
    for (const { w, v } of list) {
      const share = Math.abs(v) / top;
      if (share < (near > 13 ? 0.02 : 0.004)) continue;
      const P = (v > 0 ? w.pts : [...w.pts].reverse()).map((q) => cam.toScreen(q)), wide = 1.2 + 6 * Math.sqrt(share);
      g.beginPath();
      let last: [number, number] | null = null, len = 0;
      for (const p of P) { if (p && last && Math.hypot(p[0] - last[0], p[1] - last[1]) < cam.w * 0.5) { g.lineTo(p[0], p[1]); len += Math.hypot(p[0] - last[0], p[1] - last[1]); } else if (p) g.moveTo(p[0], p[1]); last = p; }
      if (!len) continue;
      g.setLineDash([]); g.strokeStyle = `rgba(${HALO},.8)`; g.lineWidth = wide + 2.4; g.stroke();
      g.setLineDash(w.sea ? [6, 5] : []); g.strokeStyle = tone; g.lineWidth = wide; g.stroke(); g.setLineDash([]);
      const i = Math.floor(P.length / 2), a = P[i - 1], b = P[i];
      if (len < 26 || !a || !b || share < 0.05) continue;
      const r = 5 + wide * 0.9, t = Math.atan2(b[1] - a[1], b[0] - a[0]);
      g.save(); g.translate(b[0], b[1]); g.rotate(t); g.beginPath(); g.moveTo(r, 0); g.lineTo(-r * 0.7, -r * 0.8); g.lineTo(-r * 0.7, r * 0.8); g.closePath(); g.lineWidth = 3; g.strokeStyle = `rgba(${HALO},.9)`; g.stroke(); g.fillStyle = tone; g.fill(); g.restore();
    }
  }

  draw(o: { /** Krieg, dessen Schlachten nummeriert erscheinen */ war?: number; layer: string; /** Namen der Reiche auch in einer Ansicht, die sonst keine trägt */ realms?: boolean; city: number; /** Zelle des gewählten Dorfs */ village?: number; realm: number; /** hervorgehobene Provinz */ province?: number; keep: [number, number, number, number][]; trip: Journey | null; /** Reisender während eines Flugs */ rider?: { at: Vec3; sea: boolean; left: boolean } | null; from: number; /** jede Stadt zeigen, auch aus der Ferne */ all?: boolean; /** Nur die Wege dieser Ware, in ihrer Farbe und mit Richtung */ good?: number; /** gewählter Handelsweg */ way?: number; /** Zellen, in denen ein Schatz nacheinander lag */ stops?: number[]; /** so viel mal mehr Städte und Namen, für große Bilder */ more?: number }) {
    const { g, cam } = this, A = this.s.age, S = this.s.sphere;
    this.spots = []; this.signs = []; this.taken = [];
    ({ ink: INK, paper: PAPER, mark: RED, halo: HALO } = STYLES[this.style]);
    if (!A) return;
    if (this.of !== A) this.prepare(A);
    const near = cam.kmPerPx, on = (p: [number, number] | null, m = 20): p is [number, number] => !!p && p[0] > -m && p[1] > -m && p[0] < cam.w + m && p[1] < cam.h + m;
    g.lineCap = g.lineJoin = 'round';
    // Wege: das Netz erst aus der Nähe, in der Handelsebene immer und nach Wert gewichtet
    const trade = o.layer === 'handel', top = Math.max(1, ...this.ways.map((w) => w.worth));
    if ((o.good ?? -1) >= 0) this.goodWays(o.good!, near);
    // Zwischen Provinzgrenzen wären Wege aus der Ferne nur ein zweites Netz von Linien
    else if (trade || near < (o.layer === 'provinzen' ? 4 : 13)) for (const w of this.ways) {
      if (!trade && near > 7 && w.worth < 300) continue;
      let on_ = false;
      g.beginPath();
      let last: [number, number] | null = null;
      for (const q of w.pts) { const p = cam.toScreen(q); if (p && last && Math.hypot(p[0] - last[0], p[1] - last[1]) < cam.w * 0.5) { g.lineTo(p[0], p[1]); on_ ||= on(p); } else if (p) g.moveTo(p[0], p[1]); last = p; }
      if (!on_) continue;
      const thick = trade ? 0.7 + 5.5 * Math.sqrt(w.worth / top) : 1.4;
      g.setLineDash(w.sea ? [5, 5] : []);
      if (trade || !w.sea) { g.strokeStyle = trade ? `rgba(${HALO},.75)` : `rgba(${HALO},.4)`; g.lineWidth = thick + 1.6; g.stroke(); }
      g.strokeStyle = w.sea ? 'rgba(20,48,63,.6)' : trade ? '#8a4b1f' : 'rgba(92,58,32,.85)'; g.lineWidth = thick; g.stroke();
    }
    g.setLineDash([]);
    // Handelsschiffe auf den Seewegen im Relief. Mit den Jahren ziehen sie weiter.
    const fleet: [number, number][] = [];
    if (this.models && cam.mode === 'relief' && !STYLES[this.style].drawn && STYLES[this.style].key !== 'nacht' && near < 5) this.ways.forEach((w, i) => {
      if (!w.sea || w.pts.length < 3) return;
      for (let n = 0; n < Math.min(3, Math.ceil(w.pts.length / 9)); n++) {
        const back = (i + n) % 2, t = (i * 0.618 + n * 0.37 + A.year * 0.013) % 1, at = 0.5 + (w.pts.length - 2) * (back ? 1 - t : t), a = Math.floor(at), here = norm(add(scale(w.pts[a], 1 - at + a), scale(w.pts[a + 1], at - a)));
        if (this.s.world.f.height[S.locate(...here)] > this.s.world.sea) continue;
        const p = cam.toScreen(here), q = cam.toScreen(w.pts[back ? a : a + 1]);
        if (!on(p) || !q || fleet.some((f) => Math.abs(f[0] - p[0]) < 34 && Math.abs(f[1] - p[1]) < 22)) continue;
        fleet.push(p);
        const size = 1.05 * Math.min(1.2, Math.max(0.6, (3 / near) ** 0.35)), wake = q[0] < p[0] ? 1 : -1;
        g.save(); g.translate(...p); g.scale(size * -wake, size);
        g.strokeStyle = this.dark ? 'rgba(150,175,205,.35)' : 'rgba(255,255,255,.75)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-7, 1.4); g.lineTo(-17, 2.6); g.moveTo(-6, 2.4); g.lineTo(-13, 4.6); g.moveTo(-4, 2); g.lineTo(8, 1.6); g.stroke();
        drawShip(g, RED, this.dark); g.restore();
      }
    });
    if (o.way !== undefined) this.oneWay(o.way);
    if ((o.stops?.length ?? 0) > 1) this.stations(o.stops!);
    if (o.trip) this.drawTrip(o.trip); else if (o.from >= 0) this.flag(cam.toScreen(S.at(o.from)));
    const fights: { x: number; y: number; colors: string[]; war: number }[] = [];
    // Schlachten der letzten zehn Jahre, nach dem Frieden verblassen sie bald
    if (o.war !== undefined && A.wars[o.war]) this.campaign(A.wars[o.war].battles.map((b) => b.cell), o.war);
    for (const w of A.wars) if (w.id !== o.war && (w.end ?? A.year) > A.year - 4) for (const b of w.battles) if (b.year > A.year - 10) {
      const p = cam.toScreen(S.at(b.cell));
      if (!on(p)) continue;
      if (this.models && cam.mode === 'relief' && w.end === undefined && b === w.battles[w.battles.length - 1] && b.year > A.year - 3 && near < 6) {
        // Der Krieg tobt noch: Zwei Heerhaufen in den Farben der Reiche stehen sich vor der Stadt gegenüber
        const f = this.s.world.f, land = [...S.nb.slice(S.off[b.cell], S.off[b.cell + 1])].filter((c) => f.height[c] > this.s.world.sea).map((c) => cam.toScreen(S.at(c))).filter((q) => !!q).map((q) => Math.atan2(q[1] - p[1], q[0] - p[0]));
        // Auf festem Boden, am liebsten schräg vor der Stadt, damit weder sie noch ihr Name verdeckt wird
        const way = land.sort((q, r) => Math.sin(r) - 0.5 * Math.cos(r) - Math.sin(q) + 0.5 * Math.cos(q))[0] ?? 0.6;
        fights.push({ x: p[0] + 52 * Math.cos(way), y: p[1] + 34 * Math.sin(way) + 4, colors: [0, 1].map((side) => A.realms[b.told?.who[side] ?? w.sides[side][0]]?.color ?? '#7d93a0'), war: w.id });
        continue;
      }
      const [x, y] = [p[0] + 11, p[1] - 11];
      this.signs.push({ to: { kind: 'krieg', id: w.id }, box: [x - 6, y - 6, x + 6, y + 6] });
      for (const [lw, c] of [[5, PAPER], [2.2, RED]] as const) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x - 5, y - 5); g.lineTo(x + 5, y + 5); g.moveTo(x + 5, y - 5); g.lineTo(x - 5, y + 5); g.stroke(); }
    }
    // Piratennester: schwarze Flagge
    if (near < 60) for (const n of A.nests ?? []) if (n.gone === undefined) {
      const p = cam.toScreen(S.at(n.cell));
      if (!on(p)) continue;
      const [x, y] = p, wave = () => { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 20); g.lineTo(x + 15, y - 15.5); g.lineTo(x, y - 9); };
      this.signs.push({ to: { kind: 'nest', id: n.id }, box: [x - 3, y - 21, x + 16, y + 3] });
      wave(); g.strokeStyle = PAPER; g.lineWidth = 5; g.stroke(); wave(); g.fillStyle = INK; g.fill(); g.strokeStyle = INK; g.lineWidth = 2; g.stroke();
      g.fillStyle = PAPER; g.beginPath(); g.arc(x + 5, y - 15, 2, 0, 7); g.fill();
    }
    // Fischerdörfer: ein kleiner Anker, wo viele Boote ablegen und noch keine Stadt steht
    if (near < 5) for (const l of A.landings ?? []) if (l.use >= HAMLET) {
      const p = cam.toScreen(S.at(l.cell));
      if (!on(p)) continue;
      const [x, y] = p, shape = () => { g.beginPath(); g.arc(x, y - 5, 1.8, 0, 7); g.moveTo(x, y - 3); g.lineTo(x, y + 5); g.moveTo(x - 3, y - 0.8); g.lineTo(x + 3, y - 0.8); g.moveTo(x - 5, y + 1.5); g.quadraticCurveTo(x - 4, y + 5.5, x, y + 5.5); g.quadraticCurveTo(x + 4, y + 5.5, x + 5, y + 1.5); };
      for (const [lw, col] of [[4.6, PAPER], [1.6, INK]] as const) { shape(); g.strokeStyle = col; g.lineWidth = lw; g.stroke(); }
    }
    // Ruinen: zwei abgebrochene Säulen
    if (near < 14) for (const c of this.ruins) {
      const p = cam.toScreen(S.at(c.cell));
      if (!on(p)) continue;
      const [x, y] = p, shape = () => { g.beginPath(); g.moveTo(x - 6, y + 4); g.lineTo(x + 6, y + 4); g.moveTo(x - 3.5, y + 4); g.lineTo(x - 3.5, y - 5); g.moveTo(x + 3.5, y + 4); g.lineTo(x + 3.5, y - 1); };
      this.signs.push({ to: { kind: 'stadt', id: c.id }, box: [x - 7, y - 7, x + 7, y + 6] });
      for (const [lw, col] of [[5, PAPER], [2, c.id === o.city ? RED : INK]] as const) { shape(); g.strokeStyle = col; g.lineWidth = lw; g.stroke(); }
      if (near < 6) { g.font = 'italic 400 13px "Alegreya Sans", sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.lineWidth = 3.5; g.strokeStyle = `rgba(${HALO},.88)`; g.strokeText(c.name, x + 10, y); g.fillStyle = INK; g.fillText(c.name, x + 10, y); }
    }
    // Städte: je näher, desto mehr
    const sick = new Set(A.plagues.flatMap((p) => p.now)), boxes: [number, number, number, number][] = [], most = o.all ? this.order.length : Math.round(Math.min(this.order.length, (26 * (16 / near) ** 1.5 + 8) * (o.more ?? 1))), capital = new Set(A.realms.filter(alive).map((r) => r.capital));
    const names: [City, number, number, number][] = [];
    // Im Relief und auf gezeichneten Karten stehen kleine Stadtmodelle statt Punkten, die hinteren zuerst
    const look = STYLES[this.style], models = this.models && (look.drawn ? near < 11 : cam.mode === 'relief' && look.key !== 'nacht' && near < 7), k = Math.round(10 * Math.min(1.2, Math.max(0.55, (look.drawn ? 1 : 0.85) * (3 / near) ** 0.35))) / 10, stand: { c: City; x: number; y: number; kind: number }[] = [];
    this.order.forEach((c, rank) => {
      const cap = capital.has(c.id), show = rank < most || (cap && near < 40) || c.id === o.city;
      if (!show) return;
      const p = cam.toScreen(S.at(c.cell));
      if (!on(p)) return;
      const r = Math.max(2.2, Math.min(8, (1.1 + Math.log10(c.pop / 1500 + 1) * 2) * Math.min(1.25, (20 / near) ** 0.35)));
      if (models) {
        const kind = cap ? 3 : c.walls !== undefined ? 2 : c.pop > 12000 ? 1 : 0, half = [11, 15, 22, 25][kind] * k, y = p[1] - half * 0.45;
        stand.push({ c, x: p[0], y: p[1], kind }); this.spots.push([c.id, p[0], y, half * 0.8]); boxes.push([p[0] - half, p[1] - half * 1.2, p[0] + half, p[1] + 4 * k]); names.push([c, p[0], y, half]);
        return;
      }
      g.fillStyle = sick.has(c.id) ? RED : cap ? INK : PAPER; g.strokeStyle = c.id === o.city ? RED : cap ? PAPER : INK; g.lineWidth = c.id === o.city ? 3 : 1.6;
      g.beginPath(); if (cap) g.rect(p[0] - r, p[1] - r, 2 * r, 2 * r); else g.arc(p[0], p[1], r, 0, 7);
      g.fill(); g.stroke();
      this.spots.push([c.id, p[0], p[1], r]);
      boxes.push([p[0] - r, p[1] - r, p[0] + r, p[1] + r]);
      names.push([c, p[0], p[1], r]);
    });
    for (const t of stand.sort((a, b) => a.y - b.y)) {
      // Eine Lichtung, sonst verschwindet die Stadt zwischen gezeichneten Bäumen
      if (look.drawn) { const q = [14, 19, 26, 29][t.kind] * k, y = t.y - q * 0.32, glow = g.createRadialGradient(t.x, y, q * 0.45, t.x, y, q); glow.addColorStop(0, `rgba(${HALO},.9)`); glow.addColorStop(1, `rgba(${HALO},0)`); g.fillStyle = glow; g.beginPath(); g.arc(t.x, y, q, 0, 7); g.fill(); }
      // Nachts liegt der Schein der Fenster auf dem Land ringsum
      if (this.dark) { const q = [16, 22, 32, 38][t.kind] * k, y = t.y - q * 0.12; g.save(); g.translate(t.x, y); g.scale(1, 0.55); const glow = g.createRadialGradient(0, 0, 0, 0, 0, q); glow.addColorStop(0, 'rgba(255,184,86,.62)'); glow.addColorStop(0.45, 'rgba(255,160,66,.24)'); glow.addColorStop(1, 'rgba(255,150,60,0)'); g.fillStyle = glow; g.beginPath(); g.arc(0, 0, q, 0, 7); g.fill(); g.restore(); }
      const chosen = t.c.id === o.city, half = [12, 16, 22, 25][t.kind] * k;
      if (chosen || sick.has(t.c.id)) { g.beginPath(); g.ellipse(t.x, t.y, half * 1.15, half * 0.42, 0, 0, 7); if (chosen) { g.lineWidth = 6; g.strokeStyle = PAPER; g.stroke(); g.lineWidth = 3; g.strokeStyle = RED; g.stroke(); } else { g.fillStyle = 'rgba(163,25,91,.45)'; g.fill(); } }
      const fine = Math.min(4, k * Math.max(1, g.getTransform().a)), color = A.realms[t.c.realm]?.color ?? '#7d93a0', style = this.dark ? 'mondlicht' : look.key, snow = !!this.frost?.(t.c.cell), key = `${style}${snow ? 'schnee' : ''}${t.kind}${t.c.id % 5}${color}${fine}`;
      let art = this.art.get(key);
      if (!art) { if (this.art.size > 400) this.art.clear(); this.art.set(key, art = townModel(t.kind, snow ? { ...lookOf(style, color), roofs: this.dark ? ['#8f9bb2', '#8390a8', '#9aa6bb'] : ['#f1f5f8', '#e4ecf1', '#f8fafc'] } : lookOf(style, color), t.c.id % 5, fine)); }
      g.drawImage(art, t.x - (MODEL / 2) * k, t.y - (FOOT - 2) * k, MODEL * k, MODEL * k);
    }
    for (const f of fights) {
      const size = 1.15 * Math.min(1.2, Math.max(0.7, (3 / near) ** 0.35));
      this.signs.push({ to: { kind: 'krieg', id: f.war }, box: [f.x - 26 * size, f.y - 20 * size, f.x + 26 * size, f.y + 6 * size] });
      boxes.push([f.x - 28 * size, f.y - 22 * size, f.x + 28 * size, f.y + 6 * size]);
      g.save(); g.translate(f.x, f.y); g.scale(size, size);
      g.fillStyle = 'rgba(92,64,42,.28)'; g.beginPath(); g.ellipse(0, 0, 25, 7.5, 0, 0, 7); g.fill();
      for (const [x, y, k, flag] of [[20, -4, 3, false], [11, -2.5, 0, true], [16, 1.5, 0, false], [8, 3, 1, false]] as const) for (const side of [0, 1]) {
        g.save(); g.translate(side ? x : -x, y); if (side) g.scale(-1, 1); figure(g, k, f.colors[side], { back: true, flag }); g.restore();
      }
      g.restore();
    }
    if (o.rider) this.drawRider(o.rider);
    this.taken = boxes;
    const free = (b: [number, number, number, number]) => boxes.every((q) => b[2] < q[0] || b[0] > q[2] || b[3] < q[1] || b[1] > q[3]);
    // Namen der Reiche zuerst, sie dürfen Städte überdecken, aber nicht einander
    g.textBaseline = 'middle'; g.textAlign = 'center';
    const lands: [number, number, number, number][] = [...o.keep];
    // In der Ansicht der Herrscherhäuser führt das Wappen zum Haus, sonst zum Reich
    const holder = (id: number): Ref => { const p = o.layer === 'haeuser' ? rulerOf(A, A.realms[id]) : undefined; return p ? { kind: 'haus', id: p.house } : { kind: 'reich', id }; };
    if (o.realms || o.layer === 'reiche' || o.layer === 'handel' || o.layer === 'haeuser') for (const l of this.labels) {
      const p = cam.toScreen(l.at), wide = l.size / near, px = Math.min(34, Math.max(15, (wide / Math.max(4, l.name.length)) * 1.25));
      if (!on(p, 80) || (wide < 46 && l.id !== o.realm)) continue;
      g.font = `italic 700 ${px}px "Alegreya", Georgia, serif`;
      const w = g.measureText(l.name).width / 2 + 3, b: [number, number, number, number] = [p[0] - w, p[1] - px * 0.6, p[0] + w, p[1] + px * 0.6];
      if (lands.some((q) => !(b[2] < q[0] || b[0] > q[2] || b[3] < q[1] || b[1] > q[3]))) continue;
      lands.push(b);
      this.signs.push({ to: { kind: 'reich', id: l.id }, box: b });
      g.lineWidth = 4.5; g.strokeStyle = `rgba(${HALO},.82)`; g.strokeText(l.name, p[0], p[1]);
      g.fillStyle = l.id === o.realm ? RED : INK; g.fillText(l.name, p[0], p[1]);
      // Auf großen Flächen steht das Wappen über dem Namen
      if (wide > 130) { const size = Math.min(44, px * 1.15), y = b[1] - size * 0.62; drawArms(g, armsOf(A, A.realms[l.id], this.s.world.seed), p[0], y, size); const q: typeof b = [p[0] - size / 2, y - size * 0.6, p[0] + size / 2, b[1]]; lands.push(q); this.signs.push({ to: holder(l.id), box: q }); }
    }
    const folk = o.layer === 'voelker' || o.layer === 'wissen';
    if (o.layer === 'provinzen' || folk) for (const l of folk ? this.folks : this.counties) {
      const p = cam.toScreen(l.at), camp = folk && this.camps.has(l.id), wide = l.size / near, px = Math.min(24, Math.max(camp ? 16 : 14, (wide / Math.max(4, l.name.length)) * 1.2));
      if (!on(p, 60) || (wide < 54 && !camp && (folk || l.id !== o.province))) continue;
      // Ein Volk ohne Stadt ist oft winzig, deshalb steht ein Punkt in seiner Farbe über dem Namen
      if (camp) { g.beginPath(); g.arc(p[0], p[1] - px, 6, 0, 7); g.fillStyle = A.cultures[l.id].color; g.fill(); g.lineWidth = 2; g.strokeStyle = PAPER; g.stroke(); }
      g.font = `italic 700 ${px}px "Alegreya", Georgia, serif`;
      const w = g.measureText(l.name).width / 2 + 3, b: [number, number, number, number] = [p[0] - w, p[1] - px * 0.6, p[0] + w, p[1] + px * 0.6];
      if (lands.some((q) => !(b[2] < q[0] || b[0] > q[2] || b[3] < q[1] || b[1] > q[3]))) continue;
      lands.push(b);
      this.signs.push({ to: { kind: folk ? 'volk' : 'provinz', id: l.id }, box: b });
      g.lineWidth = 4; g.strokeStyle = `rgba(${HALO},.82)`; g.strokeText(l.name, p[0], p[1]);
      g.fillStyle = !folk && l.id === o.province ? RED : INK; g.fillText(l.name, p[0], p[1]);
    }
    boxes.push(...lands);
    g.textAlign = 'left';
    let left = (near < 5 ? 90 : 26) * (o.more ?? 1);
    for (const [c, x, y, r] of names) {
      if (!left && c.id !== o.city) break;
      const px = Math.min(18, 13.5 + r * 0.45);
      g.font = `500 ${px}px "Alegreya Sans", sans-serif`;
      const w = g.measureText(c.name).width, sides: [number, number, number, number][] = [[x + r + 3, y - px * 0.55, x + r + 5 + w, y + px * 0.55], [x - r - 5 - w, y - px * 0.55, x - r - 3, y + px * 0.55], [x - w / 2, y - r - px - 2, x + w / 2, y - r - 2]];
      const b = sides.find((q) => free(q) && cam.onGround(q)) ?? (c.id === o.city ? sides[0] : undefined);
      if (!b) continue;
      boxes.push(b); left--;
      this.signs.push({ to: { kind: 'stadt', id: c.id }, box: b });
      g.lineWidth = 3.5; g.strokeStyle = `rgba(${HALO},.88)`; g.strokeText(c.name, b[0], (b[1] + b[3]) / 2);
      g.fillStyle = c.id === o.city ? RED : INK; g.fillText(c.name, b[0], (b[1] + b[3]) / 2);
    }
    // Dörfer: ein kleines Haus, erst aus der Nähe. Am Landeplatz steht schon der Anker. Unter einem Namen, Wappen oder Stadtbild sähe es wie ein Fehler aus und bleibt weg.
    const hamlets: [Village, number, number][] = [], houses: typeof boxes = [];
    if (near < 5) { const quays = new Set((A.landings ?? []).filter((l) => l.use >= HAMLET).map((l) => l.cell)); for (const v of A.villages ?? []) {
      const p = cam.toScreen(S.at(v.cell));
      if (!on(p)) continue;
      const [x, y] = p, spot: [number, number, number, number] = [x - 5, y - 5, x + 5, y + 5];
      if (v.cell !== o.village && !free(spot)) continue;
      const shape = () => { g.beginPath(); g.moveTo(x - 4, y + 3.5); g.lineTo(x - 4, y - 0.5); g.lineTo(x, y - 4.5); g.lineTo(x + 4, y - 0.5); g.lineTo(x + 4, y + 3.5); g.closePath(); };
      houses.push(spot); hamlets.push([v, x, y]);
      this.signs.push({ to: { kind: 'dorf', id: v.cell }, box: [x - 6, y - 6, x + 6, y + 6] });
      if (quays.has(v.cell)) continue;
      g.lineJoin = 'round'; shape(); g.strokeStyle = PAPER; g.lineWidth = 4; g.stroke(); g.fillStyle = PAPER; g.fill(); g.strokeStyle = v.cell === o.village ? RED : INK; g.lineWidth = 1.4; g.stroke();
    } }
    boxes.push(...houses);
    // Namen der Dörfer bekommen, was übrig bleibt
    if (near < 3) for (const [v, x, y] of hamlets) {
      g.font = 'italic 400 12.5px "Alegreya Sans", sans-serif';
      const w = g.measureText(v.name).width, sides: [number, number, number, number][] = [[x + 7, y - 7, x + 9 + w, y + 7], [x - 9 - w, y - 7, x - 7, y + 7]], b = sides.find((q) => free(q) && cam.onGround(q));
      if (!b) continue;
      boxes.push(b); this.signs.push({ to: { kind: 'dorf', id: v.cell }, box: b });
      g.lineWidth = 3.5; g.strokeStyle = `rgba(${HALO},.88)`; g.strokeText(v.name, b[0], y); g.fillStyle = v.cell === o.village ? RED : INK; g.fillText(v.name, b[0], y);
    }
  }
}
