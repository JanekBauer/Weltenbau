import { describe, expect, it } from 'vitest';
import { HALT, LAST, ORDERS, SCHUSS, STURM, VOR, answer, exchange, fallen, left, open, replay, type Fight } from '../src/core/history/battle';
import { canRewrite, rewrite, settleEdit } from '../src/core/history/edit';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { alive, type Age, type Told } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { mulberry32 } from '../src/core/random';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const told = (o: Partial<Told> = {}): Told => ({ city: 0, who: [0, 1], men: [50000, 30000], lost: [6000, 8000], mix: [[30, 20, 15, 15, 12, 8, 0], [35, 25, 20, 8, 10, 2, 0]], field: 0, walls: true, odds: 1, ...o });
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const wins = (order: number, t: Told, against?: number) => { let n = 0; for (let i = 0; i < 200; i++) { const r = mulberry32(i * 31 + 7), F = open(t); while (F.winner === undefined) exchange(F, [order, against ?? answer(F, 1, r)], r); n += 1 - F.winner; } return n / 200; };

describe('Schlachten', () => {
  it('laufen beim Nachspielen genau so aus, wie es in der Geschichte steht', () => {
    for (const won of [0, 1] as const) for (let seed = 1; seed < 30; seed++) {
      const t = told({ walls: seed % 2 === 0, field: (seed % 3) as 0 | 1 | 2 }), F = replay(t, won, seed);
      expect(F.winner).toBe(won); expect(F.rounds.length).toBe(5);
      fallen(F).forEach((v, i) => expect(Math.abs(v - t.lost[i])).toBeLessThan(t.lost[i] * 0.02 + 2));
      left(F).forEach((v, i) => expect(Math.abs(v + t.lost[i] - t.men[i])).toBeLessThan(t.men[i] * 0.02));
      expect(F.rounds.at(-1)!.mood[won]).toBeGreaterThan(F.rounds.at(-1)!.mood[1 - won]);
      expect(replay(t, won, seed)).toEqual(F);
    }
  });
  it('zeigen auch hohe Verluste ganz, wenn eine Truppenart dabei aufgerieben wird', () => {
    for (let seed = 1; seed < 30; seed++) {
      const t = told({ men: [30000, 9000], lost: [4000, 8100], mix: [[30, 20, 15, 15, 12, 8, 0], [70, 2, 3, 20, 2, 3, 0]] }), F = replay(t, 0, seed);
      fallen(F).forEach((v, i) => expect(Math.abs(v - t.lost[i])).toBeLessThan(5)); expect(F.men.flat().every((v) => v >= 0)).toBe(true);
    }
  });
  it('kommen auch mit leeren und winzigen Heeren zurecht', () => {
    for (const men of [[0, 0], [1, 40], [900000, 10]] as [number, number][]) {
      const t = told({ men, lost: [0, 0] }), r = mulberry32(3);
      for (const F of [replay(t, 1, 4), ((): Fight => { const G = open(t); while (G.winner === undefined) exchange(G, [answer(G, 0, r), answer(G, 1, r)], r); return G; })()]) {
        expect(F.rounds.length).toBeLessThanOrEqual(LAST);
        for (const x of F.rounds) expect([...x.lost.flat(), ...x.mood].every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
        expect(F.men.flat().every((v) => v >= 0)).toBe(true);
      }
    }
  });
  it('hängen von Befehlen und Kräften ab', () => {
    const even = told();
    expect(wins(SCHUSS, even)).toBeGreaterThan(wins(STURM, even) + 0.2);
    expect(wins(STURM, even, HALT)).toBeLessThan(wins(STURM, even, SCHUSS));
    expect(wins(VOR, told({ odds: 2 }))).toBeGreaterThan(0.9); expect(wins(VOR, told({ odds: 0.4 }))).toBeLessThan(0.1);
    expect(ORDERS.length).toBe(5);
  });
  it('lassen sich in einen laufenden Krieg übernehmen, danach stimmt die Welt noch', () => {
    const S = buildSphere(8000), W = createWorld(S, 'Probe', 'schlacht', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
    for (let i = 0; i < 20; i++) driftStep(S, W);
    const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate })), A = begin(G, W, defaultStart(S.n)).now, H = new Historian(A, G);
    let flips = 0;
    while (A.year < 1100 && flips < 25) {
      H.year();
      if (A.year % 3) continue;
      for (const w of A.wars) w.battles.forEach((_, i) => {
        if (!canRewrite(A, w.id, i) || flips >= 25) return;
        const B: Age = structuredClone(A), x = B.wars[w.id].battles[i], t = x.told!, was = B.cities[t.city].realm, winner = was === t.who[0] ? 1 : 0;
        const log = rewrite(B, w.id, i, winner, [500, 400]); settleEdit(B, G); flips++;
        expect(log.length).toBeGreaterThan(0); expect(B.cities[t.city].realm).toBe(t.who[winner]);
        expect(B.realms.filter(alive).every((r) => alive(B.cities[r.capital]) && B.cities[r.capital].realm === r.id && r.army > 0)).toBe(true);
        expect(sum(t.lost)).toBe(900);
        new Historian(B, G).year();
      });
    }
    expect(flips).toBeGreaterThan(3);
  });
});
