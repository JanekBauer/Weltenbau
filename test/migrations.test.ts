import { expect, it } from 'vitest';
import type { Session } from '../src/app/session';
import { Mover, findMigrations, stage } from '../src/core/migrations';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { MOVERS, MOVE_COLORS, MOVE_NAMES, MOVE_SIGNS, moveText, whereNow } from '../src/ui/movetexts';

const S = buildSphere(20000), w = createWorld(S, 'W', 'zug', { layout: 'erde', land: 0.32, plates: 15, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, w);
const N = buildNature(S, { cells: S.n, seed: w.seed, f: w.f, sea: 0, params: w.climate }), list = findMigrations(S, w, N), s = { sphere: S, world: w, nature: N } as unknown as Session;

it('Jede Tierart wandert, und die Wege hängen zusammen', () => {
  for (const k of Object.values(Mover)) expect(list.some((m) => m.kind === k)).toBe(true);
  for (const m of list) for (let i = 1; i < m.cells.length; i++) expect([...S.nb.subarray(S.off[m.cells[i - 1]], S.off[m.cells[i - 1] + 1])]).toContain(m.cells[i]);
  expect(findMigrations(S, w, N)).toEqual(list);
});
it('Wale bleiben im Meer, Herden an Land, Lachse steigen auf', () => {
  for (const m of list) {
    if (m.kind === Mover.Wal) for (const c of m.cells) { expect(w.f.height[c]).toBeLessThanOrEqual(0); expect(N.rivers.lake[c]).toBe(0); }
    if (m.kind === Mover.Herde) for (const c of m.cells) expect(w.f.height[c]).toBeGreaterThan(0);
    if (m.kind === Mover.Lachs) for (let i = 1; i < m.cells.length; i++) expect(N.rivers.to[m.cells[i]]).toBe(m.cells[i - 1]);
  }
});
it('Zugvögel und Wale verbringen den Winter im Warmen', () => {
  for (const m of list) if (m.kind === Mover.Vogel || m.kind === Mover.Wal) expect(N.climate.sea[m.cells[m.cells.length - 1]]).toBeGreaterThan(N.climate.sea[m.cells[0]] + 8);
});
it('Die Tiere folgen dem Sommer ihrer Halbkugel', () => {
  for (const [north, summer] of [[1, 0.5], [-1, 0]] as const) {
    expect(stage({ north }, summer)).toBeCloseTo(0); expect(stage({ north }, summer + 0.5)).toBeCloseTo(1);
    for (let y = 0; y < 1; y += 0.01) expect(Math.abs(stage({ north }, y) - stage({ north }, y + 0.01))).toBeLessThan(0.1);
  }
  for (const m of list) for (const y of [null, 0, 0.3, 0.7, 1]) { expect(whereNow(m, y)).toBeGreaterThanOrEqual(0); expect(whereNow(m, y)).toBeLessThanOrEqual(m.at.length - 1); }
});
it('An jedem Weg steht, wer vorbeikommt', () => {
  for (const m of list) { const t = moveText(s, m.cells[0]); expect(t[0]).toContain(MOVERS[m.kind][m.who]); expect(t.join()).not.toMatch(/undefined|NaN/); }
  for (const l of [MOVERS, MOVE_COLORS, MOVE_SIGNS]) expect(l.length).toBe(MOVE_NAMES.length);
});
