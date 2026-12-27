/** Abstammung der Völker und Sprachen. Alles ergibt sich aus `Culture.from`, `race` und `speech`, gespeichert wird hier nichts. */
import { originName } from './peoples';
import { NO_FOLK, alive, type Age, type Culture } from './types';

/** `voelker`: von der Rasse zu ihren Völkern. `sprachen`: von der Ursprache zu ihren Töchtern. */
export type KinView = 'voelker' | 'sprachen';
/** Ein Volk behält seine Nummer, Rassen und Ursprachen stehen als Wurzeln unter negativen Nummern */
export interface KinNode { id: number; name: string; folk?: Culture; /** Nummer der Rasse oder der Ursprache */ root?: number; kids: KinNode[] }

/** Angehörige je Volk, in Stadt und Land */
export function headcount(A: Age): number[] {
  const n = A.cultures.map(() => 0);
  A.pop.forEach((p, c) => { if (A.folk[c] !== NO_FOLK && n[A.folk[c]] !== undefined) n[A.folk[c]] += p; });
  for (const c of A.cities) if (alive(c)) n[c.culture] += c.pop;
  return n;
}
/** Der ganze Stammbaum im gezeigten Jahr. Wurzeln ohne Völker fehlen. */
export function kinTree(A: Age, view: KinView): KinNode[] {
  const nodes = A.cultures.map((k): KinNode => ({ id: k.id, name: k.name, folk: k, kids: [] })), roots = new Map<number, KinNode>();
  for (const x of nodes) {
    const k = x.folk!, up = k.from === undefined ? undefined : nodes[k.from];
    if (up) { up.kids.push(x); continue; }
    const at = view === 'voelker' ? k.race : k.speech.tongue;
    if (!roots.has(at)) roots.set(at, { id: -1 - at, name: view === 'voelker' ? A.races[at].name : originName(at), root: at, kids: [] });
    roots.get(at)!.kids.push(x);
  }
  return [...roots.values()].sort((a, b) => a.root! - b.root!);
}
/** Alle Völker unterhalb eines Eintrags, ohne ihn selbst */
export const below = (x: KinNode): Culture[] => x.kids.flatMap((c) => [c.folk!, ...below(c)]);
