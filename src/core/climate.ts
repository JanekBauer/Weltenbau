import type { Sphere } from './sphere';
import { R2D, clamp, smooth } from './vec';
import type { ClimateParams } from './world';

/** Klimazonen, vereinfacht nach Köppen. Die Reihenfolge ist auch die der Farben und Namen. */
export const Zone = {
  Meer: 0, Regenwald: 1, Savanne: 2, Wueste: 3, Steppe: 4, Mittelmeer: 5, Feucht: 6, Mild: 7, Kontinental: 8, Nadelwald: 9, Tundra: 10, Eis: 11,
} as const;

/** Abkühlung je Meter Höhe in °C */
export const LAPSE = 0.006;

/** Klima je Zelle. Es folgt vollständig aus Gelände, Meeresspiegel und Reglern und steht deshalb in keiner Datei. */
export interface Climate {
  /** Jahresmittel in °C, umgerechnet auf Meereshöhe */
  sea: Float32Array;
  /** Um so viel weichen wärmster und kältester Monat vom Mittel ab, in °C */
  swing: Float32Array;
  /** mm im Jahr */
  rain: Float32Array;
  /** Anteil des Regens, der im Sommerhalbjahr fällt */
  summer: Float32Array;
  zone: Uint8Array;
  /** Wind im Jahresmittel nach Osten und Norden, höchstens etwa 1 */
  east: Float32Array;
  north: Float32Array;
  /** Einfluss des Meeres auf die Luft, 1 = Seeluft, 0 = tief im Kontinent */
  ocean: Float32Array;
  /** Anteil des Wassers, den die Luft vorher an Gebirgen verloren hat */
  shadow: Float32Array;
  /** Anteil des Regens, der durch Aufstieg am Hang fällt */
  uplift: Float32Array;
}

const TABLE = [26.5, 26.5, 25.5, 21, 15, 8.5, 0.5, -10, -19, -23];
/** Jahresmittel auf Meereshöhe nach Breitengrad, wie auf der Erde */
export function zonalTemp(lat: number): number {
  const a = Math.min(89.99, Math.abs(lat)) / 10, i = Math.floor(a);
  return TABLE[i] + (TABLE[i + 1] - TABLE[i]) * (a - i);
}
/** So viel Wasser kann Luft halten: je 10 °C gut die Hälfte mehr. */
const capacity = (t: number) => Math.exp(0.048 * Math.min(t, 32));

export function zoneOf(land: boolean, mean: number, swing: number, rain: number, summer: number): number {
  if (!land) return Zone.Meer;
  const hot = mean + swing, cold = mean - swing;
  if (hot < 0) return Zone.Eis;
  if (hot < 10) return Zone.Tundra;
  const need = 20 * mean + (summer > 0.7 ? 280 : summer < 0.3 ? 0 : 140);
  if (rain < need * 0.5) return Zone.Wueste;
  if (rain < need) return Zone.Steppe;
  if (cold >= 18) return rain * Math.min(summer, 1 - summer) > 480 ? Zone.Regenwald : Zone.Savanne;
  if (cold > -2) return summer < 0.36 && hot > 17 ? Zone.Mittelmeer : hot > 21.5 ? Zone.Feucht : Zone.Mild;
  return mean > 3 ? Zone.Kontinental : Zone.Nadelwald;
}

/**
 * Rechnet zwei Halbjahre durch: Sonnenstand verschiebt Windgürtel, Wind trägt Wasser vom Meer ins Land,
 * an Hängen und in aufsteigender Luft regnet es aus.
 */
export function buildClimate(S: Sphere, height: Float32Array, seaLevel: number, params: ClimateParams): Climate {
  const { n, off, nb, pos } = S, dx = S.spacingKm, E = nb.length;
  const out: Climate = {
    sea: new Float32Array(n), swing: new Float32Array(n), rain: new Float32Array(n), summer: new Float32Array(n), zone: new Uint8Array(n),
    east: new Float32Array(n), north: new Float32Array(n), ocean: new Float32Array(n), shadow: new Float32Array(n), uplift: new Float32Array(n),
  };
  const h = new Float32Array(n), lat = new Float32Array(n);
  let land = new Float32Array(n), next = new Float32Array(n);
  for (let c = 0; c < n; c++) { h[c] = Math.max(0, height[c] - seaLevel); lat[c] = Math.asin(clamp(pos[c * 3 + 1], -1, 1)) * R2D; land[c] = height[c] > seaLevel ? 1 : 0; }
  const isLand = land.slice();
  // Wie viel Land liegt im weiteren Umkreis? Große Landflächen heizen sich im Sommer auf und saugen Seeluft an.
  for (let i = Math.round(45 * (92 / dx) ** 2); i > 0; i--) {
    for (let c = 0; c < n; c++) {
      let s = land[c];
      for (let q = off[c]; q < off[c + 1]; q++) s += land[nb[q]];
      next[c] = s / (off[c + 1] - off[c] + 1);
    }
    [land, next] = [next, land];
  }
  // Richtung zu jedem Nachbarn nach Osten und Norden
  const de = new Float32Array(E), dn = new Float32Array(E);
  for (let c = 0; c < n; c++) {
    const x = pos[c * 3], y = pos[c * 3 + 1], z = pos[c * 3 + 2], r = Math.hypot(x, z) || 1, ex = z / r, ez = -x / r;
    for (let q = off[c]; q < off[c + 1]; q++) {
      const m = nb[q] * 3, a = pos[m] - x, b = pos[m + 1] - y, d = pos[m + 2] - z, e = a * ex + d * ez, no = r > 1e-6 ? (b - y * (a * x + b * y + d * z)) / r : 0, l = Math.hypot(e, no) || 1;
      de[q] = e / l; dn[q] = no / l;
    }
  }
  const rains: Float32Array[] = [], temps: Float32Array[] = [];
  for (const north of [1, -1]) {
    const u = new Float32Array(n), v = new Float32Array(n), rise = new Float32Array(n), weight = new Float32Array(E);
    for (let c = 0; c < n; c++) {
      // Der Gürtel der stärksten Sonne wandert mit der Jahreszeit, über Land weiter als über Meer
      const x = lat[c] - north * (4 + 5 * land[c]), side = x < 0 ? -1 : 1, a = Math.abs(x);
      const trade = Math.sin(Math.PI * clamp(a / 29, 0, 1)), west = Math.sin(Math.PI * clamp((a - 29) / 34, 0, 1)), polar = Math.sin(Math.PI * clamp((a - 63) / 40, 0, 1));
      u[c] = -0.85 * trade + west - 0.5 * polar;
      v[c] = side * (-0.5 * trade + 0.28 * west - 0.3 * polar);
      // Monsun: Sommers weht es zum großen Land hin, winters von ihm weg
      let ge = 0, gn = 0;
      for (let q = off[c]; q < off[c + 1]; q++) { const d = land[nb[q]] - land[c]; ge += d * de[q]; gn += d * dn[q]; }
      const pull = 9 * (92 / dx) * (lat[c] * north > 0 ? 1 : -0.6) * smooth(3, 14, Math.abs(lat[c])) * (1 - smooth(32, 50, Math.abs(lat[c])));
      u[c] += clamp(ge * pull, -0.9, 0.9); v[c] += clamp(gn * pull, -0.9, 0.9);
      // Aufsteigende Luft bringt Regen, absinkende im Hochdruckgürtel trocknet
      const coast = clamp(ge * 14 * (92 / dx), -1, 1), summer = lat[c] * north > 0;
      rise[c] = 0.05 + 3 * Math.exp(-((a / 9) ** 2)) + 1.6 * Math.exp(-(((a - 54) / 12.5) ** 2)) + 0.2 * smooth(60, 75, a);
      // Ostküsten der Subtropen bekommen im Sommer feuchte Luft, Westküsten bleiben unter dem Hochdruck trocken
      if (summer && isLand[c]) {
        const belt = (1 - 0.75 * land[c]) * smooth(16, 26, Math.abs(lat[c])) * (1 - smooth(38, 48, Math.abs(lat[c])));
        // Monsun: Liegt das Land polwärts der Küste, zieht es die feuchte Luft vom Äquator an
        const monsoon = smooth(6, 14, Math.abs(lat[c])) * (1 - smooth(26, 34, Math.abs(lat[c]))) * clamp(gn * north * 14 * (92 / dx), 0, 1);
        rise[c] = Math.max(0.04, rise[c] + 1.5 * monsoon + belt * (coast < 0 ? -1.1 * coast : -0.3 * coast));
      }
      out.east[c] += u[c] / 2; out.north[c] += v[c] / 2;
    }
    for (let c = 0; c < n; c++) {
      let s = 0;
      for (let q = off[c]; q < off[c + 1]; q++) { weight[q] = 0.1 + Math.max(0, -(u[c] * de[q] + v[c] * dn[q])); s += weight[q]; }
      for (let q = off[c]; q < off[c + 1]; q++) weight[q] /= s;
    }
    /** Vom Wind getragene Werte einschwingen lassen; abwechselnd vor und zurück geht es am schnellsten. */
    const carry = (rounds: number, cell: (c: number) => void) => {
      for (let i = 0; i < rounds; i++) if (i % 2) for (let c = n - 1; c >= 0; c--) cell(c); else for (let c = 0; c < n; c++) cell(c);
    };
    const rounds = Math.round(26 * (92 / dx));
    const ocean = new Float32Array(n).fill(0.5), toSea = 1 - Math.exp(-dx / 350), toLand = Math.exp(-dx / 2200);
    carry(rounds, (c) => {
      let s = 0;
      for (let q = off[c]; q < off[c + 1]; q++) s += weight[q] * ocean[nb[q]];
      ocean[c] = isLand[c] ? s * toLand : s + (1 - s) * toSea;
    });
    const temp = new Float32Array(n), cap = new Float32Array(n);
    for (let c = 0; c < n; c++) {
      const a = Math.abs(lat[c]), o = ocean[c];
      // Seeluft macht Winter mild, trockenes Land wird in den Subtropen besonders heiß
      const mean = zonalTemp(a) + params.warm * (0.8 + 0.5 * smooth(30, 80, a)) + (isLand[c] ? 9 * (o - 0.42) * smooth(36, 56, a) + 9 * (1 - o) * smooth(9, 20, a) * (1 - smooth(28, 40, a)) : 0);
      const swing = (o * 0.1 + (1 - o) * 0.4) * Math.min(a, 62) * (1 - 0.25 * smooth(68, 88, a));
      out.sea[c] += mean / 2; out.swing[c] += swing / 2; out.ocean[c] += o / 2;
      temp[c] = mean + 0.75 * swing * (lat[c] * north > 0 ? 1 : -1);
      cap[c] = capacity(temp[c] - LAPSE * h[c]);
    }
    const water = cap.slice(), lost = new Float32Array(n), rain = new Float32Array(n), slope = new Float32Array(n), wet = 1 - Math.exp(-dx / 900);
    carry(rounds, (c) => {
      let w = 0, l = 0;
      for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; w += weight[q] * water[m]; l += weight[q] * lost[m]; }
      if (!isLand[c]) { w += Math.max(0, 0.8 * cap[c] - w) * wet; l *= 1 - wet; }
      const hang = Math.max(0, w - 0.8 * cap[c]) * 0.55, fall = (w - hang) * (1 - Math.exp((-dx * rise[c]) / 1500));
      rain[c] = 0.3 * hang + fall; slope[c] = 0.3 * hang;
      // Ein großer Teil des Regens verdunstet über Land wieder und zieht weiter
      water[c] = w - hang * 0.85 - fall * (isLand[c] ? 0.22 : 0.6);
      lost[c] = Math.min(1, l + (hang / (w + 1e-6)) * (1 - l));
    });
    for (let c = 0; c < n; c++) {
      rain[c] *= (RAIN / dx) * params.wet * (0.55 + 0.45 * Math.min(1.2, Math.hypot(u[c], v[c])));
      out.shadow[c] += lost[c] / 2;
      out.uplift[c] += slope[c] * (RAIN / dx) * params.wet;
    }
    rains.push(rain); temps.push(temp);
  }
  for (let c = 0; c < n; c++) {
    const [a, b] = lat[c] >= 0 ? [rains[0][c], rains[1][c]] : [rains[1][c], rains[0][c]], raw = (a + b) / 2;
    // Heiße, trockene Luft lässt schwache Schauer verdunsten, bevor sie den Boden erreichen
    const dry = 60 + 420 * smooth(10, 24, out.sea[c] - LAPSE * h[c]), r = (raw * raw * (1 + dry / 1500)) / (raw + dry + 1e-3);
    out.rain[c] = r; out.summer[c] = raw > 0 ? a / (a + b) : 0.5;
    out.uplift[c] = raw > 0 ? Math.min(1, out.uplift[c] / (a + b)) : 0;
    out.zone[c] = zoneOf(!!isLand[c], out.sea[c] - LAPSE * h[c], out.swing[c], r, out.summer[c]);
  }
  return out;
}
/** Rechnet Wasser der Luft in mm Regen im Jahr um, an der Erde geeicht */
const RAIN = 1500000;
