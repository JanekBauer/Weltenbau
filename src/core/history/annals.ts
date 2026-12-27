/** Schlägt Personen nach, ob sie noch leben oder längst gestorben sind. */
import type { Person } from './persons';
import { roll } from './persons';
import type { Age, Story } from './types';

export interface Reign { p: Person; realm: number; from: number; to?: number }

export class Annals {
  readonly all: Map<number, Person>;
  private kids = new Map<number, Person[]>();
  private thrones = new Map<number, Reign[]>();
  private homes = new Map<number, Person[]>();
  constructor(readonly A: Age, dead: readonly Person[] = []) {
    this.all = new Map(roll(A));
    // Beim Zurückspulen gehören die später Verstorbenen noch nicht dazu
    for (const p of dead) if (p.died! <= A.year && !this.all.has(p.id)) this.all.set(p.id, p);
    const put = <T>(m: Map<number, T[]>, k: number | undefined, v: T) => { if (k === undefined) return; const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
    for (const p of this.all.values()) {
      put(this.kids, p.dad, p); if (p.mom !== p.dad) put(this.kids, p.mom, p);
      put(this.homes, p.house, p);
      for (const [realm, from, to] of p.sits ?? []) put(this.thrones, realm, { p, realm, from, ...(to === undefined ? {} : { to }) });
    }
    for (const l of this.kids.values()) l.sort((a, b) => a.born - b.born || a.id - b.id);
    for (const l of this.homes.values()) l.sort((a, b) => a.born - b.born || a.id - b.id);
    for (const l of this.thrones.values()) l.sort((a, b) => a.from - b.from || (a.to ?? 1e9) - (b.to ?? 1e9));
  }
  get(id: number | undefined): Person | undefined { return id === undefined ? undefined : this.all.get(id); }
  kidsOf(p: Person): Person[] { return this.kids.get(p.id) ?? []; }
  siblingsOf(p: Person): Person[] { const own = new Set<Person>(); for (const x of [p.dad, p.mom]) for (const q of x === undefined ? [] : this.kids.get(x) ?? []) if (q !== p) own.add(q); return [...own].sort((a, b) => a.born - b.born); }
  /** Alle bekannten Herrscher eines Reichs, die frühesten zuerst */
  reigns(realm: number): Reign[] { return this.thrones.get(realm) ?? []; }
  members(house: number): Person[] { return this.homes.get(house) ?? []; }
  /** Alle Herrschaften eines Hauses */
  thronesOf(house: number): Reign[] { return this.members(house).flatMap((p) => (p.sits ?? []).map(([realm, from, to]): Reign => ({ p, realm, from, ...(to === undefined ? {} : { to }) }))).sort((a, b) => a.from - b.from); }
}
let last: { A: Age; dead?: Person[]; n: number; people?: Person[]; year: number; made: Annals } | undefined;
/** Dieselbe Auskunft wird für einen Stand nur einmal vorbereitet. */
export function annals(s: Pick<Story, 'dead'> | undefined, A: Age): Annals {
  const dead = s?.dead, n = (dead?.length ?? 0) * 1e4 + (A.people?.length ?? 0);
  if (!last || last.A !== A || last.dead !== dead || last.n !== n || last.people !== A.people || last.year !== A.year) last = { A, dead, n, people: A.people, year: A.year, made: new Annals(A, dead) };
  return last.made;
}
