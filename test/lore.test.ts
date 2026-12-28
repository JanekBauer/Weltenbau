import { describe, expect, it } from 'vitest';
import { addFolk } from '../src/core/history/edit';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { ARTS, gifts, knows, loreYear, ready, setArt } from '../src/core/history/lore';
import { Teller } from '../src/core/history/teller';
import type { Age, Culture } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'wissen', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
const tell = (magic: number, years: number) => { const { now: A, log } = begin(G, W, { ...defaultStart(S.n), magic }), H = new Historian(A, G); while (A.year < years) log.push(...H.year()); return { A, log }; };
const magical = (k: Culture) => ARTS.some((a, i) => a.branch === 'magie' && knows(k, i));
const sound = (A: Age) => A.cultures.every((k) => ARTS.every((a, i) => !knows(k, i) || a.needs.every((n) => knows(k, n))));

describe('Wissen und Magie', () => {
  it('hat einen Baum ohne Kreise, in dem nichts vor seiner Voraussetzung reift', () => {
    ARTS.forEach((a, i) => { for (const n of a.needs) { expect(ARTS[n]).toBeTruthy(); expect(n).not.toBe(i); expect(ARTS[n].at).toBeLessThanOrEqual(a.at); } });
    const depth = (i: number, seen: number[]): number => { expect(seen).not.toContain(i); return 1 + Math.max(0, ...ARTS[i].needs.map((n) => depth(n, [...seen, i]))); };
    ARTS.forEach((_, i) => expect(depth(i, [])).toBeLessThan(9));
  });
  it('wächst mit der Zeit, und jede Erfindung hat genau einen ersten Entdecker', () => {
    const { A, log } = tell(1, 1000);
    expect(sound(A)).toBe(true);
    const sizes = A.cultures.filter((k) => k.gone === undefined).map((k) => Object.keys(k.arts!).length);
    expect(Math.max(...sizes)).toBeGreaterThan(10);
    expect(new Set(sizes).size).toBeGreaterThan(2);
    ARTS.forEach((a) => expect(log.filter((e) => e.kind === 'wissen' && e.weight === 3 && e.text.endsWith(` ${a.what}.`)).length).toBeLessThanOrEqual(1));
  });
  it('kennt Magie nur, wo es sie gibt', () => {
    const none = tell(0, 700).A, lots = tell(2, 700).A;
    expect(none.cultures.some(magical)).toBe(false);
    expect(lots.cultures.filter(magical).length).toBeGreaterThan(4);
  });
  it('lernt von Hand samt Voraussetzungen und vergisst samt Folgen', () => {
    const { A } = tell(1, 60), k = A.cultures[0], steam = ARTS.findIndex((a) => a.name === 'Dampfkraft'), bronze = ARTS.findIndex((a) => a.name === 'Bronzeguss');
    k.arts = {};
    expect(gifts(k).craft).toBe(1);
    setArt(k, steam, true, 60);
    expect(knows(k, bronze)).toBe(true); expect(gifts(k).craft).toBeGreaterThan(1.5); expect(sound(A)).toBe(true);
    setArt(k, bronze, false, 60);
    expect(knows(k, steam)).toBe(false); expect(sound(A)).toBe(true);
    expect(ready(A, k, bronze)).toBe(true);
  });
  it('gibt Völkern aus alten Dateien und eigenen Völkern passendes Wissen', () => {
    const { A } = tell(1, 60);
    for (const k of A.cultures) { delete k.arts; k.tech = 0.6; }
    delete A.magic;
    const own = addFolk(A, 0);
    loreYear(A, new Teller(A));
    for (const k of [...A.cultures, own]) { expect(Object.keys(k.arts!).length).toBeGreaterThan(5); expect(magical(k)).toBe(false); }
    expect(sound(A)).toBe(true);
  });
  it('wird oben immer langsamer und nie höher als 1,1', () => {
    const { A } = tell(1, 60), k = A.cultures[0], T = new Teller(A), step = (from: number) => { for (const x of A.cultures) x.tech = from; loreYear(A, T); return k.tech - from; };
    const low = step(0.6), high = step(1), end = step(1.0999);
    expect(high).toBeGreaterThan(0); expect(high).toBeLessThan(low * 0.4); expect(k.tech).toBeLessThanOrEqual(1.1); expect(end).toBeGreaterThanOrEqual(0);
  });
  it('vergisst Wissen, wenn die Städte eines Volks verfallen, aber nicht, was Handelspartner können', () => {
    const { A } = tell(1, 300), T = new Teller(A), k = A.cultures.find((x) => A.cities.some((c) => c.culture === x.id && c.gone === undefined))!, steam = ARTS.findIndex((a) => a.name === 'Dampfkraft');
    const home = A.cities.find((c) => c.culture === k.id && c.gone === undefined)!, other = A.cities.find((c) => c.culture !== k.id && c.gone === undefined)!, q = A.cultures[other.culture];
    k.arts = {}; setArt(k, steam, true, 300); q.arts = {}; setArt(q, steam, true, 300); q.high = 0;
    const decay = () => { for (let i = 0; i < 400; i++) { k.high = 5e7; loreYear(A, T); } };
    A.routes = [{ a: home.id, b: other.id, worth: 1, flow: [], path: [] } as unknown as Age['routes'][number]];
    decay(); expect(knows(k, steam)).toBe(true);
    A.routes = []; decay(); expect(knows(k, steam)).toBe(false); expect(sound(A)).toBe(true);
    expect(T.log.some((e) => e.kind === 'wissen' && e.text.includes('vergessen die'))).toBe(true);
  });
});
