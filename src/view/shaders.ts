/** Alle Farben der Karte: Höhenstufen eines physischen Schulatlas. Höhe in Metern über dem Meer, Farbe als RGB 0 bis 255. */
export const TINTS: [number, string][] = [
  [-7500, '#1f4a77'], [-6000, '#2f6a99'], [-5000, '#4a8ab2'], [-4000, '#69a5c5'], [-2500, '#8abdd4'], [-1000, '#9bc8db'], [-200, '#b7dae5'],
  [0, '#8dba84'], [150, '#a9c686'], [400, '#c9d08e'], [800, '#dcc987'], [1400, '#d2ac6e'], [2200, '#bd8955'], [3200, '#a26b47'], [4500, '#87533c'],
];

const HEAD = `precision highp float; precision highp int; precision highp sampler2D; precision highp samplerCube; precision highp sampler3D;`;

/** Zeichnet das Kugelnetz auf eine Würfelseite. `position` enthält die drei Zellnummern des Dreiecks. */
export const cubeVert = `${HEAD}
in vec3 position;
uniform sampler2D uPos; uniform sampler2D uData; uniform int uFace;
out float vH; flat out vec3 vPlate; out vec3 vBary;
const int W = 512;
vec4 cell(sampler2D t, float i) { int k = int(i + 0.5); return texelFetch(t, ivec2(k % W, k / W), 0); }
void main() {
  int corner = gl_VertexID % 3;
  vec4 d = cell(uData, position[corner]);
  vec3 p = cell(uPos, position[corner]).xyz;
  vH = d.x;
  vPlate = vec3(cell(uData, position.x).y, cell(uData, position.y).y, cell(uData, position.z).y);
  vBary = vec3(corner == 0, corner == 1, corner == 2);
  vec3 q = uFace == 0 ? vec3(-p.z, -p.y, p.x) : uFace == 1 ? vec3(p.z, -p.y, -p.x)
         : uFace == 2 ? vec3(p.x, p.z, p.y) : uFace == 3 ? vec3(p.x, -p.z, -p.y)
         : uFace == 4 ? vec3(p.x, -p.y, p.z) : vec3(-p.x, -p.y, -p.z);
  gl_Position = vec4(q.xy, 0.0, q.z);
}`;
/** Höhe in km, zwischen den Zellmitten verlaufend */
export const heightFrag = `${HEAD}
in float vH; flat in vec3 vPlate; in vec3 vBary; out vec4 o;
void main() { o = vec4(vH / 1000.0, 0.0, 0.0, 1.0); }`;
/** Plattennummer der nächsten Zelle */
export const plateFrag = `${HEAD}
in float vH; flat in vec3 vPlate; in vec3 vBary; out vec4 o;
void main() {
  float p = vBary.x > vBary.y ? (vBary.x > vBary.z ? vPlate.x : vPlate.z) : (vBary.y > vBary.z ? vPlate.y : vPlate.z);
  o = vec4(p / 255.0, 0.0, 0.0, 1.0);
}`;

export const screenVert = `${HEAD}
in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const screenFrag = `${HEAD}
uniform vec2 uCenter; uniform float uScale, uLon, uLat, uKx, uSea, uDetail, uCell, uPlateMix, uSel; uniform int uGlobe;
uniform samplerCube uHeight, uPlate; uniform sampler3D uNoise; uniform sampler2D uPlateCol;
uniform vec3 uTint[${TINTS.length}]; uniform float uStep[${TINTS.length}];
uniform vec3 uSpace;
out vec4 o;
const float PI = 3.14159265;

vec4 noise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return texture(uNoise, (i + f + 0.5) / 64.0) * 2.0 - 1.0; }
// Dreht jede Stufe des Rauschens, sonst wird dessen Würfelraster als Karomuster sichtbar
const mat3 TURN = mat3(0.00, 0.80, 0.60, -0.80, 0.36, -0.48, -0.60, -0.48, 0.64);
vec3 warp(vec3 d) {
  float k = 0.9 / uCell;
  vec3 q = TURN * d, n = noise(q * k).yzw * 0.55 + noise(TURN * q * k * 2.3 + 7.0).yzw * 0.28;
  // Mal glatte Strandküste, mal zerklüftete Fjorde, wie auf der Erde je nach Gegend verschieden
  float wild = 0.45 + 1.1 * smoothstep(-0.25, 0.45, noise(TURN * d * 2.3 + 3.0).x);
  return d + n * uCell * uDetail * wild;
}
// Kleinteiliges Gelände, feiner werdend beim Hineinzoomen. Es ist nur gezeichnet und steht in keiner Zelle.
float ground(vec3 d) {
  float h = texture(uHeight, warp(d)).r * 1000.0;
  if (uDetail < 0.01) return h;
  float above = h - uSea, rough = above > 0.0 ? 70.0 + 0.42 * above : 90.0 + min(-above, 3000.0) * 0.05;
  float f = 0.7 / uCell, a = 0.5, s = 0.0, limit = uScale / 5.0;
  vec3 q = TURN * d;
  for (int i = 0; i < 9; i++) {
    float fade = 1.0 - smoothstep(limit * 0.5, limit, f);
    if (fade <= 0.0) break;
    vec4 v = noise(q * f + float(i) * 3.7);
    s += a * fade * mix(v.x, 1.0 - 2.6 * abs(v.x), smoothstep(200.0, 1800.0, above));
    // Jede Stufe verbiegt die nächste etwas, das ergibt gewundene Kämme statt runder Beulen
    q = TURN * (q + v.yzw * 0.22 / f);
    a *= 0.54; f *= 1.93;
  }
  return h + rough * s * uDetail;
}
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
void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uScale;
  vec3 C = vec3(cos(uLat) * sin(uLon), sin(uLat), cos(uLat) * cos(uLon)), E = vec3(cos(uLon), 0.0, -sin(uLon)), N = cross(C, E), d;
  float edge = 1.0, px = 1.0 / uScale, glow = 0.0, z = 1.0;
  if (uGlobe == 1) {
    float r = length(p);
    edge = clamp((1.0 - r) * uScale + 0.5, 0.0, 1.0);
    glow = exp(-max(0.0, r - 1.0) * 26.0) * 0.5;
    if (edge <= 0.0) { o = vec4(uSpace + vec3(0.36, 0.52, 0.58) * glow, 1.0); return; }
    z = sqrt(max(0.0, 1.0 - min(1.0, r * r)));
    d = normalize(p.x * E + p.y * N + z * C);
    px /= max(z, 0.12);
  } else {
    float lat = uLat + p.y, lon = uLon + p.x / uKx;
    edge = clamp((PI * 0.5 - abs(lat)) * uScale + 0.5, 0.0, 1.0);
    if (edge <= 0.0) { o = vec4(uSpace, 1.0); return; }
    d = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon));
  }
  vec3 e = normalize(vec3(d.z, 0.0, -d.x) + vec3(1e-6, 0.0, 0.0)), n = cross(d, e);
  float eps = px * 1.3, h = ground(d);
  float hx = ground(normalize(d + e * eps)), hy = ground(normalize(d + n * eps));
  float above = h - uSea;
  float perPx = max(length(vec2(hx - h, hy - h)) / 1.3, 1.0);
  vec3 col = tint(above, perPx);
  // Schräglicht von Nordwesten; aus der Ferne überhöht, damit Gebirge lesbar bleiben
  float boost = 22.0 * pow(uScale / 300.0, -0.55);
  vec2 slope = vec2(hx - h, hy - h) / (eps * 6371000.0) * boost * (above > 0.0 ? 1.0 : 0.4);
  float shade = dot(normalize(vec3(-slope, 1.0)), normalize(vec3(-0.55, 0.6, 0.9))) / 0.7415;
  col *= clamp(0.35 + 0.65 * shade, 0.45, 1.25);
  float lat = asin(clamp(d.y, -1.0, 1.0)), snow = mix(5000.0, 900.0, smoothstep(0.3, 1.25, abs(lat)));
  col = mix(col, vec3(0.97, 0.985, 0.99) * clamp(0.55 + 0.45 * shade, 0.6, 1.05), smoothstep(snow, snow * 1.25 + 200.0, above));
  // Küstenlinie
  float line = 1.0 - smoothstep(0.5, 1.5, abs(above) / perPx);
  col = mix(col, vec3(0.16, 0.36, 0.45), line * 0.75);
  if (uPlateMix > 0.0) {
    vec3 w = warp(d);
    float id = floor(texture(uPlate, w).r * 255.0 + 0.5), border = 0.0;
    for (int i = 0; i < 4; i++) {
      vec3 o2 = (i == 0 ? e : i == 1 ? -e : i == 2 ? n : -n) * px * 1.4;
      if (abs(floor(texture(uPlate, w + o2).r * 255.0 + 0.5) - id) > 0.5) border += 0.5;
    }
    vec3 pc = texelFetch(uPlateCol, ivec2(int(id), 0), 0).rgb;
    float strong = id == uSel ? 0.6 : 0.34;
    col = mix(col, pc, strong * uPlateMix);
    col = mix(col, vec3(0.64, 0.10, 0.36), min(1.0, border) * uPlateMix);
  }
  if (uGlobe == 1) { col *= 0.62 + 0.38 * pow(z, 0.45); col = mix(uSpace + vec3(0.36, 0.52, 0.58) * 0.5, col, edge); }
  else col = mix(uSpace, col, edge);
  o = vec4(col, 1.0);
}`;
