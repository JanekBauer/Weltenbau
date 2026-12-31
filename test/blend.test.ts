import { expect, test } from 'vitest';
import { blend, takesBounds, takesGround, type Wish } from '../src/ui/blend';
import { LAYERS as ALL, STORY_LAYERS, isTinted } from '../src/ui/layers';

const LAYERS = ALL.filter(([k]) => !isTinted(k));
const wish = (w: Partial<Wish> = {}): Wish => ({ over: 'aus', folk: false, ground: 'schlicht', ...w });
test('Ohne Wunsch bleibt jede Ansicht, wie sie war', () => {
  for (const [k] of LAYERS) expect(blend(k, wish())).toMatchObject({ fill: null, ground: k, names: false });
  for (const [k] of STORY_LAYERS) expect(blend(k, wish())).toMatchObject({ fill: k, ground: 'landschaft', tint: 1, bounds: false, names: false });
});
test('Reiche liegen über jeder Ansicht des Landes', () => {
  for (const [k] of LAYERS) {
    expect(blend(k, wish({ over: 'grenzen' }))).toEqual({ fill: 'reiche', ground: k, tint: 0, bounds: true, names: true });
    expect(blend(k, wish({ over: 'flaechen' })).tint).toBe(0.5);
  }
});
test('Gestein behält seine Farben und nimmt nur Grenzen an', () => {
  expect(blend('gestein', wish())).toMatchObject({ fill: 'gestein', tint: 1, bounds: false });
  for (const over of ['grenzen', 'flaechen'] as const) expect(blend('gestein', wish({ over }))).toMatchObject({ fill: 'gestein', tint: 1, bounds: true, names: true });
});
test('Beide Wege führen zum selben Bild', () => {
  const a = blend('reiche', wish({ ground: 'gelaende' })), b = blend('gelaende', wish({ over: 'flaechen' }));
  expect({ ...a, names: true }).toEqual(b);
});
test('Farbstufen für Zahlen bleiben deckend, nehmen aber Grenzen an', () => {
  for (const k of ['menschen', 'preise'] as const) { expect(takesGround(k)).toBe(false); expect(blend(k, wish({ ground: 'gelaende', folk: true }))).toMatchObject({ tint: 1, bounds: true, names: true }); }
  expect(takesBounds('provinzen')).toBe(false);
});
