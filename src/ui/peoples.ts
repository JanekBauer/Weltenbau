import type { Session } from '../app/session';
import { defaultStart, type Start } from '../core/history/history';
import { MAGIC, magicOf } from '../core/history/lore';
import type { Race } from '../core/history/peoples';
import { choice, dialog, slider } from './dialogs';
import { h } from './dom';

const HOMES: [string, number[]][] = [
  ['Überall', [0, 0, 0.7, 0.8, 0.8, 0.5, 0.8, 0.9, 1, 1, 0.8, 0.4, 0, 0.5, 0.6, 1]], ['Wälder', [0, 0, 1.2, 1.2, 0.5, 0.1, 0.4, 0.9, 1.4, 1.4, 1.2, 0.3, 0, 0.3, 0.6, 0.7]],
  ['Gebirge', [0, 0, 0.1, 0.3, 0.3, 0.4, 0.6, 0.6, 0.7, 0.9, 1.1, 0.8, 0.1, 2.6, 0.1, 0.7]], ['Steppe und Savanne', [0, 0, 0.4, 0.8, 1.4, 1, 1.5, 0.7, 0.6, 0.5, 0.4, 0.5, 0, 0.6, 0.5, 1.1]],
  ['Wüste', [0, 0, 0.1, 0.4, 1, 5, 1.2, 0.8, 0.3, 0.2, 0.1, 0, 0, 0.5, 0.1, 0.5]], ['Kälte', [0, 0, 0, 0, 0.1, 0.1, 0.6, 0.3, 0.7, 1, 1.5, 4, 0.5, 1, 0.3, 0.7]], ['Sümpfe und Dschungel', [0, 0, 1.4, 1.1, 0.8, 0.2, 0.3, 0.5, 0.5, 0.4, 0.3, 0.1, 0, 0.1, 2, 0.6]],
];

/** Rassen auswählen, benennen und ihre Eigenarten einstellen, vor dem Beginn oder mitten in der Geschichte. */
export function peoplesDialog(s: Session, begin: (o: Start) => void) {
  // `cultures` 0 heißt: Das Land bleibt leer, die Völker werden von Hand angesiedelt
  const A = s.age, o: Start = defaultStart(s.world.cells);
  if (A) o.races = structuredClone(A.races);
  const byHand = !!s.world.self;
  const strata = A ? [...A.strata] : [];
  const list = h('div', { class: 'races' });
  const row = (r: Race) => {
    const on = h('input', { type: 'checkbox', checked: r.on, disabled: !!A, 'aria-label': `${r.name} dabei`, onchange: () => { r.on = on.checked; } });
    const percent = (label: string, key: 'growth' | 'war' | 'craft' | 'trade') => slider(label, { min: 30, max: 200, step: 5, value: Math.round(r[key] * 100), text: (v) => `${v} %`, input: (v) => { r[key] = v / 100; } }).el;
    const home = h('select', { 'aria-label': 'Heimat', onchange: () => { const k = HOMES[+home.value - 1]; if (k) r.likes = [...k[1]]; } }, h('option', { value: 0 }, 'wie bisher'), ...HOMES.map(([n], i) => h('option', { value: i + 1 }, n)));
    const color = h('input', { type: 'color', value: r.color, 'aria-label': `Farbe von ${r.name}`, onchange: () => { r.color = color.value; } });
    const name = h('input', { type: 'text', value: r.name, maxlength: 24, 'aria-label': 'Name der Rasse', autocomplete: 'off', onchange: () => { r.name = name.value.trim() || r.name; } });
    return h('details', { class: 'race' }, h('summary', {}, on, h('i', { class: 'dot', style: `background:${r.color}` }), r.name),
      h('div', { class: 'row' }, name, color), percent('Vermehrung', 'growth'), percent('Kampfkraft', 'war'), percent('Handwerk', 'craft'), percent('Handelsgeist', 'trade'), h('label', { class: 'field' }, 'Lebt gern in', home));
  };
  const fill = () => list.replaceChildren(...o.races.map(row));
  fill();
  const add = h('button', { type: 'button', class: 'toggle', onclick: () => {
    if (o.races.length >= 12) return;
    o.races.push({ id: o.races.length, name: `Eigene Rasse ${o.races.length - 5}`, color: '#7f8c3b', growth: 1, war: 1, craft: 1, trade: 1, life: 70, likes: [...HOMES[0][1]], tongues: [o.races.length % 8], on: true });
    fill(); (list.lastElementChild as HTMLDetailsElement).open = true; list.lastElementChild!.scrollIntoView({ block: 'nearest' });
  } }, 'Eigene Rasse hinzufügen');
  const cultures = slider('Zahl der Völker', { min: 2, max: 24, value: o.cultures, text: String, input: (v) => { o.cultures = v; } });
  const homes = choice<'selbst' | 'hand'>('Wo leben die Völker am Anfang?', [['selbst', 'Verteile sie für mich'], ['hand', 'Ich setze sie selbst']], byHand ? 'hand' : 'selbst', () => showWhen());
  // Wie bei einer fertigen Karte: Die Welt hat im gewählten Jahr schon eine Vorgeschichte
  const year = h('input', { type: 'number', id: 'vk-jahr', min: 50, max: 5000, step: 1, value: 1000, inputmode: 'numeric', autocomplete: 'off' });
  const when = choice<'fertig' | 'anfang'>('Wo soll es losgehen?', [['fertig', 'In einem festen Jahr'], ['anfang', 'Ganz am Anfang']], byHand ? 'anfang' : 'fertig', () => showWhen());
  const yearRow = h('div', { class: 'field' }, h('label', { for: 'vk-jahr' }, 'Ausgangspunkt, Jahr'), year), whenHint = h('p', { class: 'hint' });
  const showWhen = () => {
    const own = homes.value === 'hand', still = own && byHand, ready = when.value === 'fertig' && !still;
    if (!A) go.textContent = own ? 'Völker setzen' : 'Geschichte beginnen';
    cultures.el.hidden = own; when.el.hidden = still;
    yearRow.hidden = !ready; year.disabled = !ready;
    whenHint.textContent = own && !still ? `Du setzt zuerst alle Völker auf die leere Karte. ${ready ? 'Danach läuft die Zeit bis zu diesem Jahr und hält dort an.' : 'Danach siehst du zu, wie sie sich ausbreiten.'}` : ready ? `Reiche, Städte und Völker sind dann schon da, samt ihrer Vorgeschichte.${byHand ? ' Ab diesem Jahr rückt die Zeit nur auf Knopfdruck weiter.' : ' In diesem Jahr hält die Zeit an, und von dort geht alles weiter.'}` : still ? 'Du setzt die Völker selbst auf die leere Karte. Danach rückt die Zeit ab dem Jahr 1 auf Knopfdruck weiter.' : 'Du siehst zu, wie die ersten Völker sich ausbreiten.';
  };
  const cities = slider('Städte höchstens', { min: 40, max: 400, step: 20, value: o.cities, text: String, input: (v) => { o.cities = v; } });
  let magic = A ? magicOf(A) : o.magic ?? 1;
  const spell = choice('Magie', MAGIC.map((n, i): [string, string] => [String(i), n]), String(magic), (v) => { magic = +v; });
  const names = h('details', {}, h('summary', {}, 'Schichten umbenennen'), ...strata.map((n, i) => { const f = h('input', { type: 'text', value: n, maxlength: 24, 'aria-label': `Schicht ${i + 1}`, autocomplete: 'off', onchange: () => { strata[i] = f.value.trim() || n; } }); return h('div', { class: 'row' }, f); }));
  // Namen und Farben der Völker und Glauben
  const folk = A ? A.cultures.map((k) => ({ name: k.name, color: k.color })) : [], creed = A ? A.faiths.map((f) => ({ name: f.name, color: f.color })) : [];
  const rows = (title: string, all: { name: string; color: string }[]) => h('details', {}, h('summary', {}, title), ...all.map((x) => {
    const f = h('input', { type: 'text', value: x.name, maxlength: 30, 'aria-label': x.name, autocomplete: 'off', onchange: () => { x.name = f.value.trim() || x.name; } }), c = h('input', { type: 'color', value: x.color, 'aria-label': `Farbe von ${x.name}`, onchange: () => { x.color = c.value; } });
    return h('div', { class: 'row' }, f, c);
  }));
  const go = h('button', { type: 'submit', class: 'primary' }, A ? 'Übernehmen' : 'Geschichte beginnen');
  const form = h('form', { method: 'dialog' }, h('p', { class: 'hint' }, A ? 'Änderungen gelten ab dem gezeigten Jahr.' : 'Jede Rasse kann mehrere Völker mit eigener Sprache stellen. Du kannst alles auch später noch ändern.'), ...(A ? [] : [homes.el, when.el, yearRow, whenHint]), list, ...(A ? [rows('Völker umbenennen', folk), rows('Glauben umbenennen', creed), names, spell.el] : [add, cultures.el, cities.el, spell.el]),
    h('footer', {}, go, ...(A ? [h('button', { type: 'button', class: 'link', onclick: () => { d.close(); s.story && begin({ ...defaultStart(s.world.cells), magic, ...(byHand ? { cultures: 0 } : {}), races: o.races.map((r) => ({ ...r })) }); } }, 'Geschichte ganz neu beginnen')] : [])));
  showWhen();
  const d = dialog(A ? 'Völker ändern' : 'Völker erschaffen', form);
  form.addEventListener('submit', (e) => {
    e.preventDefault(); d.close();
    if (!A && homes.value === 'hand') o.cultures = 0;
    if (!A && when.value === 'fertig' && !(byHand && !o.cultures)) o.origin = Math.min(5000, Math.max(50, Math.round(+year.value) || 1000));
    if (A) s.editStory((B) => { B.races = o.races; B.magic = magic; B.strata = strata; B.cultures.forEach((k, i) => Object.assign(k, folk[i])); B.faiths.forEach((f, i) => Object.assign(f, creed[i])); });
    else if (o.races.some((r) => r.on)) begin({ ...o, magic });
  });
}
