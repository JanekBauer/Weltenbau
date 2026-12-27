/** Verwaltung: Haushalt und Waren */
import { BORDER, CLERKS, COURT, DUES, TAXES, TOLLS, WANTS, capacity, dear, moodWord, stored, type Ledger, type Line } from '../core/history/estate';
import { troopName, troopsOf } from '../core/history/troops';
import { set } from '../core/history/manage';
import { booksOf, wealthOf, type Ctx } from '../core/history/me';
import { GOODS, needOf } from '../core/history/trade';
import type { Realm } from '../core/history/types';
import { armyBar } from './army';
import { bar, button, gold, plus, select, steps, type Desk } from './deskparts';
import { short } from './chart';
import { choice } from './dialogs';
import { h } from './dom';
import { names } from './storytext';

const COURTS = ['Wasser und Brot. Der Adel rümpft die Nase, die Bauern freut es.', 'So wie es sich gehört.', 'Feste und Musik. Adel und Ansehen wachsen.', 'Man spricht in fernen Ländern davon. Und über die Rechnung.'];
const SCRIBES = ['Wenig Kosten, wenig Amtskraft.', 'So wie überall.', 'Mehr Amtskraft für mehr Geld.', 'Für sehr große Länder. Sehr teuer.'];
const LEVIES = ['Klein', 'Üblich', 'Groß'], LEVY = ['Kostet wenig und schont das Volk.', 'So wie überall.', 'Viele Soldaten, viele Kosten, und das Volk stellt sie ungern.'];

/** Womit das Heer kämpft, und der Weg zur Aufstellung */
function troops(W: Desk, x: Ctx, R: Realm): Node {
  const mix = troopsOf(x.A, R), k = x.A.cultures[R.culture], most = [...mix.keys()].filter((i) => mix[i] > 0.04).sort((a, b) => mix[b] - mix[a]).slice(0, 3);
  return h('div', { class: 'mix' }, armyBar(mix), h('p', { class: 'hint' }, `${short(R.army)} Leute unter Waffen, vor allem ${names(most.map((i) => troopName(x.A, k, i)))}. Kasernen, Schmieden und Viehweiden verändern, wer bei dir dient.`), button(W, 'aufstellung', 'Aufstellung ändern', () => W.go({ kind: 'reich', id: R.id })));
}
export function purse(W: Desk, x: Ctx, l: Ledger): Node[] {
  const { A, P, R } = x, B = booksOf(P), have = wealthOf(x), most = Math.max(1, ...l.in.map((q) => q.v), ...l.out.map((q) => q.v));
  const rows = (list: Line[], look: string) => h('div', { class: 'money' }, ...[...list].sort((a, b) => b.v - a.v).map((q) => h('div', { title: q.hint }, h('span', {}, q.name), h('b', {}, gold(q.v)), bar(q.v, most, look))));
  const paid = (id: string) => l.in.find((q) => q.id === id)?.v ?? 0, tax = ['adel', 'klerus', 'buerger', 'handwerker', 'bauern'];
  const all = B.tax.slice(0, 5).every((v) => v === B.tax[0]) ? B.tax[0] : -1, quick = choice('Für alle zugleich', TAXES.map((t, i): [string, string] => [String(i), t]).slice(1, 4), String(all), (v) => W.edit((q) => { for (let i = 0; i < 5; i++) set.tax(q, i, +v); }));
  for (const i of quick.el.querySelectorAll('input')) { if (all < 1 || all > 3) i.checked = false; i.disabled = !W.free; i.dataset.k = `alle${i.value}`; }
  const room = Math.max(0, l.limit - B.debt), part = (f: number) => Math.round(room * f);
  return [h('div', { class: 'cols' },
    h('section', {}, h('h3', {}, 'Einnahmen im Jahr'), rows(l.in, 'good'), h('p', { class: 'sumline' }, 'Zusammen', h('b', {}, gold(l.gross))),
      h('h3', {}, 'Ausgaben im Jahr'), rows(l.out, 'poor'), h('p', { class: 'sumline' }, 'Zusammen', h('b', {}, gold(l.gross - l.net))),
      h('p', { class: 'sumline total' }, l.net < 0 ? 'Es fehlen jedes Jahr' : 'Es bleiben jedes Jahr', h('b', { class: l.net < 0 ? 'low' : '' }, plus(l.net))),
      B.vault ? h('p', { class: 'hint' }, `Neben deinem Schatz liegen ${gold(B.vault)} Gold im alten Kronschatz. Er ist versiegelt und gehört dem Reich, nicht dir.`) : null),
    h('section', {}, h('h3', {}, 'Steuern'), h('p', { class: 'hint' }, 'Hohe Steuern bringen mehr Gold und schlechte Laune. Wer dich mag, zahlt mehr.'), quick.el,
      ...tax.map((id, i) => steps(W, `steuer${i}`, A.strata[i], `zahlt ${gold(paid(id))}, ist ${moodWord(B.mood[i])}`, TAXES, B.tax[i], (v) => W.edit((q) => set.tax(q, i, v)), bar(B.mood[i], 100, B.mood[i] >= 58 ? 'good' : B.mood[i] < 38 ? 'poor' : ''))),
      h('h3', {}, 'Zölle'), steps(W, 'marktzoll', 'Marktzoll', `bringt ${gold(paid('marktzoll'))}. Trifft vor allem die Bürger`, TOLLS, B.toll[0], (v) => W.edit((q) => set.toll(q, 0, v))),
      R ? steps(W, 'grenzzoll', 'Grenzzoll', `bringt ${gold(paid('grenzzoll'))}. ${B.toll[1] === 0 ? 'Der Handel mit anderen Reichen blüht' : B.toll[1] > 1 ? `Fremde Waren kosten ${BORDER[B.toll[1]] > 3 ? 'viel ' : ''}mehr` : 'So wie überall'}`, TOLLS, B.toll[1], (v) => W.edit((q) => set.toll(q, 1, v))) : null),
    h('section', {}, h('h3', {}, 'Ausgaben steuern'), steps(W, 'hof', 'Hofhaltung', COURTS[B.court], COURT, B.court, (v) => W.edit((q) => set.court(q, v))), steps(W, 'schreiber', 'Beamte', SCRIBES[B.clerks], CLERKS, B.clerks, (v) => W.edit((q) => set.clerks(q, v))),
      steps(W, 'heer', R ? 'Heer' : 'Haustruppen', LEVY[P.levy + 1], LEVIES, P.levy + 1, (v) => W.edit((q) => set.levy(q, v - 1))), R ? troops(W, x, R) : null,
      x.lent.length ? steps(W, 'abgaben', 'Abgaben der Lehnsleute', `bringen ${gold(paid('lehen'))}. Je mehr du verlangst, desto kühler werden sie`, DUES, B.dues, (v) => W.edit((q) => set.dues(q, v))) : null,
      h('h3', {}, 'Kredit'), h('p', { class: 'hint' }, `Bankiers leihen dir bis zu ${gold(l.limit)} Gold zu ${(l.rate * 100).toLocaleString('de-DE', { maximumFractionDigits: 1 })} % Zinsen im Jahr. Bankhäuser machen beides besser.`),
      h('p', { class: 'sumline' }, 'Deine Schulden', h('b', { class: B.debt > 1 ? 'low' : '' }, gold(B.debt))),
      h('div', { class: 'buttons' }, ...(room > 50 ? ([[0.25, 'Ein wenig leihen'], [1, 'Alles leihen']] as const).map(([f, n]) => button(W, `leihen${f}`, `${n}, ${gold(part(f))}`, () => W.edit((q) => set.borrow(q, part(f))))) : []),
        ...(B.debt > 1 ? [button(W, 'tilgen', have >= B.debt ? `Alles zurückzahlen, ${gold(B.debt)}` : `Zurückzahlen, ${gold(Math.max(0, have * 0.8))}`, () => W.edit((q) => set.repay(q, have >= B.debt ? B.debt : have * 0.8)), { off: have < 1 && 'Dein Schatz ist leer' })] : []))))];
}

const ORDERS: [number, string][] = [[0, 'Nichts tun'], [1, 'Einlagern'], [2, 'Verkaufen']];
const cheap = (f: number) => (f > 3 ? 'unbezahlbar' : f > 1.8 ? 'sehr teuer' : f > 1.2 ? 'teuer' : f > 0.8 ? 'üblich' : f > 0.45 ? 'günstig' : 'spottbillig');
export function goods(W: Desk, x: Ctx): Node[] {
  const { A, P, R, own } = x, B = booksOf(P), full = stored(P), room = capacity(x), sum = (f: (c: (typeof own)[number]) => number) => own.reduce((s, c) => s + f(c), 0);
  const list = GOODS.map((g, i) => ({ g, i, made: sum((c) => (c.made[i] ?? 0) + (c.extra?.[i] ?? 0)), need: sum((c) => needOf(c, i)), f: dear(x, i) }));
  const row = ({ g, i, made, need, f }: (typeof list)[number]) => {
    const who = A.strata.filter((_, k) => WANTS[k]?.includes(i)), cover = made / Math.max(0.01, need);
    const ban = h('input', { type: 'checkbox', checked: B.bans.includes(i), disabled: !W.free, 'data-k': `sperre${i}`, onchange: () => W.edit((q) => set.ban(q, i, ban.checked)) });
    return h('div', { class: 'ware' }, h('h4', {}, h('i', { class: 'dot', style: `background:${g.color}` }), g.name, h('small', { class: f > 1.8 ? 'low' : '' }, cheap(f))),
      h('p', {}, cover >= 1.15 ? 'Mehr, als deine Städte brauchen' : cover > 0.85 ? 'Reicht gerade so' : made > 0.05 ? `Deckt ${Math.round(cover * 100)} % des Bedarfs` : 'Kommt nur aus der Ferne', bar(Math.min(1.5, cover), 1.5, cover >= 0.85 ? 'good' : 'poor')),
      h('p', { class: 'hint' }, who.length ? `Wichtig für ${names(who)}` : ''),
      h('div', { class: 'store' }, h('span', {}, B.stock[i] > 0.05 ? `Im Lager: ${gold(B.stock[i] * g.base)} Gold wert` : 'Nichts im Lager'), select(W, `lager${i}`, `Was mit ${g.name} geschehen soll`, ORDERS, B.orders[i], (v) => W.edit((q) => set.order(q, i, v)), true)),
      R ? h('label', { class: 'check' }, ban, h('span', {}, 'Ausfuhr verbieten')) : null);
  };
  return [h('section', {}, h('div', { class: 'cols' }, h('div', { class: 'stack' }, h('p', {}, 'Lagere ein, was billig ist, und verkaufe, wenn es teuer wird. Getreide aus deinen Lagern geht bei Hunger von selbst an die Städte.'), R ? h('p', { class: 'hint' }, 'Verbietest du die Ausfuhr einer Ware, bleibt sie im Land und wird billiger. Die Händler verdienen dann weniger.') : null),
    h('div', { class: 'stack' }, h('div', { class: 'balance' }, bar(full, Math.max(1, room), full > room * 0.95 ? 'poor' : 'good'), h('b', {}, `Lager ${Math.round((full / Math.max(1, room)) * 100)} % voll`)), h('p', { class: 'hint' }, `Platz für Waren im Wert von ${gold(room)} Gold. Kornspeicher schaffen mehr. Getreide, Fisch und Vieh verderben mit der Zeit.`)))),
    h('div', { class: 'wares' }, ...list.map(row))];
}
