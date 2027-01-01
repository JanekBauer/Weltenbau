import { beforeAll, expect, it } from 'vitest';
import type { Session } from '../src/app/session';
import { Coast, coastsOf } from '../src/core/coasts';
import { buildNature } from '../src/core/nature';
import { MINI_W, paintFine } from '../src/core/preview';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { SIGNS, band, cellsOf, entryOf, isSign, nearest } from '../src/ui/focus';
import { SOIL_GROUPS } from '../src/core/soils';
import { GROUPS_FROM, legend, type Layer, type LegendActions } from '../src/ui/layers';
import { SPANS, peakOf, slices } from '../src/ui/rocktexts';

const S = buildSphere(8000), w = createWorld(S, 'W', 'legende', { layout: 'erde', land: 0.32, plates: 14, mountains: 1, prehistory: 0 });
for (let i = 0; i < 12; i++) driftStep(S, w);
const N = buildNature(S, { cells: S.n, seed: w.seed, f: w.f, sea: 0, params: w.climate }), s = { sphere: S, world: w, nature: N } as unknown as Session;

// Die Tests laufen ohne Browser. Es genügt mitzuschreiben, welche Nummern die Legende vergibt.
let ids: string[] = [];
beforeAll(() => {
  const pen: unknown = new Proxy({}, { get: () => () => pen, set: () => true });
  const make = (): unknown => ({ style: {}, setAttribute(k: string, v: string) { if (k === 'data-mark') ids.push(v); }, classList: { add() {} }, append() {}, addEventListener() {}, replaceChildren() {}, after() {}, prepend() {}, getContext: () => pen });
  (globalThis as Record<string, unknown>).document = { createElement: make, createElementNS: make };
});
const act = { open() {}, look() {}, mark() {} } as unknown as LegendActions;
const marks = (l: Layer) => { ids = []; legend(l, undefined, act); return ids.map((x) => +x.split(':')[1]); };

it('Jede Fläche auf der Karte gehört zu einem Eintrag, den die Legende auch zeigt', () => {
  for (const l of ['landschaft', 'klima', 'gestein', 'bodenart', 'kuesten', 'boden', 'temperatur', 'stroemung', 'regen', 'regenzeit', 'meeresalter', 'beben', 'stuerme', 'gezeiten', 'gelaende', 'vielfalt'] as Layer[]) {
    const shown = new Set(marks(l)), of = entryOf(s, undefined, l)!, used = new Set<number>();
    for (let c = 0; c < S.n; c++) used.add(of(c));
    used.delete(-1);
    expect(used.size, l).toBeGreaterThan(1);
    if (l !== 'stroemung') for (const id of used) expect(shown.has(id), `${l}: ${id}`).toBe(true);
  }
});
it('Ein Klick auf die Steilküste trifft genau die Steilküsten', () => {
  const kind = coastsOf(S, w, N), cells = cellsOf(s, undefined, { layer: 'kuesten', id: 0 })!;
  expect(cells.some((x) => x === 1)).toBe(true);
  for (let c = 0; c < S.n; c++) expect(cells[c] === 1).toBe(w.f.height[c] > 0 && kind[c] === 1);
  expect(Object.values(Coast)).toContain(1);
});
it('Eine Gruppe von Böden hebt alle ihre Böden hervor, zusammen fassen die Gruppen das ganze Land', () => {
  const list = SOIL_GROUPS.map((_, i) => cellsOf(s, undefined, { layer: 'bodenart', id: GROUPS_FROM + i })!), of = entryOf(s, undefined, 'bodenart')!;
  for (let c = 0; c < S.n; c++) { expect(list.reduce((a, l) => a + l[c], 0)).toBe(w.f.height[c] > 0 ? 1 : 0); if (of(c) === 0) expect(list[0][c]).toBe(1); }
});
it('Zeichen haben keine Flächen', () => {
  expect(isSign({ layer: 'wunder', id: 0 })).toBe(true); expect(isSign({ layer: 'boden', id: SIGNS })).toBe(true); expect(isSign({ layer: 'boden', id: 2 })).toBe(false); expect(isSign({ layer: 'reiche', id: 150 })).toBe(false);
  expect(cellsOf(s, undefined, { layer: 'wunder', id: 0 })).toBeNull();
});
it('Stufen einer Skala', () => {
  const stops = [[0, ''], [10, ''], [30, '']] as const;
  expect([-5, 0, 9, 10, 99].map((v) => band(stops, v))).toEqual([0, 0, 0, 1, 2]);
  expect([-5, 4, 6, 19, 21].map((v) => nearest(stops, v))).toEqual([0, 0, 1, 1, 2]);
});
it('Der Querschnitt fasst in jeder Breite alle Höhen', () => {
  for (const km of SPANS) { const P = slices(S, w, N, S.at(100), km, 60); expect(P).toHaveLength(61); expect(peakOf(P)).toBeGreaterThanOrEqual(Math.max(...P.map((x) => x.height))); expect(P[60].x).toBeCloseTo(km); }
});
it('Das feine Bild ist gefüllt und zeigt gleich viel Meer wie die Welt', () => {
  const px = paintFine(S, w, N, 0, MINI_W); let blue = 0, all = 0;
  expect(px.length).toBe(MINI_W * MINI_W * 2);
  for (let y = 0, H = MINI_W / 2; y < H; y++) for (let x = 0; x < MINI_W; x++) { const i = (y * MINI_W + x) * 4, k = Math.cos((0.5 - (y + 0.5) / H) * Math.PI); all += k; if (px[i + 2] > px[i]) blue += k; }
  let sea = 0; for (let c = 0; c < S.n; c++) if (w.f.height[c] <= 0) sea++;
  expect(Math.abs(blue / all - sea / S.n)).toBeLessThan(0.12);
});
