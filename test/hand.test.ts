import { describe, expect, it } from 'vitest';
import { dab, keepPainted } from '../src/core/edit';
import { addFolk, conquer, crown, decree, note, paintFolk, placeCity, removeCity, settleEdit, settleFolk, settleWar } from '../src/core/history/edit';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { alive, type Age } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { decodeFile, encodeFile } from '../src/core/pack';
import { POWERS, everything } from '../src/core/powers';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import type { Vec3 } from '../src/core/vec';

const S = buildSphere(6000), MID: Vec3 = [1, 0, 0];
const ocean = () => { const w = createWorld(S, 'Hand', 'leer1', { layout: 'leer', land: 0, plates: 8, mountains: 1, prehistory: 0 }); w.self = []; return w; };
const drawn = () => { const w = ocean(); for (const y of [-0.3, 0, 0.3]) dab(S, w, 'land', [Math.sqrt(1 - y * y), 0, y], 2000, 1, 0); return w; };
const groundOf = (w: ReturnType<typeof ocean>) => buildGround(S, w, buildNature(S, { cells: S.n, seed: w.seed, f: w.f, sea: w.sea, params: w.climate }));
const landOf = (w: ReturnType<typeof ocean>) => w.f.height.filter((v) => v > w.sea).length;
/** Zwei Reiche eines Volks auf selbst gemaltem Land */
function two() {
  const w = drawn(), G = groundOf(w), { now: A } = begin(G, w, { ...defaultStart(S.n), cultures: 0 });
  const k = addFolk(A, 1, 'Testlinge');
  paintFolk(A, G, MID, 1500, k.id);
  const near = (d: Vec3) => { let best = -1, m = -2; for (const c of G.land) { const v = S.at(c), s = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; if (s > m && !A.cities.some((x) => x.cell === c)) { m = s; best = c; } } return best; };
  placeCity(A, G, near(MID), k.id); placeCity(A, G, near([0.98, 0, 0.2]), k.id, true); placeCity(A, G, near([0.96, 0, 0.28]), k.id); settleEdit(A, G);
  return { w, G, A };
}
const state = (A: Age) => JSON.stringify([A.cities.map((c) => [c.pop, c.realm, c.wealth, c.unrest, c.culture, c.faith]), A.realms.map((r) => [r.gov, r.ruler, r.gold, r.army, r.gone]), A.cultures, [...A.pop], [...A.folk], [...A.owner], A.ties]);

describe('Handbetrieb', () => {
  it('beginnt als Ozean, und gemaltes Land bleibt liegen', () => {
    const w = ocean();
    expect(landOf(w)).toBe(0);
    expect(buildNature(S, { cells: S.n, seed: w.seed, f: w.f, sea: 0, params: w.climate }).land.biome.length).toBe(S.n);
    const d = drawn(), before = d.f.height.slice(), land = landOf(d);
    expect(land).toBeGreaterThan(100);
    for (let i = 0; i < 5; i++) driftStep(S, d);
    expect(d.t).toBe(25);
    expect(landOf(d)).toBe(land);
    for (let c = 0; c < S.n; c++) if (before[c] > 0) expect(Math.abs(d.f.height[c] - before[c])).toBeLessThan(15);
  });
  it('gemaltes Land zählt zum eingestellten Anteil, und die laufende Zeit trägt es nicht wieder ab', () => {
    const w = createWorld(S, 'P', 'h3', { layout: 'erde', land: 0.2, plates: 10, mountains: 1, prehistory: 0 }), before = w.f.height.slice(), had = landOf(w) / S.n;
    expect(keepPainted(w, before)).toBe(w);
    for (const d of [MID, [-1, 0, 0], [0, 0, -1], [0, 0, 1]] as Vec3[]) dab(S, w, 'land', d, 3500, 1, 0);
    const more = landOf(w) / S.n - had, kept = keepPainted(w, before);
    expect(more).toBeGreaterThan(0.06);
    expect(kept.params.land).toBeCloseTo(0.2 + more, 3);
    expect(w.params.land).toBe(0.2); // der Stand für Rückgängig bleibt, wie er war
    for (let i = 0; i < 100; i++) driftStep(S, kept);
    expect(Math.abs(landOf(kept) / S.n - kept.params.land)).toBeLessThan(0.05);
  });
  it('malt Ozean über Land und lässt vorhandenes Land beim Malen in Ruhe', () => {
    const w = drawn(), c = S.locate(...MID);
    w.f.height[c] = 3000;
    dab(S, w, 'land', MID, 1500, 1, 0);
    expect(w.f.height[c]).toBe(3000);
    dab(S, w, 'meer', MID, 1500, 1, 0);
    expect(w.f.height[c]).toBeLessThan(-1500);
    expect(w.f.crust[c]).toBe(0);
  });
  it('lenkt Platten nur mit der Kraft dafür', () => {
    const w = createWorld(S, 'P', 'h2', { layout: 'erde', land: 0.3, plates: 10, mountains: 1, prehistory: 0 });
    w.self = [];
    const was = w.plates.map((p) => [...p.w]);
    for (let i = 0; i < 10; i++) driftStep(S, w);
    expect(w.plates.length).toBe(was.length);
    w.plates.forEach((p, i) => { if (p.alive) p.w.forEach((v, k) => expect(v).toBeCloseTo(was[i][k], 9)); });
  });
  it('ergibt für die Erde Schritt für Schritt dasselbe wie die laufende Zeit', () => {
    const make = () => createWorld(S, 'P', 'h2', { layout: 'erde', land: 0.3, plates: 10, mountains: 1, prehistory: 0 }), a = make(), b = make();
    b.self = everything();
    for (let i = 0; i < 6; i++) { driftStep(S, a); driftStep(S, b); }
    expect(b.f.height).toEqual(a.f.height);
    expect(b.plates).toEqual(a.plates);
  });
  it('ändert ohne Kräfte nichts, nur das Jahr', () => {
    const { A, G } = two(), H = new Historian(A, G, []);
    H.year(); // Umland und Kennzahlen nach dem Setzen
    const was = state(A), log = [];
    for (let i = 0; i < 60; i++) log.push(...H.year());
    expect(A.year).toBe(62);
    expect(state(A)).toBe(was);
    expect(log).toEqual([]);
  });
  it('lässt mit jeder einzelnen Kraft Jahre vergehen', () => {
    for (const p of POWERS.filter((x) => !x.earth)) {
      const { A, G } = two(), H = new Historian(A, G, [p.id]), towns = A.cities.length;
      const pop = A.pop.reduce((a, b) => a + b), rulers = A.realms.slice(0, 2).map((r) => r.ruler.name).join();
      for (let i = 0; i < 150; i++) H.year();
      if (p.id === 'leute') expect(A.pop.reduce((a, b) => a + b)).toBeGreaterThan(pop); else expect(A.pop.reduce((a, b) => a + b)).toBeLessThanOrEqual(pop + 1);
      if (p.id === 'staedte') expect(A.cities.length).toBeGreaterThanOrEqual(towns); else expect(A.cities.length).toBe(towns);
      if (!['herrscher', 'politik', 'intrigen'].includes(p.id)) expect(A.realms.slice(0, 2).map((r) => r.ruler.name).join()).toBe(rulers);
    }
  });
  it('führt Kriege so, wie man es entscheidet', () => {
    const { A, G } = two(), H = new Historian(A, G, []);
    decree(A, 'krieg', 0, 1, false);
    for (let i = 0; i < 40; i++) H.year();
    expect(A.wars[0].end).toBeUndefined();
    expect(A.wars[0].battles).toEqual([]);
    const own = A.cities.filter((c) => c.realm === 1), keep = own.length;
    expect(keep).toBeGreaterThan(0);
    conquer(A, 0, own[0].id);
    expect(own[0].realm).toBe(0);
    if (keep > 1) { settleWar(A, 0, 1); expect(alive(A.realms[1])).toBe(true); } else expect(alive(A.realms[1])).toBe(false);
    expect(A.wars[0].end).toBe(A.year);
    expect(conquer(A, 0, A.cities[0].id)).toEqual([]);
  });
  it('beendet einen Krieg, wenn die letzte Stadt eines Gegners entfernt wird', () => {
    const { A, G } = two();
    decree(A, 'krieg', 0, 1, false);
    expect(decree(A, 'krieg', 0, 1, false)).toEqual([]);
    expect(A.wars.length).toBe(1);
    for (const c of A.cities) if (c.realm === 1) removeCity(A, c.id);
    settleEdit(A, G);
    expect(alive(A.realms[1])).toBe(false);
    expect(A.wars[0].end).toBe(A.year);
    expect(A.wars[0].result).toContain('{r:0} siegt');
  });
  it('holt ein Reich zurück, das als untergegangen gilt und doch Städte hat', () => {
    const { A, G } = two(), realm = A.cities[0].realm;
    A.realms[realm].gone = 1;
    new Historian(A, G).year();
    expect(A.cities.every((c) => !alive(c) || alive(A.realms[c.realm]))).toBe(true);
  });
  it('behält gültige Schichten, auch wenn fast alle in Städten leben', () => {
    const { A, G } = two(), H = new Historian(A, G, ['wirtschaft']);
    A.pop.fill(0);
    for (const c of A.cities) c.pop = 9e5;
    for (let i = 0; i < 200; i++) { H.year(); for (const r of A.realms) r.gold = 1e9; }
    for (const r of A.realms) { expect(Math.min(...r.strata)).toBeGreaterThanOrEqual(0); expect(r.strata.reduce((a, b) => a + b)).toBeCloseTo(1, 6); }
  });
  it('setzt Nachfolger ein und schreibt eigene Einträge', () => {
    const { A } = two(), last = A.realms[0].ruler;
    crown(A, 0, true);
    expect(A.realms[0].ruler.house).toBe(last.house);
    crown(A, 0, false);
    expect(A.realms[0].ruler).not.toEqual(last);
    expect(note(A, 'Ein {r:7} Drache', 3, 5, [])[0].text).toBe('Ein r:7 Drache');
  });
  it('steht in der Weltdatei, und alte Dateien mit einzelnen Häkchen bekommen alle Kräfte', async () => {
    const w = drawn();
    w.self = ['leute', 'wetter'];
    expect((await decodeFile(await encodeFile(w, []))).world.self).toEqual(everything());
    delete w.self;
    expect((await decodeFile(await encodeFile(w, []))).world.self).toBeUndefined();
  });

  it('setzt Völker einzeln auf die Karte, und sie breiten sich von dort aus', () => {
    const w = drawn(), G = groundOf(w), { now: A } = begin(G, w, { ...defaultStart(S.n), cultures: 0 }), cell = S.locate(...MID), wet = [...G.wet].findIndex((x) => x === 1);
    const a = addFolk(A, 0), b = addFolk(A, 1);
    expect(settleFolk(A, G, wet, a.id)).toEqual([]);
    expect(settleFolk(A, G, cell, a.id)[0].text).toContain('sesshaft');
    const far = [...G.land].reduce((m, c) => (S.at(c)[2] > S.at(m)[2] ? c : m));
    settleFolk(A, G, far, b.id);
    expect(A.folk[cell]).toBe(a.id); expect(A.folk[far]).toBe(b.id);
    const n = A.folk.filter((f) => f === a.id).length, H = new Historian(A, G);
    while (A.year < 150) H.year();
    expect(A.folk.filter((f) => f === a.id).length).toBeGreaterThan(n * 2);
    expect(A.cities.some((c) => c.culture === a.id)).toBe(true);
  });
});
