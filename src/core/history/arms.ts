import { hashStr, mulberry32 } from '../random';
import type { Age, Realm } from './types';

/** Wappen eines Reichs: Teilung des Schilds, Zeichen und drei Farben. Die Nummern stehen in Weltdateien: nur hinten anfügen. */
export interface Arms { split: number; charge: number; a: string; b: string; c: string }

export const SPLITS = ['Einfarbig', 'Gespalten', 'Geteilt', 'Geviert', 'Schräg geteilt', 'Sparren', 'Schildhaupt', 'Pfahl', 'Balken', 'Rand', 'Schach'] as const;
export const CHARGES = ['Ohne Zeichen', 'Stern', 'Sonne', 'Mond', 'Turm', 'Schwert', 'Doppelaxt', 'Baum', 'Krone', 'Gebirge', 'Schiff', 'Fisch', 'Lilie', 'Hammer', 'Blatt', 'Flamme', 'Schlüssel', 'Totenkopf'] as const;
/** Lieblingszeichen je Rasse, eigene Rassen wählen aus allen */
const FAVOURS: number[][] = [[4, 5, 8, 10, 12, 16, 2], [1, 3, 7, 14, 12, 7], [13, 9, 16, 4, 13, 6], [6, 17, 15, 5, 6], [2, 11, 14, 7, 16, 8], [15, 2, 3, 11, 10]];
const METALS = ['#e6bf4a', '#eef1f2'], DARK = ['#22303a', '#7d1f2a', '#1f4a7a', '#1f5a3c', '#4d2d63'];

const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };

/** Aus der Farbe des Reichs entsteht ein Wappen, dessen Zeichen sich immer vom Grund abhebt. */
export function makeArms(seed: string, color: string, race: number): Arms {
  const r = mulberry32(hashStr(seed)), pick = <T>(l: readonly T[]) => l[Math.floor(r() * l.length)];
  const bright = light(color) > 0.55, b = bright ? pick(DARK) : pick(METALS), split = r() < 0.22 ? 0 : 1 + Math.floor(r() * (SPLITS.length - 1));
  const charge = FAVOURS[race] && r() < 0.75 ? pick(FAVOURS[race]) : 1 + Math.floor(r() * (CHARGES.length - 1));
  return { split, charge, a: color, b, c: split === 0 ? b : bright ? METALS[1] : DARK[0] };
}
export const armsOf = (A: Age, r: Realm, seed: string): Arms => r.arms ?? makeArms(`${seed}:wappen:${r.id}`, r.color, A.cultures[r.culture].race);
