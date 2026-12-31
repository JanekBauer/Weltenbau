import { describe, expect, it } from 'vitest';
import { fromLonLat } from '../src/core/vec';
import { Camera } from '../src/view/camera';

/** Kamera über einem welligen Boden, die mitzählt, wie oft nach der Höhe gefragt wird */
function camera(mode: 'karte' | 'globus' | 'relief') {
  const cam = new Camera(), asked = { n: 0, high: 0.0004 };
  Object.assign(cam, { mode, w: 800, h: 600, cx: 400, cy: 300, scale: 1500, lon: 0.4, lat: 0.3 });
  cam.ground = (d) => { asked.n++; return asked.high * (1 + Math.sin(9 * d[0])); };
  return { cam, asked };
}
const spots = Array.from({ length: 60 }, (_, i) => fromLonLat(0.1 + 0.01 * i, 0.1 + 0.007 * i));

describe('Ein Bild mit stillstehendem Blick', () => {
  it('legt jeden Ort auf denselben Bildpunkt wie ohne Zwischenspeicher', () => {
    for (const mode of ['karte', 'globus', 'relief'] as const) {
      const { cam } = camera(mode), free = spots.map((d) => cam.toScreen(d));
      expect(free.some(Boolean)).toBe(true);
      cam.still(() => expect(spots.map((d) => cam.toScreen(d))).toEqual(free));
    }
  });
  it('fragt die Bodenhöhe unter der Bildmitte nur einmal', () => {
    const { cam, asked } = camera('relief');
    cam.still(() => { for (let i = 0; i < 50; i++) cam.relief(); });
    expect(asked.n).toBe(1);
  });
  it('merkt sich nichts über das Bild hinaus', () => {
    const { cam, asked } = camera('relief');
    cam.still(() => cam.relief());
    const before = cam.relief().eye;
    asked.high = 0.002;
    expect(cam.relief().eye).not.toEqual(before);
    cam.still(() => { const a = cam.relief().eye; cam.lon += 0.1; expect(cam.relief().eye).not.toEqual(a); });
  });
});
