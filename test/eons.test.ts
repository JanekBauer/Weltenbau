import { expect, it } from 'vitest';
import type { Session } from '../src/app/session';
import { eonAt, eons, spread, type Spread } from '../src/core/eons';
import { addFrame, type Snapshot } from '../src/core/pack';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { eonName, eonText, eonsOf } from '../src/ui/eontexts';

const row = (top: number, i: number): Spread => ({ t: i * 20, top, count: top > 0.7 ? 1 : top < 0.5 ? 5 : 3, land: 0.3, high: 0.1 });

it('Aus der Verteilung des Lands werden Zeitalter, die lückenlos aneinanderliegen', () => {
  const E = eons([0.9, 0.9, 0.85, 0.6, 0.6, 0.6, 0.4, 0.3, 0.3, 0.55, 0.6, 0.6, 0.8, 0.9, 0.9].map(row), []);
  expect(E.map((e) => e.kind)).toEqual(['urkontinent', 'trennung', 'vielfalt', 'annaeherung', 'urkontinent']);
  E.forEach((e, i) => { if (i) expect(e.from).toBe(E[i - 1].to); expect(e.to - e.from).toBeGreaterThanOrEqual(25); });
  expect(eonName(E[0])).toBe('Erster Urkontinent'); expect(eonName(E[4])).toBe('Zweiter Urkontinent'); expect(eonName(E[1])).toBe('Zeit der Trennung');
  const F = eons([0.3, 0.3, 0.6, 0.65, 0.6, 0.4, 0.3, 0.3].map(row), []);
  expect(F.map((e) => [e.kind, e.back])).toEqual([['vielfalt', false], ['annaeherung', true], ['vielfalt', false]]); expect(eonText(F[1])).toContain('bis zu 65 %');
  expect(eonAt(E, 0)).toBe(E[0]); expect(eonAt(E, 65)).toBe(E[1]); expect(eonAt(E, 999)).toBe(E[4]);
});
it('Kurze Ausschläge machen kein eigenes Zeitalter', () => {
  expect(eons([0.3, 0.3, 0.3, 0.8, 0.3, 0.3, 0.3].map(row), []).map((e) => e.kind)).toEqual(['vielfalt']);
  expect(eons([0.3].map(row), [])).toEqual([]);
});
it('Landmassen werden richtig gezählt', () => {
  const S = buildSphere(4000), H = new Float32Array(S.n).fill(-3000);
  for (let c = 0; c < S.n; c++) { const y = S.pos[c * 3 + 1]; if (y > 0.8) H[c] = 500; if (y < -0.9) H[c] = 2500; }
  const s = spread(S, H, 0, 7);
  expect(s.count).toBe(2); expect(s.top).toBeCloseTo(2 / 3, 1); expect(s.high).toBeCloseTo(1 / 3, 1); expect(s.land).toBeCloseTo(0.15, 1); expect(s.t).toBe(7);
});
it('Eine echte Welt hat Zeitalter mit Text', () => {
  const S = buildSphere(8000), w = createWorld(S, 'Z', 'zeit', { layout: 'pangaea', land: 0.32, plates: 14, mountains: 1, prehistory: 0 });
  let frames: Snapshot[] = addFrame([], w);
  for (let i = 1; i <= 60; i++) { driftStep(S, w); if (i % 4 === 0) frames = addFrame(frames, w); }
  const s = { sphere: S, world: w, frames, events: w.events } as unknown as Session, E = eonsOf(s);
  expect(E.length).toBeGreaterThan(1); expect(E[0].from).toBe(0); expect(E[E.length - 1].to).toBe(w.t);
  expect(E.reduce((n, e) => n + e.events.length, 0)).toBe(w.events.length);
  for (const e of E) expect(eonText(e)).not.toMatch(/undefined|NaN/);
  expect(eonsOf(s)).toBe(E);
});
