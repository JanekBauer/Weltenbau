/** Gletscher, Grasland, Tundra und Korallenriffe: Texte und Zeichnungen */
import type { Session } from '../app/session';
import { BIOME_NAMES, Biome } from '../core/land';
import type { Nature } from '../core/nature';
import { PlaceKind as K, type Place } from '../core/places';
import { mulberry32 } from '../core/random';
import { RADIUS_KM, type Sphere } from '../core/sphere';
import { R2D, dot, norm, toLonLat, type Vec3 } from '../core/vec';
import type { World } from '../core/world';
import { nf } from './dom';
import { big, deg, mean, two, warmth, type Told } from './groundtexts';
import { el, f1, figure, frame, swatch, word } from './groundviews';
import { alike } from './places';

type Ground = Pick<World, 'f' | 'sea'>;
const W = 320, like = (list: [number, string][], v: number, w: string) => { const t = alike(list, v, w); return t ? `, ${t}` : ''; };
/** Monate, in denen es im Mittel wärmer ist als `t` */
const mild = (m: number, swing: number, t: number) => { const x = (t - m) / Math.max(0.1, swing); return x >= 1 ? 0 : x <= -1 ? 12 : Math.max(1, Math.round((Math.acos(x) / Math.PI) * 12)); };

/* ---------- Eis ---------- */
/** Eis fließt unter seinem Gewicht auseinander. Darum hängt die Dicke fast nur an der Breite: rund 3,4 m mal Wurzel aus dem Abstand zum Rand in m (Nye). Für Grönland ergibt das 2.900 m, gemessen sind gut 3.000 m. */
const thick = (m: number) => 3.4 * Math.sqrt(Math.max(0, m));
export interface Ice { /** Dicke in der Mitte in m */ deep: number; /** km³ */ volume: number; /** So viele m stiege das Meer, wenn alles schmilzt */ rise: number; /** Anteil der Zellen am Meer */ shore: number }
export function iceOf(S: Sphere, w: Ground, N: Nature, p: Place): Ice {
  const deep = thick(Math.sqrt(p.area / Math.PI) * 1000), volume = (p.area * deep * (2 / 3)) / 1000, H = w.f.height;
  const shore = p.cells.filter((c) => { for (let q = S.off[c]; q < S.off[c + 1]; q++) if (H[S.nb[q]] <= w.sea && !N.rivers.lake[S.nb[q]]) return true; return false; }).length / p.cells.length;
  return { deep, volume, rise: (volume * 917) / 361e6, shore };
}
const ICES: [number, string][] = [[3100, 'der Vatnajökull auf Island'], [2.9e6, 'auf Grönland'], [30e6, 'in der Antarktis']];
function iceText(S: Sphere, w: Ground, N: Nature, p: Place): Told {
  const x = iceOf(S, w, N, p), { t, swing } = warmth(w, N, p.cells), sheet = p.area > 50000, facts: Told['facts'] = [['Art', sheet ? 'Eisschild' : 'Eiskappe'], ['Dicke in der Mitte', `etwa ${two(x.deep)} m`], ['Eismenge', `${big(x.volume)} km³${like(ICES, x.volume, 'viel')}`], ['Wenn alles schmilzt', x.rise >= 0.1 ? `steigt das Meer um ${two(x.rise)} m` : `steigt das Meer um ${two(x.rise * 100)} cm`], ['Temperatur', `${deg(t + swing)} im Sommer, ${deg(t - swing)} im Winter`]];
  const text = ['Hier fällt mehr Schnee, als im Sommer taut. Jahr für Jahr drückt neuer Schnee den alten zu Eis zusammen. Unter seinem eigenen Gewicht fließt das Eis langsam zum Rand, wie sehr zäher Honig.'];
  if (x.deep > 1500) text.push(`Das Gewicht drückt den Fels darunter um rund ${two(x.deep * 0.28)} m in die Tiefe. Schmilzt das Eis, hebt sich das Land über Jahrtausende wieder, so wie heute noch in Skandinavien.`);
  if (x.shore > 0.15) text.push('Wo das Eis das Meer erreicht, brechen Eisberge ab. Nur etwa ein Zehntel von ihnen ragt aus dem Wasser. Der Rest ist für Schiffe unsichtbar.');
  else text.push('Am Rand schieben die Gletscher Geröll vor sich her und lassen es als Wall liegen. Ihr Schmelzwasser speist im Sommer die Flüsse, gerade wenn es sonst trocken ist.');
  text.push('Im Eis stecken Luftblasen, Staub und Asche von Vulkanen. Schicht für Schicht lässt sich daran ablesen, wie warm es früher war und wann ein Vulkan ausbrach.');
  return { facts, text };
}
function iceView(s: Session, p: Place): HTMLElement[] {
  if (p.path.length < 2) return [];
  const S = s.sphere, H = s.world.f.height, sea = s.world.sea, sharp = (RADIUS_KM / S.spacingKm) ** 2 * 1.5, n = 80, half = Math.sqrt(p.area / Math.PI) * 1000;
  const up = Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * (p.path.length - 1), k = Math.min(p.path.length - 2, Math.floor(t)), d = norm([0, 1, 2].map((j) => p.path[k][j] + (p.path[k + 1][j] - p.path[k][j]) * (t - k)) as Vec3), c = S.locate(...d); let v = 0, g = 0; for (const m of [c, ...S.nb.subarray(S.off[c], S.off[c + 1])]) { const e = Math.exp((dot(S.at(m), d) - 1) * sharp); v += e * H[m]; g += e; } return Math.max(20, v / g - sea); });
  const rock = up.map((v, i) => v - thick(half * (1 - Math.abs((2 * i) / n - 1)))), hi = Math.max(...up) * 1.15, lo = Math.min(-200, ...rock) * 1.1, T = 10, B = 122, y = (v: number) => T + ((hi - v) / (hi - lo)) * (B - T), x = (i: number) => (i / n) * W, line = (l: number[]) => l.map((v, i) => `${f1(x(i))} ${f1(y(v))}`).join('L');
  const svg = frame(130, `Schnitt durch das Eis, in der Mitte etwa ${two(iceOf(S, s.world, s.nature!, p).deep)} m dick`);
  svg.append(el('rect', { width: W, height: 130, fill: '#dfecf1' }), el('path', { d: `M${line(up)}L${[...rock].map((v, i) => `${f1(x(i))} ${f1(y(v))}`).reverse().join('L')}Z`, fill: '#a9d2e6' }));
  for (const t of [0.25, 0.5, 0.75]) svg.append(el('path', { d: `M${line(up.map((v, i) => v + (rock[i] - v) * t))}`, fill: 'none', stroke: '#6fa9c8', 'stroke-width': 0.8 }));
  svg.append(el('path', { d: `M0 130L${line(rock)}L${W} 130Z`, fill: '#7d6a5a' }), el('path', { d: `M${line(up)}`, fill: 'none', stroke: '#ffffff', 'stroke-width': 3 }), el('path', { d: `M0 ${f1(y(0))}H${W}`, stroke: '#1d4f68', 'stroke-width': 1.2, 'stroke-dasharray': '4 4' }), word(4, y(0) - 4, 'Meeresspiegel', { fill: '#143a5c', stroke: '#dfecf1', 'stroke-width': 3, 'paint-order': 'stroke' }));
  return [figure(svg, swatch('#a9d2e6', 'Eis'), swatch('#7d6a5a', 'Fels'))];
}

/* ---------- Grasland ---------- */
interface Grass { high: number; root: number; text: string; lore: string }
const GRASS: Record<number, Grass> = {
  [Biome.Savanne]: { high: 2, root: 1.5, text: 'Regen fällt nur in einer Hälfte des Jahres. In der anderen verdorrt das Gras, und Feuer laufen darüber. Einzelne Bäume überstehen das mit dicker Rinde und tiefen Wurzeln.', lore: 'Große Herden ziehen dem Regen hinterher. Weil sie fressen, zertreten und düngen, halten sie das Land offen. Ohne sie und ohne Feuer würde in vielen Savannen Wald wachsen.' },
  [Biome.Steppe]: { high: 0.4, root: 1, text: 'Für Bäume ist es zu trocken. Das Gras ist kurz und wächst in Büscheln, nach dem Regen im Frühling blüht für wenige Wochen alles.', lore: 'Ackerbau lohnt sich selten, für Herden reicht es. Wer hier lebt, zieht mit Pferden und Schafen von Weide zu Weide. In Eurasien reicht so ein Gürtel von der Donau bis in die Mongolei, über ihn liefen Reiterheere und Karawanen.' },
  [Biome.Grasland]: { high: 1.8, root: 2.8, text: 'Es regnet genug für hohes, dichtes Gras. Sein größter Teil wächst im Boden: Die Wurzeln reichen tiefer hinab, als die Halme hoch sind.', lore: 'Abgestorbene Wurzeln werden zu Humus, so entsteht Schwarzerde. Aus der Prärie Nordamerikas und der Ukraine wurden deshalb Kornkammern. Der zähe Wurzelfilz lässt sich aber erst mit einem Pflug aus Eisen aufbrechen.' },
};
function grassText(w: Ground, N: Nature, p: Place): Told {
  const b = N.land.biome[p.cell], g = GRASS[b] ?? GRASS[Biome.Grasland], { t, swing } = warmth(w, N, p.cells), rain = mean(p.cells, (c) => N.climate.rain[c]), herd = p.area * Math.max(1.5, Math.min(90, 100 * (rain / 900) ** 2));
  return { facts: [['Art', b === Biome.Grasland ? 'Prärie' : BIOME_NAMES[b]], ['Gras', `bis ${nf.format(g.high)} m hoch, Wurzeln bis ${nf.format(g.root)} m tief`], ['Regen im Jahr', `${nf.format(Math.round(rain / 10) * 10)} mm`], ['Temperatur', swing < 3 ? `das ganze Jahr um ${deg(t)}` : `${deg(t + swing)} im Sommer, ${deg(t - swing)} im Winter`], ['Weide', `reicht grob für ${big(herd)} Rinder`]], text: [g.text, g.lore] };
}
function grassView(biome: number, seed: number): HTMLElement[] {
  const g = GRASS[biome];
  if (!g) return [];
  const H = 150, r = mulberry32(seed), tree = biome === Biome.Savanne, tall = tree ? 5.4 : 2.6, px = H / (tall + g.root + 0.35), G = tall * px, svg = frame(H, `Gras bis ${nf.format(g.high)} m hoch, Wurzeln bis ${nf.format(g.root)} m tief`), right = W - 34;
  svg.append(el('rect', { width: W, height: G, fill: '#dfecf1' }), el('rect', { y: G, width: W, height: H - G, fill: tree ? '#a8623d' : biome === Biome.Steppe ? '#9a7a50' : '#4b3a30' }));
  if (tree) for (const [x, m] of [[70, 5], [225, 4.2]]) { const t = m * px; svg.append(el('path', { d: `M${x} ${f1(G)}L${x - 1} ${f1(G - t * 0.55)}L${x - 17} ${f1(G - t * 0.8)}M${x - 1} ${f1(G - t * 0.55)}L${x + 16} ${f1(G - t * 0.82)}`, fill: 'none', stroke: '#6a503c', 'stroke-width': 3 }), el('ellipse', { cx: x, cy: f1(G - t * 0.86), rx: 36, ry: 7, fill: '#78883f' }), el('ellipse', { cx: x + 8, cy: f1(G - t * 0.93), rx: 24, ry: 5, fill: '#8d9a4b' })); }
  const blades = biome === Biome.Steppe ? 26 : 60, tones = tree ? ['#c2a044', '#b08d38', '#d3b65c'] : biome === Biome.Steppe ? ['#a8a058', '#8f8c48', '#bdb26a'] : ['#7f9440', '#98a84c', '#a89a45'];
  for (let i = 0; i < blades; i++) {
    const x = 4 + r() * (right - 8), c = tones[Math.floor(r() * 3)];
    for (let k = 0; k < 4; k++) { const m = g.high * (0.55 + r() * 0.45) * px, l = (r() - 0.5) * m * 0.45; svg.append(el('path', { d: `M${f1(x)} ${f1(G + 1)}Q${f1(x + l * 0.2)} ${f1(G - m * 0.6)} ${f1(x + l)} ${f1(G - m)}`, fill: 'none', stroke: c, 'stroke-width': 1.1 })); }
    for (let k = 0; k < 3; k++) { const m = g.root * (0.35 + r() * 0.65) * px, l = (r() - 0.5) * 16; svg.append(el('path', { d: `M${f1(x)} ${f1(G)}Q${f1(x + l)} ${f1(G + m * 0.5)} ${f1(x + l * 0.6)} ${f1(G + m)}`, fill: 'none', stroke: '#e6d3b0', 'stroke-width': 0.7, opacity: 0.75 })); }
  }
  const man = 1.75 * px, x = right - 14; svg.append(el('circle', { cx: x, cy: f1(G - man + 3), r: f1(man * 0.09 + 1), fill: '#a3195b' }), el('path', { d: `M${x} ${f1(G)}V${f1(G - man * 0.76)}`, stroke: '#a3195b', 'stroke-width': f1(man * 0.17), 'stroke-linecap': 'round' }));
  for (let m = -Math.floor(g.root); m < tall; m++) if (m && (!tree || m % 2 === 0 || m < 0)) { const y = G - m * px; svg.append(el('path', { d: `M${right} ${f1(y)}h5`, stroke: m < 0 ? '#f3e6cf' : '#46606d' }), word(W - 2, y + 4, `${nf.format(Math.abs(m))} m`, { 'text-anchor': 'end', ...(m < 0 ? { fill: '#f3e6cf' } : {}) })); }
  return [figure(svg, swatch('#a3195b', 'Mensch zum Vergleich'))];
}

/* ---------- Tundra ---------- */
/** Mit jedem Grad unter null reicht der Frost etwa 40 m tiefer, denn nach unten wird die Erde um 25 °C je Kilometer wärmer. */
export interface Frost { deep: number; thaw: number; months: number; night: number }
export function frostOf(w: Ground, N: Nature, p: Place): Frost {
  const { t, swing } = warmth(w, N, p.cells), lat = Math.abs(toLonLat(p.at)[1] * R2D), tilt = 23.44, x = Math.sin((90 - lat) / R2D) / Math.sin(tilt / R2D);
  return { deep: t < -1 ? Math.min(1500, -t * 40) : 0, thaw: Math.min(2, 0.25 + 0.08 * Math.max(0, t + swing)), months: mild(t, swing, 5), night: lat > 90 - tilt ? Math.round((365 / Math.PI) * Math.acos(Math.min(1, x))) : 0 };
}
function tundraText(w: Ground, N: Nature, p: Place): Told {
  const x = frostOf(w, N, p), { t, swing } = warmth(w, N, p.cells), facts: Told['facts'] = [['Temperatur', `${deg(t + swing)} im Sommer, ${deg(t - swing)} im Winter`], ['Dauerfrost', x.deep ? `bis etwa ${two(x.deep)} m tief` : 'nur stellenweise'], ['Auftauschicht', `im Sommer rund ${nf.format(+x.thaw.toFixed(1))} m`], ['Zeit zum Wachsen', x.months ? `etwa ${x.months === 1 ? 'ein Monat' : `${x.months} Monate`}` : 'nur wenige Wochen']];
  if (x.night > 3) facts.push(['Mitternachtssonne', `rund ${nf.format(x.night)} Tage im Jahr`]);
  const text = ['Für Bäume ist der Sommer zu kurz und der Boden zu kalt. Moose, Flechten, Gräser und Zwergbirken wachsen flach am Boden, wo der Wind sie nicht erreicht. Der größte Teil jeder Pflanze steckt in der Erde.'];
  if (x.deep) text.push('Im Winter reißt der gefrorene Boden auf, im Sommer läuft Wasser in die Spalten und gefriert. So wachsen Eiskeile, und von oben sieht das Land aus wie ein Netz aus Vielecken. Häuser und Wege sinken ein, wenn der Frost darunter taut.');
  if (x.night > 3) text.push('Im Sommer geht die Sonne wochenlang nicht unter. Dann blüht alles auf einmal, und Zugvögel brüten hier, weil es Mücken im Überfluss gibt. Im Winter bleibt es genauso lange dunkel.');
  text.push('Im Dauerfrost bleiben tote Tiere Jahrtausende erhalten, in Sibirien sogar Mammuts mit Haut und Haar. Ihr Elfenbein wird bis heute gesammelt.');
  return { facts, text };
}
function tundraView(x: Frost, seed: number): HTMLElement[] {
  const H = 132, G = 34, thaw = 26, r = mulberry32(seed), svg = frame(H, `Schnitt durch den Boden, im Sommer tauen ${nf.format(+x.thaw.toFixed(1))} m auf`), right = W - 104;
  svg.append(el('rect', { width: right, height: G, fill: '#dfecf1' }), el('rect', { y: G, width: right, height: H - G, fill: x.deep ? '#8fa9b3' : '#8b7a62' }), el('path', { d: `M0 ${G}H${right}V${G + thaw}${Array.from({ length: 12 }, (_, i) => `Q${f1(right - (i + 0.5) * (right / 12))} ${G + thaw + (i % 2 ? 6 : -5)} ${f1(right - (i + 1) * (right / 12))} ${G + thaw}`).join('')}Z`, fill: '#6b5138' }));
  for (let i = 0; i < 46; i++) { const a = r() * right, b = G + 6 + r() * (H - G - 10); svg.append(el('circle', { cx: f1(a), cy: f1(b), r: f1(0.7 + r() * 1.4), fill: b > G + thaw ? '#d9e6ea' : '#a08a6c', opacity: 0.8 })); }
  if (x.deep) for (const q of [0.2, 0.52, 0.84]) { const c = q * right; svg.append(el('path', { d: `M${f1(c - 11)} ${G + thaw - 1}Q${f1(c - 4)} ${G + thaw + 28} ${f1(c)} ${H - 12}Q${f1(c + 4)} ${G + thaw + 28} ${f1(c + 11)} ${G + thaw - 1}Z`, fill: '#e4f3f9', stroke: '#b2d3e0', 'stroke-width': 0.8 }), el('ellipse', { cx: f1(c), cy: G + 1, rx: 13, ry: 2.6, fill: '#3f7391' })); }
  for (let i = 0; i < 26; i++) { const a = r() * right, k = 4 + r() * 5; svg.append(r() < 0.6 ? el('ellipse', { cx: f1(a), cy: G, rx: f1(k), ry: f1(k * 0.45), fill: ['#8a8f4a', '#b0673f', '#6f7f4a'][Math.floor(r() * 3)] }) : el('path', { d: `M${f1(a)} ${G}l-2 -${f1(k)}M${f1(a)} ${G}l1 -${f1(k * 1.3)}M${f1(a)} ${G}l3 -${f1(k)}`, stroke: '#7f8a48', 'stroke-width': 1 })); }
  svg.append(word(right + 6, G + 18, `taut auf, ${nf.format(+x.thaw.toFixed(1))} m`), word(right + 6, G + thaw + 34, x.deep ? 'Dauerfrost' : 'kaum Frost'), ...(x.deep ? [word(right + 6, G + thaw + 50, `bis ${two(x.deep)} m`)] : []));
  return [figure(svg, ...(x.deep ? [swatch('#e4f3f9', 'Eiskeil')] : []))];
}

/* ---------- Riffe ---------- */
export const CORAL = ['Saumriff', 'Barriereriff', 'Atoll'];
/** Ein Riff nah am Land ist ein Saumriff, liegt viel davon draußen im flachen Wasser, ein Barriereriff */
export function coralOf(S: Sphere, w: Ground, p: Place): number {
  if (p.width) return 2;
  let near = 0;
  for (const c of p.cells) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (w.f.height[S.nb[q]] > w.sea) { near++; break; }
  return near / p.cells.length > 0.7 ? 0 : 1;
}
const REEFS: [number, string][] = [[300, 'das Belize-Riff'], [1000, 'das Mesoamerikanische Riff'], [1500, 'das Riff um Neukaledonien'], [2300, 'das Große Barriereriff']];
function coralText(S: Sphere, w: Ground, N: Nature, p: Place): Told {
  const kind = coralOf(S, w, p), k = N.climate, t = mean(p.cells, (c) => k.sea[c] + k.current[c]), swing = mean(p.cells, (c) => k.swing[c]) * 0.6, long = Math.max(p.length, S.spacingKm * Math.sqrt(p.cells.length)), facts: Told['facts'] = [['Art', CORAL[kind]]];
  if (kind < 2) facts.push(['Länge', `etwa ${two(long)} km${like(REEFS, long, 'lang')}`]);
  facts.push(['Wasser', swing < 1.5 ? `das ganze Jahr um ${deg(t)}` : `${deg(t + swing)} im Sommer, ${deg(t - swing)} im Winter`]);
  const text = ['Winzige Korallentiere bauen das Riff aus Kalk. In ihnen leben Algen, die Licht brauchen, darum wächst es nur in klarem, flachem Wasser, das selten kälter als 18 °C wird. Vor schlammigen Flussmündungen fehlt es.'];
  text.push(kind === 0 ? 'Das Riff wächst dicht vor der Küste. Es bricht die Brandung und schützt den Strand. Schiffe brauchen eine Lücke im Riff, und gegenüber von solchen Lücken liegen oft die Häfen.' : kind === 1 ? 'Zwischen Riff und Küste liegt eine ruhige Lagune, in der auch kleine Boote sicher fahren. An der Außenkante fällt der Boden steil ab. Wer die Durchfahrten nicht kennt, läuft auf.' : 'Hier stand einst ein Vulkan. Er sank langsam ins Meer, während die Korallen an seinem Rand nach oben weiterwuchsen. Übrig blieb ein Ring um eine Lagune. Charles Darwin hat das als Erster so erklärt.');
  text.push('Riffe bedecken weniger als ein Prozent des Meeresbodens, doch etwa ein Viertel aller Arten im Meer lebt an ihnen.');
  if (t + swing > 29.5) text.push('Im Sommer kommt das Wasser nah an die Grenze. Wird es noch wärmer, stoßen die Korallen ihre Algen ab und bleichen aus. Dauert das zu lange, sterben sie.');
  return { facts, text };
}
/** Die drei Stufen nach Darwin, die eigene ist hervorgehoben */
function coralView(kind: number): HTMLElement[] {
  const H = 104, one = W / 3, Y = 38, B = 84, svg = frame(H, `Wie Riffe entstehen: Saumriff, Barriereriff, Atoll. Dieses ist ein ${CORAL[kind]}.`);
  CORAL.forEach((name, i) => {
    const x = i * one + 2, w = one - 4, m = x + w / 2, sink = [0, 20, 44][i], top = Y - 24 + sink, g = el('g', { opacity: i === kind ? 1 : 0.45 }), slope = 0.72, at = (y: number) => (y - top) / slope, reef = [30, 34, 34][i], grow = '#ef8f7f';
    g.append(el('rect', { x, width: w, height: Y, fill: '#dfecf1' }), el('rect', { x, y: Y, width: w, height: B - Y, fill: '#5fa6c4' }));
    const foot = Math.min(w / 2, at(B)); g.append(el('path', { d: `M${f1(m - foot)} ${B}L${f1(m - 7)} ${f1(top + 5)}Q${f1(m)} ${f1(top - 3)} ${f1(m + 7)} ${f1(top + 5)}L${f1(m + foot)} ${B}Z`, fill: '#7d6a5a' }));
    if (i === 2) g.append(el('path', { d: `M${f1(m - 36)} ${B}L${f1(m - 26)} ${Y + 9}H${f1(m + 26)}L${f1(m + 36)} ${B}Z`, fill: '#cdb9a0' }), el('path', { d: `M${f1(m - 6)} ${B}L${f1(m)} ${B - 8}L${f1(m + 6)} ${B}Z`, fill: '#7d6a5a' }));
    for (const k of [-1, 1]) { const a = m + k * (i === 0 ? at(Y) - 1 : reef), low = i === 0 ? Y + 12 : B - (i === 2 ? 4 : 2); g.append(el('path', { d: `M${f1(a - k * (i ? 5 : 3))} ${Y - (i === 2 ? 2 : 0)}L${f1(a + k * 5)} ${Y}L${f1(a + k * (i ? 9 : 12))} ${low}L${f1(a - k * (i ? 5 : -5))} ${low}Z`, fill: grow })); }
    if (i === kind) g.append(el('rect', { x: x + 1, y: 1, width: w - 2, height: B - 2, fill: 'none', stroke: '#a3195b', 'stroke-width': 2 }));
    svg.append(g, word(m, H - 5, name, { 'text-anchor': 'middle', ...(i === kind ? { 'font-weight': 700, fill: '#a3195b' } : {}) }));
  });
  return [figure(svg, swatch('#ef8f7f', 'Korallen'), swatch('#7d6a5a', 'sinkender Vulkan'))];
}

export const openText = (S: Sphere, w: Ground, N: Nature, p: Place): Told => (p.kind === K.Eis ? iceText(S, w, N, p) : p.kind === K.Grasland ? grassText(w, N, p) : p.kind === K.Tundra ? tundraText(w, N, p) : coralText(S, w, N, p));
export const openView = (s: Session, p: Place): HTMLElement[] => (p.kind === K.Eis ? iceView(s, p) : p.kind === K.Grasland ? grassView(s.nature!.land.biome[p.cell], p.id) : p.kind === K.Tundra ? tundraView(frostOf(s.world, s.nature!, p), p.id) : coralView(coralOf(s.sphere, s.world, p)));
