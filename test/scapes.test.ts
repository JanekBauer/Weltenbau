import { describe, expect, it } from 'vitest';
import { WonderKind } from '../src/core/wonders';
import { fromLonLat } from '../src/core/vec';
import { Camera } from '../src/view/camera';
import { SCAPES, SCAPE_CODE, SCAPE_HIGH, scapeData, scapeSize, type Scape } from '../src/view/scapes';

const cam = (mode: Camera['mode'], scale: number) => Object.assign(new Camera(), { mode, scale, lon: 0, lat: 0, w: 1200, h: 700, cx: 600, cy: 350 }) as Camera;
const scape = (lon: number, more: Partial<Scape> = {}): Scape => ({ kind: WonderKind.Tafelberg, at: fromLonLat(lon, 0), way: [0, 1, 0], dice: 0.5, room: 1e4, ...more });

describe('Naturwunder im Gelände', () => {
  it('behalten beim Zoomen ihre Größe, und jede Art hat Größe und Höhe', () => {
    for (const kind of Object.values(WonderKind)) for (const mode of ['relief', 'karte'] as const) {
      expect(scapeSize(scape(0, { kind }), cam('karte', 700)).show).toBe(0);
      const s = scapeSize(scape(0, { kind }), cam(mode, 5000));
      expect(s.show).toBe(1); expect(s.km).toBeGreaterThan(15); expect(scapeSize(scape(0, { kind }), cam(mode, 1800))).toEqual(s); expect(s.high).toBeGreaterThan(100); expect(SCAPE_HIGH[kind]).toBeGreaterThan(0);
    }
  });
  it('sind an der Küste kleiner und niedriger', () => {
    const [far, near] = [1e4, 18].map((room) => scapeSize(scape(0, { room }), cam('relief', 3000)));
    expect(near.km).toBeLessThan(far.km); expect(near.high).toBeLessThan(far.high);
  });
  it('gibt dem Shader nur sichtbare, die nächsten zuerst', () => {
    const many = [scape(3), ...Array.from({ length: 20 }, (_, i) => scape(i * 0.004))], got = scapeData(many, cam('karte', 5000), fromLonLat(0, 0));
    expect(got.count).toBe(SCAPES); expect(got.at.slice(0, 3)).toEqual(many[1].at);
    expect([got.at.length, got.how.length, got.way.length]).toEqual([SCAPES * 4, SCAPES * 4, SCAPES * 3]);
    expect(scapeData(many, cam('karte', 700), fromLonLat(0, 0)).count).toBe(0);
  });
  it('der Shader kennt jede Art, die letzte ist der Rest', () => {
    for (const kind of Object.values(WonderKind)) if (kind !== WonderKind.Fossilien) expect(SCAPE_CODE.split(`kind == ${kind})`).length).toBeGreaterThan(2);
  });
});
