/** Was ein Reich ausmacht: Regierung, Größe im Vergleich zur Erde, Aufstieg und Ende. Reine Anzeige. */
import { borders, reasonName, tieParts } from '../core/history/politics';
import { GOVS, alive, tieKey, type Age, type City, type Realm, type Tie } from '../core/history/types';
import { GOODS } from '../core/history/trade';
import { nf } from './dom';
import { names } from './storytext';

/** Reihenfolge wie in `GOVS`: wie regiert wird, was es in der Simulation bewirkt, wie es auf der Erde war */
export const GOV_TEXTS: { text: string; effect: string; earth: string }[] = [
  { text: 'Mehrere Sippen folgen einem Häuptling, solange er Erfolg hat. Gesetze stehen nirgends, man erinnert sich an sie.', effect: 'Lernt das Volk dazu, wird daraus eine Freie Stadt oder ein Königreich.', earth: 'Die Irokesen vereinten fünf, später sechs Völker in einem Bund. Beschlossen wurde nur, wenn alle zustimmten.' },
  { text: 'Eine Stadt regiert sich selbst. Der Rat trifft sich im Rathaus, und jeder kennt jeden.', effect: 'Wächst sie auf mehrere Städte, wird sie zum Königreich oder zur Republik.', earth: 'Lübeck, Nürnberg und Frankfurt waren Freie Städte oder Reichsstädte und unterstanden nur dem Kaiser.' },
  { text: 'Die Krone gehört einem Haus und geht auf die Erben über. Der Adel hält das Land und stellt die Krieger.', effect: 'Ohne klaren Erben drohen Streit und Teilung.', earth: 'Frankreich hatte von 987 bis 1328 in direkter Linie Könige aus einem einzigen Haus, den Kapetingern.' },
  { text: 'Die reichen Familien wählen einen aus ihrer Mitte. Entschieden wird, was dem Handel nützt.', effect: 'Entsteht nur, wo der Handel sehr stark ist. Es gibt keine Erbfolge und weniger Krieger.', earth: 'Venedig wählte seinen Dogen über tausend Jahre lang, bis Napoleon 1797 die Republik beendete.' },
  { text: 'Viele Länder unter einer Krone. Statthalter regieren in der Ferne, und jeder Bote braucht Wochen.', effect: 'Hält rund ein Drittel mehr Städte zusammen. Schrumpft das Reich stark, verliert der nächste Herrscher den Titel.', earth: 'Rom war im Jahr 117 am größten. Es reichte von Britannien bis zum Persischen Golf.' },
  { text: 'Priester sprechen Recht und führen die Kasse. Ein Bann wiegt hier schwerer als ein Heer.', effect: 'Viele Priester, und Andersgläubige sind schneller Feinde.', earth: 'Der Kirchenstaat der Päpste bestand mehr als tausend Jahre, von 756 bis 1870.' },
];
/** Größte Ausdehnung in Mio. km² */
const EMPIRES: [number, string][] = [[0.22, 'das Reich der Azteken um 1520'], [1, 'das Reich der Khmer um 1290'], [1.2, 'das Frankenreich im Jahr 814'], [2, 'das Reich der Inka um 1527'], [2.7, 'das Byzantinische Reich im Jahr 555'], [5, 'das Römische Reich im Jahr 117'], [6.5, 'China unter der Ming-Dynastie um 1450'], [11.1, 'das Kalifat der Umayyaden um 720'], [13.7, 'das Spanische Weltreich um 1810'], [24, 'das Mongolenreich um 1300'], [35.5, 'das Britische Weltreich um 1920']];
export function areaLike(km2: number): string | null {
  const m = km2 / 1e6;
  if (m < 0.1) return null;
  const [n, name] = EMPIRES.reduce((a, b) => (Math.abs(Math.log(b[0] / m)) < Math.abs(Math.log(a[0] / m)) ? b : a)), f = m / n;
  return f > 1.35 ? `Größer als ${name}` : f < 0.7 ? `Kleiner als ${name}` : `Etwa so groß wie ${name}`;
}
/** Gründe, warum sich zwei Reiche mögen oder nicht, die stärksten zuerst. Dieselben Werte, mit denen die Simulation rechnet. */
export function tieWhy(A: Age, a: Realm, b: Realm, t: Tie, e = borders(A).get(tieKey(a.id, b.id))): { good: string[]; bad: string[] } {
  if (!e) return { good: [], bad: [] };
  const all = tieParts(A, a, b, t, e).map(([k, v]) => ({ k, v })).filter((x) => Math.abs(x.v) >= 4).sort((x, y) => Math.abs(y.v) - Math.abs(x.v));
  return { good: all.filter((x) => x.v > 0).slice(0, 3).map((x) => x.k), bad: all.filter((x) => x.v < 0).slice(0, 3).map((x) => x.k) };
}
export const pactText = (A: Age, t: Tie) => (t.pact === 'bund' ? `Verbündet${t.since ? ` seit ${t.since}` : ''}.` : t.pact ? `Handelsvertrag${t.since ? ` seit ${t.since}` : ''}.` : (t.truce ?? 0) > A.year ? `Waffenruhe bis zum Jahr ${t.truce}.` : '');
/** Städte je festgehaltenem Jahr, dazu das Jahr mit den meisten Menschen */
export function rise(frames: Age[], A: Age, id: number): { list: [number, number][]; peak?: Realm; year: number } {
  const all = [...frames.filter((f) => f.year < A.year), A].flatMap((f) => { const r = f.realms[id]; return r && r.founded <= f.year && alive(r) ? [{ y: f.year, r }] : []; }), top = all.length ? all.reduce((a, b) => (b.r.pop > a.r.pop ? b : a)) : undefined;
  return { list: all.map(({ y, r }) => [y, r.pop]), peak: top?.r, year: top?.y ?? A.year };
}
/** Wer die Städte eines untergegangenen Reichs übernahm: Reich und Zahl */
export function heirsOf(A: Age, r: Realm): [number, number][] {
  const m = new Map<number, number>();
  for (const c of A.cities) c.under.forEach(([, id], i) => { const next = c.under[i + 1]; if (id === r.id && next && r.gone !== undefined && r.gone - next[0] < 25) m.set(next[1], (m.get(next[1]) ?? 0) + 1); });
  return [...m].sort((a, b) => b[1] - a[1]);
}
/** Womit die Kriege eines Reichs begründet wurden und wie sie ausgingen */
export function warRecord(A: Age, id: number): string | null {
  const all = A.wars.filter((w) => w.sides.flat().includes(id));
  if (!all.length) return null;
  const own = all.filter((w) => w.sides[0][0] === id).length, many = new Map<string, number>();
  for (const w of all) many.set(reasonName(w.reason), (many.get(reasonName(w.reason)) ?? 0) + 1);
  return `${all.length === 1 ? 'Ein Krieg' : `${nf.format(all.length)} Kriege`}, ${own ? `${own === all.length ? (own === 1 ? 'selbst' : 'alle selbst') : `${nf.format(own)} davon selbst`} begonnen` : 'keinen davon selbst begonnen'}. Häufigster Grund: ${[...many].sort((a, b) => b[1] - a[1])[0][0]}.`;
}
/** Was eine Provinz im Vergleich zum ganzen Reich beiträgt */
export function provinceWork(A: Age, realm: number, C: City[]): string | null {
  const own = GOODS.map((_, i) => C.reduce((s, c) => s + (c.made[i] ?? 0), 0)), all = GOODS.map((_, i) => A.cities.reduce((s, c) => s + (alive(c) && c.realm === realm ? c.made[i] ?? 0 : 0), 0)), top = GOODS.map((g, i) => ({ g, v: own[i] * g.base, f: own[i] / (all[i] || 1) })).filter((x) => x.v > 1).sort((a, b) => b.v - a.v).slice(0, 3);
  if (!top.length) return null;
  const lead = top.find((x) => x.f > 0.5 && x.f < 0.995);
  return `Die Provinz lebt vor allem von ${names(top.map((x) => x.g.name))}.${lead ? ` ${nf.format(Math.round(lead.f * 100))} % der Erzeugung von ${lead.g.name} im Reich kommen von hier.` : ''}`;
}
export const govText = (r: Realm) => GOV_TEXTS[r.gov] ?? GOV_TEXTS[GOVS.indexOf('Königreich')];
