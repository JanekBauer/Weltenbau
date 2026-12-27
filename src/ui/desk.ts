/** Das Fenster „Verwaltung“: alles, was sich im eigenen Land einstellen, bauen und beschließen lässt. */
import type { Session } from '../app/session';
import { backing, crews, ledger, moodWord, type Ledger } from '../core/history/estate';
import { NEXT, RANKS, lordTitle, rankOf } from '../core/history/fiefs';
import { counsel, counselors, type Tab } from '../core/history/manage';
import { POSTS, booksOf, help, waiting, wealthOf, type Books, type Ctx } from '../core/history/me';
import { STATS, calledOf, living, person, signed } from '../core/history/persons';
import { appoint } from '../core/history/play';
import type { Age } from '../core/history/types';
import { chart } from './chart';
import { bar, count, gold, one, plus, reasons, run, select, tone, type Desk } from './deskparts';
import { dialog } from './dialogs';
import { die } from './dice';
import { h } from './dom';
import { estates, laws, vassals } from './deskrealm';
import { goods, purse } from './deskmoney';
import { towns, yard } from './desktowns';
import { portrait } from './portrait';
import { look, type Stage } from './stage';
import { rich, type Open } from './storytext';

const TABS: [Tab, string][] = [['lage', 'Überblick'], ['haushalt', 'Haushalt'], ['staedte', 'Städte'], ['bauen', 'Bauen'], ['waren', 'Waren'], ['staende', 'Stände'], ['gesetze', 'Gesetze'], ['lehen', 'Lehen']];
/** Wie das Land heißt, das die gespielte Person verwaltet */
export const realmTitle = (x: Ctx) => x.R?.name ?? lordTitle(x.A, x.m, x.own)?.replace(/^\S+ von /, '') ?? 'Dein Haushalt';

export class DeskWindow implements Desk {
  private d?: HTMLDialogElement;
  private head = h('div', { class: 'desktop' });
  private body = h('div', { class: 'deskbody', tabindex: '-1' });
  private tab: Tab = 'lage';
  private later?: () => void;
  private seen?: { A?: Age; busy: string };
  view: Desk['view'] = { city: -1, kind: 18, by: 'stadt', only: 'alle', opened: new Set(), more: 20 };
  constructor(readonly s: Session, readonly stage: Stage, private open_: Open, private next: () => void) {}
  get isOpen() { return !!this.d; }
  get free() { return this.s.busy === 'nein' && !waiting(this.s.age); }
  go: Open = (r) => { this.close(); this.open_(r); };
  close() { this.d?.close(); }
  edit(job: (x: Ctx, B: Books) => void) { run(this.s, job); this.update(); }
  show(tab: Tab, city?: number) { this.tab = tab; if (city !== undefined) this.view.city = city; this.draw(); this.body.scrollTop = 0; }

  open(tab: Tab = this.tab, city?: number) {
    if (!look(this.s)) return;
    this.tab = tab; if (city !== undefined) this.view.city = city;
    if (!this.d) {
      const d = dialog('Verwaltung', this.head, this.body);
      d.classList.add('desk');
      d.addEventListener('close', () => { this.d = undefined; });
      this.d = d;
    }
    this.draw();
    this.body.scrollTop = 0;
  }
  /** Nach jeder Änderung an der Welt */
  update() { if (this.d && (this.seen?.A !== this.s.age || this.seen?.busy !== this.s.busy)) this.draw(); }

  draw() {
    const x = look(this.s);
    if (!this.d) return;
    if (!x) { this.close(); return; }
    this.seen = { A: this.s.age, busy: this.s.busy };
    const l = ledger(x), focus = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-k]')?.dataset.k, top = this.body.scrollTop, inner = this.body.querySelector('.sites')?.scrollTop ?? 0, list = x.land ? TABS : TABS.filter(([t]) => t === 'lage' || t === 'lehen');
    if (!list.some(([t]) => t === this.tab)) this.tab = 'lage';
    this.d.querySelector('h2')!.textContent = `Verwaltung: ${realmTitle(x)}`;
    this.head.replaceChildren(this.strip(x, l), h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Bereiche' }, ...list.map(([t, n]) => h('button', { type: 'button', role: 'tab', 'data-k': `tab-${t}`, 'aria-selected': String(t === this.tab), tabindex: t === this.tab ? '0' : '-1', onclick: () => this.show(t), onkeydown: (e: KeyboardEvent) => { const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, i = list.findIndex(([q]) => q === t) + step; if (step && list[i]) { e.preventDefault(); this.show(list[i][0]); this.head.querySelector<HTMLElement>('[aria-selected=true]')?.focus(); } } }, n))));
    const parts = { lage: () => this.lage(x, l), haushalt: () => purse(this, x, l), staedte: () => towns(this, x), bauen: () => yard(this, x, l), waren: () => goods(this, x), staende: () => estates(x), gesetze: () => laws(this, x), lehen: () => vassals(this, x) };
    this.body.className = `deskbody ${this.tab}`;
    this.body.replaceChildren(...parts[this.tab]());
    this.later?.(); this.later = undefined;
    this.body.scrollTop = top;
    if (inner) this.body.querySelector('.sites')?.scrollTo(0, inner);
    this.head.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const same = focus && this.d.querySelector<HTMLElement>(`[data-k="${CSS.escape(focus)}"]`);
    if (same) { same.focus({ preventScroll: true }); if ((same as HTMLButtonElement).disabled) same.closest<HTMLElement>('.knob')?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true }); }
    // Ist der bediente Knopf verschwunden, bleibt die Tastatur im Fenster
    if (document.activeElement === document.body) this.body.focus({ preventScroll: true });
  }

  /** Die wichtigsten Zahlen, immer im Blick */
  private strip(x: Ctx, l: Ledger) {
    const B = booksOf(x.P), have = wealthOf(x), mood = backing(x), wait = waiting(x.A), fact = (tab: Tab, name: string, value: string, more: string, bad = false) => h('button', { type: 'button', 'data-k': `strip-${tab}`, onclick: () => this.show(tab) }, h('small', {}, name), h('b', { class: bad ? 'low' : '' }, value), h('small', {}, more));
    return h('div', { class: 'strip' },
      fact(x.land ? 'haushalt' : 'lage', x.R ? 'Schatz' : 'Dein Geld', gold(have), x.land || Math.abs(l.net) > 0.5 ? `${plus(l.net)} im Jahr` : 'kein Einkommen', have < 0 || (l.net < 0 && have < -l.net * 3)),
      ...(x.land ? [fact('staende', 'Rückhalt', String(Math.round(mood)), moodWord(mood), mood < 35), fact('staedte', 'Amtskraft', `${one(l.office.need)} von ${one(l.office.has)}`, l.office.need > l.office.has ? 'überlastet' : 'reicht aus', l.office.need > l.office.has), fact('bauen', 'Baukolonnen', `${Math.min(crews(x), B.queue.length)} von ${crews(x)}`, B.queue.length > crews(x) ? B.queue.length - crews(x) === 1 ? 'ein Auftrag wartet' : `${B.queue.length - crews(x)} Aufträge warten` : B.queue.length ? 'bei der Arbeit' : 'haben frei')] : [fact('lehen', 'Gunst am Hof', one(x.P.favor), 'von 10')]),
      h('button', { type: 'button', class: 'primary', 'data-k': 'weiter', disabled: this.s.busy !== 'nein', onclick: () => (wait ? this.stage.open() : this.next()) }, wait ? 'Entscheiden' : 'Nächstes Jahr', h('small', {}, `Jahr ${x.A.year}`)));
  }

  private lage(x: Ctx, l: Ledger): Node[] {
    const { A, P, R, m } = x, B = booksOf(P), rank = R ? 4 : rankOf(A, m.id, x.own), hints = counsel(x, l), log = B.log.slice(-40);
    const tip = h('div', { class: 'tip', hidden: true }), plot = h('div', { class: 'plot' });
    // Gezeichnet wird erst, wenn die Breite der Spalte feststeht
    if (log.length > 1) this.later = () => plot.prepend(chart('linien', { title: 'Einnahmen und Ausgaben', unit: 'Gold', whole: false, times: log.map((e) => e[0]), timeText: (t) => `Jahr ${t}`, lines: [log.map((e) => e[1]), log.map((e) => e[2])], parts: [{ name: 'Einnahmen', color: '#257de0', value: log.at(-1)![1] }, { name: 'Ausgaben', color: '#ec4647', value: log.at(-1)![2] }] }, Math.max(260, plot.clientWidth), (e, lines, title) => {
      tip.hidden = !e;
      if (!e) return;
      const b = plot.getBoundingClientRect(), at = e.clientX - b.left;
      tip.replaceChildren(h('b', {}, title ?? ''), ...lines.map(([c, n, v]) => h('span', {}, h('i', { style: c ? `background:${c}` : '' }), n, h('strong', {}, v))));
      Object.assign(tip.style, at > b.width / 2 ? { right: `${b.width - at + 12}px`, left: 'auto', top: '6px' } : { left: `${at + 12}px`, right: 'auto', top: '6px' });
    }));
    plot.append(tip);
    const o = l.office;
    return [h('div', { class: 'cols' },
      h('section', {}, h('div', { class: 'meet' }, portrait(A, m, 72), h('p', {}, h('b', {}, R ? `${calledOf(m)}, ${R.name}` : lordTitle(A, m, x.own) ?? `${RANKS[0][m.sex]} ohne Land`), h('small', {}, R ? count(R.cities, 'eine Stadt', 'Städte') + (x.lent.length ? `, davon ${x.own.length} in deiner Hand` : '') : x.own.length ? `${count(x.own.length, 'eine Stadt', 'Städte')} in ${x.H!.name}` : x.H ? `Am Hof von ${x.H.name}` : 'Ohne Hof'), !R && rank < 3 && h('small', {}, `Nächster Rang: ${RANKS[rank + 1][m.sex]}. ${NEXT[rank]}`))),
        h('h3', {}, 'Worauf es ankommt'), hints.length ? h('div', { class: 'hints' }, ...hints.map((q, i) => h('button', { type: 'button', class: `l${q.level}`, 'data-k': `rat-${i}`, onclick: () => this.show(q.tab, q.city) }, h('span', {}, q.text), h('small', {}, TABS.find(([t]) => t === q.tab)![1])))) : h('p', { class: 'hint' }, 'Gerade läuft alles rund. Zeit für große Pläne.'),
        ...(P.news.length ? [h('h3', {}, 'Was sich tat'), h('ul', { class: 'tidings' }, ...P.news.map(([t, r]) => h('li', { class: r ? (r.ok ? 'ok' : 'bad') : '' }, r ? die(r.die, 34) : h('i', {}), h('p', {}, ...rich(A, t, this.go)))))] : [])),
      ...(x.land ? [h('section', {}, h('h3', {}, 'Einnahmen und Ausgaben'), log.length > 1 ? plot : h('p', { class: 'hint' }, 'Nach zwei Jahren siehst du hier, wie sich dein Haushalt entwickelt.'),
        h('h3', {}, 'Rückhalt im Land'), h('div', { class: 'balance' }, bar(backing(x), 100, tone(backing(x))), h('b', {}, `${Math.round(backing(x))} von 100`)),
        h('h3', {}, 'Amtskraft'), h('p', { class: 'hint' }, `Städte, Gebäude und Lehnsleute machen Arbeit. Schaffen deine Ämter sie nicht, geht Geld verloren. Zurzeit kommen ${Math.round(o.rate * 100)} % der Einnahmen an.`), h('p', {}, 'Was sie leisten'), reasons(o.gains, 1), h('p', {}, 'Was sie belastet'), reasons(o.loads.map(([n, v]) => [n, v]), 1)),
      h('section', {}, h('h3', {}, 'Dein Rat'), h('p', { class: 'hint' }, 'Gute Berater geben dir bei passenden Würfen einen Zuschlag. Der Kanzler stärkt außerdem die Ämter, der Spitzelmeister senkt die Unterschlagung, der Marschall führt dein Heer.'), ...councilFields(x, (i, label, options, value, save) => select(this, `rat${i}`, label, options, value, save), (job) => { this.s.editStory(job); this.update(); }))] : []))];
  }
}

type Pick = (i: number, label: string, options: [number, string][], value: number, save: (v: number) => void) => Node;
/** Auswahl für jeden Platz im Rat */
export function councilFields(x: Ctx, pick: Pick, edit: (job: (A: Age) => void) => void): Node[] {
  const { A, P } = x, folk = counselors(x);
  return POSTS.map((n, i) => { const now = person(A, P.council[i] ?? undefined), list = [...folk].sort((a, b) => help(b, i) - help(a, i) || b.stats[i] - a.stats[i]); return pick(i, `${n[now?.sex ?? 0]}, für ${STATS[i]}`, [[-1, 'niemand'], ...list.map((p): [number, string] => [p.id, `${calledOf(p)} ${signed(help(p, i))}${P.council.includes(p.id) && p !== now ? ', schon im Rat' : ''}`])], living(now) && list.includes(now) ? now.id : -1, (v) => edit((B) => appoint(B, i, v < 0 ? null : v))); });
}
