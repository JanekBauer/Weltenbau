/** Gipfel und Pässe aus dem Gelände. Ein Berg zählt als eigener Gipfel, wenn man weit genug absteigen muss, um einen höheren zu erreichen. */
import type { Sphere } from './sphere';

export interface Peak {
  cell: number;
  /** Schartenhöhe: So viele Meter muss man mindestens absteigen, um zu einem höheren Berg zu kommen */ rise: number;
  /** Tiefster Punkt auf diesem Weg, -1 beim höchsten Berg einer Landmasse */ col: number;
}
/** So viele Meter muss ein Gipfel über seine Scharte ragen, damit er einen Namen bekommt */
export const RISE = 350;
/** Der höchste Berg eines Gebirges braucht weniger, 100 m trennen einen Berg von einem Buckel */
export const LEAST_RISE = 100;

/**
 * Das Land taucht von oben nach unten auf. Jeder neue Hügel ist erst eine eigene Insel. Wo zwei Inseln zusammenwachsen, liegt
 * die Scharte des niedrigeren Bergs, und wenn beide hoch genug aufragen, ist sie ein Pass zwischen ihnen.
 */
export function findPeaks(S: Sphere, H: ArrayLike<number>, sea: number): { peaks: Peak[]; passes: number[] } {
  const land: number[] = [], up = new Int32Array(S.n).fill(-1), peaks: Peak[] = [], passes: number[] = [];
  for (let c = 0; c < S.n; c++) if (H[c] > sea) land.push(c);
  land.sort((a, b) => H[b] - H[a] || a - b);
  // Die Wurzel jeder Insel ist ihr höchster Gipfel
  const root = (c: number) => { while (up[c] !== c) c = up[c] = up[up[c]]; return c; };
  for (const c of land) {
    const near = new Set<number>();
    for (let q = S.off[c]; q < S.off[c + 1]; q++) if (up[S.nb[q]] >= 0) near.add(root(S.nb[q]));
    if (!near.size) { up[c] = c; continue; }
    const [first, ...rest] = [...near].sort((a, b) => H[b] - H[a] || a - b);
    up[c] = first;
    let pass = false;
    for (const p of rest) { const rise = H[p] - H[c]; up[p] = first; if (rise >= LEAST_RISE) peaks.push({ cell: p, rise, col: c }); if (rise >= RISE) pass = true; }
    if (pass) passes.push(c);
  }
  for (const c of land) if (up[c] === c && H[c] - sea >= LEAST_RISE) peaks.push({ cell: c, rise: H[c] - sea, col: -1 });
  return { peaks, passes };
}
/** Schartenhöhe und Pässe je Welt werden nur einmal gesucht */
const known = new WeakMap<object, { sea: number; got: ReturnType<typeof findPeaks> }>();
export function peaksOf(S: Sphere, H: ArrayLike<number> & object, sea: number, key: object = H): ReturnType<typeof findPeaks> {
  const old = known.get(key);
  if (old?.sea === sea) return old.got;
  const got = findPeaks(S, H, sea);
  known.set(key, { sea, got });
  return got;
}
