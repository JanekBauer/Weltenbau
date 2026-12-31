/** Tierwanderungen zum Lesen und Zeichnen */
import type { Session } from '../app/session';
import { Mover, findMigrations, stage, type Migration } from '../core/migrations';
import type { Nature } from '../core/nature';
import { dot } from '../core/vec';
import { nf } from './dom';

export const MOVERS: string[][] = [['Kraniche', 'Gänse', 'Störche'], ['Buckelwale', 'Grauwale'], ['Rentiere', 'Gnus und Zebras', 'Antilopen'], ['Lachse']];
export const MOVE_NAMES = ['Zugvögel', 'Wale', 'Herden', 'Lachse'];
export const MOVE_COLORS = ['#6b3fa0', '#174a86', '#9a4a12', '#c8324e'];
const WHY = [
  'Im hohen Norden und Süden ist der Sommer kurz, aber hell und voller Insekten, ideal für Küken. Vor dem Winter fliegen die Vögel dem Futter nach. Über Land nutzen sie warme Aufwinde und meiden das offene Meer. Den Weg finden sie nach Sonne, Sternen und dem Magnetfeld der Erde.',
  'Kaltes Wasser ist reich an Krill, dort fressen sich Wale im Sommer eine dicke Speckschicht an. Ihre Kälber bringen sie im warmen, flachen Wasser zur Welt und fressen monatelang fast nichts. Buckelwale schwimmen auf der Erde rund 8.000 km in eine Richtung.',
  'Hunderttausende Tiere folgen dem frischen Gras. Rentiere in Kanada legen im Jahr bis zu 1.350 km zurück, Gnus in der Serengeti etwa 650 km. Raubtiere und Jäger ziehen mit, und an Furten warten Krokodile.',
  'Lachse schlüpfen im Fluss, wachsen im Meer heran und kehren nach Jahren zum Laichen an ihren Geburtsort zurück, den sie am Geruch des Wassers erkennen. Viele sterben danach, und ihre Körper düngen den Wald. Bären warten an den Stromschnellen.'];
const made = new WeakMap<Nature, { sea: number; list: Migration[] }>();
export function migrationsOf(s: Session): Migration[] {
  const N = s.nature, w = s.world;
  if (!N || N.climate.rain.length !== w.cells) return [];
  let got = made.get(N);
  if (!got || got.sea !== w.sea) made.set(N, (got = { sea: w.sea, list: findMigrations(s.sphere, w, N) }));
  return got.list;
}
export const moverName = (m: Migration) => MOVERS[m.kind][m.who];
/** Was an diesem Ort vorbeikommt, je Tierart ein Absatz und am Ende eine Erklärung */
export function moveText(s: Session, c: number): string[] {
  const p = s.sphere.at(c), out: string[] = [], told = new Set<number>();
  for (const m of migrationsOf(s)) {
    let best = 0, near = Infinity;
    m.at.forEach((q, i) => { const d = Math.acos(Math.min(1, dot(p, q))) * 6371; if (d < near) { near = d; best = i; } });
    if (near > Math.max(m.kind === Mover.Vogel ? 280 : m.kind === Mover.Wal ? 240 : 130, s.sphere.spacingKm * 0.8)) continue;
    const at = best / (m.at.length - 1), who = moverName(m), far = `rund ${nf.format(Math.round(m.km / 50) * 50)} km`;
    out.push(m.kind === Mover.Lachs ? (at < 0.2 ? `Im Spätsommer sammeln sich hier ${who}, um den Fluss hinaufzuziehen, bis zu den Quellen sind es ${far}.` : at > 0.8 ? `Im Herbst laichen hier ${who}. Sie sind ${far} gegen den Strom geschwommen.` : `Im Herbst ziehen ${who} hier flussaufwärts, im Frühling treiben die Jungen zum Meer.`)
      : at < 0.15 ? `${m.kind === Mover.Vogel ? 'Hier brüten im Sommer' : m.kind === Mover.Wal ? 'Hier fressen sich im Sommer viele' : 'Hier weiden im Sommer'} ${who}${m.kind === Mover.Wal ? ' satt' : ''}. Den Winter verbringen sie ${far} entfernt.`
      : at > 0.85 ? `${m.kind === Mover.Wal ? 'Hier bekommen im Winter' : 'Hier überwintern'} ${who}${m.kind === Mover.Wal ? ' ihre Kälber' : ''}. Im Sommer sind sie ${far} entfernt.`
      : `Im Herbst und im Frühling ziehen hier ${who} durch, ${far} liegen zwischen ihren Sommer- und Wintergebieten.`);
    told.add(m.kind);
  }
  return out.length ? [out.join(' '), ...[...told].map((k) => WHY[k])] : [];
}
/** Punkt auf dem Weg, an dem die Tiere gerade sind. Ohne Jahreszeit stehen sie auf halber Strecke. */
export function whereNow(m: Migration, year: number | null): number { return (year === null ? 0.5 : stage(m, year)) * (m.at.length - 1); }

/** Kleine Zeichen der Tiere in einem Feld von −10 bis 10 */
export const MOVE_SIGNS = [
  'M-7 3Q-4.500 -1.500 -2 1.500Q.500 -1.500 3 3M0 -3Q2 -6.500 3.800 -4Q5.600 -6.500 7.500 -3M-8 -4Q-6.500 -6.500 -5.200 -4.800Q-3.800 -6.500 -2.500 -4',
  'M0 7C-1 3 -1 1 -.8 -1C-4 -1 -7.500 -2.500 -8 -6.500C-4.500 -6.500 -1.800 -5.500 0 -3C1.800 -5.500 4.500 -6.500 8 -6.500C7.500 -2.500 4 -1 .8 -1C1 1 1 3 0 7Z',
  'M-7 -1.500L-5.500 -3H2.500L4.200 -5.500L4 -8.500M4.200 -5.500L6.500 -8M4.200 -5.500L7.800 -3.800L6.800 -2.500L4.500 -2.600L3 1L3.200 7H2L1.200 1.800H-3.600L-4.600 7H-5.800L-5.800 1Z',
  'M-8 0C-5 -4.500 2 -4.500 4.500 0L8 -3.500V3.500L4.500 0C2 4.500 -5 4.500 -8 0ZM-5 -.6h.1'];
