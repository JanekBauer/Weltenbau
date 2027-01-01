import { describe, expect, it } from 'vitest';
import { findBasins, wayOut } from '../src/core/basins';
import { courseOf, kmAt, placeUnder, spotAt } from '../src/core/course';
import { buildNature } from '../src/core/nature';
import { decodeFile, encodeFile } from '../src/core/pack';
import { namePlaces } from '../src/core/placenames';
import { PlaceKind as K, findPlaces, type Named } from '../src/core/places';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { lakeOf, lakeText } from '../src/ui/laketexts';
import { reaches } from '../src/ui/basintexts';

const S = buildSphere(12000), W = createWorld(S, 'Test', 'orte', { layout: 'erde', land: 0.32, plates: 12, mountains: 1, prehistory: 0 });
for (let i = 0; i < 24; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }), B = findBasins(S, W, N), P = findPlaces(S, W, N), rivers = P.list.filter((p) => p.kind === K.Fluss);

describe('Flussgebiete', () => {
  it('teilen das ganze Land auf, und Wasser bleibt in seinem Gebiet', () => {
    let land = 0;
    for (let c = 0; c < S.n; c++) {
      const wet = W.f.height[c] <= W.sea && !N.rivers.lake[c], d = N.rivers.to[c];
      expect(B.of[c] < 0).toBe(wet);
      if (!wet) land++;
      if (!wet && d >= 0 && B.of[d] >= 0) expect(B.of[d]).toBe(B.of[c]);
    }
    expect(B.list.reduce((a, b) => a + b.size, 0)).toBe(land);
    for (let i = 1; i < B.list.length; i++) expect(B.list[i].size).toBeLessThanOrEqual(B.list[i - 1].size);
    expect(B.list.some((b) => b.sea < 0)).toBe(true);
  });
  it('misst den Weg zum Ziel', () => { for (const p of rivers.slice(0, 20)) expect(wayOut(S, N, p.cells[0])).toBeGreaterThanOrEqual(p.length - 1); });
});
describe('Lauf eines Flusses', () => {
  it('fällt von der Quelle zur Mündung und zählt die Kilometer ab der Mündung', () => {
    for (const p of rivers) {
      const run = courseOf(S, W, N, p);
      expect(run[0].km).toBeCloseTo(p.length, 3);
      expect(run[run.length - 1].km).toBe(0);
      for (let i = 1; i < run.length; i++) { expect(run[i].up).toBeLessThanOrEqual(run[i - 1].up); expect(run[i].km).toBeLessThan(run[i - 1].km); }
      const mid = spotAt(run, p.length / 2);
      expect(mid.km).toBeCloseTo(p.length / 2, 3);
      expect(mid.deep).toBeGreaterThan(1);
      expect(Math.abs(kmAt(run, mid.at) - mid.km)).toBeLessThan(S.spacingKm * 0.6);
    }
  });
  it('fasst kurze Landschaften zusammen und lässt keine Lücke', () => {
    for (const p of rivers) { const r = reaches(N.land.biome, p.cells); expect(r[0].from).toBe(0); expect(r[r.length - 1].to).toBe(p.cells.length); for (let i = 1; i < r.length; i++) { expect(r[i].from).toBe(r[i - 1].to); expect(r[i].biome).not.toBe(r[i - 1].biome); } }
  });
});
describe('Orte antippen', () => {
  it('findet Flüsse, Seen und Gebirge unter dem Finger', () => {
    for (const p of rivers.filter((x) => x.length > 600).slice(0, 15)) expect([K.Fluss, K.See, K.Vulkan]).toContain(placeUnder(P, S, N, p.path[p.path.length >> 1], 10, 6, 'landschaft', S.locate(...p.path[p.path.length >> 1]))?.kind);
    for (const p of P.list.filter((x) => x.kind === K.See)) expect(placeUnder(P, S, N, p.at, 3, 6, false, p.cell)?.kind).toBe(K.See);
    const sea = P.list.find((p) => p.kind === K.Ozean)!;
    expect(placeUnder(P, S, N, S.at(sea.cell), 20, 6, 'landschaft', sea.cell)?.id).toBe(sea.id);
    expect(placeUnder(P, S, N, S.at(sea.cell), 20, 6, false, sea.cell)).toBeNull();
  });
  it('kennt zu jedem See Tiefe, Wassermenge und Salz', () => {
    for (const p of P.list.filter((x) => x.kind === K.See)) {
      const L = lakeOf(S, W, N, p), facts = lakeText(L).facts.map(([a]) => a);
      expect(L.mean).toBeGreaterThan(0); expect(L.deep).toBeGreaterThanOrEqual(L.mean);
      expect(facts).toEqual(expect.arrayContaining(['Wasser', 'Tiefste Stelle', 'Mittlere Tiefe', 'Wassermenge']));
    }
  });
  it('hebt Notizen zu einem Ort auf, auch ohne eigenen Namen', async () => {
    const p = P.list.find((x) => x.kind === K.Gebirge)!, named: Named[] = [{ kind: K.Gebirge, at: S.at(p.cell), name: '', text: 'Hier wohnt ein Drache.' }], back = await decodeFile(await encodeFile({ ...W, named }, []));
    expect(back.world.named).toEqual(named);
    const L = namePlaces(P, S, 7, undefined, back.world.named);
    expect(L.own.get(p.id)?.text).toBe('Hier wohnt ein Drache.');
    expect(L.names.get(p.id)).toBe(namePlaces(P, S, 7).names.get(p.id));
  });
});
