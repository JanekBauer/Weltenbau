import { BIOME_NAMES, ORE_NAMES } from '../core/land';
import { h } from './dom';
import { BIOME_COLORS, RAIN_TINTS, SOIL_TINTS, TEMP_TINTS, ZONE_COLORS } from '../view/shaders';
import { ORE_MARKS } from './overlay';
import { ZONE_NAMES } from './describe';

export const LAYERS = [
  // Schlüssel, Name, Nummer im Shader
  ['landschaft', 'Landschaft', 4], ['gelaende', 'Höhen', 0], ['boden', 'Boden und Schätze', 5], ['temperatur', 'Temperatur', 1], ['regen', 'Regen und Wind', 2], ['klima', 'Klimazonen', 3],
] as const;
export type Layer = (typeof LAYERS)[number][0];
export const layerNumber = (l: Layer) => LAYERS.find(([k]) => k === l)![2];

const scale = (title: string, steps: readonly (readonly [number, string])[], text: (v: number) => string) =>
  h('figure', { class: 'legend' }, h('figcaption', {}, title),
    h('div', { class: 'scale' }, ...steps.map(([v, c], i) => h('span', {}, h('i', { style: `background:${c}` }), h('b', {}, i % 2 ? '' : text(v))))));

const swatches = (title: string, list: [string, string][]) => h('figure', { class: 'legend' }, h('figcaption', {}, title),
  h('div', { class: 'swatches' }, ...list.map(([c, n]) => h('span', {}, h('i', { style: `background:${c}` }), n))));

/** Erklärt die Farben der gewählten Ebene. Gelände braucht keine Legende. */
export function legend(l: Layer): HTMLElement | null {
  switch (l) {
    case 'temperatur': return scale('Jahresmittel in °C', TEMP_TINTS, (v) => String(v).replace('-', '−'));
    case 'regen': return scale('Regen in mm im Jahr, Pfeile zeigen den Wind', RAIN_TINTS, String);
    case 'klima': return swatches('Klimazonen', ZONE_NAMES.slice(1).map((n, i) => [ZONE_COLORS[i + 1], n]));
    case 'landschaft': return swatches('Landschaften', BIOME_NAMES.slice(2).map((n, i) => [BIOME_COLORS[i + 2], n]));
    case 'boden': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Boden von karg (hell) bis fruchtbar (grün)'), h('div', { class: 'swatches' },
      h('span', {}, ...SOIL_TINTS.map((c) => h('i', { style: `background:${c}` }))),
      ...ORE_NAMES.slice(2).map((n, i) => h('span', {}, h('em', { style: `background:${ORE_MARKS[i + 2][1]};color:${ORE_MARKS[i + 2][2]}` }, ORE_MARKS[i + 2][0]), n))));
    default: return null;
  }
}
