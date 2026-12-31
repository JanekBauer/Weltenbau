import { describe, expect, it } from 'vitest';
import { bury } from '../src/core/history/dynasty';
import { SILENT, envoyYear, voice } from '../src/core/history/envoys';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart, record } from '../src/core/history/history';
import { makeupOf, shares } from '../src/core/history/makeup';
import { POSTS } from '../src/core/history/me';
import { living, person } from '../src/core/history/persons';
import { citiesOf } from '../src/core/history/politics';
import { Teller } from '../src/core/history/teller';
import { alive, type Realm } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(8000), W = createWorld(S, 'P', 'w1', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 15; i++) driftStep(S, W);
const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate })), A = begin(G, W, defaultStart(S.n)).now, H = new Historian(A, G);
let texts = 0;
while (A.year < 700) { texts += H.year().filter((e) => e.text.includes('eine Stimme: ')).length; bury(A); }
const all = makeupOf(A), realms = A.realms.filter(alive);

describe('Reiche aus mehreren Völkern', () => {
  it('zählt jeden Menschen eines Reichs genau einmal', () => {
    for (const r of realms) {
      const m = all.get(r.id)!;
      for (const side of ['folk', 'race', 'faith'] as const) expect(shares(m, side).reduce((s, [, v]) => s + v, 0)).toBeCloseTo(1, 6);
      let n = citiesOf(A, r.id).reduce((s, c) => s + c.pop, 0);
      for (let c = 0; c < A.pop.length; c++) if (A.owner[c] === r.id) n += A.pop[c];
      expect(m.all).toBeCloseTo(n, 3);
    }
  });
  it('Eroberte behalten ihr Volk, deshalb haben manche Reiche mehrere Rassen', () => {
    expect(realms.filter((r) => (shares(all.get(r.id), 'race')[1]?.[1] ?? 0) > 0.1).length).toBeGreaterThan(1);
  });
  it('trägt Rassen, Völker und Glauben je Reich in die Reihen für Diagramme ein', () => {
    const put: Record<string, number> = {};
    record(A, (k, v) => { put[k] = v; });
    for (const r of realms) { const m = all.get(r.id)!; for (const [k, v] of m.folk) expect(put[`r${r.id}.volk.${k}`]).toBeCloseTo(v, 3); for (const [k, v] of m.faith) expect(put[`r${r.id}.glaube.${k}`]).toBeCloseTo(v, 3); }
  });
  it('gibt zahlreichen Völkern ein Amt am Hof, und jedes Amt nur einmal', () => {
    // Der Hof prüft alle fünf Jahre. Fällt ein Volk im selben Jahr durch einen Aufstand ab, zählt erst die nächste Prüfung.
    envoyYear(A, new Teller(A));
    const list = realms.flatMap((r) => (r.envoys ?? []).map((e) => ({ r, e }))), seated = list.filter(({ e }) => e.who !== undefined);
    expect(texts).toBeGreaterThan(0); expect(seated.length).toBeGreaterThan(0);
    for (const { r, e } of list) { expect(e.folk).not.toBe(r.culture); expect(all.get(r.id)!.folk.get(e.folk)! / all.get(r.id)!.all).toBeGreaterThan(SILENT / 2); }
    for (const { r, e } of seated) { const p = person(A, e.who); expect(living(p)).toBe(true); expect(p!.folk).toBe(e.folk); expect(p!.at).toBe(r.id); expect(POSTS[e.post!]).toBeDefined(); }
    for (const r of realms) { const posts = (r.envoys ?? []).flatMap((e) => e.post ?? []); expect(new Set(posts).size).toBe(posts.length); }
  });
  it('Wer eine Stimme hat, murrt weniger als ein Volk ohne', () => {
    const r = { envoys: [{ folk: 1, who: 5, post: 0, since: 1 }, { folk: 2, since: 1 }] } as unknown as Realm;
    expect(voice(r, 1)).toBeLessThan(voice(r, 3)); expect(voice(r, 3)).toBeLessThan(voice(r, 2));
  });
});
