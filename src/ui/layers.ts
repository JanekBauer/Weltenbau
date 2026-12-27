import { BIOME_NAMES, ORE_NAMES } from '../core/land';
import { rulerOf } from '../core/history/persons';
import { alive, type Age } from '../core/history/types';
import { h } from './dom';
import { DENSITY } from './storymap';
import { BIOME_COLORS, RAIN_TINTS, SOIL_TINTS, TEMP_TINTS, ZONE_COLORS } from '../view/shaders';
import { ORE_MARKS } from './overlay';
import { ZONE_NAMES } from './describe';

/** Ebenen der Geschichte: Schlüssel und Name. Sie färben Flächen über der Landschaft. */
export const STORY_LAYERS = [['reiche', 'Reiche'], ['provinzen', 'Provinzen'], ['haeuser', 'Herrscherhäuser'], ['voelker', 'Völker'], ['rassen', 'Rassen'], ['glaube', 'Glauben'], ['menschen', 'Bevölkerung'], ['preise', 'Brotpreis'], ['handel', 'Handelswege']] as const;
export type StoryLayer = (typeof STORY_LAYERS)[number][0];
export const isStory = (l: string): l is StoryLayer => STORY_LAYERS.some(([k]) => k === l);
export const LAYERS = [
  // Schlüssel, Name, Nummer im Shader
  ['landschaft', 'Landschaft', 4], ['gelaende', 'Höhen', 0], ['boden', 'Boden und Schätze', 5], ['temperatur', 'Temperatur', 1], ['regen', 'Regen und Wind', 2], ['klima', 'Klimazonen', 3],
] as const;
export type EarthLayer = (typeof LAYERS)[number][0];
export type Layer = EarthLayer | StoryLayer;
export const layerNumber = (l: Layer) => LAYERS.find(([k]) => k === (isStory(l) ? 'landschaft' : l))![2];

const scale = (title: string, steps: readonly (readonly [number, string])[], text: (v: number) => string) =>
  h('figure', { class: 'legend' }, h('figcaption', {}, title),
    h('div', { class: 'scale' }, ...steps.map(([v, c], i) => h('span', {}, h('i', { style: `background:${c}` }), h('b', {}, i % 2 ? '' : text(v))))));

const swatches = (title: string, list: [string, string][]) => h('figure', { class: 'legend' }, h('figcaption', {}, title),
  h('div', { class: 'swatches' }, ...list.map(([c, n]) => h('span', {}, h('i', { style: `background:${c}` }), n))));

/** Erklärt die Farben der gewählten Ebene. Gelände braucht keine Legende. */
export function legend(l: Layer, A?: Age): HTMLElement | null {
  switch (l) {
    case 'temperatur': return scale('Jahresmittel in °C', TEMP_TINTS, (v) => String(v).replace('-', '−'));
    case 'regen': return scale('Regen in mm im Jahr, Pfeile zeigen den Wind', RAIN_TINTS, String);
    case 'klima': return swatches('Klimazonen', ZONE_NAMES.slice(1).map((n, i) => [ZONE_COLORS[i + 1], n]));
    case 'landschaft': return swatches('Landschaften', BIOME_NAMES.slice(2).map((n, i) => [BIOME_COLORS[i + 2], n]));
    case 'boden': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Boden von karg (hell) bis fruchtbar (grün)'), h('div', { class: 'swatches' },
      h('span', {}, ...SOIL_TINTS.map((c) => h('i', { style: `background:${c}` }))),
      ...ORE_NAMES.slice(2).map((n, i) => h('span', {}, h('em', { style: `background:${ORE_MARKS[i + 2][1]};color:${ORE_MARKS[i + 2][2]}` }, ORE_MARKS[i + 2][0]), n))));
    case 'reiche': case 'handel': return null;
    case 'provinzen': return A?.provinces ? null : h('p', { class: 'legend' }, 'Provinzen entstehen, sobald die Geschichte weiterläuft.');
    case 'voelker': return A ? swatches('Völker und ihre Sprachen', A.cultures.filter((k) => k.gone === undefined).map((k) => [k.color, `${k.name} (${A.races[k.race].name})`])) : null;
    case 'haeuser': {
      const size = new Map<number, number>();
      for (const r of A?.realms ?? []) { const p = A && alive(r) ? rulerOf(A, r) : undefined; if (p) size.set(p.house, (size.get(p.house) ?? 0) + r.pop); }
      const list = [...size].sort((a, b) => b[1] - a[1]);
      return A ? swatches(`Herrscherhäuser${list.length > 14 ? `, die 14 größten von ${list.length}` : ''}`, list.slice(0, 14).map(([id]) => [A.houses![id].color, A.houses![id].name])) : null;
    }
    case 'rassen': return A ? swatches('Rassen auf dem Land', A.races.filter((r) => A.cultures.some((k) => k.race === r.id)).map((r) => [r.color, r.name])) : null;
    case 'glaube': return A ? swatches('Glauben', A.faiths.filter((f) => f.gone === undefined).map((f) => [f.color, f.name])) : null;
    case 'menschen': return scale('Menschen je km² auf dem Land', DENSITY, (v) => String(v).replace('.', ','));
    case 'preise': return swatches('Brotpreis im Vergleich zum üblichen Preis', [['#3f8f6b', 'sehr billig'], ['#9fc08a', 'billig'], ['#ece2b0', 'üblich'], ['#dd9a57', 'teuer'], ['#b23f3a', 'Hungerpreis']]);
    default: return null;
  }
}
