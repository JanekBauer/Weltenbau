import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { WonderKind } from '../src/core/wonders';
import { WONDER_HIGH, wonderModel } from '../src/view/wondermodel';

const paths: string[] = [];
beforeAll(() => { vi.stubGlobal('Path2D', class { constructor(d: string) { paths.push(d); } }); });
afterAll(() => { vi.unstubAllGlobals(); });
/** Leinwand, die nur mitzählt, ob jedes Merken auch zurückgenommen wird */
function canvas() {
  const seen = { open: 0, fills: new Set<unknown>() };
  const g = new Proxy({ globalAlpha: 1 } as Record<string, unknown>, {
    get: (o, k) => k in o ? o[k as string] : k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : (..._: unknown[]) => { if (k === 'save') seen.open++; if (k === 'restore') seen.open--; },
    set: (o, k, v) => { o[k as string] = v; if (k === 'fillStyle' && typeof v === 'string') seen.fills.add(v); return true; },
  });
  return { g: g as unknown as CanvasRenderingContext2D, seen };
}
it('Jedes Naturwunder hat eine Zeichnung mit der Feder, nur aus Tinte und Papier', () => {
  const pen = { ink: '#112233', paper: '#fefefe' };
  for (const kind of Object.values(WonderKind)) {
    expect(WONDER_HIGH[kind]).toBeGreaterThan(5);
    paths.length = 0; const { g, seen } = canvas(); wonderModel(g, kind, pen);
    expect(paths.length).toBeGreaterThan(3); expect(paths.join()).not.toMatch(/NaN|undefined/); expect(seen.open).toBe(0);
    expect([...seen.fills].every((c) => c === pen.ink || c === pen.paper)).toBe(true);
  }
});
