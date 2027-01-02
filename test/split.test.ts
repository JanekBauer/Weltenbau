import { describe, expect, it } from 'vitest';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { addAge } from '../src/core/history/pack';
import { cityName, daughterSpeech } from '../src/core/history/peoples';
import { akin, branch, rootOf, splitYear } from '../src/core/history/split';
import { Teller } from '../src/core/history/teller';
import { NO_FOLK, alive, type Age, type Story } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { addFrame, decodeFile, encodeFile } from '../src/core/pack';
import { mulberry32 } from '../src/core/random';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'sprache', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }), G = buildGround(S, W, N);
const run = () => { const { now: A, log } = begin(G, W, defaultStart(S.n)), H = new Historian(A, G); while (A.year < 1500) log.push(...H.year()); return { A, log }; };
const { A, log } = run(), fresh = () => structuredClone(A);

describe('Völker spalten sich auf', () => {
  it('bringt über die Jahrhunderte Tochtervölker hervor, aber nicht zu viele', () => {
    const kids = A.cultures.filter((k) => k.from !== undefined);
    expect(kids.length).toBeGreaterThan(3);
    expect(A.cultures.filter((k) => k.gone === undefined).length).toBeLessThanOrEqual(41);
    expect(log.filter((e) => e.kind === 'volk' && e.weight === 3).length).toBe(kids.length);
    for (const k of kids) {
      const up = A.cultures[k.from!];
      expect(k.since! - (up.since ?? 1)).toBeGreaterThanOrEqual(199);
      expect(k.race).toBe(up.race);
      expect(akin(A, k.id, up.id)).toBe(true);
    }
    expect(new Set(A.cultures.map((k) => k.name)).size).toBe(A.cultures.length);
  });
  it('lässt die Tochtersprache ähnlich, aber nicht gleich klingen', () => {
    for (const k of A.cultures.slice(0, 8)) {
      const child = daughterSpeech(mulberry32(k.id + 5), k.speech), same = child.on.filter((x) => k.speech.on.includes(x)).length;
      expect(child.tongue).toBe(k.speech.tongue);
      expect(same).toBeGreaterThanOrEqual(k.speech.on.length - 3);
      const names = (s: typeof child) => Array.from({ length: 40 }, (_, i) => cityName(mulberry32(i), s));
      expect(names(child)).not.toEqual(names(k.speech));
      expect(names(child).every((n) => n.length > 2)).toBe(true);
    }
  });
  it('gibt dem neuen Volk Land, Städte und Reiche', () => {
    const B = fresh(), r = B.realms.filter((x) => alive(x) && B.cities[x.capital].culture === x.culture && B.folk.some((f, c) => f === x.culture && B.owner[c] === x.id)).sort((a, b) => b.pop - a.pop)[0], k = B.cultures[r.culture], heart = B.cities[r.capital].cell, before = B.pop.reduce((a, b) => a + b, 0);
    const kid = branch(B, G, new Teller(B), k, heart, heart, (c) => B.owner[c] === r.id);
    expect(r.culture).toBe(kid.id);
    expect(B.cities[r.capital].culture).toBe(kid.id);
    expect(B.folk.some((f) => f === kid.id)).toBe(true);
    expect(B.pop.reduce((a, b) => a + b, 0)).toBe(before);
    expect(rootOf(B, kid.id)).toBe(rootOf(B, k.id));
  });
  it('merkt, wenn ein Volk verschwindet und wiederkommt', () => {
    const B = fresh(), id = B.folk.find((f) => f !== NO_FOLK)!, k = B.cultures[id], T = new Teller(B), had = B.folk.indexOf(id);
    B.folk.forEach((f, c) => { if (f === id) { B.folk[c] = NO_FOLK; B.pop[c] = 0; } });
    for (const c of B.cities) if (c.culture === id) c.culture = B.cultures.findIndex((x, i) => i !== id && x.gone === undefined);
    splitYear(B, G, T);
    expect(k.gone).toBe(B.year);
    expect(T.log.some((e) => e.text.includes(`{k:${id}}`))).toBe(true);
    const at = had;
    B.folk[at] = id; B.pop[at] = 900;
    splitYear(B, G, T);
    expect(k.gone).toBeUndefined();
  });
  it('spaltet im Handbetrieb nichts von selbst', () => {
    const B = begin(G, W, defaultStart(S.n)).now, H = new Historian(B, G, ['leute', 'staedte', 'politik', 'wirtschaft', 'glaube']);
    while (B.year < 700) H.year();
    expect(B.cultures.every((k) => k.from === undefined)).toBe(true);
  });
});

describe('Ausgangspunkt', () => {
  it('bleibt beim Ausdünnen der Zeitleiste und in der Datei erhalten', async () => {
    let frames: Age[] = [];
    for (let y = 10; y <= 3000; y += 10) frames = addAge(frames, { ...A, year: y }, 730);
    expect(frames.length).toBeLessThan(40);
    expect(frames.some((f) => f.year === 730)).toBe(true);
    const story: Story = { t: W.t, now: A, log, series: {}, frames: [A], origin: 1500 };
    const back = await decodeFile(await encodeFile(W, addFrame([], W), story));
    expect(back.story!.origin).toBe(1500);
    expect(back.story!.now.cultures).toEqual(A.cultures.map((k) => expect.objectContaining({ name: k.name, speech: k.speech })));
  });
});
