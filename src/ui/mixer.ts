/** Bedienung zu `blend.ts`: was über der gewählten Ansicht liegt und was darunter. */
import { setting } from '../app/storage';
import { PLAIN, takesBounds, takesGround, takesStripes, type Cover, type Ground, type Stripe, type Wish } from './blend';
import { choice } from './dialogs';
import { h } from './dom';
import { LAYERS, isStory, isTinted, type Layer } from './layers';

type Pick<T> = [T, string][];
const STRIPES: Pick<Stripe | 'nichts'> = [['nichts', 'Nichts'], ['voelker', 'Völker'], ['rassen', 'Rassen'], ['glaube', 'Glauben']];
const COVERS: Pick<Cover | 'nichts'> = [STRIPES[0], ['reiche', 'Reiche'], ...STRIPES.slice(1)];
const GROUNDS: Pick<Ground> = [['schlicht', 'Schlicht'], ...LAYERS.filter(([k]) => !isTinted(k)).map(([k, n]): [Ground, string] => [k, n])];
const known = <T extends string>(list: Pick<T>, v: string | null, or: T): T => (list.some(([k]) => k === v) ? v as T : or);
const nameIn = <T extends string>(list: Pick<T>, v: T) => list.find(([k]) => k === v)![1];
const after = <T extends string>(list: Pick<T>, v: T) => list[(list.findIndex(([k]) => k === v) + 1) % list.length][0];
function readWish(): Wish {
  // Bis Ende 2026 gab es nur Reiche zum Darüberlegen, mit den Stufen Aus, Grenzen und Flächen
  const old = setting('reiche-darueber');
  return { over: known(COVERS, setting('darueber'), old === 'aus' ? 'nichts' : 'reiche'), full: (setting('darueber-flaechen') ?? (old === 'flaechen' ? 'an' : 'aus')) === 'an', stripes: known(STRIPES, setting('streifen'), PLAIN.stripes), folk: setting('reichsgrenzen') === 'an', ground: known(GROUNDS, setting('untergrund'), PLAIN.ground) };
}

/** Auswahlfeld mit Beschriftung */
function picker<T extends string>(id: string, label: string, list: Pick<T>, value: T, change: (v: T) => void) {
  const input = h('select', { id, onchange: () => { input.blur(); change(input.value as T); } }, ...list.map(([k, n]) => h('option', { value: k }, n)));
  input.value = value;
  return { input, el: h('div', { class: 'field' }, h('label', { for: id }, label), input) };
}

/** Zeigt immer nur, was zur Ansicht passt. `id` hält die Felder im Bereich und im Dialog auseinander. */
export class Mixer {
  readonly wish = readWish();
  private over; private stripes; private ground;
  private how = choice<'grenzen' | 'flaechen'>('Zeigen als', [['grenzen', 'Grenzen'], ['flaechen', 'Flächen']], this.wish.full ? 'flaechen' : 'grenzen', (v) => { this.wish.full = v === 'flaechen'; this.done(); });
  private folk = h('input', { type: 'checkbox', checked: this.wish.folk, onchange: () => { this.wish.folk = this.folk.checked; this.done(); } });
  private bounds = h('label', { class: 'check' }, this.folk, h('span', {}, 'Grenzen der Reiche zeigen'));
  readonly el: HTMLElement;
  /** `keep`: Die Wahl merken, sonst gilt sie nur hier */
  constructor(id: string, private change: () => void, private keep = true) {
    const w = this.wish;
    this.over = picker(`${id}-darueber`, 'Darüber legen', COVERS, w.over, (v) => { w.over = v; this.done(); });
    this.stripes = picker(`${id}-streifen`, 'Darüber legen', STRIPES, w.stripes, (v) => { w.stripes = v; this.done(); });
    this.ground = picker(id, 'Untergrund', GROUNDS, w.ground, (v) => { w.ground = v; this.done(); });
    this.el = h('div', { class: 'mixer' }, this.over.el, this.how.el, this.stripes.el, this.ground.el, this.bounds);
  }
  private done() {
    const { wish: w } = this;
    if (this.keep) { setting('darueber', w.over); setting('darueber-flaechen', w.full ? 'an' : 'aus'); setting('streifen', w.stripes); setting('reichsgrenzen', w.folk ? 'an' : 'aus'); setting('untergrund', w.ground); }
    this.change();
  }
  /** `on`: Es gibt Reiche, die man zeigen kann */
  show(l: Layer, on: boolean) {
    const { wish: w } = this, land = !isStory(l), only = isTinted(l);
    this.over.el.hidden = !land; this.how.el.hidden = !land || w.over === 'nichts' || only;
    this.stripes.el.hidden = !takesStripes(l); this.ground.el.hidden = !takesGround(l); this.bounds.hidden = !takesBounds(l, w);
    this.el.hidden = !on || [...this.el.children].every((e) => (e as HTMLElement).hidden);
  }
  /** Taste O: legt der Reihe nach etwas anderes über die Ansicht. Liefert, was nun gilt. */
  flip(l: Layer): string {
    const { wish: w } = this;
    let text: string;
    if (!isStory(l)) { this.over.input.value = w.over = after(COVERS, w.over); text = `Darüber: ${nameIn(COVERS, w.over)}`; }
    else if (takesStripes(l)) { this.stripes.input.value = w.stripes = after(STRIPES, w.stripes); text = `Darüber: ${nameIn(STRIPES, w.stripes)}`; }
    else { this.folk.checked = w.folk = !w.folk; text = `Grenzen der Reiche: ${w.folk ? 'An' : 'Aus'}`; }
    this.done();
    return text;
  }
}
