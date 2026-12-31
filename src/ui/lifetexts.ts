/** Lebensläufe, Wahlsprüche der Häuser und Erklärungen zum Erbrecht. Alles aus vorhandenen Angaben abgeleitet, nichts wird gewürfelt. */
import type { Annals } from '../core/history/annals';
import { TRAITS, STATS, by, nameRef, type House, type Person } from '../core/history/persons';
import { STEP, type Age, type Series } from '../core/history/types';
import { hashStr } from '../core/random';
import { short } from './chart';
import { nf } from './dom';
import { line, names } from './storytext';

const at = (series: Series, key: string, year: number) => { const i = Math.max(series[key]?.from ?? 0, Math.floor(year / STEP)); return line(series, key, i, i)[0]; };
const nth = ['erste', 'zweite', 'dritte', 'vierte', 'fünfte', 'sechste', 'siebte', 'achte', 'neunte', 'zehnte'];
/** Kleine Zahlen als Wort: „eine Stadt“, „drei Städte“ */
export const count = (n: number, one: string, many: string) => (n === 1 ? one : `${n < 13 ? ['', '', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'][n] : nf.format(n)} ${many}`);

/** Lebenslauf in Absätzen, mit Platzhaltern wie in der Chronik */
export function lifeStory(A: Age, N: Annals, series: Series, p: Person): string[] {
  const out: string[] = [], He = by(p, 'Er', 'Sie'), he = by(p, 'er', 'sie'), dad = N.get(p.dad), mom = N.get(p.mom), sibs = [...N.siblingsOf(p), p].sort((a, b) => a.born - b.born || a.id - b.id), rank = sibs.indexOf(p), mate = N.get(p.mate), kids = N.kidsOf(p), live = p.died === undefined;
  const birth = `${nameRef(p)} kommt ${p.born < 1 ? 'vor dem Jahr 1' : `im Jahr ${p.born}`} zur Welt`, folks = [dad, mom].filter((q): q is Person => !!q).map(nameRef);
  out.push(folks.length ? `${birth}, als ${sibs.length === 1 ? 'einziges bekanntes' : nth[rank] ? `${nth[rank]}s` : `${rank + 1}.`} Kind von ${names(folks)}.` : `${birth}. Von den Eltern weiß man nichts.`);
  if (mate && p.wed !== undefined) { const age = p.wed - p.born; out[0] += ` Mit ${age} Jahren heiratet ${he} ${nameRef(mate)} aus dem Haus {h:${mate.house}}${kids.length ? `, ${kids.length === 1 ? 'ein Kind ist' : `${count(kids.length, '', 'Kinder sind')}`} bekannt` : ''}.`; }
  for (const [id, from, to] of (p.sits ?? []).slice(0, 4)) {
    const end = to ?? A.year, all = N.reigns(id), i = all.findIndex((x) => x.p.id === p.id && x.from === from), before = all[i - 1]?.p, after = to === undefined ? undefined : all[i + 1]?.p;
    let t = from <= 1 ? `${He} herrscht über {r:${id}}, seit es Aufzeichnungen gibt` : `${from - p.born < 16 ? `Schon mit ${from - p.born}` : `Mit ${from - p.born}`} Jahren kommt ${he} im Jahr ${from} in {r:${id}} an die Macht`;
    if (before && from > 1) t += `, als ${before.id === p.dad || before.id === p.mom ? 'Kind' : before.house === p.house ? by(p, 'Verwandter', 'Verwandte') : by(p, 'Nachfolger', 'Nachfolgerin')} von ${nameRef(before)}`;
    t += '.';
    const a = at(series, `r${id}.leute`, from), b = at(series, `r${id}.leute`, end), x = at(series, `r${id}.staedte`, from), y = at(series, `r${id}.staedte`, end);
    if (end - from >= 5 && a > 0 && b > 0) t += ` ${b > a * 1.08 ? `Unter ${by(p, 'ihm', 'ihr')} wächst das Reich von ${short(a)} auf ${short(b)} Menschen` : b < a * 0.92 ? `Unter ${by(p, 'ihm', 'ihr')} schrumpft das Reich von ${short(a)} auf ${short(b)} Menschen` : 'Die Zahl der Menschen im Reich ändert sich kaum'}${x !== y && x > 0 && y > 0 ? ` und ${y > x ? 'gewinnt' : 'verliert'} ${count(Math.abs(y - x), 'eine Stadt', 'Städte')}` : ''}.`;
    const wars = A.wars.filter((w) => w.sides.flat().includes(id) && w.start >= from && w.start <= end), own = wars.filter((w) => w.sides[0][0] === id).length;
    if (wars.length) t += ` ${He} führt ${count(wars.length, 'einen Krieg', 'Kriege')}${own ? (own === wars.length ? (own === 1 ? ' und beginnt ihn selbst' : ' und beginnt alle selbst') : `, ${count(own, 'einen', '').trim()} davon beginnt ${he} selbst`) : ', aber keinen beginnt ' + he + ' selbst'}.`;
    else if (end - from >= 15) t += ` ${nf.format(end - from)} Jahre lang bleibt Frieden.`;
    if (to !== undefined) t += after ? ` Auf ${by(p, 'ihn', 'sie')} folgt ${nameRef(after)}.` : '';
    out.push(t);
  }
  if (!live) out.push(`${He} stirbt im Jahr ${p.died} mit ${p.died! - p.born} Jahren${p.end ? ` ${p.end}` : ''}.`);
  return out;
}
/** Wirkung eines Wesenszugs in Worten: „Klugheit +3, List +1“ */
export const traitText = (i: number) => names(TRAITS[i].add.map((v, k) => ({ v: Math.round(v * 15), k })).filter((x) => x.v).map((x) => `${STATS[x.k]} ${x.v > 0 ? '+' : '−'}${Math.abs(x.v)}`)) || 'keine Wirkung auf die Werte';

const MOTTOS = ['Erst wägen, dann schlagen', 'Was wir halten, bleibt', 'Niemand ruft uns zweimal', 'Aus Asche wieder auf', 'Treue ist teuer', 'Wir vergessen nichts', 'Geduld bricht Mauern', 'Leise kommt weit', 'Das Wort gilt', 'Vor dem Sturm stehen wir', 'Brot, dann Ehre', 'Tief sind die Wurzeln', 'Im Dunkeln sehen wir', 'Zuletzt lachen die Wachen', 'Wer teilt, herrscht', 'Kein Schritt zurück', 'Der Morgen gehört uns', 'Besser arm als feige', 'Alles hat seinen Preis', 'Hart wie der Winter', 'Wir säen, andere reden', 'Einer für das Haus', 'Der Fluss findet seinen Weg', 'Mit offenem Visier'];
export const mottoOf = (x: Pick<House, 'id' | 'name'>, seed: string) => MOTTOS[hashStr(`${seed}:spruch:${x.id}`) % MOTTOS.length];
/** Wie viele Menschen das Haus zu jedem Zeitpunkt regierte, aus den Reihen der Reiche */
export function houseRise(A: Age, N: Annals, series: Series, id: number): [number, number][] {
  const thrones = N.thronesOf(id);
  if (!thrones.length) return [];
  const from = Math.floor(Math.max(1, thrones[0].from) / STEP), to = Math.floor(Math.max(...thrones.map((t) => t.to ?? A.year)) / STEP), out: [number, number][] = [];
  for (let i = from; i <= to; i++) { const y = Math.max(1, i * STEP), realms = new Set(thrones.filter((t) => t.from <= y && (t.to ?? A.year) >= y).map((t) => t.realm)); out.push([y, [...realms].reduce((s, r) => s + line(series, `r${r}.leute`, i, i)[0], 0)]); }
  return out;
}
/** Häuser, mit denen geheiratet wurde, die häufigsten zuerst */
export function inLaws(N: Annals, id: number): [number, number][] {
  const m = new Map<number, number>();
  for (const p of N.members(id)) { const q = N.get(p.mate); if (q && q.house !== id) m.set(q.house, (m.get(q.house) ?? 0) + 1); }
  return [...m].sort((a, b) => b[1] - a[1]);
}
/** Reihenfolge wie in `LAWS` */
export const LAW_TEXTS = [
  'So weiß jeder, wer folgt, aber jüngere Kinder gehen leer aus. Auf der Erde zog Schweden 1980 als erstes Königreich Töchter und Söhne gleich.',
  'Es folgt oft ein Bruder statt eines Kindes. Die Herrscher sind erfahren, sterben aber bald. Auf der Erde folgten im China der Shang mehrmals Brüder aufeinander.',
  'Das Haus sucht den Besten aus, und die Übergangenen vergessen es nicht. In Irland und Schottland wählte die Sippe früher zu Lebzeiten des Herrschers einen Nachfolger, den Tanist.',
  'Jedes Kind bekommt ein Stück, und aus einem Reich werden mehrere. So zerfiel 843 das Reich Karls des Großen im Vertrag von Verdun unter seinen Enkeln.',
];
