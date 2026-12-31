/**
 * Wie sich Land und Reiche auf der Karte überlagern. Zwei Fragen, je nach Ansicht:
 * Zeigt die Karte das Land (Höhen, Klima und so weiter), legt „Reiche darüber“ Grenzen oder Flächen darauf.
 * Zeigt sie Reiche, Völker oder Glauben, bestimmt „Untergrund“, welches Land durch ihre Farben scheint.
 */
import { isStory, isTinted, type EarthLayer, type Layer } from './layers';

export type Over = 'aus' | 'grenzen' | 'flaechen';
export type Ground = EarthLayer | 'schlicht';
/** Was gewählt ist. `folk`: Grenzen der Reiche auch über Völkern, Glauben und Ähnlichem */
export interface Wish { over: Over; folk: boolean; ground: Ground }
/** `fill` färbt die Flächen, `tint` sagt wie deckend: 1 verdeckt das Land, 0 lässt nur einen Saum an den Grenzen. `bounds`: Grenzen der Reiche, `names`: ihre Namen dazu */
export interface Blend { fill: Layer | null; ground: EarthLayer; tint: number; bounds: boolean; names: boolean }

/** Ansichten, deren Flächen schon die Reiche sind */
const REALMS: Layer[] = ['reiche', 'provinzen', 'haeuser', 'handel'];
/** Farbstufen für Zahlen. Schiene Land durch, ließen sie sich nicht mehr ablesen. */
const SCALES: Layer[] = ['menschen', 'preise'];
export const takesGround = (l: Layer) => isStory(l) && !SCALES.includes(l);
export const takesBounds = (l: Layer) => isStory(l) && !REALMS.includes(l);

export function blend(l: Layer, w: Wish): Blend {
  // Je Zelle gibt es nur eine Flächenfarbe. Trägt sie schon das Gestein, kommen von den Reichen nur die Grenzen dazu.
  if (isTinted(l)) return { fill: l, ground: l as EarthLayer, tint: 1, bounds: w.over !== 'aus', names: w.over !== 'aus' };
  if (!isStory(l)) return { fill: w.over === 'aus' ? null : 'reiche', ground: l, tint: w.over === 'grenzen' ? 0 : 0.5, bounds: true, names: w.over !== 'aus' };
  const through = takesGround(l) && w.ground !== 'schlicht', bounds = takesBounds(l) && w.folk;
  return { fill: l, ground: through ? w.ground as EarthLayer : 'landschaft', tint: through ? 0.5 : 1, bounds: bounds || (through && REALMS.includes(l)), names: bounds && l !== 'voelker' && l !== 'wissen' };
}
