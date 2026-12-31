import { describe, expect, it } from 'vitest';
import { fromLonLat } from '../src/core/vec';
import { Camera } from '../src/view/camera';
import { CONES, coneData, coneSize, type Vent } from '../src/view/cones';

const cam = (mode: Camera['mode'], scale: number) => Object.assign(new Camera(), { mode, scale, lon: 0, lat: 0, w: 1200, h: 700, cx: 600, cy: 350 }) as Camera;
const vent = (lon: number, more: Partial<Vent> = {}): Vent => ({ at: fromLonLat(lon, 0), dice: 0.5, live: true, cone: 1, ...more });

describe('Vulkane im Gelände', () => {
  it('wachsen beim Heranholen ohne Sprung aus dem Boden', () => {
    for (const mode of ['relief', 'karte'] as const) {
      const high = [1000, 1301, 2201, 4000].map((s) => coneSize(cam(mode, s)).high);
      expect(high[0]).toBe(0);
      expect(high[3]).toBeGreaterThan(100);
      let last = 0;
      for (let s = 1200; s < 3200; s += 20) { const now = coneSize(cam(mode, s)).high; if (now < 5000) expect(Math.abs(now - last)).toBeLessThan(260); last = now; }
    }
  });
  it('gibt dem Shader die nächsten, und an der Küste sind sie kleiner', () => {
    const many = Array.from({ length: 80 }, (_, i) => vent(i * 0.002)), got = coneData(many, cam('relief', 3000), fromLonLat(0, 0));
    expect(got.count).toBe(CONES);
    expect(got.at.length).toBe(CONES * 4);
    expect(got.at.slice(0, 3)).toEqual(many[0].at);
    const [far, near] = [1e4, 20].map((room) => coneData([vent(0, { room })], cam('relief', 3000), fromLonLat(0, 0)));
    expect(near.at[3]).toBeLessThan(far.at[3]);
    expect(near.how[0]).toBeLessThan(far.how[0]);
  });
});

describe('Überhöhung im Relief', () => {
  it('ändert sich beim Zoomen gleichmäßig, und ein Klick trifft den gezeichneten Ort', () => {
    const c = cam('relief', 2500); c.ground = () => 2000 / 6371000;
    let last = Infinity;
    for (let s = 300; s < 7000; s *= 1.05) { c.scale = s; const px = c.exaggeration * s; expect(c.exaggeration).toBeLessThan(last); expect(px).toBeGreaterThan(0); last = c.exaggeration; }
    c.scale = 2500; c.lon = 0; c.lat = 0; c.tilt = 1;
    for (const lat of [-0.05, 0, 0.1, 0.2]) {
      const d = fromLonLat(0.03, lat), p = c.toScreen(d)!, back = c.toDir(p[0], p[1])!;
      expect(Math.hypot(back[0] - d[0], back[1] - d[1], back[2] - d[2])).toBeLessThan(0.004);
    }
  });
});
