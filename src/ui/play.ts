/** Die Seite der gespielten Person: was sie kann, was sie tun kann, was ansteht und wer zu ihr gehört. */
import { annals } from '../core/history/annals';
import { DEEDS, GROUPS, kidsOf, type DeedDef } from '../core/history/deeds';
import { MOST_LUCK, MOST_WILL, PLANS, booksOf, coins, deputy, fit, myWars, waiting, type Ctx, type Play } from '../core/history/me';
import { TRAITS, ageOf, by, calledOf, fullName, grown, heirs, inherits, kinWord, lifeOf, mateOf, person, seatOf, type Person } from '../core/history/persons';
import { command, endPlay, evenTax, goalOf, rule, sceneOf } from '../core/history/play';
import { backing, crews, ledger, moodWord, tribute } from '../core/history/estate';
import { NEXT, RANKS, holdings, lordTitle, rankOf } from '../core/history/fiefs';
import { citiesOf } from '../core/history/politics';
import type { Age, Realm } from '../core/history/types';
import { short } from './chart';
import { councilFields } from './desk';
import { count, gold, plus } from './deskparts';
import { choice } from './dialogs';
import { die } from './dice';
import { h, nf } from './dom';
import { fameWord, personRow, station, titleFor, values } from './family';
import { portrait } from './portrait';
import { look, pips } from './stage';
import type { StoryPanel } from './storypanel';
import { names, plain, rich } from './storytext';

const years = (n: number) => (n === 1 ? 'ein Jahr' : `${n} Jahre`);
/** Wie die gespielte Person gerade heißt und was sie ist */
export function role(A: Age): { p: Person; seat?: Realm; land?: string; title: string; short: string } | undefined {
  const p = person(A, A.play?.who), seat = p && seatOf(A, p), own = p && !seat ? holdings(A, p.id) : [];
  return p ? { p, seat, ...(own.length ? { land: `${count(own.length, 'eine Stadt', 'Städte')} in ${A.realms[p.at]?.name ?? 'der Fremde'}` } : {}), title: seat ? `${titleFor(seat, p)} ${calledOf(p)}` : own.length ? `${RANKS[rankOf(A, p.id)][p.sex]} ${calledOf(p)}` : calledOf(p), short: calledOf(p) } : undefined;
}
/** Wer bisher gespielt wurde */
function past(P: StoryPanel, A: Age, play: Play) {
  const N = annals(P.s.story, A);
  return h('ol', { class: 'reigns' }, ...[...play.line].reverse().map(([id, from, to]) => { const p = N.get(id); return h('li', {}, h('span', { class: 'when' }, `${from}${to === undefined ? ' bis heute' : `–${to}`}`), h('p', {}, p ? P.ref('person', id, fullName(p)) : 'Unbekannt', p ? `, ${station(A, p)}` : '')); }));
}
const leave = (P: StoryPanel) => h('button', { type: 'button', class: 'toggle', disabled: P.s.busy !== 'nein', onclick: () => { P.s.editStory(endPlay); P.act.said?.('Du hast die Rolle verlassen, die Welt entscheidet wieder selbst. Rückgängig holt deine Rolle zurück.'); P.act.open(null); } }, 'Rolle verlassen');

export function playPage(P: StoryPanel, A: Age): HTMLElement[] {
  const s = P.s, play = A.play!, free = s.busy === 'nein', me = role(A);
  if (play.over) {
    return [h('section', { class: 'place' }, P.head(h('h2', {}, play.last?.title ?? 'Das Ende deines Hauses')), h('p', {}, ...rich(A, play.last?.text ?? 'Aus deiner Familie lebt niemand mehr.', P.act.open)),
      P.facts([['Gespielt', years(A.year - play.line[0][1])], ['Generationen', nf.format(play.line.length)], ['Erreichte Ziele', nf.format(play.done)]]),
      h('button', { type: 'button', class: 'primary', disabled: !free, onclick: () => P.act.begin?.() }, 'Ein neues Leben beginnen'), leave(P)), h('section', {}, h('h2', {}, 'Deine Leute'), past(P, A, play))];
  }
  const x = look(s);
  if (!me || !x) return [h('section', { class: 'place' }, P.head(h('h2', {}, me?.title ?? 'Deine Rolle')), h('p', { class: 'hint' }, 'Einen Moment, das Land wird noch berechnet.'))];
  const { m, R } = x, wait = waiting(A), g = deputy(A, m, R), hurt = (play.hurt ?? 0) - A.year, x_ = A.houses![m.house], quirks = m.traits.map((i) => TRAITS[i].name);
  const meta = h('p', { class: 'meta' }, R ? 'Herrscht über ' : x.H ? 'Am Hof von ' : 'Ohne Hof');
  if (R ?? x.H) meta.append(P.ref('reich', (R ?? x.H)!.id, (R ?? x.H)!.name));
  meta.append(`, Jahr ${A.year}`);
  return [
    h('section', { class: 'place myrole' }, P.head(h('h2', {}, me.title)), meta,
      h('div', { class: 'withshield bust' }, h('button', { type: 'button', class: 'face', title: 'Seite mit Familie und Chronik öffnen', 'aria-label': `Seite von ${calledOf(m)} öffnen`, onclick: () => P.act.open({ kind: 'person', id: m.id }) }, portrait(A, m, 92)),
        h('p', {}, `${years(ageOf(A, m)).replace(/^ein /, '1 ')} alt, Haus `, P.ref('haus', x_.id, x_.name), `. ${quirks.length ? `Du bist ${names(quirks)}. ` : ''}${g ? `Bis du erwachsen bist, führt ${calledOf(g)} die Regentschaft. ` : grown(A, m) ? '' : 'Du bist noch ein Kind. '}${hurt > 0 ? `Eine Verletzung plagt dich noch ${years(hurt)}. ` : ageOf(A, m) > lifeOf(A, m) * 0.8 ? 'Das Alter macht sich bemerkbar. ' : ''}`)),
      values(m),
      h('div', { class: 'stock' }, h('span', { title: 'Jedes Jahr kommen zwei dazu. Jede Tat kostet davon.' }, 'Tatkraft ', pips(play.will, MOST_WILL, 'Tatkraft')), h('span', { title: 'Jeder Punkt erlaubt dir, einen misslungenen Wurf zu wiederholen. Neue Punkte bringen erreichte Ziele.' }, 'Glück ', pips(play.luck, MOST_LUCK, 'Glück'))),
      P.facts([['Schatz', R ? (R.gold < 0 ? h('span', { class: 'low' }, `${short(-R.gold)} Schulden`) : `${short(R.gold)} Gold`) : null], ['Heer', R ? short(R.army) : null], ['Städte', R ? nf.format(R.cities) : null], ['Stimmung im Land', R ? temper(P, A, R) : null], ['Ansehen', `${fameWord(x_.fame)} (${Math.round(x_.fame)})`], ['Dein Geld', !R ? coins(Math.max(0, booksOf(play).purse)) : null], ['Lehen', x.own.length && !R ? count(x.own.length, 'eine Stadt', 'Städte') : null], ['Haustruppen', !R && booksOf(play).guard > 1 ? short(booksOf(play).guard) : null], ['Gunst am Hof', !R && x.H ? pips(Math.round(play.favor), 10, 'Gunst') : null]]),
      ...(wait ? [h('div', { class: 'await' }, h('p', {}, play.open ? 'Ein Wurf ist misslungen. Du kannst noch eingreifen.' : plain(A, sceneOf(x, play.cards[0]).title)), h('button', { type: 'button', class: 'primary', disabled: !free, onclick: () => P.act.stage?.open() }, 'Entscheiden'))]
        : [h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'primary', disabled: !free, onclick: () => P.act.next?.() }, 'Nächstes Jahr'), h('button', { type: 'button', class: 'toggle', onclick: () => (free ? P.act.skip?.() : s.stop()) }, free ? 'Bis etwas geschieht' : 'Anhalten'), x.land || x.H ? h('button', { type: 'button', class: 'toggle', title: 'Haushalt, Städte, Bauten, Waren, Stände, Gesetze und Lehen (Taste M)', onclick: () => P.act.desk?.() }, 'Verwaltung') : null)]),
      ...(play.news.length ? [h('h3', {}, 'Was sich tat'), h('ul', { class: 'tidings' }, ...play.news.map(([t, r]) => h('li', { class: r ? (r.ok ? 'ok' : 'bad') : '' }, r ? die(r.die, 34) : h('i', {}), h('p', {}, ...rich(A, t, P.act.open)))))] : [])),
    h('section', { class: 'deeds' }, h('h2', {}, 'Was willst du tun?'), h('p', { class: 'hint' }, wait ? 'Erst wartet noch eine Entscheidung auf dich.' : play.will ? 'Jede Tat kostet Tatkraft. Wie gut sie gelingt, entscheidet der Würfel.' : 'Deine Tatkraft ist aufgebraucht. Im nächsten Jahr geht es weiter.'),
      ...GROUPS.flatMap(([id, name]) => { const list = DEEDS.filter((d) => d.group === id && d.fits(x)); return list.length ? [P.edit(`taten-${id}`, id === 'reich' && !R ? (x.land ? 'Dein Land' : 'Am Hof') : name, ...list.map((d) => deedButton(P, x, d, free && !wait)))] : []; })),
    ...plotSection(P, x, free && !wait), ...fronts(P, x), throne(P, x), aims(x), kin_(P, x),
    h('section', {}, h('h2', {}, 'Deine Geschichte'), past(P, A, play), leave(P)),
  ];
}

function deedButton(P: StoryPanel, x: Ctx, d: DeedDef, free: boolean) {
  const no = d.off?.(x) ?? (x.P.will < d.will ? `Braucht ${d.will} Tatkraft` : undefined);
  return h('button', { type: 'button', class: 'deed', disabled: !free || !!no, onclick: () => P.act.stage?.deed(d.id) }, h('span', {}, d.name, h('small', { class: no ? 'no' : '' }, no ? plain(x.A, no) : d.hint)), pips(d.will, d.will, 'Tatkraft'));
}
/** Wie ruhig es im Reich ist, mit der unruhigsten Stadt */
function temper(P: StoryPanel, A: Age, R: Realm): Node | string {
  const l = citiesOf(A, R.id), worst = l.reduce((a, b) => (b.unrest > a.unrest ? b : a), l[0]), all = l.reduce((a, c) => a + c.unrest, 0) / Math.max(1, l.length);
  if (!worst || worst.unrest < 0.45) return all < 0.15 ? 'zufrieden' : 'ruhig';
  if (l.length === 1) return worst.unrest > 0.75 ? h('span', { class: 'low' }, 'kurz vor dem Aufstand') : 'unruhig';
  return h('span', { class: worst.unrest > 0.75 ? 'low' : '' }, all > 0.5 ? 'überall Unruhe, am meisten in ' : worst.unrest > 0.75 ? 'kurz vor dem Aufstand in ' : 'Murren in ', P.ref('stadt', worst.id, worst.name));
}
function plotSection(P: StoryPanel, x: Ctx, free: boolean): HTMLElement[] {
  const q = x.P.plot, v = person(x.A, q?.who), c = q?.city === undefined ? undefined : x.A.cities[q.city];
  if (!q) return [];
  return [h('section', {}, h('h2', {}, 'Heimliches Vorhaben'), h('p', {}, q.id === 'mord' ? 'Ihr plant einen Mord an ' : q.id === 'umsturz' ? 'Ihr plant den Sturz von ' : 'Ihr wiegelt eine Stadt auf: ', v ? P.ref('person', v.id, calledOf(v)) : c ? P.ref('stadt', c.id, c.name) : '', '.'),
    h('div', { class: 'stock' }, h('span', {}, 'Vorbereitung ', pips(q.step, 4, 'Vorbereitung')), h('span', { class: 'risky' }, 'Verdacht ', pips(q.seen, 3, 'Verdacht'))),
    h('p', { class: 'hint' }, 'Jedes Jahr würfelst du auf List oder Charme, ob ihr weiterkommt. Wächst der Verdacht auf drei, fliegt alles auf.'),
    h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'primary', disabled: !free || x.P.will < 1, onclick: () => P.act.stage?.deed('zuschlagen') }, 'Zuschlagen'), h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => P.act.stage?.deed('abblasen') }, 'Abblasen')))];
}
function fronts(P: StoryPanel, x: Ctx): HTMLElement[] {
  const wars = myWars(x.A, x.R);
  if (!wars.length) return [];
  return [h('section', {}, h('h2', {}, 'Im Krieg'), ...wars.flatMap((w) => {
    const side = w.sides[0].includes(x.R!.id) ? 0 : 1, mine = side ? -w.score : w.score, plan = x.P.fronts[w.id]?.plan ?? 0;
    return [h('div', { class: 'front' }, P.ref('krieg', w.id, plain(x.A, w.name)), h('p', { class: 'hint' }, `Seit ${years(Math.max(1, x.A.year - w.start))}, ${mine >= 1 ? 'du bist im Vorteil' : mine <= -1 ? 'es steht schlecht' : 'noch ist alles offen'}. Gegner: `, ...w.sides[1 - side].flatMap((id, i) => [i ? ', ' : '', P.ref('reich', id, x.A.realms[id].name)]), '.'),
      P.pick(`sp-plan${w.id}`, 'Schlachtplan', PLANS.map((p, i): [number, string] => [i, p.name]).filter(([i]) => i !== 1 || plan === 1 || fit(x)), plan, (v) => P.s.editStory((B) => command(B, w.id, v))), h('p', { class: 'hint' }, PLANS[plan].hint))];
  }))];
}
const TAXES = ['Das Volk atmet auf, der Schatz wächst langsamer.', 'So wie überall.', 'Mehr Gold, aber die Städte murren.'], LEVIES = ['Ein kleines Heer, das wenig kostet.', 'So wie überall.', 'Ein großes Heer. Es kostet mehr, und das Volk stellt die Leute ungern.'];
/** Kurzfassung der Verwaltung: Haushalt, Steuern, Heer und Rat. Alles Weitere steht im eigenen Fenster. */
function throne(P: StoryPanel, x: Ctx) {
  const { A, R } = x, play = x.P, B = booksOf(play), free = P.s.busy === 'nein', desk = h('button', { type: 'button', class: 'toggle', onclick: () => P.act.desk?.() }, 'Verwaltung öffnen');
  if (!x.land) return h('section', { class: 'throne' }, h('h2', {}, 'Dein Weg nach oben'), h('p', {}, x.H ? `Noch hast du kein eigenes Land. Mit genug Gunst am Hof bekommst du eine Stadt als Lehen und wirst ${RANKS[1][x.m.sex]}.` : 'Ohne Hof und ohne Land bist du ganz auf dich gestellt.'), x.H ? desk : null);
  const l = ledger(x), tax = evenTax(play), rank = R ? 4 : rankOf(A, x.m.id, x.own), all = backing(x);
  const pick = (label: string, value: string, texts: [string, string][], save: (v: number) => void) => { const c = choice(label, texts, value, (v) => save(+v)); if (!free) for (const i of c.el.querySelectorAll('input')) i.disabled = true; return c.el; };
  return h('section', { class: 'throne' }, h('h2', {}, R ? 'Regieren' : `Dein Land: ${lordTitle(A, x.m, x.own)}`), !R && rank < 3 ? h('p', { class: 'hint' }, `Nächster Rang: ${RANKS[rank + 1][x.m.sex]}. ${NEXT[rank]}`) : null,
    P.facts([['Einnahmen im Jahr', gold(l.gross)], ['Es bleiben', h('span', { class: l.net < 0 ? 'low' : '' }, plus(l.net))], ['Rückhalt', `${Math.round(all)}, ${moodWord(all)}`], ['Baustellen', B.queue.length ? `${Math.min(B.queue.length, crews(x))} von ${crews(x)} in Arbeit` : 'keine'], ['Ämter', l.office.need > l.office.has ? h('span', { class: 'low' }, 'überlastet') : 'schaffen ihre Arbeit'], ['Der Hof verlangt', R ? null : `${Math.round(tribute(play) * 100)} %`]]), desk,
    pick('Steuern', tax === undefined ? 'x' : String(tax), [['-1', 'Niedrig'], ['0', 'Üblich'], ['1', 'Hoch'], ...(tax === undefined ? [['x', 'Je Stand']] as [string, string][] : [])], (v) => { if (Number.isFinite(v)) P.s.editStory((C) => rule(C, v)); }), h('p', { class: 'hint' }, tax === undefined ? 'Jeder Stand zahlt etwas anderes. Eine Auswahl hier gilt wieder für alle.' : TAXES[tax + 1]),
    pick(R ? 'Heer' : 'Haustruppen', String(play.levy), [['-1', 'Klein'], ['0', 'Üblich'], ['1', 'Groß']], (v) => P.s.editStory((C) => rule(C, undefined, v))), h('p', { class: 'hint' }, LEVIES[play.levy + 1]),
    P.edit('rat', 'Dein Rat', h('p', { class: 'hint' }, 'Gute Berater geben dir bei passenden Würfen einen Zuschlag. Der Marschall führt außerdem dein Heer.'), ...(councilFields(x, (i, label, options, value, save) => P.pick(`rat${i}`, label, options, value, save), (job) => P.s.editStory(job)) as HTMLElement[])));
}
function aims(x: Ctx) {
  const list = x.P.goals.flatMap(([id, n]) => { const g = goalOf(id); return g ? [{ text: g.text(n), now: Math.max(0, g.now(x)), n }] : []; });
  return h('section', {}, h('div', { class: 'between' }, h('h2', {}, 'Ziele'), h('span', { class: 'meta' }, `${x.P.done} erreicht`)), h('p', { class: 'hint' }, 'Jedes erreichte Ziel bringt einen Punkt Glück und Ansehen.'),
    h('ul', { class: 'aims' }, ...list.map((g) => h('li', {}, h('p', {}, g.text), g.n > 1 && h('span', { class: 'num' }, `${short(g.now)} von ${short(g.n)}`), g.n > 1 && h('span', { class: 'gauge', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.min(100, (g.now / g.n) * 100)}%` }))))));
}
function kin_(P: StoryPanel, x: Ctx) {
  const { A, m, R } = x, mate = mateOf(A, m), kids = kidsOf(x), line = R && inherits(R.gov) ? heirs(A, R, m) : [], next = line[0];
  const row = (p: Person, info: string) => personRow(P, A, p, info);
  return h('section', {}, h('h2', {}, 'Deine Familie'),
    ...(R && inherits(R.gov) ? [h('p', { class: next ? '' : 'no' }, ...(next ? ['Nach dir erbt ', P.ref('person', next.id, calledOf(next)), kinWord(next, m) ? `, ${by(next, 'dein', 'deine')} ${kinWord(next, m)}.` : '.'] : ['Es gibt niemanden, der nach dir erben könnte.']))] : []),
    h('div', { class: 'list' }, ...(mate ? [row(mate, by(mate, 'Dein Ehemann', 'Deine Ehefrau'))] : []), ...kids.map((k) => row(k, `${by(k, 'Dein Sohn', 'Deine Tochter')}${k.bast ? ', unehelich' : ''}${k === next ? ', erbt als Nächstes' : seatOf(A, k) ? `, herrscht in ${seatOf(A, k)!.name}` : mateOf(A, k) ? ', verheiratet' : ''}`))),
    ...(mate || kids.length ? [] : [h('p', { class: 'hint' }, !grown(A, m) ? 'Zum Heiraten bist du noch zu jung.' : `Du bist nicht verheiratet und hast keine Kinder.${next ? '' : ' Stirbst du so, endet vielleicht dein Haus.'}`)]));
}
