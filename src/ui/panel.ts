import type { Session } from '../app/session';
import { landShare } from '../core/tectonics';
import { R2D, toLonLat, type Vec3 } from '../core/vec';
import type { ClimateParams, GeoEvent } from '../core/world';
import { age, h, icon, nf } from './dom';
import type { JourneyPage, Trip } from './journey';
import type { NotePage } from './notes';
import type { StoryPanel } from './storypanel';
import { rich, type Open, type Ref } from './storytext';
import { slider } from './dialogs';
import { handSection } from './hand';
import { ZONE_NAMES, natureText, climateFacts, climateWhy, coords, eventText, motion, motionText, plateName, terrain, why } from './describe';

export interface PanelActions {
  closePlace(): void;
  showPlate(id: number): void;
  setMotion(deg: number, speed: number): void;
  commit(): void;
  paintPlate(on: boolean): void;
  sea(m: number): void;
  climate(c: Partial<ClimateParams>): void;
  goTo(e: GeoEvent): void;
  /** Nur auf dem Handy: das Blatt schließen */
  close(): void;
  back(): void;
  addNote(at: Vec3): void;
  charts(): void;
}
export interface PanelState { /** Weltübersicht gewünscht */ over: boolean; trip: Trip | null; story: boolean; page: Ref | null; place: Vec3 | null; plateTool: boolean; selected: number; anchor: Vec3 | null; painting: boolean }

const LIST = 40;
const w0 = (s: Session, c: number) => s.world.f.height[c] <= s.world.sea;

/** Rechte Seitenleiste, auf dem Handy ein Blatt von unten: Ort, Platte und Welt. */
export class Panel {
  private place = h('section', { class: 'place', 'aria-live': 'polite' });
  private plate = h('section', { class: 'plate' });
  private plateTitle = h('h2');
  private plateText = h('p');
  private deg; private speed;
  /** Regler für die ganze Welt. Sie stehen links in ihren Bereichen. */
  readonly sea; readonly warm; readonly wet;
  private paint = h('button', { type: 'button', class: 'toggle', 'aria-pressed': 'false' }, 'Fläche malen');
  private controls = h('div', { class: 'stack' });
  private facts = h('dl', { class: 'facts' });
  private events = h('ol', { class: 'events' });
  private eventKey = '';
  private earth: HTMLElement[];
  private hand = h('div', { class: 'stack' });
  private backBtn = h('button', { type: 'button', class: 'icon', 'aria-label': 'Eine Seite zurück', onclick: () => this.act.back() }, icon('seite'));
  private grip = h('button', { type: 'button', class: 'grip', 'aria-label': 'Blatt größer oder kleiner' });
  private tall = false;
  readonly el: HTMLElement;

  constructor(private s: Session, private act: PanelActions, private story: StoryPanel, private open: Open, private note: NotePage, private trip: JourneyPage) {
    const steer = () => act.setMotion(this.deg.value, this.speed.value / 10);
    this.deg = slider('Richtung', { min: 0, max: 355, step: 5, value: 0, text: (v) => `${v}°`, input: steer, change: act.commit });
    this.speed = slider('Tempo', { min: 0, max: 90, value: 0, text: (v) => `${nf.format(v / 10)} cm/Jahr`, input: steer, change: act.commit });
    this.sea = slider('Meeresspiegel', { min: -400, max: 400, step: 10, value: 0, text: (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} m` : 'normal'), input: act.sea, change: act.commit });
    this.warm = slider('Wärme', { min: -12, max: 12, value: 0, text: (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} °C` : 'wie auf der Erde'), input: (v) => act.climate({ warm: v }), change: act.commit });
    this.wet = slider('Regen', { min: 40, max: 200, step: 10, value: 100, text: (v) => (v === 100 ? 'wie auf der Erde' : `${v} %`), input: (v) => act.climate({ wet: v / 100 }), change: act.commit });
    this.paint.addEventListener('click', () => act.paintPlate(this.paint.getAttribute('aria-pressed') !== 'true'));
    this.controls.append(this.deg.el, this.speed.el, this.paint,
      h('p', { class: 'hint' }, 'Du kannst auch die Spitze des Pfeils auf der Karte ziehen. Beim Malen wächst diese Platte auf Kosten ihrer Nachbarn.'));
    this.plate.append(this.plateTitle, this.plateText, this.controls);
    this.earth = [h('section', { class: 'place' }, h('header', {}, h('h2', {}, 'Diese Welt'), h('button', { type: 'button', class: 'icon', 'aria-label': 'Schließen', onclick: () => act.close() }, icon('zu'))), this.facts, h('button', { type: 'button', class: 'toggle', onclick: () => act.charts() }, 'Diagramme')), this.hand,
      h('section', {}, h('h2', {}, 'Was geschah'), this.events)];
    const bar = h('div', { class: 'sheetbar' }, this.backBtn, this.grip, h('button', { type: 'button', class: 'icon', 'aria-label': 'Blatt schließen', onclick: () => act.close() }, icon('zu')));
    this.el = h('aside', { class: 'panel', 'aria-label': 'Angaben zur Welt' }, bar, note.el, trip.el, this.place, this.plate, story.el, ...this.earth);
    this.sheet();
  }

  set canBack(on: boolean) { this.backBtn.style.visibility = on ? '' : 'hidden'; }
  /** Das Blatt auf dem Handy folgt dem Finger: hoch macht es groß, runter klein und dann zu. */
  private sheet() {
    let from = 0, high = 0, last = 0, speed = 0, held = false, moved = false;
    const stretch = (px: string) => { this.el.style.height = this.el.style.maxHeight = px; };
    const g = this.grip;
    g.addEventListener('pointerdown', (e) => { held = true; moved = false; speed = 0; from = last = e.clientY; high = this.el.offsetHeight; g.setPointerCapture(e.pointerId); });
    g.addEventListener('pointermove', (e) => {
      if (!held) return;
      speed = speed * 0.6 + (e.clientY - last) * 0.4; last = e.clientY;
      if (Math.abs(e.clientY - from) > 6) moved = true;
      if (moved) stretch(`${Math.max(44, Math.min(high + from - e.clientY, innerHeight * 0.72))}px`);
    });
    const end = (e: PointerEvent) => {
      if (!held) return;
      held = false; stretch('');
      const way = e.clientY - from + speed * 12;
      if (!moved || e.type === 'pointercancel') return;
      if (way < -40) this.size(true);
      else if (way > 60) { if (this.tall && way < high * 0.6) this.size(false); else { this.size(false); this.act.close(); } }
    };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    g.addEventListener('click', () => { if (!moved) this.size(!this.tall); moved = false; });
  }
  small() { this.size(false); }
  private size(tall: boolean) { this.tall = tall; this.el.classList.toggle('tall', tall); }

  update(st: PanelState) {
    const { s } = this, w = s.world, free = s.busy === 'nein';
    const own = st.page?.kind === 'notiz' || st.page?.kind === 'reise';
    this.note.update(st.page?.kind === 'notiz' ? st.page.id : null);
    this.trip.update(st.page?.kind === 'reise' ? st.trip : null);
    this.el.classList.toggle('own', own);
    if (own) return;
    this.drawPlace(st);
    this.story.el.hidden = !st.story || (!st.page && !st.over) || (!st.page && !!st.place);
    for (const e of this.earth) e.hidden = st.story || !st.over || !!st.place || st.plateTool;
    if (st.story) { this.plate.hidden = true; this.story.update(st.page); return; }
    this.plate.hidden = !st.plateTool;
    if (st.plateTool) {
      const p = w.plates.find((q) => q.id === st.selected && q.alive);
      this.controls.hidden = !p;
      this.plateTitle.textContent = p ? p.name : 'Platten';
      if (p && st.anchor) {
        const m = motion(w, p.id, st.anchor);
        let cells = 0;
        for (const id of w.f.plate) if (id === p.id) cells++;
        this.plateText.textContent = `Bedeckt ${nf.format(Math.round((cells / w.cells) * 1000) / 10)} % der Welt und ${motionText(m)}.`;
        if (document.activeElement !== this.deg.input) this.deg.set((Math.round(m.deg / 5) * 5) % 360);
        if (document.activeElement !== this.speed.input) this.speed.set(Math.round(m.speed * 10));
      } else this.plateText.textContent = 'Tippe eine Platte an, um ihre Richtung und ihr Tempo zu ändern. Lass danach die Zeit weiterlaufen und sieh zu, was passiert.';
      this.deg.input.disabled = this.speed.input.disabled = this.paint.disabled = !free;
      this.paint.setAttribute('aria-pressed', String(st.painting));
    }
    this.hand.replaceChildren(...handSection(s, true));
    this.facts.replaceChildren(...([
      ['Alter', age(w.t)], ['Land', `${Math.round(landShare(w) * 100)} %`], ['Platten', String(w.plates.filter((p) => p.alive).length)],
    ] as const).flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]));
    this.drawEvents();
  }

  /** Regler auf den Stand der Welt bringen, auch wenn die Seitenleiste zu ist */
  knobs() {
    const w = this.s.world;
    this.sea.input.disabled = this.s.busy === 'entsteht';
    if (document.activeElement !== this.sea.input) this.sea.set(w.sea);
    this.warm.input.disabled = this.wet.input.disabled = this.s.busy === 'entsteht';
    if (document.activeElement !== this.warm.input) this.warm.set(w.climate.warm);
    if (document.activeElement !== this.wet.input) this.wet.set(Math.round(w.climate.wet * 100));
  }

  private drawPlace(st: PanelState) {
    this.place.hidden = !st.place;
    if (!st.place) return;
    const { world: w, sphere: S } = this.s, c = S.locate(...st.place), m = Math.round((w.f.height[c] - w.sea) / 10) * 10, id = w.f.plate[c];
    const k = this.s.nature?.climate, land = k && k.zone[c] > 0;
    this.place.replaceChildren(
      h('header', {}, h('h2', {}, terrain(w, c)), h('button', { type: 'button', class: 'icon', 'aria-label': 'Ort schließen', onclick: this.act.closePlace }, icon('zu'))),
      h('p', { class: 'meta' }, `${m >= 0 ? `Im Mittel ${nf.format(m)} m hoch` : `Im Mittel ${nf.format(-m)} m tief`}, ${coords(st.place)}`),
      ...this.dwellers(st, c),
      h('h3', {}, 'Warum ist das hier so?'), h('p', {}, why(w, c)),
      ...(land ? [h('h3', {}, 'Natur'), h('p', {}, natureText(w, this.s.nature!, c, (d) => (this.inland(d) ? 'in ein Binnenmeer' : 'ins Meer')))] : []),
      ...(k ? [h('h3', {}, land ? `Klima: ${ZONE_NAMES[k.zone[c]]}` : 'Klima'), h('p', {}, climateFacts(w, k, c)), h('p', {}, climateWhy(w, k, toLonLat(st.place)[1] * R2D, c))] : []),
      h('button', { type: 'button', class: 'toggle', disabled: this.s.busy !== 'nein', onclick: () => this.act.addNote(st.place!) }, 'Notiz hier setzen'),
      h('button', { type: 'button', class: 'link', onclick: () => this.act.showPlate(id) }, `Platte ${plateName(w, id)} ansehen`));
  }
  private dwellers(st: PanelState, c: number): Node[] {
    const A = this.s.age;
    if (!st.story || !A || w0(this.s, c)) return [];
    const k = A.cultures[A.folk[c]], r = A.realms[A.owner[c]], t = A.cities[A.home[c]], area = 510.07e6 / A.pop.length;
    return [h('h3', {}, 'Wer hier lebt'), h('p', {}, k ? `${k.name} (${A.races[k.race].name}), etwa ${nf.format(+(A.pop[c] / area).toPrecision(2))} je km².${k.from !== undefined ? ` Ihre Sprache ist seit dem Jahr ${k.since} eine eigene und mit der der ${A.cultures[k.from].name} verwandt.` : ''}` : 'Niemand, das Land ist unbesiedelt.', ' ',
      ...(r ? rich(A, `Das Land gehört zu {r:${r.id}}${t ? ` und versorgt {c:${t.id}}` : ''}.`, this.open) : k ? ['Kein Reich herrscht über sie.'] : []))];
  }
  /** Gehört die Wasserzelle zu einem kleinen, abgeschlossenen Becken? */
  private inland(c: number): boolean {
    const { sphere: S, world: w } = this.s, seen = new Set([c]), list = [c], most = w.cells * 0.05;
    for (let i = 0; i < list.length && list.length < most; i++) for (let q = S.off[list[i]]; q < S.off[list[i] + 1]; q++) {
      const m = S.nb[q];
      if (!seen.has(m) && w.f.height[m] <= w.sea) { seen.add(m); list.push(m); }
    }
    return list.length < most;
  }
  private drawEvents() {
    const list = this.s.events, now = this.s.world.t, key = `${list.length}/${list.at(-1)?.t}/${now}/${this.s.busy === 'nein'}/${this.s.world.seed}`;
    if (key === this.eventKey) return;
    this.eventKey = key;
    if (!list.length) { this.events.replaceChildren(h('li', { class: 'hint' }, 'Noch nichts. Lass die Zeit laufen, dann stehen hier Zusammenstöße und Brüche.')); return; }
    this.events.replaceChildren(...list.slice(-LIST).reverse().map((e) =>
      h('li', { class: e.t > now ? 'later' : '' }, h('button', { type: 'button', disabled: this.s.busy !== 'nein', onclick: () => this.act.goTo(e) },
        h('span', { class: 'when' }, `${nf.format(e.t)} Mio.`), h('span', {}, eventText(this.s.world, e))))));
  }
}
