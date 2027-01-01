/** Vulkane als Teil des Geländes: Kegel mit Rinnen und Krater, die Licht, Schatten und Schnee bekommen wie jeder andere Berg */
import { RADIUS_KM } from '../core/sphere';
import { dot, type Vec3 } from '../core/vec';
import type { Camera } from './camera';

export interface Vent { at: Vec3; /** Feste Zahl von 0 bis 1 */ dice: number; live: boolean; /** Bauart, siehe `Cone` */ cone?: number; /** Platz bis zum Meer in km */ room?: number }
/** So viele Vulkane kennt der Shader zugleich, die nächsten zur Bildmitte zuerst */
export const CONES = 48;
/** Je Bauart (Schild, Kegel, eingestürzt): halbe Breite in km und Höhe gegenüber dem Kegel. Echte Maße: Mauna Loa misst rund 50 km zur Küste, Fuji und Ätna 15 bis 22 km, große Calderen mit Rand 30 km. */
const WIDE = [46, 23, 30], HIGH = [0.6, 1, 0.5];
/** Höhe eines Kegels über seinem Sockel in m. Der Sockel steckt schon in der Höhe der Zelle. */
const TALL = 1700;
/** Nicht jeder tätige Vulkan bricht gerade aus: 0 ruht, 0.5 dampft, 1 raucht kräftig */
export const plume = (dice: number) => { const r = (dice * 7.31) % 1; return r < 0.42 ? 0 : r < 0.76 ? 0.5 : 1; };

/** Höhe eines Kegels in m und wie weit er eingeblendet ist. Die Breite hängt nie am Zoom: Ein Berg behält seine Größe auf der Kugel. Nur was unter 2 Bildpunkten läge, fehlt. */
export function coneShow(cam: Camera): { high: number; /** 0 bis 1 */ show: number } {
  const t = Math.max(0, Math.min(1, (cam.scale / 800 - 1) / 0.25)), show = cam.mode === 'relief' ? 1 : t * t * (3 - 2 * t);
  return { show, high: show * (cam.mode === 'relief' ? TALL : 0.5 * TALL) };
}
/** Halbmesser in km. An der Küste ist der Berg kleiner, sonst bräche sein Krater ins Meer. */
export const coneWide = (v: Vent) => Math.min(WIDE[v.cone ?? 1] * (0.85 + 0.3 * v.dice), Math.max(12, v.room ?? 1e4));
export const coneHigh = (v: Vent, high: number) => high * Math.min(1, (1.25 * coneWide(v)) / WIDE[v.cone ?? 1]) * HIGH[v.cone ?? 1] * (0.8 + 0.4 * v.dice) * (v.live ? 1 : 0.8);
/** Die Kegel in der Nähe der Bildmitte als Zahlen für den Shader: Ort mit Halbmesser als Länge minus 1, dann Höhe mit Bauart */
export function coneData(vents: Vent[], cam: Camera, mid: Vec3): { count: number; at: number[]; how: number[] } {
  const { high } = coneShow(cam), at = new Array<number>(CONES * 4).fill(0), how = new Array<number>(CONES * 4).fill(0);
  if (high <= 0) return { count: 0, at, how };
  // Was neben dem Bild liegt, muss der Shader nicht prüfen
  const seen = vents.filter((v) => { const p = cam.toScreen(v.at), m = (3 * coneWide(v) * cam.scale) / RADIUS_KM; return p && p[0] > -m && p[1] > -m && p[0] < cam.w + m && p[1] < cam.h + m; });
  const near = seen.length > CONES ? seen.sort((a, b) => dot(b.at, mid) - dot(a.at, mid)).slice(0, CONES) : seen;
  near.forEach((v, i) => {
    at.splice(i * 4, 4, ...v.at, coneWide(v) / RADIUS_KM);
    how.splice(i * 4, 4, coneHigh(v, high), v.cone ?? 1, v.live ? 1 + plume(v.dice) : 0, v.dice);
  });
  return { count: near.length, at, how };
}

/** Braucht `noise`. `gVent` merkt sich den nächsten Kegel, weil das Gelände je Bildpunkt mehrmals gefragt wird. */
export const CONE_CODE = `uniform vec4 uCone[${CONES}], uConeHow[${CONES}]; uniform int uCones;
int gVent = -2;
void findVent(vec3 d) {
  gVent = -1; float best = 1.3;
  for (int i = 0; i < uCones; i++) { vec3 o = d - uCone[i].xyz; float q = dot(o, o) / (uCone[i].w * uCone[i].w); if (q < best) { best = q; gVent = i; } }
}
// x: Höhe in m über dem Land, y: Anteil des Kegels am Boden, z: Lage im Krater (0 Rand, 1 Mitte), w: Lage am Hang (0 Fuß, 1 Gipfel)
vec4 coneAt(vec3 d) {
  if (uCones == 0) return vec4(0.0);
  if (gVent == -2) findVent(d);
  if (gVent < 0) return vec4(0.0);
  vec4 c = uCone[gVent], how = uConeHow[gVent]; vec3 o = d - c.xyz; float q = length(o) / c.w;
  if (q >= 1.0) return vec4(0.0);
  // Rauschen über der Richtung statt über dem Ort: Es ergibt Rinnen, die vom Gipfel nach außen laufen
  vec3 way = o / max(length(o), 1e-7); vec4 a = noise(way * 1.7 + how.w * 40.0 + q * 0.5), b = noise(way * 4.3 + how.w * 90.0 + q * 0.9);
  float hole = (how.y > 1.5 ? 0.40 : how.y > 0.5 ? 0.13 : 0.12) * (1.0 + 0.35 * a.x), brim = 1.0 + 0.22 * a.y + 0.10 * b.y, foot = 1.0 - 0.22 * (0.5 + a.z), t = clamp((q - hole) / max(foot - hole, 0.1), 0.0, 1.0), h;
  if (q < hole) { float in_ = 1.0 - (q / hole) * (q / hole); h = brim - (how.y > 1.5 ? 0.62 : 0.30) * smoothstep(0.0, 0.8, in_); return vec4(h * how.x, 1.0, in_, 1.0); }
  h = brim * pow(1.0 - t, how.y > 0.5 ? 1.7 : 1.25) - (0.34 * abs(a.w) + 0.24 * abs(b.x)) * sin(3.1416 * pow(t, 0.8)) * 0.34 * smoothstep(5.0, 16.0, c.w * gScale);
  return vec4(max(h, 0.0) * how.x, 1.0 - smoothstep(0.55, 1.0, t + 0.35 * b.z), 0.0, 1.0 - t);
}`;
