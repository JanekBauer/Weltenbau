import type { Session } from '../app/session';
import { PLATE_KM, type PlateFill } from '../core/plates';
import { smallest } from '../core/tectonics';
import type { Vec3 } from '../core/vec';
import { motion, motionText, wind } from './describe';
import { borderText, borderWhy, borders, side, sizeLike, speedLike } from './earthtexts';
import { choice, slider } from './dialogs';
import { h, nf } from './dom';
import { RIM_COLORS } from '../view/shaders';

/** Eine neue Platte kommt fertig auf die Karte oder ihre Form wird gemalt. */
export type PlateWay = 'setzen' | 'malen';
export interface PlateDraft { way: PlateWay; fill: PlateFill; km: number }

export interface PlateActions {
  setMotion(deg: number, speed: number): void;
  commit(): void;
  paintPlate(on: boolean): void;
  /** Beginnt eine neue Platte oder bricht sie mit null ab */
  draft(d: PlateDraft | null): void;
  renamePlate(name: string): void;
  dissolvePlate(): void;
  showPlate(id: number): void;
}
export interface PlateState { plateTool: boolean; selected: number; anchor: Vec3 | null; painting: boolean }

/** Zeichen der Plattenränder, wie sie auf der Karte stehen */
const RIM_LEGEND = () => {
  const row = (tone: number, d: string, text: string, fill = false) => { const i = h('i', { class: 'rimsign' }); i.innerHTML = `<svg viewBox="0 0 30 16" aria-hidden="true"><path d="M1 11H29" stroke="${RIM_COLORS[tone]}" stroke-width="2"/>${d ? `<path d="${d}" stroke="${RIM_COLORS[tone]}" stroke-width="${fill ? 0 : 1.8}" fill="${fill ? RIM_COLORS[tone] : 'none'}"/>` : ''}</svg>`; return h('span', {}, i, text); };
  return h('figure', { class: 'legend rimkey' }, h('figcaption', {}, 'An den Rändern'), h('div', { class: 'swatches' }, row(1, 'M4 11L8.500 3 13 11ZM17 11L21.500 3 26 11Z', 'Eine Platte taucht ab, die Zähne sitzen auf der oberen', true), row(1, 'M10.500 11L15 4 19.500 11ZM10.500 11L15 16 19.500 11Z', 'Kontinente falten sich auf', true), row(3, 'M15 9V2M12.500 4.500L15 2 17.500 4.500M15 13V16', 'Sie reißen auseinander'), row(2, 'M9 7H21L17 3.500M21 15H9L12 16', 'Sie gleiten vorbei'), row(0, '', 'ruhig')));
};
/** Seite der gewählten Platte. `form` steht im Bereich links und legt neue an. */
export class PlatePage {
  readonly el = h('section', { class: 'plate' });
  private name = h('input', { type: 'text', class: 'rename', maxlength: 30, 'aria-label': 'Name der Platte', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' });
  private text = h('p');
  private rims = h('div', { class: 'stack' });
  private rimKey = '';
  private deg; private speed; private km; private fill; private way;
  private paint = h('button', { type: 'button', class: 'toggle', 'aria-pressed': 'false' }, 'Fläche malen');
  private drop = h('button', { type: 'button', class: 'toggle', onclick: () => this.act.dissolvePlate() }, 'Platte auflösen');
  private fresh = h('button', { type: 'button', class: 'toggle', onclick: () => this.act.draft(this.last) }, 'Neue Platte');
  private controls; private setup;
  readonly form;
  private formHint = h('p', { class: 'hint' });
  /** Einstellungen der letzten neuen Platte, damit man mehrere hintereinander setzen kann */
  private last: PlateDraft = { way: 'setzen', fill: 'gleich', km: 1500 };

  constructor(private s: Session, private act: PlateActions) {
    const steer = () => act.setMotion(this.deg.value, this.speed.value / 10);
    this.deg = slider('Richtung', { min: 0, max: 355, step: 5, value: 0, text: (v) => `${v}°`, input: steer, change: act.commit });
    this.speed = slider('Tempo', { min: 0, max: 90, value: 0, text: (v) => `${nf.format(v / 10)} cm/Jahr`, input: steer, change: act.commit });
    this.paint.addEventListener('click', () => act.paintPlate(this.paint.getAttribute('aria-pressed') !== 'true'));
    this.name.addEventListener('change', () => act.renamePlate(this.name.value.trim()));
    this.name.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.name.value = this.nameNow(); if (e.key === 'Enter' || e.key === 'Escape') this.name.blur(); });
    this.controls = h('div', { class: 'stack' }, this.deg.el, this.speed.el, this.paint, this.drop,
      h('p', { class: 'hint' }, 'Du kannst auch die Spitze des Pfeils auf der Karte ziehen. Beim Malen wächst diese Platte auf Kosten ihrer Nachbarn.'));
    const change = (d: Partial<PlateDraft>) => act.draft((this.last = { ...this.last, ...d }));
    this.way = choice<PlateWay>('Form', [['setzen', 'Einsetzen'], ['malen', 'Malen']], this.last.way, (way) => change({ way }));
    const pick = h('select', { id: 'platte-inhalt', onchange: () => { change({ fill: pick.value as PlateFill }); pick.blur(); } }, ...([['gleich', 'Was schon da ist'], ['kontinent', 'Neuer Kontinent'], ['meer', 'Nur Meer']] as const).map(([v, n]) => h('option', { value: v }, n)));
    this.fill = h('div', { class: 'field' }, h('label', { for: 'platte-inhalt' }, 'Darauf liegt'), pick);
    this.km = slider('Größe', { min: PLATE_KM.min, max: PLATE_KM.max, step: 100, value: this.last.km, text: (v) => `${nf.format(v * 2)} km`, input: (km) => change({ km }) });
    this.setup = h('div', { class: 'stack' }, this.way.el, this.fill, this.km.el, this.formHint, h('button', { type: 'button', class: 'toggle', onclick: () => act.draft(null) }, 'Abbrechen'));
    this.form = h('div', {}, this.fresh, this.setup, RIM_LEGEND());
    this.el.append(this.name, this.text, this.controls, this.rims);
  }
  /** Was an jedem Rand geschieht. Neu gerechnet wird nur, wenn sich Zeit, Bewegung oder Fläche geändert haben. */
  private drawRims(id: number, mid: Vec3, cells: number) {
    const w = this.s.world, key = `${w.seed}/${id}/${w.t}/${cells}/${w.plates.map((q) => `${q.name}${q.w.map((v) => v.toFixed(5))}`)}`;
    if (key === this.rimKey) return;
    this.rimKey = key;
    const told = new Set<string>(), once = (t: string) => { if (!t || told.has(t)) return ''; told.add(t); return ` ${t}`; }, list = borders(this.s.sphere, w, id).slice(0, 6);
    this.rims.replaceChildren(...(list.length ? [h('h3', {}, 'An ihren Rändern'), ...list.map((b) => h('p', {}, h('button', { type: 'button', class: 'ref', onclick: () => this.act.showPlate(b.other) }, w.plates.find((q) => q.id === b.other)?.name ?? '?'), ` im ${wind(side(mid, b.at))}, rund ${nf.format(+b.km.toPrecision(2))} km. ${borderText(b)}${once(borderWhy(b))}`))] : []));
  }
  private shown = -1;
  private nameNow() { return this.s.world.plates.find((p) => p.id === this.shown)?.name ?? ''; }

  updateForm(d: PlateDraft | null, free: boolean) {
    this.fresh.hidden = !!d; this.fresh.disabled = !free; this.setup.hidden = !d;
    if (!d) return;
    this.fill.hidden = this.km.el.hidden = d.way === 'malen';
    this.formHint.textContent = d.way === 'malen' ? 'Male die Fläche auf die Karte. Das Gelände bleibt, wie es ist.' : 'Tippe auf die Karte, wo die Mitte liegen soll.';
  }
  update(st: PlateState) {
    const { s } = this, w = s.world, free = s.busy === 'nein', p = st.plateTool ? w.plates.find((q) => q.id === st.selected && q.alive) : undefined;
    this.el.hidden = !p || !st.anchor;
    if (!p || !st.anchor) return;
    this.drop.disabled = this.paint.disabled = this.name.disabled = this.deg.input.disabled = this.speed.input.disabled = !free;
    if (this.shown !== p.id || document.activeElement !== this.name) { this.shown = p.id; this.name.value = p.name; }
    const m = motion(w, p.id, st.anchor);
    let cells = 0;
    for (const id of w.f.plate) if (id === p.id) cells++;
    const small = cells <= smallest(w.cells);
    this.text.textContent = `Bedeckt ${nf.format(Math.round((cells / w.cells) * 1000) / 10)} % der Welt und ${motionText(m)}.${small ? '' : ` ${sizeLike(cells / w.cells)}`} ${speedLike(m.speed)}${cells <= smallest(w.cells) ? ' Sie ist noch so klein, dass ihre Nachbarn sie verschlucken, sobald die Zeit läuft. Male sie größer.' : ''}`;
    this.drawRims(p.id, st.anchor, cells);
    if (document.activeElement !== this.deg.input) this.deg.set((Math.round(m.deg / 5) * 5) % 360);
    if (document.activeElement !== this.speed.input) this.speed.set(Math.round(m.speed * 10));
    this.paint.setAttribute('aria-pressed', String(st.painting));
  }
}
