import { beforeAll, describe, expect, it } from 'vitest';
import { RACES, newSpeech } from '../src/core/history/peoples';
import type { Age } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { decodeFile, encodeFile } from '../src/core/pack';
import { namePlaces } from '../src/core/placenames';
import { PlaceKind as K, findPlaces, type Named } from '../src/core/places';
import { mulberry32 } from '../src/core/random';
import { RIVER } from '../src/core/rivers';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(12000), W = createWorld(S, 'Test', 'orte', { layout: 'erde', land: 0.32, plates: 12, mountains: 1, prehistory: 0 });
for (let i = 0; i < 24; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate });
const r = mulberry32(3), folk = new Uint8Array(S.n).fill(255), cultures = RACES.slice(0, 4).map((x, id) => ({ id, race: id, name: `V${id}`, color: '', speech: newSpeech(r, x), faith: 0, tech: 0 }));
for (let i = 0; i < 4; i++) folk[S.locate(Math.cos(i * 1.6), 0.1, Math.sin(i * 1.6))] = i;
const first = { cultures, folk } as unknown as Age;
let P: ReturnType<typeof findPlaces>;
beforeAll(() => { P = findPlaces(S, W, N); });
const of = (k: number) => P.list.filter((p) => p.kind === k);

describe('Orte der Natur', () => {
  it('findet Land, Meere, Gebirge und Flüsse in vernünftiger Zahl', () => {
    expect(of(K.Kontinent).length).toBeGreaterThan(0);
    expect(of(K.Ozean).length).toBeGreaterThan(0);
    expect(of(K.Ozean).length + of(K.Meer).length).toBeLessThan(60);
    expect(of(K.Gebirge).length).toBeGreaterThan(2);
    expect(of(K.Fluss).length).toBeGreaterThan(10);
    expect(new Set(P.list.map((p) => p.id)).size).toBe(P.list.length);
  });
  it('gibt jeder Wasserzelle eines Meers genau einen Namen', () => {
    for (let c = 0; c < S.n; c += 7) if (W.f.height[c] <= W.sea && !N.rivers.lake[c]) expect(P.of(c).filter((p) => p.kind === K.Meer || p.kind === K.Ozean).length).toBeLessThanOrEqual(1);
  });
  it('verfolgt Flüsse von der Quelle zur Mündung, Nebenflüsse enden an einem größeren', () => {
    for (const p of of(K.Fluss)) {
      for (let i = 1; i < p.cells.length; i++) expect(N.rivers.to[p.cells[i - 1]]).toBe(p.cells[i]);
      expect(N.rivers.flow[p.cells[0]]).toBeGreaterThanOrEqual(RIVER);
      const t = P.byId.get(p.into);
      if (t?.kind === K.Fluss) expect(t.area).toBeGreaterThan(0);
    }
    expect(of(K.Fluss).some((p) => P.byId.get(p.into)?.kind === K.Fluss)).toBe(true);
  });
});
describe('Namen der Natur', () => {
  it('sind jedes Mal gleich, kommen nicht doppelt vor und sind ohne Völker vorläufig', () => {
    const a = namePlaces(P, S, 7, first).names, b = namePlaces(findPlaces(S, W, N), S, 7, first).names;
    expect(a.size).toBe(P.list.length);
    expect([...b]).toEqual([...a]);
    expect(new Set(a.values()).size).toBeGreaterThan(a.size * 0.99);
    const early = namePlaces(P, S, 7);
    expect(early.names.size).toBe(P.list.length);
    expect(early.from.size).toBe(0);
    expect([...namePlaces(P, S, 7).names]).toEqual([...early.names]);
  });
  it('lassen sich ändern und bleiben in der Datei', async () => {
    const p = of(K.Gebirge)[0], named: Named[] = [{ kind: K.Gebirge, at: S.at(p.cell), name: 'Eigene Berge' }];
    expect(namePlaces(P, S, 7, first, named).names.get(p.id)).toBe('Eigene Berge');
    const back = await decodeFile(await encodeFile({ ...W, named }, []));
    expect(back.world.named).toEqual(named);
    expect(namePlaces(P, S, 7, undefined, back.world.named).names.get(p.id)).toBe('Eigene Berge');
  });
});
