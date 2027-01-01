import { Ore } from './land';
import { fbm, hashStr, makeNoise, mulberry32, type Noise3 } from './random';
import { RADIUS_KM, type Sphere } from './sphere';
import type { Vec3 } from './vec';
import { Cause, NO_PLATE, type World } from './world';

export type Brush = 'land' | 'meer' | 'heben' | 'senken' | 'glaetten' | 'platte' | 'biome' | 'ore';

/** Zellen im Umkreis mit Gewicht: 1 in der Mitte, 0 am Rand. */
export function cellsAround(S: Sphere, d: Vec3, radiusKm: number): { c: number; g: number }[] {
  const start = S.locate(d[0], d[1], d[2]), limit = Math.cos(Math.min(Math.PI, Math.max(radiusKm, S.spacingKm * 0.75) / RADIUS_KM));
  const seen = new Set([start]), list = [start], out: { c: number; g: number }[] = [];
  for (let x = 0; x < list.length; x++) {
    const c = list[x], s = S.pos[c * 3] * d[0] + S.pos[c * 3 + 1] * d[1] + S.pos[c * 3 + 2] * d[2];
    if (s < limit && c !== start) continue;
    const r2 = Math.max(0, (1 - s) / (1 - limit));
    out.push({ c, g: Math.max(c === start ? 0.4 : 0, (1 - r2) ** 1.5) });
    for (let q = S.off[c]; q < S.off[c + 1]; q++) if (!seen.has(S.nb[q])) { seen.add(S.nb[q]); list.push(S.nb[q]); }
  }
  return out;
}

let coast: { seed: string; noise: Noise3 } | undefined;
/** Franst den Rand gemalter Küsten aus. Hängt nur am Ort, deshalb wächst bei mehreren Strichen dieselbe Küste weiter. */
function ragged(seed: string, x: number, y: number, z: number): number {
  if (coast?.seed !== seed) coast = { seed, noise: makeNoise(mulberry32(hashStr('kueste' + seed))) };
  return fbm(coast.noise, x * 7, y * 7, z * 7, 4);
}

/** Ein Pinselabdruck. `amount` ist die Höhenänderung in Metern beziehungsweise die Glättung von 0 bis 1, `value` die Platte, Landschaft oder der Bodenschatz. */
export function dab(S: Sphere, w: World, brush: Brush, d: Vec3, radiusKm: number, amount: number, value: number): void {
  const f = w.f, cells = cellsAround(S, d, radiusKm);
  if (brush === 'platte') {
    for (const { c, g } of cells) if (g > 0.05) f.plate[c] = value;
    return;
  }
  if (brush === 'biome') {
    for (const { c, g } of cells) if (g > 0.05 && f.height[c] > w.sea) f.biome[c] = value;
    return;
  }
  if (brush === 'ore') {
    // Ein Vorkommen ist ein Punkt, zurücknehmen darf man im ganzen Kreis
    if (value > Ore.Keins) { const c = S.locate(d[0], d[1], d[2]); if (f.height[c] > w.sea) f.ore[c] = value; } else for (const { c } of cells) f.ore[c] = value;
    return;
  }
  if (brush === 'land' || brush === 'meer') {
    const P = S.pos;
    for (const { c, g } of cells) {
      const rough = ragged(w.seed, P[c * 3], P[c * 3 + 1], P[c * 3 + 2]), inside = g - 0.22 - 0.35 * rough;
      if (inside <= 0) continue;
      const land = f.height[c] > w.sea;
      if (brush === 'land') {
        // Vorhandenes Land bleibt, wie es ist, nur Meer wird zu Land
        if (!land) { f.height[c] = w.sea + 60 + 420 * Math.min(1, inside * 2) + 260 * Math.max(0, rough); f.crust[c] = 1; f.age[c] = 0; }
        else if (inside > 0.3 && f.height[c] < w.sea + 300) f.height[c] += 40;
        else continue;
      } else {
        const deep = w.sea - 150 - 4200 * Math.min(1, inside * 1.6);
        if (f.height[c] <= deep) continue;
        f.height[c] = deep; f.biome[c] = 0; f.ore[c] = 0;
        if (deep < w.sea - 1500) { f.crust[c] = 0; f.age[c] = 60; }
      }
      f.cause[c] = Cause.Hand; f.causeT[c] = w.t; f.causeBy[c] = NO_PLATE;
    }
    return;
  }
  const old = brush === 'glaetten' ? f.height.slice() : f.height;
  for (const { c, g } of cells) {
    if (g <= 0) continue;
    if (brush === 'glaetten') {
      let s = 0;
      for (let q = S.off[c]; q < S.off[c + 1]; q++) s += old[S.nb[q]];
      f.height[c] += (s / (S.off[c + 1] - S.off[c]) - old[c]) * Math.min(1, amount * g);
    } else {
      // In der Tiefsee wirkt der Pinsel stärker, sonst bräuchte eine Insel aus 4000 m Tiefe Dutzende Striche.
      const step = amount * g * (1 + Math.max(0, Math.min(5, (w.sea - f.height[c]) / 700)));
      f.height[c] = Math.max(-11000, Math.min(9000, f.height[c] + (brush === 'heben' ? step : -step)));
      if (g > 0.15) { f.cause[c] = Cause.Hand; f.causeT[c] = w.t; f.causeBy[c] = NO_PLATE; }
    }
    // Gemaltes Land wird zu Kontinent, tief Abgesenktes zu Ozeanboden. Sonst würde die Drift es wieder verwischen.
    if (!f.crust[c] && f.height[c] > w.sea - 100) { f.crust[c] = 1; f.age[c] = 0; }
    else if (f.crust[c] && f.height[c] < w.sea - 1500) { f.crust[c] = 0; f.age[c] = 60; }
  }
}

/** Zellen über dem Nullpunkt, nach ihm richtet `driftStep` den Anteil des Landes. Gespeicherte Höhen sind gerundet, deshalb ab 0,5 m. */
const dryCells = (height: Float32Array) => height.reduce((k, h) => k + +(h >= 0.5), 0);
/** Was jemand von Hand an Land dazumalt oder wegnimmt, ändert den eingestellten Anteil. Sonst trüge die Zeit es wieder ab. Lässt `w` unverändert. */
export function keepPainted(w: World, before: Float32Array): World {
  const more = (dryCells(w.f.height) - dryCells(before)) / w.cells;
  return more ? { ...w, params: { ...w.params, land: Math.max(0, Math.min(0.95, w.params.land + more)) } } : w;
}
