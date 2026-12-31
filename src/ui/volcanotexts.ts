/** Vulkane zum Lesen: Bauart, Ausbrüche, Gefahr und Vergleich mit der Erde. Fakten nach USGS und Smithsonian. */
import type { Session } from '../app/session';
import type { Happening } from '../core/history/types';
import { PlaceKind, type Place, type Places } from '../core/places';
import { dot } from '../core/vec';
import { Cone, Volcano, coneDice, coneOf } from '../core/volcanoes';
import { Cause } from '../core/world';

export const CONE_WORDS = ['Schildvulkan', 'Schichtvulkan', 'Caldera'];
const LOOK = [
  'Seine Lava ist heiß und dünn wie Sirup. Sie fließt weit, bevor sie erstarrt, und so wird der Berg breit und flach wie ein Schild, der am Boden liegt.',
  'Seine Lava ist zäh und voller Gas und Wasserdampf. Das Wasser dafür bringt der abtauchende Meeresboden mit. Schichten aus Asche und erstarrter Lava türmen sich zu einem steilen Kegel auf.',
  'Bei einem gewaltigen Ausbruch leerte sich die Kammer unter dem Berg, und der Gipfel stürzte ein. Zurück blieb ein Kessel, in dem sich Regen zu einem See sammelt.',
];
const LIKE = [['der Mauna Loa auf Hawaii', 'der Kilauea auf Hawaii', 'der Piton de la Fournaise auf Réunion'], ['der Fuji in Japan', 'der Vesuv in Italien', 'der Cotopaxi in Ecuador', 'der Mount Rainier in Nordamerika'], ['der Crater Lake in Nordamerika', 'der Tambora in Indonesien', 'Santorin in Griechenland']];
const REST = [[2, 5, 10, 20, 50], [50, 100, 200, 400, 800], [5000, 10000, 20000, 40000]];
const about = (n: number) => n.toLocaleString('de-DE');
/** Meist so viele Jahre Ruhe zwischen zwei Ausbrüchen, bei Calderen zwischen den ganz großen */
export const restOf = (cone: number, c: number) => REST[cone][Math.floor(((coneDice(c) * 31.3) % 1) * REST[cone].length)];
export const likeOf = (cone: number, c: number) => LIKE[cone][Math.floor(((coneDice(c) * 53.9) % 1) * LIKE[cone].length)];

/** Ausbrüche aus der Chronik, der jüngste zuerst */
export function eruptions(s: Session, cell: number): Happening[] {
  const S = s.sphere, near = new Set([cell, ...S.nb.subarray(S.off[cell], S.off[cell + 1])]), year = s.age?.year ?? -1;
  return (s.story?.log ?? []).filter((e) => e.kind === 'not' && e.year <= year && near.has(e.cell) && /^(Der|Ein) Vulkan .*bricht aus/.test(e.text)).reverse();
}

export function volcanoText(s: Session, P: Places, p: Place): { kind: string; facts: [string, string][]; text: string[]; next?: Place } {
  const c = p.cell, w = s.world, f = w.f, N = s.nature!, S = s.sphere, live = N.land.volcano[c] === Volcano.Aktiv, cone = coneOf(f, c), rest = restOf(cone, c), text = [LOOK[cone]], tall = f.height[c] - w.sea;
  const facts: [string, string][] = [];
  if (live) {
    facts.push([cone === Cone.Caldera ? 'Große Ausbrüche' : 'Bricht aus', `etwa alle ${about(rest)} Jahre`]);
    text.push(cone === Cone.Schild ? 'Ausbrüche sind häufig, aber selten tödlich: Den meisten Lavaströmen kann man zu Fuß ausweichen. Häuser, Wald und Felder auf ihrem Weg verbrennen jedoch.'
      : cone === Cone.Schicht ? 'Nach langer Ruhe kann er plötzlich ausbrechen. Am gefährlichsten sind Glutwolken aus Gas und Asche: Sie rasen mit über 80 km/h den Hang hinab und sind 200 bis 700 °C heiß.'
      : 'Meist dampft und bebt es hier nur. Ein ganz großer Ausbruch ist sehr selten, würde aber die Ernten vieler Länder treffen. Auf der Erde gab es in den letzten 11.700 Jahren mindestens zehn davon.');
    // Bleibt am Gipfel Schnee liegen, drohen Schlammströme
    const a = N.climate, cold = a.sea[c] + a.swing[c] - 0.006 * (tall + 1300) < 4, wet = a.rain[c] > 1500;
    if (cone !== Cone.Schild && (cold || wet)) text.push(`${cold ? 'Schmilzt bei einem Ausbruch der Schnee am Gipfel' : 'Fällt starker Regen auf frische Asche'}, wälzen sich Schlammströme durch die Täler. Sie sind dick wie nasser Beton und erreichen auch Orte, die weit vom Berg liegen.`);
  } else text.push(cone === Cone.Caldera ? 'Die Kammer in der Tiefe ist erkaltet. Der runde Kessel bleibt noch lange im Gelände zu sehen.' : 'Der Nachschub aus der Tiefe ist versiegt. Regen und Frost tragen den Berg ab, zuerst die weiche Asche. Am längsten hält der harte Kern im Schlot.');
  text.push(`Ein Beispiel von der Erde ist ${likeOf(cone, c)}.`);
  // Hotspots hinterlassen eine Kette, Bögen eine Reihe entlang des Grabens
  const at = S.at(c), hot = f.cause[c] === Cause.Hotspot; let next: Place | undefined, best = Math.cos((hot ? 1500 : 700) / 6371);
  for (const q of P.list) if (q.kind === PlaceKind.Vulkan && q !== p && (f.cause[q.cell] === Cause.Hotspot) === hot) { const d = dot(at, S.at(q.cell)); if (d > best) { best = d; next = q; } }
  return { kind: CONE_WORDS[cone], facts, text, next };
}
