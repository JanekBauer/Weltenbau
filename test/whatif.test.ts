import { describe, expect, it } from 'vitest';
import { chronicleTable, geoData, heightRange, heightRow, warTable } from '../src/core/export';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart, recordTo } from '../src/core/history/history';
import { STEP, type Happening, type Series, type Story } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { paperText } from '../src/ui/mapkey';
import { plain } from '../src/ui/storytext';
import { compare, turningPoints } from '../src/ui/whatiftexts';

const S = buildSphere(4000), W = createWorld(S, 'Probe', 'wenn', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }), G = buildGround(S, W, N);
const B = begin(G, W, defaultStart(S.n)), H = new Historian(B.now, G), series: Series = {}, log: Happening[] = [...B.log];
recordTo(series, B.now);
while (B.now.year < 300) { log.push(...H.year()); if (B.now.year % STEP === 0) recordTo(series, B.now); }
const story: Story = { t: W.t, now: B.now, log, series, frames: [structuredClone(B.now)] }, A = B.now, i = Math.floor(A.year / STEP);

describe('Was wäre wenn', () => {
  it('nennt gleiche Verläufe gleich und merkt, wer nur in einem überlebt', () => {
    expect(compare(story, story, ['Eins', 'Zwei'], i, 100).join(' ')).toMatch(/fast genauso viele.*in beiden/);
    const other = structuredClone(story), r = other.now.realms.find((x) => x.gone === undefined && x.founded < 100)!; r.gone = 200; other.frames = [structuredClone(other.now)];
    const t = compare(story, other, ['Eins', 'Zwei'], i, 100).join(' ');
    expect(t).toContain(`Nur in „Eins“ überlebt: ${r.name}`); expect(t).not.toContain('Nur in „Zwei“');
  });
  it('schlägt Wendepunkte vor, deren Namen sich auflösen lassen', () => {
    const l = turningPoints(A); expect(l.length).toBeGreaterThan(1);
    for (const t of l) expect(plain(A, t)).not.toMatch(/[{}]|Unbekannt/);
  });
});
describe('Ausfuhr', () => {
  it('schreibt Kriege und Chronik ohne Platzhalter', () => {
    const say = (t: string) => plain(A, t);
    expect(A.wars.length).toBeGreaterThan(0);
    for (const t of [warTable(A, say), chronicleTable(log, say), JSON.stringify(geoData(S, W, A, N, undefined, say).features.filter((f) => f.properties.art === 'Schlacht'))]) expect(t).not.toMatch(/\{[a-z]:\d/);
    expect(warTable(A, say).trim().split('\r\n').length).toBe(A.wars.length + 1);
  });
  it('Höhen auf einem Quadrat reichen von Pol zu Pol', () => {
    const R = heightRange(W), a = new Uint16Array(65), b = new Uint16Array(65), wide = new Uint16Array(65);
    heightRow(S, W, R, 0, 65, a, 65); heightRow(S, W, R, 64, 65, b, 65); heightRow(S, W, R, 32, 65, wide, 65);
    const spread = (x: Uint16Array) => Math.max(...x) - Math.min(...x);
    expect(spread(wide)).toBeGreaterThan(spread(a)); expect(spread(wide)).toBeGreaterThan(spread(b));
  });
  it('sagt, wie groß das Bild auf Papier wird', () => { expect(paperText(4096, 2048)).toContain('35 mal 17 cm'); expect(paperText(4096, 2048)).toContain('A2'); });
});
