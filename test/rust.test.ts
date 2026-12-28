import { describe, expect, it } from 'vitest';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { grip } from '../src/core/history/politics';
import { dawn, rust, rustYear } from '../src/core/history/rust';
import { Teller } from '../src/core/history/teller';
import { alive, type Age } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { plain } from '../src/ui/storytext';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'rost', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
const { now: base } = begin(G, W, defaultStart(S.n)), H = new Historian(base, G);
while (base.year < 200) H.year();
const some = (): { A: Age; r: Age['realms'][number] } => { const A = structuredClone(base), r = A.realms.filter(alive).sort((a, b) => b.cities - a.cities)[0]; r.gov = 2; r.order = { year: A.year, house: r.ruler.house, gov: 2 }; return { A, r }; };

describe('Alte Reiche', () => {
  it('erstarren mit den Jahrhunderten und halten dann weniger zusammen', () => {
    const { A, r } = some(), young = grip(A, r); let last = rust(A, r);
    expect(last).toBe(0);
    for (let i = 0; i < 12; i++) { A.year += 50; const v = rust(A, r); expect(v).toBeGreaterThanOrEqual(last); last = v; }
    expect(last).toBe(1); expect(grip(A, r)).toBeLessThan(young);
  });
  it('erneuern sich mit einem neuen Haus oder einer neuen Regierungsform', () => {
    for (const change of [(r: Age['realms'][number]) => { r.ruler.house = 'Neuhaus'; }, (r: Age['realms'][number]) => { r.gov = 4; }]) { const { A, r } = some(); A.year += 600; expect(rust(A, r)).toBe(1); change(r); rustYear(A, new Teller(A), r); expect(rust(A, r)).toBe(0); }
  });
  it('werden von klugen Herrschern neu geordnet, und die Chronik erzählt davon', () => {
    const { A, r } = some(), T = new Teller(A); r.cities = 5; r.ruler.wise = 1; r.ruler.since = A.year; A.year += 600;
    for (let i = 0; i < 3000 && !T.log.length; i++) rustYear(A, T, r);
    expect(T.log).toHaveLength(1); expect(rust(A, r)).toBe(0); expect(plain(A, T.log[0].text)).not.toMatch(/undefined|\{/);
  });
  it('waren einmal jung und wehrhaft', () => { const { A, r } = some(); r.founded = A.year; expect(dawn(A, r)).toBe(1); A.year += 100; expect(dawn(A, r)).toBe(0); });
  it('kommen auch ohne Eintrag aus älteren Dateien zurecht', () => { const { A, r } = some(); delete r.order; rustYear(A, new Teller(A), r); expect(r.order).toBeTruthy(); });
});
