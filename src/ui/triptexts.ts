/** Reisetagebuch und Proviant: was man unterwegs sieht und wofür man vorsorgen muss. Rein aus dem gefundenen Weg gelesen. */
import type { Ground } from '../core/history/ground';
import type { Journey } from '../core/history/travel';
import { BIOME_NAMES, Biome } from '../core/land';
import { nf } from './dom';
import { alike } from './places';

const SCENES: Partial<Record<number, string>> = {
  [Biome.Regenwald]: 'Regenwald. Unter den Kronen ist es dämmrig, und alles ist feucht, auch das Brot.',
  [Biome.Trockenwald]: 'Trockenwald. In der heißen Zeit stehen die Bäume kahl, und der Staub liegt hoch auf dem Weg.',
  [Biome.Savanne]: 'Savanne. Hohes Gras, einzelne Bäume und Herden, die man schon von Weitem sieht.',
  [Biome.Wueste]: 'Wüste. Gewandert wird früh am Morgen und in der Nacht, mittags liegen alle im Schatten.',
  [Biome.Steppe]: 'Steppe. Der Wind hört nicht auf, und am Horizont ändert sich tagelang nichts.',
  [Biome.Hartlaub]: 'Hartlaubwald. Es riecht nach Harz und Kräutern, und Wasser führt nur jeder zweite Bach.',
  [Biome.Laubwald]: 'Laubwald. Weiche Wege, Pilze am Rand und viele kleine Bäche.',
  [Biome.Mischwald]: 'Mischwald. Eichen und Fichten wechseln sich ab, und abends findet sich leicht Holz fürs Feuer.',
  [Biome.Nadelwald]: 'Nadelwald. Still, dunkel und weit. Dörfer sind selten, Mücken nicht.',
  [Biome.Tundra]: 'Tundra. Kein Baum, kein Schutz vor dem Wind und im Sommer überall Wasser im Boden.',
  [Biome.Eis]: 'Eis. Brennholz muss man mitbringen, und bei Nebel bleibt man besser stehen.',
  [Biome.Fels]: 'Hochgebirge. Die Luft wird dünn, und über den Pass kommt man nur bei gutem Wetter.',
  [Biome.Sumpf]: 'Sumpf. Man kommt langsam voran und verlässt sich besser auf jemanden, der die festen Stellen kennt.',
  [Biome.Grasland]: 'Grasland. Gute Weiden für die Tiere und weite Sicht in alle Richtungen.',
};
const SEA = 'Auf See. Nachts zeigen die Sterne den Weg, und das Wasser in den Fässern wird rationiert.';

export interface Leg { from: number; to: number; kind: number; text: string; /** Namen aus der Natur, die hier zum ersten Mal auftauchen */ seen: number[] }
/** Abschnitte gleicher Landschaft. Kurze Stücke gehen im längeren Nachbarn auf. `named`: benannte Orte einer Zelle. */
export function diary(G: Pick<Ground, 'wet' | 'biome'>, j: Pick<Journey, 'cells' | 'when'>, named: (cell: number) => number[] = () => []): Leg[] {
  const kindOf = (c: number) => (G.wet[c] ? Biome.Meer : G.biome[c]), runs: { kind: number; from: number; to: number; cells: number[] }[] = [], total = j.when.at(-1) ?? 0, least = Math.max(0.5, total / 30);
  j.cells.forEach((c, i) => { const k = kindOf(c), last = runs.at(-1), end = i + 1 < j.when.length ? (j.when[i] + j.when[i + 1]) / 2 : j.when[i]; if (last?.kind === k) { last.to = end; last.cells.push(c); } else runs.push({ kind: k, from: last?.to ?? 0, to: end, cells: [c] }); });
  for (;;) {
    let i = -1;
    runs.forEach((r, k) => { if (r.to - r.from < least && (i < 0 || r.to - r.from < runs[i].to - runs[i].from)) i = k; });
    if (i < 0 || runs.length < 2) break;
    const a = runs[i - 1], b = runs[i + 1], home = !b || (a && a.to - a.from >= b.to - b.from) ? a : b, r = runs[i];
    home.from = Math.min(home.from, r.from); home.to = Math.max(home.to, r.to); home.cells = home === a ? [...a.cells, ...r.cells] : [...r.cells, ...b.cells];
    runs.splice(i, 1);
    const at = runs.indexOf(home); if (runs[at + 1]?.kind === home.kind) { home.to = runs[at + 1].to; home.cells.push(...runs[at + 1].cells); runs.splice(at + 1, 1); } if (at > 0 && runs[at - 1].kind === home.kind) { runs[at - 1].to = home.to; runs[at - 1].cells.push(...home.cells); runs.splice(at, 1); }
  }
  const met = new Set<number>(), told = new Set<number>();
  return runs.map((r) => { const seen: number[] = []; for (const c of r.cells) for (const id of named(c)) if (!met.has(id)) { met.add(id); seen.push(id); } const again = told.has(r.kind); told.add(r.kind); return { from: r.from, to: r.to, kind: r.kind, text: again ? (r.kind === Biome.Meer ? 'Wieder auf See.' : `Wieder ${BIOME_NAMES[r.kind]}.`) : r.kind === Biome.Meer ? SEA : SCENES[r.kind] ?? 'Offenes Land.', seen }; });
}
export const span = (a: number, b: number) => { const x = Math.floor(a) + 1, y = Math.max(x, Math.ceil(b)); return x === y ? `Tag ${x}` : `Tag ${x} bis ${y}`; };

/** Längste Strecke ohne Stadt, in der Vorrat gekauft werden kann */
export function supplies(j: Pick<Journey, 'stops' | 'days'>): string {
  const at = j.stops.filter((x) => x.city !== undefined || x.what === 'start' || x.what === 'ziel').map((x) => x.day);
  let gap = 0, from = 0;
  for (let i = 1; i < at.length; i++) if (at[i] - at[i - 1] > gap) { gap = at[i] - at[i - 1]; from = at[i - 1]; }
  const n = Math.max(1, Math.ceil(gap));
  return n < 3 ? 'Spätestens alle zwei Tage kommt eine Stadt. Ein kleiner Beutel Proviant genügt.' : `Ab Tag ${Math.floor(from) + 1} kommt ${n} Tage lang keine Stadt. Jeder braucht dafür etwa ${nf.format(n)} kg Essen${n > 25 ? '. Das trägt niemand allein, also braucht es Lasttiere oder ein Schiff' : ''}.`;
}
const TRIPS: [number, string][] = [[540, 'die Via Appia von Rom nach Brindisi'], [780, 'der Jakobsweg von den Pyrenäen nach Santiago'], [1900, 'der alte Pilgerweg von Canterbury nach Rom'], [6400, 'die Seidenstraße von Xi’an zum Mittelmeer'], [24000, 'Marco Polos ganze Reise, für die er 24 Jahre brauchte']];
export const tripLike = (km: number) => (km < 200 ? '' : alike(TRIPS, km, 'lang'));
