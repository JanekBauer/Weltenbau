import { makeName, mulberry32 } from '../core/random';
import type { Layout, Params } from '../core/world';
import { h, icon } from './dom';

export interface NewWorld { name: string; seed: string; cells: number; params: Params }

const SEED_LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
export const randomSeed = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => SEED_LETTERS[b % SEED_LETTERS.length]).join('');
export const randomName = () => makeName(mulberry32(crypto.getRandomValues(new Uint32Array(1))[0]));
export const defaults = (small: boolean): NewWorld => ({
  name: randomName(), seed: randomSeed(), cells: small ? 40_000 : 60_000,
  params: { layout: 'pangaea', land: 0.32, plates: 14, mountains: 1, prehistory: 200 },
});

export function dialog(title: string, ...body: Node[]): HTMLDialogElement {
  const close = h('button', { type: 'button', class: 'icon', 'aria-label': 'Schließen' }, icon('zu'));
  const d = h('dialog', { 'aria-label': title }, h('header', {}, h('h2', {}, title), close), ...body);
  close.addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}

let nextId = 0;
export function slider(label: string, o: { min: number; max: number; step?: number; value: number; text: (v: number) => string; input?: (v: number) => void; change?: (v: number) => void }) {
  const id = 'r' + nextId++, out = h('output', { for: id }, o.text(o.value));
  const input = h('input', { type: 'range', id, min: o.min, max: o.max, step: o.step ?? 1, value: o.value });
  const show = () => { out.textContent = o.text(+input.value); input.setAttribute('aria-valuetext', o.text(+input.value)); };
  input.addEventListener('input', () => { show(); o.input?.(+input.value); });
  input.addEventListener('change', () => o.change?.(+input.value));
  show();
  return {
    el: h('div', { class: 'slider' }, h('label', { for: id }, label), out, input), input,
    get value() { return +input.value; },
    set(v: number) { input.value = String(v); show(); },
  };
}

export function choice<T extends string>(label: string, options: [T, string][], value: T, change?: (v: T) => void) {
  const name = 'c' + nextId++;
  if (!options.some(([v]) => v === value)) value = options[Math.floor(options.length / 2)][0];
  const el = h('fieldset', { class: 'choice' }, h('legend', {}, label),
    h('div', { class: 'segments' }, ...options.map(([v, text]) =>
      h('label', {}, h('input', { type: 'radio', name, value: v, checked: v === value, onchange: () => change?.(v) }), h('span', {}, text)))));
  return { el, get value() { return el.querySelector<HTMLInputElement>('input:checked')!.value as T; } };
}

export function newWorldDialog(start: NewWorld, done: (n: NewWorld) => void) {
  const name = h('input', { type: 'text', id: 'nw-name', maxlength: 40, value: start.name, autocomplete: 'off' });
  const seed = h('input', { type: 'text', id: 'nw-seed', maxlength: 40, value: start.seed, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const dice = (target: HTMLInputElement, roll: () => string, text: string) =>
    h('button', { type: 'button', class: 'icon', 'aria-label': text, title: text, onclick: () => { target.value = roll(); } }, icon('wuerfel'));
  const p = start.params;
  const layout = choice<Layout>('Verteilung des Landes', [['pangaea', 'Urkontinent'], ['erde', 'Kontinente'], ['inseln', 'Inselwelt']], p.layout);
  const land = slider('Anteil der Kontinente', { min: 10, max: 70, value: Math.round(p.land * 100), text: (v) => `${v} %` });
  const plates = slider('Zahl der Platten', { min: 4, max: 30, value: p.plates, text: String });
  const mountains = slider('Höhe der Gebirge', { min: 40, max: 180, step: 10, value: p.mountains * 100, text: (v) => (v === 100 ? 'wie auf der Erde' : `${v} %`) });
  const pre = slider('Vorgeschichte', { min: 0, max: 800, step: 50, value: p.prehistory, text: (v) => (v ? `${v} Mio. Jahre` : 'keine') });
  const cells = choice('Genauigkeit', [['40000', 'Schnell'], ['60000', 'Normal'], ['120000', 'Fein']], String(start.cells));
  const form = h('form', { method: 'dialog' },
    h('div', { class: 'field' }, h('label', { for: 'nw-name' }, 'Name'), h('div', { class: 'row' }, name, dice(name, randomName, 'Namen würfeln'))),
    layout.el, land.el, plates.el, mountains.el, pre.el,
    h('p', { class: 'hint' }, 'So lange sind die Platten schon gewandert, bevor du die Welt übernimmst. Der Urkontinent zerbricht in den ersten 150 Mio. Jahren. Auf der Zeitleiste kannst du dabei zusehen.'),
    h('details', {}, h('summary', {}, 'Startwert und Genauigkeit'),
      h('div', { class: 'field' }, h('label', { for: 'nw-seed' }, 'Startwert'), h('div', { class: 'row' }, seed, dice(seed, randomSeed, 'Startwert würfeln'))),
      h('p', { class: 'hint' }, 'Derselbe Startwert mit denselben Einstellungen ergibt wieder dieselbe Welt.'), cells.el),
    h('footer', {}, h('button', { type: 'submit', class: 'primary' }, 'Welt entstehen lassen')));
  const d = dialog('Neue Welt', form);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    d.close();
    done({
      name: name.value.trim() || randomName(), seed: seed.value.trim() || randomSeed(), cells: +cells.value,
      params: { layout: layout.value, land: land.value / 100, plates: plates.value, mountains: mountains.value / 100, prehistory: pre.value },
    });
  });
}

export function helpDialog() {
  const table = (rows: [string, string][]) => h('dl', { class: 'keys' }, ...rows.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]));
  dialog('Bedienung', h('div', { class: 'help' },
    h('h3', {}, 'Finger'), table([['Ein Finger', 'schiebt die Welt, mit Pinsel malt er'], ['Zweimal tippen', 'fährt näher heran'], ['Zwei Finger', 'schieben und zoomen'], ['Mit zwei Fingern tippen', 'macht rückgängig'], ['Mit drei Fingern tippen', 'stellt wieder her'], ['Lange drücken', 'zeigt, was hier ist und warum']]),
    h('h3', {}, 'Stift'), table([['Stift', 'malt, fester drücken wirkt stärker'], ['Finger', 'schieben nur noch, sobald ein Stift benutzt wurde']]),
    h('h3', {}, 'Maus und Touchpad'), table([['Ziehen', 'schiebt die Welt, mit Pinsel malt es'], ['Rechte Taste oder Leertaste', 'schiebt auch, wenn ein Pinsel gewählt ist'], ['Mausrad', 'zoomt'], ['Zwei Finger auf dem Touchpad', 'schieben, Auf- und Zuziehen zoomt'], ['Rechtsklick', 'zeigt, was hier ist und warum']]),
    h('h3', {}, 'Tastatur'), table([['1, 2 und 3', 'Karte, Globus und Relief'], ['Q und W, Bild auf und ab', 'Relief drehen und kippen'], ['Z', 'wechselt zwischen Erde und Völkern'], ['V, H, S, G, N, P', 'Werkzeuge der Erde'], ['V, R, B, T, S, I', 'Ansehen, Reiche, Völker, Städte, Schicksal und Reise'], ['F', 'Suchen'], ['E und D', 'Ebenen und Diagramme'], ['Pfeiltasten, + und −', 'schieben und zoomen'], ['K und L', 'Pinsel kleiner und größer'], ['Enter', 'Zeit laufen lassen und anhalten'], ['Strg Z und Strg Y', 'rückgängig und wiederherstellen']])));
}
