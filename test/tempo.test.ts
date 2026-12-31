import { expect, it } from 'vitest';
import { STEP_MYR } from '../src/core/tectonics';
import { LEVELS, readSpeeds, spanName, speedKey } from '../src/ui/tempo';

it('Stufen steigen, und die Erde bleibt im Raster der Tektonik', () => {
  for (const list of Object.values(LEVELS)) expect([...list].sort((a, b) => a - b)).toEqual(list);
  for (const n of [...LEVELS.drift, ...LEVELS.leap]) expect(n % STEP_MYR).toBe(0);
  for (const n of [1, 2, 3, 4, 5]) expect(LEVELS.years).toContain(n);
  for (const n of [1, 5, 10]) expect(LEVELS.stride).toContain(n);
});
it('gemerkte Werte gelten nur, wenn es die Stufe gibt', () => {
  expect(readSpeeds('{"years":3,"stride":7,"leap":"5","quatsch":1}')).toEqual({ years: 3 });
  for (const t of [null, '', 'null', '5', '{']) expect(readSpeeds(t)).toEqual({});
});
it('nennt Spanne und Wert passend zu Zeitalter und Betrieb', () => {
  expect([speedKey(true, true), speedKey(true, false), speedKey(false, true), speedKey(false, false)]).toEqual(['stride', 'years', 'leap', 'drift']);
  expect([spanName(1, true), spanName(10, true), spanName(5, false)]).toEqual(['1 Jahr', '10 Jahre', '5 Mio. Jahre']);
});
