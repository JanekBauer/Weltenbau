import { describe, expect, it } from 'vitest';
import { fits, fold, type Table } from '../src/ui/chart';

const table = (n: number): Table => ({ title: 'T', unit: '', times: [0, 1], parts: Array.from({ length: n }, (_, i) => ({ name: 'P' + i, value: i })), lines: Array.from({ length: n }, (_, i) => [n - i, i]) });

describe('Diagramme', () => {
  it('fassen kleine Teile zusammen, ohne die Summe zu ändern', () => {
    const f = fold(table(20), 8), sum = (t: Table) => t.parts.reduce((a, p) => a + p.value, 0);
    expect(f.parts).toHaveLength(8);
    expect(f.parts[7].name).toBe('Übrige');
    expect(sum(f)).toBe(sum(table(20)));
    expect(f.lines!.reduce((a, l) => a + l[0], 0)).toBe(table(20).lines!.reduce((a, l) => a + l[0], 0));
  });
  it('lassen Teile weg, die nie da waren', () => {
    const t = table(3);
    t.parts.push({ name: 'nichts', value: 0 }); t.lines!.push([0, 0]);
    expect(fold(t, 8).parts.map((p) => p.name)).toEqual(['P2', 'P1', 'P0']);
  });
  it('bieten nur passende Formen an', () => {
    expect(fits('kreis', { ...table(3), whole: false })).toBe(false);
    expect(fits('linien', { ...table(3), times: undefined })).toBe(false);
    expect(fits('balken', table(3))).toBe(true);
  });
});
