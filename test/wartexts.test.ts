import { describe, expect, it } from 'vitest';
import { wonBy } from '../src/core/history/battle';
import { TROOPS } from '../src/core/history/troops';
import type { Age, Battle, War } from '../src/core/history/types';
import { TROOP_TEXTS, tide, tollText, troopUse, warStory, whyWon } from '../src/ui/wartexts';

const battle = (year: number, won: 0 | 1, o: Partial<NonNullable<Battle['told']>> = {}): Battle => ({ year, cell: year, won, told: { city: year, who: [0, 1], men: [3000, 1000], lost: won ? [300, 100] : [100, 300], mix: [[100, 0, 0, 0, 0, 0, 0], [100, 0, 0, 0, 0, 0, 0]], field: 0, walls: false, ...o } });
const war = (battles: Battle[], o: Partial<War> = {}) => ({ id: 0, name: '', sides: [[0], [1]], start: 10, end: 20, reason: 'land', why: '', score: 0, dead: 0, battles, ...o }) as War;
const A = { year: 30, realms: [{ id: 0, pop: 1e5 }, { id: 1, pop: 1e5 }], cities: [] } as unknown as Age;
describe('Kriege erklären', () => {
  it('kennt den Sieger auch, wenn ein Verbündeter untergegangen ist', () => {
    const b = battle(11, 0, { who: [7, 1] });
    expect(wonBy(war([b]), b)).toBe(0); expect(wonBy(war([b]), { ...b, won: 1 })).toBe(1);
    const c = battle(12, 1, { who: [7, 8], lost: [300, 100] }); expect(wonBy(war([c]), c)).toBe(1);
    // Wer im Gegenangriff steht, gehört im Krieg zu den Verteidigern
    const d = battle(13, 1, { who: [1, 0] }); expect(wonBy(war([d]), d)).toBe(0);
  });
  it('nennt Gründe für und gegen den Sieger', () => {
    const b = battle(11, 1, { walls: true, field: 1 }), t = whyWon(war([b]), b).join(' ');
    expect(t).toContain('Mauern'); expect(t).toContain('Bergland'); expect(t).toContain('Dagegen sprach: {r:0} hat rund 3-mal so viele Kämpfer.');
    const c = battle(11, 0); expect(whyWon(war([c]), c)).toEqual(['{r:0} hat rund 3-mal so viele Kämpfer.']);
    expect(tollText(war([c]), c)).toContain('etwa 3 von 100');
  });
  it('erzählt den Verlauf mit Wende und rechnet wie der Krieg selbst', () => {
    const w = war([battle(11, 0), battle(12, 1), battle(13, 1, { who: [1, 0] }), battle(14, 1, { who: [1, 0], lost: [900, 900] })]);
    expect(tide(w).map((x) => x[1])).toEqual([1, 0.6, -0.4, -1.4]);
    const t = warStory(A, w).join(' ');
    for (const s of ['im Jahr 11 um {c:11}', 'eine geht an die Angreifer und drei an die Verteidiger', '{c:14} im Jahr 14', 'Wende kommt im Jahr 13']) expect(t).toContain(s);
    expect(warStory(A, war([]))).toHaveLength(1);
  });
  it('erklärt jede Truppenart', () => { expect(TROOP_TEXTS.length).toBe(TROOPS.length); TROOPS.forEach((_, i) => expect(troopUse(i)).toMatch(/\.$/)); });
});
