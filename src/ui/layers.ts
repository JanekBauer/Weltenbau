import { COAST_NAMES } from '../core/coasts';
import { MOVE_COLORS, MOVE_NAMES } from './movetexts';
import { COAST_COLORS } from './coasttexts';
import { BIOME_NAMES, ORE_NAMES } from '../core/land';
import { GRADES } from '../core/history/sites';
import { ROCK_NAMES } from '../core/rocks';
import { ROCK_COLORS } from './rocktexts';
import { SOIL_GROUPS, SOIL_NAMES } from '../core/soils';
import { SOIL_COLORS } from './climatetexts';
import { AGE_STOPS, LAND_GREY, RISK_STOPS } from './quaketexts';
import { STREAM_COLORS } from './seatexts';
import { RICH_TINTS } from './wildtexts';
import { GOODS } from '../core/history/trade';
import { rulerOf } from '../core/history/persons';
import { alive, type Age } from '../core/history/types';
import { ARTS, knows } from '../core/history/lore';
import { LORE_STEPS, meanLore } from './arts';
import { h, nf } from './dom';
import { DENSITY } from './storymap';
import { BIOME_COLORS, RAIN_TINTS, SOIL_TINTS, TEMP_TINTS, TINTS, ZONE_COLORS } from '../view/shaders';
import { DRY, HIT_STOPS, WET_STOPS, windColor } from './stormtexts';
import { oreIcon } from '../view/oremarks';
import { FOLK_OR_RACE } from './folkpage';
import type { Ref } from './storytext';
import type { Stripe } from './blend';
import { TIDE_STOPS } from './tidetexts';
import { ZONE_NAMES } from './describe';

/** Ebenen der Geschichte: Schlüssel und Name. Sie färben Flächen über der Landschaft. */
export const STORY_LAYERS = [['reiche', 'Reiche'], ['provinzen', 'Provinzen'], ['haeuser', 'Herrscherhäuser'], ['voelker', 'Völker'], ['rassen', 'Rassen'], ['glaube', 'Glauben'], ['wissen', 'Wissen'], ['menschen', 'Bevölkerung'], ['preise', 'Brotpreis'], ['handel', 'Handelswege']] as const;
export type StoryLayer = (typeof STORY_LAYERS)[number][0];
/** Ansichten der Erde, die ihre Farbe je Zelle über die Landschaft legen */
const TINTED = ['gestein', 'bodenart', 'tierwelt', 'vielfalt', 'lagen', 'meeresalter', 'beben', 'regenzeit', 'stuerme', 'kuesten', 'flussgebiete', 'gezeiten'] as const;
export const isTinted = (l: string): l is (typeof TINTED)[number] => TINTED.includes(l as never);
/** Ansichten, die auch das Meer einfärben */
export const isSeaTinted = (l: string) => l === 'meeresalter' || l === 'beben' || l === 'stuerme' || l === 'gezeiten';
export const isStory = (l: string): l is StoryLayer => STORY_LAYERS.some(([k]) => k === l);
export const LAYERS = [
  // Schlüssel, Name, Nummer im Shader
  ['landschaft', 'Landschaft', 4], ['tierwelt', 'Tierreiche', 4], ['vielfalt', 'Artenvielfalt', 4], ['wanderungen', 'Tierwanderungen', 4], ['wunder', 'Naturwunder', 4], ['gelaende', 'Höhen', 0], ['flussgebiete', 'Flussgebiete', 0], ['meeresalter', 'Alter des Meeresbodens', 0], ['beben', 'Erdbeben', 0], ['kuesten', 'Küsten', 0], ['boden', 'Boden und Schätze', 5], ['bodenart', 'Bodenarten', 4], ['gestein', 'Gestein', 4], ['lagen', 'Lagen für Städte', 4], ['temperatur', 'Temperatur', 1], ['regen', 'Regen und Wind', 2], ['regenzeit', 'Regenzeiten', 4], ['klima', 'Klimazonen', 3], ['stroemung', 'Meeresströmungen', 1], ['gezeiten', 'Ebbe und Flut', 0], ['stuerme', 'Wirbelstürme', 0],
] as const;
export type EarthLayer = (typeof LAYERS)[number][0];
export type Layer = EarthLayer | StoryLayer;
export const layerNumber = (l: Layer) => LAYERS.find(([k]) => k === (isStory(l) ? 'landschaft' : l))![2];

/** Wohin ein Eintrag der Legende führt */
export interface LegendActions {
  open(r: Ref): void; look(cell: number): void;
  /** Öffnet das Fenster der Monde */
  moons(): void;
  /** Hebt auf der Karte hervor, was zu diesem Eintrag gehört, noch einmal getippt nicht mehr. Mit `go` führt der Tipp jedes Mal auch dorthin. */
  mark(l: Layer, id: number, go?: () => void): void;
}
/** Farbe, Name, wohin der Tipp führt, und die Nummer des Eintrags für `entryOf` in `focus.ts`, sonst zählt der Platz in der Liste */
export type Row = [color: string, name: string, go?: () => void, id?: number];
/** Ab dieser Nummer meint ein Eintrag der Bodenarten eine ganze Gruppe aus `SOIL_GROUPS` */
export const GROUPS_FROM = 50;
interface Tap { l: Layer; act: LegendActions }
const button = (T: Tap, id: number, go: (() => void) | undefined, props: Record<string, unknown>, ...kids: (Node | string)[]) =>
  h('button', { type: 'button', 'data-mark': `${T.l}:${id}`, 'aria-pressed': 'false', onclick: () => T.act.mark(T.l, id, go), ...props }, ...kids);
const scale = (title: string, steps: readonly (readonly [number, string])[], text: (v: number) => string, T?: Tap, say?: (i: number) => string) =>
  h('figure', { class: 'legend' }, h('figcaption', {}, title),
    h('div', { class: 'scale' }, ...steps.map(([v, c], i) => {
      const kids = [h('i', { style: `background:${c}` }), h('b', {}, i % 2 ? '' : text(v))], name = say?.(i) ?? (i === 0 ? `unter ${text(steps[1][0])}` : i === steps.length - 1 ? `ab ${text(v)}` : `${text(v)} bis ${text(steps[i + 1][0])}`);
      return T ? button(T, i, undefined, { title: name, 'aria-label': name }, ...kids) : h('span', {}, ...kids);
    })));
const rows = (list: Row[], T?: Tap, from = 0) => h('div', { class: 'swatches' }, ...list.map(([c, n, go, id], i) => {
  const dot = h('i', { style: `background:${c}` });
  return T ? button(T, id ?? from + i, go, {}, dot, n) : h(go ? 'button' : 'span', go ? { type: 'button', onclick: go } : {}, dot, n);
}));
/** Eine Gruppe von Böden. Ihre einzelnen Böden klappen auf, solange sie oder einer von ihnen hervorgehoben ist. */
const soilGroup = (g: (typeof SOIL_GROUPS)[number], i: number, T?: Tap) => {
  const single = rows(g.soils.map((k): Row => [SOIL_COLORS[k], SOIL_NAMES[k], undefined, k - 1]), T);
  if (!T) return single;
  single.classList.add('kinds');
  return h('div', { class: 'kindgroup' }, h('div', { class: 'swatches' }, button(T, GROUPS_FROM + i, undefined, {}, h('span', { class: 'chips' }, ...g.soils.map((k) => h('i', { style: `background:${SOIL_COLORS[k]}` }))), g.name)), single);
};
const swatches = (title: string, list: Row[], T?: Tap) => h('figure', { class: 'legend' }, h('figcaption', {}, title),
  rows(list, T));

/** Höhenstufen wie im Schulatlas, erst das Land von unten nach oben, dann das Meer vom Ufer zur Tiefsee */
function heights(T?: Tap): HTMLElement {
  const shore = TINTS.findIndex(([v]) => v === 0), m = (v: number) => nf.format(Math.abs(v)), end = (i: number) => TINTS[i + 1]?.[0];
  const bar = (title: string, ids: number[], mark: (i: number) => string, say: (i: number) => string) => h('figure', { class: 'legend' }, h('figcaption', {}, title), h('div', { class: 'scale' }, ...ids.map((i, k) => {
    const kids = [h('i', { style: `background:${TINTS[i][1]}` }), h('b', {}, k % 2 ? '' : mark(i))];
    return T ? button(T, i, undefined, { title: say(i), 'aria-label': say(i) }, ...kids) : h('span', {}, ...kids);
  })));
  const land = TINTS.map((_, i) => i).filter((i) => i >= shore), sea = TINTS.map((_, i) => i).filter((i) => i < shore).reverse();
  return h('div', { class: 'legends' }, bar('Höhe über dem Meer in m', land, (i) => m(TINTS[i][0]), (i) => (end(i) === undefined ? `ab ${m(TINTS[i][0])} m hoch` : `${m(TINTS[i][0])} bis ${m(end(i))} m hoch`)),
    bar('Tiefe des Meeres in m', sea, (i) => m(end(i)), (i) => (i ? `${m(end(i))} bis ${m(TINTS[i][0])} m tief` : `ab ${m(end(i))} m tief`)), h('p', { class: 'hint hoehenlinien' }, contourText(0)));
}
export const contourText = (step: number, relief = false) => (relief ? 'In Karte und Globus erscheinen von nahem Höhenlinien.' : step ? `Höhenlinien alle ${nf.format(step)} m, jede fünfte ist kräftiger.` : 'Zoome hinein, dann erscheinen Höhenlinien.');

const STRIPE_HINTS: Record<Stripe, string> = { voelker: 'Streifen zeigen, wo ein anderes Volk lebt als das der Herrschenden.', rassen: 'Streifen zeigen, wo eine andere Rasse lebt als die der Herrschenden.', glaube: 'Streifen zeigen, wo ein anderer Glaube gilt als der des Reichs.' };
/** Farberklärung der Ansicht, darüber die von dem, was darüberliegt, darunter die des Untergrunds, wenn er durchscheint */
export function legends(l: Layer, ground: Layer, A?: Age, act?: LegendActions, fauna?: Row[], extra?: Stripe | null): HTMLElement | null {
  const over = extra ? legend(extra, A, act) : null;
  if (over && isStory(l)) over.querySelector('figcaption')!.after(h('p', { class: 'hint' }, STRIPE_HINTS[extra!]));
  const list = [over, legend(l, A, act, fauna), ground !== l && legend(ground, A, act)].filter((x) => !!x);
  return list.length > 1 ? h('div', { class: 'legends' }, ...list) : list[0] ?? null;
}
/** Erklärt die Farben der gewählten Ebene */
export function legend(l: Layer, A?: Age, act?: LegendActions, fauna?: Row[]): HTMLElement | null {
  const open = (kind: Ref['kind'], id: number) => act && (() => act.open({ kind, id })), T = act && { l, act };
  switch (l) {
    case 'temperatur': return scale('Jahresmittel in °C', TEMP_TINTS, (v) => String(v).replace('-', '−'), T);
    case 'regen': return scale('Regen in mm im Jahr, Pfeile zeigen den Wind', RAIN_TINTS, String, T);
    case 'regenzeit': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Wann der Regen fällt'), rows([[WET_STOPS[4][1], 'fast nur im Sommer'], [WET_STOPS[3][1], 'mehr im Sommer'], [WET_STOPS[2][1], 'das ganze Jahr'], [WET_STOPS[1][1], 'mehr im Winter'], [WET_STOPS[0][1], 'fast nur im Winter'], [DRY, 'fast nie']], T), h('p', { class: 'hint' }, 'Wo der Regen im Sommer kommt, wachsen Reis und Hirse. Weizen, Wein und Oliven mögen Winterregen.'));
    case 'stuerme': return h('div', { class: 'legends' }, h('figure', { class: 'legend' }, h('figcaption', {}, 'So oft trifft ein Wirbelsturm'), rows([[HIT_STOPS[0][1], 'nie'], [HIT_STOPS[2][1], 'alle 5 bis 10 Jahre'], [HIT_STOPS[3][1], 'alle 2 Jahre'], [HIT_STOPS[4][1], 'jedes Jahr'], [HIT_STOPS[5][1], 'mehrmals im Jahr']], T)), h('figure', { class: 'legend' }, h('figcaption', {}, 'Bahnen aus einem Jahr'), rows([[windColor(80), 'Sturm'], [windColor(150), 'ab 119 km/h'], [windColor(190), 'ab 178 km/h'], [windColor(230), 'ab 209 km/h']], T, 100), h('p', { class: 'hint' }, 'Sie entstehen über Wasser ab 26,5 °C, aber nicht direkt am Äquator, denn dort bringt die Drehung der Erde sie nicht zum Kreisen.')));
    case 'stroemung': return h('div', { class: 'legends' }, h('figure', { class: 'legend' }, h('figcaption', {}, 'Meeresströmungen'), rows([[STREAM_COLORS.warm, 'bringt Wärme zu den Polen'], [STREAM_COLORS.kalt, 'bringt Kälte zum Äquator'], [STREAM_COLORS.gleich, 'fließt quer dazu']], T, 100), h('p', { class: 'hint' }, 'Der Wind dreht das Wasser zu großen Wirbeln. Je dicker die Linie, desto schneller der Strom.')), scale('Jahresmittel in °C', TEMP_TINTS, (v) => String(v).replace('-', '−'), T));
    case 'gezeiten': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Zwischen Ebbe und Flut'), rows([...TIDE_STOPS.map(([, c, n]): Row => [c, n]), [LAND_GREY, 'Land']], T), h('p', { class: 'hint' }, 'Gemessen bei Springflut. In flachen Buchten staut sie sich auf.'), ...(act ? [h('button', { type: 'button', class: 'link', onclick: () => act.moons() }, 'Monde ansehen und ändern')] : []));
    case 'gelaende': return heights(T);
    case 'klima': return swatches('Klimazonen', ZONE_NAMES.slice(1).map((n, i) => [ZONE_COLORS[i + 1], n]), T);
    case 'landschaft': return swatches('Landschaften', BIOME_NAMES.slice(2).map((n, i) => [BIOME_COLORS[i + 2], n]), T);
    case 'tierwelt': return fauna?.length ? h('figure', { class: 'legend' }, h('figcaption', {}, 'Tierreiche'), rows(fauna, T), h('p', { class: 'hint' }, 'In jedem Reich leben eigene Tiere und Pflanzen, weil Meere, Gebirge und Wüsten sie lange getrennt haben. Tippe auf eine Stelle, um zu lesen, was dort lebt.')) : null;
    case 'vielfalt': return scale('Artenvielfalt an Land, links wenige Arten, rechts viele', RICH_TINTS, (v) => (v === 0 ? 'wenige' : v === 1 ? 'viele' : ''), T, (i) => `Stufe ${i + 1} von ${RICH_TINTS.length}`);
    case 'wunder': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Naturwunder'), rows(fauna ?? [], T), h('p', { class: 'hint' }, 'Tippe auf eine Zeile, um zum nächsten Ort dieser Art zu kommen.'));
    case 'wanderungen': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Tierwanderungen'), rows(MOVE_NAMES.map((n, i) => [MOVE_COLORS[i], n]), T), h('p', { class: 'hint' }, 'Stell eine Jahreszeit ein oder lass das Jahr ablaufen, dann ziehen die Tiere mit. Tippe auf einen Weg, um mehr zu lesen.'));
    case 'lagen': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Wie gut sich der Ort für eine Stadt eignet'), rows(GRADES.map(([, c, n]) => [c, n[0].toUpperCase() + n.slice(1)]), T), h('p', { class: 'hint' }, 'Es zählen Trinkwasser, Flüsse, geschützte Küsten, Erz und guter Boden. In Wüste, Tundra und Hochgebirge braucht es einen triftigen Grund. Handelswege machen später weitere Orte wertvoll. Tippe auf eine Stelle, um die Gründe zu lesen.'));
    case 'meeresalter': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Alter in Mio. Jahren'), rows([...AGE_STOPS.map(([v, c], i): Row => [c, i === AGE_STOPS.length - 1 ? `${v} und älter` : `${v}`]), [LAND_GREY, 'Kontinent, viel älter']], T), h('p', { class: 'hint' }, 'An den Rücken entsteht neuer Boden und wandert nach beiden Seiten weg. Älter als etwa 200 Mio. Jahre wird er selten, dann ist er wieder abgetaucht.'));
    case 'beben': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Gefahr durch Erdbeben'), rows([[RISK_STOPS[0][1], 'selten und leicht'], [RISK_STOPS[2][1], 'spürbar'], [RISK_STOPS[3][1], 'stark'], [RISK_STOPS[4][1], 'schwer'], [RISK_STOPS[5][1], 'am schwersten']], T), h('p', { class: 'hint' }, 'Neun von zehn Beben entstehen an den Rändern der Platten. Tippe auf eine Stelle, um zu lesen, was dort geschieht.'));
    case 'flussgebiete': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Wohin der Regen fließt'), rows(fauna ?? [], T), h('p', { class: 'hint' }, 'Jeder Farbton ist ein Meer, jede Fläche das Gebiet eines Flusses. An den dicken Linien trennt sich das Wasser. Tippe auf eine Zeile, um zur größten Mündung zu kommen.'));
    case 'kuesten': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Küsten'), rows(COAST_NAMES.slice(1).map((n, i) => [COAST_COLORS[i + 1], n]), T), h('p', { class: 'hint' }, 'Tippe auf eine Küste, um zu lesen, wie sie entstand und was sie für Schiffe bedeutet.'));
    case 'bodenart': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Bodenarten'), ...SOIL_GROUPS.map((g, i) => soilGroup(g, i, T)), h('p', { class: 'hint' }, 'Tippe auf eine Gruppe, um ihre Böden einzeln zu sehen, oder auf eine Stelle der Karte, um zu lesen, wie der Boden entstand und was darauf wächst.'));
    case 'gestein': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Gestein an der Oberfläche'), rows(ROCK_NAMES.slice(1).map((n, i) => [ROCK_COLORS[i + 1], n]), T), h('p', { class: 'hint' }, 'Tippe auf eine Stelle, um zu lesen, wie das Gestein entstand, und um in die Tiefe zu sehen.'));
    case 'boden': {
      const best = SOIL_TINTS.length - 1, soil = scale('Fruchtbarkeit des Bodens', SOIL_TINTS.map((c, i) => [i, c] as const), (v) => (v === 0 ? 'karg' : v === best ? 'reich' : ''), T, (i) => `Stufe ${i + 1} von ${best + 1}, von karg bis fruchtbar`);
      soil.append(h('h3', {}, 'Bodenschätze'), h('div', { class: 'swatches' }, ...ORE_NAMES.slice(2).map((n, i) => (T ? button(T, 102 + i, undefined, {}, oreIcon(i + 2), n) : h('span', {}, oreIcon(i + 2), n)))));
      return soil;
    }
    case 'reiche': return A ? swatches('Alle Reiche, das größte zuerst', A.realms.filter(alive).sort((a, b) => b.pop - a.pop).map((r) => [r.color, r.name, open('reich', r.id), r.id]), T) : null;
    case 'handel': return h('figure', { class: 'legend' }, h('p', {}, 'Je dicker der Weg, desto mehr wird dort gehandelt. Gestrichelt sind Wege über See. Tippe einen Weg an, um zu sehen, was dort gehandelt wird.'), h('figcaption', {}, 'Waren und ihre Wege'), rows(GOODS.map((g, i) => [g.color, g.name, open('ware', i)])));
    case 'provinzen': return A?.provinces ? null : h('p', { class: 'legend' }, 'Provinzen entstehen, sobald die Geschichte weiterläuft.');
    case 'voelker': return A ? h('figure', { class: 'legend' }, h('figcaption', {}, 'Völker, geordnet nach ihrer Rasse'), ...A.races.flatMap((r) => { const list = A.cultures.filter((k) => k.race === r.id && k.gone === undefined); return list.length ? [h('h3', {}, r.name), rows(list.map((k) => [k.color, k.name, open('volk', k.id), k.id]), T)] : []; }), h('p', { class: 'hint' }, FOLK_OR_RACE)) : null;
    case 'haeuser': {
      const size = new Map<number, number>();
      for (const r of A?.realms ?? []) { const p = A && alive(r) ? rulerOf(A, r) : undefined; if (p) size.set(p.house, (size.get(p.house) ?? 0) + r.pop); }
      const list = [...size].sort((a, b) => b[1] - a[1]);
      return A ? swatches(`Herrscherhäuser${list.length > 14 ? `, die 14 größten von ${list.length}` : ''}`, list.slice(0, 14).map(([id]) => [A.houses![id].color, A.houses![id].name, open('haus', id), id]), T) : null;
    }
    case 'rassen': return A ? h('figure', { class: 'legend' }, h('figcaption', {}, 'Rassen auf dem Land'), rows(A.races.filter((r) => A.cultures.some((k) => k.race === r.id && k.gone === undefined)).map((r) => [r.color, r.name, undefined, r.id]), T), h('p', { class: 'hint' }, FOLK_OR_RACE)) : null;
    case 'glaube': return A ? swatches('Glauben', A.faiths.filter((f) => f.gone === undefined).map((f) => [f.color, f.name, open('glaube', f.id), f.id]), T) : null;
    case 'wissen': {
      const age = (a: { at: number }) => a.at, list = A ? ARTS.map((a, i) => ({ a, i })).filter(({ i }) => A.cultures.some((k) => knows(k, i))).sort((x, y) => age(y.a) - age(x.a)) : [];
      return A ? h('figure', { class: 'legend' }, h('figcaption', {}, `Wie weit die Völker sind. Im Durchschnitt kennen sie ${Math.round(meanLore(A))} von ${ARTS.length} Erfindungen`), rows(LORE_STEPS.map(([, c, n]) => [c, n]), T), ...(list.length ? [h('h3', {}, 'Bekannte Erfindungen'), h('div', { class: 'swatches' }, ...list.map(({ a, i }) => h('button', { type: 'button', onclick: open('kunst', i) || (() => {}) }, a.name)))] : [])) : null;
    }
    case 'menschen': return scale('Menschen je km² auf dem Land', DENSITY, (v) => String(v).replace('.', ','), T);
    case 'preise': return swatches('Brotpreis im Vergleich zum üblichen Preis', [['#3f8f6b', 'sehr billig'], ['#9fc08a', 'billig'], ['#ece2b0', 'üblich'], ['#dd9a57', 'teuer'], ['#b23f3a', 'Hungerpreis']], T);
    default: return null;
  }
}
