/** Erklärtexte zu Kriegen, Schlachten und Truppen. Alles aus dem, was die Geschichte schon festhält. */
import { TROOPS, beats, strength, worth } from '../core/history/troops';
import { alive, type Age, type Battle, type War } from '../core/history/types';
import { wonBy } from '../core/history/battle';
import { h, nf } from './dom';
import { short } from './chart';
import { count } from './lifetexts';
import { names } from './storytext';

/** Reihenfolge wie in `TROOPS` */
export const TROOP_TEXTS = [
  'Auf der Erde stellten die meisten Reiche ihr Heer aus Bauern auf, die zur Ernte wieder nach Hause mussten. Feldzüge dauerten darum oft nur einen Sommer.',
  'Philipp II. von Makedonien gab seinen Männern Spieße von 5 bis 7 Metern Länge. Von vorn war ihre Reihe kaum zu schlagen, von der Seite schon.',
  'Bei Crécy schossen englische Langbogner 1346 einen Reiterangriff nach dem anderen zusammen, obwohl das französische Heer viel größer war.',
  'Bei Carrhae besiegten rund 10.000 Reiter der Parther 53 v. Chr. ein römisches Heer von etwa 40.000 Mann. In offenem Land konnte niemand sie einholen.',
  'Schwere Truppen waren teuer. Rüstung, Waffen und Übung konnte sich nur leisten, wer reich war oder einen reichen Herrn hatte.',
  'Konstantinopels Landmauern hielten rund 1.000 Jahre. 1453 schossen osmanische Kanonen Breschen hinein, und nach 53 Tagen fiel die Stadt.',
  'Auf der Erde gab es keine Magier im Heer, wohl aber Priester und Sterndeuter, die vor der Schlacht nach guten Zeichen suchten.',
];
/** Wo eine Truppenart am meisten und am wenigsten taugt, und wen sie schlägt */
export function troopUse(i: number): string {
  const places = ['im offenen Land', 'im Bergland', 'in Wald und Sumpf', 'beim Sturm auf Mauern', 'hinter eigenen Mauern'], on = TROOPS[i].on, top = Math.max(...on), low = Math.min(...on), foes = beats(i).map((j) => TROOPS[j].name);
  return `${top - low < 0.05 ? 'Überall gleich stark.' : `Am stärksten ${names(places.filter((_, k) => on[k] === top))}, am schwächsten ${names(places.filter((_, k) => on[k] === low))}.`}${foes.length ? ` Besonders gut gegen ${names(foes)}.` : ''}`;
}

/** Warum die Schlacht so ausging: was für den Sieger sprach und was dagegen */
export function whyWon(w: War, b: Battle): string[] {
  const t = b.told!, s = wonBy(w, b), l = 1 - s, who = (i: number) => `{r:${t.who[i]}}`, mix = t.mix.map((m) => m.map((v) => v / 100)), men = t.men, good: string[] = [], bad: string[] = [];
  const more = men[s] / Math.max(1, men[l]), put = (up: boolean, text: string) => (up ? good : bad).push(text);
  if (men[l] < 100 && more > 5) put(true, `${who(l)} hat kaum noch Kämpfer, die sich wehren können.`);
  else if (more > 1.15) put(true, `${who(s)} hat ${more > 1.95 ? `rund ${nf.format(Math.round(more))}-mal so viele` : 'mehr'} Kämpfer.`);
  else if (more < 0.87) put(false, `${who(l)} hat ${1 / more > 1.95 ? `rund ${nf.format(Math.round(1 / more))}-mal so viele` : 'mehr'} Kämpfer.`);
  if (t.walls) put(s === 1, 'Die Mauern schützen die Verteidiger.');
  if (t.field) put(s === 1, `${t.field === 1 ? 'Das Bergland' : 'Der Wald'} bremst den Angriff.`);
  // Wie viel die Aufstellung je Kopf wert ist, verglichen mit einem gewöhnlichen Heer auf demselben Platz
  const mean = [0.4, 0.2, 0.17, 0.12, 0.09, 0.02, 0], power = [0, 1].map((i) => strength(mix[i], mix[1 - i], t.field, t.walls, i === 0) / strength(mean, mean, t.field, t.walls, i === 0)), fit = power[s] / power[l];
  if (fit > 1.07 || fit < 0.93) {
    const x = fit > 1 ? s : l, best = TROOPS.map((_, i) => i).filter((i) => mix[x][i] >= 0.05).sort((i, j) => mix[x][j] * (worth(j, mix[1 - x], t.field, t.walls, x === 0) - 0.8) - mix[x][i] * (worth(i, mix[1 - x], t.field, t.walls, x === 0) - 0.8))[0];
    put(x === s, `${who(x)} hat das passendere Heer${best === undefined ? '' : `, vor allem durch ${TROOPS[best].name}`}.`);
  }
  const out = good.length ? [...good] : [];
  if (bad.length) out.push(`${good.length ? 'Dagegen sprach: ' : 'Eigentlich sprach alles dagegen: '}${bad.join(' ')}`);
  if (good.length < bad.length || !good.length) out.push('Am Ende entschieden Mut, Führung und Glück.');
  return out;
}
/** Anteil der Gefallenen und der Vergleich mit der Erde */
export function tollText(w: War, b: Battle): string {
  const t = b.told!, s = wonBy(w, b), part = [0, 1].map((i) => Math.round((100 * t.lost[i]) / Math.max(1, t.men[i])));
  if (Math.min(...t.men) < 100) return 'Von einer echten Schlacht kann man hier kaum sprechen.';
  return `Auf der Seite der Sieger fällt ${part[s] < 1 ? 'kaum jemand' : `etwa ${part[s] === 1 ? 'einer' : part[s]} von 100`}, bei den Verlierern sind es ${part[1 - s] < 1 ? 'auch nur wenige' : `${part[1 - s]} von 100`}. Auch auf der Erde starben die meisten erst auf der Flucht. Bei Cannae verlor Rom 216 v. Chr. an einem Tag mehr als die Hälfte seines Heers.`;
}

/** Stand nach jeder Schlacht: über 0 führen die Angreifer. Gleiche Rechnung wie im Krieg selbst. */
export function tide(w: War): [number, number][] {
  let v = 0;
  return w.battles.map((b) => { const hit = b.told ? wonBy(w, b) === 0 : true; v += (b.won ? -1 : 1) * (hit ? 1 : 0.4); return [b.year, +v.toFixed(2)]; });
}
/** Verlauf eines Kriegs in Absätzen, mit Platzhaltern wie in der Chronik */
export function warStory(A: Age, w: War): string[] {
  const n = w.battles.length, long = (w.end ?? A.year) - w.start, out: string[] = [], lead = w.sides.map((s) => `{r:${s[0]}}`), city = (b: Battle) => (b.told ? `{c:${b.told.city}}` : '');
  if (!n) return [w.end === undefined ? 'Noch ist keine Schlacht geschlagen.' : 'Der Krieg endet ohne eine einzige große Schlacht.'];
  const first = w.battles[0], wins = w.battles.filter((b) => !b.won).length, told = w.battles.filter((b) => b.told), big = told.length > 1 ? told.reduce((a, b) => (b.told!.lost[0] + b.told!.lost[1] > a.told!.lost[0] + a.told!.lost[1] ? b : a)) : null, T = tide(w);
  out.push(`${first.told ? `Zuerst wird im Jahr ${first.year} um ${city(first)} gekämpft, und ${lead[first.won]} gewinnt.` : `Die erste Schlacht fällt ins Jahr ${first.year}, und ${lead[first.won]} gewinnt.`}${n > 1 ? ` ${long ? `In ${count(long, 'einem Jahr', 'Jahren')}` : 'Noch im selben Jahr'} gibt es ${count(n, '', 'Schlachten')}, ${wins === n ? 'alle gehen an die Angreifer' : !wins ? 'alle gehen an die Verteidiger' : `${wins === 1 ? 'eine geht' : `${count(wins, '', '').trim()} gehen`} an die Angreifer und ${count(n - wins, 'eine', '').trim()} an die Verteidiger`}.` : ''}`);
  if (big) out.push(`Am blutigsten ist der Kampf um ${city(big)} im Jahr ${big.year}, dort fallen ${short(big.told!.lost[0] + big.told!.lost[1])} Kämpfer.`);
  const turn = T.reduce((k, [, v], i) => (i && Math.sign(v) !== Math.sign(T[i - 1][1]) && Math.sign(v) && Math.sign(T[i - 1][1]) ? i : k), -1);
  if (turn > 1 && Math.abs(T.at(-1)![1]) >= 1) out.push(`Die Wende kommt im Jahr ${T[turn][0]}${w.battles[turn].told ? ` vor ${city(w.battles[turn])}` : ''}. Von da an führen die ${T.at(-1)![1] > 0 ? 'Angreifer' : 'Verteidiger'}.`);
  if (w.dead > 1000) { const people = w.sides.flat().filter((r) => alive(A.realms[r])).reduce((a, r) => a + A.realms[r].pop, 0), dead = w.dead / (people + w.dead); if (w.end === undefined && dead > 0.004) out.push(`Auf 1.000 Menschen der beteiligten Reiche kommen bisher ${nf.format(Math.round(dead * 1000))} Tote.`); }
  return out;
}
/** Kleines Bild des Kriegsverlaufs: oben führen die Angreifer, unten die Verteidiger */
export function tideFigure(A: Age, w: War): HTMLElement | null {
  const T = tide(w);
  if (T.length < 3) return null;
  const top = Math.max(1, ...T.map((x) => Math.abs(x[1]))), step = 300 / T.length, box = h('div', {});
  box.innerHTML = `<svg viewBox="0 0 300 68" preserveAspectRatio="none" role="img" aria-label="Verlauf des Kriegs, am Ende ${Math.abs(T.at(-1)![1]) < 1 ? 'offen' : T.at(-1)![1] > 0 ? 'führen die Angreifer' : 'führen die Verteidiger'}">${T.map(([, v], i) => `<rect x="${(i * step + 0.5).toFixed(1)}" width="${Math.max(0.5, step - 1).toFixed(1)}" y="${(v > 0 ? 34 - (v / top) * 32 : 34).toFixed(1)}" height="${Math.max(1, (Math.abs(v) / top) * 32).toFixed(1)}" fill="${A.realms[w.sides[v >= 0 ? 0 : 1][0]].color}"/>`).join('')}<path d="M0 34H300" class="edge"/></svg>`;
  return h('figure', { class: 'popcurve' }, box, h('figcaption', {}, h('span', {}, String(T[0][0])), h('span', {}, 'oben führen die Angreifer'), h('span', {}, String(T.at(-1)![0]))));
}
