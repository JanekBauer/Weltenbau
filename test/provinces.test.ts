import { describe, expect, it } from 'vitest';
import { giveCity, removeCity, settleEdit } from '../src/core/history/edit';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { handOver } from '../src/core/history/politics';
import { TOWNS, closeProvince, countyOf, foundProvince, joinProvinces, moveTown, openProvince, paintProvince, provinceOf, provinceYear, provincesOf, realmOf, tidyProvinces, townsOf } from '../src/core/history/provinces';
import { Teller } from '../src/core/history/teller';
import { NO_PROV, alive, type Age } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { decodeFile, encodeFile } from '../src/core/pack';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'provinz', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }), G = buildGround(S, W, N);
const start = begin(G, W, defaultStart(S.n)).now, H = new Historian(start, G);
while (start.year < 1000) H.year();
const fresh = () => structuredClone(start), big = (A = start) => A.realms.filter(alive).sort((a, b) => b.cities - a.cities)[0];

describe('Provinzen', () => {
  it('teilen große Reiche in Gruppen von wenigen Städten', () => {
    const A = start, r = big(), P = provincesOf(A, r.id), C = A.cities.filter((c) => alive(c) && c.realm === r.id);
    expect(C.length).toBeGreaterThan(7);
    expect(P.flatMap((p) => townsOf(A, p.id)).length).toBe(C.length);
    expect(Math.max(...P.map((p) => townsOf(A, p.id).length))).toBeLessThanOrEqual(TOWNS);
    expect(C.length / P.length).toBeGreaterThan(1.8);
    expect(new Set(A.provinces!.filter(alive).map((p) => p.name)).size).toBe(A.provinces!.filter(alive).length);
  });
  it('wechseln mit ihrem Hauptort das Reich, die übrigen Städte bleiben zurück', () => {
    const A = fresh(), r = big(A), p = provincesOf(A, r.id).find((x) => townsOf(A, x.id).length > 1)!, rest = townsOf(A, p.id).filter((c) => c.id !== p.seat), to = A.realms.find((x) => alive(x) && x.id !== r.id)!;
    handOver(A, A.cities[p.seat], to.id); provinceYear(A, G, new Teller(A));
    expect(realmOf(A, p).id).toBe(to.id);
    for (const c of rest) { expect(c.prov).not.toBe(p.id); expect(realmOf(A, provinceOf(A, c)!).id).toBe(r.id); }
  });
  it('überstehen den Verlust des Hauptorts und kehren mit altem Namen zurück', () => {
    const A = fresh(), p = A.provinces!.find((x) => alive(x) && townsOf(A, x.id).length > 3)!, old = p.seat;
    removeCity(A, old); settleEdit(A, G);
    expect(alive(p)).toBe(true); expect(p.seat).not.toBe(old);
    const B = fresh(), q = provincesOf(B, big(B).id)[0], seat = B.cities[q.seat], name = q.name, n = B.provinces!.length;
    for (const c of townsOf(B, q.id)) delete c.prov;
    tidyProvinces(B); expect(alive(q)).toBe(false);
    expect(foundProvince(B, seat).name).toBe(name); expect(alive(q)).toBe(true); expect(B.provinces!.length).toBe(n);
  });
  it('lassen sich von Hand umbauen, aber nicht über Reichsgrenzen', () => {
    const A = fresh(), r = big(A), [p, q] = provincesOf(A, r.id).sort((a, b) => townsOf(A, b.id).length - townsOf(A, a.id).length), town = townsOf(A, p.id).find((c) => c.id !== p.seat)!;
    expect(moveTown(A, town.id, q.id)).toBe(q); expect(town.prov).toBe(q.id); expect(p.fixed).toBe(true);
    const own = moveTown(A, town.id)!; expect(own.seat).toBe(town.id); expect(own.fixed).toBe(true);
    const abroad = A.provinces!.find((x) => alive(x) && realmOf(A, x).id !== r.id)!;
    expect(moveTown(A, town.id, abroad.id)).toBeUndefined(); expect(town.prov).toBe(own.id);
    const n = townsOf(A, p.id).length + townsOf(A, q.id).length;
    joinProvinces(A, q.id, p.id); expect(townsOf(A, p.id).length).toBe(n); expect(alive(q)).toBe(false);
  });
  it('ordnen sich im Handbetrieb nur auf Wunsch', () => {
    const A = fresh(), r = big(A), c = A.cities.find((x) => alive(x) && x.realm === r.id && x.id !== provinceOf(A, x)!.seat)!;
    giveCity(A, c.id, -1); settleEdit(A, G, []);
    expect(c.prov).toBeUndefined();
    settleEdit(A, G, ['provinzen']); expect(provinceOf(A, c)!.seat).toBe(c.id);
  });
  it('verändern den Lauf der Geschichte nicht, stehen in der Datei und entstehen in alten Welten von selbst', async () => {
    const story = { now: fresh(), frames: [], log: [], series: {}, origin: 1 }, back = (await decodeFile(await encodeFile(W, [], story as never))).story!.now;
    expect(back.provinces).toEqual(start.provinces); expect(back.cities.map((c) => c.prov)).toEqual(start.cities.map((c) => c.prov));
    const old = fresh(); delete old.provinces; for (const c of old.cities) delete c.prov;
    const T = new Teller(old), dice = old.dice; provinceYear(old, G, T);
    expect(old.dice).toBe(dice); expect(T.log.length).toBe(0); expect(old.provinces!.length).toBeGreaterThan(3);
  });

  it('sind zusammenhängend und ähnlich groß', () => {
    const A = start, P = A.provinces!.filter(alive), size = P.map((p) => townsOf(A, p.id).length);
    // Ein Reich mit einer einzigen Stadt hat zwangsläufig eine Provinz mit einer Stadt, es zählt hier nicht
    const bigger = P.map((p, i) => [A.realms[townsOf(A, p.id)[0].realm].cities, size[i]]).filter(([cities]) => cities > 1);
    expect(bigger.filter(([, n]) => n === 1).length / bigger.length).toBeLessThan(0.35);
    let main = 0, all = 0;
    for (const p of P) {
      const left = new Set([...G.land].filter((c) => countyOf(A, c) === p.id)); let most = 0; all += left.size;
      for (const c of left) { left.delete(c); const part = [c]; for (const x of part) for (let q = S.off[x]; q < S.off[x + 1]; q++) if (left.delete(S.nb[q])) part.push(S.nb[q]); most = Math.max(most, part.length); }
      main += most;
    }
    expect(main / all).toBeGreaterThan(0.95);
  });
  const land = (A: Age) => [...G.land].map((c) => countyOf(A, c));
  it('lassen sich malen, und nur gemaltes Land wechselt', () => {
    const A = fresh(), r = big(A), p = provincesOf(A, r.id).find((x) => townsOf(A, x.id).length > 1)!, q = provincesOf(A, r.id).find((x) => x !== p)!, c = A.cities[q.seat], before = land(A);
    expect(paintProvince(A, G, S.at(c.cell), 300, p.id)).toBeGreaterThan(0);
    tidyProvinces(A);
    const after = land(A), at = S.at(c.cell);
    expect(countyOf(A, c.cell)).toBe(p.id); expect(c.prov).toBe(p.id); expect(p.fixed).toBe(true);
    let moved = 0;
    G.land.forEach((x, i) => { const y = S.at(x), d = 6371 * Math.acos(Math.min(1, at[0] * y[0] + at[1] * y[1] + at[2] * y[2])); if (after[i] !== before[i]) { moved++; if (alive(q)) expect(d).toBeLessThan(301); expect(A.owner[x]).toBe(r.id); } });
    expect(moved).toBeGreaterThan(0);
    // Das Reich darf danach weiterleben, ohne dass die Automatik das Gemalte zurücknimmt
    const T = new Teller(A); A.year = 1020; provinceYear(A, G, T);
    expect(countyOf(A, c.cell)).toBe(p.id);
  });
  it('entstehen neu unter dem Pinsel und bekommen einen Hauptort', () => {
    const A = fresh(), r = big(A), taken = new Set(A.cities.map((c) => c.cell)), spot = [...G.land].find((c) => A.owner[c] === r.id && !taken.has(c) && !G.coast[c] && countyOf(A, c) >= 0)!;
    const n = A.cities.length, p = openProvince(A, spot)!;
    paintProvince(A, G, S.at(spot), 60, p.id);
    const c = closeProvince(A, G, new Teller(A), p.id)!;
    expect(A.cities.length).toBe(n + 1); settleEdit(A, G);
    expect(alive(p)).toBe(true); expect(p.seat).toBe(c.id); expect(realmOf(A, p).id).toBe(r.id); expect(countyOf(A, spot)).toBe(p.id);
    // Mit einer Stadt unter dem Pinsel braucht es keine neue
    const town = A.cities.find((x) => alive(x) && x.realm === r.id && x.id !== c.id)!, q = openProvince(A, town.cell)!;
    paintProvince(A, G, S.at(town.cell), 60, q.id);
    expect(closeProvince(A, G, new Teller(A), q.id)).toBeUndefined(); expect(q.seat).toBe(town.id);
    expect(openProvince(A, [...G.land].find((x) => A.owner[x] === 65535)!)).toBeUndefined();
  });
  it('bleiben gemalt in der Datei stehen, und Ausradieren gibt das Land der Stadt zurück', async () => {
    const A = fresh(), r = big(A), [p, q] = provincesOf(A, r.id), cell = A.cities[q.seat].cell;
    paintProvince(A, G, S.at(cell), 400, p.id); tidyProvinces(A);
    const back = (await decodeFile(await encodeFile(W, [], { now: A, frames: [A], log: [], series: {}, origin: 1 } as never))).story!;
    expect(back.now.county).toEqual(A.county); expect(land(back.frames[0])).toEqual(land(A));
    const plain = (await decodeFile(await encodeFile(W, [], { now: fresh(), frames: [], log: [], series: {}, origin: 1 } as never))).story!.now;
    expect(plain.county).toBeUndefined();
    paintProvince(A, G, S.at(cell), 6000, NO_PROV);
    for (const c of G.land) if (A.home[c] !== 65535 && A.owner[c] === r.id && A.cities[A.home[c]].realm === r.id) { const t = S.at(c), o = S.at(cell); if (t[0] * o[0] + t[1] * o[1] + t[2] * o[2] > Math.cos(5900 / 6371)) expect(countyOf(A, c)).toBe(A.cities[A.home[c]].prov); }
  });
  it('nehmen beim Vereinen und beim Umzug einer Stadt ihr gemaltes Land mit', () => {
    const A = fresh(), r = big(A), [p, q, o] = provincesOf(A, r.id).sort((a, b) => townsOf(A, b.id).length - townsOf(A, a.id).length), t = townsOf(A, p.id).find((c) => c.id !== p.seat)!;
    paintProvince(A, G, S.at(A.cities[p.seat].cell), 50, p.id);
    moveTown(A, t.id, q.id); tidyProvinces(A);
    expect(countyOf(A, t.cell)).toBe(q.id); expect(t.prov).toBe(q.id);
    joinProvinces(A, p.id, o.id); expect(land(A)).not.toContain(p.id);
  });
});
