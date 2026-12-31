/** Seen: woher das Becken stammt, wie salzig das Wasser ist und ob er zufriert */
import { LAPSE } from '../core/climate';
import type { Nature } from '../core/nature';
import type { Place } from '../core/places';
import type { Sphere } from '../core/sphere';
import { Cause, type World } from '../core/world';
import { nf } from './dom';

export const Basin = { Senke: 0, Gletscher: 1, Graben: 2, Vulkan: 3, Berge: 4, Restmeer: 5 } as const;
export const BASIN_NAMES = ['Senke im Tiefland', 'Gletschersee', 'Grabensee', 'See am Vulkan', 'Becken zwischen Bergen', 'Rest eines alten Meeres'];
export const BASIN_TEXTS = [
  'Das Land hat sich hier über lange Zeit gesenkt, und in der Mulde sammelt sich das Wasser. Solche Seen sind groß, aber flach, und schon wenige trockene Jahre verschieben ihr Ufer weit. Der Tschadsee ist so ein See.',
  'In der Eiszeit lag hier Gletschereis. Es hat das Becken ausgeschürft und davor einen Wall aus Geröll liegen lassen, der das Wasser staut. Die meisten Seen der Erde sind so entstanden, auch der Bodensee und die Großen Seen in Nordamerika.',
  'Hier reißt die Erdkruste auf, und ein langer Streifen Land sinkt ab. Grabenseen sind schmal, tief und sehr alt. Der Baikalsee ist rund 25 Mio. Jahre alt und über 1.600 m tief. In so alten Seen leben Fische, die es sonst nirgends gibt.',
  'Ein Vulkan hat das Becken geschaffen: Ein Lavastrom hat ein Tal versperrt, oder der Gipfel ist nach einem Ausbruch eingestürzt und mit Regen vollgelaufen. Der Crater Lake in Oregon ist so entstanden und fast 600 m tief.',
  'Gebirge schließen das Becken ein. Das Wasser steigt, bis es an der niedrigsten Stelle überläuft. Der Titicacasee liegt so zwischen den Ketten der Anden.',
  'Der Boden ist alter Meeresgrund. Als die Kontinente zusammenrückten, wurde ein Stück Ozean abgeschnitten. Auf der Erde sind das Kaspische Meer und der Aralsee solche Reste.'];

export interface Lake { basin: number; /** Salz in g je Liter */ salt: number; /** Monate mit Eis */ ice: number }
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
  return { basin, salt, ice };
}
export function lakeText(L: Lake): { facts: [string, string][]; text: string[] } {
  const facts: [string, string][] = [['Entstehung', BASIN_NAMES[L.basin]]], text = [BASIN_TEXTS[L.basin]];
  facts.push(['Wasser', L.salt ? `salzig, etwa ${nf.format(L.salt > 50 ? Math.round(L.salt / 10) * 10 : Math.round(L.salt))} g Salz je Liter` : 'süß']);
  if (L.salt > 100) text.push('Das Wasser ist um ein Mehrfaches salziger als das Meer. Man schwimmt darin, ohne unterzugehen, und am Ufer wachsen weiße Krusten. Fische überleben hier nicht, nur kleine Krebse und Algen, von denen Flamingos leben.');
  else if (L.salt > 35) text.push('Das Wasser ist salziger als das Meer. Am Ufer lässt sich Salz sammeln und verkaufen.');
  else if (L.salt) text.push('Das Wasser ist brackig, weniger salzig als das Meer. Zum Trinken und für Felder taugt es nicht, Fische gibt es trotzdem viele.');
  if (L.ice) facts.push(['Eis', L.ice >= 12 ? 'das ganze Jahr' : L.ice === 1 ? 'etwa ein Monat im Jahr' : `etwa ${L.ice} Monate im Jahr`]);
  if (L.ice > 2 && L.ice < 12) text.push('Im Winter trägt das Eis Schlitten und Wagen. Der See wird dann vom Hindernis zur Straße.');
  return { facts, text };
}
