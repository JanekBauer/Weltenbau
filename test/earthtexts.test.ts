import { describe, expect, it } from 'vitest';
import { POWERS } from '../src/core/powers';
import { buildSphere } from '../src/core/sphere';
import { createWorld, velocityAt, withVelocity } from '../src/core/tectonics';
import { eastNorth, fromLonLat, scale } from '../src/core/vec';
import { MODELS, borderWhy, borders, heightLike, sizeLike, speedLike } from '../src/ui/earthtexts';
import { ROLES } from '../src/ui/hand';

const S = buildSphere(8000);
/** Zwei Halbkugeln, die östliche bewegt sich am Rand bei 0° nach `east` und `north` */
const halves = (east: number, north: number) => {
  const w = createWorld(S, 'T', 'rand', { layout: 'leer', land: 0, plates: 4, mountains: 1, prehistory: 0 }), at = fromLonLat(0, 0), [e, n] = eastNorth(at);
  for (let c = 0; c < S.n; c++) { const p = S.at(c), away = Math.acos(Math.max(-1, Math.min(1, p[0] * at[0] + p[1] * at[1] + p[2] * at[2]))); w.f.plate[c] = away > 0.5 ? 2 : p[0] * e[0] + p[1] * e[1] + p[2] * e[2] > 0 ? 1 : 0; }
  for (const p of w.plates) p.w = [0, 0, 0];
  w.plates[1].w = withVelocity([0, 0, 0], at, [e[0] * east + n[0] * north, e[1] * east + n[1] * north, e[2] * east + n[2] * north]);
  return { w, at };
};
describe('Ränder der Platten', () => {
  it.each([[5, 0, 'auseinander'], [-5, 0, 'zusammen'], [0, 5, 'vorbei'], [0, 0, 'ruhig']] as const)('bei %i cm nach Osten und %i nach Norden: %s', (e, n, how) => {
    const { w, at } = halves(e, n), b = borders(S, w, 0).find((x) => x.other === 1)!;
    expect(b.how).toBe(how); expect(b.speed).toBeCloseTo(Math.hypot(e, n), 0);
    expect(Math.hypot(...velocityAt(w.plates[1].w, at))).toBeCloseTo(Math.hypot(e, n), 3);
    // Der Rand ist ein Bogen von einem Radiant
    expect(b.km).toBeGreaterThan(6371 * 0.8); expect(b.km).toBeLessThan(6371 * 1.25);
    expect(borders(S, w, 1).find((x) => x.other === 0)!.how).toBe(how);
  });
  it('erklärt, was je nach Kruste geschieht', () => {
    const b = { other: 1, km: 1, how: 'zusammen', speed: 5, own: 1, far: 1, at: scale([0, 0, 1], 1) } as const;
    expect(borderWhy(b)).toContain('Himalaja'); expect(borderWhy({ ...b, far: 0 })).toContain('Anden'); expect(borderWhy({ ...b, own: 0, far: 0 })).toContain('Marianen');
  });
});
it('Vergleiche mit der Erde passen zur Größenordnung', () => {
  expect(sizeLike(0.2)).toContain('Pazifische'); expect(sizeLike(0.5)).toContain('größer als jede'); expect(sizeLike(0.001)).toContain('Mikroplatte');
  expect(speedLike(4)).toContain('2.000 km'); expect(speedLike(0)).toBe('');
  expect(heightLike(4700)).toContain('Tibet'); expect(heightLike(9000)).toContain('keine ganze Gegend'); expect(heightLike(0)).toBe('');
});
it('Vorbilder bleiben in den Grenzen der Regler', () => {
  for (const m of MODELS) { const p = m.params; expect(p.land).toBeGreaterThanOrEqual(0.1); expect(p.land).toBeLessThanOrEqual(0.7); expect(p.plates).toBeGreaterThanOrEqual(4); expect(p.plates).toBeLessThanOrEqual(30); expect(p.prehistory % 50).toBe(0); expect(Math.abs(m.climate?.warm ?? 0)).toBeLessThanOrEqual(12); expect(Math.abs(m.sea ?? 0)).toBeLessThanOrEqual(400); }
});
it('Rollen im Handbetrieb nennen nur Kräfte der Völker', () => { for (const r of ROLES) for (const p of r.mine) expect(POWERS.find((x) => x.id === p)?.earth).toBe(false); });
