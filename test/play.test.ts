import { describe, expect, it, vi } from 'vitest';
import { bury, ensure } from '../src/core/history/dynasty';
import { DEEDS, GROUPS, fill, ready } from '../src/core/history/deeds';
import { endLife } from '../src/core/history/edit';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { CARDS } from '../src/core/history/cards';
import { MOST_LUCK, MOST_WILL, boni, ctx, odds, toss, total, waiting, type Deed } from '../src/core/history/me';
import { ageOf, grown, inherits, lifeOf, living, person, rulerOf, seatOf } from '../src/core/history/persons';
import { act, affords, appoint, chance, choose, command, endPlay, freeSites, goalOf, readPlay, rule, sceneOf, settle, startPlay, starts, tidy, type Begin, type NewHero } from '../src/core/history/play';
import { Teller } from '../src/core/history/teller';
import { alive, type Age, type Story } from '../src/core/history/types';
import { mulberry32 } from '../src/core/random';
import { buildNature } from '../src/core/nature';
import { addFrame, decodeFile, encodeFile } from '../src/core/pack';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { plain } from '../src/ui/storytext';

// Dieser Teil ist im Werkzeug abgeschaltet, soll aber heil bleiben
vi.mock('../src/core/features', () => ({ ROLEPLAY: true }));

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'rolle', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
const base = (() => { const b = begin(G, W, defaultStart(S.n)), H = new Historian(b.now, G); while (b.now.year < 500) { H.year(); bury(b.now); } return b.now; })();
const fresh = () => structuredClone(base), json = (A: Age) => JSON.stringify(A, (_, v) => (ArrayBuffer.isView(v) ? Array.from(v as Uint8Array) : v));
const kings = base.realms.filter((r) => alive(r) && inherits(r.gov) && grown(base, rulerOf(base, r)!)).sort((a, b) => b.pop - a.pop);
const hero: NewHero = { sex: 1, folk: base.realms[kings[0].id].culture, stats: [0.5, 0.6, 0.6, 0.5, 0.7], traits: [0, 2], color: '#aa3344', house: 'Probe', name: 'Testa' };
const play = (o: Partial<Begin> = {}) => { const A = fresh(); startPlay(A, G, { who: kings[0].ruler.id, ease: 0, ...o }); return A; };
/** Liest die erste Karte. Danach schwören in großen Reichen die Lehnsleute, auch das ist dann erledigt. */
const start = (A: Age) => { choose(A, G, 0); A.play!.cards = []; };
/** Alles, was in einem Text nicht stehen darf */
const BAD = /undefined|NaN|Unbekannt|null|\[object|[{}]|  |\.\.|Infinity/;
const clean = (A: Age, t: string) => { const s = plain(A, t); expect(s).not.toMatch(BAD); expect(s.length).toBeGreaterThan(0); };

/** Spielt mit zufälligen Entscheidungen und prüft dabei jeden Text. */
function live(A: Age, years: number, seed: number) {
  const r = mulberry32(seed), pick = <T,>(l: T[]) => l[Math.floor(r() * l.length)], H = new Historian(A, G), P = A.play!, seen = new Set<string>();
  const cards = () => {
    for (let guard = 0; waiting(A); guard++) {
      expect(guard).toBeLessThan(80);
      if (P.open) { settle(A, G, r() < 0.5); if (P.last) clean(A, P.last.text); continue; }
      const x = ctx(A, G)!, c = P.cards[0], s = sceneOf(x, c), can = s.choices.flatMap((o, i) => (!o.off && affords(x, o.cost) ? [i] : []));
      seen.add(c.id); clean(A, s.title); clean(A, s.text);
      for (const o of s.choices) { clean(A, o.text); if (o.hint) clean(A, o.hint); if (o.off) clean(A, o.off); }
      expect(can.length, `Sackgasse bei ${c.id}`).toBeGreaterThan(0);
      choose(A, G, pick(can)); if (P.last) clean(A, P.last.text);
    }
  };
  for (let y = 0; y < years && !P.over; y++) {
    cards();
    for (let k = 0; k < 3 && !waiting(A); k++) {
      const x = ctx(A, G); if (!x) break;
      const def = pick(DEEDS.filter((d) => d.fits(x) && !d.off?.(x) && d.will <= P.will)); if (!def) break;
      const d = { id: def.id } as Deed;
      for (const [key] of def.asks) { const l = def.options!(x, key, d); expect(l.length, `${def.id} ohne ${key}`).toBeGreaterThan(0); for (const [, n] of l) clean(A, n); d[key] = pick(l)[0]; }
      act(A, G, d); seen.add(def.id); if (P.last) clean(A, P.last.text);
    }
    cards();
    if (P.over) break;
    H.year(); bury(A);
    for (const [t] of P.news) clean(A, t);
    if (!P.over) { const m = person(A, P.who)!; expect(living(m)).toBe(true); expect(seatOf(A, m)?.id).toBe(P.seat); expect(P.will).toBeLessThanOrEqual(MOST_WILL + 1); expect(P.luck).toBeLessThanOrEqual(MOST_LUCK); }
    for (const q of A.realms) if (alive(q)) expect(living(rulerOf(A, q)), q.name).toBe(true);
  }
  return seen;
}

describe('Herrscher-Modus', () => {
  it('hat eindeutige Kürzel und Taten für jede Gruppe', () => {
    expect(new Set(CARDS.map((c) => c.id)).size).toBe(CARDS.length); expect(new Set(DEEDS.map((c) => c.id)).size).toBe(DEEDS.length);
    for (const [g] of GROUPS) expect(DEEDS.some((d) => d.group === g)).toBe(true);
  });
  it('würfelt ehrlich: Der Zuschlag hebt die Aussicht, 1 und 20 gelten immer', () => {
    const T = new Teller(fresh()), n = 6000; let won = 0;
    for (let i = 0; i < n; i++) { const r = toss(T, [['Kampf', 3], ['Verletzt', -1]], 13); expect(r.ok).toBe(r.die === 20 || (r.die > 1 && r.die + 2 >= 13)); if (r.ok) won++; }
    expect(won / n).toBeCloseTo(odds([['a', 2]], 13), 1);
    expect(odds([['a', 2]], 13) - odds([], 13)).toBeCloseTo(0.1); expect(odds([], 40)).toBe(0.05); expect(odds([['a', 9]], 2)).toBe(0.95);
  });
  it('lässt die Welt unberührt, wenn jemand die Rolle gleich wieder verlässt', () => {
    const A = fresh(); startPlay(A, G, { who: kings[0].ruler.id, ease: 0 }); endPlay(A);
    const B = fresh(); A.dice = B.dice;
    expect(json(A)).toBe(json(B));
  });
  it('hinterlässt beim bloßen Ansehen keine Spuren', () => {
    const A = play(), before = json(A), x = ctx({ ...A, ties: { ...A.ties } }, G)!;
    sceneOf(x, A.play!.cards[0]);
    for (const def of DEEDS) if (def.fits(x)) { def.off?.(x); const d = fill(x, def, { id: def.id }); if (ready(def, d)) { const o = def.plan(x, d); for (const [, v] of chance(x, o)) expect(Number.isInteger(v)).toBe(true); if (o.hint) clean(A, o.hint); } }
    expect(json(A)).toBe(before);
  });
  it('bringt bei gleicher Wahl denselben Wurf, Rückgängig hilft also nicht beim Schummeln', () => {
    const A = play(); start(A);
    const B = structuredClone(A); act(A, G, { id: 'jagd' }); act(B, G, { id: 'jagd' });
    expect(json(A)).toBe(json(B));
    // Einstellungen wie Steuern verändern die Würfel nicht
    const C = play(); start(C); rule(C, 1, 1); appoint(C, 0, null); act(C, G, { id: 'jagd' });
    expect((C.play!.open?.roll ?? C.play!.last!.roll)!.die).toBe((A.play!.open?.roll ?? A.play!.last!.roll)!.die);
  });
  it('erlaubt mit Glück einen neuen Wurf und ohne Glück keinen', () => {
    const A = play(); start(A);
    let tries = 0;
    while (!A.play!.open && tries++ < 60) { A.play!.will = 4; A.play!.wait = {}; A.play!.hurt = undefined; A.play!.last = undefined; act(A, G, { id: 'jagd' }); }
    const P = A.play!; expect(P.open).toBeDefined(); expect(waiting(A)).toBe(true);
    P.goals = []; const luck = P.luck; settle(A, G, true); expect(P.luck).toBe(luck - 1);
    P.luck = 0; if (P.open) settle(A, G, true); expect(P.open).toBeUndefined();
    tries = 0; do { P.luck = 0; P.will = 4; P.wait = {}; P.hurt = undefined; act(A, G, { id: 'jagd' }); } while (P.last?.roll?.ok && tries++ < 60);
    expect(P.open).toBeUndefined(); expect(P.last!.roll!.ok).toBe(false);
  });
  it('zählt Stärken, Berater und Härte zusammen', () => {
    const A = play({ ease: 2 }), x = ctx(A, G)!, plus = boni(x, 2);
    expect(plus[0][0]).toBe('Charme'); expect(plus).toContainEqual(['Leichtes Leben', 2]); expect(total(plus)).toBe(plus.reduce((a, [, v]) => a + v, 0));
  });
  it('gibt die Rolle nach dem Tod an die Erben weiter und endet mit dem letzten', () => {
    const A = play(), P = A.play!, r = A.realms[kings[0].id], first = P.who;
    endLife(A, G, first); tidy(A, G, new Teller(A));
    if (!P.over) { expect(P.who).not.toBe(first); expect(P.cards[0].id).toBe('erbe'); expect(P.line.length).toBe(2); expect(P.line[0][2]).toBe(A.year); expect(living(person(A, P.who))).toBe(true); clean(A, sceneOf(ctx(A, G)!, P.cards[0]).text); }
    for (let i = 0; i < 400 && !P.over; i++) { endLife(A, G, P.who); tidy(A, G, new Teller(A)); }
    expect(P.over).toBe(true); expect(waiting(A)).toBe(false); clean(A, P.last!.text); expect(living(rulerOf(A, r))).toBe(true);
    // Die Welt läuft danach ohne die Rolle weiter
    const H = new Historian(A, G); for (let i = 0; i < 5; i++) H.year(); expect(P.over).toBe(true); expect(P.last).toBeDefined();
  });
  it('beginnt eine eigene Figur auf dem Thron, in einer Stadt, in der Wildnis und am Hof', () => {
    const town = base.cities.find((c) => alive(c) && base.realms[c.realm].capital !== c.id)!, site = freeSites(base, G)[0];
    const seats: Begin['seat'][] = [{ kind: 'thron', realm: kings[1].id }, { kind: 'stadt', city: town.id }, { kind: 'hof', realm: kings[0].id }, ...(site === undefined ? [] : [{ kind: 'land' as const, cell: site }])];
    for (const seat of seats) {
      const A = fresh(), log = startPlay(A, G, { hero, seat, ease: 0 }), m = person(A, A.play!.who)!;
      expect(m.name).toBe('Testa'); expect(A.houses![m.house].name).toBe('Probe'); expect(grown(A, m)).toBe(true); expect(ageOf(A, m)).toBeGreaterThanOrEqual(18); expect(m.traits).toEqual([0, 2]);
      expect(!!seatOf(A, m)).toBe(seat!.kind !== 'hof'); expect(m.at).toBeGreaterThanOrEqual(0);
      for (const e of log) clean(A, e.text);
      live(A, 6, 3);
    }
  });
  it('lässt keine Stadt ins Unendliche wachsen, auch wenn jemand nur noch baut', () => {
    const A = play(), P = A.play!, H = new Historian(A, G), def = DEEDS.find((d) => d.id === 'bauen')!, most = () => Math.max(...A.cities.filter(alive).map((c) => c.pop)), before = most();
    for (let i = 0; i < 60 && !P.over; i++) {
      for (let k = 0; k < 4; k++) { const x = ctx(A, G)!; P.cards = []; P.open = undefined; P.last = undefined; P.will = 4; if (!x.R) break; x.R.gold = 1e9; if (def.off?.(x)) break; const d = fill(x, def, { id: 'bauen' }); if (ready(def, d)) act(A, G, d); }
      P.cards = []; P.open = undefined; H.year(); bury(A);
    }
    expect(most()).toBeLessThan(before * 4);
  });
  it('schlägt verschiedene spielbare Leute vor', () => {
    for (let t = 0; t < 4; t++) { const l = starts(base, t); expect(l.length).toBeGreaterThan(1); expect(new Set(l.map((s) => s.who)).size).toBe(l.length); for (const s of l) { expect(living(person(base, s.who))).toBe(true); clean(base, s.hint); } }
  });
  it('hält zufällige Leben über Jahrzehnte aus, ohne kaputte Texte, leere Throne oder Sackgassen', () => {
    const seen = new Set<string>();
    starts(base).slice(0, 4).forEach((s, i) => { const A = play({ who: s.who }); for (const id of live(A, 45, i + 1)) seen.add(id); for (const [id, n] of A.play!.goals) { const g = goalOf(id)!; clean(A, g.text(n)); } });
    expect([...seen].filter((id) => CARDS.some((c) => c.id === id)).length).toBeGreaterThan(15); expect([...seen].filter((id) => DEEDS.some((c) => c.id === id)).length).toBeGreaterThan(15);
  }, 60000);
  it('führt Feldzüge nach dem gewählten Plan', () => {
    const A = play(), P = A.play!, r = A.realms[kings[0].id]; start(A);
    const x = ctx(A, G)!, foe = DEEDS.find((d) => d.id === 'krieg')!;
    if (foe.fits(x) && !foe.off?.(x)) { P.luck = 0; act(A, G, { id: 'krieg' }); const w = A.wars.find((q) => q.end === undefined && q.sides.flat().includes(r.id)); if (w) { command(A, w.id, 2); expect(P.fronts[w.id].plan).toBe(2); new Historian(A, G).year(); command(A, w.id, 99); expect(P.fronts[w.id]?.plan ?? 2).toBe(2); } }
  });
  it('steht in der Weltdatei, und eine kaputte Rolle fällt einfach weg', async () => {
    const A = play(); start(A); act(A, G, { id: 'jagd' });
    const story: Story = { t: W.t, now: A, log: [], dead: [], series: {}, frames: [A] }, back = await decodeFile(await encodeFile(W, addFrame([], W), story, []));
    const short = (v: unknown) => JSON.parse(JSON.stringify(v, (_, n) => (typeof n === 'number' ? Number(n.toPrecision(3)) : n))); expect(short(back.story!.now.play)).toEqual(short(A.play));
    const B = back.story!.now; ensure(B); readPlay(B); expect(B.play).toBeDefined();
    for (const junk of [{}, { who: 'x' }, { ...A.play!, cards: null }, { ...A.play!, who: 999999 }, { ...A.play!, will: Number.NaN }]) { B.play = junk as never; readPlay(B); expect(B.play).toBeUndefined(); }
  });
  it('ruht in der Weltdatei, solange der Herrscher-Modus aus ist, und geht danach weiter', () => {
    const A = play(), who = A.play!.who, year = A.year; start(A); act(A, G, { id: 'jagd' });
    const lent = A.cities.filter((c) => c.lord !== undefined).length, gold = A.realms[kings[0].id].gold, books = A.play!.books, fresh = books?.fresh;
    // Beim Stilllegen kommt der Kronschatz zurück, und der Neuanfang eines verschuldeten Throns wird wieder verrechnet
    const returned = gold + (books?.vault ?? 0) + (fresh ? fresh[0] - fresh[1] : 0);
    readPlay(A, false);
    expect(A.play).toBeUndefined(); expect(A.idle!.who).toBe(who); expect(A.idle!.fiefs.length).toBe(lent); expect(A.cities.some((c) => c.lord !== undefined)).toBe(false); expect(A.realms[kings[0].id].gold).toBeCloseTo(returned, 6);
    const back = structuredClone(A); readPlay(back, true);
    expect(back.idle).toBeUndefined(); expect(back.play!.who).toBe(who); expect(back.cities.filter((c) => c.lord !== undefined).length).toBe(lent);
    // Mehrmals sichern und öffnen ändert nichts
    const again = structuredClone(A); readPlay(again, false); expect(json(again)).toBe(json(A));
    // Die Welt rechnet genau so, als gäbe es die Rolle nicht, und bleibt nie für eine Entscheidung stehen
    const none = structuredClone(A); delete none.idle; const H = new Historian(A, G), N = new Historian(none, G);
    while (A.year < year + 60) { H.year(); N.year(); expect(waiting(A)).toBe(false); }
    const { idle: _, ...rest } = A; expect(json(rest as Age)).toBe(json(none));
  });
  it('sucht nach langer Ruhe die Erben', () => {
    const A = play(), who = A.play!.who; start(A); readPlay(A, false);
    endLife(A, G, who); bury(A); expect(person(A, who)).toBeDefined();
    readPlay(A, true); expect(A.play!.over || (A.play!.who !== who && living(person(A, A.play!.who)))).toBe(true);
    if (!A.play!.over) { new Historian(A, G).year(); expect(A.play).toBeDefined(); expect(ctx(A, G)).toBeDefined(); }
  });
  it('macht in keinem Volk Kinder zu Eheleuten', () => {
    for (const p of base.people!) if (p.wed !== undefined && p.mate !== undefined && living(p)) expect(p.wed - p.born, `${lifeOf(base, p)}`).toBeGreaterThanOrEqual(17);
  });
});
