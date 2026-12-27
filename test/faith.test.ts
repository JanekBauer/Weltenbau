import { describe, expect, it } from 'vitest';
import { RULES, addFaith, faithYear, schism } from '../src/core/history/faith';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { schismName } from '../src/core/history/peoples';
import { tie } from '../src/core/history/politics';
import { Teller } from '../src/core/history/teller';
import { alive } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { mulberry32 } from '../src/core/random';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { toFaith } from '../src/ui/faiths';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'glaube', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
const { now: A, log } = begin(G, W, defaultStart(S.n)), H = new Historian(A, G);
while (A.year < 1400) log.push(...H.year());
const fresh = () => structuredClone(A);

describe('Glauben', () => {
  it('spalten sich, und jeder lebende hat heilige Stadt und Gebot', () => {
    const kids = A.faiths.filter((f) => f.from !== undefined);
    expect(kids.length).toBeGreaterThan(1);
    for (const f of kids) { expect(f.since - A.faiths[f.from!].since).toBeGreaterThanOrEqual(149); expect(schism({ ...A, year: f.since + 1 }, f.id, f.from!)).toBe(true); expect(schism({ ...A, year: f.since + 900 }, f.id, f.from!)).toBe(false); }
    for (const f of A.faiths) {
      const n = A.cities.filter((c) => alive(c) && c.faith === f.id).length;
      if (n && f.since < A.year - 10) { expect(A.cities[f.holy!]).toBeTruthy(); expect(RULES[f.rule!]).toBeTruthy(); expect(f.gone).toBeUndefined(); }
    }
    expect(new Set(A.faiths.map((f) => f.name)).size).toBe(A.faiths.length);
    expect(A.wars.some((w) => w.reason === 'glaube')).toBe(true);
  });
  it('rufen zum Krieg, wenn die heilige Stadt Andersgläubigen gehört', () => {
    const B = fresh(), [x, y] = B.realms.filter(alive).sort((a, b) => b.army - a.army), T = new Teller(B);
    for (const w of B.wars) w.end ??= B.year;
    const f = addFaith(B, T, B.cities[x.capital], { rule: 0 });
    x.faith = f.id; f.holy = y.capital; x.tired = 0; x.army = y.army * 3;
    const t = tie(B, x.id, y.id); t.pact = undefined; t.truce = undefined;
    for (let i = 0; i < 80 && !B.wars.some((w) => w.end === undefined && w.goal === y.capital); i++) { B.year++; t.touch = B.year; if (B.year % 10 === 0) B.year++; x.faith = f.id; B.cities[x.capital].faith = f.id; faithYear(B, G, T, () => true); }
    const war = B.wars.find((w) => w.end === undefined && w.goal === y.capital)!;
    expect(war.name).toContain('Heiliger Krieg');
    expect(war.sides[0][0]).toBe(x.id);
    expect(war.sides[0].some((r) => war.sides[1].includes(r))).toBe(false);
  });
  it('ziehen ein gespieltes Reich nicht ohne dessen Herrscher in den Krieg', () => {
    const B = fresh(), [x, y] = B.realms.filter(alive).sort((a, b) => b.army - a.army), T = new Teller(B);
    for (const w of B.wars) w.end ??= B.year;
    B.wars = [];
    B.play = { who: x.ruler.id } as never;
    const f = addFaith(B, T, B.cities[x.capital], { rule: 0 });
    x.faith = f.id; f.holy = y.capital; x.tired = 0; x.army = y.army * 3;
    const t = tie(B, x.id, y.id); t.pact = undefined; t.truce = undefined;
    for (let i = 0; i < 60; i++) { B.year += B.year % 10 === 9 ? 2 : 1; t.touch = B.year; x.faith = f.id; B.cities[x.capital].faith = f.id; faithYear(B, G, T, () => true); }
    expect(B.wars.some((w) => w.sides[0].includes(x.id))).toBe(false);
  });
  it('ziehen die heilige Stadt um, wenn sie untergeht', () => {
    const B = fresh(), f = B.faiths.find((x) => B.cities.filter((c) => alive(c) && c.faith === x.id).length > 3 && x.gone === undefined)!;
    B.cities[f.holy!].gone = B.year; B.year = Math.ceil(B.year / 10) * 10;
    const was = f.holy; faithYear(B, G, new Teller(B), () => false);
    expect(f.holy).not.toBe(was); expect(alive(B.cities[f.holy!])).toBe(true);
  });
  it('beugt und bildet Namen richtig', () => {
    expect(toFaith('Reiner Kult der Sonne')).toBe('dem Reinen Kult der Sonne');
    expect(toFaith('Glaube der Erde')).toBe('dem Glauben der Erde');
    expect(schismName(mulberry32(3), 'Kult der Sonne', [])).toMatch(/^\S+er (Kult|Glaube|Orden|Weg) der Sonne$/);
  });
});
