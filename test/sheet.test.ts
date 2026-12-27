import { describe, expect, it } from 'vitest';
import { gridLines, sheet } from '../src/view/sheet';
import { Camera } from '../src/view/camera';

const view = () => { const c = new Camera(); c.mode = 'karte'; c.resize(1200, 800, { l: 0, r: 0, t: 0, b: 0 }); c.scale = 900; c.lon = 1; c.lat = 0.4; c.limit(); return c; };
describe('Karte als Bild', () => {
  it('ganze Welt ist doppelt so breit wie hoch, Felder gehen auf', () => {
    expect(sheet({ part: 'welt', width: 4096, grid: 'keins', cell: 100 }, view(), 0)).toMatchObject({ w: 4096, h: 2048, lat: 0 });
    for (const cell of [50, 70, 100, 140]) { const p = sheet({ part: 'welt', width: 4096, grid: 'quadrate', cell }, view(), 0); expect(p.w % cell).toBe(0); expect(p.h % cell).toBe(0); expect(p.h / p.scale).toBeLessThanOrEqual(Math.PI + 1e-9); expect(p.w / p.scale).toBeLessThanOrEqual(2 * Math.PI + 1e-9); }
  });
  it('Ausschnitt zeigt dieselbe Mitte und reicht nie über die Pole', () => {
    const v = view(), p = sheet({ part: 'ausschnitt', width: 2048, grid: 'keins', cell: 100 }, v, 0);
    expect(p.lon).toBeCloseTo(v.lon); expect(p.lat).toBeCloseTo(v.lat); expect(p.w / p.scale).toBeCloseTo(1200 / 900);
    v.lat = 1.5; const q = sheet({ part: 'ausschnitt', width: 2048, grid: 'keins', cell: 100 }, v, 0);
    expect(q.lat + q.h / 2 / q.scale).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
  });
  it('Raster: Quadrate liegen auf dem Feldmaß, Sechsecke haben gleich lange Seiten', () => {
    expect(gridLines('quadrate', 100, 300, 200)).toHaveLength(7); expect(gridLines('keins', 100, 300, 200)).toHaveLength(0);
    for (const [a, b, c, d] of gridLines('sechsecke', 100, 400, 300)) expect(Math.hypot(c - a, d - b)).toBeCloseTo(100 / Math.sqrt(3));
  });
});
