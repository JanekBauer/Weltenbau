/** Bäume für das Relief: bunte Vorlagen, die der Shader als aufrechte Karten ins Gelände stellt */
import { mulberry32 } from '../core/random';
import { GROUND, HEAD, LAKE_REACH } from './shaders';

/** Vorlagen je Reihe und Reihen des Bogens: Nadelbaum, Laubbaum, Urwaldriese, Schirmakazie */
const COLS = 4, ROWS = 4, CELL = 96;

export function woodSheet(): HTMLCanvasElement {
  const c = document.createElement('canvas'), g = c.getContext('2d')!, r = mulberry32(77);
  c.width = COLS * CELL; c.height = ROWS * CELL; g.lineCap = g.lineJoin = 'round';
  const trunk = (high: number, wide: number, color = '#5b4330') => { g.fillStyle = color; g.beginPath(); g.moveTo(-wide, 0); g.lineTo(-wide * 0.5, -high); g.lineTo(wide * 0.5, -high); g.lineTo(wide, 0); g.fill(); };
  /** Krone aus vielen Büscheln, unten dunkel und oben links hell */
  const leaves = (cx: number, cy: number, a: number, b: number, n: number, size: number, tone: [number, number, number]) => {
    const puffs = Array.from({ length: n }, () => { const t = r() * 2 * Math.PI, q = Math.sqrt(r()); return [cx + Math.cos(t) * q * a, cy + Math.sin(t) * q * b] as const; }).sort((p, q) => q[1] - p[1]);
    for (const [x, y] of puffs) { const light = 0.62 + 0.5 * ((cy + b - y) / (2 * b)) - 0.18 * ((x - cx) / a) + 0.08 * r(); g.fillStyle = `rgb(${tone.map((v) => Math.min(255, Math.round(v * light))).join(',')})`; g.beginPath(); g.arc(x, y, size * (0.75 + 0.5 * r()), 0, 7); g.fill(); }
  };
  for (let row = 0; row < ROWS; row++) for (let i = 0; i < COLS; i++) {
    g.save(); g.beginPath(); g.rect(i * CELL, row * CELL, CELL, CELL); g.clip(); g.translate((i + 0.5) * CELL, (row + 1) * CELL - 5);
    if (row === 0) {
      const high = 68 + 14 * r(), wide = 17 + 5 * r(); trunk(16, 3.5);
      for (let k = 0; k < 6; k++) { const y = -9 - (high * k) / 6.6, w = wide * (1 - k / 6.6) + 2, step = high / 4.2; for (const [s, color] of [[-1, ['#3a7355', '#43825c'][k % 2]], [1, ['#265544', '#2d614b'][k % 2]]] as const) { g.fillStyle = color; g.beginPath(); g.moveTo(0, y - step); g.lineTo(s * w, y + 2 * r()); g.lineTo(s * w * 0.5, y - 2.5); g.lineTo(0, y + 1); g.fill(); } }
    } else if (row === 1) { trunk(26, 4); leaves(0, -46, 23 + 4 * r(), 23, 95, 6.5, [104, 148, 72]); }
    else if (row === 2) { trunk(48, 4.5, '#6a5540'); leaves(0, -60, 30, 17, 110, 6.5, [58, 128, 66]); leaves(r() * 20 - 10, -40, 15, 9, 30, 5, [46, 106, 60]); }
    else { trunk(40, 3.2, '#6d5236'); g.strokeStyle = '#6d5236'; g.lineWidth = 2.6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -28); g.lineTo(s * 17, -48); g.stroke(); } leaves(0, -52, 33, 7, 70, 5, [140, 150, 70]); }
    g.restore();
  }
  return c;
}

export const woodVert = `${HEAD}
in vec3 position;
uniform samplerCube uHeight, uPlate, uRiver, uLake, uLight; uniform float uFields; uniform sampler3D uNoise;
uniform float uSea, uDetail, uCell, uLift, uFocal, uNear, uFar, uMesh, uGlyphStep, uRiverKm, uDist, uReach, uTall; uniform int uFirst, uAcross; uniform float uLon;
uniform vec3 uFoot, uAhead, uEye, uLook, uRight, uUp, uSeason; uniform vec2 uView, uMid; uniform vec4 uFan;
out vec2 vUv; out float vUp; flat out vec4 vMood; flat out float vAir, vBare;
${GROUND}
float lot(uint u, uint k) { u = (u ^ 61u) * k; u = (u ^ (u >> 15)) * 2246822519u; u = (u ^ (u >> 13)) * 3266489917u; u ^= u >> 16; return float(u >> 8) / 16777216.0; }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUv = vec2(0.0); vMood = vec4(0.0); vAir = vBare = 0.0; vUp = 0.0;
  // Die Plätze liegen in Reihen auf gleicher Breite. So braucht es nur die Reihen und Spalten im Blick und nicht den ganzen Breitenkreis.
  int line = uFirst + gl_InstanceID / uAcross, col = gl_InstanceID % uAcross; float lat = 1.5707963 - (float(line) + 0.5) * uGlyphStep; if (lat < -1.5707963) return;
  int places = max(1, int(6.2831853 * cos(lat) / uGlyphStep)); if (col >= places) return;
  col += int(floor(uLon / 6.2831853 * float(places))) - min(uAcross, places) / 2; col = (col % places + places) % places;
  uint u = uint(line) * 32768u + uint(col);
  float r2 = lot(u, 1597334677u), r3 = lot(u, 3812015801u), lon = (float(col) + 0.5 * float(line & 1)) / float(places) * 6.2831853;
  lat += (r2 - 0.5) * 1.3 * uGlyphStep; lon += (r3 - 0.5) * 1.3 * uGlyphStep / max(cos(lat), 0.2);
  vec3 d = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon)), v = d - uEye; float far = length(v), z = dot(v, uLook);
  // Zu weit weg, hinter dem Auge oder neben dem Bild
  if (far > uReach || z < uNear || abs(dot(v, uRight)) * uFocal > (max(uMid.x, uView.x - uMid.x) + 40.0) * z) return;
  vec3 w = warp(d); vec4 air = texture(uHeight, w); float above = air.r * 1000.0 - uSea;
  if (above < 12.0) return;
  // Rund um die Städte sind die Wälder gerodet, dort liegen Felder
  if (uFields > 0.0 && texture(uLight, w).r > 0.15 + 0.12 * r2) return;
  int kind = int(texture(uPlate, w).b * 255.0 + 0.5); float r4 = lot(u, 2654435761u), row, share = 1.0, size = 1.0;
  if (kind == 10) row = 0.0; else if (kind == 9) row = r4 < 0.5 ? 0.0 : 1.0; else if (kind == 8) row = 1.0;
  else if (kind == 2) { row = 2.0; size = 1.15; } else if (kind == 3) { row = r4 < 0.6 ? 1.0 : 3.0; share = 0.5; } else if (kind == 7) { row = 1.0; share = 0.35; size = 0.8; }
  else if (kind == 4) { row = 3.0; share = 0.16; } else if (kind == 14) { row = 0.0; share = 0.14; size = 0.7; } else if (kind == 15) { row = 1.0; share = 0.05; } else return;
  if (lot(u, 3266489917u) > share) return;
  float mean = air.g * 10.0 - 0.006 * above, half_ = clamp(d.y * 6.0, -1.0, 1.0), now = mean + air.a * 10.0 * half_ * uSeason.x * uSeason.z, warmest = mean + air.a * 10.0;
  if (warmest < 7.0) return;
  vec3 b = bend(d, wildness(d));
  if (uRiverKm > 0.0) { vec4 rv = texture(uRiver, b); if (rv.a > 0.62 && rv.b > 0.15) return; if ((texture(uLake, b).r - 0.5) * ${(2 * LAKE_REACH).toFixed(1)} > -4.0) return; }
  // So fein wie das Gitter an dieser Stelle, sonst schwebt der Baum über dem Boden oder steckt darin
  float along = dot(d, uFoot), arc = acos(clamp(along, -1.0, 1.0)), ahead = arc * dot(normalize(d - along * uFoot), uAhead), g = ahead + uFan.x;
  gScale = uMesh / max(2.0 * min(uFan.w * length(vec2(ahead, uFan.x)), 1.5), (1.0 / (uFan.y + uFan.x) - 1.0 / (uFan.z + uFan.x)) * g * g);
  v = d * (1.0 + max(ground(d), uSea) * uLift) - uEye;
  // Etwas zum Auge geneigt, sonst sähe man von oben nur Striche. Am Rand der Sichtweite werden die Bäume kleiner und verschwinden.
  float tall = uTall * 1.2 * size * (0.8 + 0.45 * r2) * smoothstep(uReach, uReach * 0.72, far); vec3 up = normalize(d + uUp * 0.7);
  v += (uRight * position.x * 0.5 + up * (position.y * 0.5 + 0.45)) * tall - normalize(v) * tall * 0.35;
  z = dot(v, uLook);
  vUv = (vec2(floor(r3 * ${COLS}.0), row) + vec2(position.x * 0.5 + 0.5, 0.5 - position.y * 0.5)) / vec2(${COLS}.0, ${ROWS}.0); vUp = position.y * 0.5 + 0.5;
  // Herbstlaub, Schnee auf den Zweigen, Helligkeit
  float spring = half_ * uSeason.y; bool leafy = row > 0.5 && row < 1.5;
  vMood = vec4(leafy ? exp(-pow((now - 8.5) / 4.0, 2.0)) * max(0.0, -spring) * uSeason.z : 0.0, (1.0 - smoothstep(-4.0, 1.0, now + r4 * 2.0)) * uSeason.z, 0.86 + 0.28 * r4, r2);
  vBare = leafy ? smoothstep(9.0, 3.5, now) * uSeason.z : 0.0;
  vAir = (1.0 - exp(-max(far / uDist - 1.1, 0.0) * 0.5)) * 0.8;
  gl_Position = vec4((uMid.x * 2.0 / uView.x - 1.0) * z + uFocal * dot(v, uRight) * 2.0 / uView.x, (1.0 - uMid.y * 2.0 / uView.y) * z + uFocal * dot(v, uUp) * 2.0 / uView.y, (z * (uFar + uNear) - 2.0 * uFar * uNear) / (uFar - uNear), z);
}`;
export const woodFrag = `${HEAD}
in vec2 vUv; in float vUp; flat in vec4 vMood; flat in float vAir, vBare; uniform sampler2D uWoods; uniform vec2 uDusk; uniform int uStyle; out vec4 o;
void main() {
  vec4 t = texture(uWoods, vUv); if (t.a < 0.25) discard;
  vec3 c = t.rgb / max(t.a, 0.01); float lum = dot(c, vec3(0.3, 0.55, 0.15));
  c = mix(c, mix(vec3(1.5, 0.95, 0.32), vec3(1.45, 0.62, 0.28), vMood.w) * lum, vMood.x * step(0.32, vUp)) * vMood.z;
  c = mix(c, vec3(0.95, 0.80, 0.64) * lum, vBare * step(0.32, vUp) * 0.85);
  c = mix(c, vec3(0.93, 0.96, 0.99) * (0.55 + 0.9 * lum), vMood.y * smoothstep(0.15, 0.5, vUp) * 0.85);
  // Aus dem All ist der Wald dunkler und satter
  if (uStyle == 3) c *= vec3(0.66, 0.80, 0.62);
  c *= mix(vec3(1.0), vec3(1.02, 0.80, 0.68), uDusk.x);
  c = mix(c, mix(vec3(lum), c, 0.55) * vec3(0.22, 0.30, 0.44), uDusk.y);
  o = vec4(mix(c, mix(mix(vec3(0.68, 0.79, 0.85), vec3(0.86, 0.64, 0.56), uDusk.x), vec3(0.10, 0.16, 0.26), uDusk.y), vAir), smoothstep(0.25, 0.75, t.a));
}`;
