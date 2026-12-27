import { buildClimate, type Climate } from './climate';
import type { Sphere } from './sphere';
import type { ClimateParams } from './world';

/** Alles, was sich aus Gelände und Klimareglern ergibt. Es wird bei Bedarf neu berechnet und nie gespeichert. */
export interface Nature {
  climate: Climate;
}
export interface NatureInput {
  cells: number;
  seed: string;
  height: Float32Array;
  sea: number;
  params: ClimateParams;
}

export function buildNature(S: Sphere, i: NatureInput): Nature {
  return { climate: buildClimate(S, i.height, i.sea, i.params) };
}
