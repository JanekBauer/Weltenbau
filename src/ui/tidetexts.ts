/** Ebbe und Flut zum Lesen, dazu ihre Farben */
import type { Session } from '../app/session';
import { yearDays } from '../core/calendar';
import { Coast, coastsOf } from '../core/coasts';
import { SUN, cycle, moonsOf, neap, pull, spring, type Moon } from '../core/moons';
import { CALM, tidesOf } from '../core/tides';
import { nf } from './dom';

/** Tidenhub in m, ab dem eine Farbe gilt */
export const TIDE_STOPS: [number, string, string][] = [[0, '#d5e3e4', 'unter 0,5 m'], [0.5, '#a5cdd6', '0,5 bis 1 m'], [1, '#66acc4', '1 bis 2 m'], [2, '#3a7fb0', '2 bis 4 m'], [4, '#5a4a9c', '4 bis 8 m'], [8, '#a82e6b', 'ab 8 m']];
export const tideStep = (v: number) => TIDE_STOPS.filter(([m]) => v >= m).length - 1;
/** Auf der Karte gehen die Farben um jede Grenze herum weich ineinander über, sonst lägen Streifen quer über dem Ozean */
export function tideColor(v: number): number {
  const i = tideStep(v), up = TIDE_STOPS[i + 1], here = TIDE_STOPS[i], hex = (k: number) => parseInt(TIDE_STOPS[k][1].slice(1), 16), soft = (edge: number) => (v / edge - 1) / 0.3, a = up ? soft(up[0]) : -1, b = i ? soft(here[0]) : 1;
  const [k, t] = a > -1 ? [i, (1 + a) / 2] : b < 1 ? [i - 1, (1 + b) / 2] : [i, 0], from = hex(k), to = hex(Math.min(TIDE_STOPS.length - 1, k + 1)), mix = (s: number) => Math.round(((from >> s) & 255) + (((to >> s) & 255) - ((from >> s) & 255)) * t) << s;
  return mix(16) | mix(8) | mix(0);
}
export const yearOfWorld = (s: Session) => (s.world.calendar ? yearDays(s.world.calendar) : 365);
export function tideField(s: Session): Float32Array | null { const N = s.nature, w = s.world; return N && w && N.climate.rain.length === w.cells ? tidesOf(s.sphere, w, N) : null; }

/** 1,3 m oder 40 cm, so genau, wie man es wissen kann */
export const lift = (m: number) => (m < 0.95 ? `${nf.format(Math.max(5, Math.round((m * 100) / 5) * 5))} cm` : `${nf.format(m < 10 ? Math.round(m * 2) / 2 : Math.round(m))} m`);
const LIKE: [number, string][] = [[0, 'an vielen Inseln mitten im Ozean, etwa auf Hawaii'], [1, 'vor New York oder Tokio'], [2, 'an der deutschen Nordseeküste'], [4, 'in der Mündung des Humber in England'], [7, 'bei Saint-Malo in der Bretagne'], [12, 'in der Bucht von Fundy in Kanada, wo der Unterschied mit bis zu 16 m am größten ist']];
/** Der Rhythmus: Der Mond läuft weiter, während sich die Welt dreht, darum kommt die Flut jeden Tag später */
export function beat(moons: Moon[], year: number): string {
  const m = [...moons].sort((a, b) => pull(b) - pull(a))[0];
  if (!m || pull(m) < SUN) return 'Den Takt gibt die Sonne vor, darum kommt die Flut jeden Tag zur gleichen Zeit, mittags und um Mitternacht.';
  const late = (24 * 60) / (cycle(m, year) - 1);
  return `Den Takt gibt ${m.name} vor. Es gibt zweimal am Tag Flut, und jeden Tag kommt sie etwa ${late < 90 ? `${Math.round(late / 5) * 5} Minuten` : `${nf.format(Math.round(late / 6) / 10)} Stunden`} später.`;
}
/** Ebbe und Flut an einer Meereszelle oder vor einer Küste, leer fern vom Meer */
export function tideText(s: Session, c: number): string[] {
  const T = tideField(s), S = s.sphere, w = s.world, N = s.nature;
  if (!T || !N) return [];
  const land = w.f.height[c] > w.sea; let at = c;
  if (land) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (T[S.nb[q]] > T[at]) at = S.nb[q];
  const high = T[at], moons = moonsOf(w), year = yearOfWorld(s), all = spring(moons), base = high / all;
  if (!high) return [];
  if (base <= CALM * 1.01) return [`Ebbe und Flut merkt man hier kaum, das Wasser steigt nur um etwa ${lift(high)}. Dieses Meer ist zu klein für eine eigene Flut, und durch die Engen zum Ozean kommt wenig herein, so wie bei der Ostsee und dem Schwarzen Meer.`];
  const low = (high * neap(moons, year)) / all, deep = w.sea - w.f.height[at], like = LIKE.filter(([v]) => high >= v).pop()![1];
  const why = !land && deep > 1000 ? 'Auf dem tiefen Ozean ist die Flut ein flacher Berg von vielen tausend Kilometern Breite. Ein Schiff bemerkt ihn nicht.' : base > 3 ? 'Die Flutwelle kommt aus dem tiefen Ozean auf flachen Boden, wird langsamer und staut sich auf. Buchten verstärken das wie ein Trichter.' : base > 1.6 ? 'Auf dem flachen Schelf staut sich die Flutwelle etwas auf.' : land ? 'Der Meeresboden fällt hier bald ab, darum staut sich die Flutwelle kaum auf.' : 'Die Flutwelle hat unterwegs viel Kraft am flachen Boden verloren oder sich noch kaum aufgestaut.';
  const out = [`Bei Springflut liegen zwischen Ebbe und Flut etwa ${lift(high)}, bei Nippflut ${lift(low)}. ${high > 16.5 ? 'So viel gibt es nirgends auf der Erde.' : `So ähnlich ist es ${like}.`} ${why}`, beat(moons, year)];
  if (land) {
    const kind = coastsOf(S, w, N)[c], more = [kind === Coast.Trichter && high > 5 ? 'Bei Springflut läuft die Flut als Welle den Fluss hinauf, so wie im Severn in England und im Qiantang in China.' : '', high > 3 ? 'Schiffe laufen mit der Flut ein und mit der Ebbe aus. Wer den Zeitpunkt verpasst, sitzt im Hafen auf dem Grund.' : ''].filter(Boolean).join(' ');
    if (more) out.push(more);
  }
  return out;
}
