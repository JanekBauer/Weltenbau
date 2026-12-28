import { describe, expect, it } from 'vitest';
import { RACES } from '../src/core/history/peoples';
import { STYLES, PLAIN } from '../src/core/history/townstyle';
import { dearText, nature } from '../src/ui/storytext';

describe('Texte auf den Seiten', () => {
  it('nennt gleiche Preise nur einmal', () => {
    expect(dearText([{ n: 'Salz', f: 6 }, { n: 'Wein', f: 6 }, { n: 'Eisen', f: 6 }])).toBe('Salz, Wein und Eisen (je 6-facher Preis)');
    expect(dearText([{ n: 'Salz', f: 6 }, { n: 'Wein', f: 2.51 }])).toBe('Salz (6-facher Preis) und Wein (2,5-facher Preis)');
    expect(dearText([{ n: 'Salz', f: 3 }])).toBe('Salz (3-facher Preis)');
  });
  it('beschreibt jede Rasse anders und in ganzen Sätzen', () => {
    const all = RACES.map(nature);
    expect(new Set(all).size).toBe(all.length);
    for (const t of all) { expect(t).toMatch(/^Sie gelten als .+\. .+ Jahre.*\.$/); expect(t).not.toMatch(/undefined|NaN/); }
    for (const x of [PLAIN, ...Object.values(STYLES)]) expect(x.look).toMatch(/^Ihre Städte .+\.$/);
  });
});
