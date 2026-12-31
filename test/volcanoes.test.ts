import { expect, it } from 'vitest';
import { buildSphere } from '../src/core/sphere';
import { buildNature } from '../src/core/nature';
import { findPlaces, PlaceKind } from '../src/core/places';
import { createWorld, driftStep } from '../src/core/tectonics';
import { Cone, Volcano, coneOf } from '../src/core/volcanoes';
import { Cause } from '../src/core/world';
import { CONE_WORDS, eruptions, volcanoText } from '../src/ui/volcanotexts';

const S = buildSphere(12000), W = createWorld(S, 'P', 'feuer', { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 0 });
for (let i = 0; i < 40; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: { warm: 0, wet: 1 } });

it('Die Bauart folgt der Ursache', () => {
  const f = { cause: new Uint8Array(400), crust: new Uint8Array(400) }, count = (cause: number, crust: number) => { f.cause.fill(cause); f.crust.fill(crust); const n = [0, 0, 0]; for (let c = 0; c < 400; c++) n[coneOf(f, c)]++; return n; };
  expect(count(Cause.Hotspot, 0)).toEqual([400, 0, 0]);
  const land = count(Cause.Hotspot, 1), arc = count(Cause.Vulkanbogen, 1);
  expect(land[Cone.Schicht]).toBe(0); expect(land[Cone.Caldera]).toBeGreaterThan(100);
  expect(arc[Cone.Schild]).toBe(0); expect(arc[Cone.Caldera]).toBeGreaterThan(30); expect(arc[Cone.Schicht]).toBeGreaterThan(300);
});
it('Jeder Vulkan bekommt ganze Sätze, nur tätige einen Rhythmus', () => {
  const s = { sphere: S, world: W, nature: N } as never, P = findPlaces(S, W, N), fire = P.list.filter((p) => p.kind === PlaceKind.Vulkan);
  expect(fire.length).toBeGreaterThan(3);
  for (const p of fire) {
    const t = volcanoText(s, P, p);
    expect(CONE_WORDS).toContain(t.kind); expect(t.facts.length).toBe(N.land.volcano[p.cell] === Volcano.Aktiv ? 1 : 0); expect(t.next).not.toBe(p);
    for (const x of t.text) { expect(x).toMatch(/\.$/); expect(x).not.toMatch(/undefined|NaN|—/); }
  }
});
it('Findet Ausbrüche der Chronik nur bis zum gezeigten Jahr', () => {
  const e = (year: number, cell: number, text: string) => ({ year, cell, text, kind: 'not', weight: 2, realms: [] });
  const s = { sphere: S, age: { year: 500 }, story: { log: [e(100, 7, 'Der Vulkan bei {c:1} bricht aus und begräbt Teile der Stadt.'), e(200, S.nb[S.off[7]], 'Ein Vulkan bricht aus. Asche verdunkelt den Himmel.'), e(300, 7, 'Eine Dürre trifft das Land.'), e(900, 7, 'Ein Vulkan bricht aus.')] } } as never;
  expect(eruptions(s, 7).map((x) => x.year)).toEqual([200, 100]);
});
