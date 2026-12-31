/** Zahlen und Erklärungen zu Halbinseln, Buchten, Engen, Ebenen und Inselgruppen */
import type { Session } from '../app/session';
import { Cause } from '../core/world';
import { PlaceKind as K, type Place } from '../core/places';
import { Volcano } from '../core/volcanoes';
import { nf } from './dom';
import { alike, type Atlasse } from './places';

const about = (n: number) => nf.format(+n.toPrecision(2)), tens = (n: number) => nf.format(Math.round(n / 10) * 10), km2 = (n: number) => (n >= 1e6 ? `${about(n / 1e6)} Mio. km²` : `${about(n)} km²`);
type List = [number, string][];
const SPITS: List = [[27000, 'die Krim'], [40000, 'Jütland'], [220000, 'Korea'], [583000, 'die Iberische Halbinsel'], [750000, 'Skandinavien'], [2070000, 'Vorderindien'], [3200000, 'Arabien']];
const BAYS: List = [[223000, 'der Golf von Biskaya'], [251000, 'der Persische Golf'], [438000, 'das Rote Meer'], [1230000, 'die Hudson Bay'], [1550000, 'der Golf von Mexiko'], [2170000, 'der Golf von Bengalen']];
const HIGHS: List = [[170000, 'der Altiplano in den Anden'], [210000, 'die Meseta in Spanien'], [500000, 'das Hochland von Dekkan'], [2500000, 'das Hochland von Tibet']];
const LOWS: List = [[46000, 'die Poebene'], [700000, 'die Gangesebene'], [2600000, 'das Westsibirische Tiefland']];
const STRAITS: List = [[14, 'die Straße von Gibraltar'], [33, 'die Straße von Dover'], [82, 'die Beringstraße'], [130, 'die Taiwanstraße'], [400, 'die Straße von Mosambik']];
const NECKS: List = [[50, 'die Landenge von Panama'], [120, 'die Landenge von Suez'], [200, 'die Landenge von Tehuantepec']];

/** Kontinente der Erde nach mittlerer Höhe */
export function continentHeight(m: number): string {
  if (m > 1400) return 'So hoch liegt auf der Erde im Mittel nur die Antarktis mit ihrem dicken Eis, etwa 2.300 m. Kein anderer Kontinent kommt über 1.000 m.';
  const near = ([[330, 'Australien'], [340, 'Europa'], [590, 'Südamerika'], [600, 'Afrika'], [720, 'Nordamerika'], [950, 'Asien']] as List).reduce((a, b) => (Math.abs(b[0] - m) < Math.abs(a[0] - m) ? b : a));
  return `Im Mittel liegt das Land ${tens(m)} m hoch. Zum Vergleich: Bei ${near[1]} sind es etwa ${near[0]} m.`;
}

export function shapeText(s: Session, L: Atlasse, p: Place): { facts: [string, string | Place[]][]; text: string[] } {
  const N = s.nature!, w = s.world, S = s.sphere, H = (c: number) => w.f.height[c] - w.sea, facts: [string, string | Place[]][] = [], text: string[] = [], mean = p.cells.reduce((a, c) => a + H(c), 0) / p.cells.length;
  const share = (f: (c: number) => boolean) => p.cells.filter(f).length / p.cells.length, cause = (...k: number[]) => share((c) => k.includes(w.f.cause[c]));
  const compare = (l: List, v: number, word: string) => { const t = alike(l, v, word); if (t) facts.push(['Zum Vergleich', t]); };
  /** Orte einer Art, die das Gebiet oder seinen Rand berühren */
  const touching = (kinds: number[], most = 4) => { const n = new Map<Place, number>(); for (const c of p.cells) for (const m of [c, ...S.nb.subarray(S.off[c], S.off[c + 1])]) for (const q of L.places.of(m)) if (kinds.includes(q.kind) && q !== p) n.set(q, (n.get(q) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).slice(0, most).map((x) => x[0]); };
  const link = (word: string, l: Place[]) => { if (l.length) facts.push([word, l]); };
  const wide = p.width <= S.spacingKm * 1.05 ? `unter ${about(S.spacingKm)} km` : `etwa ${about(p.width)} km`;
  if (p.kind === K.Halbinsel) {
    facts.push(['Fläche', km2(p.area)]); compare(SPITS, p.area, 'groß');
    facts.push(['Breite am Ansatz', `etwa ${about(p.width)} km`], ['Höchster Punkt', `${tens(Math.max(...p.cells.map(H)))} m`]);
    link('Umgeben von', touching([K.Meer, K.Ozean, K.Bucht])); link('Gehört zu', touching([K.Kontinent, K.Insel], 1));
    text.push(cause(Cause.Kollision, Cause.Vulkanbogen, Cause.Inselbogen) > 0.35 ? 'Ein Gebirge bildet ihr Rückgrat. Es ragt höher auf als das Land daneben und blieb trocken, als das Meer die Senken füllte. So entstand auch Italien.' : cause(Cause.Riss) > 0.25 ? 'Hier ist Land auseinandergerissen. Das Meer lief in die Risse und ließ dazwischen einen Zipfel stehen, so wie den Sinai zwischen seinen beiden Golfen.' : 'Das Meer hat die niedrigen Teile zu beiden Seiten überflutet, der höhere Streifen dazwischen blieb Land.');
    text.push('Wer hier lebt, ist nie weit vom Meer. Das Wasser hält die Winter mild und die Sommer kühl, und zu Land lässt sich der schmale Ansatz leicht verteidigen.');
  } else if (p.kind === K.Bucht) {
    const deep = Math.max(...p.cells.map((c) => -H(c)));
    facts.push(['Fläche', km2(p.area)]); compare(BAYS, p.area, 'groß');
    facts.push(['Öffnung zum Meer', `etwa ${about(p.width)} km breit`], ['Tiefste Stelle', `${tens(deep)} m`]);
    link('Teil von', touching([K.Meer, K.Ozean], 1)); link('Halbinseln am Rand', touching([K.Halbinsel]));
    text.push(cause(Cause.Riss) > 0.2 ? 'Zwei Platten sind hier auseinandergerückt, und das Meer ist in die Lücke gelaufen. Bewegen sie sich weiter, wird daraus in vielen Millionen Jahren ein Ozean.' : deep < 300 ? 'Die Bucht ist flach. Hier ist der Rand des Kontinents überflutet, bei niedrigerem Meer wäre sie trockenes Land.' : 'Die Bucht fällt schnell in große Tiefe ab, darum können auch große Wellen weit hineinlaufen.');
    text.push('In einer Bucht liegen Schiffe geschützter als an offener Küste, deshalb entstehen hier oft Häfen. Zum inneren Ende hin wird das Wasser zusammengedrückt, dort steigt die Flut am höchsten.');
  } else if (p.kind === K.Meerenge) {
    facts.push(['Schmalste Stelle', wide]); if (p.width > S.spacingKm * 1.05) compare(STRAITS, p.width, 'breit');
    const sill = -H(p.cell);
    facts.push(['Geringste Tiefe', `${tens(sill)} m`]);
    link('Verbindet', touching([K.Meer, K.Ozean, K.Bucht], 3)); link('Zwischen', touching([K.Kontinent, K.Insel, K.Halbinsel], 4));
    text.push(sill < 120 ? 'Das Wasser ist so flach, dass eine Eiszeit die Enge trockenlegen würde. Dann liegt das Meer rund 120 m tiefer. Über die Beringstraße kamen so Menschen und Tiere von Asien nach Amerika.' : 'Selbst in einer Eiszeit, wenn das Meer 120 m tiefer liegt, bleibt hier Wasser. Für Landtiere ist die Enge eine Grenze.', 'Schiffe müssen hier dicht am Ufer vorbei. Wer beide Seiten hält, kann Zoll verlangen oder den Weg sperren.');
  } else if (p.kind === K.Landenge) {
    facts.push(['Schmalste Stelle', wide]); if (p.width > S.spacingKm * 1.05) compare(NECKS, p.width, 'breit');
    link('Trennt', touching([K.Meer, K.Ozean, K.Bucht], 3));
    text.push('Über diese Brücke wandern Tiere, Pflanzen und Heere von einer Seite zur anderen, während sie die Tiere des Meeres trennt. Als sich vor rund drei Millionen Jahren Panama schloss, zogen Pumas nach Süden und Gürteltiere nach Norden.', 'Schiffe müssen einen langen Umweg fahren. Auf der Erde hat man deshalb durch Panama und Suez Kanäle gegraben.');
  } else if (p.kind === K.Hochebene) {
    facts.push(['Fläche', km2(p.area)]); compare(HIGHS, p.area, 'groß');
    facts.push(['Mittlere Höhe', `${tens(mean)} m`], ['Mittlere Temperatur', `${nf.format(Math.round(p.cells.reduce((a, c) => a + N.climate.sea[c] - 0.006 * Math.max(0, H(c)), 0) / p.cells.length))} °C`]);
    link('Gebirge', touching([K.Gebirge]));
    text.push(cause(Cause.Kollision) > 0.3 ? 'Zwei Kontinente haben sich ineinandergeschoben und die Kruste auf großer Fläche verdickt. Wie ein dicker Eisblock im Wasser ragt sie deshalb höher auf. So entstand Tibet.' : cause(Cause.Vulkanbogen, Cause.Inselbogen) > 0.3 ? 'Hier schiebt sich eine Platte unter die andere. Zwischen den Vulkanketten wurde das Land gehoben und mit Schutt und Asche eingeebnet, so wie der Altiplano in Bolivien.' : cause(Cause.Hotspot) > 0.2 || share((c) => N.land.volcano[c] === Volcano.Aktiv) > 0.05 ? 'Dünnflüssige Lava ist immer wieder über das Land gelaufen und hat Schicht auf Schicht gelegt, so wie im Hochland von Dekkan in Indien.' : 'Altes, eingeebnetes Land wurde langsam im Ganzen gehoben. Flüsse schneiden sich seitdem in seine Ränder ein, so wie der Colorado in den Grand Canyon.');
    text.push(`Je 1.000 m Höhe ist es etwa 6 °C kühler. ${mean > 2500 ? 'Die dünne Luft macht Fremden zu schaffen, Einheimische gewöhnen sich daran.' : 'In heißen Gegenden lebt es sich hier oben angenehmer als im Tiefland.'}`);
  } else if (p.kind === K.Tiefebene) {
    const under = share((c) => H(c) < 60);
    facts.push(['Fläche', km2(p.area)]); compare(LOWS, p.area, 'groß'); facts.push(['Mittlere Höhe', `${tens(mean)} m`]);
    link('Flüsse', touching([K.Fluss], 40).filter((q) => q.kind === K.Fluss).sort((a, b) => b.length - a.length).slice(0, 4));
    text.push('Flüsse haben hier über Millionen Jahre Sand und Schlamm abgelagert und das Land eingeebnet.', under > 0.3 ? 'Weite Teile liegen nur wenige Meter über dem Meer. Steigt es, geht hier als Erstes Land verloren.' : 'Wege, Felder und Städte finden leicht Platz. Heere allerdings auch, denn kaum ein Hindernis hält sie auf.');
  } else {
    const isles = [...new Set(p.cells.flatMap((c) => L.places.of(c).filter((q) => q.kind === K.Insel)))].sort((a, b) => b.area - a.area), hot = share((c) => w.f.cause[c] === Cause.Hotspot), arc = cause(Cause.Vulkanbogen, Cause.Inselbogen);
    facts.push(['Zahl der Inseln', nf.format(p.width)], ['Landfläche', km2(p.area)]); link('Größte Inseln', isles.slice(0, 5));
    text.push(hot > 0.3 ? 'Die Inseln sind Gipfel von Vulkanen über einer heißen Stelle im Erdmantel. Die Platte zieht darüber hinweg, darum reihen sie sich auf wie Hawaii.' : arc > 0.3 ? 'Die Inseln sitzen auf einem Bogen aus Vulkanen. Vor ihnen taucht eine Platte in die Tiefe ab, so wie bei Japan und Indonesien.' : 'Die Inseln sind die höchsten Teile von Land, das unter Wasser liegt. Zwischen ihnen ist das Meer oft flach.');
    text.push('Von einer Insel zur nächsten ist es nicht weit. So konnten Menschen in kleinen Booten ganze Ozeane besiedeln.');
  }
  return { facts, text };
}
