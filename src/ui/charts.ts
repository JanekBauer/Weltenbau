import type { Session } from '../app/session';
import { download, fileName } from '../app/storage';
import { KINDS, chart, chartImage, fits, short, type Kind, type Table } from './chart';
import { choice, dialog } from './dialogs';
import { h } from './dom';
import { TOPICS } from './tables';

/** Fenster, in dem man sich ein Diagramm zusammenstellt, ansieht, merkt und als Bild sichert. */
export function chartDialog(s: Session, tell: (e: unknown) => void, start: { key?: string; kind?: Kind } = {}) {
  let kind: Kind = start.kind ?? 'balken', svg: SVGSVGElement, table: Table;
  const groups = [...new Set(TOPICS.map((t) => t.group))];
  const topic = h('select', { id: 'dg-was', onchange: () => draw() }, ...groups.map((g) => h('optgroup', { label: g }, ...TOPICS.filter((t) => t.group === g).map((t) => h('option', { value: t.key }, t.name)))));
  if (start.key) topic.value = start.key;
  const form = choice<Kind>('Form', KINDS, kind, (k) => { kind = k; draw(); });
  const title = h('h3'), plot = h('div', { class: 'plot' }), tip = h('div', { class: 'tip', hidden: true }), hint = h('p', { class: 'hint' });
  const rows = h('details', { class: 'numbers' }), kept = h('div', { class: 'kept' });
  const draw = () => {
    table = TOPICS.find((t) => t.key === topic.value)!.table(s);
    for (const i of form.el.querySelectorAll<HTMLInputElement>('input')) i.disabled = !fits(i.value as Kind, table);
    const k = fits(kind, table) ? kind : 'balken';
    form.el.querySelector<HTMLInputElement>(`[value=${k}]`)!.checked = true;
    title.textContent = table.title;
    hint.hidden = !!table.times;
    hint.textContent = table.times ? '' : 'Dieses Thema hat keinen Verlauf, es zeigt den Stand von jetzt.';
    svg = chart(k, table, Math.max(280, plot.clientWidth), (e, lines, head) => {
      tip.hidden = !e;
      if (!e) return;
      tip.replaceChildren(...(head ? [h('b', {}, head)] : []), ...lines.map(([c, a, b]) => h('span', {}, h('i', { style: c ? `background:${c}` : 'visibility:hidden' }), a, h('strong', {}, b))));
      const box = plot.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
      tip.style.left = `${Math.max(0, Math.min(box.width - tip.offsetWidth, x > box.width / 2 ? x - tip.offsetWidth - 14 : x + 14))}px`;
      tip.style.top = `${Math.max(0, y - tip.offsetHeight / 2)}px`;
    });
    plot.replaceChildren(svg, tip);
    tip.hidden = true;
    rows.replaceChildren(h('summary', {}, 'Zahlen als Tabelle'), h('table', {}, h('tbody', {}, ...table.parts.filter((p) => p.value).sort((a, b) => b.value - a.value).map((p) => h('tr', {}, h('th', { scope: 'row' }, p.name), h('td', {}, `${short(p.value)} ${table.unit}`))))));
  };
  const listKept = () => {
    const list = s.world.charts;
    kept.hidden = !list.length;
    kept.replaceChildren(h('h3', {}, 'Gemerkte Diagramme'), ...list.map((c, i) => h('div', { class: 'row' },
      h('button', { type: 'button', class: 'link', onclick: () => { topic.value = c.key; kind = c.kind as Kind; draw(); } }, `${TOPICS.find((t) => t.key === c.key)?.name ?? c.key}, ${KINDS.find(([k]) => k === c.kind)?.[1]}`),
      h('button', { type: 'button', class: 'link', 'aria-label': 'Dieses Diagramm vergessen', onclick: () => { s.keepCharts(list.filter((_, k) => k !== i)); listKept(); } }, 'Entfernen'))));
  };
  const d = dialog('Diagramme', h('div', { class: 'charts' },
    h('div', { class: 'pick' }, h('div', { class: 'field' }, h('label', { for: 'dg-was' }, 'Was'), topic), form.el),
    title, plot, hint, rows,
    h('div', { class: 'row' },
      h('button', { type: 'button', class: 'toggle', onclick: () => { if (!s.world.charts.some((c) => c.key === topic.value && c.kind === kind)) s.keepCharts([...s.world.charts, { key: topic.value, kind }]); listKept(); } }, 'Merken'),
      h('button', { type: 'button', class: 'toggle', onclick: () => { chartImage(svg, `${table.title}, ${s.world.name}`).then((b) => download(fileName(`${s.world.name} ${table.title}`, '.png'), b)).catch(tell); } }, 'Als Bild sichern')),
    kept));
  d.classList.add('wide');
  draw(); listKept();
  const watch = new ResizeObserver(() => { if (Math.abs(plot.clientWidth - +svg.getAttribute('width')!) > 4) draw(); });
  watch.observe(plot);
  d.addEventListener('close', () => watch.disconnect());
}
