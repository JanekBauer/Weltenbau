import { ROLEPLAY } from '../core/features';
import { makeName, mulberry32 } from '../core/random';
import { everything, type Power } from '../core/powers';
import type { Template } from '../core/template';
import { templateSection } from './template';
import type { ClimateParams, Layout, Params } from '../core/world';
import { LAYOUT_TEXTS, MODELS, platesText, type Model } from './earthtexts';
import { h, icon } from './dom';
import { previewBox } from './preview';

export interface NewWorld { name: string; seed: string; cells: number; params: Params; /** Handbetrieb, sonst läuft die Zeit von selbst */ self?: Power[]; /** Eigenes Bild als Vorlage */ template?: Template; /** Klima und Meeresspiegel, mit denen sie beginnt */ begin?: Begin }
export interface Begin { climate?: ClimateParams; sea?: number }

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
  return { el, set(v: T) { el.querySelector<HTMLInputElement>(`input[value="${v}"]`)!.checked = true; }, get value() { return el.querySelector<HTMLInputElement>('input:checked')!.value as T; } };
}

export function newWorldDialog(start: NewWorld, done: (n: NewWorld) => void) {
  const name = h('input', { type: 'text', id: 'nw-name', maxlength: 40, value: start.name, autocomplete: 'off' });
  const seed = h('input', { type: 'text', id: 'nw-seed', maxlength: 40, value: start.seed, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const dice = (target: HTMLInputElement, roll: () => string, text: string) =>
    h('button', { type: 'button', class: 'icon', 'aria-label': text, title: text, onclick: () => { target.value = roll(); show(); } }, icon('wuerfel'));
  const p = start.params;
  const how = choice<'auto' | 'hand'>('Wie soll sie entstehen?', [['auto', 'Von selbst'], ['hand', 'Von Hand']], start.self ? 'hand' : 'auto', () => { if (layout.value === 'vorlage') { show(); return; } if (how.value === 'hand') layout.set('leer'); else if (layout.value === 'leer') layout.set('pangaea'); show(); });
  const layout = choice<Layout>('Verteilung des Landes', [['pangaea', 'Urkontinent'], ['erde', 'Kontinente'], ['inseln', 'Inselwelt'], ['leer', 'Nur Ozean'], ['vorlage', 'Eigenes Bild']], p.layout === 'vorlage' ? 'pangaea' : p.layout, () => show());
  layout.el.classList.add('many');
  const own = templateSection(() => show()), start1 = h('button', { type: 'submit', class: 'primary' }, 'Welt entstehen lassen');
  const land = slider('Anteil der Kontinente', { min: 10, max: 70, value: Math.round(p.land * 100), text: (v) => `${v} %`, change: () => show() });
  const platesHint = h('p', { class: 'hint' }, platesText(p.plates)), layoutHint = h('p', { class: 'hint' });
  const plates = slider('Zahl der Platten', { min: 4, max: 30, value: p.plates, text: String, input: (v) => { platesHint.textContent = platesText(v); }, change: () => show() });
  const mountains = slider('Höhe der Gebirge', { min: 40, max: 180, step: 10, value: p.mountains * 100, text: (v) => (v === 100 ? 'wie auf der Erde' : `${v} %`), change: () => show() });
  const pre = slider('Vorgeschichte', { min: 0, max: 800, step: 50, value: p.prehistory, text: (v) => (v ? `${v} Mio. Jahre` : 'keine'), change: () => show() });
  const warm = slider('Wärme', { min: -12, max: 12, value: 0, text: (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} °C` : 'wie auf der Erde'), change: () => show() });
  const wet = slider('Regen', { min: 40, max: 200, step: 10, value: 100, text: (v) => (v === 100 ? 'wie auf der Erde' : `${v} %`), change: () => show() });
  const sea = slider('Meeresspiegel', { min: -400, max: 400, step: 10, value: 0, text: (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} m` : 'normal'), change: () => show() });
  const mini = previewBox(() => { seed.value = randomSeed(); show(); });
  seed.addEventListener('change', () => show());
  const preHint = h('p', { class: 'hint' }, 'So lange sind die Platten schon gewandert, bevor du die Welt übernimmst. Der Urkontinent zerbricht in den ersten 150 Mio. Jahren. Auf der Zeitleiste kannst du dabei zusehen.'), handHint = h('p', { class: 'hint' });
  let model: Model | undefined;
  const modelHint = h('p', { class: 'hint' }, 'Ein Vorbild stellt die Regler darunter. Du kannst danach alles ändern.');
  const models = h('div', { class: 'groups', role: 'group', 'aria-label': 'Vorbild' }, ...MODELS.map((m) => h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => {
    model = model === m ? undefined : m;
    for (const b of models.children) b.setAttribute('aria-pressed', String(b.textContent === model?.name));
    modelHint.textContent = model?.text ?? 'Ohne Vorbild beginnt die Welt mit dem Klima der Erde. Die Regler bleiben, wie sie sind.';
    if (model) { const q = model.params; layout.set(q.layout); land.set(q.land * 100); plates.set(q.plates); mountains.set((q.mountains ?? 1) * 100); pre.set(q.prehistory); platesHint.textContent = platesText(q.plates); }
    warm.set(model?.climate?.warm ?? 0); wet.set((model?.climate?.wet ?? 1) * 100); sea.set(model?.sea ?? 0);
    show();
  } }, m.name)));
  const climate = (): ClimateParams => ({ warm: warm.value, wet: wet.value / 100 });
  const params = (): Params => { const empty = layout.value === 'leer'; return { layout: layout.value, land: empty ? 0 : land.value / 100, plates: plates.value, mountains: mountains.value / 100, prehistory: empty || layout.value === 'vorlage' ? 0 : pre.value }; };
  const cells = choice('Genauigkeit', [['40000', 'Schnell'], ['60000', 'Normal'], ['120000', 'Fein']], String(start.cells), () => show());
  const show = () => {
    const empty = layout.value === 'leer', hand = how.value === 'hand', image = layout.value === 'vorlage';
    for (const e of [land.el, pre.el, preHint, layoutHint]) e.hidden = empty || image;
    layoutHint.textContent = LAYOUT_TEXTS[layout.value];
    mountains.el.hidden = empty || (image && !(own.ready && own.rough));
    own.el.hidden = !image; start1.disabled = image && !own.ready;
    handHint.hidden = !hand && !empty;
    handHint.textContent = `${empty ? 'Die Welt beginnt als Ozean. Unter „Gelände“ malst du die Kontinente. ' : ''}${hand ? 'Die Zeit rückt nur auf Knopfdruck weiter.' : 'Danach läuft die Zeit von selbst weiter.'}`;
    mini.ask(empty || image ? null : { cells: +cells.value, seed: seed.value.trim(), params: params(), climate: climate(), sea: sea.value });
  };
  const form = h('form', { method: 'dialog', class: 'newworld' }, h('div', { class: 'stack' }, mini.el,
    h('div', { class: 'field' }, h('label', { for: 'nw-name' }, 'Name'), h('div', { class: 'row' }, name, dice(name, randomName, 'Namen würfeln'))),
    h('div', { class: 'field' }, h('span', {}, 'Vorbild'), models, modelHint)), h('div', { class: 'stack' }, how.el, layout.el, layoutHint, own.el, handHint, land.el, plates.el, platesHint, mountains.el, pre.el,
    preHint,
    h('details', {}, h('summary', {}, 'Klima und Meer'), warm.el, wet.el, sea.el, h('p', { class: 'hint' }, 'Beides kannst du später im Bereich Klima jederzeit ändern.')),
    h('details', {}, h('summary', {}, 'Startwert und Genauigkeit'),
      h('div', { class: 'field' }, h('label', { for: 'nw-seed' }, 'Startwert'), h('div', { class: 'row' }, seed, dice(seed, randomSeed, 'Startwert würfeln'))),
      h('p', { class: 'hint' }, 'Derselbe Startwert mit denselben Einstellungen ergibt wieder dieselbe Welt.'), cells.el)),
    h('footer', {}, start1));
  show();
  const d = dialog('Neue Welt', form); d.classList.add('worlds');
  d.addEventListener('close', () => mini.stop());
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const template = layout.value === 'vorlage' ? own.template() ?? undefined : undefined;
    if (layout.value === 'vorlage' && !template) return;
    d.close();
    done({
      name: name.value.trim() || randomName(), seed: seed.value.trim() || randomSeed(), cells: +cells.value,
      params: params(),
      template,
      begin: { climate: climate(), sea: sea.value },
      self: how.value === 'hand' ? everything() : undefined,
    });
  });
}

export function helpDialog() {
  const table = (rows: [string, string][]) => h('dl', { class: 'keys' }, ...rows.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]));
  dialog('Bedienung', h('div', { class: 'help' },
    h('h3', {}, 'Bereiche'), h('p', {}, 'Links wählst du, worum es geht. Der Bereich zeigt die Karte dazu und erklärt ihre Farben. Tippst du in der Legende auf einen Eintrag, hebt ihn die Karte hervor, noch ein Tipp zeigt wieder alles. Auch die Zeichen auf der Karte kannst du anklicken. Geändert wird erst, wenn du dort ein Werkzeug einschaltest. Mit „Fertig“ legst du es wieder weg.'), h('p', {}, 'Mit „Darüber legen“ siehst du zwei Karten auf einmal: im Bereich Land Reiche, Völker, Rassen oder Glauben über Höhen, Landschaft, Boden und Klima, im Bereich Reiche Streifen, wo ein anderes Volk lebt oder ein anderer Glaube gilt als bei den Herrschenden. „Untergrund“ lässt das Land durch die Farben scheinen.'),
    h('h3', {}, 'Finger'), table([['Ein Finger', 'schiebt die Welt, mit Pinsel malt er'], ['Zweimal tippen', 'fährt näher heran'], ['Zwei Finger', 'schieben und zoomen'], ['Mit zwei Fingern tippen', 'macht rückgängig'], ['Mit drei Fingern tippen', 'stellt wieder her'], ['Lange drücken', 'zeigt, was hier ist und warum']]),
    h('h3', {}, 'Stift'), table([['Stift', 'malt, fester drücken wirkt stärker'], ['Finger', 'schieben nur noch, sobald ein Stift benutzt wurde']]),
    h('h3', {}, 'Maus und Touchpad'), table([['Ziehen', 'schiebt die Welt, mit Pinsel malt es'], ['Rechte Taste oder Leertaste', 'schiebt auch, wenn ein Pinsel gewählt ist'], ['Mausrad', 'zoomt'], ['Zwei Finger auf dem Touchpad', 'schieben, Auf- und Zuziehen zoomt'], ['Rechtsklick', 'zeigt, was hier ist und warum']]),
    h('h3', {}, 'Von Hand'), h('p', {}, 'Neben dem Startknopf stellst du um, ob die Zeit von selbst läuft oder von Hand. Von Hand rückt sie nur weiter, wenn du es sagst: bei den Völkern Jahr für Jahr, bei der Erde um 5 Mio. Jahre. Bei jedem Schritt geschieht dasselbe wie sonst auch: Platten wandern, Wind und Wetter formen das Land, Reiche handeln. Dazwischen kannst du in Ruhe malen, setzen und entscheiden. Wie viele Jahre ein Schritt bei den Völkern hat, stellst du in der Seitenleiste ein.'),
    h('h3', {}, 'Herrscherhäuser'), h('p', {}, 'Tippe auf den Namen eines Herrschers, um seine Seite zu öffnen. Dort stehen Werte, Familie und Stammbaum, und du kannst jemanden verheiraten, krönen, umbenennen oder ein eigenes Haus gründen lassen. Im Stammbaum klappt der runde Knopf Kinder auf, der Name mit den Ringen führt zur Familie des Ehepartners.'),
    ...(ROLEPLAY ? [
      h('h3', {}, 'Herrscher spielen'), h('p', {}, 'Im Menü unter „Herrscher spielen“ oder auf der Seite einer Person schlüpfst du in eine Rolle. Du kannst auch eine eigene Figur mit eigenem Haus erschaffen. Danach zeigt das Porträt neben der Zeitleiste deine Seite: Dort stehen deine Taten, deine Ziele, dein Rat und deine Kriege.'),
      h('p', {}, 'Jeder Wurf ist ein zwanzigseitiger Würfel plus Zuschläge gegen eine Schwierigkeit. Die Zuschläge kommen aus den Werten deiner Figur und deinem Rat, und du siehst sie vor jedem Wurf. Misslingt etwas, kannst du mit Glück noch einmal würfeln. Jede Tat kostet Tatkraft, die jedes Jahr zurückkommt. Stirbt deine Figur, spielst du mit dem Erben weiter. Sorge also für Kinder.'),
      h('h3', {}, 'Aufsteigen'), h('p', {}, 'Du musst nicht auf einem Thron beginnen. Als Ritter ohne Land dienst du einem Hof, bis deine Gunst für eine eigene Stadt reicht. Dann bist du Baron, mit drei Städten oder einer ganzen Provinz Graf, später Herzog. Danach kannst du dich lossagen oder nach dem Thron greifen.'),
      h('h3', {}, 'Verwalten'), h('p', {}, 'Auf deiner Seite öffnet „Verwaltung“ alles, was dir gehört: Steuern für jeden Stand, Zölle und Kredite, Vögte und Erlasse für einzelne Städte, 38 Arten von Gebäuden, Vorräte und Ausfuhrverbote, zwölf Bereiche mit Gesetzen und deine Lehnsleute. Jeder Stand hat dazu eine Meinung. Unter „Worauf es ankommt“ steht immer, was gerade am meisten drängt. Wem das zu viel ist, der überlässt dem Baumeister das Bauen und lässt alles andere, wie es ist.'),
    ] : []),
    h('h3', {}, 'Tastatur'), table([['1, 2 und 3', 'Karte, Globus und Relief'], ['Q und W, Bild auf und ab', 'Relief drehen und kippen'], ['Z', 'wechselt zwischen Erde und Völkern'], ['G, N, B, T, P', 'Erde: Gelände, Natur, Schätze, Klima und Platten'], ['A, O, H, S, X, J, U', 'Erde: Land, Ozean, Heben, Senken, Glätten, Landschaft malen und Bodenschatz setzen'], ['R, B, T, N, S, I', 'Völker: Reiche, Völker, Städte, Land, Schicksal und Reise'], ['A, P, H, J, G, U', 'Völker: Reich malen, Provinz malen, Volk setzen, Volk malen, Stadt gründen und Ereignis auslösen'], ['O', 'Völker: der Reihe nach Reiche, Völker, Rassen und Glauben über die Karte legen'], ['V', 'Werkzeug weglegen und nur ansehen'], ...(ROLEPLAY ? [['C', 'Herrscher spielen und deine Seite'], ['M', 'Verwaltung deines Landes']] as [string, string][] : []), ['F', 'Suchen'], ['E', 'Feld des Bereichs öffnen und schließen'], ['D', 'Diagramme'], ['Pfeiltasten, + und −', 'schieben und zoomen'], ['K und L', 'Pinsel kleiner und größer'], ['Enter', 'Zeit laufen lassen und anhalten, von Hand einen Schritt weiter'], ['Strg Z und Strg Y', 'rückgängig und wiederherstellen']])));
}
