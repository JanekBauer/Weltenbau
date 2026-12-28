import { describe, expect, it } from 'vitest';
import { RACES, cityName, landName, newSpeech, personName } from '../src/core/history/peoples';
import { mulberry32 } from '../src/core/random';

describe('Namen', () => {
  const r = mulberry32(11), speeches = Array.from({ length: 24 }, (_, i) => newSpeech(r, RACES[i % RACES.length]));
  it('nennt Städte nur dort nach Hafen, Furt oder Berg, wo es sie gibt', () => {
    const plain = speeches.flatMap((s) => Array.from({ length: 60 }, () => cityName(r, s, {})));
    expect(plain.filter((n) => /(hafen|furt|brück|bach|berg|bühl|fels|tiefen|schacht|wald)$/.test(n))).toEqual([]);
    expect(speeches.flatMap((s) => Array.from({ length: 60 }, () => cityName(r, s, { coast: true }))).some((n) => n.endsWith('hafen'))).toBe(true);
  });
  it('klingen glatt und sind nie leer', () => {
    for (const s of speeches) for (let i = 0; i < 60; i++) for (const n of [cityName(r, s), landName(r, s), personName(r, s)]) {
      expect(n.length).toBeGreaterThan(2);
      expect(n).toMatch(s.tongue === 7 ? /^(?!.*([eiu])\1)/i : /^(?!.*([aeiu])\1)/i);
    }
  });
});
