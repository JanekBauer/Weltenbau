import { describe, expect, it } from 'vitest';
import { CHARGES, SPLITS, makeArms } from '../src/core/history/arms';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import type { Story } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { decodeFile, encodeFile } from '../src/core/pack';
import { find, fold } from '../src/ui/search';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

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
describe('Verläufe', () => {
  it('liegen gemeinsam in einer Datei, geteilte Stände nur einmal', async () => {
    const S = buildSphere(2000), w = createWorld(S, 'N', 'n', { layout: 'erde', land: 0.3, plates: 6, mountains: 1, prehistory: 0 });
    for (let i = 0; i < 6; i++) driftStep(S, w);
    const G = buildGround(S, w, buildNature(S, { cells: S.n, seed: w.seed, f: w.f, sea: w.sea, params: w.climate }));
    const a = begin(G, w, defaultStart(S.n)), H = new Historian(a.now, G), frames = [structuredClone(a.now)];
    for (let i = 0; i < 60; i++) { a.log.push(...H.year()); if (i % 20 === 19) frames.push(structuredClone(a.now)); }
    const one: Story = { t: w.t, now: a.now, log: a.log, series: {}, frames }, two: Story = { ...one, name: 'Zwei', split: 41, frames: frames.slice(0, 3), now: structuredClone(frames[2]) };
    const alone = await encodeFile(w, [], one), both = await encodeFile(w, [], one, [two]), back = await decodeFile(both);
    expect(back.others.length).toBe(1);
    expect([back.others[0].name, back.others[0].split, back.others[0].now.year]).toEqual(['Zwei', 41, 41]);
    expect(back.others[0].frames[1]).toBe(back.story!.frames[1]);
    expect(back.others[0].frames.map((f) => f.year)).toEqual([1, 21, 41]);
    expect((await decodeFile(alone)).others).toEqual([]);
  });
});
