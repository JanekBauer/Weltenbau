import { expect, it } from 'vitest';
import type { Session } from '../src/app/session';
import { buildNature } from '../src/core/nature';
import { Rock } from '../src/core/rocks';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { WonderKind, findWonders } from '../src/core/wonders';
import { WONDERS, WONDER_SIGNS, wonderAt, wonderRows, wonderText } from '../src/ui/wondertexts';

const S = buildSphere(20000), w = createWorld(S, 'W', 'wunder', { layout: 'erde', land: 0.32, plates: 15, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, w);
const N = buildNature(S, { cells: S.n, seed: w.seed, f: w.f, sea: 0, params: w.climate }), list = findWonders(S, w, N), s = { sphere: S, world: w, nature: N } as unknown as Session;

it('Eine Welt hat viele Arten von Wundern, jede an höchstens fünf Orten an Land', () => {
  expect(new Set(list.map((x) => x.kind)).size).toBeGreaterThanOrEqual(9);
  expect(new Set(list.map((x) => x.cell)).size).toBe(list.length);
  for (const k of Object.values(WonderKind)) expect(list.filter((x) => x.kind === k).length).toBeLessThanOrEqual(5);
  for (const x of list) expect(w.f.height[x.cell]).toBeGreaterThan(0);
  expect(findWonders(S, w, N)).toEqual(list);
});
it('Jedes Wunder passt zu Gestein, Wasser und Klima', () => {
  for (const { kind, cell: c, size, flow } of list) {
    if (kind === WonderKind.Hoehle) { expect(N.land.rock[c]).toBe(Rock.Kalk); expect(N.climate.rain[c]).toBeGreaterThan(650); }
    if (kind === WonderKind.Salzebene) expect(N.rivers.lake[c]).toBe(3);
    if (kind === WonderKind.Geysire) expect([...S.nb.subarray(S.off[c], S.off[c + 1])].some((m) => N.land.volcano[m] === 2)).toBe(true);
    if (kind === WonderKind.Sandmeer) expect(N.climate.rain[c]).toBeLessThan(150);
    // Große Ströme fallen nicht so tief wie kleine Flüsse
    if (kind === WonderKind.Wasserfall) { expect(size).toBeGreaterThanOrEqual(20); expect(size).toBeLessThanOrEqual(945 * (120 / flow) ** 0.9 + 25); }
  }
});
it('Jedes Wunder hat Text, Zeichen und einen Eintrag, der reihum zu seinen Orten führt', () => {
  expect(WONDERS.length).toBe(Object.keys(WonderKind).length); expect(WONDER_SIGNS.length).toBe(WONDERS.length); expect(new Set(WONDERS.map((x) => x.color)).size).toBe(WONDERS.length);
  for (const x of list) { expect(wonderAt(s, x.cell)).toBe(wonderAt(s, x.cell)); expect(wonderText(wonderAt(s, x.cell)!).join(' ')).not.toMatch(/undefined|NaN| 0 /); }
  const seen: number[] = [], falls = list.filter((x) => x.kind === WonderKind.Wasserfall).map((x) => x.cell), row = wonderRows(s, (c) => seen.push(c)).find(([, n]) => n.startsWith('Wasser'))!;
  for (const _ of falls) row[2]!();
  expect(seen).toEqual(falls);
});
