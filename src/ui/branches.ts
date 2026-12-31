import { MAX_OTHERS, type Session } from '../app/session';
import { STEP, alive, type Story } from '../core/history/types';
import { chart, short, type Table } from './chart';
import { dialog } from './dialogs';
import { h, nf } from './dom';
import { line, plain, rich, type Open } from './storytext';
import { compare, turningPoints } from './whatiftexts';

/** Eine Farbe je Zeile der Liste, dieselbe im Diagramm und in der Tabelle */
const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600'];
const TOPICS: { name: string; unit: string; keys: string[] }[] = [
  { name: 'Bevölkerung', unit: '', keys: ['landvolk', 'stadtvolk'] }, { name: 'Menschen in Städten', unit: '', keys: ['stadtvolk'] },
  { name: 'Städte', unit: '', keys: ['staedte'] }, { name: 'Reiche', unit: '', keys: ['reiche'] }, { name: 'Kriegstote seit Beginn', unit: '', keys: ['tote'] },
];
const lastOf = (s: Story) => { const f = s.frames.at(-1); return f && f.year > s.now.year ? f : s.now; };
/** Werte aller Verläufe im selben Jahr, die Reihen zählen in Schritten von fünf Jahren */
const sumAt = (s: Story, keys: string[], from: number, to: number) => keys.map((k) => line(s.series, k, from, to)).reduce((a, b) => a.map((v, i) => v + b[i]));

/** Weltereignisse nach der Trennung, die es in keinem der anderen Verläufe gibt */
export function onlyIn(s: Story, others: Story[], until: number, most: number): { year: number; text: string }[] {
  const split = Math.max(s.split ?? 0, ...others.map((o) => o.split ?? 0)), A = lastOf(s), told = (x: Story) => x.log.filter((e) => e.weight >= 3 && e.year >= split && e.year <= until).map((e) => ({ year: e.year, text: plain(lastOf(x), e.text) }));
  const known = new Set(others.flatMap((o) => told(o).map((e) => e.text)));
  return told({ ...s, now: A }).filter((e) => !known.has(e.text)).slice(0, most);
}
function biggest(s: Story, at: number): string {
  const R = lastOf(s).realms.map((r) => ({ n: r.name, v: line(s.series, `r${r.id}.leute`, at, at)[0] })).sort((a, b) => b.v - a.v)[0];
  return R?.v ? R.n : 'keines';
}

export function branchDialog(s: Session, say: (t: string, ms?: number) => void, moved: () => void, open: Open) {
  const body = h('div', { class: 'whatif' }), d = dialog('Was wäre wenn', body);
  d.classList.add('wide');
  let topic = 3;
  const draw = () => {
    const cur = s.story!, all = [cur, ...s.others], year = cur.now.year;
    const name = h('input', { type: 'text', id: 'vl-name', maxlength: 40, value: `Verlauf ${all.length + 1}`, autocomplete: 'off', enterkeyhint: 'done' }), luck = h('input', { type: 'checkbox', checked: true });
    const begin = () => {
      const n = name.value.trim() || `Verlauf ${all.length + 1}`;
      d.close(); moved(); s.fork(n, luck.checked);
      say(`Du bist jetzt in „${n}“, Jahr ${year}. Greif ein und lass die Geschichte weiterlaufen. Danach vergleichst du beide unter „Was wäre wenn“.`, 12000);
    };
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); begin(); } });
    const start = h('section', {}, h('h3', {}, `Ab Jahr ${year} anders`), h('p', {}, 'Die Geschichte teilt sich im gezeigten Jahr. Der bisherige Verlauf bleibt vollständig erhalten. Für ein anderes Jahr zieh vorher den Regler auf der Zeitleiste.'),
      h('p', {}, 'Ein paar Wendepunkte zum Ausprobieren:'), h('ul', { class: 'turns' }, ...turningPoints(cur.now).map((t) => h('li', {}, ...rich(cur.now, t, (r) => { d.close(); open(r); })))),
      ...(s.others.length >= MAX_OTHERS ? [h('p', { class: 'hint' }, `Mehr als ${MAX_OTHERS + 1} Verläufe passen nicht in eine Welt. Lösche zuerst einen.`)] : [
        h('div', { class: 'field' }, h('label', { for: 'vl-name' }, 'Name des neuen Verlaufs'), name),
        h('label', { class: 'check' }, luck, h('span', {}, 'Neuer Zufall', h('small', {}, 'Ohne Häkchen ändert sich nur, was du selbst veränderst und was daraus folgt.'))),
        h('button', { type: 'button', class: 'primary', onclick: begin }, 'Neuen Verlauf beginnen')]));
    if (all.length < 2) { body.replaceChildren(start); return; }

    const row = (x: Story, i: number) => {
      const label = h('input', { type: 'text', value: x.name ?? '', maxlength: 40, 'aria-label': 'Name des Verlaufs', autocomplete: 'off' });
      label.addEventListener('change', () => { const v = label.value.trim(); if (v) s.nameBranch(i - 1, v); draw(); });
      return h('div', { class: 'way' }, h('i', { class: 'dot', style: `background:${COLORS[i]}` }), label, h('small', {}, `${x.split ? `ab Jahr ${x.split}, ` : ''}erzählt bis Jahr ${lastOf(x).year}`),
        i ? h('span', { class: 'row' }, h('button', { type: 'button', class: 'toggle', onclick: () => { d.close(); moved(); s.showBranch(i - 1); say(`Du siehst jetzt „${x.name}“.`); } }, 'Ansehen'), h('button', { type: 'button', class: 'toggle', 'aria-label': `${x.name} löschen`, onclick: () => { s.dropBranch(i - 1); draw(); say(`„${x.name}“ ist gelöscht. Rückgängig holt den Verlauf zurück.`); } }, 'Löschen')) : h('b', {}, 'wird gezeigt'));
    };
    // Verglichen wird nur, so weit alle erzählt sind
    const until = Math.min(...all.map((x) => lastOf(x).year)), to = Math.floor(until / STEP), split = Math.max(...all.map((x) => x.split ?? 0)), from = Math.max(0, Math.floor(split / STEP) - 10), T = TOPICS[topic];
    const pick = h('select', { id: 'vl-was', onchange: () => { topic = +pick.value; draw(); } }, ...TOPICS.map((t, i) => h('option', { value: i }, t.name)));
    pick.value = String(topic);
    const plot = h('div', { class: 'plot' }), names = all.map((x) => x.name ?? 'Erster Verlauf');
    const value = (x: Story, k: string[]) => short(sumAt(x, k, to, to)[0]), wars = (x: Story) => lastOf(x).wars.filter((w) => w.start > split && w.start <= until).length;
    const lines: [string, (x: Story) => string][] = [...TOPICS.map((t): [string, (x: Story) => string] => [t.name, (x) => value(x, t.keys)]), [`Kriege seit Jahr ${split}`, (x) => nf.format(wars(x))], ['Größtes Reich', (x) => biggest(x, to)], ['Reiche untergegangen', (x) => nf.format(lastOf(x).realms.filter((r) => !alive(r) && r.gone! > split && r.gone! <= until).length)]];
    const far = until - split >= 2 * STEP;
    body.replaceChildren(
      h('section', {}, h('h3', {}, 'Deine Verläufe'), ...all.map(row)),
      ...(far ? [
        h('section', {}, h('h3', {}, `Vergleich bis Jahr ${to * STEP}`), ...all.slice(1).map((x, i) => h('p', {}, compare(cur, x, [names[0], names[i + 1]], to, Math.max(cur.split ?? 0, x.split ?? 0)).join(' '))), h('div', { class: 'field' }, h('label', { for: 'vl-was' }, 'Was'), pick), plot,
          h('div', { class: 'scroll' }, h('table', { class: 'versus' }, h('thead', {}, h('tr', {}, h('th', {}), ...names.map((n, i) => h('th', { scope: 'col' }, h('i', { class: 'dot', style: `background:${COLORS[i]}` }), n)))), h('tbody', {}, ...lines.map(([n, f]) => h('tr', {}, h('th', { scope: 'row' }, n), ...all.map((x) => h('td', {}, f(x))))))))),
        h('section', {}, h('h3', {}, 'Was nur dort geschah'), h('div', { class: 'only' }, ...all.map((x, i) => { const L = onlyIn(x, all.filter((o) => o !== x), until, 7); return h('div', {}, h('h4', {}, h('i', { class: 'dot', style: `background:${COLORS[i]}` }), names[i]), L.length ? h('ol', { class: 'events chron' }, ...L.map((e) => h('li', {}, h('span', { class: 'when' }, String(e.year)), h('p', {}, e.text)))) : h('p', { class: 'hint' }, 'Kein Weltereignis, das es nicht auch im anderen Verlauf gibt.')); }))),
      ] : [h('p', { class: 'hint' }, 'Zum Vergleichen müssen alle Verläufe ein paar Jahrzehnte über die Trennung hinaus erzählt sein. Schließ das Fenster und lass die Geschichte weiterlaufen.')]),
      start);
    if (far) {
      const table: Table = { title: T.name, unit: T.unit, whole: false, parts: all.map((x, i) => ({ name: names[i], color: COLORS[i], value: sumAt(x, T.keys, to, to)[0] })), times: Array.from({ length: to - from + 1 }, (_, i) => (from + i) * STEP), lines: all.map((x) => sumAt(x, T.keys, from, to)), timeText: (t) => `Jahr ${t}` };
      const tip = h('div', { class: 'tip', hidden: true });
      const svg = chart('linien', table, Math.max(280, plot.clientWidth), (e, rows, head) => {
        tip.hidden = !e;
        if (!e) return;
        tip.replaceChildren(...(head ? [h('b', {}, head)] : []), ...rows.map(([c, a, b]) => h('span', {}, h('i', { style: c ? `background:${c}` : 'visibility:hidden' }), a, h('strong', {}, b))));
        const box = plot.getBoundingClientRect(), x = e.clientX - box.left;
        tip.style.left = `${Math.max(0, Math.min(box.width - tip.offsetWidth, x > box.width / 2 ? x - tip.offsetWidth - 14 : x + 14))}px`; tip.style.top = `${Math.max(0, e.clientY - box.top - tip.offsetHeight / 2)}px`;
      });
      plot.replaceChildren(svg, tip);
    }
  };
  draw();
}
