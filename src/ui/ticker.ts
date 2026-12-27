/** Meldet während der laufenden Geschichte das Wichtigste, solange die Chronik nicht offen ist. */
import type { Age, Happening } from '../core/history/types';
import { h } from './dom';
import { plain } from './storytext';

/** So lange bleibt eine Meldung mindestens stehen, nur etwas Größeres verdrängt sie früher */
const READ_MS = 3400, RUSH_MS = 1500, REST_MS = 6000;

export class Ticker {
  readonly el = h('button', { type: 'button', class: 'news', hidden: true, title: 'Zum Ort des Geschehens' });
  private now?: Happening;
  private since = 0;
  private seen = 0;
  private rest = 0;

  constructor(go: (cell: number) => void) { this.el.addEventListener('click', () => { if (this.now) go(this.now.cell); }); }

  update(A: Age | undefined, log: Happening[], running: boolean, free: boolean) {
    if (!A || !free) { this.hide(); this.seen = A?.year ?? 0; return; }
    if (A.year < this.seen) { this.hide(); this.seen = A.year; }
    if (!running) { this.seen = A.year; return; }
    const age = performance.now() - this.since;
    if (this.now && age < RUSH_MS) return;
    let best: Happening | undefined;
    for (let i = log.length - 1; i >= 0 && log[i].year > this.seen; i--) if (log[i].weight >= 2 && (!best || log[i].weight > best.weight)) best = log[i];
    if (!best || (this.now && age < READ_MS && best.weight <= this.now.weight)) return;
    this.now = best; this.seen = A.year; this.since = performance.now();
    this.el.replaceChildren(h('b', {}, `Jahr ${best.year}`), h('span', {}, plain(A, best.text)));
    this.el.hidden = false;
    clearTimeout(this.rest);
    this.rest = window.setTimeout(() => this.hide(), REST_MS);
  }
  private hide() { clearTimeout(this.rest); this.now = undefined; this.el.hidden = true; }
}
