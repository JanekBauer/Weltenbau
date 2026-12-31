import { describe, expect, it } from 'vitest';
import type { Calendar } from '../src/core/calendar';
import { calendarLike } from '../src/ui/calendartexts';
import type { Table } from '../src/ui/chart';
import { chartCsv, chartText } from '../src/ui/charttexts';
import { almost, slips, type Hit } from '../src/ui/search';

const T: Table = { title: 'T', unit: '', times: [1, 5, 10, 15, 20], timeText: (t) => `Jahr ${t}`, parts: [{ name: 'Alt', value: 10 }, { name: 'Neu', value: 90 }], lines: [[50, 80, 60, 30, 10], [1, 10, 30, 60, 90]] };
describe('Diagramme in Worten', () => {
  it('nennen Größtes, Aufsteiger und Absteiger', () => {
    const t = chartText(T).join(' ');
    expect(t).toContain('Am größten: Neu (90), das sind 90 Prozent'); expect(t).toContain('Neu: seit Jahr 5 auf das 9-Fache'); expect(t).toContain('Alt hat viel verloren. Der Höchststand war 80, Jahr 5');
  });
  it('kommen mit leeren und einzelnen Reihen zurecht', () => {
    expect(chartText({ title: '', unit: '', parts: [] })).toEqual([]);
    expect(chartText({ ...T, parts: [T.parts[0]], lines: [T.lines![0]] }).join()).toContain('Der Wert heute ist 10. Am höchsten war der Wert mit 80, Jahr 5');
  });
  it('lassen sich als Tabelle sichern', () => { const c = chartCsv({ ...T, parts: [{ name: 'A;B', value: 1 }, T.parts[1]] }).split('\r\n'); expect(c[0]).toBe('\ufeffZeit;"A;B";Neu'); expect(c[2]).toBe('Jahr 5;80;10'); expect(chartCsv({ title: '', unit: 'km²', parts: [{ name: 'X', value: 1.5 }] })).toContain('X;1,5'); });
});
describe('Suche mit Tippfehlern', () => {
  const list = ['Khazdûm', 'Birhof', 'Haus Birbusch'].map((title, i): Hit => ({ title, info: '', rank: i }));
  it('zählt Fehler und bricht früh ab', () => { expect(slips('birhof', 'brihof', 2)).toBe(1); expect(slips('birhof', 'birhof', 2)).toBe(0); expect(slips('abc', 'xyzuvw', 2)).toBe(3); });
  it('schlägt Ähnliches vor, aber nicht bei ganz kurzen Eingaben', () => { expect(almost(list, 'Kahzdum')[0].title).toBe('Khazdûm'); expect(almost(list, 'birbush')[0].title).toBe('Haus Birbusch'); expect(almost(list, 'bi')).toEqual([]); });
});
it('Kalender werden mit der Erde verglichen', () => {
  const c = (n: number, days: number, w = 7): Calendar => ({ months: Array.from({ length: n }, () => ({ name: 'M', days })), week: Array(w).fill('T'), feasts: [], eras: [] });
  expect(calendarLike(c(12, 30))).toContain('Ägypten'); expect(calendarLike(c(13, 28))).toContain('Kodak'); expect(calendarLike(c(18, 20, 10))).toMatch(/Maya.*Revolution/); expect(calendarLike(c(1, 100, 0))).toContain('kürzer');
});
