/** Verwaltung: Städte mit Vögten und Erlassen, Baustellen und Gebäude */
import { AUTOS, EDICTS, advise, crews, quote, wardOf, type Ledger } from '../core/history/estate';
import { set, sitesFor, wardens } from '../core/history/manage';
import { booksOf, wealthOf, type Ctx } from '../core/history/me';
import { CHARME, KAMPF, KLUG, bonus, calledOf, signed } from '../core/history/persons';
import { GOODS } from '../core/history/trade';
import { canRaise, troopName } from '../core/history/troops';
import type { City } from '../core/history/types';
import { BOONS, BRANCHES, MAUER, PACES, WORKS, levelOf, levels, slots, trade, worthOf, type Boon, type Work } from '../core/history/works';
import { short } from './chart';
import { bar, button, count, fold, gold, select, years, type Desk } from './deskparts';
import { choice } from './dialogs';
import { h, icon } from './dom';
import { pips } from './stage';
import { names } from './storytext';

export const unrestWord = (v: number) => (v > 0.75 ? 'kurz vor dem Aufstand' : v > 0.45 ? 'unruhig' : v > 0.18 ? 'ein wenig Murren' : 'ruhig');
const biggest = (x: Ctx) => [...x.own].sort((a, b) => b.pop - a.pop);

export function towns(W: Desk, x: Ctx): Node[] {
  const { A, R } = x, B = booksOf(x.P), all = biggest(x), folk = wardens(x), busy = new Set(Object.values(B.wards)), seat = R?.capital;
  const list = W.view.city >= 0 && all.some((c) => c.id === W.view.city) ? [A.cities[W.view.city], ...all.filter((c) => c.id !== W.view.city)] : all;
  const card = (c: City) => {
    const v = wardOf(x, c), e = B.edicts[c.id] ?? 0, wants = [...(v && !folk.includes(v) ? [v] : []), ...folk.slice(0, 30)], prov = c.prov === undefined ? undefined : A.provinces?.[c.prov];
    return h('section', { class: 'town' }, h('h4', {}, h('button', { type: 'button', class: 'ref', onclick: () => W.go({ kind: 'stadt', id: c.id }) }, c.name), h('small', {}, `${short(c.pop)} Einwohner${c.id === seat ? ', Hauptstadt' : prov ? `, ${prov.name}` : ''}`)),
      h('dl', { class: 'facts' }, h('dt', {}, 'Ertrag'), h('dd', {}, `rund ${gold(worthOf(c))}`), h('dt', {}, 'Lage'), h('dd', { class: c.unrest > 0.6 ? 'low' : '' }, unrestWord(c.unrest)), h('dt', {}, 'Bauplätze'), h('dd', {}, `${levels(c)} von ${slots(A, c)}`),
        ...(x.land && c.culture !== x.land.culture ? [h('dt', {}, 'Volk'), h('dd', {}, A.cultures[c.culture].name)] : []), ...(x.land && c.faith !== x.land.faith ? [h('dt', {}, 'Glaube'), h('dd', {}, A.faiths[c.faith].name)] : [])),
      select(W, `vogt${c.id}`, 'Vogt', [[-1, 'niemand'], ...wants.map((p): [number, string] => [p.id, `${calledOf(p)}, Klugheit ${signed(bonus(p.stats[KLUG]))}, Ruhe ${signed(Math.max(bonus(p.stats[CHARME]), bonus(p.stats[KAMPF])))}${busy.has(p.id) && p !== v ? ', schon Vogt' : ''}`])], v?.id ?? -1, (n) => W.edit((q) => set.ward(q, c.id, n < 0 ? null : n))),
      select(W, `erlass${c.id}`, 'Erlass', EDICTS.map((d, i): [number, string] => [i, d.name]).filter(([i]) => i !== 6 || (x.land && c.faith !== x.land.faith) || i === e), e, (n) => W.edit((q) => set.edict(q, c.id, n))), e ? h('p', { class: 'hint' }, EDICTS[e].hint) : null,
      button(W, `bau${c.id}`, 'Hier bauen', () => { W.view.by = 'stadt'; W.show('bauen', c.id); }));
  };
  const open = all.filter((c) => c.id !== seat && B.wards[c.id] === undefined).length;
  return [h('section', {}, h('p', {}, 'Ein kluger Vogt bringt mehr Gold aus der Stadt, einer mit Charme oder Kampfkraft hält sie ruhig. Jeder nimmt deinen Ämtern Arbeit ab und kostet ein wenig. Erlasse gelten nur für eine Stadt.'),
    h('div', { class: 'buttons' }, button(W, 'voegte', 'Die Besten als Vögte einsetzen', () => W.edit((q) => set.wardAll(q)), { off: !open ? 'Überall sitzt schon ein Vogt' : !folk.some((p) => !busy.has(p.id)) && 'Am Hof ist niemand frei' }), Object.keys(B.wards).length > 1 ? button(W, 'voegteweg', 'Alle Vögte entlassen', () => W.edit((q) => set.wardNone(q))) : null)),
    h('div', { class: 'towns' }, ...list.slice(0, W.view.more).map(card)), ...(list.length > W.view.more ? [h('button', { type: 'button', class: 'toggle', 'data-k': 'mehr', onclick: () => { W.view.more += 40; W.draw(); } }, `${list.length - W.view.more} weitere Städte zeigen`)] : [])];
}

/* ---------- Bauen ---------- */

/** Was ein Bau bewirkt: Gold je Stufe und Jahr, Waren, Wirkungen und was die Stände davon halten */
function effects(x: Ctx, w: Work, c?: City, kind = -1): Node {
  const out: [string, boolean][] = [], A = x.A;
  if (c) { const v = worthOf(c) * ((w.gain ? w.gain * trade(c, kind, (g) => GOODS[g].base) : 0) - w.keep); if (Math.abs(v) >= 1) out.push([v > 0 ? `bringt ${gold(v)} im Jahr` : `kostet ${gold(-v)} im Jahr`, v > 0]); }
  const made = [...(w.grow ?? []), ...(w.make ?? [])].map(([g]) => g).filter((g) => !c || !w.ore || (c.made[g] ?? 0) > 0.5);
  if (made.length) out.push([`mehr ${names([...new Set(made)].map((g) => GOODS[g].name))}`, true]);
  if (w.use?.length) out.push([`braucht ${names(w.use.map(([g]) => GOODS[g].name))}`, !(c && w.use.some(([g]) => c.price[g] > GOODS[g].base * 2))]);
  for (const [k, v] of Object.entries(w.gives ?? {})) out.push([BOONS[k as Boon](v), true]);
  if (w.drill && x.R) { const k = A.cultures[x.R.culture], can = w.drill.filter(([t]) => canRaise(k, t)); if (can.length) out.push([`im Heer mehr ${names(can.map(([t]) => troopName(A, k, t)))}`, true]); }
  const like = (sign: number) => names((w.likes ?? []).flatMap((v, i) => (v * sign >= 2 ? [A.strata[i]] : [])));
  if (like(1)) out.push([`gefällt: ${like(1)}`, true]); if (like(-1)) out.push([`ärgert: ${like(-1)}`, false]);
  return h('span', { class: 'chips' }, ...out.map(([t, good]) => h('span', { class: good ? '' : 'low' }, t)));
}
export function yard(W: Desk, x: Ctx, l: Ledger): Node[] {
  const { A } = x, B = booksOf(x.P), n = crews(x), have = wealthOf(x), all = biggest(x), c = all.find((q) => q.id === W.view.city) ?? all[0], tip = advise(x, B.auto ?? 0, Math.max(0, have) * 0.8), due = B.queue.slice(0, n).reduce((s, q) => s + q.p, 0);
  if (!c) return [h('p', { class: 'hint' }, 'Dafür brauchst du zuerst eine Stadt.')];
  const sites = h('section', {}, h('h3', {}, 'Baustellen'), h('p', { class: 'hint' }, `${n === 1 ? 'Eine Baukolonne arbeitet' : `${n} Baukolonnen arbeiten`} zugleich, die übrigen Aufträge warten. Bezahlt wird jedes Jahr ein Teil.${due ? ` Im nächsten Jahr sind das ${gold(due)} Gold.` : ''}`),
    B.queue.length ? h('ol', { class: 'sites' }, ...B.queue.map((q, i) => { const w = WORKS[q.k], t = A.cities[q.c]; return h('li', { class: i < n ? '' : 'wait' }, h('span', {}, h('b', {}, `${w.name} in ${t.name}`), h('small', {}, i < n ? `noch ${years(q.n - q.y)}, ${gold(q.p)} Gold im Jahr` : 'wartet auf eine freie Kolonne'), i < n ? bar(q.y, q.n, 'good') : null), i > 0 ? h('button', { type: 'button', class: 'icon', 'data-k': `vor${i}`, disabled: !W.free, title: 'Zuerst bauen', 'aria-label': `${w.name} in ${t.name} zuerst bauen`, onclick: () => W.edit((z) => set.first(z, i)) }, '↑') : null, h('button', { type: 'button', class: 'icon', 'data-k': `weg${i}`, disabled: !W.free, title: 'Auftrag streichen', 'aria-label': `${w.name} in ${t.name} streichen`, onclick: () => W.edit((z) => set.cancel(z, i)) }, icon('zu'))); })) : h('p', {}, 'Gerade wird nirgends gebaut.'));
  const chief = h('section', {}, h('h3', {}, 'Dein Baumeister'), select(W, 'auto', 'Was er von selbst bauen darf', AUTOS.map(([t], i): [number, string] => [i, t]), B.auto ?? 0, (v) => W.edit((q) => set.auto(q, v))), h('p', { class: 'hint' }, AUTOS[B.auto ?? 0][1]),
    tip ? h('p', {}, 'Er rät zu: ', h('b', {}, `${WORKS[tip.kind].name}${all.length > 1 ? ` in ${tip.c.name}` : ''}`), ` für ${gold(tip.cost)} Gold.`) : h('p', { class: 'hint' }, 'Für einen guten Vorschlag fehlt ihm gerade Geld oder Platz.'), tip ? button(W, 'rat', 'So machen wir es', () => W.edit((q) => set.build(q, tip.c.id, tip.kind))) : null);
  const by = choice<'stadt' | 'bau'>('Ansicht', [['stadt', 'Nach Stadt'], ['bau', 'Nach Gebäude']], W.view.by, (v) => { W.view.by = v; W.draw(); });
  const step = (d: number) => { const i = all.indexOf(c); W.view.city = all[(i + d + all.length) % all.length].id; W.draw(); };
  const only = choice<Desk['view']['only']>('Zeigen', [['alle', 'Alles'], ['geht', 'Was geht'], ['steht', 'Was steht']], W.view.only, (v) => { W.view.only = v; W.draw(); });
  const head = h('div', { class: 'pick' }, by.el, W.view.by === 'stadt'
    ? h('div', { class: 'field' }, h('label', { for: 'vw-stadt' }, 'Stadt'), h('div', { class: 'row' }, all.length > 1 ? h('button', { type: 'button', class: 'icon', 'data-k': 'stadt-', 'aria-label': 'Vorige Stadt', onclick: () => step(-1) }, '‹') : null, free(select(W, 'stadt', 'Stadt', all.map((q): [number, string] => [q.id, `${q.name}, ${levels(q)} von ${slots(A, q)} Plätzen`]), c.id, (v) => { W.view.city = v; W.draw(); }, true)), all.length > 1 ? h('button', { type: 'button', class: 'icon', 'data-k': 'stadt+', 'aria-label': 'Nächste Stadt', onclick: () => step(1) }, '›') : null))
    : h('div', { class: 'field' }, h('label', { for: 'vw-bau' }, 'Gebäude'), free(select(W, 'bau', 'Gebäude', WORKS.map((w, i): [number, string] => [i, w.name]).sort((a, b) => a[1].localeCompare(b[1])), W.view.kind, (v) => { W.view.kind = v; W.draw(); }, true))), W.view.by === 'stadt' ? only.el : null);
  return [h('div', { class: 'cols' }, sites, chief), head, ...(W.view.by === 'stadt' ? inTown(W, x, c, have, l) : everyTown(W, x, have))];
}
/** Nur die Ansicht zu wechseln geht auch, während die Zeit läuft. */
const free = (e: HTMLElement) => { (e as HTMLSelectElement).disabled = false; return e; };

function inTown(W: Desk, x: Ctx, c: City, have: number, l: Ledger): Node[] {
  const B = booksOf(x.P);
  const card = (kind: number) => {
    const w = WORKS[kind], q = quote(x, c, kind), level = levelOf(c, kind), coming = q.level - 1 - level, pace = c.works?.find(([k]) => k === kind)?.[2] ?? 0, poor = !q.off && q.cost / q.years > have + Math.max(0, l.run);
    return h('div', { class: `work${level ? ' built' : ''}${q.off && !level ? ' shut' : ''}` }, h('h4', {}, w.name, pips(level, w.most, 'Stufe')), h('p', {}, w.hint), effects(x, w, c, kind), coming > 0 ? h('small', {}, `${count(coming, 'eine Stufe', 'Stufen')} im Bau`) : null,
      q.off ? h('small', { class: 'why' }, q.off) : h('div', { class: 'buy' }, button(W, `kauf${kind}`, level || coming ? 'Ausbauen' : 'Bauen', () => W.edit((z) => set.build(z, c.id, kind))), h('small', { class: poor ? 'low' : '' }, `${gold(q.cost)} Gold, ${years(q.years)}${poor ? '. Das wird knapp' : ''}`)),
      level && !(kind === MAUER && !c.works?.some(([k]) => k === MAUER)) ? fold(W, `mehr${kind}`, ['Betrieb'], w.gain ? select(W, `tempo${kind}`, 'Tempo', PACES.map(([t], i): [number, string] => [i, t]), pace, (v) => W.edit((z) => set.pace(z, c.id, kind, v))) : null, w.gain ? h('p', { class: 'hint' }, PACES[pace][1]) : null, button(W, `abriss${kind}`, 'Eine Stufe abreißen', () => W.edit((z) => set.raze(z, c.id, kind)))) : null);
  };
  const show = (kind: number) => (W.view.only === 'alle' ? !/^(Nur mit Hafen|In dieser Welt|Nur an deinem|Das Umland)/.test(quote(x, c, kind).off ?? '') || levelOf(c, kind) > 0 : W.view.only === 'geht' ? !quote(x, c, kind).off : levelOf(c, kind) > 0);
  const parts = BRANCHES.flatMap(([b, title]) => { const list = WORKS.map((w, i) => ({ w, i })).filter(({ w, i }) => w.branch === b && show(i)); return list.length ? [h('h3', {}, title), h('div', { class: 'works' }, ...list.map(({ i }) => card(i)))] : []; });
  return [h('div', { class: 'between' }, h('p', {}, h('b', {}, c.name), `, ${short(c.pop)} Einwohner. ${levels(c)} von ${slots(x.A, c)} Bauplätzen belegt${B.queue.some((q) => q.c === c.id) ? `, ${count(B.queue.filter((q) => q.c === c.id).length, 'ein Auftrag läuft', 'Aufträge laufen')}` : ''}. Wächst die Stadt, wächst auch der Platz.`)), ...(parts.length ? parts : [h('p', { class: 'hint' }, W.view.only === 'steht' ? 'Hier steht noch nichts.' : 'Hier lässt sich gerade nichts bauen.')])];
}
function everyTown(W: Desk, x: Ctx, have: number): Node[] {
  const kind = W.view.kind, w = WORKS[kind], list = sitesFor(x, kind), can = list.filter(({ q }) => !q.off), sum = can.reduce((s, { q }) => s + q.cost, 0);
  return [h('section', { class: 'about' }, h('h3', {}, w.name), h('p', {}, w.hint), effects(x, w), can.length > 1 ? h('div', { class: 'buy' }, button(W, 'ueberall', `In ${can.length} Städten bauen`, () => W.edit((q) => set.everywhere(q, kind))), h('small', { class: sum > have ? 'low' : '' }, `zusammen ${gold(sum)} Gold, verteilt über mehrere Jahre`)) : null),
    h('div', { class: 'rows' }, ...list.slice(0, W.view.more + 20).map(({ c, q }) => h('div', {}, h('span', {}, h('b', {}, c.name), h('small', {}, q.off ?? `${gold(q.cost)} Gold, ${years(q.years)}`)), pips(levelOf(c, kind), w.most, 'Stufe'), q.off ? null : button(W, `kauf${c.id}`, levelOf(c, kind) ? 'Ausbauen' : 'Bauen', () => W.edit((z) => set.build(z, c.id, kind))))))];
}
