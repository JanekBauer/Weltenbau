/** Was eine Stadt ausmacht: Lage, Größe im Vergleich zur Erde, Verlauf, Viertel und Wunderwerke. Reine Anzeige, nichts davon wirkt auf die Simulation. */
import { ROCK_NAMES } from '../core/rocks';
import { ROCK_TEXTS } from './rocktexts';
import { WARDS, W, urban, type Plan, type P } from '../core/history/cityplan';
import type { Ground } from '../core/history/ground';
import { HAMLET } from '../core/history/harbors';
import { GRADES, HAVEN, WHY, WHY_TEXTS, gradeOf, lacks, merits, whyAt, worth } from '../core/history/sites';
import { GOODS } from '../core/history/trade';
import { alive, type Age, type City } from '../core/history/types';
import { ORE_NAMES } from '../core/land';
import { short } from './chart';
import { h, nf } from './dom';
import { names } from './storytext';

export interface Told { text: string; earth: string }
/** Reihenfolge wie in `WARDS` */
export const WARD_TEXTS: Told[] = [
  { text: 'Die Äcker reichen bis an die letzten Häuser. Viele Städter haben hier selbst ein Stück Land und ziehen morgens mit der Hacke hinaus.', earth: 'Auch in Städten hielten die Leute Schweine und Hühner, und in den meisten kleinen Orten lebten viele Bürger zum Teil vom Acker.' },
  { text: 'Der Wald liefert Bauholz, Brennholz und Eicheln für die Schweine. Je größer die Stadt, desto weiter weicht er zurück.', earth: 'Der Nürnberger Rat ließ schon 1368 kahle Flächen im Reichswald neu besäen. Das gilt als eine der ersten geplanten Aufforstungen.' },
  { text: 'Hier wird verkauft, verkündet und gestritten. Wer in der Stadt etwas wissen will, stellt sich morgens an den Brunnen und hört zu.', earth: 'Größere Städte hatten mehrere Märkte auf eigenen Plätzen, etwa für Heu, Kohlen, Fisch, Gemüse und Tuch.' },
  { text: 'Vor den Stufen warten Bettler und Pilger, drinnen brennen Lichter. Zu den hohen Festen ist es der vollste Ort der Stadt.', earth: 'An großen Kirchen baute man oft über mehrere Menschenalter. Der Kölner Dom wurde 1248 begonnen und erst 1880 fertig.' },
  { text: 'Dicke Mauern, ein eigener Brunnen und Vorräte für Monate. Die Burg schützt die Stadt, und sie erinnert sie daran, wem sie gehört.', earth: 'Der Tower von London entstand nach 1066, um die eroberte Stadt im Blick zu behalten.' },
  { text: 'Breite Häuser mit Höfen und Gärten, weit weg von Rauch und Gestank. Hinter den Toren wohnen mehr Diener als Herren.', earth: 'Wohlhabende Familien wohnten gern an großen Plätzen und breiten Straßen. In Florenz und Siena bauten sie Türme, um einander zu übertreffen.' },
  { text: 'Unten das Lager, darüber die Schreibstube, oben die Familie. Hier weiß man früher als im Palast, wo Krieg droht.', earth: 'Im Venedig des Mittelalters mussten deutsche Kaufleute alle in einem Haus am Rialto wohnen und handeln, dem Fondaco dei Tedeschi.' },
  { text: 'Vom ersten Licht bis zur Dämmerung wird gehämmert, gewebt und gefeilscht. Jedes Handwerk hat seine Gasse und seine Regeln.', earth: 'Gassen heißen bis heute nach den Gewerben, die dort saßen. Florenz zählte in den 1470er Jahren 70 Metzgereien und 44 Goldschmiede.' },
  { text: 'Kräne, Fischgeruch und Sprachen aus aller Welt. Was hier ausgeladen wird, entscheidet über die Preise in der ganzen Stadt.', earth: 'Große Kräne trieb man mit Laufrädern an, in denen Menschen gingen. Das Krantor in Danzig hob so mehrere Tonnen.' },
  { text: 'Häute, Kalk und Eichenrinde: Man riecht dieses Viertel, bevor man es sieht. Es braucht viel Wasser und liegt am Rand.', earth: 'Gerber, Färber und Müller brauchten fließendes Wasser für ihre Arbeit. Beliebte Nachbarn waren die Gerber nirgends.' },
  { text: 'Waffenplatz, Ställe und Schlafsäle. In ruhigen Jahren hört man vor allem Würfel, in unruhigen Trommeln.', earth: 'Feste Kasernen wurden in Europa erst im 17. Jahrhundert üblich. Vorher schliefen Soldaten in den Häusern der Bürger.' },
  { text: 'Schmale Häuser, viele Kinder, ein Brunnen für alle. Hier lebt der größte Teil der Stadt.', earth: 'Die oberen Stockwerke ragten oft über die Gasse. Die ältesten Straßen von Florenz waren unten kaum zweieinhalb Meter breit.' },
  { text: 'Hütten, die aneinander lehnen, und mehr Menschen als Betten. Bricht eine Seuche aus, dann meist hier zuerst.', earth: 'Viele Bewohner waren zugezogen. In München war um 1600 nicht einmal jeder zweite der rund 24.000 Menschen Bürger der Stadt.' },
  { text: 'Schatten, Wasser und Ruhe. Wer sich hier trifft, will nicht belauscht werden.', earth: 'Der Boston Common gilt als ältester Stadtpark Amerikas. Ab 1634 war er aber zuerst eine Kuhweide.' },
  { text: 'Vor der Mauer ruhen die Toten. Nach schweren Jahren reicht der Platz nicht, und man legt ein zweites Feld an.', earth: 'In der Antike begrub man die Toten vor den Toren. Im Mittelalter rückten die Gräber an die Kirchen, um 1800 wieder hinaus.' },
  { text: 'Bücher, Streitgespräche und billiger Wein. Die Gelehrten sind selten reich, aber jeder Hof hätte sie gern bei sich.', earth: 'In Bologna lehrte man schon Ende des 11. Jahrhunderts Recht. Die Universität gilt als älteste Europas.' },
  { text: 'Vor den Toren stehen Herbergen, Schmieden und Ställe. Hier ist der Boden billig, aber im Krieg brennt es hier zuerst.', earth: 'Näherte sich ein Feind, rissen Städte ihre Vorstädte manchmal selbst ab, damit niemand darin Deckung fand.' },
];
/** Wie dicht ein Viertel bewohnt ist, im Verhältnis zum Wohnviertel */
const DENSE: Partial<Record<number, number>> = { [W.Markt]: 0.4, [W.Tempel]: 0.15, [W.Burg]: 0.2, [W.Adelsviertel]: 0.3, [W.Kaufleute]: 0.7, [W.Handwerker]: 1, [W.Hafen]: 0.6, [W.Gerber]: 0.6, [W.Kaserne]: 0.6, [W.Wohnviertel]: 1, [W.Armenviertel]: 1.7, [W.Park]: 0.02, [W.Gelehrte]: 0.4, [W.Vorstadt]: 0.3 };
const area = (q: P[]) => Math.abs(q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);
/** Verteilt die Einwohner nach Fläche und Dichte auf die Viertel. Alle zusammen ergeben die Stadt. */
export function wardPeople(plan: Pick<Plan, 'wards'>, pop: number): Map<number, number> {
  const w = plan.wards.map((q) => [q.id, area(q.poly) * (DENSE[q.kind] ?? 0)] as const), sum = w.reduce((s, [, v]) => s + v, 0) || 1;
  return new Map(w.map(([id, v]) => [id, (v / sum) * pop]));
}
/** Viertel, die einen Besuch lohnen, höchstens eins je Art */
export const sights = (plan: Pick<Plan, 'wards'>) => [W.Markt, W.Tempel, W.Burg, W.Hafen, W.Gelehrte, W.Kaserne, W.Park, W.Adelsviertel, W.Armenviertel].flatMap((k) => plan.wards.filter((w) => w.kind === k && urban(w.kind)).slice(0, 1));
export const wardTitle = (w: { name: string; kind: number }) => w.name || WARDS[w.kind];

export const WONDER_TEXTS: Record<string, Told> = {
  Himmelsturm: { text: 'Ein Turm, dessen Spitze an trüben Tagen in den Wolken steckt. Wozu er dient, wird jedes Menschenalter neu erklärt.', earth: 'Der Stufenturm von Babylon, Vorbild für die Geschichte vom Turm zu Babel, war wohl rund 90 Meter hoch.' },
  'Großer Tempel': { text: 'Hundert Säulen, und keine gleicht der anderen. Pilger reisen Monate, um einmal durch das Tor zu gehen.', earth: 'Der Tempel der Artemis in Ephesos zählte zu den sieben Weltwundern der Antike. Im Jahr 356 vor Christus brannte er ab, der Sage nach aus Ruhmsucht angezündet.' },
  'Hängende Gärten': { text: 'Terrassen voller Bäume, hoch über den Dächern. Das Wasser dafür tragen Schöpfwerke Tag und Nacht hinauf.', earth: 'Die Hängenden Gärten von Babylon sind das einzige antike Weltwunder, dessen Ort nie gefunden wurde.' },
  Königsgrab: { text: 'Ein Berg aus Stein für einen einzigen Toten. Die Baumeister nahmen das Wissen um die Gänge mit ins Grab.', earth: 'Die Cheops-Pyramide war über 3800 Jahre lang das höchste Bauwerk der Menschen. Sie steht als einziges der sieben Weltwunder noch.' },
  'Große Bibliothek': { text: 'Wer hier ankommt, muss seine Bücher zum Abschreiben abgeben. Zurück bekommt er manchmal nur die Abschrift.', earth: 'Das erzählt man auch von der Bibliothek von Alexandria: Sie ließ Bücher von ankommenden Schiffen holen und abschreiben.' },
  Triumphbogen: { text: 'Ein Tor ohne Mauer, unter dem Sieger einziehen. Die Bilder darauf erzählen den Krieg so, wie der Hof ihn sehen wollte.', earth: 'Der Bogen des Titus in Rom zeigt, wie die Beute aus Jerusalem durch die Stadt getragen wird.' },
  Leuchtturm: { text: 'Nachts brennt oben ein Feuer, das Schiffe schon viele Stunden vor der Küste sehen.', earth: 'Der Leuchtturm von Alexandria war um die 100 Meter hoch und stand rund 1500 Jahre, bis Erdbeben ihn zerstörten.' },
  Sternwarte: { text: 'Aus Stein gebaute Messgeräte, groß wie Häuser. Hier entsteht der Kalender, nach dem das ganze Reich sät.', earth: 'Die Sternwarte des Ulugh Beg in Samarkand hatte um 1420 einen Messbogen mit rund 40 Metern Halbmesser.' },
};
/** Städte der Erde zum Vergleich, gerundet, nach Größe */
const EARTH: [number, string][] = [[12000, 'Goslar im 16. Jahrhundert'], [24000, 'München um 1600'], [38000, 'Nürnberg um 1500'], [45000, 'Köln um 1500'], [100000, 'Venedig um 1400'], [215000, 'Paris um 1300'], [400000, 'Konstantinopel um 500'], [550000, 'Paris um 1800'], [860000, 'London um 1800'], [1300000, 'Paris um 1850'], [2300000, 'London um 1850'], [6500000, 'London um 1900']];
/** Welche Stadt der Erde etwa so groß war. Sehr kleine gab es überall. */
export function likeOnEarth(pop: number): string {
  if (pop < 8000) return 'So klein waren auf der Erde die meisten Städte des Mittelalters.';
  const [n, name] = EARTH.reduce((a, b) => (Math.abs(Math.log(b[0] / pop)) < Math.abs(Math.log(a[0] / pop)) ? b : a)), f = pop / n;
  return f > 1.6 ? `Größer als ${name}.` : `Etwa so groß wie ${name}.`;
}
/** Taugt der Ort für eine Stadt? `use`: Betrieb am Landeplatz, falls es einen gibt */
export function siteText(G: Ground, c: number, use = 0): string {
  const v = worth(G, c), list = merits(G, c), dock = use >= HAMLET ? ' Hier liegt ein Fischerdorf, von dem oft Boote in See stechen. Werden es mehr, wächst daraus eine Hafenstadt.' : '';
  if (!v) return `${lacks(G, c)}${dock}`;
  return `Die Lage ist ${GRADES[gradeOf(v)][2]}. Dafür spricht: ${names(list.map((m) => (m.why === WHY.Erz ? `Vorkommen von ${ORE_NAMES[G.ore[c]]}` : WHY_TEXTS[m.why].name)))}.${G.coast[c] && G.haven[c] && G.haven[c] < HAVEN ? ' Die Küste ist offen, einen Hafen müssten Molen schützen.' : ''}${dock}`;
}
/** Wovon eine Stadt lebt und warum sie wächst oder schrumpft */
export function cityStory(A: Age, G: Ground | undefined, c: City, rock = 0): string[] {
  const out: string[] = [], r = A.realms[c.realm], ways = A.routes.filter((w) => w.a === c.id || w.b === c.id), all = A.cities.filter(alive), rank = all.filter((x) => x.pop > c.pop).length + 1;
  const ore = G ? G.ore[c.cell] : 0, dock = c.why?.[0] === WHY.Landeplatz, why = (c.why ?? []).filter((w) => w !== WHY.Landeplatz && w !== WHY.Kreuzung).slice(0, 2).map((w) => whyAt(G, c.cell, w)), place = why.join(' und ') || [G?.coast[c.cell] ? 'am Wasser' : '', G?.river[c.cell] ? 'an einem Fluss' : ''].filter(Boolean).join(' und '), known = (c.why ?? []).slice(0, 2), soil = [ore > 1 && ORE_NAMES[ore] && !known.includes(WHY.Erz) ? `Im Boden liegt ${ORE_NAMES[ore]}.` : '', G && G.fertile[c.cell] > 0.6 && !known.includes(WHY.Acker) ? 'Der Boden ringsum ist sehr fruchtbar.' : G && G.fertile[c.cell] < 0.15 ? 'Der Boden ringsum gibt wenig her, Getreide kommt von weit her.' : '', G?.volcano[c.cell] ? 'Über den Dächern raucht ein Vulkan.' : ''].filter(Boolean);
  out.push([`${c.name} liegt ${place || (ways.length > 3 ? 'an einer Kreuzung wichtiger Wege' : 'im Binnenland')}${ways.length ? ` und handelt auf ${ways.length === 1 ? 'einem Weg' : `${nf.format(ways.length)} Wegen`}` : ''}.`, ...soil].join(' '));
  if (c.hamlet !== undefined && !dock) out.push(`Bis zum Jahr ${c.founded} war sie ein Dorf, das hier seit dem Jahr ${c.hamlet} stand.`);
  if (dock) out.push('Von diesem Landeplatz stachen so oft Boote in See, dass aus dem Fischerdorf eine Hafenstadt wurde.');
  else if (c.why?.includes(WHY.Kreuzung)) out.push('Schon vor der Gründung kamen hier viele Händler vorbei.');
  if (G?.coast[c.cell]) out.push(c.port ? 'Sie hat einen Hafen, von hier legen Schiffe ab.' : G.haven[c.cell] ? 'Einen Hafen hat sie noch nicht. Den baut sie, sobald sie groß genug ist.' : 'Das Gewässer ist zu klein für einen Seehafen.');
  const best = GOODS.map((g, i) => ({ g, v: c.made[i] * g.base })).filter((x) => x.v > 0).sort((a, b) => b.v - a.v)[0];
  if (best) out.push(`Am meisten bringt ihr ${best.g.name} ein.`);
  if (rock) out.push(`Der Untergrund ist ${ROCK_NAMES[rock]}. ${ROCK_TEXTS[rock].build}`);
  if (c.fades) out.push(`Seit dem Jahr ${c.fades} fehlt ihr die Grundlage. Die Leute ziehen fort, und eines Tages stehen hier nur noch Ruinen.`);
  else {
    const near = ways.map((w) => A.cities[w.a === c.id ? w.b : w.a].pop), mean = near.reduce((a, b) => a + b, 0) / (near.length || 1), bread = c.price[0] / GOODS[0].base;
    const up = [r?.capital === c.id ? 'der Hof zieht Menschen an' : '', near.length && c.pop > mean * 1.6 ? 'sie lockt Leute aus kleineren Städten der Umgebung' : '', bread < 0.8 ? 'Brot ist billig' : '', c.wealth > c.pop * 0.3 ? 'es ist viel Geld in der Stadt' : ''].filter(Boolean), down = [!ways.length ? 'kein Handelsweg führt hierher' : '', bread > 1.6 ? 'Brot ist teuer' : '', near.length && c.pop < mean * 0.35 ? 'größere Nachbarn ziehen ihre Leute an' : ''].filter(Boolean);
    if (up.length) out.push(`Für sie spricht: ${names(up)}.`);
    if (down.length) out.push(`Was sie bremst: ${names(down)}.`);
  }
  out.push(c.unrest > 0.7 ? 'Die Stimmung ist schlecht, ein Aufstand liegt in der Luft.' : c.unrest > 0.35 ? 'Die Leute sind unzufrieden.' : 'Die Leute sind im Großen und Ganzen zufrieden.');
  if (all.length > 5) out.push(`${rank === 1 ? 'Sie ist die größte Stadt der Welt' : `Sie steht auf Platz ${nf.format(rank)} der größten Städte`}. ${likeOnEarth(c.pop)}`);
  return out;
}
/** Einwohner zu jedem festgehaltenen Jahr, bis heute */
export const popCurve = (frames: Age[], A: Age, id: number): [number, number][] => [...frames.filter((f) => f.year < A.year), A].flatMap((f) => { const c = f.cities[id]; return c && c.founded <= f.year && (alive(c) || c.gone! >= f.year) ? [[f.year, c.pop] as [number, number]] : []; });
/** Kleine Kurve ohne Achsen: Beginn, Höchststand und Ende stehen als Text darunter */
export function curve(list: [number, number][]): HTMLElement | null {
  if (list.length < 3) return null;
  const x0 = list[0][0], x1 = list[list.length - 1][0], top = Math.max(...list.map((p) => p[1]), 1), high = list.reduce((a, b) => (b[1] > a[1] ? b : a)), at = ([x, y]: [number, number]) => `${(((x - x0) / (x1 - x0 || 1)) * 300).toFixed(1)} ${(66 - (y / top) * 60).toFixed(1)}`, d = `M${list.map(at).join('L')}`;
  const fig = h('figure', { class: 'popcurve' }), box = document.createElement('div');
  box.innerHTML = `<svg viewBox="0 0 300 68" preserveAspectRatio="none" role="img" aria-label="Einwohner vom Jahr ${x0} bis ${x1}"><path d="${d}L300 68L0 68Z" class="fill"/><path d="${d}" class="edge"/></svg>`;
  fig.append(box, h('figcaption', {}, h('span', {}, String(x0)), h('span', {}, `am meisten ${high[0]}: ${short(high[1])}`), h('span', {}, String(x1))));
  return fig;
}
