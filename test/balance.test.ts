import { describe, expect, it } from 'vitest';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { bury } from '../src/core/history/dynasty';
import { defence, power, startWar, tie, warOf } from '../src/core/history/politics';
import { Teller } from '../src/core/history/teller';
import { DEAR, HUNGER } from '../src/core/history/trade';
import { TROOPS, strength } from '../src/core/history/troops';
import { alive, type Age, type City } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(8000);
function world(seed: string, years: number, look: (A: Age) => void) {
  const W = createWorld(S, 'P', seed, { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
  for (let i = 0; i < 15; i++) driftStep(S, W);
  const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate })), A = begin(G, W, defaultStart(S.n)).now, H = new Historian(A, G);
  while (A.year < years) { H.year(); bury(A); if (A.year % 25 === 0 && A.year > 300) look(A); }
  return A;
}

// Zielwerte aus docs/aufbau.md, Abschnitt „Balance“, hier mit weitem Spielraum: Zwei Welten streuen stärker als vierundzwanzig.
describe('Balance', () => {
  const bread: number[] = [], worlds = ['w1', 'w2'].map((s) => world(s, 1000, (A) => bread.push(...A.cities.filter(alive).map((c: City) => c.price[0])))), wars = worlds.flatMap((A) => A.wars.filter((w) => w.end !== undefined && w.reason !== 'aufstand'));
  it('lässt Angreifer öfter siegen als Verteidiger, aber nicht fast immer', () => {
    expect(wars.length).toBeGreaterThan(120);
    const won = wars.filter((w) => w.score >= 1).length / wars.length, lost = wars.filter((w) => w.score <= -1).length / wars.length;
    expect(won).toBeGreaterThan(0.45); expect(won).toBeLessThan(0.8); expect(lost).toBeGreaterThan(0.1);
  });
  it('kennt teures Brot und Hunger, aber beides bleibt die Ausnahme', () => {
    const share = (v: number) => bread.filter((p) => p > v).length / bread.length;
    expect(share(DEAR)).toBeGreaterThan(0.01); expect(share(DEAR)).toBeLessThan(0.2); expect(share(HUNGER)).toBeGreaterThan(0); expect(share(HUNGER)).toBeLessThan(0.08);
  });
  it('kennt wenige Metropolen und viele kleine Städte', () => {
    for (const A of worlds) { const p = A.cities.filter(alive).map((c) => c.pop).sort((a, b) => b - a), n = p.length >> 1; expect(p[0] / p[n]).toBeGreaterThan(8); expect(p[0] / p[n]).toBeLessThan(120); }
  });
  it('lässt kein Volk die ganze Welt erobern', () => { for (const A of worlds) { const all = A.cities.filter(alive); for (const r of A.realms.filter(alive)) expect(all.filter((c) => c.realm === r.id).length / all.length).toBeLessThan(0.5); } });
  it('ruft Nachbarn zu Hilfe, wenn ein Riese einen Zwerg angreift', () => {
    let helped = 0;
    for (const base of worlds) for (const a of base.realms.filter(alive).sort((x, y) => y.cities - x.cities).slice(0, 3)) for (const key of Object.keys(base.ties)) {
      const pair = key.split('-').map(Number); if (!pair.includes(a.id)) continue;
      const b = base.realms[pair[0] === a.id ? pair[1] : pair[0]]; if (!alive(b) || warOf(base, b.id).length || warOf(base, a.id).length || power(base, a) < 2 * power(base, b)) continue;
      // Ob jemand hilft, ist auch Glück: jeden Überfall viermal mit anderen Würfeln
      for (let luck = 0; luck < 4; luck++) {
        const A = structuredClone(base); A.dice = (A.dice + luck * 7919) | 0;
        const w = startWar(A, new Teller(A), a.id, b.id, 'beute', 'Es geht um Beute.');
        for (const n of w.sides[1].slice(1)) { expect(alive(A.realms[n])).toBe(true); expect(w.sides[0]).not.toContain(n); expect(tie(A, n, a.id).pact).toBeUndefined(); }
        helped += Number(w.sides[1].length > 1);
      }
    }
    expect(helped).toBeGreaterThan(0);
  });
  it('macht jedes Reich im eigenen Land stärker', () => { for (const A of worlds) for (const r of A.realms.filter(alive)) expect(defence(A, r)).toBeGreaterThan(power(A, r)); });
  it('belohnt gemischte Heere: Zu jeder einzelnen Art gibt es für denselben Sold eine bessere Mischung', () => {
    const usual = [0.4, 0.2, 0.17, 0.12, 0.09, 0.02, 0], pay = (m: number[]) => m.reduce((s, v, i) => s + v * TROOPS[i].cost, 0), worth = (m: number[]) => ([0, 1, 2] as const).reduce<number>((s, f) => s + strength(m, usual, f, false, true) / strength(usual, m, f, false, false), 0) + strength(m, usual, 0, true, true) / strength(usual, m, 0, true, false);
    const mixes: number[][] = [], fill = (m: number[], left: number) => { if (m.length === 5) mixes.push([...m, left / 5, 0]); else for (let k = 0; k <= left; k++) fill([...m, k / 5], left - k); }; fill([], 5);
    // Fußvolk ist die billigste Art, darunter gibt es nichts zu mischen
    TROOPS.slice(1, 6).forEach((t, i) => { const pure = TROOPS.map((_, j) => (j === i + 1 ? 1 : 0)), best = Math.max(...mixes.filter((m) => pay(m) <= t.cost + 1e-9 && !m.includes(1)).map(worth)); expect(worth(pure), t.name).toBeLessThan(best); });
  });
});
