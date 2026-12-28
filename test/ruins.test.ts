import { beforeAll, describe, expect, it } from 'vitest';
import { buildGround, type Ground } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { newTownName, wane } from '../src/core/history/ruins';
import { findSites } from '../src/core/history/settle';
import { Teller } from '../src/core/history/teller';
import { NO_CITY, NO_REALM, alive, type Age } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(4000);
let G: Ground, base: Age;
beforeAll(() => {
  const W = createWorld(S, 'P', 'ruine', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
  for (let i = 0; i < 10; i++) driftStep(S, W);
  G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
  base = begin(G, W, defaultStart(S.n)).now;
  const H = new Historian(base, G);
  while (base.year < 500) H.year();
}, 60000);

describe('Ruinen', () => {
  it('leeren sich langsam, wenn die Grundlage fehlt, und niemand lebt danach dort', () => {
    const A = structuredClone(base), big = A.realms.filter(alive).sort((a, b) => b.cities - a.cities)[0], small = A.cities.filter((x) => alive(x) && x.realm === big.id && big.capital !== x.id).sort((a, b) => a.pop - b.pop).slice(0, 6), H = new Historian(A, G);
    // Einzelne können gerettet werden, etwa weil ein Hof dorthin zieht
    for (const x of small) { x.fades = A.year; x.peak = Math.round(x.pop); }
    let y = 0;
    for (; y < 200 && small.every(alive); y++) H.year();
    const c = small.find((x) => !alive(x))!;
    expect(alive(c)).toBe(false); expect(y).toBeGreaterThan(25); expect(c.end).toBeTruthy(); expect(c.peak).toBeGreaterThan(0);
    H.year();
    expect(A.home.includes(c.id)).toBe(false); expect(A.routes.some((r) => r.a === c.id || r.b === c.id)).toBe(false);
    for (const h of A.home) if (h !== NO_CITY) expect(alive(A.cities[h])).toBe(true);
    for (const r of A.realms.filter(alive)) expect(alive(A.cities[r.capital])).toBe(true);
  });
  it('verschont Hauptstädte und gibt einer Neugründung den alten Namen', () => {
    const A = structuredClone(base), cap = A.cities[A.realms.find(alive)!.capital], T = new Teller(A);
    cap.fades = 1; wane(A, G, T, cap, true); expect(alive(cap)).toBe(true); expect(cap.fades).toBeUndefined();
    const c = A.cities.find(alive)!; c.gone = A.year;
    expect(newTownName(A, G, c.cell, c.culture)).toBe(`Neu-${c.name}`);
  });
  it('hält die letzten Plätze für herrenloses Land frei', () => {
    const A = structuredClone(base), n = A.cities.filter(alive).length;
    // Fast voll: Nur draußen wird noch gegründet. Ganz voll: nirgends
    for (const c of findSites(A, G, Math.ceil(n * 1.1), 1e6)) expect(A.owner[c]).toBe(NO_REALM);
    expect(findSites(A, G, n, 1e6)).toEqual([]); expect(findSites(A, G, n * 3, 1e6).some((c) => A.owner[c] !== NO_REALM)).toBe(true);
  });
});
