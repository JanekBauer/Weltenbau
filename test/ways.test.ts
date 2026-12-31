import { describe, expect, it } from 'vitest';
import { GOODS } from '../src/core/history/trade';
import type { Route } from '../src/core/history/types';
import { GOOD_TEXTS } from '../src/ui/goodtexts';
import { landReach, mainGood, wayName } from '../src/ui/ways';

const way = (flow: Record<number, number>, sea = false): Route => ({ a: 1, b: 2, cells: [], days: 5, sea, worth: 1, flow: GOODS.map((_, i) => flow[i] ?? 0) });
describe('Handelswege', () => {
  it('heißen nach der wertvollsten Ladung, egal in welche Richtung sie geht', () => {
    expect(wayName(way({ 0: 5, 4: -3 }))).toBe('Salzstraße');
    expect(wayName(way({ 14: 1 }, true))).toBe('Gewürzroute');
    expect(mainGood(way({}))).toBe(-1); expect(wayName(way({}))).toBe('Straße');
  });
  it('tragen teure Waren weiter als schwere', () => {
    expect(GOOD_TEXTS.length).toBe(GOODS.length);
    const at = (n: string) => landReach(GOODS.findIndex((g) => g.name === n));
    expect(at('Edelsteine')).toBeGreaterThan(at('Getreide') * 3); expect(at('Holz')).toBeLessThan(at('Getreide'));
  });
});
