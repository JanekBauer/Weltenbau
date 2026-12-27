import { describe, expect, it } from 'vitest';
import { CHARGES, SPLITS, makeArms } from '../src/core/history/arms';
import { decodeFile, encodeFile } from '../src/core/pack';
import { find, fold } from '../src/ui/search';
import { buildSphere } from '../src/core/sphere';
import { createWorld } from '../src/core/tectonics';

describe('Wappen', () => {
  it('sind wiederholbar und verschieden', () => {
    const all = Array.from({ length: 200 }, (_, i) => makeArms(`w:${i}`, '#4488cc', i % 7));
    expect(makeArms('w:3', '#4488cc', 3)).toEqual(all[3]);
    expect(new Set(all.map((a) => JSON.stringify(a))).size).toBeGreaterThan(90);
    for (const a of all) { expect(a.split).toBeLessThan(SPLITS.length); expect(a.charge).toBeGreaterThan(0); expect(a.charge).toBeLessThan(CHARGES.length); expect(a.c).not.toBe(a.a); }
  });
});
describe('Notizen', () => {
  it('überstehen Sichern und Öffnen', async () => {
    const S = buildSphere(2000), w = createWorld(S, 'N', 'n', { layout: 'erde', land: 0.3, plates: 6, mountains: 1, prehistory: 0 });
    w.notes = [{ id: 4, at: [0, 1, 0], title: 'Höhle <b>', text: 'Zeile 1\nZeile 2', kind: 2 }];
    expect((await decodeFile(await encodeFile(w, []))).world.notes).toEqual(w.notes);
  });
});
describe('Suche', () => {
  const list = ['Uldadistan', 'Öde Höhe', 'Thraindûm', 'Neu Uldorf'].map((title, i) => ({ title, info: '', rank: i }));
  it('findet ohne Umlaute, Dächer und Großschreibung', () => {
    expect(fold('Öde Höhe')).toBe(fold('ode hohe'));
    expect(find(list, 'thraindum', 9).map((x) => x.title)).toEqual(['Thraindûm']);
    expect(find(list, 'uld', 9).map((x) => x.title)).toEqual(['Uldadistan', 'Neu Uldorf']);
  });
});
