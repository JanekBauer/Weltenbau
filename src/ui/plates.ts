import type { Session } from '../app/session';
import { PLATE_KM, type PlateFill } from '../core/plates';
import { smallest } from '../core/tectonics';
import type { Vec3 } from '../core/vec';
import { motion, motionText } from './describe';
import { choice, slider } from './dialogs';
import { h, nf } from './dom';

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
}
export interface PlateState { plateTool: boolean; selected: number; anchor: Vec3 | null; painting: boolean; draft: PlateDraft | null }

/** Seite zum Werkzeug Platten: auswählen, lenken, neue anlegen. */
export class PlatePage {
  readonly el = h('section', { class: 'plate' });
  private title = h('h2', {}, 'Platten');
  private name = h('input', { type: 'text', class: 'rename', maxlength: 30, 'aria-label': 'Name der Platte', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'done' });
  private text = h('p');
  private deg; private speed; private km; private fill; private way;
  private paint = h('button', { type: 'button', class: 'toggle', 'aria-pressed': 'false' }, 'Fläche malen');
  private drop = h('button', { type: 'button', class: 'toggle', onclick: () => this.act.dissolvePlate() }, 'Platte auflösen');
  private fresh = h('button', { type: 'button', class: 'toggle', onclick: () => this.act.draft(this.last) }, 'Neue Platte');
  private controls; private form;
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
    this.way = choice<PlateWay>('Form', [['setzen', 'Fertig einsetzen'], ['malen', 'Selbst malen']], this.last.way, (way) => change({ way }));
    this.fill = choice<PlateFill>('Darauf liegt', [['gleich', 'Was schon da ist'], ['kontinent', 'Neuer Kontinent'], ['meer', 'Nur Meer']], this.last.fill, (fill) => change({ fill }));
    this.km = slider('Größe', { min: PLATE_KM.min, max: PLATE_KM.max, step: 100, value: this.last.km, text: (v) => `${nf.format(v * 2)} km`, input: (km) => change({ km }) });
    this.form = h('div', { class: 'stack' }, this.way.el, this.fill.el, this.km.el, this.formHint, h('button', { type: 'button', class: 'toggle', onclick: () => act.draft(null) }, 'Abbrechen'));
    this.el.append(this.title, this.name, this.text, this.form, this.controls, this.fresh);
  }
  private shown = -1;
  private nameNow() { return this.s.world.plates.find((p) => p.id === this.shown)?.name ?? ''; }

  update(st: PlateState) {
    this.el.hidden = !st.plateTool;
    if (!st.plateTool) return;
    const { s } = this, w = s.world, free = s.busy === 'nein', d = st.draft, p = d ? undefined : w.plates.find((q) => q.id === st.selected && q.alive);
    this.title.hidden = !!p; this.name.hidden = !p; this.controls.hidden = !p; this.form.hidden = !d; this.fresh.hidden = !!d;
    this.title.textContent = d ? 'Neue Platte' : 'Platten';
    this.text.hidden = !!d;
    this.fresh.disabled = this.drop.disabled = this.paint.disabled = this.name.disabled = this.deg.input.disabled = this.speed.input.disabled = !free;
    if (d) {
      this.fill.el.hidden = this.km.el.hidden = d.way === 'malen';
      this.formHint.textContent = d.way === 'malen' ? 'Male die Fläche auf die Karte. Das Gelände bleibt, wie es ist.' : 'Tippe auf die Karte, wo die Mitte liegen soll.';
      return;
    }
    if (p && st.anchor) {
      if (this.shown !== p.id || document.activeElement !== this.name) { this.shown = p.id; this.name.value = p.name; }
      const m = motion(w, p.id, st.anchor);
      let cells = 0;
      for (const id of w.f.plate) if (id === p.id) cells++;
      this.text.textContent = `Bedeckt ${nf.format(Math.round((cells / w.cells) * 1000) / 10)} % der Welt und ${motionText(m)}.${cells <= smallest(w.cells) ? ' Sie ist noch so klein, dass ihre Nachbarn sie verschlucken, sobald die Zeit läuft. Male sie größer.' : ''}`;
      if (document.activeElement !== this.deg.input) this.deg.set((Math.round(m.deg / 5) * 5) % 360);
      if (document.activeElement !== this.speed.input) this.speed.set(Math.round(m.speed * 10));
    } else this.text.textContent = 'Tippe eine Platte an, um ihre Richtung und ihr Tempo zu ändern, oder setze eine eigene ein. Lass danach die Zeit weiterlaufen und sieh zu, was passiert.';
    this.paint.setAttribute('aria-pressed', String(st.painting));
  }
}
