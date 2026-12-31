import { describe, expect, it } from 'vitest';
import { Annals } from '../src/core/history/annals';
import type { Person } from '../src/core/history/persons';
import type { Age, Story } from '../src/core/history/types';
import { records } from '../src/ui/records';

const who = (o: Partial<Person>) => ({ name: `P${o.id}`, sex: 0, house: 0, folk: 0, born: 100, kids: 0, at: 0, stats: [], traits: [], look: 0, ...o }) as Person;
const city = (id: number, pop: number, under: [number, number][]) => ({ id, pop, under, realm: 0, founded: 1 });
const A = { year: 400, people: [who({ id: 1, sits: [[0, 100, 180]] }), who({ id: 2, sits: [[1, 150]] })], houses: [], plagues: [], cities: [city(0, 90000, [[1, 0], [50, 1], [60, 0], [70, 1]]), city(1, 1000, [[1, 0]])],
  realms: [{ id: 0, founded: 1, gone: 200 }, { id: 1, founded: 100 }], wars: [{ sides: [[0], [1]], start: 120, end: 130, dead: 9000 }, { sides: [[1], [0]], start: 150, end: 151, dead: 20000 }] } as unknown as Age;
const S = { frames: [{ ...A, year: 300, cities: [city(0, 250000, [[1, 0]])] }], series: { 'r0.leute': { from: 0, v: [1, 2, 9e6, 3] }, 'r1.leute': { from: 0, v: [1, 2, 3e6] } } } as unknown as Pick<Story, 'frames' | 'series'>;
describe('Rekorde', () => {
  it('finden das Größte der ganzen Geschichte, auch wenn es längst vorbei ist', () => {
    const R = Object.fromEntries(records(S, A, new Annals(A)).map((x) => [x.title, x.text]));
    expect(R['Längste Herrschaft']).toBe('{p:2|P2} herrscht seit 250 Jahren über {r:1}, bis heute.');
    expect(R['Ältestes Reich']).toBe('{r:1} besteht seit 300 Jahren.');
    expect(R['Größtes Reich aller Zeiten']).toContain('{r:0} lebten im Jahr 10 9 Mio.');
    expect(R['Größte Stadt aller Zeiten']).toContain('{c:0} hatte im Jahr 300 250 Tsd.');
    expect(R['Am meisten umkämpft']).toContain('3-mal');
    expect(R['Längster Krieg']).toContain('kämpften 10 Jahre'); expect(R['Blutigster Krieg']).toContain('20 Tsd.');
  });
  it('schweigen in einer leeren Welt', () => { const E = { year: 1, people: [], houses: [], plagues: [], cities: [], realms: [], wars: [] } as unknown as Age; expect(records({ frames: [], series: {} }, E, new Annals(E))).toEqual([]); });
});
