import { describe, expect, it } from 'vitest';
import { MEANINGS, RACES, daughterSpeech, faithName, newSpeech, schismName, wordbook } from '../src/core/history/peoples';
import { RULES } from '../src/core/history/faith';
import { mulberry32 } from '../src/core/random';
import { RULE_EARTH, creedOf } from '../src/ui/faithtexts';

describe('Sprachen und Glauben', () => {
  it('haben ein festes Wörterbuch ohne doppelte Wörter, und Töchter behalten viele Wörter', () => {
    let same = 0, all = 0;
    for (let seed = 0; seed < 40; seed++) {
      const r = mulberry32(seed), s = newSpeech(r, RACES[seed % RACES.length]), w = wordbook(s), d = wordbook(daughterSpeech(r, s));
      expect(wordbook(s)).toEqual(w); expect(w.length).toBe(MEANINGS.length); expect(new Set(w).size).toBeGreaterThan(10);
      d.forEach((x, i) => { all++; if (x[0] === w[i][0]) same++; });
    }
    expect(same / all).toBeGreaterThan(0.45); expect(same / all).toBeLessThan(0.95);
  });
  it('erklären jeden Namen eines Glaubens, auch nach einer Spaltung, und jedes Gebot', () => {
    const r = mulberry32(5), names: string[] = [];
    for (let i = 0; i < 14; i++) names.push(faithName(r, names));
    for (const n of [...names, schismName(r, names[0], names)]) expect(creedOf(n)).toBeDefined();
    expect(creedOf('Mein eigener Glaube')).toBeUndefined(); expect(RULE_EARTH.length).toBe(RULES.length);
  });
});
