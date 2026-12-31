import { expect, test } from 'vitest';
import { blend, takesBounds, takesGround, type Wish } from '../src/ui/blend';
import { LAYERS, STORY_LAYERS } from '../src/ui/layers';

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
test('Beide Wege führen zum selben Bild', () => {
  const a = blend('reiche', wish({ ground: 'gelaende' })), b = blend('gelaende', wish({ over: 'flaechen' }));
  expect({ ...a, names: true }).toEqual(b);
});
test('Farbstufen für Zahlen bleiben deckend, nehmen aber Grenzen an', () => {
  for (const k of ['menschen', 'preise'] as const) { expect(takesGround(k)).toBe(false); expect(blend(k, wish({ ground: 'gelaende', folk: true }))).toMatchObject({ tint: 1, bounds: true, names: true }); }
  expect(takesBounds('provinzen')).toBe(false);
});
