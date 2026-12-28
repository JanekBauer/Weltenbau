import { expect, test } from 'vitest';
import type { Journey } from '../src/core/history/travel';
import { fromLonLat } from '../src/core/vec';
import { Flight } from '../src/ui/flight';
import { Camera } from '../src/view/camera';

test('der Flug folgt dem Weg über die Datumsgrenze bis zum Ziel und hört dann auf', () => {
  const cam = new Camera(); cam.mode = 'relief'; cam.w = 900; cam.h = 600; cam.resize(900, 600, { t: 0, r: 0, b: 0, l: 0 });
  const lons = [3.0, 3.1, 3.2, 3.3], pts = lons.map((l, i) => ({ at: fromLonLat(l, 0.3), sea: i === 2 }));
  [cam.lon, cam.lat] = [3.0, 0.3];
  const f = new Flight(cam, { pts } as unknown as Journey);
  let n = 0, wet = false, wide = 0, was = cam.lon;
  while (f.step(33) && n < 5000) { n++; wet ||= f.sea; wide = Math.max(wide, Math.abs(Math.atan2(Math.sin(cam.lon - was), Math.cos(cam.lon - was)))); was = cam.lon; }
  expect(n).toBeGreaterThan(200); expect(n).toBeLessThan(2000);
  expect(wet).toBe(true);
  // Kein Sprung um die halbe Welt
  expect(wide).toBeLessThan(0.02);
  const end = fromLonLat(3.3, 0.3);
  expect(Math.hypot(...f.at.map((v, i) => v - end[i]))).toBeLessThan(1e-6);
  // Der Blick geht nach Osten, dem Weg nach
  expect(Math.abs(cam.yaw - Math.PI / 2)).toBeLessThan(0.2);
});
