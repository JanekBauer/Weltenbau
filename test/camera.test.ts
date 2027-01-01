import { describe, expect, it } from 'vitest';
import { dot, eastNorth, fromLonLat } from '../src/core/vec';
import { Camera, type Mode } from '../src/view/camera';

function camera(mode: Mode, lat: number) {
  const cam = new Camera(); cam.mode = mode; cam.resize(1200, 800, { l: 0, r: 0, t: 0, b: 0 }); cam.lon = 0.4; cam.lat = lat; cam.limit();
  return cam;
}
/** Winkel, unter dem zwei feste Orte im Bild zueinander liegen */
const lean = (cam: Camera, a: [number, number], b: [number, number]) => { const p = cam.toScreen(fromLonLat(...a))!, q = cam.toScreen(fromLonLat(...b))!; return Math.atan2(q[1] - p[1], q[0] - p[0]); };
const diff = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

describe('Hineinzoomen', () => {
  it('dreht die Erde über den Polen nicht mit', () => {
    for (const lat of [1.566, 1.5, 1.35, -1.5]) for (const [x, y] of [[600, 400], [640, 380], [560, 430], [700, 330]]) {
      const cam = camera('globus', lat), at = cam.toDir(x, y)!, near: [number, number] = [Math.atan2(at[0], at[2]), Math.asin(at[1])], by: [number, number] = [near[0], near[1] - 0.02 * Math.sign(lat)], was = lean(cam, near, by);
      for (let i = 0; i < 20; i++) {
        cam.zoomAt(x, y, 1.1);
        // Der Ort unter dem Zeiger bleibt dort
        const p = cam.toScreen(at)!;
        expect(Math.hypot(p[0] - x, p[1] - y)).toBeLessThan(3);
      }
      expect(diff(lean(cam, near, by), was)).toBeLessThan(0.15);
    }
  });
  it('lässt fern der Pole Norden oben', () => {
    const cam = camera('globus', 0.5);
    for (let i = 0; i < 20; i++) cam.zoomAt(750, 300, 1.1);
    expect(cam.yaw).toBe(0);
    // Nach einem Ausflug zum Pol richtet sich der Globus wieder auf
    const far = camera('globus', 1.5);
    for (let i = 0; i < 10; i++) far.zoomAt(700, 330, 1.1);
    far.lat = 0.5; far.limit();
    expect(far.yaw).toBeCloseTo(0);
  });
  it('dreht auch das Relief am Pol nicht weg', () => {
    const cam = camera('relief', 1.35), x = 640, y = 420, at = cam.toDir(x, y)!, [e] = eastNorth(at), b = at.map((v, i) => v + e[i] * 0.01) as [number, number, number], dir = () => { const p = cam.toScreen(at)!, q = cam.toScreen(b)!; return Math.atan2(q[1] - p[1], q[0] - p[0]); }, was = dir();
    for (let i = 0; i < 12; i++) cam.zoomAt(x, y, 1.1);
    expect(diff(dir(), was)).toBeLessThan(0.2);
    expect(dot(cam.toDir(x, y)!, at)).toBeGreaterThan(Math.cos(0.01));
  });
});
