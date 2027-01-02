import { describe, expect, it } from 'vitest';
import { Zone, buildClimate, zoneOf } from '../src/core/climate';
import { buildSphere } from '../src/core/sphere';
import { R2D, fromLonLat, toLonLat } from '../src/core/vec';

const S = buildSphere(8000);
/** Ein Kontinent von 60° West bis 60° Ost über alle Breiten, wahlweise mit einem Gebirge bei 20° West */
const land = (wall = false) => Float32Array.from({ length: S.n }, (_, c) => {
  const [lon, lat] = toLonLat(S.at(c)).map((x) => x * R2D);
  if (Math.abs(lon) > 60 || Math.abs(lat) > 75) return -4000;
  return wall && Math.abs(lon + 40) < 5 ? 4500 : 200;
});
const at = (lon: number, lat: number) => S.locate(...fromLonLat(lon / R2D, lat / R2D));
const EARTH = { warm: 0, wet: 1 };
const mean = (a: Float32Array, use: (c: number) => boolean) => { let s = 0, k = 0; for (let c = 0; c < S.n; c++) if (use(c)) { s += a[c]; k++; } return s / k; };

describe('Klima', () => {
  const H = land(), k = buildClimate(S, H, 0, EARTH);
  it('ist am Äquator warm und nass, in den Subtropen trocken, an den Polen kalt', () => {
    expect(k.sea[at(0, 0)]).toBeGreaterThan(22);
    expect(k.sea[at(0, 72)]).toBeLessThan(0);
    expect(k.rain[at(-50, 0)]).toBeGreaterThan(1000);
    expect(k.rain[at(-20, 25)]).toBeLessThan(k.rain[at(-20, 0)] / 3);
    expect(k.rain[at(-50, 50)]).toBeGreaterThan(k.rain[at(-20, 25)]);
  });
  it('hat Wüsten so groß wie auf der Erde, etwa ein Fünftel des Landes', () => {
    let desert = 0, dry = 0, all = 0;
    for (let c = 0; c < S.n; c++) if (H[c] > 0) { all++; if (k.zone[c] === Zone.Wueste) desert++; if (k.zone[c] === Zone.Steppe) dry++; }
    expect(desert / all).toBeGreaterThan(0.12); expect(desert / all).toBeLessThan(0.32);
    expect(dry / all).toBeGreaterThan(0.05); expect(dry / all).toBeLessThan(0.2);
  });
  it('hat an der Küste mildere Winter als im Inneren', () => {
    expect(k.swing[at(-57, 50)]).toBeLessThan(k.swing[at(20, 50)] * 0.7);
  });
  it('legt hinter ein Gebirge einen Regenschatten', () => {
    const w = buildClimate(S, land(true), 0, EARTH);
    // Westwind: Regen an der Westseite, Trockenheit im Osten davon
    expect(w.rain[at(-28, 52)]).toBeLessThan(k.rain[at(-28, 52)] * 0.75);
    expect(w.shadow[at(-28, 52)]).toBeGreaterThan(k.shadow[at(-28, 52)] + 0.2);
  });
  it('hat an subtropischen Westküsten kaltes Wasser und Wüste, an Ostküsten warmes Wasser und Regen', () => {
    const coast = (side: number) => (c: number) => {
      const [lon, lat] = toLonLat(S.at(c)).map((x) => x * R2D);
      return H[c] > 0 && lon * side > 54 && Math.abs(lat) > 20 && Math.abs(lat) < 30;
    };
    expect(mean(k.sea, coast(-1))).toBeLessThan(mean(k.sea, coast(1)) - 0.8);
    expect(mean(k.rain, coast(-1))).toBeLessThan(mean(k.rain, coast(1)) / 2);
  });
  it('trocknet das Land westlich eines Hochlands und macht das Land östlich davon nasser', () => {
    // Derselbe Kontinent, einmal flach und einmal mit einem Hochland in der Mitte
    const at = (c: number) => toLonLat(S.at(c)).map((x) => x * R2D), flat = Float32Array.from(H, (x) => (x > 0 ? 200 : -3000));
    const high = flat.map((x, c) => { const [lon, lat] = at(c); return x > 0 && Math.abs(lon) < 10 && lat > 22 && lat < 42 ? 3500 : x; });
    const A = buildClimate(S, flat, 0, { warm: 0, wet: 1 }), B = buildClimate(S, high, 0, { warm: 0, wet: 1 });
    const box = (k: typeof A, a: number, b: number) => mean(k.rain, (c) => { const [lon, lat] = at(c); return H[c] > 0 && lon > a && lon < b && lat > 24 && lat < 38; });
    expect(box(B, -45, -18)).toBeLessThan(box(A, -45, -18) * 0.9); expect(box(B, 15, 35)).toBeGreaterThan(box(A, 15, 35) * 1.1);
  });
  it('lässt am Äquator breite Ostküsten trockener als das Innere, damit der Regenwald kein gerader Streifen ist', () => {
    const at = (from: number, to: number) => mean(k.rain, (c) => { const [lon, lat] = toLonLat(S.at(c)).map((x) => x * R2D); return H[c] > 0 && Math.abs(lat) < 6 && lon > from && lon < to; });
    expect(at(48, 60)).toBeLessThan(at(-30, 30) * 0.85);
  });
  it('zieht auch auf glattem Land keine geraden Grenzen durch die Tropen', () => {
    // Nördlichste Regenwaldzelle je 8 Längengrade
    const edge = new Map<number, number>();
    for (let c = 0; c < S.n; c++) if (k.zone[c] === Zone.Regenwald) { const [lon, lat] = toLonLat(S.at(c)).map((x) => x * R2D), i = Math.floor(lon / 8); edge.set(i, Math.max(edge.get(i) ?? -90, lat)); }
    const all = [...edge.values()];
    expect(all.length).toBeGreaterThan(5);
    expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(5);
  });
  it('folgt den Reglern', () => {
    const hot = buildClimate(S, H, 0, { warm: 6, wet: 1 }), wet = buildClimate(S, H, 0, { warm: 0, wet: 1.5 }), dry = (c: number) => H[c] > 0;
    expect(mean(hot.sea, dry) - mean(k.sea, dry)).toBeGreaterThan(4);
    expect(mean(wet.rain, dry)).toBeGreaterThan(mean(k.rain, dry) * 1.3);
    const ice = (z: Uint8Array) => z.reduce((a, x) => a + +(x === Zone.Eis || x === Zone.Tundra), 0);
    expect(ice(hot.zone)).toBeLessThan(ice(k.zone));
  });
  it('liefert überall endliche Werte und Land hat immer eine Zone', () => {
    for (let c = 0; c < S.n; c++) {
      expect(Number.isFinite(k.rain[c] + k.sea[c] + k.swing[c] + k.summer[c])).toBe(true);
      expect(k.zone[c] === Zone.Meer).toBe(H[c] <= 0);
    }
  });
  it('ordnet bekannte Orte richtig ein', () => {
    expect(zoneOf(true, 27, 1, 2300, 0.55)).toBe(Zone.Regenwald); // Manaus
    expect(zoneOf(true, 22, 8, 25, 0.1)).toBe(Zone.Wueste); // Kairo
    expect(zoneOf(true, 16, 8, 800, 0.3)).toBe(Zone.Mittelmeer); // Rom
    expect(zoneOf(true, 11, 6.5, 620, 0.5)).toBe(Zone.Mild); // London
    expect(zoneOf(true, -28, 15, 200, 0.6)).toBe(Zone.Eis); // Grönland
  });
});
