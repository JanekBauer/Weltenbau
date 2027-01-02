import { LAKE_REACH } from '../core/shown';
import { CONE_CODE } from './cones';
import { LINES_GRID, LINES_W } from './lines';
import { SCAPE_CODE } from './scapes';
import { GLYPH_COLS, GLYPH_ROWS } from './glyphs';

/** Alle Farben der Karte: Höhenstufen eines physischen Schulatlas. Höhe in Metern über dem Meer, Farbe als RGB 0 bis 255. */
export const TINTS: [number, string][] = [
  [-7500, '#1f4a77'], [-6000, '#2f6a99'], [-5000, '#4a8ab2'], [-4000, '#69a5c5'], [-2500, '#8abdd4'], [-1000, '#9bc8db'], [-200, '#b7dae5'],
  [0, '#8dba84'], [150, '#a9c686'], [400, '#c9d08e'], [800, '#dcc987'], [1400, '#d2ac6e'], [2200, '#bd8955'], [3200, '#a26b47'], [4500, '#87533c'],
];

/** Temperaturstufen in °C */
export const TEMP_TINTS: [number, string][] = [
  [-35, '#5b4a8c'], [-25, '#5d6cb0'], [-15, '#6f9ac8'], [-5, '#9cc6d8'], [0, '#c5dfd9'], [5, '#d9e5b8'], [10, '#ecdf92'], [15, '#efc76c'], [20, '#e6a350'], [25, '#d3743f'], [30, '#ae4335'],
];
/** Regenstufen in mm im Jahr */
export const RAIN_TINTS: [number, string][] = [
  [0, '#e3cfa0'], [100, '#e2d7a6'], [250, '#d5dba6'], [500, '#b3d29f'], [750, '#8ac49f'], [1000, '#62b1a5'], [1500, '#3f95ab'], [2000, '#2f74a3'], [3000, '#2b518f'], [4500, '#30346f'],
];
/** Farben der Klimazonen in der Reihenfolge von `Zone` */
export const ZONE_COLORS = ['#7fb0cb', '#1d6b43', '#a9b14a', '#e6c07b', '#d2c287', '#b98a3c', '#6fb35a', '#4a9465', '#8aa87c', '#477c78', '#a9b5a4', '#eef4f6'];

/** Natürliche Farben der Landschaften in der Reihenfolge von `Biome` */
export const BIOME_COLORS = ['#7fb0cb', '#7fb0cb', '#2f6f43', '#6f9448', '#b0ac58', '#e3cb97', '#c4b777', '#8f9a53', '#5f9a4c', '#4e8656', '#3f6f56', '#a3a88a', '#eef4f6', '#9a8c7e', '#747b4e', '#96b95f'];
/** Fruchtbarkeit von karg bis reich */
export const SOIL_TINTS = ['#d9c7a0', '#d5cf8d', '#b3c774', '#7fae5c', '#4b8f4c'];

export const HEAD = `precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube; precision highp sampler3D;`;

const FACE = `vec4 onFace(vec3 p, int f) {
  vec3 q = f == 0 ? vec3(-p.z, -p.y, p.x) : f == 1 ? vec3(p.z, -p.y, -p.x)
         : f == 2 ? vec3(p.x, p.z, p.y) : f == 3 ? vec3(p.x, -p.z, -p.y)
         : f == 4 ? vec3(p.x, -p.y, p.z) : vec3(-p.x, -p.y, -p.z);
  return vec4(q.xy, 0.0, q.z);
}`;

/** Zeichnet das Kugelnetz auf eine Würfelseite. `position` enthält die drei Zellnummern des Dreiecks. */
export const cubeVert = `${HEAD}
in vec3 position;
uniform sampler2D uPos; uniform sampler2D uData; uniform int uFace; uniform vec3 uBiome[${BIOME_COLORS.length}];
${FACE}
out vec4 vH; out vec4 vLand; flat out vec3 vPlate, vPaint, vEdge; out vec3 vBary;
const int W = 512;
vec4 cell(sampler2D t, float i) { int k = int(i + 0.5); return texelFetch(t, ivec2(k % W, k / W), 0); }
void main() {
  int corner = gl_VertexID % 3;
  vec4 d = cell(uData, position[corner]);
  vec3 p = cell(uPos, position[corner]).xyz;
  // y enthält Platte + 256 × Klimazone + 4096 × Jahresschwankung + 2^18 × Landschaft + 2^22 × Fruchtbarkeit
  // w enthält Regen + 16384 × Küstenart
  vEdge = vec3(floor(cell(uData, position.x).w / 16384.0), floor(cell(uData, position.y).w / 16384.0), floor(cell(uData, position.z).w / 16384.0));
  vH = vec4(d.x / 1000.0, d.z / 10.0, mod(d.w, 16384.0) / 1000.0, mod(floor(d.y / 4096.0), 64.0) / 10.0);
  vPlate = vec3(cell(uData, position.x).y, cell(uData, position.y).y, cell(uData, position.z).y);
  vPaint = vec3(cell(uPos, position.x).w, cell(uPos, position.y).w, cell(uPos, position.z).w);
  vBary = vec3(corner == 0, corner == 1, corner == 2);
  vLand = vec4(uBiome[int(d.y / 262144.0) % 16], floor(d.y / 4194304.0) / 3.0);
  gl_Position = onFace(p, uFace);
}`;
/** Höhe in km, Temperatur auf Meereshöhe in 10 °C, Regen in m und Jahresschwankung in 10 °C, zwischen den Zellmitten verlaufend */
export const heightFrag = `${HEAD}
in vec4 vH; flat in vec3 vPlate; in vec3 vBary; out vec4 o;
void main() { o = vH; }`;
/** Farbe der nächsten Zelle für Reiche, Völker und Ähnliches, Deckkraft 0 heißt niemand */
export const paintFrag = `${HEAD}
flat in vec3 vPaint; in vec3 vBary; uniform float uPaintKin; out vec4 o;
void main() {
  float p = vBary.x > vBary.y ? (vBary.x > vBary.z ? vPaint.x : vPaint.z) : (vBary.y > vBary.z ? vPaint.y : vPaint.z);
  // Mit Gruppen (Provinzen eines Reichs): je 6 Bit für Rot, Grün, Blau und die Gruppe, die in der Deckkraft steht
  if (uPaintKin > 0.0 && p > 0.0) { o = vec4(vec3(floor(p / 262144.0), mod(floor(p / 4096.0), 64.0), mod(floor(p / 64.0), 64.0)) / 63.0, (192.0 + mod(p, 64.0)) / 255.0); return; }
  o = p <= 0.0 ? vec4(0.0) : vec4(mod(floor(p / 65536.0), 256.0), mod(floor(p / 256.0), 256.0), mod(p, 256.0), 255.0) / 255.0;
}`;
/** Farbe der Landschaft und Fruchtbarkeit, zwischen den Zellmitten verlaufend */
export const landFrag = `${HEAD}
in vec4 vLand; out vec4 o; void main() { o = vLand; }`;
/**
 * Flüsse als Bänder: rot und grün = Weg zur Flussmitte nach Osten und Norden, blau = Größe des Flusses, Deckkraft = Nähe zur Mitte.
 * Ein Weg mit Richtung wechselt über dem Fluss das Vorzeichen und trifft deshalb auch zwischen zwei Texeln genau die Mitte.
 * Eine bloße Entfernung täte das nicht, dünne Flüsse zerfielen beim Hineinzoomen in Striche.
 */
export const riverVert = `${HEAD}
in vec3 position; in vec4 side; uniform int uFace; out vec4 vSide;
${FACE}
void main() { vSide = side; gl_Position = onFace(position, uFace); }`;
export const riverFrag = `${HEAD}
in vec4 vSide; out vec4 o;
void main() {
  float far = min(abs(vSide.x), 1.0);
  o = vec4((-vSide.x * normalize(vSide.zw) * 127.0 + 128.0) / 255.0, vSide.y, 1.0 - far);
  gl_FragDepth = far;
}`;
/** Abstand in km zum Bogen um den Punkt `k` der Flusslinien. Er läuft von der Mitte vor dem Punkt zur Mitte danach, so haben die Läufe keine Ecken.
 *  Dahinter Größe und Wasserfarbe an der nächsten Stelle. Braucht `uLines`. */
const ARC = `vec4 linePoint(int k) { return texelFetch(uLines, ivec2(k % ${LINES_W}, k / ${LINES_W}), 0); }
vec3 arc(vec3 p, int k) {
  vec4 A = linePoint(k - 1), B = linePoint(k), C = linePoint(k + 1);
  vec3 a = (A.xyz + B.xyz) * 0.5 - p, b = B.xyz - p, c = (B.xyz + C.xyz) * 0.5 - p, from = a; float best = 9.0, at = 0.0;
  for (int i = 1; i <= 4; i++) {
    float t = float(i) * 0.25; vec3 to = mix(mix(a, b, t), mix(b, c, t), t), way = to - from;
    float u = clamp(-dot(from, way) / max(dot(way, way), 1e-14), 0.0, 1.0), far = length(from + way * u);
    if (far < best) { best = far; at = t - 0.25 + 0.25 * u; }
    from = to;
  }
  vec3 w = vec3(A.w, B.w, C.w), big = floor(w), dye = (w - big) * 4.0; float l = max(0.5 - at, 0.0), m = max(at - 0.5, 0.0); vec3 share = vec3(l, 1.0 - l - m, m);
  return vec3(best * 6371.0, dot(big, share) * 0.001, dot(dye, share));
}`;
/** Talsohle entlang der Flüsse: rot = Höhe des Wassers in km, blau = Nähe zur Mitte, beide nur gültig, wo grün über null ist. */
export const bedFrag = `${HEAD}
in vec4 vSide; out vec4 o;
void main() { float far = min(abs(vSide.x), 1.0); o = vec4(vSide.y, 1.0, 1.0 - far, 1.0); gl_FragDepth = far; }`;
/** Seen als Entfernung zum Ufer: `side` = Platz im Quadrat und halbe Achsen in km. Im Bild steht 0,5 für das Ufer, darüber liegt Wasser.
 *  Salzpfannen kommen mit negativer erster Achse und stehen ebenso in Grün. */
export const lakeFrag = `${HEAD}
in vec4 vSide; out vec4 o;
void main() {
  vec2 half_ = abs(vSide.zw), at = vSide.xy * (half_ + ${LAKE_REACH.toFixed(1)}); float far = length(at / half_);
  if (vSide.w < 0.0) { float in_ = 0.5 + (half_.y - length(vec2(max(abs(at.x) - half_.x + half_.y, 0.0), at.y))) / ${(2 * LAKE_REACH).toFixed(1)}; o = vSide.z < 0.0 ? vec4(0.0, in_, 0.0, 0.0) : vec4(in_, 0.0, 0.0, 0.0); return; }
  float bank = 0.5 + (1.0 - far) * length(at) / max(far, 0.02) / ${(2 * LAKE_REACH).toFixed(1)};
  o = vSide.z < 0.0 ? vec4(0.0, bank, 0.0, 0.0) : vec4(bank, 0.0, 0.0, 0.0);
}`;
/** Farbe des Flusswassers im blauen Kanal der Seen: 0,25 schwarz, 0,5 klar, 0,75 milchig, 1 trüb */
export const dyeFrag = `${HEAD}
in vec4 vSide; out vec4 o; void main() { o = vec4(0.0, 0.0, (vSide.x + 1.0) * 0.25, 1.0); }`;
/** Riffe im Deckkraft-Kanal der Seen: bis 0,5 Küstenriff, darüber Atoll mit dem Abstand zu seiner Mitte */
export const reefFrag = `${HEAD}
in vec4 vSide; out vec4 o;
void main() { float r = length(vSide.xy); if (r >= 1.0) discard; o = vec4(0.0, 0.0, 0.0, vSide.z > 0.5 ? 1.0 - 0.5 * r : 0.48 * min(1.0, 1.6 * (1.0 - r))); }`;
/** Schein einer Stadt bei Nacht: `side` = Platz im Quadrat und Stärke */
export const lightFrag = `${HEAD}
in vec4 vSide; out vec4 o;
void main() { float r = length(vSide.xy); o = vSide.w > 0.5 ? vec4(0.0, max(0.0, 1.0 - abs(vSide.x)), 0.0, 1.0) : vec4(vSide.z * (exp(-r * r * 9.0) + 0.22 * max(0.0, 1.0 - r)), 0.0, 0.0, 1.0); }`;
/** Plattennummer, Klimazone, Landschaft und Küstenart (Werte von `Coast`) der nächsten Zelle */
export const plateFrag = `${HEAD}
in vec4 vH; flat in vec3 vPlate, vEdge; in vec3 vBary; out vec4 o;
void main() {
  float edge = vBary.x > vBary.y ? (vBary.x > vBary.z ? vEdge.x : vEdge.z) : (vBary.y > vBary.z ? vEdge.y : vEdge.z);
  float p = vBary.x > vBary.y ? (vBary.x > vBary.z ? vPlate.x : vPlate.z) : (vBary.y > vBary.z ? vPlate.y : vPlate.z);
  o = vec4(mod(p, 256.0) / 255.0, mod(floor(p / 256.0), 16.0) / 255.0, mod(floor(p / 262144.0), 16.0) / 255.0, edge / 255.0);
}`;

/** Weiches Rauschen aus dem Würfel der Zufallswerte, je Wert von -1 bis 1 */
const NOISE = `vec4 noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return texture(uNoise, (i + f + 0.5) / 64.0) * 2.0 - 1.0; }
// Dreht jede Stufe des Rauschens, sonst wird dessen Würfelraster als Karomuster sichtbar
const mat3 TURN = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);`;

/** Farben der Plattenränder: ruhig, zusammen, vorbei, auseinander */
export const RIM_COLORS = ['#5d6a70', '#8b1d5e', '#1f6b52', '#d8521b'];
/** So viele Tiefdruckwirbel ziehen über die Welt */
export const STORMS = 11;
/**
 * Wolken eines Tages, einmal je Klima auf den Würfel gemalt: rot = dichte Wolken, grün = dünne Schleier, blau = Wölbung der Oberseite.
 * Wo es viel regnet, stehen viele. Um jedes Tief dreht sich die Luft, das wickelt sie zu Spiralen auf.
 */
export const cloudFrag = `${HEAD}
uniform samplerCube uHeight; uniform sampler3D uNoise; uniform int uFace; uniform vec2 uFaceSize; uniform vec3 uStorm[${STORMS}]; uniform float uStormSize[${STORMS}];
out vec4 o;
${NOISE}
float billow(vec3 q, float f, int n) { float s = 0.0, a = 0.5; for (int i = 0; i < n; i++) { vec4 v = noise(q * f + float(i) * 4.3); s += a * v.x; q = TURN * (q + v.yzw * 0.16 / f); a *= 0.56; f *= 2.03; } return s; }
void main() {
  vec2 k = gl_FragCoord.xy / uFaceSize * 2.0 - 1.0;
  vec3 d = normalize(uFace == 0 ? vec3(1.0, -k.y, -k.x) : uFace == 1 ? vec3(-1.0, -k.y, k.x) : uFace == 2 ? vec3(k.x, 1.0, k.y) : uFace == 3 ? vec3(k.x, -1.0, -k.y) : uFace == 4 ? vec3(k.x, -k.y, 1.0) : vec3(-k.x, -k.y, -1.0));
  vec3 q = d; float band = 0.0, slot = 0.0;
  for (int i = 0; i < ${STORMS}; i++) {
    float size = uStormSize[i], a = acos(clamp(dot(d, uStorm[i]), -1.0, 1.0)) / size;
    if (a >= 1.0) continue;
    // Auf der Nordhalbkugel gegen den Uhrzeigersinn, im Süden umgekehrt
    vec3 c = uStorm[i], e = normalize(vec3(c.z, 0.0, -c.x)), n = cross(c, e);
    float side = c.y > 0.0 ? 1.0 : -1.0, fade = (1.0 - a) * (1.0 - a), turn = side * 3.4 * fade, phi = atan(dot(d, n), dot(d, e)), s = sin(turn), t = cos(turn);
    q = q * t + cross(c, q) * s + c * dot(c, q) * (1.0 - t);
    float arm = cos(phi - side * 2.1 * log(a + 0.10) + float(i) + 1.3 * noise(TURN * d * 7.0).x) + 0.7 * noise(TURN * q * 13.0).y;
    band += smoothstep(-0.1, 0.9, arm) * smoothstep(1.0, 0.55, a) * smoothstep(0.0, 0.12, a); slot += smoothstep(0.2, -0.8, arm) * smoothstep(1.0, 0.5, a);
  }
  // Weit gemittelt, damit sich keine Küste in den Wolken abzeichnet
  vec3 e = normalize(vec3(d.z, 0.0, -d.x) + vec3(1e-6, 0.0, 0.0)), n = cross(d, e), w = d + noise(TURN * d * 6.0).yzw * 0.07;
  vec4 air = texture(uHeight, w) * 0.28; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; air += texture(uHeight, w + (cos(a) * e + sin(a) * n) * 0.10) * 0.12; }
  float warm = air.g * 10.0, wet = air.b / (0.5 + 0.06 * max(warm, 0.0)), lat = abs(asin(d.y)) * 57.3;
  float cover = 0.20 + 0.34 * smoothstep(0.1, 1.3, wet) + 0.20 * smoothstep(34.0, 52.0, lat) * smoothstep(86.0, 66.0, lat) + 0.30 * min(band, 1.0) - 0.20 * min(slot, 1.0);
  // Große Wetterlagen: mal ein weites Hoch, mal eine geschlossene Decke
  cover += 0.34 * noise(TURN * q * 3.1 + 9.0).x;
  // In mittleren Breiten zieht der Wind die Wolken in die Länge
  vec3 far = mix(q, q * vec3(0.72, 1.35, 0.72), smoothstep(20.0, 45.0, lat));
  float body = 0.5 + 0.86 * billow(TURN * far, 7.0, 7), fluff = noise(TURN * q * 85.0).x;
  float edge = 1.0 - clamp(cover, 0.02, 0.92), thick = smoothstep(edge, edge + 0.42, body + 0.05 * fluff);
  float veil = smoothstep(0.42, 1.05, 0.5 + 0.8 * billow(TURN * (far + 3.0) * vec3(0.8, 1.9, 0.8), 4.0, 5) + 0.35 * cover - 0.1);
  o = vec4(thick, veil, clamp(body * 0.75 + 0.16 * fluff, 0.0, 1.0), 1.0);
}`;

/** Geländehöhe eines Orts samt gezeichneter Feinheiten, gemeinsam für Bildpunkte und Relief */
export const GROUND = `// Bildpunkte oder Gitterpunkte je Radiant an dieser Stelle, bestimmt die kleinste gezeichnete Feinheit
float gScale = 1.0;
uniform float uSwift;
${NOISE}
uniform samplerCube uRiver, uBed; uniform sampler2D uLines; uniform float uRiverKm;
${CONE_CODE}
${SCAPE_CODE}
// Mal glatte Strandküste, mal zerklüftete Fjorde, wie auf der Erde je nach Gegend verschieden
float wildness(vec3 d) { return 0.45 + 1.1 * smoothstep(-0.25, 0.45, noise(TURN * d * 2.3 + 3.0).x); }
// Verbiegt die geraden Kanten der Zellen. Stärker darf es nicht sein, sonst überschlägt sich das Bild: Grenzen bekommen Zähne und lose Flecken (gemessen auf 4 % der Kugel, jetzt unter 1 %). Flüsse folgen nur dieser groben Stufe, die feine zerrisse sie.
vec3 bend(vec3 d, float wild) {
  float k = 0.9 / uCell;
  vec3 q = TURN * d, n = noise(q * k).yzw * 0.55 + noise(TURN * q * k * 2.3 + 7.0).yzw * 0.17;
  return d + n * uCell * uDetail * min(wild, 1.0);
}
vec3 warp(vec3 d) {
  float wild = wildness(d), f = 4.77 / uCell, limit = gScale / 2.5;
  vec3 b = bend(d, wild), q = TURN * d, n = vec3(0.0);
  if (f >= limit) return b;
  // Nur um den Meeresspiegel herum, im Hochland und in der Tiefsee wäre die Mühe umsonst
  // Stärker darf es nicht sein, sonst überschlägt sich die Küste und zerfällt in Krümel
  float a = (0.09 + 0.085 * wild) * (1.0 - smoothstep(400.0, 1100.0, abs(texture(uHeight, b).r * 1000.0 - uSea)));
  if (a <= 0.0) return b;
  // Beim Hineinzoomen kommen kleinere Buchten und Landzungen dazu, an Stränden kaum, an wilden Küsten bis in die kleinste Kerbe
  for (int i = 0; i < 5 && f < limit; i++) {
    q = TURN * q;
    n += noise(q * f + float(i) * 5.1).yzw * a * (1.0 - smoothstep(limit * 0.4, limit, f));
    a *= 0.42 + 0.08 * wild; f *= 2.2;
  }
  return b + n * uCell * uDetail * wild;
}
// Gefälle der Zellen in Metern je Kilometer, zeigt bergab. Wird je Bildpunkt höchstens einmal gebraucht und nur im Gebirge.
// Lage im Gelände nach dem letzten Aufruf von ground: über 0 Grat, unter 0 Tal
float gRidge = 0.0;
vec3 gFall = vec3(0.0); bool gKnown = false;
void findFall(vec3 d) {
  gKnown = true;
  vec3 e = normalize(vec3(d.z, 0.0, -d.x) + vec3(1e-6, 0.0, 0.0)), n = cross(d, e), w = warp(d);
  float s = uCell * 0.4;
  vec2 g = vec2(texture(uHeight, w - e * s).r - texture(uHeight, w + e * s).r, texture(uHeight, w - n * s).r - texture(uHeight, w + n * s).r);
  gFall = (e * g.x + n * g.y) * 1000.0 / (2.0 * s * 6371.0);
}
// Kleinteiliges Gelände, feiner werdend beim Hineinzoomen. Es ist nur gezeichnet und steht in keiner Zelle.
float ground(vec3 d) {
  float h = texture(uHeight, warp(d)).r * 1000.0;
  if (uDetail < 0.01) return h;
  // Vulkane wachsen nur an Land in die Höhe, die Küste bleibt, wo sie ist
  vec4 vent = h > uSea ? coneAt(d) * smoothstep(0.0, 200.0, h - uSea) * uDetail : vec4(0.0); vec4 scape = h > uSea ? scapeAt(d) * smoothstep(0.0, 60.0, h - uSea) * uDetail : vec4(0.0); float calm = (1.0 - 0.85 * vent.y) * (1.0 - 0.92 * scape.y);
  // Der Krater liegt waagrecht, auch wenn der Berg an einem Hang steht
  if (vent.w > 0.0) h = mix(h, texture(uHeight, uCone[gVent].xyz).r * 1000.0, smoothstep(0.0, 0.8, vent.w) * smoothstep(0.0, 200.0, h - uSea));
  if (scape.y > 0.0) h = mix(h, texture(uHeight, uScape[gScape].xyz).r * 1000.0, 0.7 * scape.y * smoothstep(0.0, 200.0, h - uSea));
  float above = h - uSea, rough = above > 0.0 ? 70.0 + 0.42 * above : 90.0 + min(-above, 3000.0) * 0.05;
  // Knapp über und unter dem Meeresspiegel bleibt es flach, sonst stünden in jeder Flussaue Pfützen
  rough = min(rough, above > 0.0 ? 0.9 * above : 6.0 - 0.7 * above);
  float f = 0.7 / uCell, a = 0.5, s = 0.0, limit = gScale / 5.0;
  vec3 q = TURN * d;
  // An Hängen läuft das Wasser bergab und schneidet Rinnen ein. Dazwischen bleiben Grate stehen, die in Fallrichtung ziehen:
  // Dafür wird das Rauschen dort entlang der Fallrichtung verwischt.
  if (above > 250.0 && !gKnown) findFall(d);
  float steep = length(gFall), gully = above > 0.0 ? smoothstep(3.0, 11.0, steep) * smoothstep(250.0, 1100.0, above) : 0.0;
  vec3 down = TURN * (gFall / max(steep, 1e-4)), axis = q;
  for (int i = 0; i < 9; i++) {
    float fade = 1.0 - smoothstep(limit * 0.5, limit, f);
    if (fade <= 0.0) break;
    vec4 v = noise(q * f + float(i) * 3.7);
    if (gully > 0.0 && i > 0 && i < 5) {
      vec3 way = down * (0.62 / f);
      vec4 streak = v + noise((q + way) * f + float(i) * 3.7);
      // In Bewegung reicht die halbe Mühe
      if (uSwift < 0.5) streak = (streak + noise((q - way) * f + float(i) * 3.7) + noise((q + way * 2.0) * f + float(i) * 3.7)) * 0.66; else streak *= 0.75;
      v = mix(v, streak, gully);
      // Die nächstkleineren Rinnen münden schräg in die größeren
      down = normalize(down + cross(axis, down) * v.y * 1.6);
    }
    s += a * fade * mix(v.x, 1.0 - 2.6 * abs(v.x), smoothstep(200.0, 1800.0, above));
    // Jede Stufe verbiegt die nächste etwas, das ergibt gewundene Kämme statt runder Beulen
    q = TURN * (q + v.yzw * 0.22 / f); down = TURN * down; axis = TURN * axis;
    a *= 0.54; f *= 1.93;
  }
  gRidge = s;
#ifdef RELIEF
  // Im Relief sieht man Berge von der Seite. Breite Rücken tragen die Höhe, feine Grate gliedern nur ihre Flanken, sonst wirken sie zerklüftet. Zwei Netze aus Graten kreuzen sich, an den Kreuzungen stehen Gipfel, dazwischen liegen Täler.
  // Was feiner ist als das Gitter an dieser Stelle, fällt weg. Sonst träfe es bei jeder Bewegung andere Punkte, und die Berge flackern.
  float g = 1.15 / uCell, wide_ = 1.0 - smoothstep(0.16, 0.42, g / gScale), fine_ = 1.0 - smoothstep(0.20, 0.50, g * 2.3 / gScale), high = smoothstep(650.0, 1900.0, above) * wide_ * calm;
  if (high > 0.0) {
    vec3 at = TURN * d;
    // Grate sind oben so rund, wie das Gitter sie zeichnen kann
    float e1 = 0.01 + 0.35 * g / gScale, e2 = 0.01 + 0.5 * g / gScale;
    vec4 v = noise(at * g + 11.0); vec2 r = 1.0 - min(sqrt(v.xy * v.xy + e1 * e1 + 0.0016) * 1.7, 1.0);
    float big = max(r.x, r.y) * 0.62 + r.x * r.y * 0.58, fine = 0.42;
    if (fine_ > 0.0) { vec4 w = noise(TURN * (at + v.yzw * 0.10 / g) * g * 2.3 + 5.0); vec2 t = 1.0 - min(sqrt(w.xy * w.xy + e2 * e2 + 0.0016) * 1.8, 1.0); fine = mix(fine, max(t.x, t.y) * 0.55 + t.x * t.y * 0.6, fine_); }
    float peak = big * 0.85 + fine * (0.10 + 0.22 * big);
    h += high * min(above, 3800.0) * (0.62 * peak - 0.34) * uDetail; gRidge += high * (peak - 0.5);
  }
#endif
  gRidge *= calm;
  h += rough * s * uDetail * calm + vent.x + scape.x;
  // Am Fluss gilt die Höhe des Wassers, und die fällt zur Mündung hin. Sonst liefe er über Kuppen, die nur gezeichnet sind.
  if (above > 0.0 && uRiverKm > 0.0) {
    vec4 bed = texture(uBed, d);
    if (bed.g > 0.01) h = mix(h, uSea + bed.r / bed.g * 1000.0, smoothstep(0.1, 0.85, bed.b) * smoothstep(0.0, 25.0, above) * calm * uDetail);
  }
  return h;
}`;

/** Himmel in Blickrichtung `way`: unten dunstig hell, oben tiefblau, um die Sonne ein Schein */
const SKY = `// Tageszeit im Relief: Anteil von Abend und Nacht
uniform vec2 uDusk; /* Himmel gezeichneter Karten: Papierfarbe und Anteil */ uniform vec4 uBlank; uniform vec3 uLook, uRight, uUp, uZenith, uLight3; uniform float uFocal, uDip; uniform vec2 uView, uMid, uSize;
vec3 gaze() { vec2 p = gl_FragCoord.xy / uSize * uView - vec2(uMid.x, uView.y - uMid.y); return normalize(uLook * uFocal + uRight * p.x + uUp * p.y); }
vec3 sky(vec3 way, float dip) {
  float high = clamp((dot(way, uZenith) + dip) * 1.9, 0.0, 1.0), sun = max(dot(way, uLight3), 0.0);
  vec3 c = mix(vec3(0.80, 0.87, 0.89), vec3(0.42, 0.62, 0.76), smoothstep(0.0, 0.24, high)); c = mix(c, vec3(0.20, 0.38, 0.56), smoothstep(0.14, 0.75, high));
  c += vec3(1.0, 0.86, 0.62) * (0.18 * pow(sun, 6.0) + 0.35 * pow(sun, 220.0));
  if (uDusk.x > 0.0) {
    // Abendrot steht dort, wo die Sonne untergeht, gegenüber wird es schon blau
    float side = 0.5 + 0.5 * dot(normalize(way - uZenith * dot(way, uZenith)), normalize(uLight3 - uZenith * dot(uLight3, uZenith)));
    vec3 red = mix(vec3(0.80, 0.60, 0.62), vec3(1.0, 0.66, 0.36), side), eve = mix(red, vec3(0.62, 0.47, 0.58), smoothstep(0.0, 0.20, high)); eve = mix(eve, vec3(0.20, 0.25, 0.45), smoothstep(0.12, 0.65, high));
    c = mix(c, eve + vec3(1.0, 0.60, 0.25) * 0.30 * pow(side, 14.0) * exp(-high * 9.0), uDusk.x);
  }
  if (uDusk.y > 0.0) c = mix(c, mix(vec3(0.13, 0.20, 0.31), vec3(0.025, 0.045, 0.105), smoothstep(0.0, 0.45, high)), uDusk.y);
  return mix(c, uBlank.rgb * (1.0 - 0.16 * high), uBlank.a);
}
// Dunst in der Ferne
vec3 haze() { return mix(mix(mix(vec3(0.68, 0.79, 0.85), vec3(0.86, 0.64, 0.56), uDusk.x), vec3(0.10, 0.16, 0.26), uDusk.y), uBlank.rgb, uBlank.a); }`;
export const screenVert = `${HEAD}
in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const screenCode = (relief: boolean) => `${HEAD}${relief ? '\n#define RELIEF' : ''}
uniform vec2 uCenter; uniform float uScale, uLon, uLat, uKx, uSea, uDetail, uCell, uPlateMix, uSel; uniform int uGlobe;
uniform samplerCube uHeight, uPlate, uLand, uPaint; uniform float uPaintMix, uPaintEdge, uPaintKin, uPaintTint, uStripe; uniform samplerCube uPaintOver; uniform vec3 uSoil[${SOIL_TINTS.length}]; uniform sampler3D uNoise; uniform sampler2D uPlateCol, uPlateTurn;
uniform vec3 uTint[${TINTS.length}]; uniform float uStep[${TINTS.length}];
uniform vec3 uTemp[${TEMP_TINTS.length}]; uniform float uTempStep[${TEMP_TINTS.length}]; uniform vec3 uRain[${RAIN_TINTS.length}]; uniform float uRainStep[${RAIN_TINTS.length}];
uniform vec3 uZone[${ZONE_COLORS.length}]; uniform int uLayer; uniform float uLayerMix;
${relief ? `in vec3 vWorld; uniform vec3 uEye; uniform float uShade, uDist;\n${SKY}` : ''}
uniform vec3 uRim[4]; uniform vec3 uSpace, uSun, uSeason; uniform float uGlyphs, uSunMix, uCloudMix, uFields; uniform int uStyle; uniform samplerCube uCloud, uLight, uLake, uFocus; uniform vec2 uRoll; uniform float uFocusMix, uFocusSea, uFocusDull, uContour;
out vec4 o;
const float PI = 3.14159265;
${GROUND}
// w: Höhenunterschied von einem Bildpunkt zum nächsten, macht die Stufenränder glatt
vec3 tint(float h, float w) {
  vec3 c = uTint[0];
  for (int i = 1; i < ${TINTS.length}; i++) {
    // Stufen wie im gedruckten Atlas, mit etwas Verlauf dazwischen
    float a = uStep[i - 1], b = uStep[i], soft = clamp((h - a) / (b - a), 0.0, 1.0), hard = clamp((h - b) / w + 0.5, 0.0, 1.0);
    bool coast = b == 0.0;
    c = mix(c, uTint[i], coast ? hard : max(hard, soft * 0.45));
  }
  return c;
}
vec3 tempTint(float t) {
  vec3 c = uTemp[0];
  for (int i = 1; i < ${TEMP_TINTS.length}; i++) { float w = max(fwidth(t), 0.02); c = mix(c, uTemp[i], max(smoothstep(-w, w, t - uTempStep[i]), 0.55 * clamp((t - uTempStep[i - 1]) / (uTempStep[i] - uTempStep[i - 1]), 0.0, 1.0))); }
  return c;
}
vec3 rainTint(float r) {
  vec3 c = uRain[0];
  for (int i = 1; i < ${RAIN_TINTS.length}; i++) { float w = max(fwidth(r), 2.0); c = mix(c, uRain[i], max(smoothstep(-w, w, r - uRainStep[i]), 0.55 * clamp((r - uRainStep[i - 1]) / (uRainStep[i] - uRainStep[i - 1]), 0.0, 1.0))); }
  return c;
}
// Sterne liegen fest am Himmel und ziehen vorbei, wenn man die Kugel dreht
vec3 stars(vec3 way, float px) {
  vec3 q = way * 46.0, id = floor(q); vec4 r = texelFetch(uNoise, ivec3(id) & 63, 0);
  if (r.a < 0.86) return vec3(0.0);
  vec3 off = q - (id + 0.25 + 0.5 * r.rgb); off -= way * dot(off, way);
  float bright = pow((r.a - 0.86) / 0.14, 3.0);
  return mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.88, 0.72), r.r) * (0.22 + 0.78 * bright) * smoothstep(1.0 + 0.9 * bright, 0.2, length(off) / (46.0 * px));
}
// Halbe Breite eines Flusses in Bildpunkten. Sie wächst mit der Wurzel der Wassermenge.
float riverWide(float big, float px) { return max(0.4 + 0.75 * big, (0.9 + 0.75 * pow(10.0, 0.45 * big)) / (6371.0 * px) * 0.5); }
${ARC}
// Genauer Abstand zum Fluss in km, seine Größe und Wasserfarbe, siehe view/lines.ts. Es gilt der Fluss, dessen Ufer am nächsten liegt.
vec3 nearRiver(vec3 p, float px) {
  vec3 a = abs(p), best = vec3(1e4, 0.0, 1.0); float least = 1e9; int m = a.x > a.y && a.x > a.z ? 0 : a.y > a.z ? 1 : 2;
  vec3 q = m == 0 ? p.yzx : m == 1 ? p.zxy : p; ivec2 head = ivec2(linePoint(0).xy), at = min(ivec2((q.xy / abs(q.z) * 0.5 + 0.5) * ${LINES_GRID}.0), ${LINES_GRID - 1});
  int cell = ((m * 2 + (q.z < 0.0 ? 1 : 0)) * ${LINES_GRID} + at.y) * ${LINES_GRID} + at.x, k = int(linePoint(head.x + cell / 4)[cell % 4]);
  if (k > 0) for (int i = 0; i < 96; i++, k++) {
    float one = linePoint(head.y + k / 4)[k % 4];
    vec3 x = arc(p, int(abs(one))); float bank = x.x - riverWide(x.y * 3.0, px) * 6371.0 * px;
    // Überdecken sich zwei Flüsse, liegt der deutlich größere oben
    bool over = bank < 0.0 && least < 0.0 && abs(x.y - best.y) > 0.05;
    if (over ? x.y > best.y : bank < least) { least = bank; best = x; }
    if (one < 0.0) break;
  }
  return best;
}
void main() {
#ifdef RELIEF
  // Den Ort auf der Kugel liefert hier das Gitter. Quer zum Blick liegen die Bildpunkte dichter als in die Tiefe.
  vec3 d = normalize(vWorld), up = d; float px = min(max(length(dFdx(d)), length(dFdy(d))) * 0.85, 0.012), edge = 1.0, z = 1.0, glow = 0.0; vec3 C = d, space = uSpace, halo = vec3(0.0);
  gScale = 1.0 / max(px, 1e-6);
#else
  vec2 p = (gl_FragCoord.xy - uCenter) / uScale;
  vec3 C = vec3(cos(uLat) * sin(uLon), sin(uLat), cos(uLat) * cos(uLon)), E = vec3(cos(uLon), 0.0, -sin(uLon)), N = cross(C, E), d;
  gScale = uScale;
  float edge = 1.0, px = 1.0 / uScale, glow = 0.0, z = 1.0; vec3 space = uSpace, halo = vec3(0.36, 0.52, 0.58);
  if (uGlobe == 1) {
    // Über dem Pol darf die Kugel gedreht stehen
    p = vec2(p.x * uRoll.x + p.y * uRoll.y, p.y * uRoll.x - p.x * uRoll.y);
    float r = length(p);
    edge = clamp((1.0 - r) * uScale + 0.5, 0.0, 1.0);
    glow = exp(-max(0.0, r - 1.0) * 26.0) * 0.5;
    if (uSunMix > 0.0) {
      // Luft leuchtet nur über der Tagseite, innen weißlich, nach außen blau
      vec3 rim = normalize(p.x * E + p.y * N); float lit = smoothstep(-0.35, 0.45, dot(rim, uSun)), up = max(0.0, r - 1.0);
      space = mix(uSpace, vec3(0.012, 0.022, 0.045) + stars(normalize(p.x * 0.45 * E + p.y * 0.45 * N - C), px * 0.45) * (1.0 - lit * exp(-up * 14.0)), uSunMix);
      halo = mix(halo * glow, (vec3(0.22, 0.46, 0.92) * exp(-up * 24.0) * 0.55 + vec3(0.55, 0.75, 0.95) * exp(-up * 95.0) * 0.55) * (0.04 + 0.96 * lit), uSunMix); glow = 1.0;
    }
    if (uStyle == 1 || uStyle == 2) {
      // Auf Papier liegt die Kugel mit weichem Schatten in einem gezeichneten Gradring
      halo = -space * (uStyle == 1 ? vec3(0.42, 0.50, 0.62) : vec3(0.34));
      if (r > 1.0) {
        vec3 ink = uStyle == 1 ? vec3(0.30, 0.19, 0.10) : vec3(0.18); float turn = atan(p.x, p.y) * 57.29578, part = r * uScale / 57.29578, five = abs(fract(turn / 5.0 + 0.5) - 0.5) * 5.0 * part, ten = abs(fract(turn / 30.0 + 0.5) - 0.5) * 30.0 * part;
        float ring = max(1.0 - smoothstep(0.4, 1.2, abs(r - 1.050) * uScale), 1.0 - smoothstep(0.8, 1.7, abs(r - 1.085) * uScale));
        ring = max(ring, (1.0 - smoothstep(0.3, 1.0, five)) * step(1.050, r) * step(r, 1.068)); ring = max(ring, (1.0 - smoothstep(0.6, 1.4, ten)) * step(1.050, r) * step(r, 1.085));
        space = mix(space, ink, ring * 0.62);
      }
    }
    if (edge <= 0.0) { o = vec4(space + halo * glow, 1.0); return; }
    z = sqrt(max(0.0, 1.0 - min(1.0, r * r)));
    d = normalize(p.x * E + p.y * N + z * C);
    px /= max(z, 0.12);
  } else {
    float lat = uLat + p.y, lon = uLon + p.x / uKx;
    edge = clamp((PI * 0.5 - abs(lat)) * uScale + 0.5, 0.0, 1.0);
    if (edge <= 0.0) { o = vec4(uSpace, 1.0); return; }
    d = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
  }
#endif
  vec3 e = normalize(vec3(d.z, 0.0, -d.x) + vec3(1e-6, 0.0, 0.0)), n = cross(d, e);
  float eps = px * 1.3, h = ground(d), ridge_ = gRidge;
  float hx, hy;
  // Ableitungen gelten nur außerhalb einer Verzweigung
  vec3 ax = dFdx(d), ay = dFdy(d); vec2 g = vec2(dFdx(h), dFdy(h)); bool near_by = uSwift > 0.5;
#ifdef RELIEF
  // An steilen Wänden liegen die Nachbarpunkte weit auseinander, Berge zerfielen in Bewegung in flackernde Treppen
  if (h - uSea > 250.0) near_by = false;
#endif
  if (near_by) {
    // Höhen der Nachbarpunkte sind schon da. Aus ihnen folgt die Neigung nach Osten und Norden.
    vec2 a = vec2(dot(ax, e), dot(ax, n)), b = vec2(dot(ay, e), dot(ay, n));
    float det = a.x * b.y - a.y * b.x;
    vec2 s = abs(det) > px * px * 0.02 ? vec2(g.x * b.y - g.y * a.y, a.x * g.y - b.x * g.x) / det : vec2(0.0);
    hx = h + s.x * eps; hy = h + s.y * eps;
  } else { hx = ground(normalize(d + e * eps)); hy = ground(normalize(d + n * eps)); }
  float above = h - uSea, tall = max(above, 0.0);
  // Die flache Karte zieht die Pole in die Breite: Dort deckt ein Bildpunkt von West nach Ost viel weniger Boden. Ohne das Maß würden Küsten dick.
  float flat_ = 1.0;
#ifndef RELIEF
  if (uGlobe == 0) flat_ = max(length(d.xz), 0.05) / uKx;
#endif
  float perPx = max(length(vec2((hx - h) * flat_, hy - h)) / 1.3, 1.0);
  // Seen im Hochland liegen über dem Meeresspiegel. Für alles Weitere gelten sie als flaches Wasser, rim ist der Weg zum Ufer in Bildpunkten.
  float rim = -9.0, deep = 0.0, pan = -40.0;
  if (above > 0.0 && uRiverKm > 0.0 && uDetail > 0.0) {
    vec3 at = bend(d, wildness(d));
    vec2 basin = (texture(uLake, at).rg - 0.5) * ${(2 * LAKE_REACH).toFixed(1)}; float far = basin.x;
    // Salzpfannen haben keinen festen Rand, sie laufen in Zungen aus
    if (basin.y > -30.0) { vec3 q = TURN * d / uCell; pan = basin.y + 13.0 * noise(q * 2.0 + 3.0).x + 7.0 * noise(q * 6.0).y + 3.0 * noise(q * 17.0).z; }
    if (far > -20.0) {
      vec3 q = TURN * d / uCell;
      far += min(6.0 + 0.4 * max(far, 0.0), 16.0) * (1.3 * noise(q * 2.4 + 5.0).x + 0.8 * noise(q * 5.5).y + 0.35 * noise(q * 13.0).z);
      rim = far / (6371.0 * px) - 0.5;
      if (rim > 0.0) { above = -rim * perPx; hx = hy = h; deep = smoothstep(0.0, 26.0, far); }
    }
  }
  // Wo zwei Teile eines Sees aneinanderstoßen, wächst der Weg zum Ufer kaum. Dort würde die Uferlinie sonst zum Klecks.
  float bank = rim / clamp(length(vec2(dFdx(rim), dFdy(rim))), 0.2, 1.0);
  vec3 col = tint(rim > 0.0 ? -2300.0 : above, perPx);
  // Auch Seen sind am Ufer heller und zur Mitte hin tiefer
  if (rim > 0.0) col *= mix(vec3(1.07, 1.05, 1.03), vec3(0.84, 0.90, 0.95), deep);
  // Korallenriffe: helle Lagune, davor das Riff mit Brandung. Atolle sind ein Kranz aus flachen Inseln im tiefen Meer.
  if (above <= 0.0 && rim <= 0.0 && uDetail > 0.0 && uScale > 500.0 && uStyle == 0) {
    float reef = texture(uLake, bend(d, wildness(d))).a, near_ = smoothstep(500.0, 1300.0, uScale);
    if (reef > 0.02) {
      vec4 c1 = noise(TURN * d * 480.0 + 3.0), c2 = noise(TURN * TURN * d * 1500.0);
      if (reef < 0.52) {
        float deep_ = -above + 26.0 * c1.x + 12.0 * c2.x, here = near_ * smoothstep(0.06, 0.2, reef), wide = max(perPx, 9.0);
        col = mix(col, vec3(0.42, 0.79, 0.78) * (1.0 + 0.06 * c2.y), here * 0.75 * (1.0 - smoothstep(38.0, 58.0, deep_)));
        float bar = (1.0 - smoothstep(0.6, 1.5, abs(deep_ - 56.0) / wide)) * smoothstep(-0.35, -0.05, c1.y);
        col = mix(col, vec3(0.63, 0.62, 0.50), here * 0.75 * bar);
        col = mix(col, vec3(0.95, 0.98, 0.98), here * 0.7 * (1.0 - smoothstep(0.3, 0.9, abs(deep_ - 56.0 - 1.6 * wide) / wide)) * smoothstep(-0.2, 0.1, c1.y));
      } else {
        float r = (1.0 - reef) * 2.0 + 0.10 * c1.x + 0.05 * c2.x, wall = 0.07;
        col = mix(col, vec3(0.42, 0.79, 0.78) * (1.0 + 0.05 * c2.y), near_ * 0.9 * (1.0 - smoothstep(0.50, 0.72, r)));
        float ring = (1.0 - smoothstep(wall * 0.6, wall, abs(r - 0.5)));
        col = mix(col, mix(vec3(0.90, 0.85, 0.68), vec3(0.36, 0.56, 0.29), smoothstep(0.05, 0.3, c2.z)), near_ * ring * smoothstep(-0.25, -0.05, c1.z));
      }
    }
  }
  // Schräglicht von Nordwesten; aus der Ferne überhöht, damit Gebirge lesbar bleiben
  float boost = 22.0 * pow(uScale / 300.0, -0.55) * (1.0 + 1.5 * smoothstep(700.0, 2200.0, above) * smoothstep(700.0, 2600.0, uScale));
  vec2 slope = vec2(hx - h, hy - h) / (eps * 6371000.0) * boost * (above > 0.0 ? 1.0 : 0.4);
  float shade = dot(normalize(vec3(-slope, 1.0)), normalize(vec3(-0.55, 0.6, 0.9))) / 0.7415;
  if (above > 0.0 && uDetail > 0.0) {
    // Täler bekommen weniger Himmelslicht als Grate. Verglichen wird mit dem Gelände ringsum, in zwei Weiten.
    vec3 at = bend(d, wildness(d)); float mid = texture(uHeight, at).r, round_ = 0.0;
    for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; vec3 way = cos(a) * e + sin(a) * n; round_ += texture(uHeight, at + way * uCell * 0.9).r + 0.7 * texture(uHeight, at + way * uCell * 2.4).r; }
    float open_ = (mid - round_ / 10.2) * 1.5 + (h * 0.001 - mid) * 0.9;
    shade *= 1.0 + clamp(open_ * 0.42, -0.30, 0.16);
#ifdef RELIEF
    {
      // Schlagschatten: Ragt auf dem Weg zur Sonne etwas über den Lichtstrahl hinaus?
      vec3 sun = normalize(-0.68 * e + 0.74 * n); float dark = 0.0; int steps = uSwift > 0.5 ? 6 : 12;
      for (int i = 1; i <= steps; i++) {
        float way = uCell * 0.34 * float(i) * (uSwift > 0.5 ? 2.0 : 1.0), ray = h * 0.001 + way * uShade;
        dark = max(dark, clamp((texture(uHeight, at + sun * way).r - ray) * 3.2, 0.0, 1.0) * (1.0 - float(i) / float(steps + 1)));
      }
      shade *= 1.0 - 0.52 * dark;
    }
#endif
  }
  float cliff = 0.0;
  if (above > 500.0 && gScale > 900.0 && uDetail > 0.0) {
    // Fels aus der Nähe: Bänder in den Wänden, Schutt und Kanten. Nur gezeichnet, an der Höhe ändert sich nichts.
    cliff = smoothstep(900.0, 2600.0, gScale) * smoothstep(500.0, 1500.0, above) * smoothstep(0.16, 0.42, length(vec2(hx - h, hy - h)) / (eps * 6371000.0) * 12.0);
    if (cliff > 0.0) {
      vec4 a = noise(TURN * d * 780.0), b = noise(TURN * d * 2300.0 + a.yzw * 0.6);
      float bed = abs(fract(h / 260.0 + 0.7 * a.x) - 0.5) * 2.0;
      shade *= 1.0 + cliff * (0.20 * (bed - 0.5) + 0.20 * b.x + 0.12 * (1.0 - 2.4 * abs(a.y)));
    }
  }
  col *= clamp(0.35 + 0.65 * shade, 0.40, 1.28);
  vec3 wd = warp(d);
  vec4 air = texture(uHeight, wd);
  // Schnee bleibt liegen, wo selbst der Sommer kaum über null kommt; Meer friert erst bei strenger Kälte zu
  float mean = air.g * 10.0 - 0.006 * tall, warmest = mean + air.a * 10.0;
  float rough = noise(TURN * d * 38.0).x * 1.6;
  // Jahreszeit: uSeason = Stand der Sonne (1 = Sommer im Norden), Erwärmung (1 = Frühling im Norden), Stärke
  float half_ = clamp(d.y * 6.0, -1.0, 1.0), summer = half_ * uSeason.x, spring = half_ * uSeason.y, now = mean + air.a * 10.0 * summer * uSeason.z;
  bool frozenLand = above > 0.0 || rim > 0.0;
  float snow = frozenLand ? 1.0 - smoothstep(-2.0, 1.5, warmest + rough) : (1.0 - smoothstep(-13.5, -12.0, mean + rough)) * 0.88;
#ifdef RELIEF
  // An Steilwänden hält sich kein Schnee, dort steht nackter Fels
  if (above > 500.0) snow *= 1.0 - 0.85 * smoothstep(0.11, 0.26, length(vec2(hx - h, hy - h)) / (eps * 6371000.0) + 0.02 * rough) * uDetail;
#endif
  if (uSeason.z > 0.0) snow = mix(snow, frozenLand ? (1.0 - smoothstep(-3.5, 1.0, now + rough)) * smoothstep(0.02, 0.09, air.b) : (1.0 - smoothstep(-13.5, -12.0, mean + 4.5 * summer + rough)) * 0.88, uSeason.z);
  float glaze = 1.0, rift = 0.0;
  if (!frozenLand && abs(d.y) > 0.5 && uDetail > 0.0 && mean + (uSeason.z > 0.0 ? min(4.5 * summer * uSeason.z, 0.0) : 0.0) + rough < -10.0) {
    // Packeis: am Rand treiben einzelne Schollen, weiter drinnen liegt es dicht und ist nur von Rissen durchzogen. Aus der Ferne bleiben die großen Risse.
    float cold = mean + 4.5 * summer * uSeason.z + rough, tight = smoothstep(-10.6, -14.0, cold), close = smoothstep(500.0, 1300.0, gScale) * uDetail;
    vec2 q = d.xz / (1.0 + abs(d.y)); vec4 bent = noise(TURN * d * 60.0); q += bent.yz * 0.0022;
    vec2 big = floes(q * 46.0 + 7.0 * sign(d.y)), small = floes(q * 230.0);
    float soft = clamp(1.0 / (230.0 * 0.6 * gScale / 230.0 * 0.0145), 0.03, 0.6);
    float ice = smoothstep(0.0, soft, small.x - mix(0.55, 0.05, tight)) * smoothstep(-0.02, 0.10, tight * 1.25 - small.y);
    float crack = smoothstep(0.015, 0.05 + 8.0 / gScale, big.x) ;
    rift = (1.0 - crack) * smoothstep(0.3, 0.9, tight);
    snow = mix(snow * (0.80 + 0.20 * crack), 0.92 * ice * mix(1.0, crack, smoothstep(0.3, 0.9, tight)), close);
    glaze = 1.0 - (0.07 * small.y * close + 0.05 * big.y);
  }
  if (uLayerMix > 0.0 && uLayer > 0) {
    float relief = clamp(0.55 + 0.45 * shade, 0.6, 1.12);
    vec3 lay = uLayer == 1 ? tempTint(now) : uLayer == 2 ? rainTint(air.b * 1000.0) : uLayer >= 4 ? vec3(0.0) : uZone[int(texture(uPlate, wd).g * 255.0 + 0.5)];
    if (uLayer >= 4) {
      vec4 ld = texture(uLand, wd);
      if (uLayer == 4) {
        // Fleckig wie im Luftbild; steile und hohe Hänge zeigen Fels
        vec4 g = noise(TURN * d * 70.0), g2 = noise(TURN * d * 260.0);
        lay = ld.rgb * (1.0 + 0.10 * g.x + 0.08 * g2.x) + vec3(0.03, 0.02, -0.02) * g.y;
        float close = smoothstep(1300.0, 3200.0, gScale);
        if (close > 0.0) {
          // Aus der Nähe bekommt der Boden Struktur: Baumkronen und Lichtungen im Wald, Dünenkämme im Sand
          float lum = dot(ld.rgb, vec3(0.3, 0.55, 0.15)), wood = smoothstep(0.04, 0.10, ld.g - ld.b) * smoothstep(0.56, 0.45, lum), sand = smoothstep(0.70, 0.78, lum) * step(ld.g, ld.r) * smoothstep(0.12, 0.2, ld.r - ld.b);
          if (wood > 0.0) { float crown = noise(TURN * d * 4200.0).x, stand = noise(TURN * d * 1100.0 + 2.0).y; lay *= 1.0 + close * wood * (0.30 * crown + 0.16 * stand); lay = mix(lay, vec3(0.50, 0.60, 0.33), close * wood * 0.34 * smoothstep(0.38, 0.72, noise(TURN * d * 620.0 + 9.0).z + 0.25 * crown)); }
          float bush = 1.0 - smoothstep(0.07, 0.17, distance(ld.rgb, vec3(0.69, 0.675, 0.345))), grass = max(1.0 - smoothstep(0.05, 0.15, distance(ld.rgb, vec3(0.77, 0.72, 0.467))), 1.0 - smoothstep(0.05, 0.14, distance(ld.rgb, vec3(0.588, 0.725, 0.373))));
          if (bush > 0.0) {
            // Savanne: gelbes Gras, einzelne Bäume und lichte Haine, dazwischen dunkle Flächen, die gerade gebrannt haben
            float grove = noise(TURN * d * 420.0 + 4.0).x, tree = noise(TURN * TURN * d * 3100.0).y;
            lay *= 1.0 + close * bush * 0.10 * noise(d * 1500.0).z;
            lay = mix(lay, vec3(0.52, 0.49, 0.35), close * bush * 0.45 * smoothstep(0.42, 0.62, noise(TURN * d * 260.0 + 13.0).z));
            lay = mix(lay, vec3(0.31, 0.43, 0.21), close * bush * 0.75 * smoothstep(0.34, 0.50, tree + 0.45 * grove));
          }
          if (grass > 0.0) {
            // Steppe und Grasland: wellige Matten, hell und dunkel im Wind
            float swell = noise(TURN * d * vec3(520.0, 900.0, 520.0)).x + 0.6 * noise(TURN * TURN * d * 1900.0).y;
            lay *= 1.0 + close * grass * 0.11 * swell; lay = mix(lay, lay * vec3(0.80, 0.94, 0.72), close * grass * smoothstep(0.25, 0.7, noise(TURN * d * 230.0 + 6.0).y));
          }
          float cold_ = 1.0 - smoothstep(0.05, 0.13, distance(ld.rgb, vec3(0.64, 0.66, 0.54))), scrub = 1.0 - smoothstep(0.05, 0.13, distance(ld.rgb, vec3(0.56, 0.604, 0.325)));
          if (cold_ > 0.0) {
            // Tundra: Moos, rostrote Zwergsträucher und graue Flechten, dazwischen unzählige kleine Tümpel über gefrorenem Boden
            vec4 t1 = noise(TURN * d * 330.0 + 17.0), t2 = noise(TURN * TURN * (d + t1.yzw * 0.0008) * 1300.0);
            lay = mix(lay, vec3(0.60, 0.44, 0.31), close * cold_ * 0.42 * smoothstep(0.1, 0.6, t1.x + 0.3 * t2.y)); lay = mix(lay, vec3(0.50, 0.56, 0.36), close * cold_ * 0.5 * smoothstep(0.1, 0.6, t1.y + 0.3 * t2.z));
            lay = mix(lay, vec3(0.30, 0.45, 0.54), close * cold_ * 0.8 * smoothstep(0.40, 0.50, t2.x + 0.35 * t1.z) * smoothstep(900.0, 500.0, above));
          }
          if (scrub > 0.0) {
            // Hartlaub: dunkle, runde Büsche auf hellem, trockenem Boden
            float shrub = noise(TURN * TURN * d * 2700.0).y + 0.4 * noise(TURN * d * 380.0 + 5.0).x;
            lay = mix(lay, vec3(0.74, 0.68, 0.45), close * scrub * 0.35 * smoothstep(0.1, -0.35, shrub)); lay = mix(lay, vec3(0.32, 0.43, 0.22), close * scrub * 0.7 * smoothstep(0.12, 0.34, shrub));
          }
          // Nur ein Teil der Wüste ist Sandmeer. Der Rest ist Fels und Kies, durchzogen von trockenen Tälern.
          float erg = 1.0;
          if (sand > 0.0) {
            erg = smoothstep(-0.12, 0.16, noise(TURN * d * 34.0 + 21.0).x + 0.35 * noise(TURN * TURN * d * 110.0).y);
            lay = mix(lay, lay * mix(vec3(1.0), vec3(1.03, 0.90, 0.74), smoothstep(-0.2, 0.5, noise(TURN * d * 19.0 + 8.0).z)), sand * erg);
            vec4 w1 = noise(TURN * d * 170.0 + 2.0); float wadi = abs(noise(TURN * d * 95.0 + w1.yzw * 0.22 + 31.0).x), bed = smoothstep(0.075, 0.02, wadi) * smoothstep(-0.3, 0.2, w1.x);
            vec3 stony = mix(vec3(0.72, 0.60, 0.45), vec3(0.60, 0.51, 0.42), smoothstep(-0.3, 0.5, w1.y)) * (1.0 + close * (0.10 * noise(TURN * d * 1300.0).x + 0.09 * noise(d * 3300.0).y));
            lay = mix(lay, mix(stony, vec3(0.86, 0.77, 0.60), 0.42 * bed * close), sand * (1.0 - erg) * 0.85);
          }
          sand *= erg;
          if (sand > 0.0) { float ridge = fract(dot(d, vec3(0.74, 0.31, 0.60)) * 330.0 + 1.5 * noise(TURN * d * 42.0).x + 0.22 * noise(TURN * d * 300.0).y); lay *= 1.0 + close * sand * (0.10 * smoothstep(0.0, 0.75, ridge) * smoothstep(1.0, 0.85, ridge) - 0.10 * smoothstep(0.78, 0.92, ridge)) * smoothstep(-0.35, 0.15, noise(TURN * d * 45.0).z); }
        }
        if (uSeason.z > 0.0) {
          // Laub und Gras verfärben sich, Nadelwald (dunkel) bleibt grün
          float light = dot(ld.rgb, vec3(0.3, 0.55, 0.15)), leafy = smoothstep(0.38, 0.47, light) * smoothstep(0.0, 0.10, ld.g - ld.b) * uSeason.z;
          float bare = smoothstep(10.0, 3.0, now), turn = exp(-pow((now - 8.5) / 4.0, 2.0)) * max(0.0, -spring), fresh = exp(-pow((now - 11.0) / 4.0, 2.0)) * max(0.0, spring);
          // Zwischen verschneiten Nadelbäumen bleibt es dunkel
          snow *= 1.0 - 0.34 * uSeason.z * smoothstep(0.45, 0.38, light) * (1.0 + 0.5 * g.x);
          lay = mix(lay, vec3(0.56, 0.49, 0.36) * (0.62 + 0.8 * light), 0.62 * bare * leafy);
          lay = mix(lay, mix(vec3(0.74, 0.50, 0.20), vec3(0.66, 0.34, 0.18), 0.5 + 0.5 * g2.x), 0.62 * turn * leafy * step(0.0, ld.g - ld.r));
          lay = mix(lay, lay * vec3(0.94, 1.16, 0.80), fresh * leafy);
          // In den wechselfeuchten Tropen bringt der Sommer den Regen
          float monsoon = smoothstep(17.0, 23.0, mean) * smoothstep(0.25, 0.55, air.b) * smoothstep(0.36, 0.50, light) * uSeason.z;
          lay = mix(lay, summer > 0.0 ? lay * vec3(0.72, 1.02, 0.66) : lay * vec3(1.12, 1.0, 0.86), monsoon * 0.75 * abs(summer));
        }
        // Ein Wunder Salzebene ist dieselbe Landschaft, nur viel weiter
        if (uScapes > 0) pan = max(pan, saltAt(d));
        if (pan > -12.0) {
          // Salzebene. Außen alte Uferlinien aus Ton, dann Kruste mit Graten, wo die Platten gegeneinanderdrücken, in der Mitte Lauge mit einem Saum rosa Algen.
          float crust = smoothstep(-1.0, 2.5, pan + 2.0 * g2.x), near_ = smoothstep(2500.0, 6000.0, gScale), mid_ = smoothstep(1000.0, 2200.0, gScale);
          vec4 g4 = noise(TURN * d * 1500.0 + 5.0), g5 = noise(TURN * d * 420.0 + g4.yzw * 0.16 + 2.0);
          float rings = 0.5 + 0.5 * sin(pan * 1.9 + 2.0 * g5.x), wet_ = pan + 9.0 * g5.y + 5.0 * g2.y;
          vec3 clay = mix(lay, vec3(0.80, 0.72, 0.58) * (0.93 + 0.11 * rings * mid_), 0.85 * smoothstep(-9.0, -3.0, pan + 3.0 * g5.z));
          vec3 salt = mix(vec3(0.90, 0.87, 0.80), vec3(0.97, 0.965, 0.95), smoothstep(0.0, 9.0, pan + 4.0 * g5.x)) * (1.0 + 0.04 * g2.x);
          salt *= 1.0 - mid_ * 0.11 * smoothstep(0.09, 0.0, min(abs(g5.x), abs(g5.z))) - near_ * 0.10 * smoothstep(0.07, 0.0, min(abs(g4.x), abs(g4.y)));
          salt = mix(salt, vec3(0.90, 0.74, 0.70), 0.55 * smoothstep(12.0, 15.0, wet_)); salt = mix(salt, mix(vec3(0.66, 0.83, 0.83), vec3(0.44, 0.69, 0.74), smoothstep(19.0, 30.0, wet_)), smoothstep(15.5, 17.5, wet_));
          lay = mix(clay, salt, crust * 0.96);
        }
        if (uFields > 0.0 && gScale > 1300.0 && above > 0.0) {
          // Felder rund um die Städte: Flure aus schmalen Schlägen, jede Flur anders gedreht, dazwischen Hecken
          float farm = uFields * smoothstep(1300.0, 2400.0, gScale) * smoothstep(0.13, 0.24, texture(uLight, wd).r * (1.0 + 0.9 * g2.x) + 0.05 * g2.y)
            * smoothstep(0.10, 0.05, length(vec2(hx - h, hy - h)) / (eps * 6371000.0) * 6.0) * smoothstep(0.12, 0.28, air.b) * smoothstep(7.0, 11.0, warmest) * smoothstep(1900.0, 1300.0, above);
          if (farm > 0.01) {
            vec3 q = normalize(d + noise(TURN * d * 150.0).yzw * 0.0011); float y = asin(q.y) * 128.0, belt = floor(y / 2.0) * 2.0, x = atan(q.x, q.z) * floor(cos(belt / 128.0) * 402.0) / 3.14159265;
            vec2 park = floor(vec2(x, y) / 2.0), lot_ = fract(sin(vec2(dot(park, vec2(127.1, 311.7)), dot(park, vec2(269.5, 183.3)))) * 43758.5453), in_ = vec2(x, y) - park * 2.0;
            float turn_ = lot_.x * 3.14159; vec2 f = mat2(cos(turn_), -sin(turn_), sin(turn_), cos(turn_)) * (in_ - 1.0) * vec2(2.6, 2.6) + 20.0; f.x *= 0.42; f.x += 0.37 * floor(f.y);
            vec2 slab = floor(f), part = fract(f); float k = fract(sin(dot(slab + park * 17.0, vec2(12.9898, 78.233))) * 43758.5453), pxl = max(length(fwidth(f)), 1e-4);
            vec3 crop = k < 0.32 ? vec3(0.83, 0.73, 0.40) : k < 0.55 ? vec3(0.47, 0.63, 0.29) : k < 0.72 ? vec3(0.63, 0.50, 0.35) : k < 0.88 ? vec3(0.66, 0.72, 0.36) : vec3(0.36, 0.52, 0.27);
            crop *= 0.94 + 0.12 * fract(k * 57.0); if (uSeason.z > 0.0) crop = mix(crop, vec3(0.55, 0.45, 0.33) * (0.8 + 0.4 * k), uSeason.z * smoothstep(9.0, 3.0, now) * 0.85);
            vec2 rim_ = min(part, 1.0 - part) / vec2(fwidth(f.x) + 1e-5, fwidth(f.y) + 1e-5); vec2 out_ = min(in_, 2.0 - in_) / vec2(fwidth(in_.x) + 1e-5, fwidth(in_.y) + 1e-5);
            float hedge = 1.0 - smoothstep(0.3, 1.1, min(min(rim_.x, rim_.y), min(out_.x, out_.y)));
            crop = mix(crop, vec3(0.25, 0.38, 0.20), hedge * 0.55 * smoothstep(0.55, 0.12, pxl));
            lay = mix(lay, crop * (1.0 + 0.10 * g2.x), farm * 0.86 * (1.0 - 0.5 * smoothstep(0.5, 1.4, pxl)));
          }
        }
        // Moor: olivbrauner Grund voller Tümpel. Aus der Ferne nur fleckig, beim Hineinzoomen erst große, dann kleine Wasserlöcher.
        float moor = 1.0 - smoothstep(0.035, 0.11, distance(ld.rgb, vec3(0.455, 0.482, 0.306)));
        if (moor > 0.0) {
          float warm = smoothstep(17.0, 23.0, mean), big = smoothstep(500.0, 1100.0, gScale), small = smoothstep(1800.0, 3600.0, gScale);
          vec4 g3 = noise(TURN * d * 900.0 + 3.0);
          vec3 bog = mix(lay, lay * vec3(0.62, 0.95, 0.80), warm) * (1.0 + 0.16 * g2.y);
          bog = mix(bog, bog * vec3(0.80, 0.98, 0.74), smoothstep(0.0, 0.5, g.z));
          // Verbogene Ufer, sonst zeichnen sich die Würfel des Rauschens ab
          vec3 w = d + g3.yzw * 0.0005 + noise(TURN * d * 520.0 + 1.0).yzw * 0.0017; vec4 g4 = noise(TURN * (d + noise(TURN * d * 4000.0).yzw * 0.00016) * 1900.0);
          float soft = clamp(300.0 / gScale, 0.05, 0.25), pool = big * smoothstep(0.40 - soft, 0.40 + soft, 0.62 * noise(TURN * w * 300.0 + 7.0).x + 0.62 * noise(TURN * TURN * w * 410.0 + 2.0).y + 0.25 * g3.x) + small * smoothstep(0.42 - soft, 0.42 + soft, g4.x);
          bog = mix(bog, mix(vec3(0.20, 0.33, 0.38), vec3(0.15, 0.27, 0.26), warm), min(pool, 1.0) * 0.78) * (1.0 - 0.08 * (1.0 - big));
          lay = mix(lay, bog, moor);
        }
        // Gebirge: rötlicher Fels in trockener, grauer in feuchter Luft. In feuchten, milden Tälern wachsen Matten, weiter unten Wald.
        // Tundra hat fast dieselbe Helligkeit, ist aber grünlich
        float rock = max((1.0 - smoothstep(0.05, 0.17, distance(ld.rgb, vec3(0.604, 0.549, 0.494)))) * smoothstep(0.0, 0.035, ld.r - ld.g), 0.85 * smoothstep(1700.0, 3600.0, above + g.x * 500.0));
        if (rock > 0.0) {
          float wet = max(smoothstep(0.22, 0.75, air.b), smoothstep(13.0, 6.0, warmest)), low = ridge_ + 0.18 * g2.y;
          vec3 stone = mix(vec3(0.70, 0.56, 0.43), vec3(0.57, 0.555, 0.53), wet) * (1.0 + 0.24 * clamp(ridge_, -0.8, 0.8) + 0.08 * g2.x);
          stone = mix(stone, vec3(0.50, 0.57, 0.35), 0.85 * wet * smoothstep(0.20, -0.20, low) * smoothstep(5.0, 9.0, warmest));
          stone = mix(stone, vec3(0.31, 0.45, 0.29) * (1.0 + 0.16 * g2.z), 0.72 * wet * smoothstep(-0.12, -0.55, low + 0.22 * g2.w) * smoothstep(9.0, 12.5, warmest));
          lay = mix(lay, stone, rock);
        }
      } else {
        float s = ld.a * 4.0; int i = int(min(s, 3.0));
        lay = mix(uSoil[i], uSoil[i + 1], clamp(s - float(i), 0.0, 1.0));
      }
    }
    if (above <= 0.0) lay = uLayer >= 3 ? col : mix(lay, vec3(0.62, 0.72, 0.78), uLayer == 2 ? 0.86 : 0.3);
    else lay *= relief;
    snow *= 1.0 - uLayerMix * (uLayer == 4 || (uLayer >= 3 && above <= 0.0) ? 0.0 : 1.0);
    col = mix(col, lay, uLayerMix);
  }
  // Vulkane: junge Lava ist dunkel, alte Hänge sind verwittert und bewachsen. Im Krater liegt Asche, Glut oder ein See.
  vec4 vent = uCones > 0 && above > 0.0 && uDetail > 0.0 ? coneAt(d) * smoothstep(0.0, 200.0, texture(uHeight, wd).r * 1000.0 - uSea) : vec4(0.0);
  if (vent.y > 0.0) {
    vec4 how = uConeHow[gVent], a = noise(TURN * d * 900.0), b = noise(TURN * d * 260.0 + 4.0); float light = clamp(0.30 + 0.70 * shade, 0.34, 1.28), live = step(0.5, how.z);
    vec3 lava = mix(vec3(0.52, 0.49, 0.43), vec3(0.45, 0.40, 0.37), live) * (1.0 + 0.16 * a.x + 0.14 * b.x); lava = mix(lava, vec3(0.50, 0.36, 0.28), 0.45 * smoothstep(0.0, 0.5, b.y) * vent.w);
    float bare = vent.y * mix(smoothstep(0.35, 0.8, vent.w + 0.3 * b.z), smoothstep(0.02, 0.45, vent.w + 0.2 * b.z), live);
    col = mix(col, lava * light, bare);
    if (vent.z > 0.0) {
      bool pool = how.y > 1.5 && how.z < 1.9; float in_ = smoothstep(0.0, 0.35, vent.z);
      col = mix(col, pool ? mix(vec3(0.60, 0.56, 0.50) * light, vec3(0.20, 0.47, 0.55), smoothstep(0.45, 0.55, vent.z)) : vec3(0.27, 0.23, 0.21) * (0.6 + 0.4 * light), 0.85 * in_);
      if (how.z > 1.9) col = mix(col, vec3(0.90, 0.38, 0.14), 0.8 * smoothstep(0.75, 1.0, vent.z)); else if (how.z > 1.4 && !pool) col = mix(col, vec3(0.62, 0.24, 0.12), 0.5 * smoothstep(0.6, 1.0, vent.z));
      snow *= 1.0 - in_;
    }
  }
  // Naturwunder. Der Fluss läuft sonst über das Bild, am Wasserfall und unter dem Eis gehört er dahinter.
  float dry = 0.0;
  if (uScapes > 0 && above > 0.0 && uDetail > 0.0) {
    vec4 scape = scapeAt(d) * smoothstep(0.0, 60.0, texture(uHeight, wd).r * 1000.0 - uSea) * uDetail;
    if (scape.z > 0.0 || scape.y > 0.0) {
      vec4 tone = scapeTint(d, scape, clamp(0.30 + 0.70 * shade, 0.34, 1.28), air.b); int kind = int(uScapeHow[gScape].x + 0.5);
      col = mix(col, tone.rgb, tone.a); snow *= 1.0 - tone.a * (kind == 9 ? 1.0 : 0.8); if (kind != 1) dry = tone.a;
    }
  }
  // Firn im Schatten schimmert bläulich, so bleiben Grate auch im Schnee lesbar
  float firn = smoothstep(700.0, 1800.0, above) * smoothstep(700.0, 1600.0, uScale);
  col = mix(col, vec3(0.97, 0.985, 0.99) * mix(vec3(clamp(0.55 + 0.45 * shade, 0.6, 1.05)), mix(vec3(0.70, 0.79, 0.87), vec3(1.02), smoothstep(0.45, 1.12, shade + 0.25 * ridge_)), firn) * glaze, snow);
  if (above > 900.0 && uDetail > 0.0 && uSeason.z < 0.5) {
    // Gletscherzungen: Wo genug Schnee fällt, fließt das Eis in den Tälern weit unter die Schneegrenze
    float tongue = smoothstep(6.0, 3.0, warmest + 0.5 * rough) * smoothstep(0.0, -0.30, ridge_) * smoothstep(0.30, 0.55, air.b) * smoothstep(900.0, 1500.0, above) * (1.0 - snow) * smoothstep(700.0, 1600.0, uScale);
    col = mix(col, vec3(0.74, 0.86, 0.91) * (0.62 + 0.42 * clamp(shade, 0.5, 1.2)) * (1.0 + 0.06 * noise(TURN * d * 1500.0).x), tongue * 0.92);
  }
  bool thematic = uLayerMix > 0.5 && uLayer > 0 && uLayer != 4;
  vec3 paper = vec3(1.0), river = vec3(0.20, 0.45, 0.62), shoreInk = vec3(0.16, 0.36, 0.45);
  float shore = 0.75;
  if (uStyle > 0) {
    float dark = clamp(1.0 - shade, 0.0, 1.0), lum = dot(col, vec3(0.3, 0.55, 0.15));
    // Wellenlinien vor der Küste, wie auf Kupferstichen: Wasser, das gerade noch so nah am Land liegt. In Bewegung zu teuer.
    float rings = 0.0;
    if (uStyle < 3 && above < 0.0 && uSwift < 0.5) for (int k = 0; k < 2; k++) {
      float far = k == 0 ? 6.0 : 12.0, hit = 0.0, wider = 0.0;
      for (int i = 0; i < 8; i++) { float a = (float(i) + 0.5 * float(k)) * 0.785398; vec3 way = (cos(a) * e * flat_ + sin(a) * n) * px; hit = max(hit, smoothstep(-40.0, 0.0, texture(uHeight, warp(d + way * far)).r * 1000.0 - uSea)); wider = max(wider, smoothstep(-40.0, 0.0, texture(uHeight, warp(d + way * (far + 1.7))).r * 1000.0 - uSea)); }
      rings += clamp(wider - hit, 0.0, 1.0) * (k == 0 ? 1.0 : 0.55);
    }
    if (uStyle == 1) {
      vec4 a = noise(TURN * d * 9.0), b = noise(TURN * d * 60.0), f = noise(vec3(gl_FragCoord.xy * 0.035, 0.5));
      paper = vec3(0.945, 0.875, 0.705) * (1.0 + 0.05 * a.x + 0.025 * b.x + 0.025 * f.x);
      vec3 land = paper * clamp(0.60 + 0.42 * shade, 0.42, 1.06);
      land = mix(land, land * vec3(0.80, 0.66, 0.50), smoothstep(700.0, 3000.0, above) * 0.75);
      land = mix(land, paper * clamp(0.82 + 0.20 * shade, 0.76, 1.04), 0.72 * uGlyphs);
      vec3 sea = paper * vec3(0.90, 0.97, 1.00) * (1.0 - 0.10 * smoothstep(0.0, 4000.0, -above));
      // Meereis: helles Papier mit feinen Rissen
      if (above < 0.0 && rim <= 0.0) sea = mix(mix(sea, paper * 1.05, snow), vec3(0.45, 0.42, 0.36), 0.38 * rift);
      vec3 wash = above > 0.0 ? paper * mix(vec3(lum), col, 0.8) * 1.35 : sea;
      col = thematic ? mix(above > 0.0 ? land : sea, paper * col * 1.12, 0.72) : above > 0.0 ? mix(land, wash, 0.34) : sea;
      col = mix(col, vec3(0.34, 0.24, 0.15), rings * 0.42);
      river = vec3(0.30, 0.36, 0.38); shoreInk = vec3(0.24, 0.15, 0.08); shore = 0.95;
    } else if (uStyle == 2) {
      paper = vec3(0.975, 0.972, 0.96);
      // Schraffur im Schatten, dichter bei steilen Hängen, dazu Punkte im Wald
      vec2 q = gl_FragCoord.xy * 0.62; float s1 = abs(fract((q.x + q.y) * 0.16) - 0.5) * 2.0, s2 = abs(fract((q.x - q.y) * 0.16) - 0.5) * 2.0;
      float hatch = above > 0.0 ? smoothstep(-0.12, 0.12, dark * 1.7 - 0.10 - s1) * 0.72 + smoothstep(-0.12, 0.12, dark * 1.5 - 0.42 - s2) * 0.5 : 0.0; hatch *= 1.0 - uGlyphs;
      col = thematic ? mix(paper, col, 0.6) * (1.0 - 0.35 * min(hatch, 1.0)) : mix(paper * (above > 0.0 ? 1.0 : 0.93), vec3(0.10), min(hatch, 1.0) * 0.8);
      if (!thematic && above < 0.0 && rim <= 0.0) col = mix(mix(col, paper * 1.02, snow), vec3(0.30), 0.42 * rift);
      col = mix(col, vec3(0.10), rings * 0.6);
      river = vec3(0.16); shoreInk = vec3(0.06); shore = 1.0;
    } else if (uStyle == 3) {
      if (!thematic) {
        vec3 deep = mix(vec3(0.09, 0.27, 0.38), vec3(0.02, 0.085, 0.18), smoothstep(0.0, 3600.0, -above));
        vec3 real = mix(vec3(lum), col, 1.12) * vec3(0.80, 0.84, 0.74); real *= real * 0.35 + 0.72;
        // Schnee bleibt weiß, nur sein Schatten ist bläulich
        real = mix(real, mix(vec3(0.72, 0.80, 0.92), vec3(0.95, 0.97, 0.99), clamp(shade, 0.0, 1.0)), snow);
        col = above > 0.0 ? real * clamp(0.45 + 0.60 * shade, 0.35, 1.2) : snow > 0.3 ? col : mix(deep, vec3(0.16, 0.42, 0.46), exp(above / 60.0) * 0.6);
      }
      river = vec3(0.07, 0.20, 0.30); shoreInk = vec3(0.10, 0.24, 0.28); shore = 0.25;
    } else {
      vec3 land = vec3(0.17, 0.235, 0.275) * clamp(0.45 + 0.6 * shade, 0.4, 1.5) + vec3(0.05, 0.05, 0.045) * smoothstep(300.0, 3500.0, above);
      vec3 sea = mix(vec3(0.065, 0.13, 0.18), vec3(0.03, 0.07, 0.105), smoothstep(0.0, 4000.0, -above));
      col = thematic ? col * 0.62 : above > 0.0 ? mix(land, col * 0.35, 0.35) : sea;
      river = vec3(0.24, 0.46, 0.56); shoreInk = vec3(0.50, 0.70, 0.76); shore = 0.7;
    }
  }
  // Unter Reichen und Völkern liegt ein ruhiger, einfarbiger Grund, sonst mischen sich Wald und Wüste in ihre Farben
  if (uPaintMix > 0.0 && above > 0.0 && (uStyle == 0 || uStyle == 3)) {
    vec3 calm = vec3(0.90, 0.885, 0.84) * clamp(0.70 + 0.30 * shade, 0.68, 1.05);
    col = mix(col, calm, uPaintMix * 0.92 * smoothstep(0.5, 1.0, uPaintTint));
  }
  // Höhenlinien, jede fünfte kräftiger. Wo sie an Steilhängen zu eng lägen, bleiben nur die kräftigen und dann auch die nicht.
  if (uContour > 0.0 && above > uContour * 0.4 && rim <= 0.0) {
    for (int k = 0; k < 2; k++) {
      float gap = uContour * (k == 0 ? 1.0 : 5.0), near5 = abs(fract(above / gap + 0.5) - 0.5) * gap / perPx, wide = k == 0 ? 0.15 : 0.45;
      col = mix(col, uStyle == 4 ? vec3(0.62, 0.70, 0.72) : vec3(0.38, 0.22, 0.12), (1.0 - smoothstep(wide, wide + 0.9, near5)) * smoothstep(4.0, 11.0, gap / perPx) * (k == 0 ? 0.42 : 0.62));
    }
  }
  // Flüsse: große sieht man von weit weg, kleine erst beim Hineinzoomen
  if (above > 0.0 && uRiverKm > 0.0 && uDetail > 0.0) {
    // Der Lauf steht schon dort, wo er hingehört, siehe core/strands.ts. Er darf nicht mit bend verbogen werden, sonst zerfällt er in Ringe.
    vec3 rw = d; vec4 rv = texture(uRiver, rw);
    if (rv.a > 0.02) {
      float big = rv.b * 3.0, away = 1.0 - rv.a, exact = length((rv.rg * 255.0 - 128.0) / 127.0);
      // Wo zwei Flüsse zusammenkommen, heben sich die Richtungen auf. Weiter als einen Texel darf der genaue Abstand deshalb nicht vom groben abweichen,
      // sonst schwillt dort ein Klecks an. Am Pol fehlen die Himmelsrichtungen ganz.
      float texel = 10007.0 / float(textureSize(uRiver, 0).x) / uRiverKm;
      float off = abs(d.y) > 0.996 ? away : clamp(exact, away - 0.8 * texel, away);
      float dye = texture(uLake, rw).b * 4.0 - 1.0;
      // Aus der Nähe reicht das gemittelte Bild nicht: An Mündungen und engen Kehren mischen sich zwei Läufe zu Zacken. Dort zählt die Flusslinie selbst.
      if (uScale > 1500.0) {
        vec3 line = nearRiver(normalize(rw), px); float near = smoothstep(1500.0, 2600.0, uScale);
        // Kein Bogen in der Nähe heißt: Hier fließt nichts
        if (line.x > 9e3) off = mix(off, max(off, (riverWide(big, px) + 1.0) * 6371.0 * px / uRiverKm), near);
        else { off = mix(off, line.x / uRiverKm, near); big = mix(big, line.y * 3.0, near); dye = mix(dye, line.z, near); }
      }
      float dist = off * uRiverKm / (6371.0 * px);
      float wide = riverWide(big, px);
      float show = smoothstep(-0.25, 0.25, big - 0.9 + 0.75 * log2(max(uScale, 60.0) / 420.0));
      float a = (1.0 - smoothstep(wide - 0.6, wide + 0.6, dist)) * show * uDetail;
      // In der Salzpfanne versickert der Fluss
      a *= (1.0 - smoothstep(-3.0, 9.0, pan)) * (1.0 - dry);
      if (uStyle == 0 && !thematic) {
        float lush = 0.0;
        if (uLayer == 4 && show > 0.0) {
          // In trockenem Land säumt ein grüner Streifen den Fluss, wie am Nil
          float side = off * uRiverKm + 5.0 * noise(TURN * d * 520.0).x + 2.0 * noise(d * 1700.0).y;
          lush = smoothstep(0.42, 0.14, air.b) * smoothstep(6.0, 12.0, warmest) * (1.0 - snow) * (1.0 - smoothstep(-7.0, 1.0, pan));
          col = mix(col, vec3(0.38, 0.56, 0.24) * (0.94 + 0.12 * noise(d * 2600.0).z), 0.8 * lush * show * uLayerMix * (1.0 - smoothstep(3.0 + 2.5 * big, 6.0 + 4.0 * big, side)));
        }
        if (dye > -0.5) river = dye < 1.0 ? mix(vec3(0.12, 0.23, 0.28), river, max(dye, 0.0)) : dye < 2.0 ? mix(river, vec3(0.30, 0.60, 0.66), dye - 1.0) : mix(vec3(0.30, 0.60, 0.66), vec3(0.52, 0.44, 0.29), dye - 2.0);
        // Trübes Wasser bleibt als Wasser zu erkennen. Ganz braun sähe es im Bergland aus wie eine Straße.
        river = mix(river, vec3(0.20, 0.42, 0.52), 0.55 * smoothstep(1.6, 3.0, dye));
        river = mix(river, vec3(0.17, 0.36, 0.42), 0.6 * lush * smoothstep(1.4, 0.4, big));
        // Am Ufer liegt ein dunkler Saum, zur Mitte hin spiegelt sich der Himmel
        river *= mix(1.0, 0.80 + 0.30 * smoothstep(0.0, wide * 0.6, wide - dist), smoothstep(1.6, 3.5, wide));
      }
      col = mix(col, river, a * (uLayer > 0 && uLayer < 4 ? 1.0 - 0.45 * uLayerMix : 1.0) * (1.0 - 0.7 * snow));
    }
  }
  // Saum der Küste nach ihrer Art: Klippen, Strand, Watt, Mangroven. Breiter gezeichnet, als er ist, sonst sähe man ihn nie.
  if (uStyle == 0 && uDetail > 0.0 && gScale > 1800.0 && rim <= 0.0 && (uLayerMix <= 0.0 || uLayer == 4) && uPaintMix * uPaintTint <= 0.0) {
    float off = above / perPx, wide = clamp(gScale / 4200.0, 0.8, 2.6), far = off / wide; int kind = int(texture(uPlate, wd).a * 255.0 + 0.5);
    // Salzsee: milchig türkis, in der Hitze mit rosa Schlieren
    if (kind == 11 && above < 0.0) { vec4 c0 = noise(TURN * d / uCell * 1.7), cx = noise(TURN * TURN * d / uCell * 5.0 + c0.yzw); col = mix(col, mix(vec3(0.56, 0.80, 0.76), vec3(0.84, 0.70, 0.68), 0.8 * smoothstep(0.10, 0.60, c0.x + 0.9 * cx.x)), 0.62 * smoothstep(1800.0, 4500.0, gScale)); }
    if (abs(far) < 14.0) {
      float show = smoothstep(1800.0, 4500.0, gScale) * (1.0 - 0.8 * snow);
      vec4 c1 = noise(TURN * d * gScale * 0.045 + 5.0), c2 = noise(TURN * TURN * d * gScale * 0.16);
      if (kind == 1 || kind == 2) {
        // Klippen: dunkle Kante mit Schraffur
        float face = smoothstep(4.4 + 1.6 * c1.x, 1.0, far) * step(0.0, far);
        col = mix(col, vec3(0.36, 0.29, 0.25) * (0.86 + 0.42 * smoothstep(-0.2, 0.3, c2.x)), show * 0.80 * face);
      } else if (kind == 3 || kind == 8) {
        float sand = smoothstep(4.2 + 1.8 * c1.x, 2.2, far) * smoothstep(-2.4, -0.6, far);
        col = mix(col, kind == 8 ? vec3(0.97, 0.93, 0.82) : vec3(0.93, 0.84, 0.62), show * 0.88 * sand);
      } else if (kind == 4 || kind == 7) {
        // Watt mit gewundenen Prielen, dahinter Salzwiesen
        float flat_ = smoothstep(-12.0 + 4.0 * c1.x, -6.5, far) * step(far, 0.0), creek = smoothstep(0.05, 0.16, abs(c1.y + 0.4 * c2.y));
        col = mix(col, mix(vec3(0.45, 0.62, 0.68), vec3(0.67, 0.63, 0.53), creek), show * 0.80 * flat_);
        col = mix(col, vec3(0.56, 0.62, 0.36), show * 0.55 * smoothstep(4.0 + c1.x, 2.0, far) * step(0.0, far));
      } else if (kind == 5) {
        float wood = smoothstep(-5.0, -1.0, far + 4.5 * c1.x + 2.0 * c2.x) * smoothstep(5.5, 3.0, far);
        col = mix(col, vec3(0.13, 0.33, 0.20) * (0.9 + 0.5 * c2.y), show * 0.85 * wood);
      } else if (kind == 11) {
        // Salzkruste am Ufer
        col = mix(col, vec3(0.97, 0.96, 0.93) * (0.96 + 0.08 * c2.x), show * 0.9 * smoothstep(5.5 + 2.5 * c1.x, 2.5, far) * smoothstep(-6.0 + 3.0 * c1.y, -2.0, far));
      } else if (kind == 9) col = mix(col, vec3(0.42, 0.36, 0.31), show * 0.6 * smoothstep(3.0 + c1.x, 1.0, far) * step(0.0, far));
    }
  }
  // Küstenlinie
  // Vor allem auf der Seite des Wassers, sonst sprenkelt sie jede Flussaue
  // Aus der Ferne eine feinere Feder, sonst werden kleine Binnengewässer zu Klecksen
  float fine = uStyle == 1 || uStyle == 2 ? mix(0.5, 1.0, smoothstep(130.0, 420.0, uScale)) : 1.0;
  float line = above > 0.0 ? 1.0 - smoothstep(0.2, 0.7, above / perPx) : 1.0 - smoothstep(0.8 * fine, 1.9 * fine, rim > 0.0 ? bank : -above / perPx);
  if (above > 0.0) line = max(line, smoothstep(-1.2, -0.2, bank)); else if (rim <= 0.0) line *= 1.0 - smoothstep(150.0, 500.0, -above);
  // Am Rand eines steilen Grabens im flachen Wasser täuscht die Neigung Land vor. Ein Blick in diese Richtung zeigt, ob dort wirklich welches ist.
  if (above < 0.0 && rim <= 0.0 && line > 0.02 && uSwift < 0.5 && uScale > 800.0) {
    vec2 up = vec2(hx - h, hy - h); up /= max(length(up), 1e-6);
    line *= smoothstep(-0.7, 0.0, (ground(normalize(d + (e * up.x * flat_ + n * up.y) * px * (1.5 - 1.3 * above / perPx))) - uSea) / perPx);
  }
  if (above < 0.0 && rim <= 0.0 && gScale > 1500.0 && uDetail > 0.0 && uPaintMix * uPaintTint <= 0.0 && (uLayerMix <= 0.0 || uLayer == 4) && (uStyle == 0 || uStyle == 3) && snow < 0.3) {
    // Aus der Nähe lebt das Wasser: Brandung in zwei, drei Säumen vor der Küste, draußen kleine Wellen
    float close = smoothstep(1500.0, 3000.0, gScale), way = -above / perPx * 1000.0 / gScale;
    vec4 w1 = noise(TURN * d * 900.0), w2 = noise(TURN * d * 3400.0 + w1.yzw * 0.4);
    float run = way * 1.1 + 0.55 * w1.x, surf = smoothstep(0.24, 0.0, abs(fract(run) - 0.5)) * smoothstep(2.9, 0.5, run) * smoothstep(-0.25, 0.25, w1.y + 0.4 * w2.x);
    col *= 1.0 + close * (uStyle == 3 ? 0.20 : 0.032) * (w2.y + 0.6 * w1.z) * uDetail;
    col = mix(col, uStyle == 3 ? vec3(0.72, 0.84, 0.88) : vec3(0.97, 0.99, 1.0), close * uDetail * 0.70 * surf);
  }
  col = mix(col, shoreInk, line * shore);
  // Unter null heißt: Die Farbe verläuft weich und gilt auch für den Meeresboden
  bool wide_ = uPaintMix > 0.0 && uPaintEdge < 0.0;
  if (wide_ && rim <= 0.0) {
    vec3 b = bend(d, wildness(d)), sum = texture(uPaint, b).rgb * 2.0;
    for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472; vec3 way = (cos(a) * e + sin(a) * n) * uCell; sum += texture(uPaint, b + way * 0.38).rgb + 0.7 * texture(uPaint, b + way * 0.75).rgb; }
    sum /= 12.2;
    col = mix(col, sum * clamp(0.50 + 0.50 * shade, 0.55, 1.10) * (above > 0.0 ? 1.0 : 0.94), uPaintMix * uPaintTint * (above > 0.0 ? 0.80 : 0.86) * (1.0 - 0.5 * line));
  }
  if (uPaintMix > 0.0 && above > 0.0 && (!wide_ || uPaintKin > 0.0)) {
    vec4 own = texture(uPaint, wd);
    // Je näher an der Grenze, desto kräftiger die Farbe, wie in alten Atlanten
    float near = 0.0, cut = 0.0, inner = 0.0, mark = own.a;
    if (uPaintKin > 0.0) {
      // Außengrenzen breit und dunkel, Provinzgrenzen als helle Linie mit dunklem Kern
      float outer = 0.0, halo = 0.0;
      for (int i = 0; i < 8; i++) {
        float a = float(i) * 0.785398;
        vec3 way = (cos(a) * e + sin(a) * n) * px;
        if (abs(texture(uPaint, wd + way * 2.4).a - own.a) > 0.002) outer += 0.34;
        if (abs(texture(uPaint, wd + way * 9.0).a - own.a) > 0.002) near += 0.07;
        if (distance(texture(uPaint, wd + way * 1.3), own) > 0.004) inner += 0.34;
        if (distance(texture(uPaint, wd + way * 3.4), own) > 0.004) halo += 0.34;
      }
      cut = min(outer, 1.0);
      near += 0.3;
      own.a = step(0.5, own.a);
      inner = min(inner, 1.0) * (1.0 - cut) * uPaintEdge; halo *= uPaintEdge;
      own.rgb = mix(own.rgb, vec3(1.0), 0.65 * min(halo, 1.0) * (1.0 - cut));
    } else if (uPaintEdge > 0.0) for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      vec3 way = (cos(a) * e + sin(a) * n) * px;
      if (distance(texture(uPaint, wd + way * 1.3), own) > 0.004) cut += 0.34;
      if (distance(texture(uPaint, wd + way * 4.5), own) > 0.004) near += 0.09;
      if (distance(texture(uPaint, wd + way * 9.0), own) > 0.004) near += 0.05;
    }
    // Streifen für ein zweites Volk oder einen zweiten Glauben. Sie hängen am Land, nicht am Bildschirm, und ihre Breite springt beim Zoomen in Stufen.
    float striped = 0.0;
    if (uStripe > 0.0) {
      vec4 two = texture(uPaintOver, wd);
      float round = max(0.12, length(d.xz)), count = exp2(floor(log2(uScale * 6.283185 / (15.0 * uStripe)))) / 6.283185;
      float run = fract((atan(d.x, d.z) + asin(clamp(d.y, -1.0, 1.0))) * count), soft = count * px * sqrt(1.0 + 1.0 / (round * round));
      striped = step(0.5, two.a) * smoothstep(0.25 + soft, 0.25 - soft, abs(run - 0.5)) * own.a;
      own.rgb = mix(own.rgb, two.rgb, striped);
    }
    // Scheint das Land durch, trägt ein Saum entlang der Grenze die Farbe, innen bleibt sie zart oder fehlt
    float seam = 0.0;
    if (uPaintTint < 1.0) for (int i = 0; i < 12; i++) {
      float a = float(i) * 0.523599 + 0.26;
      vec3 way = (cos(a) * e + sin(a) * n) * px;
      vec4 far = texture(uPaint, wd + way * 14.0), close = texture(uPaint, wd + way * 7.0);
      if (uPaintKin > 0.0 ? abs(far.a - mark) > 0.002 : distance(far, own) > 0.004) seam += 0.10;
      if (uPaintKin > 0.0 ? abs(close.a - mark) > 0.002 : distance(close, own) > 0.004) seam += 0.08;
    }
    // Eine Zelle kann zu einem Reich gehören, ohne selbst Farbe zu tragen: Dann hat sie nur die Grenze
    bool bare = uPaintKin > 0.0 && max(own.r, max(own.g, own.b)) < 0.004;
    float full = uPaintEdge > 0.0 ? 0.66 + min(near, 0.26) : 0.80;
    float fill = mix(0.40 * min(1.0, uPaintTint * 2.0) + min(seam, 0.55), full, smoothstep(0.5, 1.0, uPaintTint));
    if (bare) { fill = 0.0; inner = 0.0; }
    fill = mix(fill, max(fill, 0.86), striped);
    vec3 inked = own.rgb * clamp(0.6 + 0.4 * shade, 0.62, 1.1), rim = own.rgb * 0.42;
    if (uStyle == 1) { inked = paper * mix(vec3(dot(own.rgb, vec3(0.33))), own.rgb, 0.85) * clamp(0.66 + 0.42 * shade, 0.6, 1.1) * 1.12; rim = own.rgb * 0.38 + vec3(0.06, 0.03, 0.0); }
    if (uStyle == 2) { inked = col * mix(vec3(1.0), own.rgb, 0.55); rim = vec3(0.07); }
    if (uStyle == 4) { inked = own.rgb * clamp(0.45 + 0.4 * shade, 0.4, 0.95) * 0.72; rim = mix(own.rgb, vec3(1.0), 0.45); }
    if (bare) rim = uStyle == 4 ? vec3(0.7) : vec3(0.25, 0.3, 0.3);
    col = mix(col, inked, own.a * uPaintMix * fill);
    col = mix(col, own.a > 0.0 ? rim : vec3(0.25, 0.3, 0.3), min(cut, 1.0) * uPaintMix * (uPaintKin > 0.0 ? 0.95 : 0.8 * uPaintEdge));
    col = mix(col, uStyle == 4 ? vec3(0.95) : rim * 0.8, inner * uPaintMix * 0.85);
  }
  if (uPlateMix > 0.0) {
    vec3 w = warp(d);
    float id = floor(texture(uPlate, w).r * 255.0 + 0.5), border = 0.0;
    for (int i = 0; i < 4; i++) {
      vec3 o2 = (i == 0 ? e : i == 1 ? -e : i == 2 ? n : -n) * px * 1.4;
      if (abs(floor(texture(uPlate, w + o2).r * 255.0 + 0.5) - id) > 0.5) border += 0.5;
    }
    vec3 tone = uRim[0];
    if (border > 0.0) {
      // Was hier geschieht, sagt die Bewegung der beiden Platten gegeneinander quer zum Rand. Der Rand selbst ist zackig, deshalb wird weit gemittelt.
      vec3 way = vec3(0.0); float other = id;
      for (int k = 1; k < 3; k++) for (int i = 0; i < 12; i++) {
        float a = float(i) * 0.5236; vec3 t = cos(a) * e + sin(a) * n; vec3 at = w + t * uCell * 0.9 * float(k); float o3 = floor(texture(uPlate, at).r * 255.0 + 0.5);
        if (abs(o3 - id) > 0.5) { way += t; other = o3; }
      }
      vec3 v = cross(texelFetch(uPlateTurn, ivec2(int(other), 0), 0).xyz - texelFetch(uPlateTurn, ivec2(int(id), 0), 0).xyz, d); float fast = length(v), part = dot(v, normalize(way + 1e-6)) / max(fast, 1e-6);
      tone = fast < 0.3 ? uRim[0] : part < -0.4 ? uRim[1] : part > 0.4 ? uRim[3] : uRim[2];
    }
    vec3 pc = texelFetch(uPlateCol, ivec2(int(id), 0), 0).rgb;
    float strong = id == uSel ? 0.6 : 0.34;
    col = mix(col, pc, strong * uPlateMix);
    col = mix(col, tone, min(1.0, border) * uPlateMix);
  }
  if (uFocusMix > 0.0) {
    // Aus der Legende oder durch Antippen hervorgehoben: Alles andere tritt matt zurück, um das Gemeinte läuft eine Linie
    bool dry = above > 0.0 || rim > 0.0, may = uFocusSea < 0.5 ? dry : uFocusSea < 1.5 || !dry;
    float hit = may ? step(0.5, texture(uFocus, wd).a) : 0.0, ring = 0.0;
    if (may) for (int i = 0; i < 8; i++) {
      float a = float(i) * 0.785398;
      if (abs(step(0.5, texture(uFocus, wd + (cos(a) * e + sin(a) * n) * px * 1.5).a) - hit) > 0.5) ring += 0.34;
    }
    vec3 dull = mix(vec3(dot(col, vec3(0.30, 0.55, 0.15))), col, 0.22);
    dull = uStyle == 4 ? dull * 0.45 : mix(dull, vec3(0.86, 0.89, 0.90), 0.55) * 0.86;
    dull = mix(col, dull, uFocusDull);
    col = mix(col, mix(dull, min(col * 1.04, vec3(1.0)), hit), uFocusMix);
    col = mix(col, vec3(0.64, 0.10, 0.36), min(ring, 1.0) * uFocusMix);
  }
  float cloud = 0.0;
  if (uCloudMix > 0.0) {
    // Der Schatten fällt von der Sonne weg, deshalb steht die Wolke, die ihn wirft, ein Stück näher an ihr
    vec3 toSun = uSun - d * dot(uSun, d); float near = uCloudMix * (1.0 - smoothstep(1100.0, 3200.0, uScale));
    vec3 fine = d + noise(TURN * d * 190.0).yzw * 0.0016;
    vec3 here = texture(uCloud, fine).rgb, over = texture(uCloud, fine + toSun * 0.011).rgb;
    float puff = uSwift > 0.5 ? 0.0 : noise(TURN * d * 420.0).x * 0.10 * (1.0 - here.r);
    cloud = clamp(here.r + puff * here.r + 0.30 * here.g * (1.0 - here.r), 0.0, 1.0) * near;
    col *= 1.0 - 0.42 * over.r * near;
    vec3 top = vec3(0.95, 0.965, 0.98) * clamp(0.93 + 0.35 * (here.r - over.r) + 0.75 * (here.b - over.b), 0.66, 1.07);
    col = mix(col, top, cloud * 0.95);
  }
#ifdef RELIEF
  vec3 way = vWorld - uEye; float far = length(way), wet = above > 0.0 ? 0.0 : (1.0 - snow) * (1.0 - line); way /= far;
  if (wet > 0.01) {
    // Wasser spiegelt den Himmel, je flacher der Blick, desto mehr. Kleine Wellen zerstreuen die Sonne, in der Ferne verschwimmen sie.
    float f = min(260.0, 0.22 * gScale); vec4 w = noise(TURN * up * f) + 0.6 * noise(TURN * up * f * 2.7);
    vec3 tilted = normalize(up + w.yzw * 0.03), back = reflect(way, tilted); float graze = pow(1.0 - max(dot(-way, tilted), 0.0), 4.0);
    col = mix(col, sky(back, 0.0), wet * (0.05 + 0.5 * graze));
    col += mix(vec3(1.0, 0.92, 0.75), vec3(1.0, 0.62, 0.35), uDusk.x) * pow(max(dot(back, uLight3), 0.0), 60.0) * wet * (uStyle == 3 ? 0.5 : 0.26) * (1.0 - 0.75 * uDusk.y) * (1.0 - uBlank.a);
  }
  if (uDusk.x > 0.0) col = mix(col, col * mix(vec3(0.50, 0.50, 0.72), vec3(1.22, 0.94, 0.66), smoothstep(0.35, 1.05, shade)), uDusk.x * (1.0 - 0.7 * wet));
  if (uDusk.y > 0.0) {
    // Mondlicht nimmt die Farbe, aus Städten scheint es warm
    vec3 moon = mix(vec3(dot(col, vec3(0.3, 0.55, 0.15))), col, 0.55) * vec3(0.27, 0.35, 0.52) * (0.55 + 0.6 * clamp(shade, 0.0, 1.3));
    float lamp = texture(uLight, wd).r; moon += vec3(1.0, 0.64, 0.28) * lamp * (0.45 + 0.5 * noise(TURN * d * 700.0).x) * (1.0 - wet);
    col = mix(col, moon, uDusk.y);
  }
  // Je weiter weg, desto mehr Luft liegt dazwischen
  col = mix(col, haze(), (1.0 - exp(-max(far / uDist - 1.1, 0.0) * 0.5)) * 0.8);
  o = vec4(col, 1.0); return;
#endif
  if (uSunMix > 0.0 && uGlobe == 1) {
    float high = dot(d, uSun), day = smoothstep(-0.12, 0.38, high);
    // Sonnenglanz auf dem Meer: ein heller Kern in einem weiten, rauen Schein. Der Schein bleibt wasserblau, warme Farbe würde auf dem dunklen Meer grau.
    float mirror = above < 0.0 ? max(dot(normalize(d + noise(TURN * d * 130.0).yzw * 0.004), normalize(uSun + C)), 0.0) : 0.0;
    float glint = above < 0.0 ? (1.0 * pow(mirror, 420.0) + 0.42 * pow(mirror, 70.0) * (0.85 + 0.25 * noise(TURN * d * 90.0).x)) * (1.0 - cloud) * (1.0 - snow) : 0.0;
    vec3 lit = col * mix(vec3(0.10, 0.14, 0.22), vec3(1.10, 1.08, 1.04), day) + mix(vec3(0.34, 0.66, 1.0), vec3(1.0, 0.94, 0.80), smoothstep(0.25, 0.8, glint)) * glint * 0.85 * day;
    // An der Grenze zur Nacht scheint die Sonne durch viel Luft und wird rötlich
    lit *= mix(vec3(1.0), vec3(1.22, 0.92, 0.74), smoothstep(-0.12, 0.05, high) * smoothstep(0.32, 0.08, high) * 0.7);
    if (day < 1.0) {
      // Fackeln und Fenster: aus der Nähe zerfällt der Schein in Straßen und Viertel
      float lamp = texture(uLight, wd).r; if (lamp > 0.0) lit += vec3(1.0, 0.66, 0.30) * lamp * (0.75 + 0.9 * noise(TURN * d * 520.0).x + 0.6 * noise(TURN * d * 1500.0).y * smoothstep(500.0, 1500.0, uScale)) * (1.0 - day) * (1.0 - 0.8 * cloud) * 1.5;
    }
    float haze = 1.0 - exp(-0.075 / (z + 0.10));
    lit = mix(lit, vec3(0.34, 0.58, 0.93) * (0.03 + 0.97 * smoothstep(-0.18, 0.4, high)), haze);
    col = mix(col * (0.62 + 0.38 * pow(z, 0.45)), lit, uSunMix);
    col = mix(space + halo * mix(0.5, 1.0, uSunMix), col, edge);
  } else if (uGlobe == 1) { col *= 0.62 + 0.38 * pow(z, 0.45); col = mix(space + halo * 0.5, col, edge); }
  else col = mix(uSpace, col, edge);
  o = vec4(col, 1.0);
}`;
export const screenFrag = screenCode(false);
/** Dieselbe Karte, Bildpunkt für Bildpunkt auf dem angehobenen Gelände */
export const reliefFrag = screenCode(true);

/**
 * Relief: Ein Fächer vor dem Auge wird angehoben. Seine Reihen stehen nah dicht und fern weit, im Bild also überall gleich eng.
 * `uFan` = Augenhöhe, nächste und fernste Reihe, halbe Breite je Entfernung.
 */
export const reliefVert = `${HEAD}
#define RELIEF
in vec3 position;
uniform samplerCube uHeight; uniform sampler3D uNoise; uniform float uMesh, uSea, uDetail, uCell, uLift, uFocal, uNear, uFar;
uniform vec3 uFoot, uAhead, uEye, uLook, uRight, uUp, uSun; uniform vec2 uView, uMid; uniform vec4 uFan;
out vec3 vWorld;
invariant gl_Position;
${GROUND}
void main() {
  float a = 1.0 / (uFan.y + uFan.x), b = 1.0 / (uFan.z + uFan.x), g = mix(a, b, position.y * 0.5 + 0.5), y = 1.0 / g - uFan.x, wide = min(uFan.w * length(vec2(y, uFan.x)), 1.5), x = position.x * wide;
  gScale = uMesh / max(2.0 * wide, (a - b) / (g * g));
  float far = length(vec2(x, y));
  vec3 d = normalize(cos(far) * uFoot + sin(far) * (x * uRight + y * uAhead) / max(far, 1e-6));
  vWorld = d * (1.0 + max(ground(d), uSea) * uLift);
  vec3 v = vWorld - uEye;
  float z = dot(v, uLook);
  gl_Position = vec4((uMid.x * 2.0 / uView.x - 1.0) * z + uFocal * dot(v, uRight) * 2.0 / uView.x, (1.0 - uMid.y * 2.0 / uView.y) * z + uFocal * dot(v, uUp) * 2.0 / uView.y,
    (z * (uFar + uNear) - 2.0 * uFar * uNear) / (uFar - uNear), z);
}`;
/** Die Ecken hat `reliefVert` schon gerechnet und aufgehoben, Tiefe und Bild holen sie nur noch ab. */
export const liftedVert = `${HEAD}
in vec3 position; in vec4 side; out vec3 vWorld; invariant gl_Position;
void main() { vWorld = position; gl_Position = side; }`;
/** Nur Tiefe: Danach rechnet der teure Teil bloß noch, was wirklich zu sehen ist. */
export const depthFrag = `${HEAD}
out vec4 o; void main() { o = vec4(0.0); }`;
export const skyFrag = `${HEAD}
${SKY} out vec4 o; uniform sampler3D uNoise; uniform float uPuffs;
${NOISE}
// Dicke der Wolken an einem Ort ihrer Schicht
float puffs(vec3 q) {
  vec4 a = noise(q), b = noise(TURN * q * 2.3 + a.yzw * 0.35), c = noise(q * 6.1 + b.yzw * 0.5), d = noise(TURN * q * 14.0 + c.yzw * 0.5);
  return a.x * 0.62 + b.x * 0.36 + abs(c.x) * 0.20 + abs(d.x) * 0.13;
}
float lot(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
void main() {
  vec3 way = gaze(), c = sky(way, uDip);
  if (uDusk.y > 0.0) {
    vec3 q = way * 70.0, id = floor(q); float r = lot(id);
    if (r > 0.90) { vec3 off = q - id - 0.25 - 0.5 * vec3(lot(id + 7.0), lot(id + 13.0), lot(id + 29.0)); off -= way * dot(off, way); float b = (r - 0.90) * 10.0; c += vec3(0.85, 0.90, 1.0) * (0.25 + 0.75 * b * b) * smoothstep(1.0 + b, 0.3, length(off) * uFocal / 70.0) * uDusk.y * smoothstep(0.02, 0.2, dot(way, uZenith) + uDip); }
  }
  float up = dot(way, uZenith) + uDip;
  if (uPuffs > 0.0 && up > 0.0) {
    // Haufenwolken auf einer flachen Schicht über dem Land, zum Horizont hin dichter gedrängt. Sie hängen an der Himmelsrichtung und ziehen beim Verschieben ein wenig mit.
    vec3 east = normalize(vec3(uZenith.z, 0.0, -uZenith.x) + vec3(1e-5, 0.0, 0.0)), north = cross(uZenith, east), level = way - uZenith * dot(way, uZenith);
    vec2 at = vec2(dot(level, east), dot(level, north)) / (up + 0.10) * 1.15; vec3 q = vec3(at, 3.0) + uZenith * 5.0;
    float thick = puffs(q), body = smoothstep(0.10, 0.42, thick);
    if (body > 0.0) {
      vec2 sun = normalize(vec2(dot(uLight3, east), dot(uLight3, north))); float lit = clamp(0.62 + 1.1 * (thick - puffs(q + vec3(sun * 0.13, 0.0))) - 0.25 * smoothstep(0.35, 0.9, thick), 0.0, 1.0);
      vec3 tone = mix(vec3(0.70, 0.77, 0.83), vec3(0.99, 0.99, 0.97), lit); tone = mix(tone, mix(vec3(0.50, 0.38, 0.50), vec3(1.0, 0.74, 0.52), lit), uDusk.x); tone = mix(tone, mix(vec3(0.06, 0.09, 0.16), vec3(0.20, 0.26, 0.36), lit), uDusk.y);
      c = mix(c, tone, body * uPuffs * 0.88 * smoothstep(0.012, 0.10, up) * (1.0 - 0.45 * uDusk.y));
    }
  }
  o = vec4(c, 1.0);
}`;
/**
 * Gezeichnete Berge und Bäume. Zu jeder Nummer gehört ein fester Ort der Kugel, gleichmäßig verteilt und von Nord nach Süd gezählt.
 * Deshalb verdeckt ein südliches Zeichen immer die nördlichen hinter ihm, wie auf alten Karten.
 */
/** Plätze für Bäume und gezeichnete Zeichen: Reihen auf gleicher Breite, jede zweite um eine halbe Lücke versetzt */
export const PLACE = `// Es braucht nur die Reihen und Spalten im Blick und nicht den ganzen Breitenkreis
  int line = uFirst + gl_InstanceID / uAcross, place = gl_InstanceID % uAcross; float lat = 1.5707963 - (float(line) + 0.5) * uGlyphStep; if (lat < -1.5707963) return;
  int places = max(1, int(6.2831853 * cos(lat) / uGlyphStep)); if (place >= places) return;
  place += int(floor(uLon / 6.2831853 * float(places))) - min(uAcross, places) / 2; place = (place % places + places) % places;
  uint u = uint(line) * 32768u + uint(place); float placeLon = (float(place) + 0.5 * float(line & 1)) / float(places) * 6.2831853;`;
export const glyphVert = `${HEAD}
in vec3 position;
uniform samplerCube uHeight, uPlate, uLake, uPaint; uniform sampler3D uNoise;
uniform float uScale, uLon, uLat, uKx, uSea, uDetail, uCell, uGlyphStep, uPaintMix, uPaintKin, uPaintTint; uniform vec2 uRoll; uniform int uGlobe, uFirst, uAcross, uStyle; uniform vec2 uCenter, uSize;
out vec2 vUv; flat out vec4 vOwn; flat out float vLeaf; flat out int vKind; out float vShow; out vec2 vCard;
const float PI = 3.14159265;
${GROUND}
// Gut gemischte Zufallszahl. Bloßes Malnehmen ließe die Bäume in schrägen Reihen stehen.
float lot(uint u, uint k) { u = (u ^ 61u) * k; u = (u ^ (u >> 15)) * 2246822519u; u = (u ^ (u >> 13)) * 3266489917u; u ^= u >> 16; return float(u >> 8) / 16777216.0; }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUv = vec2(0.0); vOwn = vec4(0.0); vShow = 0.0; vLeaf = 0.0; vKind = 0; vCard = position.xy;
  // Im Atlas stehen nur die Zeichen der Landschaften, farbig. Berge zeigt dort schon die Schattierung, das Meer bleibt leer.
  bool plain = uStyle == 0;
  ${PLACE}
  gScale = uScale;
  float r2 = lot(u, 1597334677u), r3 = lot(u, 3812015801u);
  float lon = placeLon;
  // Etwas verschoben, sonst sieht man die Reihen
  lat += (r2 - 0.5) * uGlyphStep * 1.1; lon += (r3 - 0.5) * uGlyphStep * 1.1 / max(cos(lat), 0.2);
  if (abs(lat) > 1.5) return;
  vec3 d = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon)); vec2 at;
  if (uGlobe == 1) {
    vec3 C = vec3(cos(uLat) * sin(uLon), sin(uLat), cos(uLat) * cos(uLon)), E = vec3(cos(uLon), 0.0, -sin(uLon));
    if (dot(d, C) < 0.25) return;
    at = vec2(dot(d, E), dot(d, cross(C, E))); at = vec2(at.x * uRoll.x - at.y * uRoll.y, at.y * uRoll.x + at.x * uRoll.y);
    // Kein Zeichen darf über den Rand der Kugel ragen
    if (length(at) + uGlyphStep * 0.75 > 1.0) return;
  } else { float x = lon - uLon; at = vec2((x - 2.0 * PI * floor(x / (2.0 * PI) + 0.5)) * uKx, lat - uLat); }
  at = at * uScale + uCenter;
  float step_ = uGlyphStep * uScale;
  if (at.x < -step_ * 2.0 || at.y < -step_ * 2.0 || at.x > uSize.x + step_ * 2.0 || at.y > uSize.y + step_ * 2.0) return;
  vec3 e = normalize(vec3(d.z, 0.0, -d.x) + vec3(1e-6, 0.0, 0.0)), n = cross(d, e), w = warp(d);
  float h = texture(uHeight, w).r, above = h - uSea * 0.001;
  if (above < 0.01) {
    if (plain) return;
    // Auf hoher See: Wellen und ab und zu ein Schiff oder ein Ungeheuer. Vor Küsten und im Eis bleibt das Meer leer.
    uint v = u * 2246822519u; v = (v ^ (v >> 15)) * 3266489917u; v ^= v >> 13; float r4 = float(v >> 8) / 16777216.0; bool big = r4 < 0.0045;
    if (above > -0.25 || abs(lat) > 1.05 || (!big && r4 > 0.055)) return;
    for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; if (texture(uHeight, normalize(w + (cos(a) * e + sin(a) * n) * uGlyphStep * (big ? 3.2 : 1.6))).r * 1000.0 > uSea - 60.0) return; }
    vec2 cell = vec2(floor(r2 * 8.0), big ? 7.0 : 6.0); float px = step_ * (big ? 3.1 : 1.15); vShow = smoothstep(0.0, 0.2, uDetail) * (big ? 0.85 : 0.5);
    vLeaf = -1.0; vUv = (cell + vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5)) / vec2(${GLYPH_COLS}.0, ${GLYPH_ROWS}.0);
    gl_Position = vec4((at + position.xy * 0.5 * px) / uSize * 2.0 - 1.0, 0.0, 1.0);
    return;
  }
  float hi = h, lo = h; for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472, q = texture(uHeight, w + (cos(a) * e + sin(a) * n) * uCell * 1.1).r; hi = max(hi, q); lo = min(lo, max(q, uSea * 0.001)); }
  float rough = hi - lo; int kind = int(texture(uPlate, w).b * 255.0 + 0.5);
  float size = 1.0, row, col = floor(r2 * 8.0);
  vKind = kind;
  if (plain && above > 3.0) return;
  if (!plain && ((above > 1.3 && rough > 0.75 && h > mix(lo, hi, 0.35)) || kind == 13)) { row = 0.0; size = 1.05 + 0.75 * smoothstep(1.2, 4.2, above) + 0.45 * r2 * r2; if (r3 < 0.42) return; }
  else if (!plain && rough > 0.42 && above > 0.35) { row = 1.0; size = 0.95 + 0.4 * r2; if (r3 < 0.55) return; }
  else if (kind == 10) { row = 2.0; size = 1.1; }
  else if (kind == 9) row = r3 < 0.5 ? 2.0 : 3.0;
  else if (kind == 8) row = 3.0;
  else if (kind == 2) row = 4.0;
  else if (kind == 3 || kind == 7) { row = 3.0; if (r3 < 0.55) return; }
  else if (kind == 4) { row = 5.0; col = 5.0 + floor(r2 * 3.0); if (r3 < 0.80) return; }
  else if (kind == 5) { row = 5.0; col = floor(r2 * 3.0); if (plain) size = 1.35; if (r3 < (plain ? 0.62 : 0.72)) return; }
  else if (kind == 14) { row = 5.0; col = 3.0 + floor(r2 * 2.0); if (r3 < 0.4) return; }
  else if (plain && (kind == 6 || kind == 15 || kind == 11)) { row = 8.0; size = 0.8; if (r3 < (kind == 15 ? 0.62 : 0.74)) return; }
  else return;
  // Der Fuß steht frei von Küste, Fluss und See
  if (texture(uHeight, warp(normalize(d - n * uGlyphStep * 0.3))).r * 1000.0 < uSea + 4.0 || texture(uHeight, warp(normalize(d + e * uGlyphStep * 0.45))).r * 1000.0 < uSea || texture(uHeight, warp(normalize(d - e * uGlyphStep * 0.45))).r * 1000.0 < uSea) return;
  vec3 b = bend(d, wildness(d)); vec4 rv = texture(uRiver, d);
  if (row > 0.5 && uRiverKm > 0.0 && rv.a > 0.62 && rv.b * 3.0 > 0.9 - 0.75 * log2(max(uScale, 60.0) / 420.0)) return;
  if ((texture(uLake, b).r - 0.5) * ${(2 * LAKE_REACH).toFixed(1)} > -min(uGlyphStep * 2500.0, 30.0)) return;
  vOwn = texture(uPaint, w); if (uPaintKin > 0.0) vOwn.a = step(0.5, vOwn.a); vOwn.a *= uPaintMix * uPaintTint;
  // Wächst beim Hineinzoomen mit, bis die nächste, dichtere Verteilung übernimmt
  vLeaf = row == 2.0 || row == 4.0 ? 1.0 : row == 3.0 || (row > 4.5 && col > 2.5) ? 0.75 : 0.0;
  float px = step_ * size * (plain ? 1.1 : 1.25); vShow = smoothstep(0.0, 0.2, uDetail);
  // Aus der Nähe zeichnet der Boden selbst Kronen und Dünen
  if (plain) vShow *= 1.0 - smoothstep(2600.0, 5200.0, uScale);
  vUv = (vec2(col, row) + vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5)) / vec2(${GLYPH_COLS}.0, ${GLYPH_ROWS}.0);
  vec2 corner = at + vec2(position.x * 0.5, position.y * 0.5 + 0.40) * px;
  gl_Position = vec4(corner / uSize * 2.0 - 1.0, 0.0, 1.0);
}`;
export const glyphFrag = `${HEAD}
in vec2 vUv; flat in vec4 vOwn; flat in float vLeaf; flat in int vKind; in float vShow; in vec2 vCard; uniform sampler2D uSheet; uniform int uStyle; out vec4 o;
void main() {
  vec4 g = texture(uSheet, vUv); if (g.a < 0.02) discard;
  // Die Karte ist ein Dreieck, größer als das Zeichen: Daneben stünden Stücke der Nachbarn auf dem Bogen
  if (max(abs(vCard.x), abs(vCard.y)) > 1.0) discard;
  float ink_ = clamp(g.r / max(g.a, 0.05) * 1.15, 0.0, 1.0), dark_ = clamp(g.g / max(g.a, 0.05) * 1.7, 0.0, 1.0);
  if (uStyle == 0) {
    // Jede Landschaft hat neben der Form auch ihren eigenen Ton
    vec3 tone = vKind == 2 ? vec3(0.10, 0.44, 0.20) : vKind == 10 ? vec3(0.16, 0.34, 0.30) : vKind == 9 ? vec3(0.22, 0.43, 0.24) : vKind == 8 ? vec3(0.36, 0.56, 0.20)
      : vKind == 3 || vKind == 7 ? vec3(0.47, 0.52, 0.20) : vKind == 4 ? vec3(0.55, 0.47, 0.13) : vKind == 5 ? vec3(0.66, 0.43, 0.16) : vKind == 14 ? vec3(0.22, 0.40, 0.38)
      : vKind == 6 ? vec3(0.54, 0.45, 0.20) : vKind == 11 ? vec3(0.44, 0.42, 0.34) : vec3(0.34, 0.52, 0.18);
    vec3 fill = mix(tone, vec3(1.0), 0.16) * (1.0 - 0.28 * dark_);
    o = vec4(mix(fill, tone * 0.45, ink_), g.a * vShow * (vKind == 6 || vKind == 11 || vKind == 15 ? 0.6 : 0.88));
    return;
  }
  vec3 paper = uStyle == 1 ? vec3(0.925, 0.85, 0.68) : vec3(0.975, 0.972, 0.96), ink = uStyle == 1 ? vec3(0.25, 0.16, 0.09) : vec3(0.09);
  if (uStyle == 1) paper *= mix(vec3(1.0), vec3(0.80, 0.90, 0.68), max(vLeaf, 0.0));
  paper = mix(paper, paper * mix(vec3(1.0), vOwn.rgb, 0.62), vOwn.a);
  vec3 col = mix(paper, uStyle == 1 ? paper * vec3(0.80, 0.72, 0.62) : paper * 0.80, dark_);
  o = vec4(mix(col, ink, ink_ * 0.92), g.a * vShow);
}`;
export const copyFrag = `${HEAD}
uniform sampler2D uSkin; uniform vec2 uSize; out vec4 o; void main() { o = vec4(texture(uSkin, gl_FragCoord.xy / uSize).rgb, 1.0); }`;
