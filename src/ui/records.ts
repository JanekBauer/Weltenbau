/** Rekorde der ganzen bekannten Geschichte und was Zeitalter mit der Erde gemeinsam haben. Nur gelesen, nichts wirkt auf die Simulation. */
import type { EpochKind } from '../core/history/epochs';
import type { Annals } from '../core/history/annals';
import { nameRef } from '../core/history/persons';
import { alive, type Age, type Story } from '../core/history/types';
import { short } from './chart';
import { likeOnEarth } from './citytexts';
import { nf } from './dom';
import { pointsOf } from './storytext';

export interface Best { title: string; /** mit Platzhaltern wie in der Chronik */ text: string }
const top = <T>(list: T[], v: (x: T) => number): T | undefined => list.reduce<T | undefined>((a, b) => (a === undefined || v(b) > v(a) ? b : a), undefined);

export function records(S: Pick<Story, 'frames' | 'series'>, A: Age, N: Annals): Best[] {
  const out: Best[] = [], add = (title: string, text: string) => out.push({ title, text }), year = A.year;
  const reigns = A.realms.flatMap((r) => N.reigns(r.id)), reign = top(reigns, (x) => (x.to ?? year) - x.from);
  if (reign && (reign.to ?? year) - reign.from > 20) add('Längste Herrschaft', `${nameRef(reign.p)} ${reign.to === undefined ? 'herrscht seit' : 'herrschte'} ${(reign.to ?? year) - reign.from} Jahre${reign.to === undefined ? 'n' : ''} über {r:${reign.realm}}, ${reign.to === undefined ? 'bis heute' : `von ${reign.from} bis ${reign.to}`}.`);
  const old = top(A.realms, (r) => (r.gone ?? year) - r.founded);
  if (old && (old.gone ?? year) - old.founded > 30) add('Ältestes Reich', `{r:${old.id}} ${alive(old) ? 'besteht seit' : 'bestand'} ${nf.format((old.gone ?? year) - old.founded)} Jahre${alive(old) ? 'n' : `, von ${old.founded} bis ${old.gone}`}.`);
  const crowd = top(A.realms.map((r) => ({ r, p: top(pointsOf(S.series, `r${r.id}.leute`, A), (x) => x[1]) })), (x) => x.p?.[1] ?? 0);
  if (crowd?.p?.[1]) add('Größtes Reich aller Zeiten', `In {r:${crowd.r.id}} lebten im Jahr ${crowd.p[0]} ${short(crowd.p[1])} Menschen.`);
  const town = top([...S.frames.filter((f) => f.year < year), A].flatMap((f) => { const c = top(f.cities.filter(alive), (x) => x.pop); return c ? [{ id: c.id, pop: c.pop, year: f.year }] : []; }), (x) => x.pop);
  if (town) add('Größte Stadt aller Zeiten', `{c:${town.id}} hatte im Jahr ${town.year} ${short(Math.round(town.pop))} Einwohner. ${likeOnEarth(town.pop)}`);
  const prize = top(A.cities, (c) => c.under.length);
  if (prize && prize.under.length > 3) add('Am meisten umkämpft', `{c:${prize.id}} hat ${prize.under.length - 1}-mal den Herrn gewechselt.`);
  const long = top(A.wars, (w) => (w.end ?? year) - w.start), blood = top(A.wars, (w) => w.dead);
  if (long && (long.end ?? year) - long.start > 3) add('Längster Krieg', `{r:${long.sides[0][0]}} und {r:${long.sides[1][0]}} ${long.end === undefined ? 'kämpfen seit' : 'kämpften'} ${(long.end ?? year) - long.start} Jahre${long.end === undefined ? 'n' : ''} gegeneinander, ab dem Jahr ${long.start}.`);
  if (blood && blood.dead > 1000) add('Blutigster Krieg', `Im Krieg zwischen {r:${blood.sides[0][0]}} und {r:${blood.sides[1][0]}} ab dem Jahr ${blood.start} starben ${short(blood.dead)} Menschen.`);
  const kin = top((A.houses ?? []).map((x) => ({ id: x.id, n: N.thronesOf(x.id).length })), (x) => x.n);
  if (kin && kin.n > 2) add('Mächtigstes Haus', `Aus dem Haus {h:${kin.id}} kamen ${kin.n} Herrscher.`);
  const kids = top([...N.all.values()], (p) => N.kidsOf(p).length), n = kids ? N.kidsOf(kids).length : 0;
  if (kids && n > 5) add('Die meisten Kinder', `${nameRef(kids)} hatte ${n} Kinder, von denen man weiß.`);
  return out;
}

/** Ähnliche Zeiten auf der Erde */
export const EPOCH_EARTH: Record<EpochKind, string> = {
  aufbruch: 'Auf der Erde entstanden in Mitteleuropa zwischen 1100 und 1300 mehrere Tausend neue Städte und noch viel mehr Dörfer.',
  sterben: 'Auf der Erde tötete die Pest in Europa von 1346 bis 1353 etwa ein Drittel bis die Hälfte der Menschen. Erst im 16. Jahrhundert lebten dort wieder so viele wie zuvor.',
  vormacht: 'Um das Jahr 100 lebte auf der Erde wohl jeder vierte oder fünfte Mensch im Römischen Reich, und ähnlich viele im China der Han.',
  krieg: 'Im Dreißigjährigen Krieg verloren die deutschen Länder zwischen 1618 und 1648 etwa ein Drittel ihrer Bevölkerung, die meisten durch Hunger und Krankheit.',
  aufruhr: 'In Rom griffen zwischen 235 und 285 mehr als 26 Männer nach der Kaiserkrone, und für einige Jahre zerfiel das Reich in drei Teile.',
  kaelte: 'In der Kleinen Eiszeit fror die Themse so fest zu, dass man in London zwischen 1608 und 1814 immer wieder Märkte auf dem Eis hielt.',
  frieden: 'Die Pax Romana ab 27 v. Chr. dauerte rund 200 Jahre. An den Grenzen wurde gekämpft, im Inneren konnten Händler fast überall sicher reisen.',
  bluete: 'Im Bagdad des 9. Jahrhunderts übersetzten Gelehrte Bücher aus aller Welt, und aus dem Titel eines Buches von al-Chwarizmi wurde das Wort Algebra.',
};
