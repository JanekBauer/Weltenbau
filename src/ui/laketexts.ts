/** Seen: woher das Becken stammt, wie salzig das Wasser ist und ob er zufriert */
import { LAPSE } from '../core/climate';
import type { Nature } from '../core/nature';
import type { Place } from '../core/places';
import type { Sphere } from '../core/sphere';
import { Cause, type World } from '../core/world';
import { nf } from './dom';
import { alike } from './places';

const like = (list: [number, string][], v: number, word: string) => { const t = alike(list, v, word); return t ? `, ${t}` : ''; };
export const Basin = { Senke: 0, Gletscher: 1, Graben: 2, Vulkan: 3, Berge: 4, Restmeer: 5 } as const;
export const BASIN_NAMES = ['Senke im Tiefland', 'Gletschersee', 'Grabensee', 'See am Vulkan', 'Becken zwischen Bergen', 'Rest eines alten Meeres'];
export const BASIN_TEXTS = [
  'Das Land hat sich hier über lange Zeit gesenkt, und in der Mulde sammelt sich das Wasser. Solche Seen sind groß, aber flach, und schon wenige trockene Jahre verschieben ihr Ufer weit. Der Tschadsee ist so ein See.',
  'In der Eiszeit lag hier Gletschereis. Es hat das Becken ausgeschürft und davor einen Wall aus Geröll liegen lassen, der das Wasser staut. Die meisten Seen der Erde sind so entstanden, auch der Bodensee und die Großen Seen in Nordamerika.',
  'Hier reißt die Erdkruste auf, und ein langer Streifen Land sinkt ab. Grabenseen sind schmal, tief und sehr alt. Der Baikalsee ist rund 25 Mio. Jahre alt und über 1.600 m tief. In so alten Seen leben Fische, die es sonst nirgends gibt.',
  'Ein Vulkan hat das Becken geschaffen: Ein Lavastrom hat ein Tal versperrt, oder der Gipfel ist nach einem Ausbruch eingestürzt und mit Regen vollgelaufen. Der Crater Lake in Oregon ist so entstanden und fast 600 m tief.',
  'Gebirge schließen das Becken ein. Das Wasser steigt, bis es an der niedrigsten Stelle überläuft. Der Titicacasee liegt so zwischen den Ketten der Anden.',
  'Der Boden ist alter Meeresgrund. Als die Kontinente zusammenrückten, wurde ein Stück Ozean abgeschnitten. Auf der Erde sind das Kaspische Meer und der Aralsee solche Reste.'];

/** Mittlere Tiefe je Beckenart gegen den Durchschnitt aller Seen: Gräben und Krater sind viel tiefer, Senken im Flachland flacher */
const DEEP = [0.35, 1.8, 11, 6, 2.5, 3];
export interface Lake { /** Tiefste Stelle in m */ deep: number; /** Mittlere Tiefe in m */ mean: number; /** Höhe des Wasserspiegels in m */ level: number; /** Wasser in km³ */ volume: number; basin: number; /** Salz in g je Liter */ salt: number; /** Monate mit Eis */ ice: number }
export function lakeOf(S: Sphere, w: Pick<World, 'f' | 'sea'>, N: Nature, p: Place): Lake {
  const { cause, crust, height } = w.f, k = N.climate, c = p.cell, pool = N.rivers.pool[c] > 0, near = [...S.nb.subarray(S.off[c], S.off[c + 1])];
  const share = (f: (x: number) => boolean) => p.cells.filter(f).length / p.cells.length, up = Math.max(0, height[c] - w.sea), mean = k.sea[c] - LAPSE * up, cold = mean - k.swing[c], tall = Math.max(...near.map((m) => height[m])) - height[c];
  const rift = (x: number) => cause[x] === Cause.Riss || cause[x] === Cause.Graben;
  const basin = !pool ? (share((x) => crust[x] === 0) > 0.5 ? Basin.Restmeer : share(rift) > 0.4 ? Basin.Graben : Basin.Senke)
    : rift(c) ? Basin.Graben : N.land.volcano[c] || cause[c] === Cause.Hotspot ? Basin.Vulkan : cold < 0 && mean < 10 ? Basin.Gletscher : tall > 900 || up > 1500 ? Basin.Berge : Basin.Senke;
  const shut = p.cells.some((x) => N.rivers.lake[x] >= 2), rain = p.cells.reduce((a, x) => a + k.rain[x], 0) / p.cells.length;
  // Je trockener und kleiner, desto stärker wird das Salz eingedickt. Das Meer hat 35 g, das Kaspische Meer 12 g, das Tote Meer 340 g je Liter.
  const salt = shut ? Math.max(5, Math.min(340, (340 * Math.exp(-(rain + Math.max(0, 12 - mean) * 45) / 260)) / (1 + p.area / 250000))) : 0;
  // Das Eis hält, solange es im Monatsmittel unter etwa −2 °C bleibt. Die Temperatur schwingt übers Jahr wie eine Welle.
  const frost = (mean + 2) / Math.max(0.1, k.swing[c]), ice = frost >= 1 ? 0 : frost <= -1 ? 12 : Math.max(1, Math.round((Math.acos(frost) / Math.PI) * 12));
  // Cael und andere 2017: Das Volumen eines Sees wächst mit der Fläche hoch 1,2. Wie tief er wirklich ist, hängt vor allem an der Art des Beckens.
  const under = p.cells.map((x) => Math.max(0, w.sea - height[x])), dice = 0.7 + 0.7 * ((c * 0.7548777) % 1), flat = pool || Math.max(...under) < 1, mean_ = flat ? 0.235 * (p.area * 1e6) ** 0.204 * DEEP[basin] * dice * (shut ? 0.6 : 1) : under.reduce((a, b) => a + b, 0) / under.length;
  return { basin, salt, ice, deep: flat ? mean_ * 2.5 : Math.max(...under), mean: mean_, level: pool ? up : 0, volume: (p.area * mean_) / 1000 };
}
const DEPTHS: [number, string][] = [[11, 'der Tschadsee'], [84, 'der Victoriasee'], [251, 'der Bodensee'], [310, 'der Genfer See'], [594, 'der Crater Lake in Oregon'], [706, 'der Malawisee'], [1025, 'das Kaspische Meer'], [1470, 'der Tanganjikasee'], [1642, 'der Baikalsee']];
const WATERS: [number, string][] = [[48, 'der Bodensee'], [89, 'der Genfer See'], [840, 'der Ladogasee'], [2750, 'der Victoriasee'], [4900, 'der Michigansee'], [12000, 'der Obere See in Nordamerika'], [23600, 'der Baikalsee'], [78000, 'das Kaspische Meer']];
export function lakeText(L: Lake): { facts: [string, string][]; text: string[] } {
  const facts: [string, string][] = [], few = (v: number) => nf.format(+v.toPrecision(2)), text = [BASIN_TEXTS[L.basin]];
  facts.push(['Wasser', L.salt ? `Salzwasser, etwa ${nf.format(L.salt > 50 ? Math.round(L.salt / 10) * 10 : Math.round(L.salt))} g Salz je Liter` : 'Süßwasser']);
  facts.push(['Tiefste Stelle', `${few(L.deep)} m${like(DEPTHS, L.deep, 'tief')}`], ['Mittlere Tiefe', `${few(L.mean)} m`], ['Wasserspiegel', L.level > 5 ? `${few(L.level)} m über dem Meer` : 'auf Höhe des Meeres'], ['Wassermenge', `${few(L.volume)} km³${like(WATERS, L.volume, 'viel')}`], ['Entstehung', BASIN_NAMES[L.basin]]);
  if (L.salt > 100) text.push('Das Wasser ist um ein Mehrfaches salziger als das Meer. Man schwimmt darin, ohne unterzugehen, und am Ufer wachsen weiße Krusten. Fische überleben hier nicht, nur kleine Krebse und Algen, von denen Flamingos leben.');
  else if (L.salt > 35) text.push('Das Wasser ist salziger als das Meer. Am Ufer lässt sich Salz sammeln und verkaufen.');
  else if (L.salt) text.push('Das Wasser ist brackig, weniger salzig als das Meer. Zum Trinken und für Felder taugt es nicht, Fische gibt es trotzdem viele.');
  if (L.deep > 1700) text.push('So tief ist auf der Erde kein See, der Baikalsee ist mit 1.642 m der tiefste. Mit dem Werkzeug „Heben“ im Bereich „Gelände“ kannst du seinen Boden flacher machen.');
  if (L.ice) facts.push(['Eis', L.ice >= 12 ? 'das ganze Jahr' : L.ice === 1 ? 'etwa ein Monat im Jahr' : `etwa ${L.ice} Monate im Jahr`]);
  if (L.ice > 2 && L.ice < 12) text.push('Im Winter trägt das Eis Schlitten und Wagen. Der See wird dann vom Hindernis zur Straße.');
  return { facts, text };
}
