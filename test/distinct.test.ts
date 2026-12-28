import { describe, expect, it } from 'vitest';
import { apart, freshColor, freshName, likeness } from '../src/core/history/distinct';

describe('Unverwechselbar', () => {
  it('findet für dreißig Reiche Farben, die sich unterscheiden', () => {
    const all: string[] = [];
    for (let i = 0; i < 30; i++) { const c = freshColor(all, all.slice(-2), i); expect(c).toMatch(/^#[0-9a-f]{6}$/); for (const x of all) expect(apart(c, x)).toBeGreaterThan(0.025); if (i) expect(apart(c, all[i - 1])).toBeGreaterThan(0.08); all.push(c); }
  });
  it('erkennt ähnliche Namen und meidet sie', () => {
    expect(likeness('Ilanor', 'Ilranor')).toBeGreaterThan(0.5); expect(likeness('Ilanor', 'Grunheim')).toBeLessThan(0.3); expect(likeness('Dûm', 'Dum')).toBe(1);
    const tries = ['Ilranor', 'Ilanor', 'Grunheim', 'Xilua']; let i = 0;
    expect(freshName(() => tries[i++], ['Ilanor'], new Set())).toBe('Grunheim');
    // Vergebene Namen kommen auch dann nicht wieder, wenn sonst nur ähnliche bleiben
    i = 0; expect(freshName(() => ['Ilanor', 'Ilranor'][i++ % 2], ['Ilanor'], new Set(['Ilanor']))).toBe('Ilranor');
  });
});
