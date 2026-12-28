/**
 * Alte Ordnungen erstarren. Ämter werden erblich, der Adel zahlt weniger, das Umland murrt.
 * Vorbild sind Messungen an rund 300 echten Staaten: Ihr Risiko unterzugehen steigt etwa zwei Jahrhunderte lang und bleibt dann gleich.
 */
import { clamp } from '../vec';
import { played } from './me';
import { nameRef, rulerOf } from './persons';
import { phrase, type Teller } from './teller';
import type { Age, Realm } from './types';

/** Bei diesen Formen wechselt das Haus an der Spitze ohnehin ständig, das erneuert nichts. Plätze in `GOVS`. */
const CHOSEN = [1, 3, 5];
/** Wie erstarrt ein Reich ist, von 0 (jung oder frisch geordnet) bis 1. Es zählen Generationen: Bei langlebigen Rassen dauert es länger, bei Orks geht es schneller. */
export function rust(A: Age, r: Realm): number {
  if (played(A, r)) return 0;
  const pace = clamp(A.races[A.cultures[r.culture].race].life / 62, 0.5, 4) ** 0.6;
  return clamp(((A.year - (r.order?.year ?? r.founded)) / pace - 60) / 150, 0, 1);
}
/** Frisch gegründete Reiche halten zusammen: 1 im ersten Jahr, nach 80 Jahren ist der Schwung vorbei. Zählt nur bei der Verteidigung. */
export const dawn = (A: Age, r: Realm) => (r.founded < 2 ? 0 : clamp(1 - (A.year - r.founded) / 80, 0, 1));
/** Neue Häuser, neue Regierungsformen und große Reformen bringen frischen Wind. */
export function rustYear(A: Age, T: Teller, r: Realm) {
  const o = (r.order ??= { year: r.founded, house: r.ruler.house, gov: r.gov });
  if (o.gov !== r.gov || (o.house !== r.ruler.house && !CHOSEN.includes(r.gov))) { r.order = { year: A.year, house: r.ruler.house, gov: r.gov }; return; }
  o.house = r.ruler.house;
  const old = rust(A, r);
  if (old < 0.4 || r.cities < 3 || played(A, r)) return;
  // Reformen gelingen vor allem klugen Herrschern, die schon fest im Sattel sitzen
  if (A.year - r.ruler.since < 3 || T.r() > 0.016 * old * r.ruler.wise ** 2) return;
  const p = rulerOf(A, r), who = p ? nameRef(p) : r.ruler.name, years = A.year - o.year;
  r.order = { year: A.year, house: r.ruler.house, gov: r.gov };
  T.tell('reich', A.cities[r.capital].cell, 2, phrase(A, r.id, [
    `Seit ${years} Jahren hat sich in {r:${r.id}} nichts bewegt. ${who} nimmt den alten Familien die erblichen Ämter und ordnet das Reich neu.`,
    `${who} lässt in {r:${r.id}} alle Abgaben neu zählen. Der Adel tobt, aber die Städte atmen auf.`,
    `Die große Reform in {r:${r.id}}: ${who} schreibt die Gesetze neu, die ${years} Jahre lang niemand angerührt hat.`,
  ]), [r.id]);
}
