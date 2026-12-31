import { describe, expect, it } from 'vitest';
import { GOVS, type Age, type Realm, type Tie } from '../src/core/history/types';
import { GOV_TEXTS, areaLike, heirsOf, pactText, rise } from '../src/ui/realmtexts';

describe('Texte zum Reich', () => {
  it('gibt es für jede Regierung und passende Vergleiche für die Fläche', () => {
    expect(GOV_TEXTS.length).toBe(GOVS.length);
    expect(areaLike(5000)).toBeNull(); expect(areaLike(5.1e6)).toBe('Etwa so groß wie das Römische Reich im Jahr 117'); expect(areaLike(9e7)).toContain('Größer als das Britische');
  });
  it('finden den Höhepunkt und die Erben eines Reichs', () => {
    const at = (year: number, pop: number, gone?: number) => ({ year, realms: [{ founded: 10, pop, gone }] }) as unknown as Age;
    const l = rise([at(5, 0), at(50, 80), at(90, 40)], at(120, 0, 100), 0);
    expect(l.list).toEqual([[50, 80], [90, 40]]); expect(l.year).toBe(50);
    const A = { cities: [{ under: [[10, 0], [99, 2]] }, { under: [[10, 0], [100, 2]] }, { under: [[10, 0], [40, 1]] }] } as unknown as Age;
    expect(heirsOf(A, { id: 0, gone: 100 } as Realm)).toEqual([[2, 2]]);
  });
  it('erklären Verträge', () => {
    const A = { year: 200 } as Age;
    expect(pactText(A, { pact: 'bund', since: 150 } as Tie)).toContain('seit 150'); expect(pactText(A, { truce: 210 } as Tie)).toContain('Waffenruhe'); expect(pactText(A, { truce: 90 } as Tie)).toBe('');
  });
});
