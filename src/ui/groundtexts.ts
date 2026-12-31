/** Wälder, Wüsten, Sümpfe und Meere zum Lesen: was dort wächst, woraus der Boden besteht und wie das Wasser ist */
import { LAPSE } from '../core/climate';
import { BIOME_NAMES, Biome } from '../core/land';
import type { Nature } from '../core/nature';
import { PlaceKind as K, type Place } from '../core/places';
import { Rock } from '../core/rocks';
import type { Sphere } from '../core/sphere';
import { R2D, toLonLat } from '../core/vec';
import type { World } from '../core/world';
import { nf } from './dom';

type Fact = [string, string];
type Ground = Pick<World, 'f' | 'sea'>;
export interface Told { facts: Fact[]; text: string[] }
export const two = (v: number) => nf.format(+v.toPrecision(2)), pct = (v: number) => `${nf.format(Math.round(v * 100))} %`;
export const deg = (v: number) => `${nf.format(Math.round(v))} °C`;
export const mean = (cells: number[], f: (c: number) => number) => cells.reduce((a, c) => a + f(c), 0) / cells.length;
/** Mittlere Wärme am Boden und wie weit Sommer und Winter davon abweichen */
export const warmth = (w: Ground, N: Nature, cells: number[]) => ({ t: mean(cells, (c) => N.climate.sea[c] - LAPSE * Math.max(0, w.f.height[c] - w.sea)), swing: mean(cells, (c) => N.climate.swing[c]) });
export const big = (v: number) => (v >= 1e9 ? `${two(v / 1e9)} Mrd.` : v >= 1e6 ? `${two(v / 1e6)} Mio.` : two(v));

/** Je Waldart: Höhe des Kronendachs und der größten Bäume in m, Bäume und Kohlenstoff in t je Hektar (Bäume, Boden), Licht am Boden */
export interface Wood { roof: number; top: number; trees: number; wood: number; soil: number; light: number; text: string; lore: string }
export const WOODS: Partial<Record<number, Wood>> = {
  [Biome.Regenwald]: { roof: 35, top: 60, trees: 400, wood: 120, soil: 125, light: 0.02, text: 'Es ist das ganze Jahr warm und nass. Die Nährstoffe stecken in den Pflanzen und kaum im Boden, deshalb werden gerodete Felder schnell karg.', lore: 'Die meisten Tiere leben oben im Kronendach, wo Licht, Blüten und Früchte sind. Stürzt ein Riese um, fällt Licht auf den Boden, und Schößlinge, die jahrelang gewartet haben, schießen in die Lücke.' },
  [Biome.Trockenwald]: { roof: 15, top: 25, trees: 250, wood: 60, soil: 100, light: 0.3, text: 'In der Trockenzeit werfen die Bäume ihr Laub ab, um Wasser zu sparen. Mit dem ersten Regen treiben sie neu aus.', lore: 'Viele Bäume blühen gerade dann, wenn sie kahl sind, weil Bienen und Vögel die Blüten so leichter finden. Dicke Rinde schützt sie vor den Bränden der Trockenzeit.' },
  [Biome.Hartlaub]: { roof: 8, top: 18, trees: 250, wood: 45, soil: 75, light: 0.4, text: 'Kleine, ledrige Blätter verlieren im trockenen Sommer kaum Wasser. Deshalb können die Bäume sie das ganze Jahr behalten.', lore: 'Feuer gehört hier dazu. Korkeichen überstehen es unter ihrer Rinde, manche Kiefern öffnen ihre Zapfen erst in der Hitze.' },
  [Biome.Laubwald]: { roof: 28, top: 40, trees: 280, wood: 57, soil: 95, light: 0.05, text: 'Das Laub der Bäume verrottet jedes Jahr zu Humus. Wo solche Wälder gerodet werden, entsteht gutes Ackerland.', lore: 'Im Frühling ist der Boden noch hell. Buschwindröschen und Bärlauch blühen in den wenigen Wochen, bevor das Laub oben schließt.' },
  [Biome.Mischwald]: { roof: 30, top: 45, trees: 350, wood: 60, soil: 120, light: 0.05, text: 'Laubbäume und Nadelbäume wachsen nebeneinander, weil die Winter kalt, aber die Sommer lang genug sind.', lore: 'Die Mischung macht den Wald zäh. Trifft ein Sturm oder ein Käfer die eine Art, füllen die anderen die Lücken.' },
  [Biome.Nadelwald]: { roof: 18, top: 28, trees: 490, wood: 64, soil: 344, light: 0.1, text: 'Nadeln überstehen Frost und Schnee, und die Bäume können im kurzen Sommer sofort wachsen. Der Boden ist sauer und für Felder schlecht.', lore: 'Im Boden steckt etwa fünfmal so viel Kohlenstoff wie in den Bäumen, denn in der Kälte verrotten Nadeln und Moos nur langsam.' },
};
/** Anteile der Waldarten, die häufigste zuerst */
export function woodShares(N: Nature, p: Place): [number, number][] {
  const n = new Map<number, number>();
  for (const c of p.cells) { const b = N.land.biome[c]; if (WOODS[b]) n.set(b, (n.get(b) ?? 0) + 1); }
  const all = [...n.values()].reduce((a, b) => a + b, 0) || 1;
  return [...n].map(([b, v]): [number, number] => [b, v / all]).sort((a, b) => b[1] - a[1]);
}
export function woodText(w: Ground, N: Nature, p: Place): Told {
  const shares = woodShares(N, p), facts: Fact[] = [], text: string[] = [], sum = (f: (x: Wood) => number) => shares.reduce((a, [b, v]) => a + v * f(WOODS[b]!), 0);
  if (!shares.length) return { facts, text };
  const main = WOODS[shares[0][0]]!, { t, swing } = warmth(w, N, p.cells), rain = mean(p.cells, (c) => N.climate.rain[c]), ha = p.area * 100;
  facts.push(['Waldart', shares.filter(([, v], i) => !i || v >= 0.05).slice(0, 3).map(([b, v]) => (v > 0.95 ? BIOME_NAMES[b] : `${BIOME_NAMES[b]} (${pct(v)})`)).join(', ')]);
  facts.push(['Bäume', `grob ${big(ha * sum((x) => x.trees))}`], ['Höhe der Kronen', `etwa ${main.roof} m, die größten Bäume ${main.top} m`], ['Licht am Boden', `rund ${pct(main.light)}`]);
  facts.push(['Regen im Jahr', `${nf.format(Math.round(rain / 10) * 10)} mm`], ['Temperatur', swing < 3 ? `das ganze Jahr um ${deg(t)}` : `${deg(t + swing)} im Sommer, ${deg(t - swing)} im Winter`]);
  text.push(main.text, main.lore);
  facts.push(['Kohlenstoff', `${two((ha * sum((x) => x.wood + x.soil)) / 1e9)} Mrd. t`]);
  if (t - swing < -22 && shares[0][0] === Biome.Nadelwald) text.push('Im Winter ist es so kalt, dass selbst Nadeln verdursten würden, weil die Wurzeln im Frost kein Wasser ziehen. Darum wachsen hier Lärchen, die ihre Nadeln im Herbst abwerfen, so wie in Ostsibirien.');
  if (rain > 1800 && shares[0][0] !== Biome.Regenwald) text.push('So viel Regen fällt auch auf die Wälder an der Westküste Nordamerikas. Dort hängen Moose von den Ästen, und auf umgestürzten Stämmen keimt die nächste Reihe Bäume.');
  return { facts, text };
}

export const Dune = { Sichel: 0, Quer: 1, Laengs: 2, Stern: 3 } as const;
export const DUNE_NAMES = ['Sicheldünen', 'Querdünen', 'Längsdünen', 'Sterndünen'];
const DUNE_TEXTS = [
  'Der Wind weht fast immer aus derselben Richtung, aber Sand ist knapp. Dann entstehen einzelne Sicheln, deren Spitzen mit dem Wind voraus zeigen. Kleine Sicheldünen sind die schnellsten, sie wandern bis zu 100 m im Jahr und begraben dabei Wege und Brunnen.',
  'Der Wind weht fast immer aus derselben Richtung, und Sand gibt es genug. Dann wachsen die Sicheln zu langen Wellen zusammen, die quer zum Wind liegen. Auf der Seite im Windschatten rutscht der Sand steil ab.',
  'Der Wind wechselt im Jahr zwischen zwei Richtungen. Dann ziehen sich die Dünen wie Bänder in die Mitte zwischen beiden. In der Sahara werden solche Dünen bis zu 300 km lang.',
  'Der Wind kommt mal von hier, mal von dort. Dann wandern die Dünen kaum, sondern wachsen in die Höhe und bekommen mehrere Arme. In der Badain Jaran in China sind sie bis zu 500 m hoch.'];
const WAYS = ['Osten', 'Nordosten', 'Norden', 'Nordwesten', 'Westen', 'Südwesten', 'Süden', 'Südosten'];
export interface Waste { kind: string; why: string; /** Anteile Sand, Kies, Fels */ sand: number; gravel: number; stone: number; dune: number; /** Dahin weht der Wind, 0 = Osten, gegen den Uhrzeiger, in Bogenmaß */ wind: number; hot: number; cold: number }
export function wasteOf(S: Sphere, w: Ground, N: Nature, p: Place): Waste {
  const k = N.climate, cells = p.cells, { t, swing } = warmth(w, N, cells), rain = mean(cells, (c) => k.rain[c]), H = w.f.height, lat = Math.abs(toLonLat(p.at)[1] * R2D);
  // Sand sammelt sich in Becken aus Sandstein, an steilen Hängen bleibt nur Fels
  const steep = mean(cells, (c) => { let v = 0; for (let q = S.off[c]; q < S.off[c + 1]; q++) v = Math.max(v, Math.abs(Math.max(w.sea, H[S.nb[q]]) - H[c])); return v; }), soft = cells.filter((c) => N.land.rock[c] === Rock.Sandstein).length / cells.length;
  const sand = Math.max(0.03, Math.min(0.55, 0.1 + soft * 0.3 + (110 - rain) / 900 + (450 - steep) / 3000)), stone = Math.max(0.1, Math.min(0.8 - sand / 2, 0.2 + steep / 1600)), e = mean(cells, (c) => k.east[c]), n = mean(cells, (c) => k.north[c]);
  // Gleichmäßig ist der Wind, wenn sich seine Richtungen im Mittel nicht aufheben
  const steady = Math.hypot(e, n), dune = steady > 0.42 ? (sand > 0.2 ? Dune.Quer : Dune.Sichel) : steady > 0.22 ? Dune.Laengs : Dune.Stern;
  let cool = 0, shore = 0;
  for (const c of cells) for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; if (H[m] <= w.sea && !N.rivers.lake[m]) { shore++; if (k.current[m] < -1) cool++; } }
  const [kind, why] = t < 8 && t - swing < 0 ? ['Kältewüste', 'Im Winter liegt Frost, und manchmal fällt etwas Schnee auf den Sand, so wie in der Gobi. Weit weg vom Meer oder hinter Gebirgen kommt kaum noch feuchte Luft an.']
    : cool > cells.length * 0.12 ? ['Küstenwüste', 'Vor der Küste zieht kaltes Wasser vorbei. Die Luft darüber kühlt ab und kann nicht aufsteigen, darum regnet es fast nie. Dafür zieht oft Nebel ins Land. In der Namib trinken Käfer die Tropfen, die sich auf ihrem Rücken sammeln.']
    : mean(cells, (c) => k.shadow[c]) > 0.42 ? ['Wüste im Regenschatten', 'Gebirge fangen den Regen ab, und dahinter sinkt die Luft warm und trocken herab. Das Tal des Todes in Kalifornien liegt so hinter mehreren Bergketten.']
    : lat < 36 ? ['Wendekreiswüste', 'Am Äquator steigt warme Luft auf und regnet ab. Hier sinkt sie wieder herunter, trocken und heiß. Auf der Erde liegen Sahara, Arabien und das Innere Australiens in diesem Gürtel.']
    : ['Binnenwüste', 'Der Weg vom Meer ist so weit, dass die Wolken unterwegs leer geregnet sind, so wie in der Taklamakan.'];
  return { kind, why, sand, stone, gravel: 1 - sand - stone, dune, wind: Math.atan2(n, e), hot: t + swing, cold: t - swing };
}
/** Himmelsrichtung, in die der Wind weht */
export const windWay = (x: Waste) => WAYS[(Math.round(x.wind / (Math.PI / 4)) + 8) % 8];
export function wasteText(x: Waste): Told {
  const facts: Fact[] = [['Art', x.kind], ['Boden', `${pct(x.sand)} Sand, ${pct(x.gravel)} Kies, ${pct(x.stone)} Fels`], ['Dünen', x.dune === Dune.Stern ? DUNE_NAMES[x.dune] : `${DUNE_NAMES[x.dune]}, ${x.dune === Dune.Laengs ? 'gestreckt' : 'wandern'} nach ${windWay(x)}`], ['Temperatur', `${deg(x.hot)} im Sommer, ${deg(x.cold)} im Winter`]];
  const text = [x.why, DUNE_TEXTS[x.dune]];
  text.push(x.hot > 24 ? `Am Tag wird es im Sommer noch gut 10 °C heißer als im Mittel, nachts stürzt die Temperatur ab, weil keine Wolken die Wärme halten. Karawanen ziehen deshalb in der Nacht und am frühen Morgen.` : 'Ohne Wolken strahlt der Boden seine Wärme jede Nacht ins All ab. Zwischen Mittag und Morgengrauen liegen oft 20 °C.');
  text.push(x.sand < 0.2 ? 'Fast überall liegt nackter Fels oder Kies. Den feinen Sand hat der Wind längst fortgetragen, zurück bleibt ein Pflaster aus Steinen, das den Boden darunter schützt.' : 'Zwischen den Dünen liegt Kies. Helle Rinnen darin sind Wadis, trockene Täler, durch die nach seltenem Regen plötzlich eine Flut schießt.');
  return { facts, text };
}

export const Marsh = { Hochmoor: 0, Niedermoor: 1, Frost: 2, Sumpfwald: 3, Mangrove: 4, Marsch: 5, Aue: 6 } as const;
export const MARSH_NAMES = ['Hochmoor', 'Niedermoor', 'Moor im Dauerfrost', 'Tropischer Sumpfwald', 'Mangroven', 'Salzmarsch', 'Überschwemmungsland am Strom'];
/** Torf wächst in mm je Jahr. In den Tropen fällt viel Holz an, im Frost wächst wenig. Auen spülen ihren Torf fort. */
const GROW = [0.8, 0.5, 0.35, 1, 0.6, 0.3, 0.05];
const MARSH_TEXTS = [
  'Das Moor lebt nur vom Regen. Torfmoose saugen ihn auf wie ein Schwamm und wachsen oben weiter, während sie unten absterben. So wölbt sich der Boden im Lauf der Jahrtausende über das Land ringsum. Das Wasser ist sauer und arm, darum fängt der Sonnentau Fliegen.',
  'Flüsse und Grundwasser tränken den Boden und bringen Nährstoffe mit. Darum wachsen hier Schilf, Seggen und Erlen, und Wasservögel finden reichlich Nahrung. Entwässert man das Land, gibt es fette Weiden, doch der Boden sackt jedes Jahr ein Stück ab.',
  'Unter dem Moos bleibt der Boden das ganze Jahr gefroren, das Schmelzwasser kann nicht versickern. Eislinsen drücken Hügel aus Torf nach oben, die Palsas. Im Sommer ist das Land ein Labyrinth aus Tümpeln und voller Mücken, im Winter trägt es Schlitten.',
  'Die Bäume stehen monatelang im Wasser. Viele stützen sich auf Bretter- und Stelzwurzeln. Gefallene Blätter färben das Wasser dunkel wie Tee, und weil darin kaum Sauerstoff ist, verrottet das Holz nicht. Der größte solche Sumpf der Erde liegt im Kongobecken.',
  'Die Bäume stehen im Salzwasser und atmen mit Wurzeln, die bei Ebbe aus dem Schlamm ragen. Zwischen ihnen wachsen Jungfische auf, und das Dickicht bricht Sturmwellen, bevor sie das Land erreichen.',
  'Bei Sturmflut läuft Meerwasser über das Land und lässt Schlick zurück. So wächst der Boden Schicht um Schicht. Wer ihn eindeicht, bekommt fruchtbare Felder, muss sie aber für immer gegen das Meer verteidigen.',
  'Ein großer Strom tritt jedes Jahr über die Ufer und verwandelt das Land für Monate in einen See, so wie im Sudd am Nil oder im Pantanal. Danach bleibt Schlamm zurück, auf dem Gras für riesige Herden wächst.'];
export interface Bog { kind: number; /** Dicke des Torfs in m */ peat: number; /** Alter der untersten Schicht in Jahren */ age: number; carbon: number }
export function bogOf(S: Sphere, w: Ground, N: Nature, p: Place): Bog {
  const { t, swing } = warmth(w, N, p.cells), rain = mean(p.cells, (c) => N.climate.rain[c]), n = p.cells.length;
  const coast = p.cells.filter((c) => { for (let q = S.off[c]; q < S.off[c + 1]; q++) if (w.f.height[S.nb[q]] <= w.sea && !N.rivers.lake[S.nb[q]]) return w.f.height[c] - w.sea < 60; return false; }).length / n, stream = Math.max(...p.cells.map((c) => N.rivers.flow[c]));
  const kind = coast > 0.5 ? (t - swing > 15 ? Marsh.Mangrove : Marsh.Marsch) : t < -1 ? Marsh.Frost : stream > 6000 && t > 5 ? Marsh.Aue : t > 19 ? Marsh.Sumpfwald : rain > 650 && stream < 1500 ? Marsh.Hochmoor : Marsh.Niedermoor;
  // Nach dem Ende der Eiszeit begannen die meisten Moore zu wachsen
  const age = Math.round((4000 + ((p.cell * 0.618) % 1) * 7000) / 500) * 500, peat = (age * GROW[kind]) / 1000;
  // Hugelius und andere 2020: 2,5 m Torf im Norden speichern rund 115 kg Kohlenstoff je m²
  return { kind, peat, age, carbon: (p.area * 1e6 * peat * 46) / 1000 };
}
export function bogText(x: Bog): Told {
  const facts: Fact[] = [['Art', MARSH_NAMES[x.kind]]], text = [MARSH_TEXTS[x.kind]];
  if (x.peat < 1) return { facts, text };
  facts.push(['Torf', `rund ${two(x.peat)} m dick`], ['Älteste Schicht', `etwa ${nf.format(x.age)} Jahre alt`], ['Kohlenstoff', `${two(x.carbon / 1e9)} Mrd. t`]);
  text.push(`Der Torf wächst nur etwa ${nf.format(GROW[x.kind])} mm im Jahr. Er bewahrt, was hineinfällt: Blütenstaub, Holz, Waffen und sogar Menschen. Getrocknet brennt er wie Kohle, und nach Millionen Jahren unter Druck wird er zu Kohle.`);
  text.push('Moore bedecken auf der Erde nur etwa 3 % des Landes, speichern aber mehr Kohlenstoff als alle Wälder in ihren Bäumen.');
  return { facts, text };
}

export interface Water { /** Oberfläche im Sommer und Winter in °C */ summer: number; winter: number; /** Gramm je Liter */ salt: number; /** Anteil mit Eis im Winter */ ice: number; /** Anteil des Randes, an dem anderes Meer liegt */ open: number; /** Fast rundum von Land umgeben */ shut: boolean }
/** Überschuss an Süßwasser im offenen Meer: Verdunstung gegen Regen */
export const openSalt = (warm: number, rain: number) => 34.8 + (900 + 12 * Math.max(0, warm - 10) - rain) / 900;
export function waterOf(S: Sphere, w: Ground, N: Nature, p: Place): Water {
  const k = N.climate, mine = new Set(p.cells), { to, flow, lake } = N.rivers, H = w.f.height, warm = (c: number) => k.sea[c] + k.current[c];
  let land = 0, sea = 0, river = 0;
  for (const c of p.cells) for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; if (H[m] > w.sea) { land++; if (to[m] === c) river += flow[m]; } else if (!mine.has(m) && !lake[m]) sea++; }
  const open = sea / Math.max(1, sea + land), t = mean(p.cells, warm), rain = mean(p.cells, (c) => k.rain[c]), swing = mean(p.cells, (c) => k.swing[c]) * 0.6, shut = p.kind === K.Meer && open < 0.12;
  // Ein Binnenmeer mischt sich kaum mit dem Ozean: Flüsse machen es süßer wie die Ostsee, Hitze salziger wie das Rote Meer
  const gain = rain + (river * 31536) / p.area - (900 + 12 * Math.max(0, t - 10)), salt = shut ? Math.max(7, Math.min(41, 35 - gain * (gain > 0 ? 0.02 : 0.0045))) : Math.max(30, Math.min(37.5, openSalt(t, rain)));
  return { summer: Math.max(-1.8, t + swing), winter: Math.max(-1.8, t - swing), salt, ice: p.cells.filter((c) => warm(c) - k.swing[c] * 0.6 < -1.8).length / p.cells.length, open, shut };
}
const LIKE_SALT: [number, string][] = [[8, 'die Ostsee'], [18, 'das Schwarze Meer'], [32, 'die Hudson Bay'], [35, 'der Atlantik'], [38, 'das Mittelmeer'], [40, 'das Rote Meer']];
export function waterText(x: Water, p: Place): Told {
  const facts: Fact[] = [], text: string[] = [], near = LIKE_SALT.reduce((a, b) => (Math.abs(b[0] - x.salt) < Math.abs(a[0] - x.salt) ? b : a));
  if (p.kind === K.Meer) facts.push(['Art', x.shut ? 'Binnenmeer' : 'Randmeer']);
  facts.push(['Oberfläche', x.summer - x.winter < 3 ? `das ganze Jahr um ${deg((x.summer + x.winter) / 2)}` : `${deg(x.summer)} im Sommer, ${deg(x.winter)} im Winter`], ['Salz', `etwa ${nf.format(Math.round(x.salt))} g je Liter${p.kind === K.Meer ? `, etwa wie ${near[1]}` : ''}`]);
  if (x.ice > 0.02) facts.push(['Eis im Winter', x.ice > 0.95 ? 'überall' : `auf ${pct(x.ice)} der Fläche`]);
  if (p.kind === K.Meer) text.push(x.shut ? (x.open < 0.005 ? 'Dieses Meer hat keine Verbindung zum Ozean. Es ist ein Rest eines alten Ozeans, der zwischen den Kontinenten eingeschlossen wurde, so wie das Kaspische Meer.' : 'Land schließt dieses Meer fast ganz ein, nur schmale Tore führen hinaus. Ebbe und Flut sind darin kaum zu spüren. Wer die Tore hält, beherrscht den Handel des ganzen Meeres, so wie am Bosporus und in Gibraltar.') : 'Es ist zum Ozean hin offen, deshalb gleicht sich das Wasser aus. Die Flut kommt vom Ozean herein und kann sich in Buchten weit aufstauen.');
  if (x.shut) text.push(x.salt < 28 ? 'Flüsse und Regen bringen mehr Wasser, als verdunstet. Das leichte, süßere Wasser schwimmt oben und strömt hinaus, schweres Salzwasser kriecht am Grund herein. Weil sich die Schichten kaum mischen, fehlt in der Tiefe oft der Sauerstoff.' : x.salt > 36 ? 'Es verdunstet mehr Wasser, als Regen und Flüsse nachliefern. Ohne Nachschub vom Ozean würde der Spiegel sinken. Das Mittelmeer trocknete vor fast 6 Mio. Jahren so weit aus, dass mächtige Salzlager zurückblieben.' : 'Regen, Flüsse und Verdunstung halten sich ungefähr die Waage.');
  if (x.ice > 0.3) text.push('Im Winter friert ein großer Teil zu. Meerwasser gefriert erst bei etwa −1,8 °C, und das Eis stößt dabei Salz aus. Das schwere, kalte Wasser sinkt ab und treibt die Strömung am Meeresgrund an.');
  return { facts, text };
}
