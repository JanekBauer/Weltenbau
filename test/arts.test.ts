import { describe, expect, it } from 'vitest';
import { ARTS, setArt } from '../src/core/history/lore';
import type { Age, Culture } from '../src/core/history/types';
import { ART_TEXTS } from '../src/ui/arttexts';
import { KNOWS, LORE_STEPS, knowers, loreColor } from '../src/ui/arts';

const folk = (id: number, tech: number) => ({ id, tech, arts: {} }) as unknown as Culture;
describe('Erfindungen', () => {
  it('haben alle einen Text, und nur Früheres ist Voraussetzung', () => {
    expect(ART_TEXTS.length).toBe(ARTS.length);
    for (const t of ART_TEXTS) { expect(t.how.length).toBeGreaterThan(40); expect(t.earth.length).toBeGreaterThan(40); }
  });
  it('nennen zuerst, wer sie zuerst hatte, und färben die Karte danach', () => {
    const a = folk(0, 0.1), b = folk(1, 0.9), A = { cultures: [a, b], cities: [], routes: [] } as unknown as Age, iron = ARTS.findIndex((x) => x.name === 'Bronzeguss');
    setArt(a, iron, true, 300); setArt(b, iron, true, 120);
    expect(knowers(A, iron).map((k) => k.id)).toEqual([1, 0]);
    expect(loreColor(A, a, iron)).toBe(KNOWS);
    expect(loreColor(A, a)).toBe(LORE_STEPS[2][1]);
    setArt(b, ARTS.findIndex((x) => x.name === 'Dampfkraft'), true, 130);
    expect(loreColor(A, a)).toBe(LORE_STEPS[0][1]); expect(loreColor(A, b)).toBe(LORE_STEPS[4][1]);
  });
});
