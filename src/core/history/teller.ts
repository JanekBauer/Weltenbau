import { mulberry32 } from '../random';
import type { Age, Happening, Kind } from './types';

/** Wählt eine von mehreren Wendungen, ohne zu würfeln: gleiche Welt, gleicher Text. `n` unterscheidet Ereignisse desselben Jahres. */
export const phrase = (A: Age, n: number, list: readonly string[]): string => list[Math.floor(mulberry32(Math.imul(A.year + 1, 7919) ^ Math.imul(n + 1, 104729))() * list.length)];

/** Würfel und Feder: liefert wiederholbaren Zufall und schreibt das Logbuch. */
export class Teller {
  log: Happening[] = [];
  constructor(private A: Age) {}
  r = () => {
    // Der Zustand steckt in `dice`, damit ein geladener Stand genauso weiterläuft
    const v = mulberry32(this.A.dice)();
    this.A.dice = (this.A.dice + 0x6d2b79f5) | 0;
    return v;
  };
  pick<T>(a: readonly T[]): T { return a[Math.floor(this.r() * a.length)]; }
  tell(kind: Kind, cell: number, weight: number, text: string, realms: number[] = []) { this.log.push({ year: this.A.year, kind, cell, weight, text, realms }); }
}
