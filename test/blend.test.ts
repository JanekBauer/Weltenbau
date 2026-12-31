import { expect, test } from 'vitest';
import { PLAIN, blend, takesBounds, takesGround, takesStripes, type Cover, type Wish } from '../src/ui/blend';
import { LAYERS as ALL, STORY_LAYERS, isTinted } from '../src/ui/layers';

const LAYERS = ALL.filter(([k]) => !isTinted(k)), wish = (w: Partial<Wish> = {}): Wish => ({ ...PLAIN, ...w }), COVERS: Cover[] = ['reiche', 'voelker', 'rassen', 'glaube'];
test('Ohne Wunsch bleibt jede Ansicht, wie sie war', () => {
  for (const [k] of LAYERS) expect(blend(k, wish())).toMatchObject({ fill: null, ground: k, names: null, stripes: null, extra: null });
  for (const [k] of STORY_LAYERS) expect(blend(k, wish())).toMatchObject({ fill: k, ground: 'landschaft', tint: 1, bounds: null, names: null, stripes: null, extra: null });
});
test('Reiche, Völker, Rassen und Glauben liegen über jeder Ansicht des Landes', () => {
  for (const [k] of LAYERS) for (const over of COVERS) {
    expect(blend(k, wish({ over }))).toMatchObject({ fill: over, ground: k, tint: 0, bounds: over });
    expect(blend(k, wish({ over, full: true })).tint).toBe(0.5);
    // Nur Namen erklären Farben von selbst, und die haben alle Reiche
    expect(blend(k, wish({ over })).extra).toBe(over === 'reiche' ? null : over);
  }
});
test('Über Flächen von Völkern und Glauben passen zusätzlich die Grenzen der Reiche', () => {
  const w = wish({ over: 'glaube', full: true, folk: true });
  expect(takesBounds('gelaende', w)).toBe(true); expect(blend('gelaende', w)).toMatchObject({ fill: 'glaube', bounds: 'reiche', names: 'reiche' });
  expect(takesBounds('gelaende', { ...w, full: false })).toBe(false); expect(blend('gelaende', { ...w, full: false }).bounds).toBe('glaube');
  expect(takesBounds('gelaende', { ...w, over: 'reiche' })).toBe(false);
});
test('Gestein behält seine Farben und nimmt nur Grenzen an', () => {
  expect(blend('gestein', wish())).toMatchObject({ fill: 'gestein', tint: 1, bounds: null });
  for (const over of COVERS) for (const full of [false, true]) expect(blend('gestein', wish({ over, full }))).toMatchObject({ fill: 'gestein', tint: 1, bounds: over, extra: null });
});
test('Streifen liegen nur über Ansichten der Reiche', () => {
  for (const [k] of [...ALL, ...STORY_LAYERS]) expect(blend(k, wish({ stripes: 'voelker' })).stripes).toBe(takesStripes(k) ? 'voelker' : null);
  expect(blend('reiche', wish({ stripes: 'glaube', ground: 'gelaende' }))).toMatchObject({ fill: 'reiche', ground: 'gelaende', stripes: 'glaube', extra: 'glaube' });
});
test('Beide Wege führen zum selben Bild', () => {
  const a = blend('reiche', wish({ ground: 'gelaende' })), b = blend('gelaende', wish({ over: 'reiche', full: true }));
  expect({ ...a, names: 'reiche' }).toEqual(b);
});
test('Farbstufen für Zahlen bleiben deckend, nehmen aber Grenzen an', () => {
  for (const k of ['menschen', 'preise'] as const) { expect(takesGround(k)).toBe(false); expect(blend(k, wish({ ground: 'gelaende', folk: true }))).toMatchObject({ tint: 1, bounds: 'reiche', names: 'reiche' }); }
  expect(takesBounds('provinzen', wish())).toBe(false);
});
