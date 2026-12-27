import { describe, expect, it } from 'vitest';
import { below, headcount, kinTree } from '../src/core/history/kin';
import { RACES, daughterSpeech, endingPairs, languageName, newSpeech, soundChanges } from '../src/core/history/peoples';
import { NO_FOLK, type Age, type Culture } from '../src/core/history/types';
import { mulberry32 } from '../src/core/random';

const r = mulberry32(4), human = newSpeech(r, RACES[0]), dwarf = newSpeech(r, RACES[2]);
const folk = (id: number, race: number, speech: Culture['speech'], from?: number): Culture => ({ id, race, name: `Volk${id}`, color: '#000', speech, faith: 0, tech: 0, ...(from === undefined ? {} : { from, since: 300 }) });
const kid = daughterSpeech(r, human), A = {
  races: RACES, cultures: [folk(0, 0, human), folk(1, 2, dwarf), folk(2, 0, kid, 0), folk(3, 0, daughterSpeech(r, kid), 2)],
  pop: Float32Array.of(10, 5, 7, 9), folk: Uint8Array.of(0, 1, 2, NO_FOLK), cities: [{ culture: 2, pop: 100 }, { culture: 1, pop: 50, gone: 9 }],
} as unknown as Age;

describe('Stammbaum der Völker und Sprachen', () => {
  it('hängt jedes Volk genau einmal unter seine Rasse und seine Ursprache', () => {
    for (const view of ['voelker', 'sprachen'] as const) {
      const roots = kinTree(A, view);
      expect(roots.length).toBe(2);
      expect(roots.flatMap(below).map((k) => k.id).sort()).toEqual([0, 1, 2, 3]);
      const top = roots.find((x) => x.kids[0].id === 0)!;
      expect(top.kids[0].kids[0].id).toBe(2);
      expect(top.kids[0].kids[0].kids[0].id).toBe(3);
    }
    expect(kinTree(A, 'voelker').map((x) => x.name)).toEqual(['Menschen', 'Zwerge']);
  });
  it('zählt Stadt und Land, aber keine verlassenen Städte', () => { expect(headcount(A)).toEqual([10, 5, 107, 0]); });
  it('benennt Sprachen nach ihrem Volk', () => {
    expect(['Halmarer', 'Brandoni', 'Nordhalmaren', 'Kinder der Sonne'].map(languageName)).toEqual(['Halmarisch', 'Brandonisch', 'Nordhalmarisch', 'Sprache der Kinder der Sonne']);
  });
  it('erklärt den Lautwandel gegenüber der Mutter', () => {
    const p = { ...human, tongue: 0, shift: [0] }, child = { ...p, shift: [0, 3, 21] };
    expect(soundChanges(child, p)).toEqual(['aus b wird p', 'h fällt weg']);
    expect(endingPairs(child, p)[0]).toEqual(['burg', 'purg']);
    expect(endingPairs(dwarf, p)).toEqual([]);
  });
});
