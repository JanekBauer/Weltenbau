import { describe, expect, it } from 'vitest';
import { dayAt, dayOf, eraOf, makeCalendar, readCalendar, weekday, yearDays } from '../src/core/calendar';
import type { Happening } from '../src/core/history/types';
import { decodeFile, encodeFile } from '../src/core/pack';
import { mulberry32 } from '../src/core/random';
import { buildSphere } from '../src/core/sphere';
import { createWorld } from '../src/core/tectonics';

const C = makeCalendar(mulberry32(5)), ev = (year: number, text: string): Happening => ({ year, text, kind: 'stadt', cell: 0, realms: [], weight: 1 });
describe('Kalender', () => {
  it('zählt Tage, Wochen und Zeitalter', () => {
    expect(yearDays(C)).toBe(360); expect(C.months).toHaveLength(12);
    expect(dayAt(C, 0)).toEqual({ month: 0, day: 1, at: 0 }); expect(dayAt(C, 359)).toEqual({ month: 11, day: 30, at: 359 }); expect(dayAt(C, 9999).at).toBe(359); expect(dayAt(C, -3).at).toBe(0);
    expect(weekday(C, 1, 0)).toBe(0); expect((weekday(C, 1, 359) + 1) % C.week.length).toBe(weekday(C, 2, 0));
    const E = { ...C, eras: [{ name: 'A', from: 10 }, { name: 'B', from: 50 }] };
    expect(eraOf(E, 9)).toBeUndefined(); expect(eraOf(E, 10)).toEqual({ name: 'A', year: 1 }); expect(eraOf(E, 60)).toEqual({ name: 'B', year: 11 }); expect(eraOf(undefined, 5)).toBeUndefined();
  });
  it('gibt Ereignissen eines Jahres Tage in der Reihenfolge der Erzählung', () => {
    const log = [ev(1, 'a'), ...Array.from({ length: 40 }, (_, i) => ev(2, `x${i}`)), ev(3, 'z')], days = log.slice(1, 41).map((e) => dayOf(C, log, e).at);
    for (let i = 1; i < 40; i++) expect(days[i]).toBeGreaterThanOrEqual(days[i - 1]);
    expect(days).toEqual(log.slice(1, 41).map((e) => dayOf(C, log, e).at)); expect(new Set(days).size).toBeGreaterThan(30);
    const one = { ...C, months: [{ name: 'Einziger', days: 1 }], feasts: [] }; expect(dayOf(one, log, log[5])).toEqual({ month: 0, day: 1, at: 0 });
  });
  it('kommt mit kaputten Angaben zurecht und steht in der Datei', async () => {
    expect(readCalendar(undefined)).toBeUndefined(); expect(readCalendar({ months: [] })).toBeUndefined(); expect(readCalendar('x')).toBeUndefined();
    const bad = readCalendar({ months: [{ name: ' ', days: -4 }, null, { days: 'x' }], week: [1, '', null], feasts: [{ month: 99, day: 99 }], eras: [{ name: '', from: 1 }, { name: 'B', from: 9 }, { name: 'A', from: 2 }] })!;
    expect(bad).toEqual({ months: [{ name: '1. Monat', days: 1 }, { name: '2. Monat', days: 30 }], week: ['1'], feasts: [{ name: 'Fest', month: 1, day: 30 }], eras: [{ name: 'A', from: 2 }, { name: 'B', from: 9 }] });
    const W = createWorld(buildSphere(2000), 'Probe', 'k', { layout: 'erde', land: 0.3, plates: 8, mountains: 1, prehistory: 0 });
    expect((await decodeFile(await encodeFile(W, []))).world.calendar).toBeUndefined();
    W.calendar = C; expect((await decodeFile(await encodeFile(W, []))).world.calendar).toEqual(C);
  });
});
