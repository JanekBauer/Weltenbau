import { LAPSE, Zone, zoneOf, type Climate } from './climate';
import { hashStr, makeNoise, mulberry32 } from './random';
import { RIVER, type Rivers } from './rivers';
import { buildRocks } from './rocks';
import type { Sphere } from './sphere';
import { clamp, smooth } from './vec';
import { findVolcanoes } from './volcanoes';
import { Cause, type Fields } from './world';

/** Landschaften. Die Werte stehen in Weltdateien, wenn sie von Hand gemalt sind: nur hinten anfügen. 0 heißt „automatisch“. */
export const Biome = {
  Auto: 0, Meer: 1, Regenwald: 2, Trockenwald: 3, Savanne: 4, Wueste: 5, Steppe: 6, Hartlaub: 7, Laubwald: 8, Mischwald: 9, Nadelwald: 10, Tundra: 11, Eis: 12, Fels: 13, Sumpf: 14, Grasland: 15,
} as const;
export const BIOME_NAMES = ['Automatisch', 'Meer', 'Regenwald', 'Trockenwald', 'Savanne', 'Wüste', 'Steppe', 'Hartlaubwald', 'Laubwald', 'Mischwald', 'Nadelwald', 'Tundra', 'Eis', 'Hochgebirge', 'Sumpf', 'Grasland'];
/** Wie gut sich dort Felder und Weiden anlegen lassen, 0 bis 1, ohne Rücksicht auf Hänge und Flüsse */
const SOIL = [0, 0, 0.3, 0.5, 0.45, 0.02, 0.32, 0.6, 0.85, 0.65, 0.18, 0.04, 0, 0.05, 0.3, 0.8];

/** So viel fruchtbarer macht Vulkanasche den Boden */
const ASH = 0.25;

/** Bodenschätze. Auch diese Werte stehen in Weltdateien. 0 = automatisch, 1 = von Hand entfernt. */
export const Ore = { Auto: 0, Keins: 1, Eisen: 2, Kupfer: 3, Silber: 4, Gold: 5, Kohle: 6, Salz: 7, Edelsteine: 8, Sternerz: 9 } as const;
export const ORE_NAMES = ['Automatisch', 'Kein Vorkommen', 'Eisen', 'Kupfer', 'Silber', 'Gold', 'Kohle', 'Salz', 'Edelsteine', 'Sternerz'];

export interface Land {
  biome: Uint8Array;
  /** Fruchtbarkeit von 0 bis 1 */
  fertile: Float32Array;
  /** Vorkommen je Zelle, 0 = keines */
  ore: Uint8Array;
  /** Werte von `Volcano`, 0 = keiner */
  volcano: Uint8Array;
  /** Gestein an der Oberfläche, Werte von `Rock` */
  rock: Uint8Array;
}

/** 1 für jede Zelle, die höchstens so viele km von einer markierten entfernt liegt */
function around(S: Sphere, from: Uint8Array, km: number): Uint8Array {
  const out = new Uint8Array(S.n), left = new Uint8Array(S.n), queue: number[] = [];
  for (let c = 0; c < S.n; c++) if (from[c]) { out[c] = 1; left[c] = Math.max(1, Math.round(km / S.spacingKm)); queue.push(c); }
  for (const c of queue) if (left[c]) for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; if (!out[m]) { out[m] = 1; left[m] = left[c] - 1; queue.push(m); } }
  return out;
}

export function buildLand(S: Sphere, f: Pick<Fields, 'height' | 'cause' | 'causeT' | 'crust' | 'biome' | 'ore'>, sea: number, seed: string, k: Climate, r: Rivers): Land {
  const { n, off, nb, pos } = S, biome = new Uint8Array(n), fertile = new Float32Array(n), ore = new Uint8Array(n);
  const noise = makeNoise(mulberry32(hashStr(seed + '/natur'))), steep = new Float32Array(n);
  /** Große Zellen glätten Hänge. Ohne diesen Ausgleich stünde auf groben Netzen doppelt so viel Moor. */
  const rough = 0.33 * Math.sqrt(S.spacingKm / 92);
  const now = f.causeT.reduce((a, b) => Math.max(a, b), 0);
  const volcano = findVolcanoes(S, f, sea, noise), ash = new Uint8Array(n);
  for (let c = 0; c < n; c++) if (volcano[c]) { ash[c] = 1; for (let q = off[c]; q < off[c + 1]; q++) ash[nb[q]] = 1; }
  for (let c = 0; c < n; c++) {
    const h = f.height[c] - sea;
    if (h <= 0) { biome[c] = Biome.Meer; continue; }
    let slope = 0, around = 0;
    for (let q = off[c]; q < off[c + 1]; q++) { const o = Math.max(sea, f.height[nb[q]]); slope = Math.max(slope, Math.abs(f.height[c] - o)); around += o / (off[c + 1] - off[c]); }
    steep[c] = slope / S.spacingKm;
    const t = k.sea[c] - LAPSE * h, rain = k.rain[c], hot = t + k.swing[c], patch = noise(pos[c * 3] * 14, pos[c * 3 + 1] * 14, pos[c * 3 + 2] * 14);
    const river = clamp(Math.log10(1 + r.flow[c] / RIVER), 0, 1.2);
    // Wie viel Regen den Pflanzen bleibt, entscheidet der Boden: Senken und Ufer halten Wasser, Höhen laufen trocken.
    // Deshalb greifen Wald, Steppe und Wüste ineinander, statt an einer Linie zu enden.
    const soil = 1 + clamp(0.5 * patch + 0.35 * noise(pos[c * 3] * 34, pos[c * 3 + 1] * 34 + 6, pos[c * 3 + 2] * 34) + 0.0008 * (around - f.height[c]) + 0.2 * river, -0.35, 0.45), wet = rain * soil;
    let b: number;
    switch (zoneOf(true, t, k.swing[c], wet, k.summer[c])) {
      case Zone.Regenwald: b = Biome.Regenwald; break;
      case Zone.Savanne: b = rain > 1500 + patch * 350 ? Biome.Trockenwald : Biome.Savanne; break;
      case Zone.Wueste: b = Biome.Wueste; break;
      case Zone.Steppe: b = Biome.Steppe; break;
      case Zone.Mittelmeer: b = Biome.Hartlaub; break;
      case Zone.Feucht: b = rain < 750 + patch * 250 ? Biome.Grasland : Biome.Laubwald; break;
      case Zone.Mild: b = t < 7 ? Biome.Mischwald : Biome.Laubwald; break;
      case Zone.Kontinental: b = rain < 420 + patch * 160 ? Biome.Grasland : t > 7 ? Biome.Laubwald : Biome.Mischwald; break;
      // Dauerfrost hält das Wasser im Boden, deshalb steht in Jakutien noch bei 200 mm Regen Wald
      case Zone.Nadelwald: b = wet < 130 ? Biome.Steppe : Biome.Nadelwald; break;
      case Zone.Tundra: b = Biome.Tundra; break;
      default: b = Biome.Eis;
    }
    // Die Baumgrenze liegt überall dort, wo die Wachstumszeit im Mittel 6,4 °C erreicht (Körner und Paulsen 2004): in den Tropen bei
    // rund 4000 m, in den Alpen bei 2000 m, in Skandinavien bei 800 m. Darüber beginnt das Hochgebirge, darunter bleiben die Berge grün.
    const trees = 6.4 + 0.36 * Math.min(k.swing[c], 10);
    // Eine Zelle ist weit und hat Täler. Liegt sie im Mittel niedrig, muss es deutlich zu kalt sein, damit sie als Ganzes über den Bäumen liegt.
    const valleys = 2 * clamp((2800 - h) / 1900, 0, 1);
    if (h > 900 && hot > 0 && b !== Biome.Wueste) {
      if (hot < trees - valleys) b = Biome.Fels;
      else if (b === Biome.Tundra && hot >= trees) b = wet < 450 ? Biome.Steppe : Biome.Nadelwald;
    }
    // Wo mehr Regen fällt, als verdunstet, und das Land zu flach zum Ablaufen ist, entstehen Moore und Sumpfwälder, an großen Strömen Auen wie Sudd und Pantanal
    const spare = clamp(rain / (300 + 50 * Math.max(0, t)), 0, 1.7), soak = spare + 1.1 * river - rough * steep[c] - h / 1500 + 0.9 * patch;
    if (h < 1000 && hot > 8 && t > -9 && rain > 250 && soak > 1.8) b = Biome.Sumpf;
    if (f.biome[c] > Biome.Meer) b = f.biome[c];
    biome[c] = b;
    // Verwitterte Asche gibt den besten Boden, deshalb leben auf Java und am Ätna so viele Menschen neben Vulkanen.
    // Flüsse machen auch Wüsten fruchtbar, steile Hänge und Kälte verhindern Felder
    fertile[c] = clamp((SOIL[b] + (b === Biome.Eis ? 0 : 0.42 * river * smooth(6, 14, hot) + ASH * ash[c] * smooth(6, 14, hot) * smooth(250, 700, rain))) * (1 - 0.75 * smooth(4, 18, steep[c])) * (0.9 + 0.25 * patch), 0, 1);
  }
  // Bodenschätze: Jede Art bekommt ein eigenes Zufallsfeld, Vorkommen liegen auf dessen Gipfeln, wo die Entstehung passt
  const K = f.cause, old = (c: number) => now - f.causeT[c] > 80, by = around(S, volcano, 150), belt = around(S, K.map((k, c) => +(k === Cause.Kollision && !!old(c))), 700);
  const kinds: [number, number, (c: number) => number][] = [
    [Ore.Eisen, 1, (c) => (K[c] === Cause.Kern ? 0.62 : K[c] === Cause.Kollision ? 0.55 : 0.25)],
    // Kupfer und Silber setzen sich aus heißem Wasser unter Vulkanen ab, wie in den Anden
    [Ore.Kupfer, 2, (c) => (by[c] ? 0.78 : K[c] === Cause.Vulkanbogen || K[c] === Cause.Inselbogen ? 0.55 : K[c] === Cause.Kollision ? 0.35 : 0.1)],
    // Kohle entstand in Sümpfen im Vorland alter Gebirge, wie im Ruhrgebiet und in Pennsylvania
    [Ore.Kohle, 3, (c) => (f.height[c] - sea < 700 && k.rain[c] > 350 && f.crust[c] ? (belt[c] ? 0.62 : biome[c] === Biome.Sumpf ? 0.55 : 0.4) : 0)],
    [Ore.Salz, 4, (c) => (r.lake[c] === 3 ? 0.95 : K[c] === Cause.Riss ? 0.7 : f.height[c] - sea < 900 ? (k.zone[c] === Zone.Wueste || k.zone[c] === Zone.Steppe ? 0.62 : 0.3) : 0)],
    [Ore.Silber, 5, (c) => (by[c] ? 0.48 : K[c] === Cause.Vulkanbogen || K[c] === Cause.Kollision ? 0.38 : 0.08)],
    // Gold liegt in alten Faltengebirgen frei, die das Wetter schon tief abgetragen hat, und an Vulkanen
    [Ore.Gold, 6, (c) => (K[c] === Cause.Vulkanbogen ? 0.4 : K[c] === Cause.Kollision && old(c) ? 0.36 : K[c] === Cause.Kern && f.height[c] - sea > 300 ? 0.26 : 0.08)],
    // Rubine und Smaragde wachsen beim Zusammenstoß von Kontinenten, Diamanten stecken in deren ältesten Kernen
    [Ore.Edelsteine, 7, (c) => (K[c] === Cause.Kollision ? 0.38 : K[c] === Cause.Kern && !belt[c] ? 0.3 : 0)],
    [Ore.Sternerz, 8, (c) => (K[c] === Cause.Hotspot ? 0.9 : f.height[c] - sea > 3500 ? 0.3 : 0)],
  ];
  for (const [kind, i, chance] of kinds) {
    const z = 23 * i, value = (c: number) => noise(pos[c * 3] * 16 + z, pos[c * 3 + 1] * 16 - z, pos[c * 3 + 2] * 16 + 2 * z);
    for (let c = 0; c < n; c++) {
      if (biome[c] <= Biome.Meer || biome[c] === Biome.Eis || ore[c]) continue;
      const p = chance(c);
      if (!p) continue;
      const v = value(c);
      if (v < 1.02 - p) continue;
      let top = true;
      for (let q = off[c]; q < off[c + 1] && top; q++) if (value(nb[q]) > v) top = false;
      if (top) ore[c] = kind;
    }
  }
  for (let c = 0; c < n; c++) if (f.ore[c]) ore[c] = f.ore[c] === Ore.Keins || biome[c] <= Biome.Meer ? 0 : f.ore[c];
  return { biome, fertile, ore, volcano, rock: buildRocks(S, f, sea, seed, k, r, volcano) };
}
