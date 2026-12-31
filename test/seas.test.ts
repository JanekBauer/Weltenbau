import { describe, expect, it } from 'vitest';
import { basins, offshore, seaBorders, sills } from '../src/core/seas';
import { buildSphere } from '../src/core/sphere';
import { toLonLat } from '../src/core/vec';

const S = buildSphere(8000), D = 180 / Math.PI;
/** Welt aus einer Regel: Höhe je Länge und Breite in Grad */
const world = (f: (lon: number, lat: number) => number) => Float32Array.from({ length: S.n }, (_, c) => { const [lon, lat] = toLonLat(S.at(c)); return f(lon * D, lat * D); });
const cut = (H: Float32Array) => basins(S, Array.from({ length: S.n }, (_, c) => c).filter((c) => H[c] <= 0), offshore(S, H, 0));
const sea = (list: ReturnType<typeof cut>) => { const of = new Int32Array(S.n).fill(-1); list.forEach((b, i) => b.cells.forEach((c) => (of[c] = i))); return (c: number) => of[c]; };
const at = (lon: number, lat: number) => { const a = lon / D, b = lat / D; return S.locate(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)); };

describe('Grenzen der Meere', () => {
  /** Zwei runde Meere, dazwischen eine Meerenge bei Länge 0 */
  const twin = world((lon, lat) => (Math.hypot(lon + 25, lat) < 20 || Math.hypot(lon - 25, lat) < 20 || (Math.abs(lat) < 4 && Math.abs(lon) < 25) ? -4000 : 500));
  it('liegen an der engsten Stelle zwischen zwei Küsten', () => {
    const B = cut(twin), of = sea(B);
    expect(B.length).toBe(2);
    expect(of(at(-25, 0))).not.toBe(of(at(25, 0)));
    const [b] = seaBorders(S, twin, 0, B[0].cells, of);
    expect(b.other).toBe(1);
    expect(b.wide).toBeLessThan(1500);
    for (const c of B[0].cells) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (of(S.nb[q]) === 1) expect(Math.abs(toLonLat(S.at(c))[0] * D)).toBeLessThan(10);
  });
  it('trennen kein offenes Wasser ohne Grund', () => {
    expect(cut(world((lon, lat) => (Math.hypot(lon, lat * 1.6) < 45 ? -4000 : 500))).length).toBe(1);
  });
  it('folgen einem Rücken im Meer, aber nicht dem Rand eines Schelfs', () => {
    const arc = world((lon, lat) => (Math.hypot(lon, lat) > 40 ? 500 : Math.abs(lon) < 2.5 ? -800 : -4500)), shelf = world((lon, lat) => (Math.hypot(lon, lat) > 40 ? 500 : lon < 0 ? -100 : -4500)), B = cut(arc);
    expect(sills(S, arc, 0).some((v) => v > 0)).toBe(true);
    expect(B.length).toBe(2);
    expect(seaBorders(S, arc, 0, B[0].cells, sea(B))[0].rift).toBeGreaterThan(0.6);
    expect(cut(shelf).length).toBe(1);
  });
  it('teilen einen riesigen Ozean am Äquator, und jede Zelle gehört zu genau einem Meer', () => {
    const H = world((lon, lat) => (Math.abs(lon) > 80 || Math.abs(lat) > 75 ? 500 : -4500)), B = cut(H), of = sea(B);
    expect(B.length).toBe(2);
    expect(of(at(0, 30))).not.toBe(of(at(0, -30)));
    expect(seaBorders(S, H, 0, B[0].cells, of)[0].line).toBe(true);
    expect(B.reduce((a, b) => a + b.cells.length, 0)).toBe(H.filter((v) => v <= 0).length);
  });
});
