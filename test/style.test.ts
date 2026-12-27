import { describe, expect, it } from 'vitest';
import { STYLES, styleIndex } from '../src/view/styles';

describe('Kartenstile', () => {
  it('findet jeden Stil wieder, Unbekanntes wird zum Atlas', () => {
    STYLES.forEach((s, i) => expect(styleIndex(s.key)).toBe(i));
    for (const x of [null, undefined, '', 'gibtsnicht']) expect(styleIndex(x)).toBe(0);
    expect(new Set(STYLES.map((s) => s.name)).size).toBe(STYLES.length);
  });
});
