/** Tiere für das Relief. Jedes ist ein räumlicher Körper, den der Shader je Bildpunkt abtastet, so wie die Bäume in `woods.ts`. Wo welche stehen, sagt `ui/herds.ts`. */
import { RADIUS_KM } from '../core/sphere';
import { add, dot, eastNorth, norm, scale, type Vec3 } from '../core/vec';
import { mulberry32 } from '../core/random';
import type { Camera } from './camera';
import { GROUND, HEAD } from './shaders';

/** Körperbau. Viele Arten teilen sich einen und unterscheiden sich in Farbe und Muster. */
export const Build = { Hirsch: 0, Rind: 1, Pferd: 2, Elefant: 3, Giraffe: 4, Kamel: 5, Kaenguru: 6, Laufvogel: 7, Baer: 8, Katze: 9, Pinguin: 10, Robbe: 11, Nashorn: 12, Echse: 13, Schildkroete: 14, Wal: 15, Vogel: 16 } as const;
/**
 * Je Körperbau: Höhe in km, Zahl der Tiere, Abstand in km. In echter Größe wären sie unsichtbar. Sie richten sich deshalb nach den gezeichneten Bäumen (15 km)
 * und untereinander grob nach der Wirklichkeit.
 */
const SHOWN: [high: number, count: number, apart: number][] = [[13, 7, 15], [12, 9, 16], [12, 8, 16], [16, 6, 21], [21, 5, 17], [16, 6, 18], [13, 7, 14], [13, 7, 13], [11, 3, 20], [9, 4, 17], [10, 12, 9], [7, 7, 12], [11, 4, 21], [7, 4, 20], [7, 5, 15], [9, 3, 30], [9, 9, 11]];
/** Muster im Fell */
export const Coat = { Glatt: 0, Streifen: 1, Flecken: 2 } as const;
export interface Herd { at: Vec3; build: number; name: string; /** Farbe als 0xRRGGBB */ color: number; coat: number; /** Feste Zahl von 0 bis 1 */ dice: number; cell: number }
/** So viele Herden und Tiere zeichnet ein Bild höchstens, die nächsten zur Bildmitte zuerst */
export const HERDS = 24, BEASTS_MAX = 256;
/** Ab diesem Maßstab sind Tiere groß genug, um sie zu erkennen */
export const HERD_SCALE = 2400;
/** Halbmesser einer Herde in km, in Wäldern steht dort eine Lichtung */
export const herdWide = (h: Herd) => SHOWN[h.build][2] * Math.sqrt(SHOWN[h.build][1]) * 0.62;
export const herdHigh = (h: Herd) => SHOWN[h.build][0];
/** Höhe über dem Boden in km, nur Vogelschwärme fliegen */
const AIR = 22;

/** Die Herden im Blick */
export function herdsIn(list: Herd[], cam: Camera, mid: Vec3): Herd[] {
  if (cam.mode !== 'relief' || cam.scale < HERD_SCALE) return [];
  const seen = list.filter((v) => { if (dot(v.at, mid) < 0.9) return false; const p = cam.toScreen(v.at), m = (2 * herdWide(v) * cam.scale) / RADIUS_KM + 30; return p && p[0] > -m && p[1] > -m && p[0] < cam.w + m && p[1] < cam.h + m; });
  return seen.length > HERDS ? seen.sort((a, b) => dot(b.at, mid) - dot(a.at, mid)).slice(0, HERDS) : seen;
}
/** Drei Texel je Tier: Ort und Würfel, dann Blickrichtung und Körperbau, dann Farbe, Muster, Höhe und Flughöhe. Gibt die Zahl der Tiere zurück. */
export function herdData(herds: Herd[], out: Float32Array): number {
  let n = 0;
  for (const h of herds) {
    const r = mulberry32(Math.floor(h.dice * 1e9)), [high, count, apart] = SHOWN[h.build], [e, no] = eastNorth(h.at), turn = r() * 6.2832, bird = h.build === Build.Vogel, many = bird ? count : Math.max(2, Math.round(count * (0.75 + 0.5 * r())));
    const on = (x: number, y: number) => norm(add(h.at, add(scale(e, x / RADIUS_KM), scale(no, y / RADIUS_KM))));
    for (let i = 0; i < many && n < BEASTS_MAX; i++, n++) {
      // Vögel fliegen im Keil, alle anderen stehen locker beieinander, wie die Kerne einer Sonnenblume
      const wing = (i % 2 ? 1 : -1) * Math.ceil(i / 2), a = i * 2.39996 + turn, far = apart * Math.sqrt(i + 0.35) * (0.5 + 0.16 * r());
      const x = bird ? -Math.abs(wing) * apart * 0.75 : far * Math.cos(a), y = bird ? wing * apart * 0.8 : far * Math.sin(a), c = Math.cos(turn), s = Math.sin(turn), at = bird ? on(x * c - y * s, x * s + y * c) : on(x, y);
      // Die meisten schauen ungefähr in dieselbe Richtung, das letzte Tier ist ein Junges
      const look = turn + (bird ? 0 : (r() - 0.5) * 2.2), [e1, n1] = eastNorth(at), way = norm(add(scale(e1, Math.cos(look)), scale(n1, Math.sin(look)))), young = !bird && i === many - 1 && many > 3, size = young ? 0.6 : 0.9 + 0.2 * r();
      out.set([...at, r(), ...way, h.build, h.color, h.coat + (young ? 8 : 0), (high * size) / RADIUS_KM, bird ? AIR / RADIUS_KM : 0], n * 12);
    }
  }
  return n;
}
/** Lichtungen für die Bäume: Ort und Halbmesser auf der Kugel. Auf dem Meer und in der Luft braucht es keine. */
export function glades(herds: Herd[]): { count: number; at: number[] } {
  const own = herds.filter((h) => h.build !== Build.Wal && h.build !== Build.Vogel), at = new Array<number>(HERDS * 4).fill(0);
  own.forEach((h, i) => at.splice(i * 4, 4, ...h.at, herdWide(h) / RADIUS_KM));
  return { count: own.length, at };
}

export const beastVert = `${HEAD}
#define RELIEF
in vec3 position;
uniform samplerCube uHeight, uLake, uLight; uniform sampler3D uNoise; uniform sampler2D uBeasts;
uniform float uSea, uDetail, uCell, uLift, uFocal, uNear, uFar, uMesh, uDist, uFields;
uniform vec3 uFoot, uAhead, uEye, uLook, uRight, uUp; uniform vec2 uView, uMid; uniform vec4 uFan;
out vec3 vAt; flat out vec3 vRay, vSunny, vCoat; flat out vec4 vOwn; flat out float vAir;
${GROUND}
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vAt = vRay = vSunny = vCoat = vec3(0.0); vOwn = vec4(0.0); vAir = 0.0;
  vec4 a = texelFetch(uBeasts, ivec2(0, gl_InstanceID), 0), b = texelFetch(uBeasts, ivec2(1, gl_InstanceID), 0), c = texelFetch(uBeasts, ivec2(2, gl_InstanceID), 0);
  vec3 d = a.xyz, v = d - uEye; float z = dot(v, uLook), far = length(v); if (z < uNear) return;
  bool swims = b.w > 14.5 && b.w < 15.5, flies = b.w > 15.5;
  vec3 w = warp(d); float above = texture(uHeight, w).r * 1000.0 - uSea;
  if (swims ? above > -40.0 : !flies && above < 8.0) return;
  if (!swims && !flies) {
    if (uFields > 0.0 && texture(uLight, w).r > 0.15) return;
    // Nicht im Fluss, nicht im See und nicht am Kraterrand
    if (uRiverKm > 0.0) { vec4 rv = texture(uRiver, d); if (rv.a > 0.72 && rv.b > 0.15) return; if (texture(uLake, bend(d, wildness(d))).r > 0.48) return; }
    if (coneAt(d).w > 0.3) return;
  }
  // So fein wie das Gitter an dieser Stelle, wie bei den Bäumen
  float along = dot(d, uFoot), arc = acos(clamp(along, -1.0, 1.0)), ahead = arc * dot(normalize(d - along * uFoot), uAhead), g = ahead + uFan.x;
  gScale = uMesh / max(2.0 * min(uFan.w * length(vec2(ahead, uFan.x)), 1.5), (1.0 / (uFan.y + uFan.x) - 1.0 / (uFan.z + uFan.x)) * g * g);
  v = d * (1.0 + max(ground(d), uSea) * uLift + c.w) - uEye;
  float tall = c.z * smoothstep(0.03, 0.15, -dot(normalize(v), d)); tall *= smoothstep(3.0, 6.0, tall * uFocal / max(z, 1e-6)); if (tall <= 0.0) return;
  vec3 ray = normalize(v), out_ = (uRight * position.x + uUp * position.y) * 1.02; mat3 body = mat3(b.xyz, cross(d, b.xyz), d);
  vAt = out_ * body + vec3(0.0, 0.0, 0.45); vRay = ray * body;
  vec3 east = normalize(vec3(d.z, 0.0, -d.x)); vSunny = normalize(-0.55 * east + 0.6 * cross(d, east) + 0.75 * d) * body;
  int rgb = int(c.x + 0.5); vCoat = vec3(float(rgb >> 16), float((rgb >> 8) & 255), float(rgb & 255)) / 255.0; vOwn = vec4(b.w, c.y, a.w, 0.0);
  // Zum Auge hin versetzt, sonst verschluckt der Hang die Füße
  v += (d * 0.45 + out_) * tall - ray * tall * 0.6; z = dot(v, uLook);
  vAir = (1.0 - exp(-max(far / uDist - 1.1, 0.0) * 0.5)) * 0.8;
  gl_Position = vec4((uMid.x * 2.0 / uView.x - 1.0) * z + uFocal * dot(v, uRight) * 2.0 / uView.x, (1.0 - uMid.y * 2.0 / uView.y) * z + uFocal * dot(v, uUp) * 2.0 / uView.y, (z * (uFar + uNear) - 2.0 * uFar * uNear) / (uFar - uNear), z);
}`;
export const beastFrag = `${HEAD}
in vec3 vAt; flat in vec3 vRay, vSunny, vCoat; flat in vec4 vOwn; flat in float vAir; uniform vec2 uDusk; uniform int uStyle; out vec4 o;
// x nach vorn, y zur Seite, z nach oben. Ein Tier ist etwa eins hoch und steht bei null. \`gPart\` merkt sich, was der nächste Punkt ist: 0 Fell, 1 dunkel, 2 hell
float gBest; int gPart;
void part(float d, int k) { if (d < gBest) { gBest = d; gPart = k; } }
float egg(vec3 p, vec3 c, vec3 r) { vec3 q = (p - c) / r; float l = length(q); return (l - 1.0) * min(r.x, min(r.y, r.z)) * mix(1.0, l, 0.4); }
// Glied von a nach b, das sich von r auf s verjüngt
float limb(vec3 p, vec3 a, vec3 b, float r, float s) { vec3 e = b - a; float t = clamp(dot(p - a, e) / dot(e, e), 0.0, 1.0); return length(p - a - e * t) - mix(r, s, t); }
// Vier Beine, leicht im Schritt
void legs(vec3 p, float x, float y, float high, float r) {
  float side = p.y < 0.0 ? -1.0 : 1.0, fore = p.x < 0.0 ? -1.0 : 1.0, step_ = side * fore * 0.05;
  part(limb(vec3(p.x, abs(p.y), p.z), vec3(fore * x, y, high), vec3(fore * x + step_, y, 0.02), r, r * 0.72), 0);
}
float beast(vec3 p) {
  gBest = 9.0; gPart = 0; vec3 q = vec3(p.x, abs(p.y), p.z); int k = int(vOwn.x + 0.5);
  if (k == 0) {
    part(egg(p, vec3(0.0, 0.0, 0.54), vec3(0.34, 0.13, 0.15)), 0); legs(p, 0.22, 0.07, 0.48, 0.038);
    part(limb(p, vec3(0.24, 0.0, 0.60), vec3(0.38, 0.0, 0.82), 0.085, 0.055), 0); part(limb(p, vec3(0.38, 0.0, 0.86), vec3(0.54, 0.0, 0.80), 0.062, 0.035), 0);
    part(limb(q, vec3(0.36, 0.04, 0.90), vec3(0.27, 0.15, 1.08), 0.022, 0.018), 1); part(limb(q, vec3(0.27, 0.15, 1.08), vec3(0.36, 0.19, 1.26), 0.018, 0.012), 1); part(limb(q, vec3(0.31, 0.10, 1.00), vec3(0.45, 0.13, 1.12), 0.016, 0.012), 1);
    part(egg(p, vec3(-0.34, 0.0, 0.58), vec3(0.05, 0.05, 0.07)), 2);
  } else if (k == 1) {
    part(egg(p, vec3(-0.06, 0.0, 0.50), vec3(0.46, 0.19, 0.23)), 0); part(egg(p, vec3(0.20, 0.0, 0.62), vec3(0.27, 0.18, 0.26)), 0); legs(p, 0.28, 0.10, 0.38, 0.055);
    part(egg(p, vec3(0.52, 0.0, 0.50), vec3(0.17, 0.12, 0.15)), 1); part(limb(q, vec3(0.50, 0.10, 0.62), vec3(0.52, 0.24, 0.66), 0.032, 0.026), 2); part(limb(q, vec3(0.52, 0.24, 0.66), vec3(0.54, 0.25, 0.80), 0.026, 0.012), 2);
  } else if (k == 2) {
    part(egg(p, vec3(0.0, 0.0, 0.58), vec3(0.37, 0.15, 0.17)), 0); legs(p, 0.25, 0.08, 0.50, 0.042);
    part(limb(p, vec3(0.27, 0.0, 0.66), vec3(0.45, 0.0, 0.92), 0.11, 0.07), 0); part(limb(p, vec3(0.45, 0.0, 0.95), vec3(0.64, 0.0, 0.82), 0.075, 0.045), 0);
    part(limb(p, vec3(0.22, 0.0, 0.80), vec3(0.40, 0.0, 1.03), 0.035, 0.035), 1); part(limb(p, vec3(-0.36, 0.0, 0.64), vec3(-0.44, 0.0, 0.34), 0.03, 0.045), 1);
  } else if (k == 3) {
    part(egg(p, vec3(-0.02, 0.0, 0.62), vec3(0.42, 0.25, 0.29)), 0); legs(p, 0.25, 0.13, 0.50, 0.085);
    part(egg(p, vec3(0.45, 0.0, 0.76), vec3(0.18, 0.15, 0.19)), 0); part(egg(q, vec3(0.34, 0.24, 0.72), vec3(0.07, 0.17, 0.22)), 0);
    part(limb(p, vec3(0.58, 0.0, 0.70), vec3(0.70, 0.0, 0.38), 0.085, 0.055), 0); part(limb(p, vec3(0.70, 0.0, 0.38), vec3(0.68, 0.0, 0.14), 0.055, 0.04), 0); part(limb(q, vec3(0.56, 0.09, 0.60), vec3(0.78, 0.12, 0.50), 0.03, 0.016), 2);
  } else if (k == 4) {
    part(egg(p, vec3(-0.06, 0.0, 0.50), vec3(0.23, 0.095, 0.12)), 0); legs(p, 0.15, 0.05, 0.46, 0.027); part(limb(p, vec3(0.08, 0.0, 0.54), vec3(0.28, 0.0, 0.96), 0.07, 0.038), 0);
    part(limb(p, vec3(0.28, 0.0, 0.98), vec3(0.41, 0.0, 0.92), 0.045, 0.026), 0); part(limb(q, vec3(0.27, 0.025, 1.0), vec3(0.26, 0.03, 1.07), 0.014, 0.014), 1); part(limb(p, vec3(-0.27, 0.0, 0.52), vec3(-0.30, 0.0, 0.32), 0.012, 0.022), 1);
  } else if (k == 5) {
    part(egg(p, vec3(0.0, 0.0, 0.56), vec3(0.36, 0.15, 0.16)), 0); legs(p, 0.24, 0.08, 0.50, 0.04); part(egg(p, vec3(-0.15, 0.0, 0.72), vec3(0.11, 0.09, 0.15)), 0); part(egg(p, vec3(0.13, 0.0, 0.72), vec3(0.11, 0.09, 0.15)), 0);
    part(limb(p, vec3(0.30, 0.0, 0.56), vec3(0.50, 0.0, 0.58), 0.075, 0.055), 0); part(limb(p, vec3(0.50, 0.0, 0.58), vec3(0.54, 0.0, 0.90), 0.055, 0.045), 0); part(limb(p, vec3(0.54, 0.0, 0.92), vec3(0.69, 0.0, 0.88), 0.055, 0.035), 0);
  } else if (k == 6) {
    part(limb(p, vec3(-0.10, 0.0, 0.34), vec3(0.12, 0.0, 0.66), 0.17, 0.085), 0); part(limb(p, vec3(0.12, 0.0, 0.68), vec3(0.18, 0.0, 0.84), 0.06, 0.05), 0); part(limb(p, vec3(0.17, 0.0, 0.87), vec3(0.31, 0.0, 0.82), 0.06, 0.03), 0);
    part(limb(q, vec3(0.14, 0.035, 0.90), vec3(0.10, 0.07, 1.06), 0.028, 0.018), 1); part(egg(q, vec3(-0.06, 0.13, 0.24), vec3(0.15, 0.06, 0.15)), 0); part(limb(q, vec3(-0.12, 0.13, 0.05), vec3(0.17, 0.13, 0.03), 0.035, 0.025), 1);
    part(limb(p, vec3(-0.20, 0.0, 0.24), vec3(-0.66, 0.0, 0.04), 0.08, 0.03), 0); part(limb(q, vec3(0.12, 0.07, 0.60), vec3(0.24, 0.07, 0.46), 0.028, 0.02), 1);
  } else if (k == 7) {
    part(egg(p, vec3(-0.04, 0.0, 0.54), vec3(0.27, 0.16, 0.17)), 1); part(egg(p, vec3(-0.30, 0.0, 0.58), vec3(0.11, 0.10, 0.09)), 2); part(limb(vec3(p.x, abs(p.y), p.z), vec3(0.0, 0.07, 0.46), vec3(p.y < 0.0 ? -0.09 : 0.09, 0.07, 0.02), 0.035, 0.022), 0);
    part(limb(p, vec3(0.16, 0.0, 0.58), vec3(0.26, 0.0, 0.95), 0.05, 0.028), 0); part(limb(p, vec3(0.26, 0.0, 0.97), vec3(0.37, 0.0, 0.94), 0.045, 0.018), 0);
  } else if (k == 8) {
    part(egg(p, vec3(-0.04, 0.0, 0.52), vec3(0.50, 0.24, 0.27)), 0); part(egg(p, vec3(0.24, 0.0, 0.62), vec3(0.24, 0.20, 0.22)), 0); legs(p, 0.30, 0.13, 0.38, 0.10);
    part(egg(p, vec3(0.58, 0.0, 0.60), vec3(0.17, 0.14, 0.15)), 0); part(limb(p, vec3(0.68, 0.0, 0.56), vec3(0.80, 0.0, 0.52), 0.07, 0.05), 2); part(egg(q, vec3(0.52, 0.11, 0.74), vec3(0.05)), 1);
  } else if (k == 9) {
    part(egg(p, vec3(0.0, 0.0, 0.56), vec3(0.48, 0.15, 0.18)), 0); legs(p, 0.32, 0.09, 0.46, 0.06); part(egg(p, vec3(0.52, 0.0, 0.74), vec3(0.16, 0.14, 0.15)), 0); part(egg(p, vec3(0.65, 0.0, 0.69), vec3(0.07, 0.07, 0.06)), 2); part(egg(q, vec3(0.48, 0.10, 0.88), vec3(0.04)), 1);
    part(limb(p, vec3(-0.44, 0.0, 0.60), vec3(-0.72, 0.0, 0.40), 0.045, 0.035), 0); part(limb(p, vec3(-0.72, 0.0, 0.40), vec3(-0.84, 0.0, 0.56), 0.035, 0.035), 1);
  } else if (k == 10) {
    part(egg(p, vec3(0.0, 0.0, 0.42), vec3(0.18, 0.20, 0.41)), 0); part(egg(p, vec3(0.05, 0.0, 0.40), vec3(0.16, 0.165, 0.35)), 2); part(egg(p, vec3(0.02, 0.0, 0.88), vec3(0.13, 0.12, 0.13)), 0); part(limb(p, vec3(0.12, 0.0, 0.89), vec3(0.25, 0.0, 0.87), 0.03, 0.012), 1);
    part(limb(q, vec3(0.0, 0.19, 0.62), vec3(-0.04, 0.29, 0.30), 0.04, 0.025), 0);
  } else if (k == 11) {
    part(limb(p, vec3(-0.66, 0.0, 0.14), vec3(0.12, 0.0, 0.34), 0.12, 0.31), 0); part(limb(p, vec3(0.12, 0.0, 0.36), vec3(0.44, 0.0, 0.74), 0.28, 0.17), 0); part(egg(p, vec3(0.56, 0.0, 0.74), vec3(0.12, 0.12, 0.10)), 2);
    part(limb(q, vec3(0.16, 0.24, 0.20), vec3(0.28, 0.44, 0.04), 0.08, 0.05), 1); part(limb(q, vec3(-0.66, 0.03, 0.12), vec3(-0.90, 0.16, 0.10), 0.07, 0.04), 1);
  } else if (k == 12) {
    part(egg(p, vec3(-0.06, 0.0, 0.56), vec3(0.54, 0.27, 0.31)), 0); legs(p, 0.32, 0.15, 0.38, 0.10); part(limb(p, vec3(0.40, 0.0, 0.58), vec3(0.74, 0.0, 0.42), 0.20, 0.13), 0);
    part(limb(p, vec3(0.80, 0.0, 0.50), vec3(0.88, 0.0, 0.76), 0.05, 0.012), 2); part(egg(q, vec3(0.50, 0.12, 0.78), vec3(0.04, 0.04, 0.07)), 1);
  } else if (k == 13) {
    part(limb(p, vec3(-0.25, 0.0, 0.17), vec3(0.28, 0.0, 0.17), 0.14, 0.15), 0); part(limb(p, vec3(0.28, 0.0, 0.17), vec3(0.80, 0.0, 0.12), 0.11, 0.055), 0); part(limb(p, vec3(-0.25, 0.0, 0.16), vec3(-0.92, 0.0, 0.05), 0.12, 0.02), 0);
    part(limb(vec3(abs(p.x), q.yz), vec3(0.22, 0.10, 0.14), vec3(0.28, 0.30, 0.03), 0.05, 0.04), 1);
  } else if (k == 14) {
    part(max(egg(p, vec3(0.0, 0.0, 0.26), vec3(0.58, 0.46, 0.56)), 0.20 - p.z), 0); part(egg(p, vec3(0.0, 0.0, 0.24), vec3(0.50, 0.40, 0.14)), 2); part(limb(p, vec3(0.44, 0.0, 0.28), vec3(0.74, 0.0, 0.48), 0.10, 0.12), 2);
    part(limb(vec3(abs(p.x), q.yz), vec3(0.32, 0.30, 0.20), vec3(0.40, 0.38, 0.05), 0.11, 0.10), 2);
  } else if (k == 15) {
    // Nur Rücken, Schwanzflosse und Atem ragen aus dem Wasser
    part(egg(p, vec3(0.10, 0.0, -0.06), vec3(0.62, 0.20, 0.36)), 0); part(limb(p, vec3(-0.08, 0.0, 0.28), vec3(-0.16, 0.0, 0.38), 0.06, 0.02), 0);
    part(limb(p, vec3(-0.74, 0.0, -0.10), vec3(-0.80, 0.0, 0.34), 0.08, 0.05), 0); part(limb(q, vec3(-0.80, 0.0, 0.36), vec3(-0.90, 0.32, 0.52), 0.07, 0.02), 0);
    part(limb(p, vec3(0.46, 0.0, 0.20), vec3(0.44, 0.0, 0.74), 0.015, 0.07), 2); part(egg(p, vec3(0.40, 0.0, 0.84), vec3(0.16, 0.12, 0.10)), 2);
  } else {
    float beat = 0.16 * sin(vOwn.z * 40.0);
    part(limb(p, vec3(-0.26, 0.0, 0.45), vec3(0.16, 0.0, 0.45), 0.05, 0.085), 0); part(limb(p, vec3(0.16, 0.0, 0.45), vec3(0.46, 0.0, 0.47), 0.045, 0.03), 0); part(limb(p, vec3(-0.26, 0.0, 0.45), vec3(-0.46, 0.0, 0.44), 0.03, 0.05), 1);
    vec3 w = q - vec3(0.02 - 0.30 * q.y * q.y, 0.0, 0.48 + beat * q.y); part(max(max(abs(w.z) - 0.022, abs(w.x) - 0.15 + 0.10 * q.y), q.y - 0.72) * 0.8, q.y > 0.5 ? 1 : 0);
  }
  return gBest;
}
void main() {
  vec3 p = vAt - vRay * 1.3, best = p; float t = 0.0, near = 9.0, px = max(length(fwidth(vAt)) * 0.7, 1e-4); int kind = int(vOwn.x + 0.5), own = 0; bool swims = kind == 15;
  for (int i = 0; i < 20; i++) { float d = beast(p); if (d < near) { near = d; best = p; own = gPart; } if (d < 0.005 || t > 2.6) break; t += d * 0.95; p += vRay * d * 0.95; }
  p = best; float a = near < 0.005 ? 1.0 : 1.0 - smoothstep(-0.2 * px, 0.8 * px, near); if (p.z < (swims ? 0.0 : -0.04)) a = 0.0;
  vec3 c; float light = 1.0;
  if (a < 0.1) {
    // Schatten am Boden, damit das Tier steht und nicht schwebt
    if (swims || kind == 16 || vRay.z > -0.05) discard;
    vec2 s = (vAt - vRay * vAt.z / vRay.z).xy + 0.10 * vSunny.xy; a = 0.45 * (1.0 - smoothstep(0.35, 1.0, length(s / vec2(0.58, 0.30)))); if (a < 0.08) discard;
    c = vec3(0.16, 0.18, 0.12);
  } else {
    vec2 e = vec2(0.02, 0.0); float c0 = beast(p); vec3 n = normalize(vec3(beast(p + e.xyy), beast(p + e.yxy), beast(p + e.yyx)) - c0 + 1e-5); bool young = vOwn.y > 7.5; int coat = int(vOwn.y + 0.5) & 7;
    light = 0.70 + 0.18 * n.z + 0.42 * max(dot(n, vSunny), 0.0); c = own == 1 ? vCoat * 0.48 : own == 2 ? mix(vCoat, vec3(0.95, 0.92, 0.84), 0.72) : vCoat;
    if (own == 0) {
      // Der Bauch ist heller als der Rücken
      if (kind != 3 && kind != 12 && kind < 13) c = mix(c, mix(c, vec3(0.94, 0.90, 0.80), 0.45), smoothstep(0.1, -0.7, n.z));
      // Muster, die kleiner als ein Bildpunkt wären, verschwimmen zu ihrer mittleren Farbe
      float clear = 1.0 - smoothstep(0.03, 0.09, px), dark = 0.4;
      if (coat == 1) dark = mix(dark, smoothstep(-0.2, 0.2, sin(p.x * 34.0 + p.z * 9.0)), clear);
      else if (coat == 2) { vec3 s = sin(p * vec3(30.0, 26.0, 30.0) + 1.3 * sin(p.zxy * 17.0)); dark = mix(dark, smoothstep(0.05, 0.35, s.x * s.z + 0.3 * s.y), clear); }
      if (coat > 0) c = mix(c, c * (coat == 1 ? 0.22 : 0.45), dark);
    }
    if (young) c = mix(c, vec3(0.86, 0.74, 0.56), 0.18);
  }
  c *= light;
  if (uStyle == 3) c *= vec3(0.80, 0.84, 0.76);
  c *= mix(vec3(1.0), vec3(1.02, 0.80, 0.68), uDusk.x);
  c = mix(c, mix(vec3(dot(c, vec3(0.3, 0.55, 0.15))), c, 0.55) * vec3(0.24, 0.32, 0.46), uDusk.y);
  o = vec4(mix(c, mix(mix(vec3(0.68, 0.79, 0.85), vec3(0.86, 0.64, 0.56), uDusk.x), vec3(0.10, 0.16, 0.26), uDusk.y), vAir), a);
}`;
