import { buildClimate, type Climate } from './climate';
import { coralReefs, fishery } from './fish';
import { buildLand, type Land } from './land';
import { buildRivers, type Rivers } from './rivers';
import type { Sphere } from './sphere';
import type { ClimateParams, Fields } from './world';

/** Alles, was sich aus Gelände und Klimareglern ergibt. Es wird bei Bedarf neu berechnet und nie gespeichert. */
export interface Nature {
  climate: Climate;
  rivers: Rivers;
  land: Land;
  /** Fischreichtum je Meereszelle, siehe `fishery` */
  fish: Float32Array;
  /** Korallenriffe und Atolle je Meereszelle, siehe `Reef` */
  reef: Uint8Array;
}
export interface NatureInput {
  cells: number;
  seed: string;
  f: Pick<Fields, 'height' | 'cause' | 'causeT' | 'crust' | 'biome' | 'ore'>;
  sea: number;
  params: ClimateParams;
}

export function buildNature(S: Sphere, i: NatureInput): Nature {
  const climate = buildClimate(S, i.f.height, i.sea, i.params), rivers = buildRivers(S, i.f.height, i.sea, climate);
  const reef = coralReefs(S, i.f.height, i.f.cause, i.sea, climate, rivers);
  return { climate, rivers, land: buildLand(S, i.f, i.sea, i.seed, climate, rivers), fish: fishery(S, i.f.height, i.sea, climate, rivers, reef), reef };
}
