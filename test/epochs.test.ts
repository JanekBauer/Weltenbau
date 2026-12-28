import { beforeAll, describe, expect, it } from 'vitest';
import { bury } from '../src/core/history/dynasty';
import { epochAt, epochs, epochsOf } from '../src/core/history/epochs';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart, recordTo } from '../src/core/history/history';
import { phrase } from '../src/core/history/teller';
import { STEP, type Happening, type Story } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { chapters } from '../src/ui/retell';
import { plain } from '../src/ui/storytext';

const S = buildSphere(4000);
let story: Story;
beforeAll(() => {
  const W = createWorld(S, 'P', 'epochen', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
  for (let i = 0; i < 10; i++) driftStep(S, W);
  const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
  const b = begin(G, W, defaultStart(S.n)), A = b.now, H = new Historian(A, G), log: Happening[] = [...b.log];
  story = { t: 0, now: A, log, series: {}, frames: [structuredClone(A)] };
  recordTo(story.series, A);
  while (A.year < 900) { log.push(...H.year()); bury(A); if (A.year % STEP === 0) recordTo(story.series, A); }
}, 60000);

describe('Zeitalter', () => {
  it('teilt die Geschichte lückenlos ein und erzählt jedes sauber', () => {
    const A = story.now, list = epochs(story, A), bad = /undefined|NaN|\{|\}|  /;
    expect(list.length).toBeGreaterThan(3); expect(list.length).toBeLessThan(25);
    expect(list.at(-1)!.to).toBe(900); expect(new Set(list.map((e) => e.name)).size).toBe(list.length);
    list.forEach((e, i) => {
      if (i) expect(e.from).toBe(list[i - 1].to);
      expect(e.to).toBeGreaterThan(e.from);
      for (const t of [e.name, e.text]) { expect(plain(A, t).length).toBeGreaterThan(5); expect(plain(A, t)).not.toMatch(bad); }
      expect(e.events.length).toBeLessThanOrEqual(5); for (const x of e.events) { expect(x.year).toBeGreaterThanOrEqual(e.from); expect(x.year).toBeLessThanOrEqual(e.to); }
    });
    expect(epochAt(list, list[1].from)).toBe(list[1]); expect(epochAt(list, 900)).toBe(list.at(-1)); expect(epochAt(list, 5000)).toBeUndefined();
  });
  it('rechnet nur neu, wenn die Geschichte weitergeht, und lässt sie unberührt', () => {
    const before = JSON.stringify(story), a = epochsOf(story);
    expect(epochsOf(story)).toBe(a); expect(JSON.stringify(story)).toBe(before);
    expect(epochs({ log: [], series: {} }, story.now)).toEqual([]); expect(epochs(story, story.now, 20)).toEqual([]);
  });
  it('gibt dem Weltbuch seine Kapitel', () => {
    for (const until of [430, 900]) { const list = epochs(story, story.now, until), c = chapters(story, until, 6, list); expect(c.at(-1)!.to).toBe(until); expect(c.map((x) => x.epoch?.name)).toEqual(list.map((e) => e.name)); }
  });
  it('erzählt in wechselnden Wendungen, ohne zu würfeln', () => {
    const A = story.now, dice = A.dice, seen = new Set(Array.from({ length: 60 }, (_, n) => phrase(A, n, ['a', 'b', 'c'])));
    expect([...seen].sort()).toEqual(['a', 'b', 'c']); expect(phrase(A, 7, ['a', 'b', 'c'])).toBe(phrase(A, 7, ['a', 'b', 'c'])); expect(A.dice).toBe(dice);
    for (const e of story.log) expect(plain(A, e.text)).not.toMatch(/undefined|NaN|  |[{}]/);
    for (const w of A.wars) if (/jähriger/.test(w.name)) expect(w.end! - w.start).toBeGreaterThanOrEqual(7);
  });
});
