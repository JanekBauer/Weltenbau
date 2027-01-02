/** Bäume für das Relief. Jeder ist ein räumlicher Körper, den der Shader je Bildpunkt abtastet: Er hat Licht- und Schattenseite und sieht von oben anders aus als von der Seite. */
import { Coast } from '../core/coasts';
import { LAKE_REACH } from '../core/shown';
import { HERDS } from './beasts';
import { GROUND, HEAD, PLACE } from './shaders';

export const woodVert = `${HEAD}
#define RELIEF
in vec3 position;
uniform samplerCube uHeight, uPlate, uLake, uLight; uniform float uFields; uniform sampler3D uNoise;
uniform float uScale, uSea, uDetail, uCell, uLift, uFocal, uNear, uFar, uMesh, uGlyphStep, uDist, uReach, uTall; uniform int uFirst, uAcross, uGlades; uniform float uLon; uniform vec4 uGlade[${HERDS}];
uniform vec3 uFoot, uAhead, uEye, uLook, uRight, uUp, uSeason, uSun; uniform vec2 uView, uMid; uniform vec4 uFan;
out vec3 vAt; flat out vec3 vRay, vSunny; flat out vec4 vMood; flat out float vAir, vBare, vKind;
${GROUND}
float lot(uint u, uint k) { u = (u ^ 61u) * k; u = (u ^ (u >> 15)) * 2246822519u; u = (u ^ (u >> 13)) * 3266489917u; u ^= u >> 16; return float(u >> 8) / 16777216.0; }
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAt = vRay = vSunny = vec3(0.0); vMood = vec4(0.0); vAir = vBare = vKind = 0.0;
  ${PLACE}
  float r2 = lot(u, 1597334677u), r3 = lot(u, 3812015801u), lon = placeLon;
  lat += (r2 - 0.5) * 1.3 * uGlyphStep; lon += (r3 - 0.5) * 1.3 * uGlyphStep / max(cos(lat), 0.2);
  vec3 d = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon)), v = d - uEye; float far = length(v), z = dot(v, uLook);
  // Zu weit weg, hinter dem Auge oder neben dem Bild
  if (far > uReach || z < uNear || abs(dot(v, uRight)) * uFocal > (max(uMid.x, uView.x - uMid.x) + 40.0) * z) return;
  // Wo Tiere stehen, ist eine Lichtung
  for (int i = 0; i < uGlades; i++) { vec3 o = d - uGlade[i].xyz; if (dot(o, o) < uGlade[i].w * uGlade[i].w * (0.75 + 0.5 * r2)) return; }
  vec3 w = warp(d); vec4 air = texture(uHeight, w); float above = air.r * 1000.0 - uSea;
  // Mangroven stehen dort, wo das Land gerade eben über dem Wasser liegt
  bool mangrove = above > 1.0 && above < 45.0 && int(texture(uPlate, w).a * 255.0 + 0.5) == ${Coast.Mangroven};
  if (above < 12.0 && !mangrove) return;
  // Rund um die Städte sind die Wälder gerodet, dort liegen Felder. Auch auf Straßen steht kein Baum, sie liegen unverbogen auf der Karte.
  if (uFields > 0.0 && (texture(uLight, w).r > 0.15 + 0.12 * r2 || texture(uLight, d).g > 0.62)) return;
  int kind = int(texture(uPlate, w).b * 255.0 + 0.5); float r4 = lot(u, 2654435761u), row, share = 1.0, size = 1.0, warm = air.g * 10.0 - 0.006 * above;
  // In trockenem Land säumen Bäume die Flüsse, wie am Nil. Sie stehen neben dem gezeichneten Wasser, \`beside\` sagt in km, wie weit der Streifen reicht.
  bool gallery = false;
  if (uRiverKm > 0.0 && (kind == 4 || kind == 5 || kind == 6 || kind == 15)) {
    vec4 rv = texture(uRiver, d);
    if (rv.a > 0.02) {
      float big = rv.b * 3.0, beside = (1.0 - rv.a) * uRiverKm, water = max((0.4 + 0.75 * big) * 6371.0 / uScale, (0.9 + 0.75 * pow(10.0, 0.45 * big)) * 0.5);
      // Nur an Flüssen, die in diesem Maßstab auch zu sehen sind
      gallery = beside > water && beside < water + 6.0 + 2.5 * big && big - 0.9 + 0.75 * log2(max(uScale, 60.0) / 420.0) > 0.0;
    }
  }
  if (mangrove) { row = 2.0; size = 0.55; share = 0.9; }
  else if (gallery) { row = kind == 5 && warm > 15.0 ? 4.0 : 1.0; share = 0.8; size = 0.9; }
  else if (kind == 10) row = 0.0; else if (kind == 9) row = r4 < 0.5 ? 0.0 : 1.0; else if (kind == 8) row = 1.0;
  else if (kind == 2) { row = 2.0; size = 1.15; } else if (kind == 3) { row = r4 < 0.6 ? 1.0 : 3.0; share = 0.5; } else if (kind == 7) { row = 1.0; share = 0.35; size = 0.8; }
  else if (kind == 4) { row = 3.0; share = 0.16; } else if (kind == 14) { row = 0.0; share = 0.14; size = 0.7; } else if (kind == 15) { row = 1.0; share = 0.05; } else return;
  if (row > 2.5 && row < 3.5) size *= 0.8;
  // An Hängen und in der Höhe steht der Wald lichter und niedriger, sonst verschluckt er die Form der Berge
  vec3 ea = normalize(vec3(w.z, 0.0, -w.x)), no = cross(w, ea); float top = above, foot = above;
  for (int i = 0; i < 6; i++) { float a = float(i) * 1.0472, q = max(texture(uHeight, w + (cos(a) * ea + sin(a) * no) * uCell * 1.1).r * 1000.0 - uSea, 0.0); top = max(top, q); foot = min(foot, q); }
  float hilly = smoothstep(320.0, 1100.0, top - foot), high = smoothstep(1500.0, 2600.0, above);
  // Der Wald bleibt dicht und wird an Hängen nur etwas lichter und niedriger. Erst oberhalb der Baumgrenze lichtet er sich.
  share *= (1.0 - 0.3 * hilly) * (1.0 - 0.85 * high); size *= 1.0 - 0.15 * max(hilly, high);
  if (lot(u, 3266489917u) > share) return;
  float mean = air.g * 10.0 - 0.006 * above, half_ = clamp(d.y * 6.0, -1.0, 1.0), now = mean + air.a * 10.0 * half_ * uSeason.x * uSeason.z, warmest = mean + air.a * 10.0;
  if (warmest < 7.0) return;
  vec3 b = bend(d, wildness(d));
  if (uRiverKm > 0.0) { vec4 rv = texture(uRiver, d); if (!gallery && rv.a > 0.62 && rv.b > 0.15) return; if ((texture(uLake, b).r - 0.5) * ${(2 * LAKE_REACH).toFixed(1)} > -4.0) return; }
  // So fein wie das Gitter an dieser Stelle, sonst schwebt der Baum über dem Boden oder steckt darin
  float along = dot(d, uFoot), arc = acos(clamp(along, -1.0, 1.0)), ahead = arc * dot(normalize(d - along * uFoot), uAhead), g = ahead + uFan.x;
  gScale = uMesh / max(2.0 * min(uFan.w * length(vec2(ahead, uFan.x)), 1.5), (1.0 / (uFan.y + uFan.x) - 1.0 / (uFan.z + uFan.x)) * g * g);
  v = d * (1.0 + max(ground(d), uSea) * uLift) - uEye;
  // Auf Vulkanen wächst nur am Fuß etwas
  vec4 vent = coneAt(d); if (vent.w > 0.10 + 0.12 * r2) return;
  // Auf Naturwundern auch nicht. Nur die Riesenbäume überragen dort den Wald.
  vec4 scape = scapeAt(d); if (scape.z > 0.15 + 0.3 * r2) { if (int(uScapeHow[gScape].x + 0.5) != 8) return; size *= 1.0 + 0.9 * scape.z; }
  // Am Rand der Sichtweite und wo der Blick das Land nur streift, werden die Bäume kleiner und verschwinden
  float tall = uTall * 1.05 * size * (0.8 + 0.45 * r2) * smoothstep(uReach, uReach * 0.6, far) * smoothstep(0.03, 0.20, -dot(normalize(v), d));
  // Bäume von wenigen Bildpunkten flimmern in Bewegung nur
  tall *= smoothstep(3.5, 6.5, tall * uFocal / max(z, 1e-6)); if (tall <= 0.0) return;
  // Achsen des Baums: zwei am Boden, eine nach oben. In ihnen rechnet der Bildpunkt.
  vec3 ray = normalize(v), side = normalize(uRight - d * dot(uRight, d)), deep = cross(d, side), out_ = (uRight * position.x + uUp * position.y) * 0.66; mat3 tree = mat3(side, deep, d);
  vAt = out_ * tree + vec3(0.0, 0.0, 0.5); vRay = ray * tree; vKind = row;
  vec3 east = normalize(vec3(d.z, 0.0, -d.x)); vSunny = normalize(-0.55 * east + 0.6 * cross(d, east) + 0.75 * d) * tree;
  // Zum Auge hin versetzt, sonst verschluckt der Hang den Fuß
  v += (d * 0.5 + out_) * tall - ray * tall * 0.45;
  z = dot(v, uLook);
  // Herbstlaub, Schnee auf den Zweigen, Helligkeit
  float spring = half_ * uSeason.y; bool leafy = row > 0.5 && row < 1.5;
  vMood = vec4(leafy ? exp(-pow((now - 8.5) / 4.0, 2.0)) * max(0.0, -spring) * uSeason.z : 0.0, (1.0 - smoothstep(-4.0, 1.0, now + r4 * 2.0)) * uSeason.z, 0.86 + 0.28 * r4, r2);
  vBare = leafy ? smoothstep(9.0, 3.5, now) * uSeason.z : 0.0;
  vAir = (1.0 - exp(-max(far / uDist - 1.1, 0.0) * 0.5)) * 0.8;
  gl_Position = vec4((uMid.x * 2.0 / uView.x - 1.0) * z + uFocal * dot(v, uRight) * 2.0 / uView.x, (1.0 - uMid.y * 2.0 / uView.y) * z + uFocal * dot(v, uUp) * 2.0 / uView.y, (z * (uFar + uNear) - 2.0 * uFar * uNear) / (uFar - uNear), z);
}`;
export const woodFrag = `${HEAD}
in vec3 vAt; flat in vec3 vRay, vSunny; flat in vec4 vMood; flat in float vAir, vBare, vKind; uniform vec2 uDusk; uniform int uStyle; out vec4 o;
float ball(vec3 p, vec3 c, float wide, float high) { vec3 q = (p - c) / vec3(wide, wide, high); float l = length(q); return (l - 1.0) * min(wide, high) * mix(1.0, l, 0.3); }
// Abstand zur Krone. Der Baum ist eins hoch und steht bei null.
float crown(vec3 p) {
  float r = length(p.xy), turn = vMood.w * 6.2832;
  if (vKind < 0.5) return max(max((r - 0.27 * (1.02 - p.z) * (0.92 + 0.09 * sin(p.z * 29.0))) * 0.8, p.z - 1.0), 0.09 - p.z);
  vec3 a = vec3(cos(turn), sin(turn), 0.0), b = vec3(cos(turn + 2.3), sin(turn + 2.3), 0.0), n = sin(p * 23.0 + turn); float lump = 0.018 * (n.x + n.y + n.z), d;
  if (vKind < 1.5) d = min(ball(p, vec3(0.0, 0.0, 0.62), 0.29, 0.33), min(ball(p, a * 0.15 + vec3(0.0, 0.0, 0.50), 0.22, 0.21), ball(p, b * 0.14 + vec3(0.0, 0.0, 0.72), 0.20, 0.20)));
  else if (vKind < 2.5) d = min(ball(p, vec3(0.0, 0.0, 0.74), 0.36, 0.22), min(ball(p, a * 0.22 + vec3(0.0, 0.0, 0.62), 0.24, 0.15), ball(p, b * 0.20 + vec3(0.0, 0.0, 0.82), 0.22, 0.15)));
  else if (vKind > 3.5) {
    // Palme: ein Schopf aus sechs Wedeln, die nach außen hängen
    float r = length(p.xy), leaf = pow(abs(cos(atan(p.y, p.x + 1e-5) * 3.0 + turn)), 3.0);
    return max((r - 0.08 - 0.34 * leaf) * 0.4, (abs(p.z - 0.86 + 1.1 * r * r) - 0.045) * 0.6);
  }
  else d = min(ball(p, vec3(0.0, 0.0, 0.80), 0.38, 0.09), ball(p, a * 0.20 + vec3(0.0, 0.0, 0.70), 0.22, 0.07));
  return d + lump * (vKind > 2.5 ? 0.25 : 0.7);
}
float stem(vec3 p) { return max(length(p.xy) - 0.045 + 0.02 * p.z, p.z - (vKind > 3.5 ? 0.84 : 0.7)); }
void main() {
  vec3 p = vAt - vRay * 0.75, best = p; float t = 0.0, near = 9.0, d = 9.0, px = max(length(fwidth(vAt)) * 0.7, 1e-4);
  for (int i = 0; i < 9; i++) { d = min(crown(p), stem(p)); if (d < near) { near = d; best = p; } if (d < 0.004 || t > 1.6) break; t += d; p += vRay * d; }
  // Streift der Strahl nur vorbei, gilt die nächste Stelle
  p = best;
  float a = near < 0.004 ? 1.0 : 1.0 - smoothstep(-0.2 * px, 0.8 * px, near); if (a < 0.1 || p.z < -0.05) discard;
  bool wood = stem(p) < crown(p); float up = clamp(p.z, 0.0, 1.0); vec2 e = vec2(0.03, 0.0); float c0 = crown(p);
  vec3 n = wood ? normalize(vec3(p.xy, 0.01)) : normalize(vec3(crown(p + e.xyy), crown(p + e.yxy), crown(p + e.yyx)) - c0 + 1e-5);
  // Licht vom Himmel und von der Sonne, unten in der Krone ist es dunkler
  float light = (0.74 + 0.16 * n.z + 0.36 * max(dot(n, vSunny), 0.0)) * mix(0.74, 1.06, smoothstep(0.05, 0.85, up));
  vec3 c = wood ? vec3(0.50, 0.40, 0.30) : vKind < 0.5 ? vec3(0.24, 0.47, 0.35) : vKind < 1.5 ? vec3(0.43, 0.61, 0.30) : vKind < 2.5 ? vec3(0.24, 0.52, 0.28) : vKind < 3.5 ? vec3(0.45, 0.49, 0.25) : vec3(0.33, 0.55, 0.22);
  if (!wood) {
    c = mix(c, mix(vec3(0.80, 0.52, 0.17), vec3(0.74, 0.33, 0.15), vMood.w), vMood.x);
    c = mix(c, vec3(0.50, 0.43, 0.36), vBare * 0.85);
    c = mix(c, vec3(0.97, 0.99, 1.02), vMood.y * smoothstep(-0.25, 0.40, n.z) * 0.86); light = mix(light, 0.55 + 0.5 * light, vMood.y);
  }
  c *= light * vMood.z;
  // Aus dem All ist der Wald dunkler und satter
  if (uStyle == 3) c *= vec3(0.66, 0.80, 0.62);
  c *= mix(vec3(1.0), vec3(1.02, 0.80, 0.68), uDusk.x);
  c = mix(c, mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.55) * vec3(0.22, 0.30, 0.44), uDusk.y);
  o = vec4(mix(c, mix(mix(vec3(0.68, 0.79, 0.85), vec3(0.86, 0.64, 0.56), uDusk.x), vec3(0.10, 0.16, 0.26), uDusk.y), vAir), a);
}`;
