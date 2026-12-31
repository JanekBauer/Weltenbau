import { expect, it } from 'vitest';
import type { Session } from '../src/app/session';
import { WonderKind } from '../src/core/wonders';
import { sagaText, told, toldBy, wonderName } from '../src/ui/sagas';
import { WONDERS, wondersOf } from '../src/ui/wondertexts';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

import { newSpeech, type Race } from '../src/core/history/peoples';
import { mulberry32 } from '../src/core/random';
import { NO_FOLK, type Age, type Culture } from '../src/core/history/types';

const S = buildSphere(12000), w = createWorld(S, 'S', 'sage', { layout: 'erde', land: 0.32, plates: 15, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, w);
const N = buildNature(S, { cells: S.n, seed: w.seed, f: w.f, sea: 0, params: w.climate });
const folk = Uint8Array.from({ length: S.n }, (_, c) => (w.f.height[c] > 0 && S.at(c)[1] > -0.3 ? (S.at(c)[0] > 0 ? 0 : 1) : NO_FOLK));
const cultures = ['Aral', 'Borun'].map((name, id) => ({ id, race: 0, name, faith: id, speech: newSpeech(mulberry32(id + 5), { tongues: [id] } as unknown as Race) })) as unknown as Culture[];
const age = { cultures, folk, faiths: [{ id: 0, name: 'Kult der Quelle' }, { id: 1, name: 'Weg der Ahnen' }] } as unknown as Age;
const s = { sphere: S, world: w, nature: N, age } as unknown as Session, list = wondersOf(s);

it('Wer in der Nähe lebt, hat einen Namen und eine Sage für das Wunder', () => {
  const all = [...toldBy(s, 0), ...toldBy(s, 1)];
  expect(all.length).toBeGreaterThan(8);
  for (const t of all) { expect(folk.some((f) => f === t.folk.id)).toBe(true); expect(t.name.length).toBeGreaterThan(5); expect(sagaText(t).join(' ')).not.toMatch(/undefined|NaN/); expect(told(s, t.wonder)).toEqual(t); }
  expect(new Set(all.map((t) => t.name)).size).toBeGreaterThan(all.length * 0.9);
});
it('Von Wundern in leeren Ländern erzählt niemand', () => { expect(list.filter((x) => S.at(x.cell)[1] < -0.55).every((x) => told(s, x) === null)).toBe(true); });
it('Heilig ist ein Ort nur, wenn der Glaube dazu passt', () => {
  for (const x of list) { const t = told(s, x); if (t?.holy) expect([WonderKind.Wasserfall, WonderKind.Hoehle, WonderKind.Riesenbaeume, WonderKind.Fossilien] as number[]).toContain(x.kind); }
  expect(wonderName({ ...s, age: undefined } as unknown as Session, list[0])).toBe('');
  expect(WONDERS.length).toBe(Object.keys(WonderKind).length);
});
