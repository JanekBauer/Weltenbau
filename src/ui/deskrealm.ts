/** Verwaltung: Stände, Gesetze und Lehen */
import { AREAS, actsOf, effectText } from '../core/history/acts';
import { backing, feelings, feudal, goalMood, moodWord, noBill, salary, support, sway, tribute } from '../core/history/estate';
import { NEXT, RANKS, bondOf, bondWord, lordTitle, lordsOf, menOf, rankOf, ties } from '../core/history/fiefs';
import { set } from '../core/history/manage';
import { MOST_WILL, POSTS, boni, booksOf, odds, type Ctx } from '../core/history/me';
import { CHARME, calledOf, rulerOf } from '../core/history/persons';
import { short } from './chart';
import { bar, button, count, deed, fold, gold, one, reasons, tone, type Desk } from './deskparts';
import { h } from './dom';
import { portrait } from './portrait';
import { pips } from './stage';
import { STRATA_COLORS } from './storypanel';

export function estates(x: Ctx): Node[] {
  const B = booksOf(x.P), R = x.land!, say = sway(x.A, R), all = backing(x);
  return [h('section', {}, h('div', { class: 'cols' }, h('p', {}, 'Jeder Stand hat eine eigene Meinung über dich. Wer zufrieden ist, zahlt mehr und bleibt ruhig. Mächtige Stände entscheiden mit, ob ein Gesetz durchkommt.'), h('div', { class: 'stack' }, h('div', { class: 'balance' }, bar(all, 100, tone(all)), h('b', {}, `Rückhalt ${Math.round(all)}`)), h('p', { class: 'hint' }, 'Die Stimmung aller Stände, gewichtet nach ihrem Einfluss.')))),
    h('div', { class: 'estates' }, ...feelings(x).map((why, i) => { const now = B.mood[i], goal = goalMood(why), d = Math.round(goal) - Math.round(now);
      return h('section', {}, h('h4', {}, h('i', { class: 'dot', style: `background:${STRATA_COLORS[i]}` }), x.A.strata[i], h('small', {}, `Einfluss ${Math.round(say[i] * 100)} %`)), h('div', { class: 'balance' }, bar(now, 100, tone(now)), h('b', {}, String(Math.round(now)))), h('p', {}, `${moodWord(now)[0].toUpperCase()}${moodWord(now).slice(1)}${Math.abs(d) < 2 ? ', und das bleibt so' : d > 0 ? `, steigt in den nächsten Jahren auf ${Math.round(goal)}` : `, sinkt in den nächsten Jahren auf ${Math.round(goal)}`}.`), reasons(why)); }))];
}

export function laws(W: Desk, x: Ctx): Node[] {
  const R = x.land!, B = booksOf(x.P), acts = actsOf(x.A, R), bill = B.bill;
  const pending = () => { const s = support(x, bill!.area, bill!.to), act = AREAS[bill!.area].acts[bill!.to], p = Math.round(odds(boni(x, CHARME, [['Geworben', bill!.push]]), s.dc) * 100);
    return h('section', { class: 'bill' }, h('h3', {}, `Im Rat: ${act.name}`), h('div', { class: 'stock' }, h('span', {}, 'Beratungen ', pips(bill!.step, s.steps, 'Beratungen'))), h('p', {}, `Jedes Jahr würfelst du auf Charme gegen ${s.dc}. Die Aussicht liegt gerade bei ${p} %. Nach ${s.steps} Erfolgen gilt das Gesetz.`), stance(x, s.stance), h('div', { class: 'buttons' }, deed(W, x, 'gesetz', 'Dafür werben'), button(W, 'zurueck', 'Vorschlag zurückziehen', () => W.edit((q) => set.drop(q))))); };
  return [h('section', {}, h('p', {}, x.R ? 'In jedem Bereich gilt genau eine Regel. Schlägst du eine neue vor, wird im Rat darüber beraten. Je mehr Stände dafür sind, desto leichter kommt sie durch.' : `Diese Gesetze gelten in ${R.name}. Ändern kann sie nur, wer auf dem Thron sitzt.`)), ...(bill ? [pending()] : []),
    h('div', { class: 'laws' }, ...AREAS.map((a, i) => { const now = a.acts[acts[i]]; return fold(W, `recht${i}`, [h('b', {}, a.name), h('span', {}, now.name)], h('p', { class: 'hint' }, `${a.hint}.`),
      ...a.acts.map((act, k) => { const on = k === acts[i], no = x.R ? noBill(x, i, k) : undefined, s = on ? undefined : support(x, i, k), p = s && Math.round(odds(boni(x, CHARME), s.dc) * 100);
        return h('div', { class: `law${on ? ' on' : ''}` }, h('h4', {}, act.name, on ? h('small', {}, 'gilt') : s ? h('small', {}, `${s.pro} % sind dafür`) : null), h('p', {}, act.hint), h('span', { class: 'chips' }, ...effectText(act.gives).map((e) => h('span', { class: e.good ? '' : 'low' }, e.text))), s ? stance(x, s.stance) : null,
          on || !x.R ? null : no ? h('small', { class: 'why' }, no) : h('div', { class: 'buy' }, button(W, `gesetz${i}-${k}`, 'Vorschlagen', () => W.edit((q) => set.bill(q, i, k))), h('small', {}, `${p} % Aussicht je Beratung, ${s!.steps} Erfolge nötig`))); })); }))];
}
/** Wer für und wer gegen ein Gesetz ist */
function stance(x: Ctx, list: number[]): Node | null {
  const l = list.map((v, i) => [x.A.strata[i], v] as const).filter(([, v]) => Math.abs(v) > 0.12).sort((a, b) => b[1] - a[1]);
  return l.length ? h('span', { class: 'chips votes' }, ...l.map(([n, v]) => h('span', { class: v < 0 ? 'low' : '' }, `${n} ${v > 0.6 ? 'sehr dafür' : v > 0 ? 'dafür' : v < -0.6 ? 'sehr dagegen' : 'dagegen'}`))) : null;
}

const will = (x: Ctx) => h('div', { class: 'stock' }, h('span', { title: 'Jedes Jahr kommen zwei dazu. Jede Tat kostet davon.' }, 'Tatkraft ', pips(x.P.will, MOST_WILL, 'Tatkraft')));
export function vassals(W: Desk, x: Ctx): Node[] {
  const { A, P, R, H, m, own } = x, B = booksOf(P), rank = R ? 4 : rankOf(A, m.id, own), list = H ? lordsOf(A, H.id, m.id) : [], king = !R && H ? rulerOf(A, H) : undefined;
  const mine = () => h('section', {}, h('h3', {}, 'Dein Weg nach oben'), h('ol', { class: 'ladder' }, ...[...RANKS.map((r) => r[m.sex]), 'Eigener Thron'].map((n, i) => h('li', { class: i < rank ? 'past' : i === rank ? 'now' : '', 'aria-current': i === rank ? 'step' : undefined }, n))),
    rank < 3 ? h('p', {}, `${RANKS[rank + 1][m.sex]} zu werden, ist der nächste Schritt. ${NEXT[rank]}`) : h('p', {}, 'Höher kommst du nur mit einer Krone: Sag dich los, stürze den Thron oder erbe ihn.'),
    will(x), h('div', { class: 'acts' }, deed(W, x, 'dienst', 'Dem Hof dienen'), deed(W, x, 'lehen', 'Um eine Stadt bitten'), deed(W, x, 'kaufen', 'Eine Stadt kaufen'), deed(W, x, 'hofamt', 'Um ein Hofamt bewerben'), deed(W, x, 'fehde', 'Fehde erklären'), deed(W, x, 'verleumden', 'Rivalen anschwärzen'), deed(W, x, 'lossagen', 'Dich lossagen'), deed(W, x, 'umsturz', 'Den Umsturz planen')));
  const court = () => h('section', {}, h('h3', {}, H ? `Am Hof von ${H.name}` : 'Ohne Hof'), king ? h('div', { class: 'meet' }, portrait(A, king, 58), h('p', {}, h('b', {}, calledOf(king)), h('small', {}, own.length ? `verlangt ${Math.round(tribute(P) * 100)} % deiner Einnahmen. Mit mehr Gunst wird es weniger` : 'hat dir noch kein Land gegeben'))) : null,
    H ? h('div', { class: 'balance' }, bar(P.favor, 10, P.favor >= 6 ? 'good' : P.favor < 2 ? 'poor' : ''), h('b', {}, `Gunst ${one(P.favor)} von 10`)) : null,
    h('dl', { class: 'facts' }, ...(B.post !== undefined ? [h('dt', {}, 'Dein Hofamt'), h('dd', {}, `${POSTS[B.post][m.sex]}, ${gold(salary(x))} im Jahr`)] : []), h('dt', {}, 'Haustruppen'), h('dd', {}, short(B.guard))));
  const lord = ({ p, l }: (typeof list)[number]) => { const b = bondOf(x, p.id); return h('section', { class: 'lord' }, h('div', { class: 'meet' }, h('button', { type: 'button', class: 'face', 'aria-label': `Seite von ${calledOf(p)} öffnen`, onclick: () => W.go({ kind: 'person', id: p.id }) }, portrait(A, p, 58)), h('p', {}, h('b', {}, lordTitle(A, p, l)!), h('small', {}, `${calledOf(p)}, ${count(l.length, 'eine Stadt', 'Städte')}, ${short(menOf(l))} Soldaten`))),
    h('div', { class: 'balance' }, bar(b, 100, tone(b)), h('b', {}, bondWord(b))), fold(W, `lehn${p.id}`, ['Gründe und Schritte'], reasons(ties(x, p)), h('p', { class: 'hint' }, `Hält ${l.slice(0, 8).map((c) => c.name).join(', ')}${l.length > 8 ? ' und mehr' : ''}.`), h('div', { class: 'acts' }, deed(W, x, 'umwerben', 'Umwerben', { who: p.id }), R ? deed(W, x, 'entziehen', 'Lehen zurückfordern', { who: p.id }) : deed(W, x, 'fehde', 'Fehde erklären', { who: p.id })))); };
  return [...(R ? [h('section', {}, h('p', {}, feudal(R) ? 'Lehnsleute verwalten Städte für dich. Das entlastet deine Ämter, aber sie zahlen nur Abgaben und stellen eigene Truppen. Wer dir nicht mehr traut, fällt ab.' : 'In dieser Regierungsform vergibt der Hof selten Land. Du kannst es trotzdem tun.'), will(x), h('div', { class: 'acts' }, deed(W, x, 'belehnen', 'Land als Lehen vergeben'), deed(W, x, 'hoftag', 'Einen Hoftag abhalten')))] : [h('div', { class: 'cols' }, mine(), court())]),
    h('h3', {}, R ? 'Deine Lehnsleute' : 'Andere Große am Hof'), list.length ? h('div', { class: 'lords' }, ...list.map(lord)) : h('p', { class: 'hint' }, R ? 'Alle Städte gehören dir selbst.' : 'Außer dir hat hier niemand eigenes Land.')];
}
