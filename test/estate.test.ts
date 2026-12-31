import { describe, expect, it, vi } from 'vitest';
import { AREAS, FUERSORGE, HERRSCHAFT, actsOf } from '../src/core/history/acts';
import { CARDS, stale } from '../src/core/history/cards';
import { bury } from '../src/core/history/dynasty';
import { AUTOS, backing, borrow, crews, feelings, goalMood, ledger, noBill, quote, repay, stored, support } from '../src/core/history/estate';
import { enfeoff, holdings, lordTitle, lordsOf, rankOf } from '../src/core/history/fiefs';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { counsel, counselors, manage, set, sitesFor, wardens } from '../src/core/history/manage';
import { booksOf, ctx, price, waiting, wealthOf, type Card, type Ctx } from '../src/core/history/me';
import { grown, inherits, living, person, rulerOf, seatOf } from '../src/core/history/persons';
import { affords, choose, endPlay, readPlay, sceneOf, settle, smallTowns, startPlay, tidy, type Begin } from '../src/core/history/play';
import { citiesOf, handOver, passOn, startWar } from '../src/core/history/politics';
import { Teller } from '../src/core/history/teller';
import { GOODS } from '../src/core/history/trade';
import { goalOf } from '../src/core/history/troops';
import { STRATA, alive, type Age, type Story } from '../src/core/history/types';
import { MAUER, WORKS, boonsOf, levelOf, slots } from '../src/core/history/works';
import { mulberry32 } from '../src/core/random';
import { buildNature } from '../src/core/nature';
import { addFrame, decodeFile, encodeFile } from '../src/core/pack';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { plain } from '../src/ui/storytext';

// Dieser Teil ist im Werkzeug abgeschaltet, soll aber heil bleiben
vi.mock('../src/core/features', () => ({ ROLEPLAY: true }));

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'amt', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
const base = (() => { const b = begin(G, W, defaultStart(S.n)), H = new Historian(b.now, G); while (b.now.year < 500) { H.year(); bury(b.now); } return b.now; })();
const fresh = () => structuredClone(base), json = (A: unknown) => JSON.stringify(A, (_, v) => (ArrayBuffer.isView(v) ? Array.from(v as Uint8Array) : v));
const king = base.realms.filter((r) => alive(r) && inherits(r.gov) && grown(base, rulerOf(base, r)!)).sort((a, b) => b.cities - a.cities)[0];
const small = smallTowns(base).find((c) => base.realms[c.realm].cities > 3)!;
const hero = { sex: 0 as const, folk: small.culture, stats: [0.5, 0.7, 0.6, 0.4, 0.8], traits: [], color: '#335588', name: 'Test' };
/** Beantwortet alle offenen Karten mit der ersten Wahl, die geht */
const answer = (A: Age) => { for (let i = 0; i < 60 && waiting(A); i++) { if (A.play!.open) { settle(A, G, false); continue; } const x = ctx(A, G)!, k = sceneOf(x, A.play!.cards[0]).choices.findIndex((c) => !c.off && affords(x, c.cost)); choose(A, G, Math.max(0, k)); } A.play!.last = undefined; };
const reign = (o: Partial<Begin> = {}) => { const A = fresh(); startPlay(A, G, { who: king.ruler.id, ease: 0, ...o }); answer(A); return A; };
const baron = () => { const A = fresh(); startPlay(A, G, { hero, seat: { kind: 'lehen', city: small.id }, ease: 0 }); answer(A); return A; };
const BAD = /undefined|NaN|Unbekannt|null|\[object|[{}]|  |\.\.|Infinity/;
const clean = (A: Age, t: string) => { const s = plain(A, t); expect(s).not.toMatch(BAD); expect(s.length).toBeGreaterThan(0); };
const year = (A: Age, n = 1) => { const H = new Historian(A, G); for (let i = 0; i < n && !A.play?.over; i++) { answer(A); H.year(); bury(A); } answer(A); };
/** Kein Wert der Bücher und kein eigener Text darf kaputt sein. `now`: mitten im Jahr. Stirbt ein Lehnsmann durch eine Karte, regelt erst der Jahreswechsel das Erbe. */
function sound(A: Age, now = false) {
  const walk = (v: unknown, at: string): void => { if (typeof v === 'number') expect(Number.isFinite(v), at).toBe(true); else if (v && typeof v === 'object') for (const [k, w] of Object.entries(v)) walk(w, `${at}.${k}`); };
  walk(A.play!.books, 'books'); const x = ctx(A, G); if (!x) return;
  if (x.land) { const l = ledger(x); walk(l, 'ledger'); expect(l.gross).toBeCloseTo(l.in.reduce((s, p) => s + p.v, 0), 0); for (const h of counsel(x, l)) clean(A, h.text); for (const list of feelings(x)) for (const [t] of list) clean(A, t); }
  for (const c of A.cities) { if (c.lord !== undefined) { const p = person(A, c.lord); expect(living(p) || (now && !!p && (p as { died?: number }).died === A.year), `${c.name} ohne Herrn`).toBe(true); expect(alive(c)).toBe(true); } for (const [k, n] of c.works ?? []) { expect(WORKS[k]).toBeDefined(); expect(n).toBeGreaterThan(0); expect(n).toBeLessThanOrEqual(WORKS[k].most); } }
}

describe('Verwaltung', () => {
  it('hat vollständige Listen für Gebäude und Gesetze', () => {
    expect(WORKS.length).toBe(38); expect(new Set(WORKS.map((w) => w.name)).size).toBe(38); expect(AREAS.length).toBe(12);
    for (const w of WORKS) { expect(w.cost).toBeGreaterThan(0); clean(base, w.hint); if (w.likes) expect(w.likes.length).toBe(STRATA.length); }
    for (const a of AREAS) { expect(a.acts.length).toBeGreaterThan(2); for (const t of a.acts) { expect(t.likes.length).toBe(STRATA.length); clean(base, t.hint); } }
  });
  it('macht den Haushalt aus lauter benannten Posten', () => {
    for (const A of [reign(), baron()]) { const l = ledger(ctx(A, G)!); expect(l.gross).toBeGreaterThan(0); expect(l.cost).toBeCloseTo(l.out.reduce((s, p) => s + p.v, 0), 0); expect(l.run).toBeCloseTo(l.gross - l.cost, 0); for (const p of [...l.in, ...l.out]) { expect(p.v, p.name).toBeGreaterThanOrEqual(0); clean(A, p.name); } }
  });
  it('bringt mit hohen Steuern mehr Geld und schlechtere Laune', () => {
    const A = reign(), x = ctx(A, G)!, before = ledger(x).gross, mood = feelings(x).map(goalMood);
    manage(A, G, (y) => { for (let i = 0; i < 5; i++) set.tax(y, i, 4); });
    const y = ctx(A, G)!; expect(ledger(y).gross).toBeGreaterThan(before * 1.2); feelings(y).slice(0, 5).forEach((f, i) => expect(goalMood(f)).toBeLessThan(mood[i]));
  });
  it('würfelt bei Einstellungen nicht', () => {
    const A = reign(), dice = json(A.dice);
    manage(A, G, (x) => { set.tax(x, 1, 3); set.toll(x, 1, 2); set.court(x, 3); set.clerks(x, 2); set.wardAll(x); set.order(x, 0, 1); set.ban(x, 0, true); set.build(x, x.own[0].id, 0); set.everywhere(x, 18); set.levy(x, 1); set.auto(x, 1); set.edict(x, x.own[0].id, 2); });
    expect(json(A.dice)).toBe(dice);
  });
  it('baut in Jahren, verlangt Geld dafür und lässt Gebäude wirken', () => {
    const A = reign(), c = ctx(A, G)!.own[0], at = A.cities[c.id], kind = WORKS.findIndex((_, k) => k !== MAUER && !quote(ctx(A, G)!, at, k).off), q = quote(ctx(A, G)!, at, kind);
    expect(q.cost).toBeGreaterThan(0); expect(q.years).toBeGreaterThan(0);
    A.realms[king.id].gold = q.cost * 50; manage(A, G, (x) => set.build(x, c.id, kind)); expect(booksOf(A.play!).queue).toHaveLength(1);
    const level = levelOf(at, kind); year(A, q.years + 2);
    if (!A.play!.over && alive(A.cities[c.id]) && A.cities[c.id].realm === A.play!.seat) { expect(levelOf(A.cities[c.id], kind)).toBe(level + 1); expect(booksOf(A.play!).built).toBe(1); manage(A, G, (x) => set.raze(x, c.id, kind)); expect(levelOf(A.cities[c.id], kind)).toBe(level); }
  });
  it('kennt Bauplätze und Grenzen', () => {
    const A = reign(), x = ctx(A, G)!, c = x.own[0]; A.realms[king.id].gold = 1e9;
    for (let i = 0; i < 200; i++) for (let k = 0; k < WORKS.length; k += 5) set.build(x, c.id, k);
    const planned = booksOf(x.P).queue.filter((q) => q.c === c.id).length; expect(planned).toBeLessThanOrEqual(slots(A, c)); expect(booksOf(x.P).queue.length).toBeLessThanOrEqual(40);
    set.build(x, 999999, 0); set.build(x, A.cities.find((d) => alive(d) && d.realm !== king.id)!.id, 0); expect(booksOf(x.P).queue.every((q) => A.cities[q.c].realm === king.id)).toBe(true);
    for (const l of sitesFor(x, 0)) expect(alive(l.c)).toBe(true);
  });
  it('verleiht Geld bis zu einer Grenze und nimmt es zurück', () => {
    const A = reign(), x = ctx(A, G)!, had = wealthOf(x), max = ledger(x).limit;
    borrow(x, 1e12); expect(booksOf(x.P).debt).toBeCloseTo(max); expect(wealthOf(x)).toBeCloseTo(had + max); borrow(x, 100); expect(booksOf(x.P).debt).toBeCloseTo(max);
    repay(x, 1e12); expect(booksOf(x.P).debt).toBe(0); expect(wealthOf(x)).toBeCloseTo(had);
  });
  it('gibt Vögten und Räten nur Leute, die frei sind', () => {
    const A = reign(); manage(A, G, (x) => set.wardAll(x));
    const x = ctx(A, G)!, w = Object.values(booksOf(x.P).wards); expect(new Set(w).size).toBe(w.length);
    for (const p of [...wardens(x), ...counselors(x)]) { expect(living(p)).toBe(true); expect(seatOf(A, p)).toBeUndefined(); expect(p.id).not.toBe(x.m.id); }
    if (w.length) { const [c, p] = Object.entries(booksOf(x.P).wards)[0], other = x.own.find((t) => String(t.id) !== c)!; set.ward(x, other.id, p); expect(Object.values(booksOf(x.P).wards).filter((v) => v === p).length).toBeLessThanOrEqual(1); }
  });
  it('lagert Waren ein und verkauft sie wieder', () => {
    const A = reign(); A.realms[king.id].gold = 1e8; manage(A, G, (x) => set.order(x, 0, 1));
    // Manchmal bietet ein Händler an, das ganze Lager zu kaufen, und der Test nimmt an. Dann füllt es sich im nächsten Jahr neu.
    for (let i = 0; i < 6 && !A.play!.over && (i < 2 || !stored(A.play!)); i++) year(A);
    if (A.play!.over) return;
    expect(stored(A.play!)).toBeGreaterThan(0); const had = booksOf(A.play!).stock[0]; manage(A, G, (x) => set.order(x, 0, 2)); year(A, 2); if (!A.play!.over) expect(booksOf(A.play!).stock[0]).toBeLessThan(had);
    expect(GOODS[0]).toBeDefined();
  });
  it('bringt Gesetze durch den Rat, und nur auf dem Thron', () => {
    const A = reign(), x = ctx(A, G)!, now = actsOf(A, A.realms[king.id]), to = AREAS[FUERSORGE].acts.findIndex((_, i) => i !== now[FUERSORGE] && !noBill(x, FUERSORGE, i));
    expect(to).toBeGreaterThanOrEqual(0); expect(support(x, FUERSORGE, to).steps).toBeGreaterThan(0); manage(A, G, (y) => set.bill(y, FUERSORGE, to)); expect(booksOf(A.play!).bill?.to).toBe(to);
    for (let i = 0; i < 60 && booksOf(A.play!).bill && !A.play!.over; i++) { booksOf(A.play!).bill!.push = 20; year(A); }
    if (!A.play!.over && booksOf(A.play!).passed) expect(actsOf(A, A.realms[A.play!.seat!])[FUERSORGE]).toBe(to);
    const B = baron(); for (let i = 0; i < 3; i++) expect(noBill(ctx(B, G)!, HERRSCHAFT, i)).toBeTruthy();
  });
  it('bildet mit Ställen und Kasernen andere Truppen aus und räumt das am Ende der Rolle weg', () => {
    const A = reign(), r = A.realms[king.id], before = goalOf(A, r)[3], barn = WORKS.findIndex((w) => w.name === 'Viehweiden');
    for (const c of citiesOf(A, king.id)) c.works = [[barn, 5]]; year(A, 1);
    if (A.play!.over || A.play!.seat !== king.id) return;
    expect(r.drill![3]).toBeGreaterThan(1.5); if (before > 0.001) expect(goalOf(A, r)[3]).toBeGreaterThan(before); endPlay(A); expect(r.drill).toBeUndefined();
  });
  it('gibt den Kronschatz am Ende der Rolle zurück', () => {
    const A = fresh(), r = A.realms[king.id]; r.gold = 5e7; startPlay(A, G, { who: king.ruler.id, ease: 0 });
    expect(r.gold).toBeLessThan(5e7); expect(r.gold + booksOf(A.play!).vault!).toBeCloseTo(5e7); expect(r.gold).toBeGreaterThan(ledger(ctx(A, G)!).gross * 3);
    endPlay(A); expect(r.gold).toBeCloseTo(5e7); expect(A.cities.every((c) => c.lord === undefined)).toBe(true);
  });
});

describe('Lehen und Ränge', () => {
  it('vergibt altes Land, bevor jemand etwas einrichtet, und danach nicht mehr heimlich', () => {
    const A = reign(), own = ctx(A, G)!.own.map((c) => c.id); expect(booksOf(A.play!).sworn).toBe(true);
    for (const id of own) A.cities[id].pop = 1e5;
    manage(A, G, (x) => set.build(x, own[0], 0)); new Historian(A, G).year(); for (const id of own) if (A.cities[id].realm === king.id) expect(A.cities[id].lord).toBeUndefined();
  });
  it('beginnt als Baron mit einer kleinen Stadt', () => {
    const A = baron(), x = ctx(A, G)!; expect(x.R).toBeUndefined(); expect(x.own.map((c) => c.id)).toEqual([small.id]); expect(rankOf(A, x.m.id)).toBe(1); expect(lordTitle(A, x.m)).toContain('Baron'); expect(x.land?.id).toBe(small.realm);
    expect(ledger(x).out.some((l) => l.id === 'abgabe' || /Hof/.test(l.name))).toBe(true); expect(backing(x)).toBeGreaterThan(0); expect(crews(x)).toBeGreaterThan(0); expect(price(x, 1)).toBeGreaterThan(0);
  });
  it('steigt mit dem Land auf und wieder ab', () => {
    const A = baron(), x = ctx(A, G)!, more = citiesOf(A, small.realm).filter((c) => c.id !== A.realms[small.realm].capital && c.id !== small.id);
    const rank = (n: number) => { for (const c of A.cities) delete c.lord; for (const c of [A.cities[small.id], ...more].slice(0, n)) c.lord = x.m.id; return rankOf(A, x.m.id); };
    expect(rank(0)).toBe(0); expect(rank(1)).toBe(1); if (more.length >= 2) expect(rank(3)).toBeGreaterThanOrEqual(2); expect(rank(1)).toBe(1);
  });
  it('löst eine Stadt aus ihrer Provinz, sobald sie das Reich wechselt', () => {
    const A = baron(), seat = A.provinces!.filter((p) => alive(p) && A.cities[p.seat].realm === small.realm && A.cities.filter((c) => alive(c) && c.prov === p.id).length > 1)[0], c = A.cities.find((d) => alive(d) && d.prov === seat.id && d.id !== seat.seat)!;
    handOver(A, c, A.realms.find((r) => alive(r) && r.id !== small.realm)!.id); tidy(A, G, new Teller(A)); expect(c.prov).toBeUndefined();
  });
  it('behält Lehen bei friedlichem Wechsel und verliert sie bei Eroberung', () => {
    const A = baron(), x = ctx(A, G)!, to = A.realms.find((r) => alive(r) && r.id !== small.realm)!.id, B = structuredClone(A);
    passOn(A, A.cities[small.id], to); expect(A.cities[small.id].lord).toBe(x.m.id); tidy(A, G, new Teller(A)); expect(person(A, x.m.id)!.at).toBe(to); expect(ctx(A, G)!.own).toHaveLength(1);
    handOver(B, B.cities[small.id], to); expect(B.cities[small.id].lord).toBeUndefined(); tidy(B, G, new Teller(B)); year(B, 1); sound(B);
  });
  it('fragt nach dem Verlust der letzten Stadt, wie es mit dem neuen Herrn weitergeht', () => {
    let A = baron(); year(A, 1);
    // Eine eben erst zurückbekommene Stadt steht nach einem Jahr wieder in den Büchern
    for (let i = 0; i < 5 && !A.play!.over && !booksOf(A.play!).towns.length; i++) year(A, 1);
    if (A.play!.over || !holdings(A, A.play!.who).length) return;
    // Vergibt der neue Herr die Stadt noch im selben Jahr an andere, gibt es nichts zu fragen. Dann zählt das nächste Reich.
    const lords = A.realms.filter((r) => alive(r) && r.id !== A.cities[small.id].realm).sort((a, b) => b.cities - a.cities).slice(0, 6).map((r) => r.id), then = A;
    let card: Card | undefined;
    for (const to of lords) {
      A = structuredClone(then);
      for (const c of holdings(A, A.play!.who)) handOver(A, c, to);
      tidy(A, G, new Teller(A)); new Historian(A, G).year(); if ((card = A.play!.cards.find((c) => c.id === 'neuerherr'))) break;
    }
    expect(card).toBeDefined();
    const s = sceneOf(ctx(A, G)!, card!); clean(A, s.text); expect(s.choices.some((c) => !c.off && !c.cost)).toBe(true);
  });
  it('kennt auf dem Thron die Lehnsleute und ihre Gründe', () => {
    const A = reign(); for (const { p, l } of lordsOf(A, king.id)) { expect(living(p)).toBe(true); expect(l.length).toBeGreaterThan(0); expect(lordTitle(A, p, l)).toMatch(/^(Baron|Graf|Gräfin|Herzog)/); }
    expect(A.cities.every((c) => c.lord === undefined || c.id !== A.realms[c.realm].capital)).toBe(true);
  });
});

/** Dreht an allem, was sich einstellen lässt, auch an unsinnigen Werten */
function fiddle(x: Ctx, r: () => number) {
  const n = (m: number) => Math.floor(r() * m), c = x.own[n(x.own.length)]?.id ?? -1, B = booksOf(x.P);
  const jobs: (() => unknown)[] = [() => set.tax(x, n(7) - 1, n(7) - 1), () => set.toll(x, n(2) as 0 | 1, n(6) - 1), () => set.court(x, n(6) - 1), () => set.clerks(x, n(6) - 1), () => set.dues(x, n(6) - 1), () => set.levy(x, n(5) - 2), () => set.auto(x, n(AUTOS.length + 1)), () => set.ward(x, c, wardens(x)[n(4)]?.id ?? null), () => set.wardAll(x), () => set.wardNone(x), () => set.edict(x, c, n(8)), () => set.order(x, n(20), n(4)), () => set.ban(x, n(20), r() < 0.5),
    () => set.build(x, c, n(WORKS.length)), () => set.build(x, c, n(WORKS.length)), () => set.build(x, c, n(WORKS.length)), () => set.everywhere(x, n(WORKS.length)), () => set.cancel(x, n(5)), () => set.first(x, n(5)), () => set.pace(x, c, n(WORKS.length), n(5)), () => set.raze(x, c, n(WORKS.length)), () => { const a = n(12); set.bill(x, a, n(AREAS[a].acts.length)); }, () => set.drop(x), () => set.borrow(x, r() * 1e6), () => set.repay(x, r() * 1e6)];
  for (let i = 0; i < 6; i++) jobs[n(jobs.length)](); expect(B.debt).toBeGreaterThanOrEqual(0);
}

describe('Lange Verwaltung', () => {
  it('zeigt jede Karte sauber und führt jede Wahl aus', () => {
    const court = reign({ who: undefined, hero, seat: { kind: 'hof', realm: king.id } }), seen = new Set<string>();
    for (const A of [reign(), baron(), court]) {
      for (let y = 0; y < 3; y++) year(A);
      // Ein Grenzstreit braucht einen Nachbarn mit eigenem Lehen
      const at = ctx(A, G)!; if (!at.R && at.H && !lordsOf(A, at.H.id, at.m.id).length) enfeoff(citiesOf(A, at.H.id).filter((c) => c.lord === undefined).sort((a, b) => Number(a.id === at.H!.capital) - Number(b.id === at.H!.capital)).slice(0, 1), (A.people ?? []).find((p) => living(p) && grown(A, p) && p.at === at.H!.id && p !== at.m && p.id !== at.H!.ruler.id));
      const x = ctx(A, G)!, live = (A.people ?? []).filter((p) => living(p) && p !== x.m && p.at === x.m.at), other = A.realms.find((r) => alive(r) && r.id !== (x.R ?? x.H)?.id)!, town = x.own[0] ?? A.cities.find((c) => alive(c) && c.realm === x.H?.id)!, kid = live.find((p) => p.dad === x.m.id || p.mom === x.m.id) ?? live[0];
      const home = x.R ?? x.H, war = home ? startWar(A, new Teller(A), other.id, home.id, 'beute', 'Es geht um Beute.', town.id).id : undefined, wars = ['ueberfallen', 'hilferuf', 'friede', 'heerfolge'];
      for (const def of CARDS) {
        // Auf dem Thron muss jede Karte gehen, anderswo nur, was dort auch gezogen wird
        const found = def.find?.(ctx(structuredClone(A), G)!); if (def.find && !found && !x.R) continue;
        const card: Card = { id: def.id, who: kid?.id, who2: live[1]?.id, realm: other.id, city: town.id, n: other.id % ({ laster: 3, auftrag: 3, wunderkind: 4 }[def.id] ?? 1e9), ...(wars.includes(def.id) ? { war } : {}), words: ['Alwin', 'Berta', 'Carl'], ids: [town.id], ...(def.id === 'erbe' ? { who: x.m.id, ids: [x.m.id, ...live.slice(0, 2).map((p) => p.id)] } : {}), ...(found ?? {}) };
        if (stale(x, card)) continue;
        const s = sceneOf(x, card); clean(A, s.title); clean(A, s.text); expect(s.choices.some((c) => !c.off && !c.cost), `${def.id} ohne freie Wahl`).toBe(true); seen.add(def.id);
        s.choices.forEach((c, i) => { clean(A, c.text); if (c.off || !affords(x, c.cost)) return; const Z = structuredClone(A); Z.play!.cards = [card]; Z.play!.luck = i % 2; choose(Z, G, i); if (Z.play!.open) settle(Z, G, false); if (Z.play!.last) clean(Z, Z.play!.last.text); if (!Z.play!.over) sound(Z, true); });
      }
    }
    expect(CARDS.filter((c) => !seen.has(c.id)).map((c) => c.id)).toEqual([]);
  }, 60000);
  it('hält Jahrzehnte wilder Entscheidungen aus', () => {
    [reign(), baron(), reign({ who: undefined, hero, seat: { kind: 'hof', realm: king.id } })].forEach((A, i) => {
      const r = mulberry32(i + 5), H = new Historian(A, G), most = Math.max(...A.cities.filter(alive).map((c) => c.pop));
      for (let y = 0; y < 50 && !A.play!.over; y++) { answer(A); manage(A, G, (x) => fiddle(x, r)); sound(A, true); H.year(); bury(A); for (const [t] of A.play!.news) clean(A, t); }
      expect(Math.max(...A.cities.filter(alive).map((c) => c.pop))).toBeLessThan(most * 4); for (const c of A.cities) for (const v of Object.values(boonsOf(c))) expect(Number.isFinite(v)).toBe(true);
    });
  }, 60000);
  it('steht mit allen Büchern in der Weltdatei, auch ein leerer Kronschatz', async () => {
    const A = reign(); manage(A, G, (x) => { set.build(x, x.own[0].id, 0); set.wardAll(x); set.order(x, 0, 1); set.bill(x, FUERSORGE, 1); }); year(A, 4); if (A.play!.books) A.play!.books.vault = 0;
    const back = await decodeFile(await encodeFile(W, addFrame([], W), { t: W.t, now: A, log: [], dead: [], series: {}, frames: [A] } as Story, [])), B = back.story!.now;
    const short = (v: unknown) => JSON.parse(JSON.stringify(v, (_, n) => (typeof n === 'number' ? Number(n.toPrecision(3)) : n))); expect(short(B.play)).toEqual(short(A.play)); expect(B.cities.map((c) => [c.works, c.lord])).toEqual(A.cities.map((c) => [c.works, c.lord])); expect(B.realms.map((r) => r.acts)).toEqual(A.realms.map((r) => r.acts)); expect(B.play!.books!.vault).toBe(0);
    // Unsinn aus fremden Dateien
    for (const junk of [{}, 7, { tax: 'x', queue: [{ c: 0, k: 999, y: 0, n: 1, p: 1 }], bill: { area: 77, to: 5, since: 1, step: 0, push: 0 }, mood: [Number.NaN], stock: null, wards: { a: 1 } }]) { const C = structuredClone(A); C.play!.books = junk as never; readPlay(C); expect(C.play).toBeDefined(); expect(booksOf(C.play!).queue).toEqual([]); answer(C); new Historian(C, G).year(); sound(C); }
    // Ein Spielstand von früher, noch ganz ohne Bücher
    const D = structuredClone(A); delete D.play!.books; for (const c of D.cities) { delete c.works; delete c.lord; } for (const r of D.realms) delete r.acts; readPlay(D); year(D, 3); sound(D);
  });
});
