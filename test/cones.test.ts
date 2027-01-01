import { describe, expect, it } from 'vitest';
import { fromLonLat } from '../src/core/vec';
import { Camera } from '../src/view/camera';
import { CONES, coneData, coneShow, type Vent } from '../src/view/cones';

const cam = (mode: Camera['mode'], scale: number) => Object.assign(new Camera(), { mode, scale, lon: 0, lat: 0, w: 1200, h: 700, cx: 600, cy: 350 }) as Camera;
const vent = (lon: number, more: Partial<Vent> = {}): Vent => ({ at: fromLonLat(lon, 0), dice: 0.5, live: true, cone: 1, ...more });

describe('Vulkane im Gelände', () => {
  it('behalten beim Zoomen Breite und Höhe, auf der Karte blenden sie sich ohne Sprung ein', () => {
    const all = [1000, 1800, 3000, 7000].map((z) => coneData([vent(0)], cam('relief', z), fromLonLat(0, 0)));
    for (const w of all) { expect(w.count).toBe(1); expect(w.at[3]).toBe(all[0].at[3]); expect(w.how[0]).toBe(all[0].how[0]); }
    expect(coneShow(cam('karte', 700)).high).toBe(0);
    let last = 0; for (let z = 700; z < 7000; z += 20) { const now = coneShow(cam('karte', z)).high; expect(now).toBeGreaterThanOrEqual(last); expect(now - last).toBeLessThan(150); last = now; }
  });
  it('gibt dem Shader die nächsten, und an der Küste sind sie kleiner', () => {
    const many = Array.from({ length: 80 }, (_, i) => vent(i * 0.002)), got = coneData(many, cam('relief', 3000), fromLonLat(0, 0));
    expect(got.count).toBe(CONES);
    expect(got.at.length).toBe(CONES * 4);
    expect(got.at.slice(0, 3)).toEqual(many[0].at);
    const [far, near] = [1e4, 15].map((room) => coneData([vent(0, { room })], cam('relief', 3000), fromLonLat(0, 0)));
    expect(near.at[3]).toBeLessThan(far.at[3]);
    expect(near.how[0]).toBeLessThan(far.how[0]);
  });
});

describe('Überhöhung im Relief', () => {
  it('ist in jeder Vergrößerung gleich, und ein Klick trifft den gezeichneten Ort', () => {
    const c = cam('relief', 2500); c.ground = () => 2000 / 6371000;
    const high = [300, 1800, 7000].map((s) => { c.scale = s; return c.relief().lift; });
    expect(new Set(high).size).toBe(1);
    c.scale = 2500; c.lon = 0; c.lat = 0; c.tilt = 1;
    for (const lat of [-0.05, 0, 0.1, 0.2]) {
      const d = fromLonLat(0.03, lat), p = c.toScreen(d)!, back = c.toDir(p[0], p[1])!;
      expect(Math.hypot(back[0] - d[0], back[1] - d[1], back[2] - d[2])).toBeLessThan(0.004);
    }
  });
});
