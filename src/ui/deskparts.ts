/** Bausteine des Fensters „Verwaltung“ */
import type { Session } from '../app/session';
import { manage, type Tab } from '../core/history/manage';
import type { Books, Ctx } from '../core/history/me';
import { signed } from '../core/history/persons';
import { h, nf } from './dom';
import type { Stage } from './stage';
import type { Open } from './storytext';

/** Was die einzelnen Bereiche vom Fenster brauchen */
export interface Desk {
  readonly s: Session; readonly stage: Stage;
  /** Gerade läuft die Zeit nicht, es darf geändert werden */
  readonly free: boolean;
  /** Eine Seite in der Seitenleiste öffnen, das Fenster schließt sich dabei */
  go: Open;
  edit(job: (x: Ctx, B: Books) => void): void;
  /** Bereich wechseln */
  show(tab: Tab, city?: number): void;
  draw(): void;
  /** Was die Ansicht sich merkt, nichts davon steht in der Welt */
  view: { city: number; kind: number; by: 'stadt' | 'bau'; only: 'alle' | 'geht' | 'steht'; opened: Set<string>; more: number };
}
export const run = (s: Session, job: (x: Ctx, B: Books) => void) => s.editStory((A, G) => manage(A, G, job));
/** „1.234“ ohne Einheit, große Zahlen gekürzt */
export const gold = (v: number) => (Math.abs(v) >= 1e6 ? `${nf.format(+(v / 1e6).toFixed(Math.abs(v) >= 1e7 ? 1 : 2))} Mio.` : nf.format(Math.round(v)));
export const plus = (v: number) => (Math.round(v) < 0 ? `−${gold(-v)}` : `+${gold(v)}`);
export const one = (v: number) => nf.format(+v.toFixed(1));
export const count = (n: number, single: string, many: string) => (n === 1 ? single : `${nf.format(n)} ${many}`);
export const years = (n: number) => count(n, 'ein Jahr', 'Jahre');

/** Balken mit Farbe nach Güte */
export const bar = (v: number, most = 100, look = '') => h('span', { class: 'gauge', 'aria-hidden': 'true' }, h('i', { class: look, style: `width:${Math.max(0, Math.min(100, (v / most) * 100))}%` }));
export const tone = (v: number) => (v >= 58 ? 'good' : v < 38 ? 'poor' : '');
/** Gründe als Marken, die stärksten zuerst */
export const reasons = (list: [string, number][], digits = 0) => h('span', { class: 'chips' }, ...[...list].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).map(([n, v]) => h('span', { class: v < 0 ? 'low' : '' }, `${n} ${digits ? `${v < 0 ? '−' : '+'}${one(Math.abs(v))}` : signed(Math.round(v))}`)));
export const button = (W: Desk, key: string, text: string, run: () => void, o: { main?: boolean; off?: string | false; title?: string } = {}) =>
  h('button', { type: 'button', class: o.main ? 'primary' : 'toggle', 'data-k': key, disabled: !W.free || !!o.off, title: o.off || o.title, onclick: run }, text);
/** Stufen mit Minus und Plus, dazwischen steht die Stufe in Worten */
export function steps(W: Desk, key: string, label: string, small: Node | string | null, list: string[], value: number, save: (v: number) => void, tail: Node | null = null) {
  const b = (d: -1 | 1) => h('button', { type: 'button', class: 'icon', 'data-k': key + d, 'aria-label': `${label} ${d < 0 ? 'senken' : 'erhöhen'}`, disabled: !W.free || !list[value + d], onclick: () => save(value + d) }, d < 0 ? '−' : '+');
  return h('div', { class: 'knob' }, h('span', {}, label, small && h('small', {}, small)), b(-1), h('output', {}, list[value]), b(1), tail);
}
export function select(W: Desk, key: string, label: string, options: [number, string][], value: number, save: (v: number) => void, quiet = false) {
  const p = h('select', { id: `vw-${key}`, 'data-k': key, disabled: !W.free, 'aria-label': quiet ? label : undefined, onchange: () => save(+p.value) }, ...options.map(([v, n]) => h('option', { value: v }, n)));
  p.value = String(value);
  return quiet ? p : h('div', { class: 'field' }, h('label', { for: p.id }, label), p);
}
/** Aufklappbarer Teil, der offen bleibt, wenn sich das Fenster auffrischt */
export function fold(W: Desk, key: string, title: (Node | string)[], ...kids: (Node | false | null)[]) {
  return h('details', { class: 'edit', open: W.view.opened.has(key), ontoggle: (e: Event) => { if ((e.target as HTMLDetailsElement).open) W.view.opened.add(key); else W.view.opened.delete(key); } }, h('summary', { 'data-k': key }, ...title), ...kids);
}
/** Tat am Spieltisch. Ist sie gerade nicht möglich, steht der Grund am Knopf. */
export function deed(W: Desk, x: Ctx, id: string, text: string, about: Record<string, number> = {}): Node | null {
  const d = W.stage.deedOf(id);
  if (!d || !d.fits(x)) return null;
  const no = d.off?.(x) ?? (x.P.will < d.will ? `Braucht ${d.will} Tatkraft, du hast ${x.P.will}.` : undefined);
  return h('div', { class: 'act' }, button(W, `tat-${id}${about.who ?? about.city ?? ''}`, text, () => W.stage.deed(id, about), { off: no }), no ? h('small', {}, no) : null);
}
