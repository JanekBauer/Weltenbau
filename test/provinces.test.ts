import { describe, expect, it } from 'vitest';
import { giveCity, removeCity, settleEdit } from '../src/core/history/edit';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { handOver } from '../src/core/history/politics';
import { TOWNS, foundProvince, joinProvinces, moveTown, provinceOf, provinceYear, provincesOf, realmOf, tidyProvinces, townsOf } from '../src/core/history/provinces';
import { Teller } from '../src/core/history/teller';
import { alive } from '../src/core/history/types';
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
});
