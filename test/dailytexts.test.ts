import { expect, it } from 'vitest';
import { Biome, BIOME_NAMES } from '../src/core/land';
import { LIVING } from '../src/ui/landtexts';
import { RACES } from '../src/core/history/peoples';
import { HABITS, WAYS, dailyLife } from '../src/ui/dailytexts';

const mild = { shore: 0, cold: 2, warm: 20 };
it('Jede bewohnbare Landschaft hat einen Alltag', () => {
  expect(Object.keys(WAYS)).toEqual(Object.keys(LIVING));
  for (let b = Biome.Regenwald; b < BIOME_NAMES.length; b++) for (let id = 0; id < 12; id++) {
    const d = dailyLife(b, id, mild)!;
    expect(d.rows.length).toBe(6);
    for (const [, t] of d.rows) { expect(t).toMatch(/^[A-ZÄÖÜ]/); expect(t).not.toMatch(/undefined|\.$|[–—]/); }
  }
  expect(HABITS.length).toBe(RACES.length);
  expect(dailyLife(Biome.Meer, 0, mild)).toBeNull();
});
it('Küste und Winter ändern den Alltag, und Nachbarn essen nicht alle dasselbe', () => {
  const eat = (o: Partial<typeof mild>, id = 0) => dailyLife(Biome.Laubwald, id, { ...mild, ...o })!.rows;
  expect(eat({ shore: 0.6 })[0][1]).toContain('Küste'); expect(eat({ cold: -20 })[3][1]).toContain('Pelz');
  expect(new Set([0, 1, 2].map((id) => eat({}, id)[0][1])).size).toBe(3);
});
