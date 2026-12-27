import type { Icon } from './dom';
import { h } from './dom';
import { RAIN_TINTS, TEMP_TINTS, ZONE_COLORS } from '../view/shaders';
import { ZONE_NAMES } from './describe';

export const LAYERS = [
  ['gelaende', 'Gelände', 'heben'], ['temperatur', 'Temperatur', 'welt'], ['regen', 'Regen und Wind', 'welt'], ['klima', 'Klimazonen', 'welt'],
] as const satisfies readonly (readonly [string, string, Icon])[];
export type Layer = (typeof LAYERS)[number][0];
export const layerIndex = (l: Layer) => LAYERS.findIndex(([k]) => k === l);

const scale = (title: string, steps: readonly (readonly [number, string])[], text: (v: number) => string) =>
  h('figure', { class: 'legend' }, h('figcaption', {}, title),
    h('div', { class: 'scale' }, ...steps.map(([v, c], i) => h('span', {}, h('i', { style: `background:${c}` }), h('b', {}, i % 2 ? '' : text(v))))));

/** Erklärt die Farben der gewählten Ebene. Gelände braucht keine Legende. */
export function legend(l: Layer): HTMLElement | null {
  switch (l) {
    case 'temperatur': return scale('Jahresmittel in °C', TEMP_TINTS, (v) => String(v).replace('-', '−'));
    case 'regen': return scale('Regen in mm im Jahr, Pfeile zeigen den Wind', RAIN_TINTS, String);
    case 'klima': return h('figure', { class: 'legend' }, h('figcaption', {}, 'Klimazonen'),
      h('div', { class: 'swatches' }, ...ZONE_NAMES.slice(1).map((n, i) => h('span', {}, h('i', { style: `background:${ZONE_COLORS[i + 1]}` }), n))));
    default: return null;
  }
}
