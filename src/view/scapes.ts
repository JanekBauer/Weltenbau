/** Naturwunder als Teil des Geländes: Schlucht, Dünen, Tafelberge und so weiter. Der Shader formt Höhe und Farbe, nichts davon ist ein aufgesetztes Bild. */
import { RADIUS_KM } from '../core/sphere';
import { dot, type Vec3 } from '../core/vec';
import { WonderKind as K } from '../core/wonders';
import type { Camera } from './camera';
import { coneShow } from './cones';

/** `way`: Richtung am Boden, in die Wasser, Eis oder Hang laufen */
export interface Scape { kind: number; at: Vec3; way: Vec3; /** Feste Zahl von 0 bis 1 */ dice: number; /** Platz bis zum Meer, zum nächsten Vulkan oder Wunder in km */ room: number; /** Eigener Halbmesser in km statt dem der Art */ km?: number }
/** So viele Wunder kennt der Shader zugleich, die nächsten zur Bildmitte zuerst */
export const SCAPES = 10;
/** Halbmesser je Art in km, in der Reihenfolge von `WonderKind`. Weites Land wie Schlucht, Salzebene und Sandmeer hat echte Maße. Was in Wirklichkeit nur wenige Kilometer misst, ist gerade groß genug, um es aus der Nähe zu erkennen. */
const WIDE = [20, 45, 20, 20, 32, 50, 22, 60, 30, 28, 18, 22];
/** Höhe des höchsten Teils gegenüber einem Vulkan, danach richten sich Zeichen und Klickfläche */
export const SCAPE_HIGH = [0.6, 0.5, 0.08, 0.5, 0.8, 0.02, 0.7, 0.32, 0.12, 0.85, 0.5, 0.3];

/** Halbmesser in km und Höhe in m, dazu wie weit das Wunder schon eingeblendet ist */
export function scapeSize(v: Pick<Scape, 'kind' | 'room' | 'dice' | 'km'>, cam: Camera): { km: number; high: number; show: number } {
  const { high, show } = coneShow(cam), full = v.km ?? WIDE[v.kind] * (0.92 + 0.16 * v.dice), own = Math.min(full, Math.max(12, v.kind === K.Basaltsaeulen ? 1.6 * v.room : v.room));
  return { km: own, high: high * Math.min(1, full / 32) * Math.min(1, (1.15 * own) / full), show };
}
/** Zahlen für den Shader: Ort und Halbmesser, dann Art, Höhe, Würfel, Sichtbarkeit, dann die Richtung */
export function scapeData(list: Scape[], cam: Camera, mid: Vec3): { count: number; at: number[]; how: number[]; way: number[] } {
  const at = new Array<number>(SCAPES * 4).fill(0), how = new Array<number>(SCAPES * 4).fill(0), way = new Array<number>(SCAPES * 3).fill(0);
  if (coneShow(cam).show <= 0) return { count: 0, at, how, way };
  const seen = list.filter((v) => { const p = cam.toScreen(v.at), m = (2 * scapeSize(v, cam).km * cam.scale) / RADIUS_KM; return p && p[0] > -m && p[1] > -m && p[0] < cam.w + m && p[1] < cam.h + m; });
  const near = seen.sort((a, b) => dot(b.at, mid) - dot(a.at, mid)).slice(0, SCAPES);
  near.forEach((v, i) => {
    const s = scapeSize(v, cam);
    at.splice(i * 4, 4, ...v.at, s.km / RADIUS_KM); how.splice(i * 4, 4, v.kind, s.high, v.dice, s.show); way.splice(i * 3, 3, ...v.way);
  });
  return { count: near.length, at, how, way };
}

/**
 * Braucht `noise`, `uRiver` und `uRiverKm`. `gSpot` liegt im Wunder von −1 bis 1, y zeigt in Laufrichtung.
 * Höhen sind Anteile der Höhe eines Vulkans.
 */
export const SCAPE_CODE = `uniform vec4 uScape[${SCAPES}], uScapeHow[${SCAPES}]; uniform vec3 uScapeWay[${SCAPES}]; uniform int uScapes;
int gScape = -2; vec2 gSpot = vec2(0.0); float gBank = 1.0;
void findScape(vec3 d) {
  gScape = -1; float best = 1.0;
  for (int i = 0; i < uScapes; i++) { vec3 o = d - uScape[i].xyz; float q = dot(o, o) / (uScape[i].w * uScape[i].w); if (q < best) { best = q; gScape = i; } }
}
// Unregelmäßige Vielecke: Abstand zur nächsten Kante und eine feste Zahl je Vieleck
vec2 floes(vec2 p) {
  vec2 cell = floor(p), f = p - cell; float a = 9.0, b = 9.0, own = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), q = fract(sin(vec2(dot(cell + g, vec2(127.1, 311.7)), dot(cell + g, vec2(269.5, 183.3)))) * 43758.5453), r = g + 0.1 + 0.8 * q - f; float l = dot(r, r);
    if (l < a) { b = a; a = l; own = fract(q.x * 31.7 + q.y * 17.3); } else if (l < b) b = l;
  }
  return vec2(sqrt(b) - sqrt(a), own);
}
// Ein Tafelberg: Schutthang, senkrechte Wand, ebener Gipfel
float mesa(vec2 p, float r, float high) { float q = length(p); return high * max(0.30 * (1.0 - smoothstep(r, r * 1.55, q)), 1.0 - smoothstep(r * 0.93, r * 1.06, q)); }
float dune(vec2 p, vec4 n, out float lee) {
  float u = p.y * 4.2 + 0.9 * n.x + 0.5 * sin(p.x * 5.0 + 4.0 * n.y), f = fract(u); lee = smoothstep(0.70, 0.76, f);
  return (f < 0.72 ? f / 0.72 : (1.0 - f) / 0.28) * (0.45 + 0.55 * smoothstep(-0.5, 0.4, n.z));
}
// Lage der Knochen: Rückgrat, Rippen und Schädel eines Urtiers, 1 heißt Knochen
float bones(vec2 p, float soft) {
  float x = p.x, y = p.y - 0.10 * sin(x * 4.0), along = clamp((x + 0.62) / 1.3, 0.0, 1.0), b = (1.0 - smoothstep(0.0, soft, abs(y) - 0.030 * (1.0 - 0.75 * along))) * step(-0.50, x) * step(x, 0.70);
  if (x > -0.36 && x < 0.24) {
    float reach = 0.30 * sqrt(max(0.0, 1.0 - pow((x + 0.08) / 0.34, 2.0))), u = (x - 1.1 * y * y) / 0.085, off = abs(fract(u) - 0.5) * 0.085;
    b = max(b, (1.0 - smoothstep(0.0, soft, off - 0.013)) * (1.0 - smoothstep(reach - soft, reach, abs(y))));
  }
  vec2 s = (p - vec2(-0.60, 0.10 * sin(-2.4))) / vec2(0.15, 0.085); b = max(b, 1.0 - smoothstep(1.0 - soft * 6.0, 1.0, length(s) + 0.25 * s.x));
  return b;
}
// x: Höhe über dem Land, y: wie eben das Land darunter liegt, z: Anteil am Boden, w: Merkmal der Art für die Farbe
vec4 scapeAt(vec3 d) {
  if (uScapes == 0) return vec4(0.0);
  if (gScape == -2) findScape(d);
  if (gScape < 0) return vec4(0.0);
  vec4 c = uScape[gScape], how = uScapeHow[gScape]; vec3 o = d - c.xyz, way = uScapeWay[gScape]; vec2 p = vec2(dot(o, cross(way, c.xyz)), dot(o, way)) / c.w; gSpot = p;
  float q = length(p); if (q >= 1.0) return vec4(0.0);
  vec4 n = noise(vec3(p * 2.1, how.z * 37.0)), m = noise(vec3(p * 6.3 + 9.0, how.z * 53.0)); int kind = int(how.x + 0.5);
  float in_ = 1.0 - smoothstep(0.55, 0.96, q + 0.30 * n.w), h = 0.0, w = 0.0, flat_ = in_;
  if (kind == ${K.Gletscher}) p = gSpot = p * 1.3;
  if (kind == ${K.Wasserfall}) {
    float edge = -0.24 * exp(-p.x * p.x * 22.0) + 0.10 * n.x + 0.04 * m.x, y = p.y - edge, side = 1.0 - smoothstep(0.45, 0.92, abs(p.x) + 0.12 * n.y);
    w = y; h = 0.60 * smoothstep(-0.95, -0.25, p.y) * side * (1.0 - smoothstep(-0.03, 0.10, y)) + 0.10 * (1.0 - smoothstep(0.05, 0.30, y)) * side * step(0.0, y) * smoothstep(0.10, 0.25, abs(p.x)); h *= 1.0 + 0.10 * m.y;
  } else if (kind == ${K.Schlucht}) {
    gBank = uRiverKm > 0.0 ? (1.0 - texture(uRiver, d).a) * uRiverKm / (6371.0 * c.w) : abs(p.x);
    float t = smoothstep(0.02, 0.34, gBank + 0.05 * n.x + 0.035 * m.x) * 4.0, up = (floor(t) + smoothstep(0.35, 0.95, fract(t))) / 4.0;
    w = up; h = 0.34 * up * in_;
  } else if (kind == ${K.Geysire}) { h = 0.07 * in_ * (0.5 + 0.5 * m.x);
  } else if (kind == ${K.Hoehle}) {
    float r = length(p - vec2(0.10, 0.12)) + 0.05 * m.x + 0.06 * n.x, hill = in_ * (0.62 + 0.30 * n.x + 0.22 * abs(m.y));
    w = 1.0 - smoothstep(0.17, 0.25, r); h = 0.55 * hill * (1.0 - smoothstep(0.28, 0.16, r));
  } else if (kind == ${K.Tafelberg}) {
    vec2 a = p + 0.09 * n.xy + 0.04 * m.xy + 0.012 * noise(vec3(p * 19.0, 4.0)).xy; w = max(mesa(a - vec2(-0.26, 0.10), 0.30, 1.0), max(mesa(a - vec2(0.40, -0.26), 0.17, 0.80), mesa(a - vec2(0.36, 0.42), 0.12, 0.62))); h = 0.80 * w;
  } else if (kind == ${K.Salzebene}) { flat_ = 1.0 - smoothstep(0.75, 0.98, q + 0.10 * n.w);
  } else if (kind == ${K.Felsbogen}) {
    // Schmale Rippen aus Sandstein, dazwischen Gassen. In der Mitte überspannt ein Bogen eine Kluft.
    float row = p.y * 4.5 + 0.35 * n.x, k = floor(row + 0.5), off = abs(row - k), long_ = 0.62 - 0.10 * k * k + 0.2 * sin(k * 2.7 + how.z * 9.0);
    float fin = (1.0 - smoothstep(0.20, 0.32, off + 0.16 * m.x)) * (1.0 - smoothstep(long_ - 0.22, long_, abs(p.x + 0.12 * sin(k * 4.1)) + 0.5 * off)) * smoothstep(-0.60, -0.35, m.y + 0.30 * n.z) * step(abs(k), 2.5);
    float cleft = 1.0 - smoothstep(0.07, 0.11, abs(p.x - 0.05)), span_ = 1.0 - smoothstep(0.035, 0.05, abs(p.y + 0.35 * n.x / 4.5));
    fin *= k == 0.0 ? 1.0 - cleft * (1.0 - span_) : 1.0; w = fin; h = fin * (0.42 + 0.22 * n.y + (k == 0.0 ? 0.12 : 0.0));
  } else if (kind == ${K.Sandmeer}) { float lee; h = 0.30 * dune(p, noise(vec3(p * 1.6, how.z * 21.0)), lee) * in_; w = lee;
  } else if (kind == ${K.Riesenbaeume}) { flat_ = 0.0; vec2 f = floes(p * 12.0 + 0.5 * n.xy + how.z * 31.0); w = f.y; 
#ifndef RELIEF
    h = 0.10 * smoothstep(0.0, 0.42, f.x) * (0.55 + 0.45 * f.y) * in_;
#endif
  } else if (kind == ${K.Gletscher}) {
    float wall = 0.56 + 0.05 * n.x, side = exp(-pow((abs(p.x) - wall) / 0.17, 2.0)) * (1.0 - smoothstep(0.15, 0.85, p.y)) * smoothstep(-1.05, -0.75, p.y + 0.15 * n.z), back = exp(-pow((p.y + 0.66) / 0.15, 2.0)) * (1.0 - smoothstep(0.3, 0.75, abs(p.x))), rock = max(side, back) * (0.72 + 0.55 * abs(m.x) - 0.35 * abs(m.y));
    float half_ = mix(0.36, 0.17, smoothstep(-0.6, 0.0, p.y)) + 0.26 * smoothstep(0.15, 0.55, p.y), end_ = 0.68 - 0.9 * p.x * p.x, ice = (1.0 - smoothstep(half_ - 0.03, half_ + 0.03, abs(p.x) + 0.05 * n.y)) * (1.0 - smoothstep(end_ - 0.05, end_ + 0.02, p.y)) * step(-0.62, p.y);
    rock *= smoothstep(1.0, 0.8, q); w = ice; h = max(0.85 * rock * (1.0 - ice), ice * (0.12 + 0.16 * (0.7 - p.y)));
  } else if (kind == ${K.Basaltsaeulen}) {
    vec2 f = floes(p * 11.0 + how.z * 17.0); float slope_ = 0.55 - 0.42 * p.y + 0.30 * n.x, step_ = floor((slope_ + 0.22 * f.y) * 7.0) / 7.0;
    w = f.y; h = 0.50 * clamp(step_, 0.0, 1.0) * in_ * (0.90 + 0.10 * smoothstep(0.02, 0.10, f.x));
  } else {
    float b = bones(p, 0.03), rim = smoothstep(0.42, 0.70, length(p * vec2(0.8, 1.25)) + 0.10 * n.x), t = (0.45 + 0.4 * n.y + 0.5 * abs(m.x)) * 3.0;
    w = b; h = 0.30 * rim * in_ * (floor(t) + smoothstep(0.5, 1.0, fract(t))) / 3.0 + 0.035 * b;
  }
  return vec4(h * how.y, flat_ * how.w, in_ * how.w, w);
}
// Weg zum Ufer einer Salzebene in km, innen über 0. Ein weites Becken mit Buchten, Zungen und Inseln statt eines Kreises.
float saltAt(vec3 d) {
  if (gScape < 0 || int(uScapeHow[gScape].x + 0.5) != ${K.Salzebene}) return -99.0;
  vec2 p = gSpot; float z = uScapeHow[gScape].z * 71.0; vec4 n = noise(vec3(p * 1.5, z)), m = noise(vec3(p * 4.1, z + 9.0));
  p += 0.22 * n.yz; float turn = z, q = length(vec2(p.x * cos(turn) + p.y * sin(turn), 1.45 * (p.y * cos(turn) - p.x * sin(turn))));
  return (0.70 - q + 0.42 * n.x + 0.16 * m.x - 2.5 * smoothstep(0.80, 1.0, length(gSpot))) * uScape[gScape].w * 6371.0;
}
// Farbe und Anteil. h: Höhe als Anteil der Höhe eines Vulkans, light: Schräglicht, wet: Feuchte der Luft
vec4 scapeTint(vec3 d, vec4 s, float light, float wet) {
  int kind = int(uScapeHow[gScape].x + 0.5); vec2 p = gSpot; float dice_ = uScapeHow[gScape].z, q = length(p), h = s.x / max(uScapeHow[gScape].y, 1.0), w = s.w, soft = clamp(1.6 / (gScale * uScape[gScape].w), 0.004, 0.08);
  vec4 n = noise(vec3(p * 4.0, dice_ * 61.0)), m = noise(vec3(p * 17.0, dice_ * 43.0)); vec3 col = vec3(0.5); float a = s.z;
  if (kind == ${K.Wasserfall}) {
    vec3 rock = vec3(0.50, 0.48, 0.44) * (1.0 + 0.22 * noise(vec3(p.x * 34.0, p.y * 5.0, dice_)).x); float wall = smoothstep(-0.07, -0.02, w) * (1.0 - smoothstep(0.12, 0.24, w + 0.05 * m.x)) * (1.0 - smoothstep(0.55, 0.85, abs(p.x)));
    col = rock * light; a = wall * uScapeHow[gScape].w;
    float pool = 1.0 - smoothstep(0.85, 1.0, length((p - vec2(0.0, -0.02)) / vec2(0.19, 0.15)) + 0.10 * n.x), fall = (1.0 - smoothstep(0.075, 0.075 + soft * 1.5, abs(p.x) + 0.012 * m.x)) * smoothstep(-0.06, -0.02, w) * (1.0 - smoothstep(0.11, 0.16, w));
    col = mix(col, vec3(0.24, 0.50, 0.62), pool * step(0.05, w)); a = max(a, pool * step(0.05, w) * uScapeHow[gScape].w);
    float foam = (1.0 - smoothstep(0.03, 0.12, length((p - vec2(0.0, -0.12)) * vec2(0.8, 1.0)) + 0.04 * m.y)) * step(0.05, w), white = max(fall, foam * 0.9);
    col = mix(col, vec3(0.93, 0.97, 0.99) * (0.92 + 0.10 * noise(vec3(p.x * 60.0, p.y * 9.0, 3.0)).x), white); a = max(a, white * uScapeHow[gScape].w);
  } else if (kind == ${K.Schlucht}) {
    float band = 0.5 + 0.5 * sin(w * 15.0 + 1.2 * n.x); col = mix(vec3(0.60, 0.40, 0.29), vec3(0.79, 0.62, 0.47), band) * (1.0 + 0.08 * m.x); col = mix(col, vec3(0.80, 0.63, 0.45), smoothstep(0.9, 1.0, w));
    col *= light * (0.72 + 0.28 * smoothstep(0.0, 0.5, w)); a *= mix(0.92, 0.0, smoothstep(0.80, 1.0, w) * smoothstep(0.30, 0.50, gBank + 0.10 * n.y));
  } else if (kind == ${K.Geysire}) {
    col = mix(vec3(0.88, 0.85, 0.78), vec3(0.78, 0.68, 0.52), smoothstep(0.0, 0.5, n.x)) * (1.0 + 0.06 * m.x) * light; a *= 0.92 * (1.0 - smoothstep(0.35, 0.75, q + 0.35 * n.y));
    for (int i = 0; i < 5; i++) {
      float t = float(i) * 2.4 + dice_ * 6.28, r = i == 0 ? 0.20 : 0.06 + 0.035 * float(i % 3); vec2 to = p - (i == 0 ? vec2(-0.08, 0.04) : vec2(cos(t), sin(t)) * (0.34 + 0.05 * float(i)));
      float u = length(to) / r + 0.10 * noise(vec3(normalize(to + 1e-5) * 4.0, float(i))).x; if (u > 1.5) continue;
      vec3 pool = mix(vec3(0.05, 0.33, 0.52), vec3(0.20, 0.66, 0.66), smoothstep(0.30, 0.72, u)); pool = mix(pool, vec3(0.90, 0.79, 0.32), smoothstep(0.74, 0.90, u)); pool = mix(pool, vec3(0.80, 0.42, 0.18), smoothstep(0.92, 1.08, u));
      float on = 1.0 - smoothstep(1.12, 1.45, u); col = mix(col, pool, on); a = max(a, on * uScapeHow[gScape].w);
    }
  } else if (kind == ${K.Hoehle}) {
    vec3 lime = vec3(0.79, 0.77, 0.69) * (1.0 + 0.10 * m.x); float bare = smoothstep(0.05, 0.35, abs(m.y) + 0.5 * n.x);
    col = mix(mix(vec3(0.45, 0.57, 0.33), vec3(0.70, 0.66, 0.48), smoothstep(0.4, 0.1, wet)), lime, 0.75 * bare) * light; float r = length(p - vec2(0.10, 0.12)) + 0.05 * noise(vec3(p * 6.3 + 9.0, dice_ * 53.0)).x + 0.06 * noise(vec3(p * 2.1, dice_ * 37.0)).x;
    col = mix(col, lime * light, smoothstep(0.34, 0.27, r)); col = mix(col, vec3(0.13, 0.12, 0.15), smoothstep(0.235, 0.19, r)); col = mix(col, vec3(0.10, 0.34, 0.42), smoothstep(0.13, 0.10, r)); a *= 0.9;
  } else if (kind == ${K.Tafelberg}) {
    float k = w, band = 0.5 + 0.5 * sin(k * 34.0 + 1.5 * n.x); vec3 wall = mix(vec3(0.61, 0.42, 0.30), vec3(0.78, 0.60, 0.44), band) * (1.0 + 0.16 * noise(vec3(p * 38.0, 2.0)).x), top = mix(vec3(0.80, 0.68, 0.48), vec3(0.55, 0.66, 0.38), smoothstep(0.12, 0.40, wet)) * (1.0 + 0.10 * m.x);
    float up = 0.0; for (int i = 0; i < 3; i++) { float e = i == 0 ? 1.0 : i == 1 ? 0.80 : 0.62; up = max(up, 1.0 - smoothstep(0.004, 0.02, abs(k - e))); }
    col = mix(wall, top, up) * light; a = smoothstep(0.02, 0.22, k) * (1.0 - 0.30 * up) * uScapeHow[gScape].w;
  } else if (kind == ${K.Salzebene}) { a = 0.0; // Die Farbe malt die Salzpfanne selbst, hier wird nur der Boden eben
  } else if (kind == ${K.Felsbogen}) {
    vec3 sand = vec3(0.80, 0.60, 0.42) * (1.0 + 0.06 * m.x), rock = mix(vec3(0.64, 0.40, 0.28), vec3(0.79, 0.55, 0.40), 0.5 + 0.5 * sin(h * 40.0 + n.x * 3.0));
    col = mix(sand, rock, smoothstep(0.1, 0.5, w)) * light; a *= mix(0.40, 1.0, smoothstep(0.05, 0.3, w));
  } else if (kind == ${K.Sandmeer}) {
    float rip = noise(vec3(p.x * 9.0, p.y * 70.0 + 6.0 * n.x, 1.0)).x; col = mix(vec3(0.91, 0.76, 0.48), vec3(0.78, 0.58, 0.34), 0.55 * w) * (1.0 + 0.05 * rip * smoothstep(0.03, 0.01, soft)) * light; a *= 0.95;
  } else if (kind == ${K.Riesenbaeume}) {
#ifdef RELIEF
    col = vec3(0.20, 0.32, 0.18) * light; a *= 0.75 * smoothstep(-0.4, 0.2, n.x + 0.2);
#else
    vec2 f = floes(p * 12.0 + 0.5 * n.xy + dice_ * 31.0); col = mix(vec3(0.14, 0.29, 0.17), mix(vec3(0.19, 0.38, 0.22), vec3(0.28, 0.47, 0.25), f.y), smoothstep(0.0, 0.55, f.x)) * (1.0 + 0.16 * m.x) * (0.35 + 0.65 * light); a *= 0.9;
#endif
  } else if (kind == ${K.Gletscher}) {
    float crack = 1.0 - smoothstep(0.02, 0.10, abs(fract(p.y * 9.0 + 3.0 * p.x * p.x + 0.5 * n.x) - 0.5)), stripe = 1.0 - smoothstep(0.012, 0.03, abs(p.x + 0.05 * sin(p.y * 5.0 + dice_ * 9.0)));
    vec3 ice = mix(vec3(0.87, 0.93, 0.96), vec3(0.55, 0.77, 0.87), 0.60 * crack * smoothstep(0.05, 0.02, soft) + 0.22 * smoothstep(0.1, 0.6, p.y)); ice = mix(ice, vec3(0.50, 0.50, 0.50), 0.55 * stripe * smoothstep(-0.55, -0.3, p.y));
    vec3 rock = vec3(0.50, 0.50, 0.51) * (1.0 + 0.2 * m.x); rock = mix(rock, vec3(0.95, 0.97, 0.98), smoothstep(0.50, 0.68, h + 0.16 * m.y));
    col = mix(rock * light, ice * (0.45 + 0.55 * light), smoothstep(0.3, 0.7, w)); a = max(smoothstep(0.06, 0.25, h), smoothstep(0.3, 0.7, w)) * uScapeHow[gScape].w;
  } else if (kind == ${K.Basaltsaeulen}) {
    vec2 f = floes(p * 11.0 + dice_ * 17.0); col = mix(vec3(0.33, 0.35, 0.39), vec3(0.52, 0.54, 0.57), f.y) * light * mix(0.62, 1.0, smoothstep(0.02, 0.02 + max(0.07, 12.0 * soft), f.x)); a *= 0.95;
  } else {
    float band = 0.5 + 0.5 * sin(h * 95.0 + 2.0 * n.x); vec3 clay = mix(vec3(0.71, 0.56, 0.42), vec3(0.87, 0.77, 0.61), band) * (1.0 + 0.07 * m.x);
    float b = bones(p, max(0.02, 1.2 * soft)); col = mix(clay * mix(1.0, 0.80, bones(p - vec2(0.012, 0.016), 0.05)), vec3(0.97, 0.94, 0.86), b) * light; a *= 0.94;
  }
  return vec4(col, clamp(a, 0.0, 1.0));
}`;
