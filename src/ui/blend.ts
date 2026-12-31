/**
 * Wie sich Land, Reiche, Völker und Glauben auf der Karte überlagern. Je nach Ansicht:
 * Zeigt die Karte das Land (Höhen, Klima und so weiter), legt „Darüber legen“ eine Karte der Völkerwelt als Grenzen oder Flächen darauf.
 * Zeigt sie Reiche, legt es Völker, Rassen oder Glauben als Streifen darauf, wo sie anders sind als die der Herrschenden.
 * Zeigt sie Völker oder Glauben, kommen auf Wunsch die Grenzen der Reiche dazu. „Untergrund“ bestimmt, welches Land durch die Farben scheint.
 */
import { isStory, isTinted, type EarthLayer, type Layer } from './layers';

export type Cover = 'reiche' | 'voelker' | 'rassen' | 'glaube';
export type Stripe = Exclude<Cover, 'reiche'>;
export type Ground = EarthLayer | 'schlicht';
/** Was gewählt ist. `full`: Flächen statt nur Grenzen. `folk`: Grenzen der Reiche auch über Völkern, Glauben und Ähnlichem */
export interface Wish { over: Cover | 'nichts'; full: boolean; stripes: Stripe | 'nichts'; folk: boolean; ground: Ground }
/** Jede Ansicht für sich */
export const PLAIN: Wish = { over: 'nichts', full: false, stripes: 'nichts', folk: false, ground: 'schlicht' };
/**
 * `fill` färbt die Flächen, `tint` sagt wie deckend: 1 verdeckt das Land, 0 lässt nur einen Saum an den Grenzen.
 * `bounds`: wessen Grenzen kräftig verlaufen, `names`: wessen Namen dazukommen, `stripes`: was als Streifen darüberliegt, `extra`: was die Farberklärung zusätzlich nennen muss
 */
export interface Blend { fill: Layer | null; ground: EarthLayer; tint: number; bounds: Cover | null; names: 'reiche' | 'voelker' | null; stripes: Stripe | null; extra: Stripe | null }

/** Ansichten, deren Flächen schon die Reiche sind */
const REALMS: Layer[] = ['reiche', 'provinzen', 'haeuser', 'handel'];
/** Farbstufen für Zahlen. Schiene Land durch, ließen sie sich nicht mehr ablesen. */
const SCALES: Layer[] = ['menschen', 'preise'];
export const takesGround = (l: Layer) => isStory(l) && !SCALES.includes(l);
export const takesStripes = (l: Layer) => REALMS.includes(l);
/** Gibt es Flächen ohne Reiche, über die ihre Grenzen gelegt werden können? */
export const takesBounds = (l: Layer, w: Wish) => (isStory(l) ? !REALMS.includes(l) : !isTinted(l) && w.full && w.over !== 'nichts' && w.over !== 'reiche');

export function blend(l: Layer, w: Wish): Blend {
  const over = w.over === 'nichts' ? null : w.over, names = over === 'reiche' || over === 'voelker' ? over : null, bounds = takesBounds(l, w) && w.folk;
  // Je Zelle gibt es nur eine Flächenfarbe. Trägt sie schon das Gestein, kommen nur Grenzen dazu.
  if (isTinted(l)) return { fill: l, ground: l as EarthLayer, tint: 1, bounds: over, names, stripes: null, extra: null };
  if (!isStory(l)) return { fill: over, ground: l, tint: w.full ? 0.5 : 0, bounds: bounds ? 'reiche' : over, names: names ?? (bounds ? 'reiche' : null), stripes: null, extra: over === 'reiche' ? null : over };
  const through = takesGround(l) && w.ground !== 'schlicht', stripes = takesStripes(l) && w.stripes !== 'nichts' ? w.stripes : null;
  return { fill: l, ground: through ? w.ground as EarthLayer : 'landschaft', tint: through ? 0.5 : 1, bounds: bounds || (through && REALMS.includes(l)) ? 'reiche' : null, names: bounds && l !== 'voelker' && l !== 'wissen' ? 'reiche' : null, stripes, extra: stripes };
}
