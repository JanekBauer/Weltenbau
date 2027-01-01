import type { Area, Tool } from './areas';
import { HOME, areaOf, toolInfo } from './areas';
import { h, icon } from './dom';
import { LAYERS, STORY_LAYERS, type Layer } from './layers';

export interface DrawerActions { view(l: Layer): void; tool(t: Tool): void; close(): void; /** Zurück zur Standardansicht */ home(): void; /** Hervorhebung aus der Legende aufheben */ unmark(): void }
const VIEW_NAMES = Object.fromEntries([...LAYERS, ...STORY_LAYERS].map(([k, n]) => [k, n])) as Record<Layer, string>;

/** Schmales Feld neben der linken Leiste: Ansichten, Werkzeuge und Farberklärung des gewählten Bereichs. */
export class Drawer {
  private title = h('h2');
  private about = h('p', { class: 'hint' });
  private views = h('div', { class: 'views', role: 'group', 'aria-label': 'Karte zeigt' });
  private tools = h('div', { class: 'tooling', role: 'group', 'aria-label': 'Bearbeiten' });
  private more = h('div', { class: 'more' });
  private home = h('button', { type: 'button', class: 'toggle', onclick: () => this.act.home() });
  private key = '';
  /** Farberklärung. Sie steht als eigenes Blatt neben dem Feld, damit man sie ganz sieht, auf schmalen Bildschirmen im Feld gleich unter den Ansichten. */
  private rows = h('div');
  private all = h('button', { type: 'button', class: 'toggle', hidden: true, onclick: () => this.act.unmark() }, 'Alles zeigen');
  readonly legend = h('aside', { class: 'legendbox', hidden: true, 'aria-label': 'Legende' }, this.rows, this.all);
  /** Eigene Bedienelemente eines Bereichs, nach seinem Kürzel */
  readonly extra: Record<string, Node[] | undefined> = {};
  readonly el: HTMLElement;

  constructor(private act: DrawerActions, options: HTMLElement, mixer: HTMLElement) {
    this.el = h('aside', { class: 'drawer', id: 'bereich', hidden: true, 'aria-label': 'Bereich' },
      h('header', {}, this.title, h('button', { type: 'button', class: 'icon', 'aria-label': 'Bereich schließen', onclick: () => act.close() }, icon('zu'))),
      this.about, this.views, this.home, mixer, this.tools, options, this.more);
  }
  setLegend(l: HTMLElement | null) { this.legend.hidden = !l; this.rows.replaceChildren(...(l ? [l] : [])); this.fit(); }
  /** `inside`: im Feld statt daneben */
  dock(inside: boolean) {
    if (inside === (this.legend.parentElement === this.el)) return;
    if (inside) this.views.after(this.legend); else this.el.after(this.legend);
  }
  /** Passt die Legende nicht in die Höhe, bekommt sie zwei Spalten, reicht auch das nicht, rücken die Zeilen zusammen */
  fit() {
    const L = this.legend;
    L.classList.remove('wide', 'tight');
    if (L.hidden || L.parentElement === this.el) return;
    for (const c of ['wide', 'tight']) if (L.scrollHeight > L.clientHeight + 2) L.classList.add(c);
  }
  /** Zeigt, welcher Eintrag hervorgehoben ist. false, wenn die Legende ihn nicht mehr nennt */
  mark(key: string | null): boolean {
    let found = false;
    for (const b of this.rows.querySelectorAll<HTMLElement>('[data-mark]')) { const on = b.dataset.mark === key; found ||= on; b.setAttribute('aria-pressed', String(on)); }
    if (this.all.hidden === found) { this.all.hidden = !found; this.fit(); }
    return found;
  }

  /** `ready`: Die Zeit steht, es darf geändert werden */
  update(o: { area: Area; layer: Layer; tool: Tool; ready: boolean }) {
    const { area } = o, extra = this.extra[area.id];
    if (area.id !== this.key) {
      this.key = area.id;
      this.title.textContent = area.name;
      this.about.textContent = area.about ?? ''; this.about.hidden = !area.about;
      // Eine einzige Ansicht muss niemand auswählen
      this.views.hidden = area.views.length < 2;
      this.views.replaceChildren(...area.views.map((v) => h('button', { type: 'button', 'data-v': v, onclick: () => this.act.view(v) }, VIEW_NAMES[v])));
      this.tools.hidden = !area.tools.length;
      this.tools.classList.toggle('single', area.tools.length === 1);
      this.tools.replaceChildren(...area.tools.map((t) => { const x = toolInfo(t)!; return h('button', { type: 'button', 'data-t': t, title: `${x.name} (${x.key})`, onclick: () => this.act.tool(t) }, icon(x.icon), h('span', {}, x.name)); }));
      this.more.hidden = !extra;
      this.more.replaceChildren(...(extra ?? []));
      this.el.scrollTop = 0;
    }
    const start = areaOf(HOME[area.era]).views[0];
    this.home.hidden = o.layer === start; this.home.textContent = `Zur Standardansicht „${VIEW_NAMES[start]}“`;
    for (const b of this.views.children) b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.v === o.layer));
    for (const b of this.tools.children as HTMLCollectionOf<HTMLButtonElement>) { b.setAttribute('aria-pressed', String(b.dataset.t === o.tool)); b.disabled = !o.ready; }
  }
}
