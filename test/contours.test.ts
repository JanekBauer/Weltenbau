import { expect, it } from 'vitest';
import { heightRank } from '../src/ui/earthtexts';
import { contourStep } from '../src/view/contours';

it('Höhenlinien werden beim Hineinzoomen enger und fehlen auf der Weltkarte', () => {
  expect(contourStep(20)).toBe(0); expect(contourStep(4)).toBe(500); expect(contourStep(0.01)).toBe(25);
  let last = 0; for (let km = 0.01; km < 4.5; km *= 1.1) { expect(contourStep(km)).toBeGreaterThanOrEqual(last); last = contourStep(km); }
});
it('Die Höhe wird mit allem Land der Welt verglichen, das Meer zählt nicht', () => {
  const w = { f: { height: [-3000, -10, ...Array.from({ length: 200 }, (_, i) => i + 1)] }, sea: 0 };
  expect(heightRank(w, 0)).toBe(''); expect(heightRank(w, 2)).toContain('fast kein Land'); expect(heightRank(w, 201)).toContain('fast nichts'); expect(heightRank(w, 102)).toContain('50 %');
});
