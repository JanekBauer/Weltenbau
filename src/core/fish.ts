import type { Climate } from './climate';
import { RIVER, type Rivers } from './rivers';
import type { Sphere } from './sphere';
import { Cause } from './world';
import { R2D, clamp, smooth } from './vec';

/** Ab hier lohnt es sich, von reichen Fischgründen zu sprechen */
export const RICH = 1.15;

/** Korallen je Meereszelle */
export const Reef = { Keins: 0, Riff: 1, Atoll: 2 } as const;

/**
 * Wie viel Fisch das Meer hergibt, an einer durchschnittlichen Küste etwa 1. Fische brauchen Nährstoffe im Licht: über dem Schelf,
 * wo kaltes Tiefenwasser aufsteigt (Peru, Namibia), wo Winterstürme das Wasser durchmischen (Nordsee, Neufundland) und vor großen Flüssen.
 * Auch Korallenriffe ernähren viele Fische. Der offene Ozean ist fast leer.
 */
export function fishery(S: Sphere, height: Float32Array, sea: number, k: Climate, r: Rivers, reef: Uint8Array): Float32Array {
  const { n, off, nb, pos } = S, fish = new Float32Array(n);
  for (let c = 0; c < n; c++) {
    const deep = sea - height[c];
    if (deep < 0 && !r.lake[c]) continue;
    const lat = Math.abs(Math.asin(clamp(pos[c * 3 + 1], -1, 1))) * R2D;
    let mouth = 0, shore = 0;
    for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; if (height[m] > sea) shore = 1; if (r.to[m] === c) mouth += r.flow[m]; }
    const shelf = 1 - smooth(150, 1200, deep), rising = shore * smooth(1.2, 5, -k.current[c]) * (1 - smooth(38, 46, lat));
    fish[c] = 0.08 + shelf * (0.45 + 0.75 * smooth(36, 50, lat) * (1 - smooth(66, 76, lat))) + 1.5 * rising + 0.35 * clamp(Math.log10(1 + mouth / RIVER), 0, 1.5) + (reef[c] ? 0.3 : 0);
  }
  return fish;
}

/** Darunter wird es Riffkorallen im kältesten Monat zu kalt, in °C */
const CORAL_COLD = 18.5;

/**
 * Korallenriffe: Sie brauchen warmes, klares und flaches Wasser. Sie fehlen, wo kaltes Tiefenwasser aufsteigt (Peru, Angola)
 * und wo Flüsse Schlamm ins Meer tragen (Amazonas, Ganges). Auf versunkenen Vulkanen wachsen sie als Atolle dem Licht entgegen.
 */
export function coralReefs(S: Sphere, height: Float32Array, cause: Uint8Array, sea: number, k: Climate, r: Rivers): Uint8Array {
  const { n, off, nb } = S, out = new Uint8Array(n), mud = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    // Die Schlammfahne einer Mündung reicht umso weiter, je größer der Fluss ist
    const t = r.to[c];
    if (height[c] <= sea || r.flow[c] < 4 * RIVER || t < 0 || height[t] > sea) continue;
    mud[t] = 1;
    if (r.flow[c] > 40 * RIVER) for (let q = off[t]; q < off[t + 1]; q++) mud[nb[q]] = 1;
  }
  for (let c = 0; c < n; c++) {
    const deep = sea - height[c];
    if (deep <= 0 || r.lake[c] || mud[c] || k.current[c] < -2 || k.sea[c] - k.swing[c] < CORAL_COLD) continue;
    let shore = false;
    for (let q = off[c]; q < off[c + 1]; q++) if (height[nb[q]] > sea) shore = true;
    if (shore || deep < 60) out[c] = Reef.Riff;
    else if (cause[c] === Cause.Hotspot && deep < 1500) out[c] = Reef.Atoll;
  }
  return out;
}
