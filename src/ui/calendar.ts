/** Der Kalender der Welt: ansehen, ändern, würfeln. */
import type { Session } from '../app/session';
import { MAX, dayAt, dayName, dayOf, eraOf, makeCalendar, readCalendar, weekday, yearDays, type Calendar } from '../core/calendar';
import { landName } from '../core/history/peoples';
import { alive, type Happening } from '../core/history/types';
import { cycle, moonEvent, moonsOf } from '../core/moons';
import { mulberry32 } from '../core/random';
import { calendarLike } from './calendartexts';
import { dialog } from './dialogs';
import { h, icon, nf } from './dom';
import { plain } from './storytext';

/** Tag eines Ereignisses, leer ohne Kalender */
export function when(s: Session, e: Happening): string { const c = s.world.calendar; return c && s.story ? dayName(c, dayOf(c, s.story.log, e)) : ''; }
/** „Zeitalter der Könige, Jahr 112“ oder leer */
export function eraText(s: Session, year: number): string { const e = eraOf(s.world.calendar, year); return e ? `${e.name}, Jahr ${e.year}` : ''; }

const dice = () => mulberry32(crypto.getRandomValues(new Uint32Array(1))[0]);
export function calendarDialog(s: Session, story: boolean, said: (t: string) => void) {
  const A = story ? s.age : undefined, free = s.busy === 'nein', had = !!s.world.calendar;
  let C: Calendar = structuredClone(s.world.calendar) ?? makeCalendar(dice()), shown = 0;
  const last = Math.max(1, A?.year ?? 1);
  let year = last;
  const view = h('div', { class: 'calview' }), body = h('div', { class: 'stack' }), num = (value: number, min: number, max: number, label: string, on: (v: number) => void) => {
    const x = h('input', { type: 'number', min, max, value, inputmode: 'numeric', 'aria-label': label, disabled: !free, onchange: () => { const v = Math.min(max, Math.max(min, Math.round(+x.value) || min)); x.value = String(v); on(v); month(); } }); return x;
  };
  const word = (value: string, label: string, on: (v: string) => void) => { const x = h('input', { type: 'text', maxlength: MAX.text, value, 'aria-label': label, autocomplete: 'off', disabled: !free, onchange: () => { on(x.value.trim()); month(); } }); return x; };
  const drop = (label: string, on: () => void) => h('button', { type: 'button', class: 'icon', 'aria-label': label, title: label, disabled: !free, onclick: () => { on(); draw(); } }, icon('zu'));
  const more = (text: string, full: boolean, on: () => void, sel: string) => h('button', { type: 'button', class: 'toggle', disabled: !free || full, onclick: () => { on(); draw(); const l = body.querySelectorAll<HTMLInputElement>(sel); l[l.length - 1]?.select(); } }, text);

  /** Ein Monat als Blatt, mit Wochentagen, Festen und dem, was in diesem Jahr geschah */
  function month() {
    shown = Math.min(shown, C.months.length - 1);
    const m = C.months[shown], start = C.months.slice(0, shown).reduce((a, x) => a + x.days, 0), n = C.week.length || 7, lead = C.week.length ? weekday(C, year, start) : 0, step = (d: number) => { shown += d; if (shown < 0) { if (year > 1) { year--; shown = C.months.length - 1; } else shown = 0; } else if (shown >= C.months.length) { if (year < last) { year++; shown = 0; } else shown--; } month(); }, atStart = year <= 1 && shown === 0, atEnd = year >= last && shown === C.months.length - 1;
    const pick = h('input', { type: 'number', min: 1, max: last, value: year, inputmode: 'numeric', 'aria-label': 'Jahr im Kalender', onchange: () => { year = Math.min(last, Math.max(1, Math.round(+pick.value) || 1)); month(); } });
    const feast = new Map<number, string>(), deeds = new Map<number, string[]>();
    for (const f of C.feasts) if (f.month === shown) feast.set(f.day, [feast.get(f.day), f.name].filter(Boolean).join(', '));
    if (A && s.story) for (const e of s.story.log) if (e.year === year) { const d = dayOf(C, s.story.log, e); if (d.month === shown) deeds.set(d.day, [...(deeds.get(d.day) ?? []), plain(A, e.text)]); }
    // Voll- und Neumonde, im Blatt nur die des ersten Mondes, sonst wird es unlesbar
    const long = yearDays(C), first = (year - 1) * long + start, moons = moonsOf(s.world), phases = moons.map((x, i) => ({ x, days: Array.from({ length: m.days }, (_, d) => moonEvent(x, i, first + d, long)) })), at = (days: number[], k: number) => days.flatMap((v, d) => (v === k ? [`${d + 1}.`] : [])).join(', ');
    const moonlight = phases.filter(({ x }) => cycle(x, long) >= 8).map(({ x, days }) => [x.name, at(days, 1) && `Vollmond am ${at(days, 1)}`, at(days, 0) && `Neumond am ${at(days, 0)}`].filter(Boolean)).filter((x) => x.length > 1).map(([n, ...x]) => `${n}: ${x.join(', ')}`), face = (d: number) => ['neumond', 'vollmond'][phases[0]?.days[d] ?? -1] ?? '';
    const era = eraOf(C, year), notes = [...new Set([...feast.keys(), ...deeds.keys()])].sort((a, b) => a - b);
    view.replaceChildren(
      h('div', { class: 'between' }, h('button', { type: 'button', class: 'icon', 'aria-label': 'Voriger Monat', disabled: atStart, onclick: () => step(-1) }, icon('zurueckblatt')), h('div', { class: 'calhead', 'aria-live': 'polite' }, h('h3', {}, `${m.name || 'Ohne Namen'} im Jahr ${year}`), h('p', { class: 'hint' }, era ? `${era.name}, Jahr ${era.year}` : `${shown + 1}. Monat von ${C.months.length}`)), h('button', { type: 'button', class: 'icon', 'aria-label': 'Nächster Monat', disabled: atEnd, onclick: () => step(1) }, icon('vorblatt'))),
      h('div', { class: 'calgrid', style: `grid-template-columns:repeat(${n},minmax(0,1fr))` }, ...C.week.map((w) => h('b', { title: w }, w.slice(0, n > 8 ? 2 : 3))), ...Array.from({ length: lead }, () => h('span', { class: 'none' })),
        ...Array.from({ length: m.days }, (_, i) => h('span', { class: `${feast.has(i + 1) ? 'feast' : ''}${deeds.has(i + 1) ? ' taten' : ''} ${face(i)}`, title: feast.get(i + 1) ?? '' }, String(i + 1)))),
      ...(moonlight.length ? [h('p', { class: 'hint' }, moonlight.join(' '))] : []),
      h('ul', { class: 'caldays' }, ...notes.flatMap((d) => [...(feast.has(d) ? [h('li', { class: 'feast' }, h('b', {}, `${d}.`), h('span', {}, feast.get(d)!))] : []), ...(deeds.get(d) ?? []).map((t) => h('li', {}, h('b', {}, `${d}.`), h('span', {}, t)))])),
      ...(last > 1 ? [h('label', { class: 'calyear' }, 'Zum Jahr', pick)] : []), h('p', { class: 'hint' }, calendarLike(C)));
  }
  function draw() {
    // Beim Neuzeichnen bleibt aufgeklappt, was offen war
    const was = [...body.querySelectorAll('details')].map((x) => x.open);
    const row = (...x: (HTMLElement | false)[]) => h('div', { class: 'row calrow' }, ...x);
    const folks = A ? A.cultures.filter((k) => A.cities.some((c) => alive(c) && c.culture === k.id)) : [], voice = h('select', { id: 'kl-sprache' }, h('option', { value: -1 }, 'sprechende Namen'), ...folks.map((k) => h('option', { value: k.id }, `Sprache der ${k.name}`)));
    const roll = () => { const r = dice(), k = A?.cultures[+voice.value], keep = voice.value, new_ = makeCalendar(r, k && (() => landName(r, k.speech))); C = { ...new_, eras: C.eras }; draw(); body.querySelector<HTMLSelectElement>('#kl-sprache')!.value = keep; };
    body.replaceChildren(
      ...(free ? [row(h('div', { class: 'field' }, h('label', { for: 'kl-sprache' }, 'Namen würfeln'), voice), h('button', { type: 'button', class: 'toggle', onclick: roll }, 'Würfeln'))] : []),
      h('details', {}, h('summary', {}, `Monate (${C.months.length}, zusammen ${nf.format(yearDays(C))} Tage)`), ...C.months.map((m, i) => row(word(m.name, `Name des ${i + 1}. Monats`, (v) => { m.name = v; }), num(m.days, 1, MAX.days, `Tage im ${i + 1}. Monat`, (v) => { m.days = v; for (const f of C.feasts) if (f.month === i) f.day = Math.min(f.day, v); }), C.months.length > 1 && drop(`${m.name} löschen`, () => { C.months.splice(i, 1); C.feasts = C.feasts.filter((f) => f.month !== i).map((f) => (f.month > i ? { ...f, month: f.month - 1 } : f)); }))),
        more('Monat hinzufügen', C.months.length >= MAX.months, () => C.months.push({ name: 'Neuer Monat', days: 30 }), 'details:nth-of-type(1) input[type=text]')),
      h('details', {}, h('summary', {}, C.week.length ? `Woche (${C.week.length} Tage)` : 'Woche (keine)'), ...C.week.map((w, i) => row(word(w, `Name des ${i + 1}. Wochentags`, (v) => { C.week[i] = v || w; }), drop(`${w} löschen`, () => C.week.splice(i, 1)))), more('Wochentag hinzufügen', C.week.length >= MAX.week, () => C.week.push('Neuer Tag'), 'details:nth-of-type(2) input[type=text]')),
      h('details', {}, h('summary', {}, `Feste (${C.feasts.length})`), ...C.feasts.map((f, i) => { const m = h('select', { 'aria-label': `Monat von ${f.name}`, disabled: !free, onchange: () => { f.month = +m.value; f.day = Math.min(f.day, C.months[f.month].days); draw(); } }, ...C.months.map((x, k) => h('option', { value: k }, x.name))); m.value = String(f.month); return row(word(f.name, `Name des ${i + 1}. Fests`, (v) => { f.name = v; }), num(f.day, 1, C.months[f.month].days, `Tag von ${f.name}`, (v) => { f.day = v; }), m, drop(`${f.name} löschen`, () => C.feasts.splice(i, 1))); }),
        more('Fest hinzufügen', C.feasts.length >= MAX.feasts, () => C.feasts.push({ name: 'Neues Fest', month: shown, day: 1 }), 'details:nth-of-type(3) input[type=text]')),
      h('details', {}, h('summary', {}, `Zeitalter (${C.eras.length})`), h('p', { class: 'hint' }, 'Ein Zeitalter beginnt mit einem Jahr der Geschichte und zählt ab dort neu. Die durchgehende Jahreszahl bleibt daneben stehen.'), ...C.eras.map((e, i) => row(word(e.name, `Name des ${i + 1}. Zeitalters`, (v) => { e.name = v; }), num(e.from, 1, 99999, `Erstes Jahr von ${e.name}`, (v) => { e.from = v; }), drop(`${e.name} löschen`, () => C.eras.splice(i, 1)))),
        more('Zeitalter hinzufügen', C.eras.length >= MAX.eras, () => C.eras.push({ name: C.eras.length ? 'Neues Zeitalter' : 'Zeitalter der Könige', from: year }), 'details:nth-of-type(4) input[type=text]')));
    body.querySelectorAll('details').forEach((x, i) => { x.open = was[i] ?? false; });
    month();
  }
  draw();
  const keep = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); s.editCalendar(readCalendar(C)); d.close(); said(had ? 'Der Kalender ist geändert.' : 'Der Kalender gilt. In der Chronik steht jetzt bei jedem Ereignis der Tag.'); };
  const d = dialog('Kalender', h('div', { class: 'poster kalender' }, h('p', {}, had ? 'So zählt deine Welt die Zeit.' : 'Ein Vorschlag für deine Welt. Ändere, was du willst, und übernimm ihn dann.'), view, body),
    h('footer', { class: 'row' }, had && h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => { s.editCalendar(undefined); d.close(); said('Der Kalender ist gelöscht. Rückgängig holt ihn zurück.'); } }, 'Löschen'), h('button', { type: 'button', class: 'primary', disabled: !free, onclick: keep }, 'Übernehmen')));
}
/** Abschnitt im Weltbuch */
export function calendarPart(c: Calendar): HTMLElement[] {
  const list = (x: string[]) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} und ${x[x.length - 1]}`);
  return [h('p', {}, `Ein Jahr hat ${nf.format(yearDays(c))} Tage in ${c.months.length === 1 ? 'einem Monat' : `${c.months.length} Monaten`}: ${list(c.months.map((m) => `${m.name} (${m.days})`))}.${c.week.length ? ` Die Woche zählt ${c.week.length} Tage: ${list(c.week)}.` : ''}`),
    ...(c.feasts.length ? [h('p', {}, `Gefeiert werden ${list(c.feasts.map((f) => `${f.name} am ${dayName(c, dayAt(c, c.months.slice(0, f.month).reduce((a, m) => a + m.days, 0) + f.day - 1))}`))}.`)] : []),
    ...(c.eras.length ? [h('p', {}, `Die Zeitalter: ${list(c.eras.map((e) => `${e.name} ab dem Jahr ${e.from}`))}.`)] : [])];
}
