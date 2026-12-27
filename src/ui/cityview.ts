import type { Session } from '../app/session';
import { download, fileName } from '../app/storage';
import { W, WARDS, cityPlan, inside, urban, type P, type Plan, type PlanInput } from '../core/history/cityplan';
import { NO_REALM, alive, type City, type PlanEdit } from '../core/history/types';
import { Biome } from '../core/land';
import { hashStr } from '../core/random';
import { dot, type Vec3 } from '../core/vec';
import { BIOME_COLORS } from '../view/shaders';
import { short } from './chart';
import { h, icon, onBack } from './dom';
import { Input, type WheelMode } from './input';

const TREES: Partial<Record<number, number>> = { [Biome.Regenwald]: 1, [Biome.Trockenwald]: 0.7, [Biome.Laubwald]: 0.75, [Biome.Mischwald]: 0.8, [Biome.Nadelwald]: 0.85, [Biome.Hartlaub]: 0.4, [Biome.Savanne]: 0.25, [Biome.Sumpf]: 0.5, [Biome.Grasland]: 0.2, [Biome.Steppe]: 0.08, [Biome.Wueste]: 0.02, [Biome.Tundra]: 0.06, [Biome.Eis]: 0, [Biome.Fels]: 0.12 };
const ROOF: Record<number, string> = { [W.Markt]: '#b5673f', [W.Tempel]: '#7b6aa8', [W.Burg]: '#6d7680', [W.Adelsviertel]: '#54719c', [W.Kaufleute]: '#c07a3e', [W.Handwerker]: '#b8704f', [W.Hafen]: '#8c7a5e', [W.Gerber]: '#9a7f45', [W.Kaserne]: '#7a4a45', [W.Wohnviertel]: '#c48663', [W.Armenviertel]: '#a08a76', [W.Park]: '#5b8f8a', [W.Friedhof]: '#8d938f', [W.Gelehrte]: '#4f8480', [W.Vorstadt]: '#bd8a62', [W.Feld]: '#b98a5a', [W.Wald]: '#b98a5a' };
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
    seed: hashStr(`${s.world.seed}:stadt:${c.id}`), pop: Math.max(200, c.pop), sea, river: G.river[c.cell] && down >= 0 ? heading(at, S.at(down)) : undefined, roads,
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
  private key = '';
  private ground = '#a8b56f';
  private x = 0; private y = 0; private zoom = 80;
  private ward = -1;
  private frame = 0;
  private drag: P | null = null;
  private from: P = [0, 0];
  private noting = false;
  private back: Element | null = null;
  private unwatch?: () => void;

  constructor(private s: Session, private tell: (e: unknown) => void, private closed: () => void) {
    const close = h('button', { type: 'button', class: 'toggle', onclick: () => this.close() }, 'Zur Karte');
    this.el = h('div', { class: 'cityview', role: 'dialog', 'aria-label': 'Stadtplan', hidden: true }, this.canvas,
      h('header', {}, close, h('div', {}, this.title, this.meta), h('div', { class: 'row' }, this.undoBtn, this.redoBtn)), this.side);
    const input = new Input(this.canvas, {
      strokeStart: (x, y) => { const w = this.plan?.wards.find((q) => q.id === this.ward); if (!w || !this.free) return false; const [a, b] = this.toScreen(w.at); if (Math.hypot(a - x, b - y) > 24) return false; this.drag = w.at; this.from = [x, y]; return true; },
      strokeMove: (x, y) => { if (this.drag === null || (Math.hypot(x - this.from[0], y - this.from[1]) < 8 && this.from[0] >= 0)) return; this.from = [-1, -1]; this.drag = this.toPlan(x, y); this.redraw(); },
      strokeEnd: (cancelled) => { const to = this.drag, w = this.plan?.wards.find((q) => q.id === this.ward); this.drag = null; if (!cancelled && to && w && Math.hypot(to[0] - w.at[0], to[1] - w.at[1]) > 0.02) this.change((e) => { e.moved = { ...e.moved, [this.ward]: [+to[0].toFixed(3), +to[1].toFixed(3)] }; }); this.redraw(); },
      pan: (dx, dy) => { this.x -= dx / this.zoom; this.y -= dy / this.zoom; this.redraw(); },
      zoom: (x, y, f) => this.zoomAt(x, y, f),
      twice: (x, y) => { if (this.noting) return false; this.zoomAt(x, y, 2); return true; },
      tap: (x, y) => this.tap(x, y), info: (x, y) => this.tap(x, y), hover: () => {},
      undo: () => this.s.undo(), redo: () => this.s.redo(),
    });
    this.wheel = (m) => { input.wheel = m; };
    this.el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      const field = (e.target as HTMLElement).matches('input, select');
      if (e.key === 'Escape') { if (field) (e.target as HTMLElement).blur(); else if (this.noting) { this.noting = false; this.panel(); } else if (this.ward >= 0) this.pick(-1); else this.close(); return; }
      if (field) return;
      if ((e.ctrlKey || e.metaKey) && 'zy'.includes(e.key.toLowerCase())) { e.preventDefault(); if (e.key.toLowerCase() === 'y' || e.shiftKey) this.s.redo(); else this.s.undo(); return; }
      const pan: Record<string, P> = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }, box = this.canvas.getBoundingClientRect();
      if (pan[e.key]) { e.preventDefault(); this.x += pan[e.key][0] / this.zoom; this.y += pan[e.key][1] / this.zoom; this.redraw(); }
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
    this.id = id; this.ward = -1; this.key = ''; this.noting = false;
    this.back = document.activeElement;
    this.el.hidden = false;
    this.unwatch = onBack(() => { this.unwatch = undefined; this.close(); });
    this.refresh();
    this.fit();
    this.canvas.focus();
  }
  close() { if (this.el.hidden) return; this.el.hidden = true; this.unwatch?.(); this.unwatch = undefined; (this.back as HTMLElement | null)?.focus?.(); this.closed(); }

  /** Nach jeder Änderung an der Welt */
  refresh() {
    if (this.el.hidden) return;
    const c = this.city, s = this.s;
    if (!c || !alive(c) || !s.ground) { this.close(); return; }
    this.undoBtn.disabled = !s.canUndo; this.redoBtn.disabled = !s.canRedo;
    const o = planInput(s, c), key = JSON.stringify([o, c.plan, c.name, this.free]);
    if (key === this.key) return;
    this.key = key;
    this.plan = cityPlan(o, c.plan);
    this.ground = BIOME_COLORS[s.ground.biome[c.cell]] ?? '#a8b56f';
    this.title.textContent = c.name;
    const r = s.age!.realms[c.realm];
    this.meta.textContent = `${short(c.pop)} Einwohner${c.realm !== NO_REALM && r ? `, ${r.name}` : ''}, Jahr ${s.age!.year}`;
    this.panel(); this.redraw();
  }
  private fit() {
    const w = this.el.clientWidth, H = this.el.clientHeight, narrow = w < 700, side = narrow ? 0 : 320, R = this.plan?.reach ?? 3;
    this.zoom = Math.min((w - side - 30) / (2 * R), (H * (narrow ? 0.62 : 1) - 70) / (2 * R));
    this.x = side / 2 / this.zoom; this.y = (narrow ? H * 0.19 - 30 : -30) / this.zoom;
    this.redraw();
  }
  private toScreen(p: P): P { return [this.el.clientWidth / 2 + (p[0] - this.x) * this.zoom, this.el.clientHeight / 2 + (p[1] - this.y) * this.zoom]; }
  private toPlan(x: number, y: number): P { return [(x - this.el.clientWidth / 2) / this.zoom + this.x, (y - this.el.clientHeight / 2) / this.zoom + this.y]; }
  private zoomAt(x: number, y: number, f: number) {
    const p = this.toPlan(x, y);
    this.zoom = Math.min(1400, Math.max(24, this.zoom * f));
    const q = this.toPlan(x, y);
    this.x += p[0] - q[0]; this.y += p[1] - q[1];
    this.redraw();
  }
  private tap(x: number, y: number) {
    const p = this.toPlan(x, y);
    if (this.noting) {
      this.noting = false;
      const notes = [...(this.city!.plan?.notes ?? []), { x: +p[0].toFixed(3), y: +p[1].toFixed(3), text: 'Neuer Name' }];
      this.change((e) => { e.notes = notes; });
      this.panel();
      const all = this.side.querySelectorAll<HTMLInputElement>('.notes input');
      all[all.length - 1]?.select();
      return;
    }
    this.pick(this.plan?.wards.find((w) => inside(p, w.poly))?.id ?? -1);
  }
  private pick(id: number) { this.ward = id; this.panel(); this.redraw(); }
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
      const kind = h('select', { id: 'vt-art', disabled: off, onchange: () => { const v = +kind.value; kind.blur(); this.change((x) => { x.wards = { ...x.wards, [w.id]: v }; }); } }, ...WARDS.map((n, i) => h('option', { value: i }, n)));
      kind.value = String(w.kind);
      const name = h('input', { type: 'text', class: 'rename', value: w.name || WARDS[w.kind], maxlength: 40, disabled: off, 'aria-label': 'Name des Viertels', autocomplete: 'off', spellcheck: 'false' });
      name.addEventListener('keydown', (k) => { if (k.key === 'Enter') name.blur(); });
      name.addEventListener('change', () => { const v = name.value.trim(); name.blur(); this.change((x) => { x.names = { ...x.names }; if (v) x.names[w.id] = v; else delete x.names[w.id]; }); });
      nodes.push(h('section', { class: 'place' }, h('header', {}, name, h('button', { type: 'button', class: 'icon', 'aria-label': 'Viertel abwählen', onclick: () => this.pick(-1) }, icon('zu'))),
        h('div', { class: 'field' }, h('label', { for: 'vt-art' }, 'Art des Viertels'), kind), h('p', { class: 'hint' }, urban(w.kind) ? 'Zieh am Punkt in der Mitte, um das Viertel zu verformen. „Feld“ nimmt es aus der Stadt.' : 'Wähle eine andere Art, und die Stadt wächst hier weiter.')));
    } else nodes.push(h('section', {}, h('p', {}, 'Tippe auf ein Viertel, um es zu benennen, umzubauen oder zu verformen.')));
    const o = planInput(this.s, c), walls = e.walls ?? o.walls, castle = e.castle ?? o.castle;
    nodes.push(h('section', {}, h('h2', {}, 'Ganze Stadt'),
      h('div', { class: 'buttons' }, btn('Mauer', () => this.change((x) => { x.walls = !walls; }), walls), btn('Burg', () => this.change((x) => { x.castle = !castle; }), castle), btn('Neu würfeln', () => { this.ward = -1; this.change((x) => { x.seed = (x.seed ?? 0) + 1; delete x.wards; delete x.names; delete x.moved; }); }),
        ...(c.plan ? [btn('Änderungen verwerfen', () => { this.ward = -1; const id = this.id; this.s.editStory((A) => { delete A.cities[id].plan; }); this.refresh(); })] : [])),
      h('p', { class: 'hint' }, 'Mit den Jahrhunderten wächst der Plan mit. Die Viertel bleiben an ihrem Platz.')));
    const notes = e.notes ?? [];
    nodes.push(h('section', { class: 'notes' }, h('h2', {}, 'Beschriftungen'), ...notes.map((n, i) => {
      const f = h('input', { type: 'text', value: n.text, maxlength: 60, disabled: off, 'aria-label': `Beschriftung ${i + 1}`, autocomplete: 'off' });
      f.addEventListener('keydown', (k) => { if (k.key === 'Enter') f.blur(); });
      f.addEventListener('change', () => { const v = f.value.trim(); f.blur(); this.change((x) => { x.notes = notes.flatMap((m, k) => (k !== i ? [m] : v ? [{ ...m, text: v }] : [])); }); });
      return h('div', { class: 'row' }, f, h('button', { type: 'button', class: 'icon', 'aria-label': `${n.text} löschen`, disabled: off, onclick: () => this.change((x) => { x.notes = notes.filter((_, k) => k !== i); }) }, icon('zu')));
    }), this.noting ? h('p', { class: 'hint' }, 'Tippe auf die Stelle im Plan.') : btn('Beschriftung setzen', () => { this.noting = true; this.panel(); })));
    nodes.push(h('section', {}, h('button', { type: 'button', class: 'toggle', onclick: () => void this.image() }, 'Plan als Bild sichern')));
    // Der gedrückte Knopf verschwindet beim Neuaufbau, die Tastatur soll trotzdem weiter wirken
    const held = this.side.contains(document.activeElement);
    this.side.replaceChildren(...nodes);
    if (held) this.canvas.focus({ preventScroll: true });
  }

  private async image() {
    try {
      const c = document.createElement('canvas'), size = 2400, R = this.plan!.reach + 0.4;
      c.width = c.height = size;
      this.paint(c.getContext('2d')!, size, size, 0, 0, size / (2 * R), false);
      const g = c.getContext('2d')!; g.setTransform(1, 0, 0, 1, 0, 0); g.font = `italic 700 96px "Alegreya", serif`; g.textAlign = 'left'; g.lineWidth = 18; g.strokeStyle = '#f7fafa'; g.lineJoin = 'round'; g.strokeText(this.city!.name, 60, 130); g.fillStyle = INK; g.fillText(this.city!.name, 60, 130);
      const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
      if (blob) await download(fileName(`${this.city!.name} Stadtplan`, '.png'), blob);
    } catch (e) { this.tell(e); }
  }
  private redraw() { if (!this.frame && !this.el.hidden) this.frame = requestAnimationFrame(() => { this.frame = 0; this.draw(); }); }
  private draw() {
    if (this.el.hidden || !this.plan) return;
    const ratio = Math.min(2, devicePixelRatio || 1), w = this.el.clientWidth, H = this.el.clientHeight, g = this.canvas.getContext('2d')!;
    if (this.canvas.width !== Math.round(w * ratio) || this.canvas.height !== Math.round(H * ratio)) { this.canvas.width = Math.round(w * ratio); this.canvas.height = Math.round(H * ratio); }
    this.paint(g, this.canvas.width, this.canvas.height, this.x, this.y, this.zoom * ratio, true, ratio);
  }

  /** `z`: Bildpunkte je Einheit. Alle Strichstärken stehen in Einheiten des Plans, damit der Plan in jeder Größe gleich aussieht. */
  private paint(g: CanvasRenderingContext2D, w: number, H: number, cx: number, cy: number, z: number, live: boolean, ratio = 2) {
    const p = this.plan!, base = this.ground, path = (q: P[], shut = true) => { g.beginPath(); q.forEach((a, i) => (i ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1]))); if (shut) g.closePath(); };
    const all = (list: P[][]) => { g.beginPath(); for (const q of list) { q.forEach((a, i) => (i ? g.lineTo(a[0], a[1]) : g.moveTo(a[0], a[1]))); g.closePath(); } };
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = tint(base, '#f3eedd', 0.42); g.fillRect(0, 0, w, H);
    g.setTransform(z, 0, 0, z, w / 2 - cx * z, H / 2 - cy * z); g.lineCap = g.lineJoin = 'round';
    for (const k of p.wards) {
      g.fillStyle = urban(k.kind) ? (k.kind === W.Park ? tint('#7da35c', '#f3eedd', 0.35) : k.kind === W.Adelsviertel ? '#d6d9bd' : '#e9e0cb') : k.kind === W.Friedhof ? tint(base, '#cfd8c0', 0.6) : k.kind === W.Vorstadt ? tint(base, '#e9e0cb', 0.65) : k.kind === W.Feld ? tint(base, k.id % 3 ? '#e8d99a' : '#c9d08a', 0.6) : tint(base, '#f3eedd', 0.25);
      path(k.poly); g.fill(); g.strokeStyle = g.fillStyle; g.lineWidth = 0.012; g.stroke();
    }
    g.strokeStyle = 'rgba(90,80,40,.26)'; g.lineWidth = 0.009; g.beginPath(); for (const [a, b] of p.furrows) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke();
    const water = '#6fa3bf', bank = '#3f7391';
    if (p.river) { path(p.river, false); g.strokeStyle = bank; g.lineWidth = p.stream + 0.035; g.stroke(); g.strokeStyle = water; g.lineWidth = p.stream; g.stroke(); }
    if (p.sea) { path(p.sea); g.fillStyle = water; g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.16; g.save(); g.clip(); g.stroke(); g.restore(); g.strokeStyle = bank; g.lineWidth = 0.022; g.stroke(); }
    for (const [lw, c] of [[0.115, '#b7a582'], [0.085, '#f4ecd9']] as const) { g.strokeStyle = c; g.lineWidth = lw; for (const q of p.roads) { path(q, false); g.stroke(); } }
    for (const [lw, c] of [[0.15, '#6b6252'], [0.105, '#efe5cf']] as const) { g.lineCap = 'butt'; g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); for (const [a, b] of p.bridges) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke(); }
    g.strokeStyle = '#6e5a41'; g.lineWidth = 0.05; g.beginPath(); for (const [a, b] of p.piers) { g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.stroke(); g.lineCap = 'round';
    const by = new Map<string, P[][]>();
    for (const b of p.blocks) { const c = (b.great ? '!' : '') + ROOF[b.kind]; (by.get(c) ?? by.set(c, []).get(c)!).push(b.poly); }
    if (z > 60 * ratio) { g.save(); g.translate(0.014, 0.018); g.fillStyle = 'rgba(20,48,63,.28)'; all(p.blocks.map((b) => b.poly)); g.fill(); g.restore(); }
    for (const [c, list] of by) { const great = c[0] === '!'; all(list); g.fillStyle = great ? tint(c.slice(1), INK, 0.22) : c; g.fill(); g.strokeStyle = 'rgba(40,28,20,.75)'; g.lineWidth = great ? 0.014 : 0.0055; g.stroke(); }
    for (const [d, c] of [[0.012, 'rgba(20,48,63,.3)'], [0, tint('#4f7d43', base, 0.2)]] as const) { g.fillStyle = c; g.beginPath(); for (const [x, y, r] of p.trees) { g.moveTo(x + d + r, y + d); g.arc(x + d, y + d, r, 0, 7); } g.fill(); }
    for (const q of p.keep) { path(q); g.strokeStyle = '#39434b'; g.lineWidth = 0.065; g.stroke(); g.fillStyle = '#39434b'; for (const a of q) { g.beginPath(); g.arc(a[0], a[1], 0.062, 0, 7); g.fill(); } }
    if (p.walls.length) {
      for (const [lw, c] of [[0.1, '#2f393f'], [0.05, '#8d979b']] as const) { g.strokeStyle = c; g.lineWidth = lw; for (const q of p.walls) { path(q, Math.hypot(q[0][0] - q[q.length - 1][0], q[0][1] - q[q.length - 1][1]) < 0.01); g.stroke(); } }
      g.fillStyle = '#2f393f'; g.beginPath(); for (const [x, y] of p.towers) { g.moveTo(x + 0.075, y); g.arc(x, y, 0.075, 0, 7); } g.fill();
      for (const [x, y, a] of p.gates) { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = '#2f393f'; g.fillRect(-0.09, -0.15, 0.18, 0.3); g.fillStyle = '#f4ecd9'; g.fillRect(-0.11, -0.05, 0.22, 0.1); g.restore(); }
    }
    const chosen = live ? p.wards.find((q) => q.id === this.ward) : undefined;
    if (chosen) { path(chosen.poly); g.fillStyle = 'rgba(163,25,91,.12)'; g.fill(); g.strokeStyle = MARK; g.lineWidth = (3 * ratio) / z; g.stroke(); }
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
    for (const m of p.marks) text(m.at, m.text, 18, serif, INK);
    if (z > 52 * ratio) for (const k of [...p.wards].sort((a, b) => +!!this.city?.plan?.names?.[b.id] - +!!this.city?.plan?.names?.[a.id])) if (k.name && (urban(k.kind) || k.id === this.ward || this.city?.plan?.names?.[k.id])) text([k.at[0], k.at[1] - (k.id === this.ward ? 20 * ratio / z : 0)], k.name || WARDS[k.kind], 15, sans, k.id === this.ward ? MARK : INK, k.id === this.ward);
    if (chosen && this.free) { const [x, y] = at(this.drag ?? chosen.at); g.beginPath(); g.arc(x, y, 9 * ratio, 0, 7); g.fillStyle = MARK; g.fill(); g.lineWidth = 3 * ratio; g.strokeStyle = '#f7fafa'; g.stroke(); }
    // Maßstab
    const m = [20, 50, 100, 200, 500, 1000, 2000, 5000].find((v) => (v / p.unit) * z > 70 * ratio) ?? 5000, l = (m / p.unit) * z, x0 = 16 * ratio, y0 = H - 18 * ratio;
    g.lineCap = 'butt'; for (const [lw, c] of [[7, '#f7fafa'], [3, INK]] as const) { g.strokeStyle = c; g.lineWidth = lw * ratio; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + l, y0); g.stroke(); }
    g.textAlign = 'left'; g.font = `500 ${15 * ratio}px "Alegreya Sans", sans-serif`; g.lineWidth = 4 * ratio; g.strokeStyle = '#f7fafa'; const s = m >= 1000 ? `${m / 1000} km` : `${m} m`; g.strokeText(s, x0, y0 - 14 * ratio); g.fillStyle = INK; g.fillText(s, x0, y0 - 14 * ratio);
  }
}
