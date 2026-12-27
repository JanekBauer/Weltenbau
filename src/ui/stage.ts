/** Der Spieltisch des Herrscher-Modus: ein Fenster für Ereigniskarten, Taten, den Wurf und was daraus wird. */
import type { Session } from '../app/session';
import { DEEDS, fill, rankText, ready, type Ask, type DeedDef } from '../core/history/deeds';
import { coins, ctx, newBooks, odds, price, total, waiting, type Choice, type Ctx, type Deed, type Result, type Roll } from '../core/history/me';
import { STATS, TRAITS, ageOf, calledOf, person, score, seatOf, signed, type Person } from '../core/history/persons';
import { act, affords, chance, choose, sceneOf, settle } from '../core/history/play';
import type { Age } from '../core/history/types';
import { dialog } from './dialogs';
import { chips, throwDie } from './dice';
import { h } from './dom';
import { portrait } from './portrait';
import { plain, rich, type Open } from './storytext';

/** Nur zum Ansehen: Nachschlagen darf im gezeigten Stand keine Spuren hinterlassen. */
export function look(s: Session): Ctx | undefined { const A = s.age, G = s.ground, P = A?.play; return P && G ? ctx({ ...A, ties: { ...A.ties }, play: P.books ? P : { ...P, books: newBooks(P.tax) } }, G) : undefined; }
export const pips = (n: number, most: number, label: string) => h('span', { class: 'pips', role: 'img', 'aria-label': `${label}: ${n} von ${most}` }, ...Array.from({ length: Math.max(most, n) }, (_, i) => h('i', { class: i < n ? 'full' : '' })));
/** „Kampf 14, List 12, mutig“ */
export const gifts = (p: Person) => [...p.stats.map((v, i) => `${STATS[i]} ${score(v)}`), ...p.traits.map((i) => TRAITS[i].name)].join(', ');
type Offer = Pick<Choice, 'stat' | 'dc' | 'plus' | 'cost' | 'off'>;
/** Was dagegen spricht, sonst nichts */
export const blocked = (x: Ctx, o: Offer): string | undefined => o.off ?? (affords(x, o.cost) ? undefined : `Kostet ${coins(price(x, o.cost!))}, so viel hast du nicht`);
/** Preis, Würfelzuschlag und Aussicht einer Möglichkeit */
function stakes(x: Ctx, o: Offer): HTMLElement[] {
  const cost = o.cost ? h('span', { class: 'cost' }, `Kostet ${coins(price(x, o.cost))}`) : null;
  if (o.stat === undefined) return cost ? [h('span', { class: 'stakes' }, cost)] : [];
  const plus = chance(x, o), p = Math.round(odds(plus, o.dc ?? 10) * 100);
  return [h('span', { class: 'stakes' }, h('span', {}, `Würfel ${signed(total(plus))} gegen ${o.dc ?? 10}`), h('b', { class: p >= 65 ? 'good' : p < 40 ? 'poor' : '' }, `${p} %`), cost), h('span', { class: 'gauge', 'aria-hidden': 'true' }, h('i', { style: `width:${p}%`, class: p >= 65 ? 'good' : p < 40 ? 'poor' : '' })), chips(plus)];
}

export class Stage {
  private d?: HTMLDialogElement;
  private body = h('div', { class: 'stage' });
  /** Der nächste gezeigte Wurf ist neu und darf rollen. */
  private rolling = false;
  constructor(private s: Session, private go: Open) {}
  get isOpen() { return !!this.d; }
  close() { this.d?.close(); }

  /** Zeigt, was gerade ansteht: ein offener Wurf, das letzte Ergebnis oder die nächste Karte. Liefert false, wenn es nichts gibt. */
  open(): boolean {
    const P = this.s.age?.play, x = look(this.s);
    if (!P || this.s.busy !== 'nein') { this.close(); return false; }
    if (P.over) { this.close(); return false; }
    if (!x) return false;
    if (P.open) this.failed(x, P.open.roll);
    else if (P.last) this.result(x.A, P.last);
    else if (P.cards.length) this.card(x);
    else { this.close(); return false; }
    return true;
  }
  deedOf(id: string) { return DEEDS.find((d) => d.id === id); }
  /** Öffnet eine Tat. `about` füllt vor, was schon feststeht. */
  deed(id: string, about: Partial<Deed> = {}) {
    const def = DEEDS.find((d) => d.id === id), x = look(this.s);
    if (!def || !x || this.s.busy !== 'nein' || waiting(x.A)) { this.open(); return; }
    this.plan(def, { ...about, id });
  }

  private show(title: string, kind: string, ...body: (Node | false | null | undefined)[]) {
    this.body.replaceChildren(...body.filter((b): b is Node => !!b));
    this.body.className = `stage ${kind}`;
    if (!this.d) {
      const d = dialog(title, this.body);
      d.classList.add('tabletop');
      d.addEventListener('close', () => { this.d = undefined; });
      this.d = d;
    } else { this.d.setAttribute('aria-label', title); this.d.querySelector('h2')!.textContent = title; this.d.scrollTop = 0; }
  }
  private focus(b: HTMLElement | null | undefined) { b?.focus({ preventScroll: true }); }
  /** Text mit Verweisen. Wer einem folgt, verlässt den Tisch, die Karte wartet so lange. */
  private text(A: Age, t: string) { return h('p', { class: 'tale' }, ...rich(A, t, (r) => { this.close(); this.go(r); })); }
  private faces(A: Age, list: Person[] | undefined) {
    return list?.length ? h('div', { class: 'faces' }, ...list.slice(0, 4).map((p) => h('figure', {}, portrait(A, p, list.length > 2 ? 72 : 92), h('figcaption', {}, calledOf(p))))) : null;
  }

  private card(x: Ctx) {
    const c = x.P.cards[0], S = sceneOf(x, c), more = x.P.cards.length - 1;
    const buttons = S.choices.map((o, i) => {
      const no = blocked(x, o);
      return h('button', { type: 'button', class: 'option', disabled: !!no, onclick: () => this.act((A, G) => choose(A, G, i)) }, h('b', {}, plain(x.A, o.text)), o.hint && h('small', {}, plain(x.A, o.hint)), no ? h('small', { class: 'no' }, plain(x.A, no)) : null, ...(no ? [] : stakes(x, o)));
    });
    this.show(plain(x.A, S.title), 'choose', this.faces(x.A, S.who), this.text(x.A, S.text), h('div', { class: 'options' }, ...buttons), more > 0 && h('p', { class: 'hint' }, more === 1 ? 'Danach wartet noch eine Entscheidung.' : `Danach warten noch ${more} Entscheidungen.`));
    this.focus(buttons.find((b) => !b.disabled));
  }

  private plan(def: DeedDef, want: Deed) {
    const x = look(this.s);
    if (!x) return;
    const d = fill(x, def, want), ok = ready(def, d), o = ok ? def.plan(x, d) : undefined;
    const field = ([key, label]: [Ask, string]) => {
      const list = def.options!(x, key, d), id = `tat-${key}`;
      const pick = h('select', { id, disabled: list.length < 2, onchange: () => { this.plan(def, { ...d, [key]: +pick.value }); this.focus(document.getElementById(id)); } }, ...list.map(([v, n]) => h('option', { value: v }, n)));
      pick.value = String(d[key] ?? '');
      const p = key === 'who' || key === 'who2' ? person(x.A, d[key]) : undefined;
      return h('div', { class: 'field' }, h('label', { for: id }, label), pick, p && h('div', { class: 'meet' }, portrait(x.A, p, 58), h('p', {}, h('b', {}, `${calledOf(p)}, ${ageOf(x.A, p)} Jahre`), h('small', {}, p === x.m ? 'Das bist du' : seatOf(x.A, p) || p.at >= 0 ? rankText(x, p) : `Haus ${x.A.houses![p.house].name}`), h('small', {}, gifts(p)))));
    };
    const no = def.off?.(x) ?? (x.P.will < def.will ? `Dafür brauchst du ${def.will} Tatkraft` : !o ? 'Dafür gibt es gerade niemanden' : blocked(x, o));
    const go = h('button', { type: 'button', class: 'primary', disabled: !!no, onclick: () => this.act((A, G) => act(A, G, d)) }, o?.stat === undefined ? 'So machen wir es' : 'Würfeln');
    this.show(def.name, 'plan', h('p', {}, o?.hint ? plain(x.A, o.hint) : `${def.hint}.`), ...def.asks.map(field), no ? h('p', { class: 'no' }, plain(x.A, no)) : h('div', { class: 'risk' }, ...stakes(x, o!)),
      h('footer', {}, h('span', { class: 'will' }, 'Tatkraft ', pips(x.P.will, 4, 'Tatkraft'), def.will ? h('small', {}, `kostet ${def.will}`) : h('small', {}, 'kostet nichts')), go));
    if (!def.asks.length) this.focus(go);
  }

  /** Führt etwas aus und zeigt, was daraus wird. */
  private act(job: Parameters<Session['editStory']>[0], roll = true) { this.rolling = roll; this.s.editStory(job); if (!this.open()) this.close(); }

  private failed(x: Ctx, roll: Roll) {
    const n = x.P.luck, again = h('button', { type: 'button', class: 'primary', onclick: () => this.act((A, G) => settle(A, G, true)) }, 'Glück einsetzen, neu würfeln'), take = h('button', { type: 'button', class: 'toggle', onclick: () => this.act((A, G) => settle(A, G, false), false) }, 'So hinnehmen');
    const after = h('div', { class: 'after' }, h('p', { class: 'luck' }, 'Dein Glück ', pips(n, 5, 'Glück')), h('div', { class: 'buttons' }, again, take));
    this.fall(x.P.open!.deed ? DEEDS.find((d) => d.id === x.P.open!.deed!.id)!.name : plain(x.A, sceneOf(x, x.P.cards[0]).title), roll, after, again);
  }
  private result(A: Age, r: Result) {
    const next = h('button', { type: 'button', class: 'primary', onclick: () => { this.rolling = false; this.s.readResult(); if (!this.open()) this.close(); } }, 'Weiter'), after = h('div', { class: 'after' }, this.text(A, r.text), next);
    if (r.roll) this.fall(plain(A, r.title), r.roll, after, next); else { this.show(plain(A, r.title), 'result', after); this.focus(next); }
  }
  /** Der Würfel fällt, erst danach steht da, was es bedeutet. */
  private fall(title: string, roll: Roll, after: HTMLElement, button: HTMLElement) {
    const move = this.rolling;
    this.rolling = false;
    if (move) after.classList.add('soon');
    this.show(title, 'result', throwDie(roll, move, () => { after.classList.remove('soon'); if (this.d && after.isConnected) this.focus(button); }), after);
  }
}
