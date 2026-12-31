import { describe, expect, it } from 'vitest';
import { buildNature } from '../src/core/nature';
import { PlaceKind as K, findPlaces } from '../src/core/places';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { iceOf, openText } from '../src/ui/openland';
import { bogOf, bogText, waterOf, waterText, wasteOf, wasteText, windWay, woodShares, woodText } from '../src/ui/groundtexts';

const S = buildSphere(12000), W = createWorld(S, 'Test', 'orte', { layout: 'erde', land: 0.32, plates: 12, mountains: 1, prehistory: 0 });
for (let i = 0; i < 24; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }), P = findPlaces(S, W, N), all = (...k: number[]) => P.list.filter((p) => k.includes(p.kind));
const clean = (t: { facts: [string, string][]; text: string[] }) => { expect(t.facts.length).toBeGreaterThan(0); for (const x of [...t.facts.flat(), ...t.text]) { expect(x).not.toBe(''); expect(x).not.toMatch(/NaN|undefined|Infinity|null/); } };

describe('Seiten der Landschaft', () => {
  it('Wälder nennen ihre Baumarten nach Anteil', () => {
    expect(all(K.Wald).length).toBeGreaterThan(0);
    for (const p of all(K.Wald)) { const l = woodShares(N, p); expect(l.reduce((a, b) => a + b[1], 0)).toBeCloseTo(1); expect(l[0][1]).toBe(Math.max(...l.map((x) => x[1]))); clean(woodText(W, N, p)); }
  });
  it('Wüstenboden ergibt zusammen das Ganze', () => {
    expect(all(K.Wueste).length).toBeGreaterThan(0);
    for (const p of all(K.Wueste)) { const x = wasteOf(S, W, N, p); expect(x.sand + x.gravel + x.stone).toBeCloseTo(1); for (const v of [x.sand, x.gravel, x.stone]) expect(v).toBeGreaterThan(0); expect(x.hot).toBeGreaterThan(x.cold); clean(wasteText(x)); }
  });
  it('Eis, Grasland, Tundra und Riffe haben Namen und Texte', () => {
    for (const k of [K.Eis, K.Grasland, K.Tundra, K.Riff]) { expect(all(k).length, `Art ${k}`).toBeGreaterThan(0); for (const p of all(k)) clean(openText(S, W, N, p)); }
    // Grönland: 1,7 Mio. km² Eis lassen das Meer beim Schmelzen um rund 7 m steigen
    const p = all(K.Eis)[0], g = iceOf(S, W, N, { ...p, area: 1.7e6 }); expect(g.rise).toBeGreaterThan(6); expect(g.rise).toBeLessThan(10);
  });
  it('nennt die Windrichtung richtig', () => {
    const x = wasteOf(S, W, N, all(K.Wueste)[0]);
    for (const [w, t] of [[0, 'Osten'], [Math.PI / 2, 'Norden'], [Math.PI, 'Westen'], [-Math.PI, 'Westen'], [-Math.PI / 2, 'Süden']] as const) expect(windWay({ ...x, wind: w })).toBe(t);
  });
  it('Moore haben höchstens so viel Torf, wie seit der Eiszeit wachsen konnte', () => { for (const p of all(K.Sumpf)) { const x = bogOf(S, W, N, p); expect(x.peat).toBeLessThan(12); expect(x.age).toBeLessThanOrEqual(11000); clean(bogText(x)); } });
  it('Meere bleiben beim Salz im Rahmen der Erde', () => {
    for (const p of all(K.Meer, K.Ozean)) { const x = waterOf(S, W, N, p); expect(x.salt).toBeGreaterThanOrEqual(7); expect(x.salt).toBeLessThanOrEqual(41); expect(x.summer).toBeGreaterThanOrEqual(x.winter); if (!x.shut) expect(x.salt).toBeGreaterThanOrEqual(30); clean(waterText(x, p)); }
  });
});
