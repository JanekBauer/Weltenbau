import type { Session } from '../app/session';
import { download, fileName } from '../app/storage';
import { CANAL, THINGS, W, WALL, WARDS, WAYS, canMove, cityPlan, inside, middle, nearest, thin, toLine, urban, wayLine, type Block, type P, type Plan, type PlanInput } from '../core/history/cityplan';
import { NO_REALM, alive, type City, type PlanEdit } from '../core/history/types';
import { Biome } from '../core/land';
import { hashStr } from '../core/random';
import { dot, type Vec3 } from '../core/vec';
import { BIOME_COLORS } from '../view/shaders';
import { SHADE, SUN, TILT, Town3d, ground, project, type TownCam } from '../view/town3d';
import { ROOF, hullOf, shadows, ships, townArt, type TownArt } from '../view/townart';
import { short } from './chart';
import { WARD_TEXTS, WONDER_TEXTS, sights, wardPeople, wardTitle } from './citytexts';
import { h, icon, nf, onBack } from './dom';
import { Input, type WheelMode } from './input';

const TREES: Partial<Record<number, number>> = { [Biome.Regenwald]: 1, [Biome.Trockenwald]: 0.7, [Biome.Laubwald]: 0.75, [Biome.Mischwald]: 0.8, [Biome.Nadelwald]: 0.85, [Biome.Hartlaub]: 0.4, [Biome.Savanne]: 0.25, [Biome.Sumpf]: 0.5, [Biome.Grasland]: 0.2, [Biome.Steppe]: 0.08, [Biome.Wueste]: 0.02, [Biome.Tundra]: 0.06, [Biome.Eis]: 0, [Biome.Fels]: 0.12 };
/** Womit gerade gearbeitet wird. Ohne Werkzeug wird geschoben und ausgewählt. */
type Tool = '' | 'weg' | 'bauwerk' | 'abriss' | 'schrift';
/** Ein Griff im Plan: der Punkt zum Ziehen und was sich dadurch ändert */
interface Grip { at: P; main: boolean; fits?: (to: P) => boolean; set: (e: PlanEdit, to: P) => void }
const round = (p: P): P => [+p[0].toFixed(3), +p[1].toFixed(3)];
const swap = <T>(list: T[], i: number, to: T): T[] => list.map((x, k) => (k === i ? to : x));
/** Tageszeiten der 3D-Ansicht: Name und wie weit die Nacht ist */
const HOURS = [['Tag', 0], ['Abend', 0.5], ['Nacht', 1]] as const;
const INK = '#14303f', MARK = '#a3195b';
const tint = (a: string, b: string, t: number) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), f = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t); return `rgb(${f(16)} ${f(8)} ${f(0)})`; };

/** Himmelsrichtung von a nach b, 0 ist Osten, π/2 Norden */
function heading(a: Vec3, b: Vec3): number {
  const l = Math.hypot(a[0], a[2]) || 1e-9, east: Vec3 = [a[2] / l, 0, -a[0] / l], north: Vec3 = [a[1] * east[2] - a[2] * east[1], a[2] * east[0] - a[0] * east[2], a[0] * east[1] - a[1] * east[0]];
  return Math.atan2(dot(b, north), dot(b, east));
}
/** Sammelt, was die Welt über die Lage der Stadt weiß. */
export function planInput(s: Session, c: City): PlanInput {
  const S = s.sphere, A = s.age!, G = s.ground!, N = s.nature!, at = S.at(c.cell), around = Array.from(S.nb.slice(S.off[c.cell], S.off[c.cell + 1])), water = around.filter((m) => G.wet[m]);
  let sea: number | undefined;
  if (water.length) { const m = water.reduce((a, x) => { const p = S.at(x); return [a[0] + p[0], a[1] + p[1], a[2] + p[2]] as Vec3; }, [0, 0, 0] as Vec3), l = Math.hypot(...m); sea = heading(at, [m[0] / l, m[1] / l, m[2] / l]); }
  const down = N.rivers.to[c.cell], roads = A.routes.filter((r) => !r.sea && (r.a === c.id || r.b === c.id)).sort((a, b) => b.worth - a.worth).map((r) => { const line = r.a === c.id ? r.cells : [...r.cells].reverse(); return heading(at, S.at(line[Math.min(2, line.length - 1)])); });
  const biome = G.biome[c.cell];
  return {
    seed: hashStr(`${s.world.seed}:stadt:${c.id}`), pop: Math.max(200, c.pop), race: A.cultures[c.culture].race, sea, river: G.river[c.cell] && down >= 0 ? heading(at, S.at(down)) : undefined, roads,
    walls: !!c.walls && c.walls <= A.year, castle: A.realms[c.realm]?.capital === c.id || (!!c.walls && c.pop > 25000), wonder: c.wonder,
    trees: TREES[biome] ?? 0.3, farms: G.fertile[c.cell] > 0.12,
  };
}

/** Der Stadtplan als eigene Ansicht über der Weltkarte */
export class CityView {
  readonly el: HTMLElement;
  private canvas = h('canvas', { tabindex: 0, role: 'application', 'aria-label': 'Stadtplan. Pfeiltasten schieben, Plus und Minus zoomen.' });
  private side = h('aside', { class: 'panel cityside', 'aria-label': 'Viertel bearbeiten' });
  private title = h('h2', {});
  private meta = h('span', { class: 'meta' });
  private undoBtn = h('button', { type: 'button', class: 'icon', 'aria-label': 'Rückgängig', title: 'Rückgängig', onclick: () => this.s.undo() }, icon('zurueck'));
  private redoBtn = h('button', { type: 'button', class: 'icon', 'aria-label': 'Wiederherstellen', title: 'Wiederherstellen', onclick: () => this.s.redo() }, icon('vor'));
  private id = -1;
  private plan?: Plan;
  private art?: TownArt;
  /** Zeichner für 3D. Er entsteht beim ersten Mal und verschwindet mit der Ansicht. */
  private solid?: Town3d;
  private deep = false; private stale = true; private needle = false;
  private turn = 0; private tilt = 0.7; private hour = 0;
  private flight = 0;
  private deepBtn = h('button', { type: 'button', class: 'toggle', 'aria-pressed': 'false', title: 'Stadt in 3D ansehen', onclick: () => this.lift(!this.deep) }, '3D');
  private key = '';
  private ground = '#a8b56f';
  private x = 0; private y = 0; private zoom = 80;
  private ward = -1;
  private frame = 0;
  private grips: Grip[] = [];
  private held = -1;
  private drag: P | null = null;
  private from: P = [0, 0];
  private tool: Tool = '';
  private wayKind = 0; private thingKind = 0;
  /** Ausgewählter Weg oder ausgewähltes Bauwerk, Platz in der Liste von Hand */
  private way = -1; private thing = -1;
  private stroke: P[] | null = null;
  private doomed = new Set<Block>();
  private back: Element | null = null;
  private unwatch?: () => void;

  constructor(private s: Session, private tell: (e: unknown) => void, private closed: () => void) {
    const close = h('button', { type: 'button', class: 'toggle', onclick: () => this.close() }, 'Zur Karte');
    this.el = h('div', { class: 'cityview', role: 'dialog', 'aria-label': 'Stadtplan', hidden: true }, this.canvas,
      h('header', {}, close, h('div', {}, this.title, this.meta), h('div', { class: 'row' }, this.deepBtn, this.undoBtn, this.redoBtn)), this.side);
    const input = new Input(this.canvas, {
      strokeStart: (x, y) => this.begin(x, y),
      strokeMove: (x, y) => this.go(x, y),
      strokeEnd: (cancelled) => this.end(cancelled),
      pan: (dx, dy) => this.slide(dx, dy),
      turn: (a, t) => { if (!this.deep) return false; this.fly(false); this.look(this.turn + a, this.tilt + t); return true; },
      zoom: (x, y, f) => this.zoomAt(x, y, f),
      twice: (x, y) => { if (this.tool) return false; this.zoomAt(x, y, 2); return true; },
      tap: (x, y) => this.tap(x, y), info: (x, y) => this.tap(x, y), hover: () => {},
      undo: () => this.s.undo(), redo: () => this.s.redo(),
    });
    this.wheel = (m) => { input.wheel = m; };
    this.el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      const field = (e.target as HTMLElement).matches('input, select');
      if (e.key === 'Escape') { e.preventDefault(); if (field) (e.target as HTMLElement).blur(); else if (this.tool) this.use(''); else if (this.ward >= 0 || this.way >= 0 || this.thing >= 0) this.pick(-1); else this.close(); return; }
      if (field) return;
      if ((e.ctrlKey || e.metaKey) && 'zy'.includes(e.key.toLowerCase())) { e.preventDefault(); if (e.key.toLowerCase() === 'y' || e.shiftKey) this.s.redo(); else this.s.undo(); return; }
      const pan: Record<string, P> = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }, box = this.canvas.getBoundingClientRect();
      if (pan[e.key]) { e.preventDefault(); if (this.deep && e.shiftKey) this.look(this.turn + pan[e.key][0] / 400, this.tilt - pan[e.key][1] / 600); else this.slide(-pan[e.key][0], -pan[e.key][1]); }
      else if (e.key === '+' || e.key === '=' || e.key === '-') this.zoomAt(box.width / 2, box.height / 2, e.key === '-' ? 0.8 : 1.25);
    });
    new ResizeObserver(() => this.redraw()).observe(this.el);
  }
  readonly wheel: (m: WheelMode) => void;
  get isOpen() { return !this.el.hidden; }
  private get free() { return this.s.busy === 'nein'; }
  private get city(): City | undefined { return this.s.age?.cities[this.id]; }

  open(id: number) {
    if (!this.s.age?.cities[id] || !this.s.ground) return;
    this.id = id; this.ward = this.way = this.thing = -1; this.key = ''; this.use('');
    this.back = document.activeElement;
    this.el.hidden = false;
    this.listen();
    this.refresh();
    this.fit();
    this.canvas.focus();
  }
  /** Zurück am Handy schließt erst, was offen ist, und dann die Stadt. */
  private listen() { this.unwatch = onBack(() => { this.unwatch = undefined; if (this.tool || this.ward >= 0 || this.way >= 0 || this.thing >= 0) { this.use(''); this.pick(-1); this.listen(); } else this.close(); }); }
  close() { if (this.el.hidden) return; this.lift(false); this.solid?.close(); this.solid?.canvas.remove(); this.solid = undefined; this.el.hidden = true; this.unwatch?.(); this.unwatch = undefined; (this.back as HTMLElement | null)?.focus?.(); this.closed(); }

  /** Nach jeder Änderung an der Welt */
  refresh() {
    if (this.el.hidden) return;
    const c = this.city, s = this.s;
    if (!c || !alive(c) || !s.ground) { this.close(); return; }
    this.undoBtn.disabled = !s.canUndo; this.redoBtn.disabled = !s.canRedo;
    const o = planInput(s, c), key = JSON.stringify([o, c.plan, c.name, this.free]);
    if (key === this.key) return;
    this.key = key;
    this.plan = cityPlan(o, c.plan); this.art = townArt(this.plan); this.stale = true; this.needle = s.ground.biome[c.cell] === Biome.Nadelwald || s.ground.biome[c.cell] === Biome.Tundra;
    this.ground = BIOME_COLORS[s.ground.biome[c.cell]] ?? '#a8b56f';
    this.title.textContent = c.name;
    const r = s.age!.realms[c.realm];
    this.meta.textContent = `${short(c.pop)} Einwohner${c.realm !== NO_REALM && r ? `, ${r.name}` : ''}, Jahr ${s.age!.year}`;
    if (this.way >= (c.plan?.ways?.length ?? 0)) this.way = -1;
    if (this.thing >= (c.plan?.things?.length ?? 0)) this.thing = -1;
    this.pick(this.ward, this.way, this.thing);
  }
  private fit() {
    const w = this.el.clientWidth, H = this.el.clientHeight, narrow = w < 700, side = narrow ? 0 : 320, R = this.plan?.reach ?? 3;
    this.zoom = Math.min((w - side - 30) / (2 * R), (H * (narrow ? 0.62 : 1) - 70) / (2 * R));
    this.x = side / 2 / this.zoom; this.y = (narrow ? H * 0.19 - 30 : -30) / this.zoom;
    this.redraw();
  }
  private get cam(): TownCam { return { x: this.x, y: this.y, zoom: this.zoom, turn: this.turn, tilt: this.tilt }; }
  /** Schiebt den Plan um Bildpunkte, in 3D so, dass die Bildmitte mitgeht. */
  private slide(dx: number, dy: number) {
    if (this.deep) { const w = this.el.clientWidth, H = this.el.clientHeight, a = ground(this.cam, w, H, w / 2 - dx, H / 2 - Math.max(-H / 8, Math.min(H / 8, dy))); this.x = a[0]; this.y = a[1]; }
    else { this.x -= dx / this.zoom; this.y -= dy / this.zoom; }
    const far = (this.plan?.reach ?? 8) + 2, d = Math.hypot(this.x, this.y);
    if (this.deep && d > far) { this.x *= far / d; this.y *= far / d; }
    this.redraw();
  }
  private look(turn: number, tilt: number) { this.turn = turn; this.tilt = Math.min(TILT[1], Math.max(TILT[0], tilt)); this.redraw(); }
  /** Wechselt zwischen Plan und 3D. Mitte und Größe bleiben. */
  private lift(on: boolean) {
    if (on === this.deep) return;
    if (on && !this.solid) {
      const c = h('canvas', { 'aria-hidden': 'true' });
      try { this.solid = new Town3d(c); } catch (e) { this.tell(e); return; }
      this.el.prepend(c); this.stale = true;
    }
    this.fly(false);
    this.deep = on;
    if (on) { this.turn = -0.35; this.tilt = 0.7; }
    if (this.solid) this.solid.canvas.hidden = !on;
    this.deepBtn.setAttribute('aria-pressed', String(on));
    this.panel(); this.redraw();
  }
  /** Rundflug: dreht langsam um die Bildmitte. */
  private fly(on: boolean) {
    if (on === !!this.flight) return;
    cancelAnimationFrame(this.flight); this.flight = 0;
    if (on) { let last = 0; const step = (t: number) => { if (last) this.look(this.turn + Math.min(0.1, (t - last) / 1000) * 0.16, this.tilt); last = t; this.flight = requestAnimationFrame(step); }; this.flight = requestAnimationFrame(step); }
    this.panel();
  }
  private toScreen(p: P): P { if (this.deep) return project(this.cam, this.el.clientWidth, this.el.clientHeight, p) ?? [-1e4, -1e4]; return [this.el.clientWidth / 2 + (p[0] - this.x) * this.zoom, this.el.clientHeight / 2 + (p[1] - this.y) * this.zoom]; }
  private toPlan(x: number, y: number): P { if (this.deep) return ground(this.cam, this.el.clientWidth, this.el.clientHeight, x, y); return [(x - this.el.clientWidth / 2) / this.zoom + this.x, (y - this.el.clientHeight / 2) / this.zoom + this.y]; }
  private zoomAt(x: number, y: number, f: number) {
    const p = this.toPlan(x, y);
    this.zoom = Math.min(1400, Math.max(24, this.zoom * f));
    const q = this.toPlan(x, y);
    this.x += p[0] - q[0]; this.y += p[1] - q[1];
    this.redraw();
  }
  private tap(x: number, y: number) {
    const p = this.toPlan(x, y), e = this.city?.plan;
    if (this.tool && !this.free) return;
    if (this.tool === 'schrift') {
      this.use('');
      this.change((q) => { q.notes = [...(q.notes ?? []), { x: round(p)[0], y: round(p)[1], text: 'Neuer Name' }]; });
      this.panel();
      const all = this.side.querySelectorAll<HTMLInputElement>('.notes input');
      all[all.length - 1]?.select();
      return;
    }
    if (this.tool === 'bauwerk') {
      const road = nearest(p, []), by = this.lines(false).map((l) => nearest(p, l)).reduce((a, b) => (b.away < a.away ? b : a), road);
      this.change((q) => { q.things = [...(q.things ?? []), { kind: this.thingKind, at: round(p), turn: by.away < 1 ? +by.turn.toFixed(3) : 0 }]; });
      return;
    }
    if (this.tool) return;
    const things = e?.things ?? [], thing = things.reduce((out, t, i) => (Math.hypot(t.at[0] - p[0], t.at[1] - p[1]) < Math.max(THINGS[t.kind]?.half ?? 0, 12 / this.zoom) ? i : out), -1);
    if (thing >= 0) { this.pick(-1, -1, thing); return; }
    const way = this.plan?.ways.filter((w) => toLine(p, w.line) < Math.max(WAYS[w.kind].wide / 2, 10 / this.zoom)).at(-1);
    if (way) { this.pick(-1, way.id); return; }
    this.pick(this.plan?.wards.find((w) => inside(p, w.poly))?.id ?? -1);
  }
  /** Straßen und Wege im Plan, für Mauern stattdessen die Mauern */
  private lines(walls: boolean): P[][] {
    const p = this.plan!;
    return walls ? p.walls : [...p.roads, ...p.ways.filter((w) => w.kind < CANAL).map((w) => w.line)];
  }
  private use(tool: Tool) {
    this.tool = tool;
    this.canvas.style.cursor = tool ? 'crosshair' : '';
    if (tool) this.pick(-1); else if (this.plan) { this.panel(); this.redraw(); }
  }
  private pick(ward: number, way = -1, thing = -1) {
    this.ward = ward; this.way = way; this.thing = thing;
    this.grips = this.gripsOf();
    this.panel(); this.redraw();
  }
  private gripsOf(): Grip[] {
    const e = this.city?.plan, plan = this.plan, w = plan?.wards.find((q) => q.id === this.ward), way = e?.ways?.[this.way], thing = e?.things?.[this.thing];
    if (thing) return [{ at: thing.at, main: true, set: (q, to) => { q.things = swap(q.things!, this.thing, { ...thing, at: to }); } }];
    if (way) return way.pts.map((at, i) => ({ at, main: false, set: (q, to) => { q.ways = swap(q.ways!, this.way, { ...way, pts: swap(way.pts, i, to) }); } }));
    if (!w) return [];
    return [{ at: w.at, main: true, set: (q, to) => { q.moved = { ...q.moved, [w.id]: to }; } },
      ...w.poly.map((at, i): Grip => ({ at, main: false, fits: (to) => canMove(plan!.wards, w.keys[i], to), set: (q, to) => { q.corners = { ...q.corners, [w.keys[i]]: to }; } }))];
  }

  private begin(x: number, y: number): boolean {
    if (!this.free || !this.plan) return false;
    this.from = [x, y];
    if (this.tool === 'weg') { this.stroke = [this.toPlan(x, y)]; return true; }
    if (this.tool === 'abriss') { this.doom(x, y); return true; }
    if (this.tool) return false;
    let best = 24;
    this.held = -1;
    this.grips.forEach((g, i) => { const [a, b] = this.toScreen(g.at), d = Math.hypot(a - x, b - y); if (d < best) { best = d; this.held = i; } });
    return this.held >= 0;
  }
  private go(x: number, y: number) {
    if (this.tool === 'abriss') { this.doom(x, y); return; }
    const p = this.toPlan(x, y);
    if (this.stroke) {
      const [a, b] = this.toScreen(this.stroke[this.stroke.length - 1]);
      if (Math.hypot(a - x, b - y) > 3) { this.stroke.push(p); this.redraw(); }
      return;
    }
    if (this.held < 0 || (!this.drag && Math.hypot(x - this.from[0], y - this.from[1]) < 8)) return;
    const g = this.grips[this.held];
    // Was die Viertel verknoten würde, geht nicht: Der Griff bleibt am letzten erlaubten Punkt.
    if (!g.fits || g.fits(p)) this.drag = p;
    this.redraw();
  }
  private end(cancelled: boolean) {
    const line = this.stroke, doomed = [...this.doomed], g = this.grips[this.held], to = this.drag, still = this.held >= 0 && !to;
    this.stroke = this.drag = null; this.held = -1; this.doomed.clear();
    this.redraw();
    if (cancelled) return;
    if (line) {
      const pts = thin(line, 4 / this.zoom), ends = this.lines(this.wayKind === WALL), snap = (p: P) => ends.map((l) => nearest(p, l)).reduce((a, b) => (b.away < a.away ? b : a), { at: p, away: 16 / this.zoom, turn: 0 }).at;
      if (line.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0) * this.zoom < 14) return;
      if (this.wayKind !== CANAL) { pts[0] = snap(pts[0]); pts[pts.length - 1] = snap(pts[pts.length - 1]); }
      this.change((e) => { e.ways = [...(e.ways ?? []), { kind: this.wayKind, pts: pts.map(round) }]; });
    } else if (doomed.length) this.change((e) => {
      const things = e.things ?? [], own = doomed.filter((b) => things.some((t) => inside(t.at, b.poly)));
      if (own.length) e.things = things.filter((t) => !own.some((b) => inside(t.at, b.poly)));
      if (own.length < doomed.length) e.gone = [...(e.gone ?? []), ...doomed.filter((b) => !own.includes(b)).map((b) => round(middle(b.poly)))];
    });
    else if (g && to) this.change((e) => g.set(e, round(to)));
    else if (still) this.tap(...this.from);
  }
  /** Merkt das Haus unter dem Zeiger zum Abreißen vor. */
  private doom(x: number, y: number) {
    const p = this.toPlan(x, y), b = this.plan!.blocks.filter((q) => inside(p, q.poly)).at(-1);
    if (b && !this.doomed.has(b)) { this.doomed.add(b); this.redraw(); }
  }
  private change(job: (e: PlanEdit) => void) {
    const id = this.id;
    this.s.editStory((A) => { const c = A.cities[id]; c.plan = { ...c.plan }; job(c.plan); });
    this.refresh();
  }

  private panel() {
    const c = this.city, plan = this.plan;
    if (!c || !plan) return;
    if (this.side.contains(document.activeElement) && (document.activeElement as HTMLElement).matches('input')) return;
    const e = c.plan ?? {}, off = !this.free, w = plan.wards.find((q) => q.id === this.ward), nodes: Node[] = [];
    const btn = (text: string, on: () => void, pressed?: boolean) => h('button', { type: 'button', class: 'toggle', disabled: off, 'aria-pressed': pressed === undefined ? undefined : String(pressed), onclick: on }, text);
    if (w) {
      const folks = wardPeople(plan, c.pop).get(w.id) ?? 0;
      const kind = h('select', { id: 'vt-art', disabled: off, onchange: () => { const v = +kind.value; kind.blur(); this.change((x) => { x.wards = { ...x.wards, [w.id]: v }; }); } }, ...WARDS.map((n, i) => h('option', { value: i }, n)));
      kind.value = String(w.kind);
      const name = h('input', { type: 'text', class: 'rename', value: w.name || WARDS[w.kind], maxlength: 40, disabled: off, 'aria-label': 'Name des Viertels', autocomplete: 'off', spellcheck: 'false' });
      name.addEventListener('keydown', (k) => { if (k.key === 'Enter') name.blur(); });
      name.addEventListener('change', () => { const v = name.value.trim(); name.blur(); this.change((x) => { x.names = { ...x.names }; if (v) x.names[w.id] = v; else delete x.names[w.id]; }); });
      nodes.push(h('section', { class: 'place' }, h('header', {}, name, h('button', { type: 'button', class: 'icon', 'aria-label': 'Viertel abwählen', onclick: () => this.pick(-1) }, icon('zu'))),
        h('p', {}, WARD_TEXTS[w.kind].text), folks > 20 ? h('p', { class: 'meta' }, `${WARDS[w.kind]}, etwa ${nf.format(+folks.toPrecision(2))} Bewohner`) : null, h('p', { class: 'hint' }, `Auf der Erde: ${WARD_TEXTS[w.kind].earth}`),
        h('div', { class: 'field' }, h('label', { for: 'vt-art' }, 'Art des Viertels'), kind), h('p', { class: 'hint' }, urban(w.kind) ? 'Zieh an den Ecken, um die Grenze zu ändern, oder am Punkt in der Mitte, um das Viertel zu verschieben. „Feld“ nimmt es aus der Stadt.' : 'Wähle eine andere Art, und die Stadt wächst hier weiter. An den Ecken änderst du die Grenze.'),
        w.keys.some((k) => e.corners?.[k]) || e.moved?.[w.id] ? btn('Grenze zurücksetzen', () => this.change((x) => { x.corners = Object.fromEntries(Object.entries(x.corners ?? {}).filter(([k]) => !w.keys.includes(k))); x.moved = { ...x.moved }; delete x.moved[w.id]; })) : null));
    }
    const way = e.ways?.[this.way], thing = e.things?.[this.thing];
    /** Karte für einen Weg oder ein Bauwerk von Hand */
    const card = (what: string, it: { kind: number; name?: string }, kinds: readonly { name: string }[], put: (x: PlanEdit, to: object | null) => void, hint: string, ...more: Node[]) => {
      const name = h('input', { type: 'text', class: 'rename', value: it.name ?? '', placeholder: kinds[it.kind]?.name, maxlength: 40, disabled: off, 'aria-label': `Name: ${what}`, autocomplete: 'off', spellcheck: 'false' });
      name.addEventListener('keydown', (k) => { if (k.key === 'Enter') name.blur(); });
      name.addEventListener('change', () => { const v = name.value.trim(); name.blur(); this.change((x) => put(x, { name: v || undefined })); });
      const kind = h('select', { id: 'hd-art', disabled: off, onchange: () => { const v = +kind.value; kind.blur(); this.change((x) => put(x, { kind: v })); } }, ...kinds.map((k, i) => h('option', { value: i }, k.name)));
      kind.value = String(it.kind);
      nodes.push(h('section', { class: 'place' }, h('header', {}, name, h('button', { type: 'button', class: 'icon', 'aria-label': `${what} abwählen`, onclick: () => this.pick(-1) }, icon('zu'))),
        h('div', { class: 'field' }, h('label', { for: 'hd-art' }, 'Art'), kind), h('p', { class: 'hint' }, hint),
        h('div', { class: 'buttons' }, ...more, btn('Löschen', () => { const at = [this.way, this.thing]; this.change((x) => put(x, null)); if (at[0] === this.way && at[1] === this.thing) this.pick(-1); }))));
    };
    if (way) { const i = this.way; card('Weg', way, WAYS, (x, to) => { x.ways = to ? swap(x.ways!, i, { ...way, ...to }) : x.ways!.filter((_, k) => k !== i); }, 'Tippe oben, um dem Weg einen Namen zu geben. An den Punkten ziehst du ihn zurecht.'); }
    if (thing) { const i = this.thing, put = (x: PlanEdit, to: object | null) => { x.things = to ? swap(x.things!, i, { ...thing, ...to }) : x.things!.filter((_, k) => k !== i); }; card('Bauwerk', thing, THINGS, put, 'Tippe oben, um dem Bauwerk einen Namen zu geben. Am Punkt verschiebst du es.', ...(thing.kind < 2 ? [btn('Drehen', () => this.change((x) => put(x, { turn: +((thing.turn + Math.PI / 8) % (2 * Math.PI)).toFixed(3) })))] : [])); }
    const tool = (id: Tool, text: string) => btn(text, () => this.use(this.tool === id ? '' : id), this.tool === id);
    const sort = (label: string, kinds: readonly { name: string }[], now: number, set: (v: number) => void) => { const f = h('select', { id: 'bau-art', disabled: off, onchange: () => { set(+f.value); f.blur(); } }, ...kinds.map((k, i) => h('option', { value: i }, k.name))); f.value = String(now); return h('div', { class: 'field' }, h('label', { for: 'bau-art' }, label), f); };
    const shove = matchMedia('(pointer: coarse)').matches ? 'Mit zwei Fingern verschiebst du den Plan.' : 'Mit der rechten Maustaste verschiebst du den Plan.';
    const build = h('section', {}, h('h2', {}, 'Bauen'), h('div', { class: 'buttons' }, tool('weg', 'Weg malen'), tool('bauwerk', 'Bauwerk setzen'), tool('abriss', 'Abreißen')),
      this.tool === 'weg' ? sort('Art des Wegs', WAYS, this.wayKind, (v) => { this.wayKind = v; }) : this.tool === 'bauwerk' ? sort('Art des Bauwerks', THINGS, this.thingKind, (v) => { this.thingKind = v; }) : null,
      h('p', { class: 'hint' }, this.tool === 'weg' ? `Zieh über den Plan. Häuser im Weg verschwinden, über Wasser entsteht eine Brücke. ${shove}` : this.tool === 'bauwerk' ? 'Tippe auf die Stelle im Plan.' : this.tool === 'abriss' ? `Tippe auf ein Haus oder streich über mehrere. ${shove}` : 'Ohne Werkzeug tippst du auf ein Viertel, einen gemalten Weg oder ein gesetztes Bauwerk, um es zu ändern.'),
      e.gone?.length && (this.tool === 'abriss' || !this.tool) ? btn('Abgerissenes wieder aufbauen', () => this.change((x) => { delete x.gone; })) : null);
    if (w || way || thing) nodes.push(build); else nodes.unshift(build);
    if (this.deep) {
      const slope = h('input', { type: 'range', id: 'stadt-blick', min: TILT[0], max: TILT[1], step: 0.01, value: this.tilt, oninput: () => this.look(this.turn, +slope.value) });
      nodes[w || way || thing ? 'push' : 'unshift'](h('section', {}, h('h2', {}, 'Blick'), h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'toggle', 'aria-label': 'Nach links drehen', onclick: () => this.look(this.turn + 0.4, this.tilt) }, '⟲'), h('button', { type: 'button', class: 'toggle', 'aria-label': 'Nach rechts drehen', onclick: () => this.look(this.turn - 0.4, this.tilt) }, '⟳'), h('button', { type: 'button', class: 'toggle', 'aria-pressed': String(!!this.flight), onclick: () => this.fly(!this.flight) }, 'Rundflug')),
        h('div', { class: 'buttons' }, ...HOURS.map(([name], i) => h('button', { type: 'button', class: 'toggle', 'aria-pressed': String(this.hour === i), onclick: () => { this.hour = i; this.panel(); this.redraw(); } }, name))),
        h('div', { class: 'field' }, h('label', { for: 'stadt-blick' }, 'Von flach bis senkrecht'), slope), h('p', { class: 'hint' }, matchMedia('(pointer: coarse)').matches ? 'Mit zwei Fingern drehst und zoomst du.' : 'Mit gedrückter rechter Maustaste drehst und kippst du.')));
    }
    if (!w && !way && !thing && !this.tool) {
      const wonder = c.wonder ? WONDER_TEXTS[c.wonder] : undefined, mark = plan.marks.find((m) => m.text === c.wonder);
      const go = (at: P, id = -1) => { this.x = at[0]; this.y = at[1] + (this.el.clientWidth < 700 ? this.el.clientHeight * 0.18 / this.zoom : 0); this.pick(id); };
      nodes.unshift(h('section', {}, h('h2', {}, 'Rundgang'), h('div', { class: 'list' }, ...sights(plan).map((q) => h('button', { type: 'button', class: 'realmrow', onclick: () => go(q.at, q.id) }, h('span', {}, wardTitle(q)), h('b', {}, WARDS[q.kind])))),
        ...(wonder ? [h('h3', {}, mark ? h('button', { type: 'button', class: 'link', onclick: () => go(mark.at) }, c.wonder!) : c.wonder!), h('p', {}, wonder.text), h('p', { class: 'hint' }, `Auf der Erde: ${wonder.earth}`)] : [])));
    }
    const o = planInput(this.s, c), walls = e.walls ?? o.walls, castle = e.castle ?? o.castle, roads = e.roads !== false;
    nodes.push(h('section', {}, h('h2', {}, 'Ganze Stadt'),
      h('div', { class: 'buttons' }, btn('Mauer', () => this.change((x) => { x.walls = !walls; }), walls), btn('Burg', () => this.change((x) => { x.castle = !castle; }), castle), btn('Hauptstraßen', () => this.change((x) => { if (roads) x.roads = false; else delete x.roads; }), roads), btn('Neu würfeln', () => { this.ward = -1; this.change((x) => { x.seed = (x.seed ?? 0) + 1; delete x.wards; delete x.names; delete x.moved; delete x.corners; delete x.gone; }); }),
        ...(c.plan ? [btn('Änderungen verwerfen', () => { this.ward = -1; const id = this.id; this.s.editStory((A) => { delete A.cities[id].plan; }); this.refresh(); })] : [])),
      h('p', { class: 'hint' }, 'Mit den Jahrhunderten wächst der Plan mit. Die Viertel bleiben an ihrem Platz.')));
    const notes = e.notes ?? [];
    nodes.push(h('section', { class: 'notes' }, h('h2', {}, 'Beschriftungen'), ...notes.map((n, i) => {
      const f = h('input', { type: 'text', value: n.text, maxlength: 60, disabled: off, 'aria-label': `Beschriftung ${i + 1}`, autocomplete: 'off' });
      f.addEventListener('keydown', (k) => { if (k.key === 'Enter') f.blur(); });
      f.addEventListener('change', () => { const v = f.value.trim(); f.blur(); this.change((x) => { x.notes = notes.flatMap((m, k) => (k !== i ? [m] : v ? [{ ...m, text: v }] : [])); }); });
      return h('div', { class: 'row' }, f, h('button', { type: 'button', class: 'icon', 'aria-label': `${n.text} löschen`, disabled: off, onclick: () => this.change((x) => { x.notes = notes.filter((_, k) => k !== i); }) }, icon('zu')));
    }), tool('schrift', 'Beschriftung setzen'), this.tool === 'schrift' ? h('p', { class: 'hint' }, 'Tippe auf die Stelle im Plan.') : null));
    nodes.push(h('section', {}, h('button', { type: 'button', class: 'toggle', onclick: () => void this.image() }, this.deep ? 'Ansicht als Bild sichern' : 'Plan als Bild sichern')));
    // Der gedrückte Knopf verschwindet beim Neuaufbau, die Tastatur soll trotzdem weiter wirken
    const held = this.side.contains(document.activeElement);
    this.side.replaceChildren(...nodes);
    if (held) this.canvas.focus({ preventScroll: true });
  }

  private async image() {
    try {
      const name = this.city!.name, c = document.createElement('canvas'), size = 2400, R = this.plan!.reach + 0.4;
      c.width = c.height = size;
      if (this.deep) { // Querformat um das, was neben oder über dem Bedienfeld zu sehen ist
        const s = this.solid!.canvas, w = this.el.clientWidth, narrow = w < 700, wide = narrow ? w : w - 320, mid = this.toPlan(wide / 2, this.el.clientHeight * (narrow ? 0.34 : 0.5));
        c.height = s.height = 1600; s.width = size; this.solid!.draw({ ...this.cam, x: mid[0], y: mid[1] }, wide / 1.5); c.getContext('2d')!.drawImage(s, 0, 0); this.redraw(); }
      else this.paint(c.getContext('2d')!, size, size, 0, 0, size / (2 * R), false);
      const g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.font = `italic 700 96px "Alegreya", serif`; g.textAlign = 'left'; g.lineWidth = 18; g.strokeStyle = '#f7fafa'; g.lineJoin = 'round'; g.strokeText(name, 60, 130); g.fillStyle = INK; g.fillText(name, 60, 130);
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
      if (blob) await download(fileName(`${name} Stadtplan`, '.png'), blob);
    } catch (e) { this.tell(e); }
  }
  private redraw() { if (!this.frame && !this.el.hidden) this.frame = requestAnimationFrame(() => { this.frame = 0; this.draw(); }); }
  private draw() {
    if (this.el.hidden || !this.plan) return;
    const ratio = Math.min(2, devicePixelRatio || 1), w = this.el.clientWidth, H = this.el.clientHeight, g = this.canvas.getContext('2d')!;
    if (this.canvas.width !== Math.round(w * ratio) || this.canvas.height !== Math.round(H * ratio)) { this.canvas.width = Math.round(w * ratio); this.canvas.height = Math.round(H * ratio); }
    if (this.deep) this.stand(g, ratio); else this.paint(g, this.canvas.width, this.canvas.height, this.x, this.y, this.zoom * ratio, true, ratio);
  }
  /** Zeichnet die Stadt in 3D und darüber Namen, Auswahl und Griffe. */
  private stand(g: CanvasRenderingContext2D, ratio: number) {
    const p = this.plan!, s = this.solid!, w = this.canvas.width, H = this.canvas.height;
    if (this.stale) {
      const c = document.createElement('canvas'), half = Math.min(9, p.reach + 4.5);
      c.width = c.height = matchMedia('(pointer: coarse)').matches ? 2048 : 3072;
      this.paint(c.getContext('2d')!, c.width, c.width, 0, 0, c.width / (2 * half), false, 0.5, true);
      s.build(p, this.needle, c, half); this.stale = false; c.width = 0;
    }
    if (s.canvas.width !== w || s.canvas.height !== H) { s.canvas.width = w; s.canvas.height = H; }
    s.night = HOURS[this.hour][1]; s.draw(this.cam, this.el.clientHeight);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, H);
    const cam = this.cam, cw = this.el.clientWidth, ch = this.el.clientHeight, at = (q: P, z = 0) => { const a = project(cam, cw, ch, q, z); return a && ([a[0] * ratio, a[1] * ratio] as P); };
    const line = (q: P[], shut: boolean) => { g.beginPath(); let on = false; for (const a of q) { const b = at(a); if (!b) continue; if (on) g.lineTo(...b); else g.moveTo(...b); on = true; } if (shut) g.closePath(); };
    const moved = (q: P[], first: number) => (this.drag && this.held >= first ? swap(q, this.held - first, this.drag) : q), chosen = p.wards.find((q) => q.id === this.ward), way = this.city?.plan?.ways?.[this.way];
    g.lineJoin = g.lineCap = 'round'; g.lineWidth = 3 * ratio; g.strokeStyle = MARK;
    for (const b of this.doomed) { line(b.poly, true); g.fillStyle = MARK; g.fill(); }
    if (this.stroke) { line(this.stroke, false); g.stroke(); }
    if (way) { line(wayLine(moved(way.pts, 0)), false); g.stroke(); }
    if (chosen) { line(moved(chosen.poly, 1), true); g.fillStyle = 'rgba(163,25,91,.14)'; g.fill(); g.stroke(); }
    // Namen: das Nächste zuerst, was sich überdeckt, fällt weg
    const own = this.city?.plan?.names, used: number[][] = [], tags = [...(this.city?.plan?.notes ?? []).map((n) => ({ at: [n.x, n.y] as P, text: n.text, px: 19, z: 0.2, sans: false })), ...p.marks.map((m) => ({ at: m.at, text: m.text, px: 18, z: 0.5, sans: false })),
      ...p.wards.filter((k) => k.name && (urban(k.kind) || own?.[k.id] || k.id === this.ward)).map((k) => ({ at: k.at, text: k.name, px: 15, z: k.kind === W.Burg || k.kind === W.Tempel ? 0.45 : 0.18, sans: true })).sort((a, b) => (at(b.at)?.[1] ?? 0) - (at(a.at)?.[1] ?? 0))];
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (this.zoom > 40) for (const t of tags) {
      const a = at(t.at, t.z);
      if (!a || a[1] < H * 0.12) continue;
      g.font = t.sans ? `500 ${t.px * ratio}px "Alegreya Sans", sans-serif` : `italic 700 ${t.px * ratio}px "Alegreya", Georgia, serif`;
      const wide = g.measureText(t.text).width / 2 + 5 * ratio, b = [a[0] - wide, a[1] - t.px * ratio * 0.8, a[0] + wide, a[1] + t.px * ratio * 0.8];
      if (used.some((u) => b[2] > u[0] && b[0] < u[2] && b[3] > u[1] && b[1] < u[3])) continue;
      used.push(b); g.lineWidth = 4 * ratio; g.strokeStyle = 'rgba(247,250,250,.88)'; g.strokeText(t.text, ...a); g.fillStyle = INK; g.fillText(t.text, ...a);
    }
    if (this.free) this.handles(g, (q) => at(q) ?? [-99, -99], ratio);
  }
  private handles(g: CanvasRenderingContext2D, at: (p: P) => P, ratio: number) {
    this.grips.forEach((q, i) => { const [x, y] = at((i === this.held && this.drag) || q.at); g.beginPath(); g.arc(x, y, (q.main ? 9 : 6.5) * ratio, 0, 7); g.fillStyle = q.main ? MARK : '#f7fafa'; g.fill(); g.lineWidth = 3 * ratio; g.strokeStyle = q.main ? '#f7fafa' : MARK; g.stroke(); });
  }

  /** `z`: Bildpunkte je Einheit. Alle Strichstärken stehen in Einheiten des Plans, damit der Plan in jeder Größe gleich aussieht. Mit `bare` entsteht nur der Boden für die 3D-Ansicht. */
  private paint(g: CanvasRenderingContext2D, w: number, H: number, cx: number, cy: number, z: number, live: boolean, ratio = 2, bare = false) {
    const p = this.plan!, art = this.art!, near = z > 60 * ratio, base = this.ground, path = (q: P[], shut = true) => { g.beginPath(); q.forEach((a, i) => (i ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1]))); if (shut) g.closePath(); };
    const all = (list: P[][]) => { g.beginPath(); for (const q of list) { q.forEach((a, i) => (i ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1]))); g.closePath(); } };
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = tint(base, '#f3eedd', 0.42); g.fillRect(0, 0, w, H);
    g.setTransform(z, 0, 0, z, w / 2 - cx * z, H / 2 - cy * z); g.lineCap = g.lineJoin = 'round';
    for (const k of p.wards) {
      g.fillStyle = urban(k.kind) ? (k.kind === W.Park ? tint('#7da35c', '#f3eedd', 0.35) : k.kind === W.Adelsviertel ? '#d6d9bd' : '#e9e0cb') : k.kind === W.Friedhof ? tint(base, '#cfd8c0', 0.6) : k.kind === W.Vorstadt ? tint(base, '#e9e0cb', 0.65) : k.kind === W.Feld ? tint(base, k.id % 3 ? '#e8d99a' : '#c9d08a', 0.6) : tint(base, '#f3eedd', 0.25);
      path(k.poly); g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 0.012; g.stroke();
    }
    g.strokeStyle = 'rgba(90,80,40,.26)'; g.lineWidth = 0.009; g.beginPath(); for (const [a, b] of p.furrows) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
    const water = '#6fa3bf', bank = '#3f7391';
    const ways = this.stroke && live ? [...p.ways, { id: -1, kind: this.wayKind, line: this.stroke }] : p.ways, of = (kind: number) => ways.filter((q) => q.kind === kind).map((q) => q.line);
    const streams: [P[], number][] = [...(p.river ? [[p.river, p.stream] as [P[], number]] : []), ...of(CANAL).map((q): [P[], number] => [q, WAYS[CANAL].wide])];
    for (const [more, c] of [[0.035, bank], [0, water]] as const) for (const [q, wide] of streams) { path(q, false); g.strokeStyle = c; g.lineWidth = wide + more; g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,.14)'; for (const [q, wide] of streams) { path(q, false); g.lineWidth = wide * 0.55; g.stroke(); }
    if (p.sea) { path(p.sea); g.fillStyle = water; g.fill(); g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.13)'; for (const wide of [1.5, 0.85, 0.42, 0.16]) { g.lineWidth = wide; g.stroke(); } g.restore(); g.strokeStyle = bank; g.lineWidth = 0.022; g.stroke(); }
    g.setLineDash([0.05, 0.055]); g.strokeStyle = '#7d6638'; g.lineWidth = WAYS[2].wide; for (const q of of(2)) { path(q, false); g.stroke(); } g.setLineDash([]);
    // Erst alle Ränder, dann alle Flächen, damit Wege ohne Strich ineinander münden
    for (const [edge, c] of [[0, '#b7a582'], [0.03, '#f4ecd9']] as const) { g.strokeStyle = c; for (const [kind, list] of [[0, [...p.roads, ...of(0)]], [1, of(1)]] as const) { g.lineWidth = WAYS[kind].wide - edge; for (const q of list) { path(q, false); g.stroke(); } } }
    for (const [lw, c] of [[0.15, '#6b6252'], [0.105, '#efe5cf']] as const) { g.lineCap = 'butt'; g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (const [a, b] of p.bridges) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke(); }
    g.strokeStyle = '#6e5a41'; g.lineWidth = 0.05; g.beginPath(); for (const [a, b] of p.piers) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke(); g.lineCap = 'round';
    if (near && !bare) for (const s of ships(p)) {
      const [x, y, a, r] = s, sail = (t: number, wide: number): P[] => [[t, -wide], [t + 0.16, 0], [t, wide]].map(([u, v]) => [x + (u * Math.cos(a) - v * Math.sin(a)) * r, y + (u * Math.sin(a) + v * Math.cos(a)) * r]);
      g.save(); g.translate(r * 0.12, r * 0.16); all([hullOf(s)]); g.fillStyle = 'rgba(24,34,58,.3)'; g.fill(); g.restore();
      all([hullOf(s)]); g.fillStyle = '#6b4a2e'; g.fill(); g.strokeStyle = 'rgba(40,28,20,.8)'; g.lineWidth = 0.007; g.stroke(); all([hullOf(s, 0.72)]); g.fillStyle = '#b08a5c'; g.fill();
      all([sail(0.12, 0.42), sail(-0.45, 0.34)]); g.fillStyle = '#f5efdf'; g.fill(); g.stroke();
    }
    if (bare) { g.fillStyle = 'rgba(24,34,58,.36)'; g.fill(shadows(p, SUN, SHADE, true)); return; }
    const by = new Map<string, P[][]>();
    for (const b of p.blocks) { const c = (b.great ? '!' : '') + ROOF[b.kind]; (by.get(c) ?? by.set(c, []).get(c)!).push(b.poly); }
    if (near) { g.fillStyle = 'rgba(24,34,58,.3)'; g.fill(art.shadow); }
    for (const [c, list] of by) { const great = c[0] === '!'; all(list); g.fillStyle = great ? tint(c.slice(1), INK, 0.22) : c; g.fill(); g.strokeStyle = 'rgba(40,28,20,.75)'; g.lineWidth = great ? 0.014 : 0.0055; g.stroke(); }
    // Dächer: Licht und Schatten je Dachseite, einzelne Häuser anders gedeckt. Aus der Ferne wäre davon nichts zu sehen.
    if (near) { for (const { path: q, tone } of [...art.hues, ...art.sides]) { g.fillStyle = tone; g.fill(q); } g.strokeStyle = 'rgba(50,28,18,.5)'; g.lineWidth = 0.003; g.stroke(art.ridge); }
    for (const [x, y] of p.wells) for (const [r, c] of [[0.05, '#5d6b72'], [0.036, '#dfe3e0'], [0.024, water]] as const) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = c; g.fill(); }
    const leaf = tint('#4f7d43', base, 0.2);
    g.fillStyle = 'rgba(24,34,58,.3)'; g.fill(art.trees[0]); g.fillStyle = leaf; g.fill(art.trees[1]);
    if (near) { g.strokeStyle = 'rgba(20,50,30,.35)'; g.lineWidth = 0.004; g.stroke(art.trees[1]); g.fillStyle = 'rgba(235,240,150,.26)'; g.fill(art.trees[2]); }
    for (const q of p.keep) { path(q); g.strokeStyle = '#39434b'; g.lineWidth = 0.065; g.stroke(); g.fillStyle = '#39434b'; for (const a of q) { g.beginPath(); g.arc(a[0], a[1], 0.062, 0, 7); g.fill(); } }
    if (near) for (const q of p.keep) { path(q); g.setLineDash([0.02, 0.028]); g.lineCap = 'butt'; g.strokeStyle = '#8d979b'; g.lineWidth = 0.022; g.stroke(); g.setLineDash([]); g.fillStyle = '#75818a'; for (const a of q) { g.beginPath(); g.arc(a[0], a[1], 0.036, 0, 7); g.fill(); } g.lineCap = 'round'; }
    if (p.walls.length) {
      if (near) { g.save(); g.translate(0.05, 0.066); g.strokeStyle = 'rgba(24,34,58,.3)'; g.lineWidth = 0.1; for (const q of p.walls) { path(q, Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) < 0.01); g.stroke(); } g.restore(); }
      for (const [lw, c] of [[0.1, '#2f393f'], [0.05, '#8d979b']] as const) { g.strokeStyle = c; g.lineWidth = lw; for (const q of p.walls) { path(q, Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) < 0.01); g.stroke(); } }
      g.fillStyle = '#2f393f'; g.beginPath(); for (const [x, y] of p.towers) { g.moveTo(x + 0.075, y); g.arc(x, y, 0.075, 0, 7); } g.fill();
      if (near) { g.fillStyle = '#75818a'; g.beginPath(); for (const [x, y] of p.towers) { g.moveTo(x + 0.048, y); g.arc(x, y, 0.048, 0, 7); } g.fill(); }
      for (const [x, y, a] of p.gates) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#2f393f'; g.fillRect(-0.09, -0.15, 0.18, 0.3); g.fillStyle = '#f4ecd9'; g.fillRect(-0.11, -0.05, 0.22, 0.1); g.restore(); }
    }
    if (live && this.stroke && this.wayKind === WALL) { path(this.stroke, false); g.strokeStyle = '#2f393f'; g.lineWidth = WAYS[WALL].wide; g.stroke(); }
    if (live && this.doomed.size) { all([...this.doomed].map((b) => b.poly)); g.fillStyle = MARK; g.fill(); }
    const chosen = live ? p.wards.find((q) => q.id === this.ward) : undefined, way = live ? this.city?.plan?.ways?.[this.way] : undefined, moved = (q: P[], first: number) => (this.drag && this.held >= first ? swap(q, this.held - first, this.drag) : q);
    if (way) { path(wayLine(moved(way.pts, 0)), false); g.strokeStyle = MARK; g.lineWidth = (3 * ratio) / z; g.stroke(); }
    if (chosen) { path(moved(chosen.poly, 1)); g.fillStyle = 'rgba(163,25,91,.12)'; g.fill(); g.strokeStyle = MARK; g.lineWidth = (3 * ratio) / z; g.stroke(); }
    // Schrift in Bildpunkten, damit sie immer lesbar bleibt
    g.setTransform(1, 0, 0, 1, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle';
    const at = (q: P): P => [w / 2 + (q[0] - cx) * z, H / 2 + (q[1] - cy) * z], used: [number, number, number, number][] = [];
    const text = (q: P, s: string, px: number, font: string, color: string, must = false) => {
      g.font = font.replace('$', String(px * ratio));
      const [x, y] = at(q), wide = g.measureText(s).width / 2 + 3, b: [number, number, number, number] = [x - wide, y - px * ratio * 0.6, x + wide, y + px * ratio * 0.6];
      if (!must && used.some((u) => !(b[2] < u[0] || b[0] > u[2] || b[3] < u[1] || b[1] > u[3]))) return;
      used.push(b); g.lineWidth = 4 * ratio; g.strokeStyle = 'rgba(247,250,250,.88)'; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y);
    };
    const serif = 'italic 700 $px "Alegreya", Georgia, serif', sans = '500 $px "Alegreya Sans", sans-serif';
    for (const n of this.city?.plan?.notes ?? []) { text([n.x, n.y], n.text, 19, serif, INK, true); }
    if (z > 52 * ratio) {
      for (const q of p.ways) if (q.name) text(middle([q.line[(q.line.length - 1) >> 1], q.line[q.line.length >> 1]]), q.name, 15, serif, INK, true);
      for (const t of this.city?.plan?.things ?? []) if (t.name) text([t.at[0], t.at[1] + (THINGS[t.kind]?.half ?? 0) + (11 * ratio) / z], t.name, 15, serif, INK, true);
    }
    for (const m of p.marks) text(m.at, m.text, 18, serif, INK);
    if (z > 52 * ratio) for (const k of [...p.wards].sort((a, b) => +!!this.city?.plan?.names?.[b.id] - +!!this.city?.plan?.names?.[a.id])) if (k.name && (urban(k.kind) || k.id === this.ward || this.city?.plan?.names?.[k.id])) text([k.at[0], k.at[1] - (k.id === this.ward ? 20 * ratio / z : 0)], k.name || WARDS[k.kind], 15, sans, k.id === this.ward ? MARK : INK, k.id === this.ward);
    if (live && this.free) this.handles(g, at, ratio);
    // Maßstab
    const m = [20, 50, 100, 200, 500, 1000, 2000, 5000].find((v) => (v / p.unit) * z > 70 * ratio) ?? 5000, l = (m / p.unit) * z, x0 = 16 * ratio, y0 = H - 18 * ratio;
    g.lineCap = 'butt'; for (const [lw, c] of [[7, '#f7fafa'], [3, INK]] as const) { g.strokeStyle = c; g.lineWidth = lw * ratio; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + l, y0); g.stroke(); }
    g.textAlign = 'left'; g.font = `500 ${15 * ratio}px "Alegreya Sans", sans-serif`; g.lineWidth = 4 * ratio; g.strokeStyle = '#f7fafa'; const s = m >= 1000 ? `${m / 1000} km` : `${m} m`; g.strokeText(s, x0, y0 - 14 * ratio); g.fillStyle = INK; g.fillText(s, x0, y0 - 14 * ratio);
  }
}
