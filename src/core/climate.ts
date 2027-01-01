import { hashStr, makeNoise, mulberry32 } from './random';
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
  /** Um so viele Grad macht die Meeresströmung das Wasser wärmer oder kälter, an Land 0 */
  current: Float32Array;
}

/* Die Zahlen in dieser Datei sind an Klimawerten der Erde nachgestellt */
const TABLE = [27.1, 27.8, 26.1, 21.3, 13.3, 8.26, 1.3, -10.5, -18.4, -23];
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
 * Meeresströmungen: Um wie viele Grad das Wasser wärmer oder kälter ist, als die Breite erwarten lässt.
 * In den Subtropen kreist das Wasser so, dass an den Westküsten der Kontinente kaltes aufsteigt und an ihren Ostküsten
 * warmes polwärts zieht. In höheren Breiten ist es umgekehrt, deshalb ist Norwegen eisfrei und Labrador nicht.
 */
function currents(S: Sphere, land: Float32Array, lat: Float32Array, de: Float32Array, dn: Float32Array): Float32Array {
  const { n, off, nb } = S, out = new Float32Array(n), fade = Math.exp(-S.spacingKm / 1900);
  /** 1 an einer Küste in dieser Himmelsrichtung, mit dem Abstand abnehmend */
  const seas: number[] = [], share = new Float32Array(nb.length);
  for (let c = 0; c < n; c++) if (!land[c]) seas.push(c);
  const shore = (toward: (c: number, q: number) => number) => {
    const v = land.slice();
    for (const c of seas) {
      let w = 0;
      for (let q = off[c]; q < off[c + 1]; q++) { const g = Math.max(0, toward(c, q)); w += share[q] = g * g * g; }
      for (let q = off[c]; q < off[c + 1]; q++) share[q] = w ? (share[q] / w) * fade : 0;
    }
    for (let i = 0; i < 8; i++) for (let j = 0; j < seas.length; j++) {
      const c = seas[i % 2 ? seas.length - 1 - j : j];
      let s = 0;
      for (let q = off[c], end = off[c + 1]; q < end; q++) s += share[q] * v[nb[q]];
      v[c] = s;
    }
    return v;
  };
  const east = shore((_, q) => de[q]), west = shore((_, q) => -de[q]), pole = shore((c, q) => (lat[c] < 0 ? -dn[q] : dn[q]));
  for (let c = 0; c < n; c++) if (!land[c]) {
    // In engen Meeren zwischen zwei Küsten kreist nichts
    const a = Math.abs(lat[c]), e = east[c] * (1 - west[c]), w = west[c] * (1 - east[c]);
    const sub = smooth(5, 15, a) * (1 - smooth(32, 42, a)), high = smooth(40, 50, a) * (1 - smooth(70, 80, a));
    // Liegt in den Tropen Land polwärts, kehrt der Monsun den Wind um, und kaltes Wasser steigt nicht auf
    const rises = 1 - pole[c] * (1 - smooth(18, 28, a));
    out[c] = sub * (0.575 * w - 8.61 * e * rises) + high * (8.54 * e - 9 * w);
  }
  return out;
}

/**
 * Rechnet zwei Halbjahre durch: Sonnenstand verschiebt Windgürtel, Wind trägt Wasser vom Meer ins Land,
 * an Hängen und in aufsteigender Luft regnet es aus.
 */
export function buildClimate(S: Sphere, height: Float32Array, seaLevel: number, params: ClimateParams): Climate {
  const { n, off, nb, pos } = S, dx = S.spacingKm, E = nb.length;
  const out: Climate = {
    sea: new Float32Array(n), swing: new Float32Array(n), rain: new Float32Array(n), summer: new Float32Array(n), zone: new Uint8Array(n),
    east: new Float32Array(n), north: new Float32Array(n), ocean: new Float32Array(n), shadow: new Float32Array(n), uplift: new Float32Array(n), current: new Float32Array(n),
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
  // Die Windgürtel liegen nie genau auf einem Breitengrad: Sie schlagen feste Wellen und rücken zu der Seite, auf der mehr Land liegt
  const waves = makeNoise(mulberry32(hashStr('windgürtel'))), sway = new Float32Array(n), front = new Float32Array(n);
  for (let c = 0; c < n; c++) {
    const x = pos[c * 3], y = pos[c * 3 + 1], z = pos[c * 3 + 2];
    let gn = 0;
    for (let q = off[c]; q < off[c + 1]; q++) gn += (land[nb[q]] - land[c]) * dn[q];
    // Die Höhenwinde schlagen feste Bögen: Auf derselben Breite ist es mal milder, mal kälter, wie in Westeuropa und Labrador
    front[c] = 0.564 * (4 * waves(x * 2.7 - 5, y * 2.7, z * 2.7 + 8) + 3 * waves(x * 7.5, y * 7.5 - 9, z * 7.5)) * smooth(26, 42, Math.abs(lat[c]));
    sway[c] = 5 * waves(x * 2.3 + 9, y * 2.3, z * 2.3) + 2.6 * waves(x * 6, y * 6 + 5, z * 6) + 8 * waves(x * 9, y * 9 + 5, z * 9) * (1 - smooth(9, 20, Math.abs(lat[c]))) + 3 * clamp(gn * 14 * (92 / dx), -1, 1) * (1 - smooth(10, 25, Math.abs(lat[c])));
  }
  const current = out.current = currents(S, isLand, lat, de, dn);
  const rains: Float32Array[] = [], temps: Float32Array[] = [], peaks = new Float32Array(n);
  for (const north of [1, -1]) {
    const u = new Float32Array(n), v = new Float32Array(n), rise = new Float32Array(n), weight = new Float32Array(E);
    for (let c = 0; c < n; c++) {
      // Der Gürtel der stärksten Sonne wandert mit der Jahreszeit, über Land weiter als über Meer
      const x = lat[c] - north * (4 + 5 * land[c]) - sway[c], side = x < 0 ? -1 : 1, a = Math.abs(x);
      const trade = Math.sin(Math.PI * clamp(a / 29, 0, 1)), west = Math.sin(Math.PI * clamp((a - 29) / 34, 0, 1)), polar = Math.sin(Math.PI * clamp((a - 63) / 40, 0, 1));
      u[c] = -0.85 * trade + west - 0.5 * polar;
      v[c] = side * (-0.5 * trade + 0.28 * west - 0.3 * polar);
      // Monsun: Sommers weht es zum großen Land hin, winters von ihm weg
      let ge = 0, gn = 0;
      for (let q = off[c]; q < off[c + 1]; q++) { const d = land[nb[q]] - land[c]; ge += d * de[q]; gn += d * dn[q]; }
      const pull = 11.5 * (92 / dx) * (lat[c] * north > 0 ? 1 : -0.6) * smooth(3, 14, Math.abs(lat[c])) * (1 - smooth(32, 50, Math.abs(lat[c])));
      u[c] += clamp(ge * pull, -0.9, 0.9); v[c] += clamp(gn * pull, -0.9, 0.9);
      // Aufsteigende Luft bringt Regen, absinkende im Hochdruckgürtel trocknet
      const coast = clamp(ge * 14 * (92 / dx), -1, 1), summer = lat[c] * north > 0;
      rise[c] = 0.122 + 2.28 * Math.exp(-((a / 9.62) ** 2)) + 1.84 * Math.exp(-(((a - 67.2) / 20.2) ** 2)) + 0.208 * smooth(60, 75, a);
      // Ostküsten der Subtropen bekommen im Sommer feuchte Luft, Westküsten bleiben unter dem Hochdruck trocken
      if (summer && isLand[c]) {
        const belt = (1 - 0.75 * land[c]) * smooth(16, 26, Math.abs(lat[c])) * (1 - smooth(38, 48, Math.abs(lat[c])));
        // Monsun: Liegt das Land polwärts der Küste, zieht es die feuchte Luft vom Äquator an
        const monsoon = smooth(6, 14, Math.abs(lat[c])) * (1 - smooth(26, 34, Math.abs(lat[c]))) * clamp(gn * north * 14 * (92 / dx), 0, 1);
        rise[c] = Math.max(0.04, rise[c] + 1.03 * monsoon + belt * (coast < 0 ? -1.31 * coast : -0.278 * coast));
      }
      if (isLand[c]) {
        // In den Tropen strömt der Passat an breiten Ostküsten noch flach ins Land und steigt erst weiter innen auf.
        // Deshalb ist Ostafrika am Äquator trocken und das Kongobecken nass. Auf Inseln fehlt dieser Gegensatz.
        const tropic = 1 - smooth(11, 19, Math.abs(lat[c]));
        rise[c] *= 1 + tropic * (0.12 * land[c] * clamp(1 + coast, 0, 1) - 0.589 * clamp(-coast * 1.5, 0, 1) * smooth(0.35, 0.6, land[c]));
      }
      out.east[c] += u[c] / 2; out.north[c] += v[c] / 2;
    }
    for (let c = 0; c < n; c++) {
      let s = 0;
      // Tiefdruckgebiete der mittleren Breiten mischen die Luft auch quer zum Wind
      const mix = 0.147 + STORMS * smooth(24, 36, Math.abs(lat[c])) * (1 - smooth(56, 70, Math.abs(lat[c])));
      for (let q = off[c]; q < off[c + 1]; q++) { weight[q] = mix + Math.max(0, -(u[c] * de[q] + v[c] * dn[q])); s += weight[q]; }
      for (let q = off[c]; q < off[c + 1]; q++) weight[q] /= s;
    }
    /** Vom Wind getragene Werte einschwingen lassen; abwechselnd vor und zurück geht es am schnellsten. */
    const carry = (rounds: number, cell: (c: number) => void) => {
      for (let i = 0; i < rounds; i++) if (i % 2) for (let c = n - 1; c >= 0; c--) cell(c); else for (let c = 0; c < n; c++) cell(c);
    };
    const rounds = Math.round(26 * (92 / dx));
    const ocean = new Float32Array(n).fill(0.5), toSea = 1 - Math.exp(-dx / 350), toLand = Math.exp(-dx / 2300);
    carry(rounds, (c) => {
      let s = 0;
      for (let q = off[c]; q < off[c + 1]; q++) s += weight[q] * ocean[nb[q]];
      ocean[c] = isLand[c] ? s * toLand : s + (1 - s) * toSea;
    });
    // Der Wind trägt die Wärme oder Kälte der Meeresströmungen ins Land
    const drift = current.slice(), fades = Math.exp(-dx / 900);
    carry(Math.max(4, rounds >> 1), (c) => {
      if (!isLand[c]) return;
      let s = 0, near = 0, k = 0;
      for (let q = off[c]; q < off[c + 1]; q++) { s += weight[q] * drift[nb[q]]; if (!isLand[nb[q]]) { near += current[nb[q]]; k++; } }
      drift[c] = k ? 0.5 * s + (0.4 * near) / k : s * fades;
    });
    // Über kaltem Wasser liegt die Luft still und regnet kaum ab, deshalb reichen Wüsten dort bis ans Meer
    for (let c = 0; c < n; c++) rise[c] *= drift[c] < 0 && Math.abs(lat[c]) < 34 ? Math.exp((drift[c] / CALM) * (1 - smooth(26, 34, Math.abs(lat[c])))) : 1 + 0.05 * Math.max(0, drift[c]);
    const temp = new Float32Array(n), cap = new Float32Array(n);
    for (let c = 0; c < n; c++) {
      const a = Math.abs(lat[c]), o = ocean[c];
      // Seeluft macht Winter mild, trockenes Land wird in den Subtropen besonders heiß
      const mean = zonalTemp(a) + front[c] + params.warm * (0.8 + 0.5 * smooth(30, 80, a)) + (isLand[c] ? 9 * (o - 0.42) * smooth(36, 56, a) + 4.4 * (1 - o) * smooth(9, 20, a) * (1 - smooth(28, 40, a)) : 0) + drift[c]
        // Hochebenen heizen sich in trockener Luft stärker auf als freie Luft in derselben Höhe
        + 3.53 * Math.min(1.6, h[c] / 1000) * (1 - o) * smooth(18, 28, a) * (1 - smooth(42, 50, a));
      const swing = (o * 0.1 + (1 - o) * 0.347) * Math.min(a, 62) * (1 - 0.25 * smooth(68, 88, a));
      out.sea[c] += mean / 2; out.swing[c] += swing / 2; out.ocean[c] += o / 2;
      temp[c] = mean + 0.75 * swing * (lat[c] * north > 0 ? 1 : -1);
      cap[c] = capacity(temp[c] - LAPSE * h[c]);
    }
    const water = cap.slice(), lost = new Float32Array(n), rain = new Float32Array(n), slope = new Float32Array(n), wet = 1 - Math.exp(-dx / 540);
    // Was sich je Zelle nicht ändert, steht vor der Schleife fest: der Anteil, der ausregnet, und wie stark ein Hang den Wind auspresst
    const falls = new Float32Array(n), press = new Float32Array(n), climb = new Float32Array(n);
    for (let c = 0; c < n; c++) {
      let up = 0;
      if (isLand[c]) for (let q = off[c]; q < off[c + 1]; q++) up += weight[q] * Math.max(0, h[c] - h[nb[q]]);
      falls[c] = 1 - Math.exp((-dx * rise[c]) / 1600);
      climb[c] = up;
      press[c] = Math.min(0.3, up / CLIMB) * smooth(33, 47, Math.abs(lat[c]));
    }
    carry(rounds, (c) => {
      let w = 0, l = 0;
      for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q]; w += weight[q] * water[m]; l += weight[q] * lost[m]; }
      if (!isLand[c]) { w += Math.max(0, 0.743 * cap[c] - w) * wet; l *= 1 - wet; }
      const hang = Math.max(0, w - 1.18 * cap[c]) * 0.55, squeeze = w * press[c], fall = (w - hang - squeeze) * falls[c];
      rain[c] = 0.3 * hang + fall + squeeze; slope[c] = 0.3 * hang + squeeze;
      // Ein großer Teil des Regens verdunstet über Land wieder und zieht weiter
      water[c] = w - squeeze * 0.85 - hang * 0.85 - fall * (isLand[c] ? 0.266 : 0.6);
      lost[c] = Math.min(1, l + ((hang + squeeze) / (w + 1e-6)) * (1 - l));
    });
    for (let c = 0; c < n; c++) {
      rain[c] *= (RAIN / dx) * params.wet * (0.55 + 0.45 * Math.min(1.2, Math.hypot(u[c], v[c]))) * (lat[c] * north > 0 ? 1 : 1 + GALES * ocean[c] * smooth(36, 48, Math.abs(lat[c])) * (1 - smooth(66, 80, Math.abs(lat[c]))));
      out.shadow[c] += lost[c] / 2;
      // Gipfel und Täler sind kleiner als eine Zelle: Wo der Wind feucht ansteigt, regnet es mehr, als die mittlere Höhe hergibt
      const moist = smooth(DRY, WET, rain[c]) * Math.max(0, 1 - 1.7 * lost[c]);
      peaks[c] += (PEAKS * moist * clamp((climb[c] - FLAT) / STEEP, 0, 1)) / 2;
      out.uplift[c] += slope[c] * (RAIN / dx) * params.wet;
    }
    rains.push(rain); temps.push(temp);
  }
  for (let c = 0; c < n; c++) {
    const [a, b] = lat[c] >= 0 ? [rains[0][c], rains[1][c]] : [rains[1][c], rains[0][c]], raw = (a + b) / 2;
    // Heiße, trockene Luft lässt schwache Schauer verdunsten, bevor sie den Boden erreichen.
    // Die steile Kurve trennt Wüste und Regenwald so deutlich wie auf der Erde (Wüste etwa ein Fünftel des Landes)
    const dry = 56.7 + 1200 * smooth(13, 25, out.sea[c] - LAPSE * h[c]), r = ((raw ** 3.66 * (1 + dry / 6500)) / (raw ** 2.65 + dry ** 2.65 + 1e-3)) * (1 + peaks[c] * (1 - smooth(FULL / 2, FULL, raw)));
    out.rain[c] = r; out.summer[c] = raw > 0 ? a / (a + b) : 0.5;
    out.uplift[c] = raw > 0 ? Math.min(1, out.uplift[c] / (a + b)) : 0;
    out.zone[c] = zoneOf(!!isLand[c], out.sea[c] - LAPSE * h[c], out.swing[c], r, out.summer[c]);
  }
  return out;
}
/** Je kälter das Wasser, desto weniger steigt die Luft auf */
const CALM = 4.37;
const STORMS = 0.35;
/** Rechnet Wasser der Luft in mm Regen im Jahr um, an der Erde geeicht */
const RAIN = 1700000;
/** Steigt der Wind an einer Küste um so viele Meter, regnet er sich ganz aus. Darum ist es in Westnorwegen und Patagonien so nass. */
const CLIMB = 8800;
/**
 * Gebirgsregen, an der Erde geeicht: höchstens so viel mehr (2,95 = knapp das Vierfache). Er beginnt ab FLAT Metern Anstieg,
 * ist nach weiteren STEEP Metern voll da und braucht feuchte Luft (DRY bis WET mm im Halbjahreswert).
 * Wo es ohnehin sehr viel regnet (ab FULL mm), kommt nichts dazu.
 * Er kommt obendrauf und nimmt den Gegenden dahinter kein Wasser weg.
 */
const PEAKS = 2.95, FLAT = 80, STEEP = 600, DRY = 350, WET = 1150, FULL = 2300;
/** Winterstürme bringen den Küsten der mittleren Breiten zusätzlichen Regen */
const GALES = 0.4;
