/** Namen für die Orte aus places.ts. Sie hängen nur vom Startwert der Welt, vom Ort und von den ersten Völkern ab, nie von den Würfeln der Geschichte. */
import { landName, riverName, wildName, type Speech } from './history/peoples';
import { NO_FOLK, type Age } from './history/types';
import { PlaceKind, isWater, type Named, type Place, type Places } from './places';
import { mulberry32, type Rand } from './random';
import { RADIUS_KM, type Sphere } from './sphere';
import { dot } from './vec';

export interface PlaceNames {
  /** Name je Ort. Fehlt er, hat ihn noch niemand benannt. */
  names: Map<number, string>;
  /** Volk, aus dessen Sprache der Name stammt */
  from: Map<number, number>;
  /** Selbst vergebene Namen */
  own: Map<number, Named>;
}
/** Meer und Ozean, Insel und Kontinent gehen ineinander über, wenn sich das Land ändert. */
const family = (kind: number) => (kind === PlaceKind.Ozean ? PlaceKind.Meer : kind === PlaceKind.Kontinent ? PlaceKind.Insel : kind);
/** Ordnet jeden selbst vergebenen Namen dem Ort zu, der die Stelle enthält, sonst dem nächsten derselben Art in der Nähe. */
export function ownNames(P: Places, S: Sphere, named: Named[] = []): Map<number, Named> {
  const out = new Map<number, Named>();
  for (const x of named) {
    const fits = (p: Place) => family(p.kind) === family(x.kind) && !out.has(p.id), here = P.of(S.locate(...x.at)).find(fits);
    let best = here, near = Math.cos(500 / RADIUS_KM);
    if (!best) for (const p of P.list) if (fits(p)) { const d = dot(S.at(p.cell), x.at); if (d > near) { near = d; best = p; } }
    if (best) out.set(best.id, x);
  }
  return out;
}

const pick = <T>(r: Rand, a: readonly T[]): T => a[Math.floor(r() * a.length)];
/** Hängt ein deutsches Wort an, ohne dass drei gleiche Buchstaben zusammenstoßen */
const join = (a: string, b: string) => (a + b).replace(/(.)\1\1+/g, '$1$1');
function compose(r: Rand, s: Speech, p: Place): string {
  const cold = Math.abs(p.at[1]) > 0.93, w = () => wildName(r, s), short = () => w().replace(/([nlrsm])[rl]$/, '$1').replace(/l([aeiou])l$/, 'l$1n');
  switch (p.kind) {
    case PlaceKind.Kontinent: return landName(r, s);
    case PlaceKind.Insel: return r() < 0.6 ? w() : landName(r, s);
    case PlaceKind.Ozean: return join(w(), cold ? 'eismeer' : pick(r, ['ischer Ozean', 'ozean']));
    case PlaceKind.Meer: return join(w(), cold ? 'eismeer' : pick(r, ['meer', 'meer', 'ische See']));
    case PlaceKind.See: return join(w(), 'see');
    case PlaceKind.Fluss: return riverName(r, s);
    case PlaceKind.Gebirge: return join(w(), pick(r, ['gebirge', 'gebirge', 'berge', 'höhen']));
    case PlaceKind.Wueste: return r() < 0.5 ? `Wüste ${w()}` : join(w(), 'wüste');
    case PlaceKind.Wald: return join(w(), pick(r, ['wald', 'wald', 'forst']));
    case PlaceKind.Sumpf: return join(w(), pick(r, ['moor', 'sümpfe', 'bruch']));
    case PlaceKind.Halbinsel: return w();
    case PlaceKind.Bucht: return p.area > 400000 || r() < 0.5 ? `Golf von ${w()}` : join(w(), 'bucht');
    case PlaceKind.Meerenge: return r() < 0.7 ? `Straße von ${w()}` : join(w(), 'sund');
    case PlaceKind.Landenge: return `Landenge von ${w()}`;
    case PlaceKind.Hochebene: return r() < 0.5 ? `Hochland von ${w()}` : join(w(), pick(r, ['hochebene', 'platte']));
    case PlaceKind.Tiefebene: return r() < 0.4 ? `Tiefland von ${w()}` : join(w(), pick(r, ['ebene', 'niederung']));
    case PlaceKind.Inselgruppe: return `${w()}-Inseln`;
    case PlaceKind.Gipfel: return join(short(), pick(r, ['spitze', 'horn', 'kogel', 'stein', 'zahn', 'haupt']));
    case PlaceKind.Pass: return join(short(), pick(r, ['pass', 'pass', 'joch', 'sattel']));
    case PlaceKind.Eis: return join(w(), pick(r, ['eis', 'eis', 'gletscher', 'firn']));
    case PlaceKind.Grasland: return join(w(), pick(r, ['weite', 'weiden', 'heide', 'grasland']));
    case PlaceKind.Tundra: return join(w(), pick(r, ['tundra', 'tundra', 'öde', 'kahlland']));
    case PlaceKind.Riff: return join(w(), p.width ? 'atoll' : pick(r, ['riff', 'riff', 'bänke']));
    default: return r() < 0.5 ? w() : join(w(), 'berg');
  }
}
/** Wer stolpert, sucht einen anderen Namen */
const CLUMSY = /[bcdfghjklmnpqrstvwxz]{5,}|hh|kg[lr]/i;
/** Volk, das jeder Zelle am nächsten wohnt */
export function nearestFolk(S: Sphere, A: Age): Uint8Array {
  const out = Uint8Array.from(A.folk), line: number[] = [];
  for (let c = 0; c < S.n; c++) if (out[c] !== NO_FOLK) line.push(c);
  for (let i = 0; i < line.length; i++) for (let q = S.off[line[i]]; q < S.off[line[i] + 1]; q++) if (out[S.nb[q]] === NO_FOLK) { out[S.nb[q]] = out[line[i]]; line.push(S.nb[q]); }
  return out;
}
/** `first`: der früheste Stand mit Völkern. Wer zuerst da war, gab den Bergen und Flüssen ihre Namen, spätere Völker haben sie übernommen. */
export function namePlaces(P: Places, S: Sphere, seed: number, first?: Age, named?: Named[]): PlaceNames {
  const own = ownNames(P, S, named), names = new Map<number, string>(), from = new Map<number, number>(), taken = new Set<string>();
  for (const [id, x] of own) if (x.name) { names.set(id, x.name); taken.add(x.name); }
  if (!first?.cultures.length) return { names, from, own };
  const folk = nearestFolk(S, first);
  for (const p of P.list) {
    if (names.has(p.id)) continue;
    const k = first.cultures[folk[p.kind === PlaceKind.Fluss ? p.cells[p.cells.length >> 1] : p.cell]];
    if (!k) continue;
    const r = mulberry32((seed ^ Math.imul(p.id + 1, 0x9e3779b1)) | 0);
    let name = '';
    for (let i = 0; i < 12; i++) { name = compose(r, k.speech, p); if (!taken.has(name) && !CLUMSY.test(name) && name.length <= (isWater(p.kind) ? 22 : 24)) break; }
    // Für die vielen kurzen Flüsse reichen die kurzen Namen nicht
    for (let i = 0; i < 12 && taken.has(name) && p.kind === PlaceKind.Fluss; i++) name = join(wildName(r, k.speech), pick(r, ['bach', 'ach', 'au', 'fluss']));
    taken.add(name); names.set(p.id, name); from.set(p.id, k.id);
  }
  return { names, from, own };
}
