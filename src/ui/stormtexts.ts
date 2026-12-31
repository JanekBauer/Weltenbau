/** Wirbelstürme und Regenzeiten zum Lesen, dazu ihre Farben */
import type { Session } from '../app/session';
import type { Nature } from '../core/nature';
import { HURRICANE, buildStorms, type Storms } from '../core/storms';
import { R2D, smooth } from '../core/vec';
import { nf } from './dom';
import { mixStops } from './quaketexts';

const made = new WeakMap<Nature, { sea: number; Q: Storms }>();
export function stormsOf(s: Session): Storms | null {
  const N = s.nature, w = s.world;
  if (!N || !w || N.climate.rain.length !== w.cells) return null;
  let got = made.get(N);
  if (!got || got.sea !== w.sea) made.set(N, (got = { sea: w.sea, Q: buildStorms(s.sphere, w.f.height, w.sea, N.rivers.lake, N.climate, w.seed) }));
  return got.Q;
}
/** Stürme im Jahr an einem Ort */
export const HIT_STOPS: [number, string][] = [[0, '#e4e9e6'], [0.03, '#dfe6d2'], [0.15, '#f2dd8d'], [0.5, '#eea04c'], [1.2, '#cf4c37'], [2.5, '#7f1d4f']];
export const hitColor = (v: number) => mixStops(HIT_STOPS, v);
/** Farbe einer Bahn nach dem Wind in km/h */
export const windColor = (v: number) => (v < HURRICANE ? '#2f7fa6' : v < 178 ? '#c9821d' : v < 209 ? '#c23b22' : '#7a1650');
/** So viele Bahnen, wie in einem Jahr über die Welt ziehen */
export const yearOf = (Q: Storms) => Q.tracks.slice(0, Math.round(Q.yearly));

export function stormText(s: Session, c: number): string {
  const Q = stormsOf(s);
  if (!Q || Q.hits[c] < 0.02) return '';
  const hit = Q.hits[c], every = 1 / hit, north = s.sphere.pos[c * 3 + 1] > 0, wind = Math.round(Q.worst[c] / 10) * 10, tall = s.world.f.height[c] - s.world.sea, S = s.sphere, shore = tall > 0 && tall < 300 && [...S.nb.subarray(S.off[c], S.off[c + 1])].some((m) => s.world.f.height[m] <= s.world.sea);
  const often = hit > 1.5 ? `Im Schnitt ziehen hier etwa ${nf.format(Math.round(hit))} Wirbelstürme im Jahr durch` : hit > 0.7 ? 'Fast jedes Jahr zieht hier ein tropischer Wirbelsturm durch' : `Etwa alle ${nf.format(every < 10 ? Math.round(every) : Math.round(every / 5) * 5)} Jahre zieht hier ein tropischer Wirbelsturm durch`;
  return `${often}, meist zwischen ${north ? 'Juli und Oktober' : 'Januar und April'}. ${wind >= HURRICANE ? `Die stärksten wehen mit etwa ${nf.format(wind)} km/h.` : 'So weit vom warmen Meer sind sie schon geschwächt, bringen aber viel Regen.'}${shore && wind >= 150 ? ' Am schlimmsten ist die Flut: Der Sturm schiebt das Meer mehrere Meter hoch an die Küste.' : ''}`;
}

/** Sommerregen gegen Winterregen, 0 bis 1 */
export const WET_STOPS: [number, string][] = [[0.12, '#2f5fae'], [0.35, '#6fa3cf'], [0.5, '#7fbf95'], [0.68, '#e6c25c'], [0.92, '#d8662e']];
export const DRY = '#ece2cd';
/** Zur Wüste hin verblasst die Farbe */
export function wetColor(summer: number, rain: number): number {
  const a = mixStops(WET_STOPS, summer), b = parseInt(DRY.slice(1), 16), t = smooth(90, 330, rain), p = (k: number) => Math.round(((b >> k) & 255) + (((a >> k) & 255) - ((b >> k) & 255)) * t) << k;
  return p(16) | p(8) | p(0);
}
export function seasonText(s: Session, c: number): string {
  const k = s.nature?.climate;
  if (!k || !k.zone[c]) return '';
  const lat = Math.asin(s.sphere.pos[c * 3 + 1]) * R2D, a = Math.abs(lat), v = k.summer[c];
  if (k.rain[c] < 130) return 'Eine Regenzeit gibt es nicht. Manchmal fällt jahrelang nichts, und dann stürzt ein Gewitter alles auf einmal herab.';
  if (v > 0.72 && a < 35) return `Fast aller Regen fällt im Sommer. ${k.rain[c] > 900 ? 'Das Land heizt sich stärker auf als das Meer und zieht feuchte Luft an: Das ist der Monsun. Kommt er zu spät, verdorrt die Saat.' : 'Dann steht die Sonne hoch, und Gewitter ziehen auf. Den Rest des Jahres bleibt der Himmel klar.'}`;
  if (v < 0.36) return a < 50 ? 'Der Regen kommt im Winter, wenn Tiefs vom Meer hereinziehen. Im Sommer schiebt sich trockene Luft aus den Subtropen darüber. Getreide sät man deshalb im Herbst.' : 'Am meisten regnet es im Winter, wenn Stürme vom Meer hereinziehen.';
  if (v > 0.66) return `Der meiste Regen fällt im Sommer, oft als Gewitter. ${a < 35 ? 'Das Winterhalbjahr ist deutlich trockener.' : 'Im Winter liegt kalte, trockene Luft über dem Land.'}`;
  return '';
}
