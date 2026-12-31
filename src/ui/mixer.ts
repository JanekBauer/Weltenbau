/** Bedienung zu `blend.ts`: legt Reiche über das Land oder Land unter die Reiche. */
import { setting } from '../app/storage';
import { takesBounds, takesGround, type Ground, type Over, type Wish } from './blend';
import { choice } from './dialogs';
import { h } from './dom';
import { LAYERS, isStory, isTinted, type Layer } from './layers';

const OVERS: [Over, string][] = [['aus', 'Aus'], ['grenzen', 'Grenzen'], ['flaechen', 'Flächen']];
const GROUNDS: [Ground, string][] = [['schlicht', 'Schlicht'], ...LAYERS.filter(([k]) => !isTinted(k)).map(([k, n]): [Ground, string] => [k, n])];
const known = <T extends string>(list: [T, string][], v: string | null, or: T): T => (list.some(([k]) => k === v) ? v as T : or);
const readWish = (): Wish => ({ over: known(OVERS, setting('reiche-darueber'), 'grenzen'), folk: setting('reichsgrenzen') === 'an', ground: known(GROUNDS, setting('untergrund'), 'schlicht') });

/** Zeigt immer nur, was zur Ansicht passt. `id` hält die Felder im Bereich und im Dialog auseinander. */
export class Mixer {
  readonly wish = readWish();
  private over = choice<Over>('Reiche darüber', OVERS, this.wish.over, (v) => { this.wish.over = v; this.done(); });
  private folk = h('input', { type: 'checkbox', checked: this.wish.folk, onchange: () => { this.wish.folk = this.folk.checked; this.done(); } });
  private bounds = h('label', { class: 'check' }, this.folk, h('span', {}, 'Grenzen der Reiche zeigen'));
  private ground: HTMLSelectElement;
  private under: HTMLElement;
  readonly el: HTMLElement;
  /** `keep`: Die Wahl merken, sonst gilt sie nur hier */
  constructor(id: string, private change: () => void, private keep = true) {
    this.ground = h('select', { id, onchange: () => { this.wish.ground = this.ground.value as Ground; this.ground.blur(); this.done(); } }, ...GROUNDS.map(([k, n]) => h('option', { value: k }, n)));
    this.ground.value = this.wish.ground;
    this.under = h('div', { class: 'field' }, h('label', { for: id }, 'Untergrund'), this.ground);
    this.el = h('div', { class: 'mixer' }, this.over.el, this.under, this.bounds);
  }
  private done() {
    const { wish: w } = this;
    if (this.keep) { setting('reiche-darueber', w.over); setting('reichsgrenzen', w.folk ? 'an' : 'aus'); setting('untergrund', w.ground); }
    this.change();
  }
  /** `on`: Es gibt Reiche, die man zeigen kann */
  show(l: Layer, on: boolean) {
    this.over.el.hidden = isStory(l); this.under.hidden = !takesGround(l); this.bounds.hidden = !takesBounds(l);
    // Über Ansichten mit eigener Flächenfarbe gehen nur Grenzen
    const only = isTinted(l);
    this.over.el.querySelector<HTMLInputElement>('input[value=flaechen]')!.disabled = only;
    this.over.set(only && this.wish.over === 'flaechen' ? 'grenzen' : this.wish.over);
    this.el.hidden = !on || (this.over.el.hidden && this.under.hidden && this.bounds.hidden);
  }
  /** Taste O: das, was in dieser Ansicht zu mischen ist, ein und aus. Liefert, was nun gilt. */
  flip(l: Layer): string {
    const { wish: w } = this;
    let text: string;
    if (isTinted(l)) { this.over.set(w.over = w.over === 'aus' ? 'grenzen' : 'aus'); text = `Reiche darüber: ${w.over === 'aus' ? 'Aus' : 'Grenzen'}`; }
    else if (!isStory(l)) { this.over.set(w.over = OVERS[(OVERS.findIndex(([k]) => k === w.over) + 1) % OVERS.length][0]); text = `Reiche darüber: ${OVERS.find(([k]) => k === w.over)![1]}`; }
    else if (takesBounds(l)) { this.folk.checked = w.folk = !w.folk; text = `Grenzen der Reiche: ${w.folk ? 'An' : 'Aus'}`; }
    else { const i = (GROUNDS.findIndex(([k]) => k === w.ground) + 1) % GROUNDS.length; this.ground.value = w.ground = GROUNDS[i][0]; text = `Untergrund: ${GROUNDS[i][1]}`; }
    this.done();
    return text;
  }
}
