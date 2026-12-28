/** Die Stadt in 3D: Der gezeichnete Plan liegt als Bild auf dem Boden, Häuser, Mauern und Bäume stehen als ein einziges Netz darauf.
 *  Das Licht ist fest und schon in den Farben enthalten, so kostet ein Bild auch am Handy wenig. */
import { W, middle, type P, type Plan } from '../core/history/cityplan';
import { Kit, Program, type FlatTarget, type Mesh, type Texture } from './gl';
import { ROOF, hullOf, lot, roof, ships, tall } from './townart';

/** Wohin geschaut wird: Mitte im Plan, Bildpunkte je Einheit in der Mitte, Drehung und Neigung im Bogenmaß */
export interface TownCam { x: number; y: number; zoom: number; turn: number; tilt: number }
export const TILT = [0.2, 1.5] as const;
type V = [number, number, number];
/** Brennweite in Bildhöhen */
const FOCAL = 1.5;
/** Sonne von vorn links, wenn man nach Norden schaut. Auf dem Plan zeigt y nach Süden. */
export const SUN: P = [-0.86, 0.5];
const SUN3: V = [-0.62, 0.36, 0.7];
/** So lang wird ein Schatten je Höhe */
export const SHADE = 0.95;

const axes = (c: TownCam) => {
  const s = Math.sin(c.turn), k = Math.cos(c.turn), a = Math.sin(c.tilt), b = Math.cos(c.tilt);
  return { right: [k, s, 0] as V, up: [s * a, -k * a, b] as V, fwd: [s * b, -k * b, -a] as V };
};
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const eyeOf = (c: TownCam, h: number, f: V): V => { const d = (FOCAL * h) / c.zoom; return [c.x - f[0] * d, c.y - f[1] * d, -f[2] * d]; };
/** Bildpunkt eines Orts, `z` ist die Höhe. `null` heißt: hinter der Kamera. */
export function project(c: TownCam, w: number, h: number, p: P, z = 0): P | null {
  const { right, up, fwd } = axes(c), e = eyeOf(c, h, fwd), d: V = [p[0] - e[0], p[1] - e[1], z - e[2]], far = dot(d, fwd);
  return far < 0.01 ? null : [w / 2 + (dot(d, right) / far) * FOCAL * h, h / 2 - (dot(d, up) / far) * FOCAL * h];
}
/** Ort auf dem Boden unter einem Bildpunkt. Über dem Horizont gilt der fernste Ort in dieser Richtung. */
export function ground(c: TownCam, w: number, h: number, x: number, y: number): P {
  const { right, up, fwd } = axes(c), e = eyeOf(c, h, fwd), a = (x - w / 2) / (FOCAL * h), b = (h / 2 - y) / (FOCAL * h);
  const d = [0, 1, 2].map((i) => fwd[i] + right[i] * a + up[i] * b), t = Math.min(d[2] < -1e-4 ? -e[2] / d[2] : Infinity, 40 / Math.hypot(d[0], d[1], 1e-6));
  return [e[0] + d[0] * t, e[1] + d[1] * t];
}

/** Sammelt Dreiecke. Je Ecke Ort, Farbe und Stoff (0 Dach, 1 Putz, 2 Stein, 3 Laub, 4 glatt, 5 Fachwerk). */
class Heap {
  at = new Float32Array(3 << 16); look = new Float32Array(4 << 16); n = 0;
  corner(p: V, c: V, stuff: number) {
    if (this.n * 3 + 3 > this.at.length) { const a = new Float32Array(this.at.length * 2), b = new Float32Array(this.look.length * 2); a.set(this.at); b.set(this.look); this.at = a; this.look = b; }
    this.at.set(p, this.n * 3); this.look.set(c, this.n * 4); this.look[this.n * 4 + 3] = stuff; this.n++;
  }
  /** Ebenes Vieleck ohne Beulen, `up` ist seine Richtung nach außen */
  face(q: V[], color: V, up: V, stuff: number) { const c = lit(color, up); for (let i = 2; i < q.length; i++) { this.corner(q[0], c, stuff); this.corner(q[i - 1], c, stuff); this.corner(q[i], c, stuff); } }
  /** Senkrechte Wände über einem Grundriss */
  walls(q: P[], from: number, to: number, color: V, stuff: number) {
    let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; }
    const t = Math.sign(s);
    for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; this.face([[...a, from], [...b, from], [...b, to], [...a, to]], color, [((b[1] - a[1]) / l) * t, ((a[0] - b[0]) / l) * t, 0], stuff); }
  }
  /** Klotz mit flachem Deckel */
  block(q: P[], from: number, to: number, color: V, stuff = 2) { this.walls(q, from, to, color, stuff); this.face(q.map((p): V => [...p, to]), color, [0, 0, 1], 4); }
  /** Spitzes Dach über einem runden Turm */
  cone(at: P, r: number, from: number, to: number, color: V, n = 8) { const l = Math.hypot(to - from, r); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832, m = (a + b) / 2; this.face([[at[0] + r * Math.cos(a), at[1] + r * Math.sin(a), from], [at[0] + r * Math.cos(b), at[1] + r * Math.sin(b), from], [...at, to]], color, [(Math.cos(m) * (to - from)) / l, (Math.sin(m) * (to - from)) / l, r / l], 0); } }
}
const rgb = (c: string): V => { const v = parseInt(c.slice(1), 16); return [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]; };
const lit = (c: V, n: V): V => { const l = Math.max(0, dot(n, SUN3)), s = 0.5 + 0.12 * n[2]; return [c[0] * (s + l * 0.68), c[1] * (s + 0.02 + l * 0.62), c[2] * (s + 0.1 + l * 0.48)]; };
const ring = (at: P, r: number, n: number, turn = 0): P[] => Array.from({ length: n }, (_, i) => [at[0] + r * Math.cos((i / n) * 6.2832 + turn), at[1] + r * Math.sin((i / n) * 6.2832 + turn)]);
/** Streifen der Breite `2w` entlang einer Strecke, um `off` zur Seite gerückt */
const strip = (a: P, b: P, w: number, off = 0): P[] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = -(b[1] - a[1]) / l, y = (b[0] - a[0]) / l, s = (p: P, k: number): P => [p[0] + x * k, p[1] + y * k]; return [s(a, off - w), s(b, off - w), s(b, off + w), s(a, off + w)]; };
const along = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

const blend = (l: V[], t: number) => { const i = Math.min(l.length - 2, Math.floor(t * (l.length - 1))), f = t * (l.length - 1) - i; return l[i].map((x, k) => x + (l[i + 1][k] - x) * f); };
const STONE = rgb('#a3a6a2'), SLATE = rgb('#4d5a6b'), WOOD = rgb('#8a6b48'), BRICK = rgb('#96705c');
const PLASTER = ['#eadfc4', '#e0cda6', '#d9c3a0', '#e6d8cc', '#cfc0a2'].map(rgb), POOR = ['#a8906e', '#94805f', '#b19c7a'].map(rgb), FINE = ['#efe9da', '#e4dccb', '#dfe0dc'].map(rgb);
export const WALL_HIGH = 0.15;

/** Baut das Netz der ganzen Stadt. `needle` macht aus den Bäumen Tannen. */
export function townMesh(p: Plan, needle: boolean): { at: Float32Array; look: Float32Array; n: number } {
  const o = new Heap();
  for (const b of p.blocks) {
    const h = tall(b), q = b.poly, c = middle(q), dice = lot(q[0]), k = b.kind, poor = k === W.Armenviertel || k === W.Vorstadt || k === W.Feld || k === W.Gerber, fine = k === W.Adelsviertel || k === W.Kaufleute || k === W.Tempel || k === W.Gelehrte;
    if (k === W.Friedhof) { o.block(q, 0, h, STONE, 4); continue; }
    if (b.step) { o.block(q, 0, h, blend([rgb('#c9b78a'), rgb('#e6d9b2')], b.step / 4) as V, 1); continue; }
    if (b.great && k === W.Burg) { crown(o, q, h, STONE); if (q.length === 4) { const t = ring(q[0], 0.045, 8); o.walls(t, 0, h + 0.1, STONE, 2); o.cone(q[0], 0.058, h + 0.1, h + 0.24, SLATE); } continue; }
    if (b.great && q.length > 8 && k === W.Tempel) {
      // Ein Wunder: drei runde Stufen, oben eine Kuppel
      const r = Math.hypot(q[0][0] - c[0], q[0][1] - c[1]), to = 0.62 - r * 1.9, white = rgb('#ece6d6');
      o.block(q, 0, to, white, 1);
      if (r < 0.1) { let [z, w] = [to, r * 1.05]; for (let i = 1; i <= 4; i++) { const a = (i / 4) * 1.5708, z2 = to + Math.sin(a) * r * 1.5, w2 = Math.cos(a) * r * 1.05, lo = ring(c, w, 12), hi = ring(c, w2, 12); lo.forEach((_, j) => { const m = ((j + 0.5) / 12) * 6.2832, e = a - 0.2; o.face([[...lo[j], z], [...lo[(j + 1) % 12], z], [...hi[(j + 1) % 12], z2], [...hi[j], z2]], rgb('#c9a24a'), [Math.cos(m) * Math.cos(e), Math.sin(m) * Math.cos(e), Math.sin(e)], 4); }); z = z2; w = w2; } o.cone(c, 0.008, z - 0.01, z + 0.09, rgb('#c9a24a'), 4); }
      continue;
    }
    const pick = (l: V[]) => l[Math.floor(dice * l.length)], tone = 0.86 + 0.26 * lot(q[1]), top = rgb(ROOF[k]).map((x) => Math.min(1, x * tone * 1.08)) as V;
    o.walls(q, 0, h, b.great ? FINE[0] : pick(poor ? POOR : fine ? FINE : PLASTER), !b.great && !fine && lot(q[2] ?? q[1]) < (poor ? 0.4 : 0.6) ? 5 : 1);
    const facets = roof(q, b.great ? 0.05 : dice < 0.45 ? 0.12 : 0.7);
    let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], d = q[(i + 1) % q.length]; s += (a[0] * d[1] - d[0] * a[1]) / 2; }
    const rise = Math.min(b.great ? 0.16 : 0.09, Math.sqrt(Math.abs(s)) * (b.great ? 0.7 : 0.42));
    for (const f of facets) { const n = 0.75, l = Math.hypot(1, n); o.face(f.pts.map((x, i): V => [...x, f.up[i] ? h + rise : h - 0.002]), top, [f.fall[0] / l, f.fall[1] / l, n / l], 0); }
    // Schornstein auf dem First, neben der Mitte des Hauses
    if (!b.great && !poor && Math.abs(s) > 0.004 && lot(q[1]) < 0.55) { const at = along(c, middle([q[0], q[1]]), 0.28); o.block(ring(at, 0.0095, 4, Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) + 0.785), h + rise * 0.3, h + rise + 0.022, BRICK, 4); }
    if (b.great && (k === W.Tempel || k === W.Markt)) {
      const long = Math.max(...q.map((a, i) => Math.hypot(a[0] - q[(i + 1) % q.length][0], a[1] - q[(i + 1) % q.length][1]))), big = k === W.Tempel;
      if (long > 0.5 || !big) { const r = big ? 0.055 : 0.03, z = h + rise + (big ? 0.1 : 0.03), m = big ? along(q[0], q[1], 0.5) : c, at = big ? along(m, c, 0.2) : c; o.walls(ring(at, r, 8, 0.39), 0, z, FINE[0], 1); o.cone(at, r * 1.15, z, z + (big ? 0.26 : 0.09), big ? SLATE : top); }
    }
  }
  for (const line of p.walls) for (let i = 1; i < line.length; i++) rampart(o, line[i - 1], line[i], WALL_HIGH, 0.036, p.gates);
  for (const t of p.towers) if (p.gates.every((g) => Math.hypot(g[0] - t[0], g[1] - t[1]) > 0.12)) { o.walls(ring(t, 0.068, 10), 0, WALL_HIGH + 0.06, STONE, 2); o.cone(t, 0.084, WALL_HIGH + 0.055, WALL_HIGH + 0.17, SLATE, 10); }
  for (const [x, y, a] of p.gates) {
    const u: P = [Math.cos(a), Math.sin(a)], v: P = [-u[1], u[0]], at = (s: number, t: number): P => [x + u[0] * s + v[0] * t, y + u[1] * s + v[1] * t], box = (s: number, t0: number, t1: number): P[] => [at(-s, t0), at(s, t0), at(s, t1), at(-s, t1)];
    o.block(box(0.06, -0.06, 0.06), 0.11, WALL_HIGH + 0.05, STONE);
    for (const t of [-0.11, 0.11]) { crown(o, box(0.075, t - 0.055, t + 0.055), WALL_HIGH + 0.1, STONE); }
  }
  for (const q of p.keep) { q.forEach((a, i) => rampart(o, a, q[(i + 1) % q.length], 0.13, 0.03, [])); for (const a of q) crown(o, ring(a, 0.055, 8), 0.2, STONE); }
  for (const [a, b] of p.bridges) for (const s of [-0.062, 0.062]) o.block(strip(a, b, 0.009, s), 0, 0.028, STONE);
  for (const [a, b] of p.piers) o.block(strip(a, b, 0.024), 0, 0.014, WOOD, 4);
  for (const s of ships(p)) {
    const [x, y, a, r] = s, at = (t: number, v = 0): P => [x + (t * Math.cos(a) - v * Math.sin(a)) * r, y + (t * Math.sin(a) + v * Math.cos(a)) * r], cloth = rgb('#f3ead6');
    const low = hullOf(s, 0.82), top = hullOf(s), h = r * 0.34;
    low.forEach((q, i) => { const j = (i + 1) % low.length, m = middle([top[i], top[j]]), l = Math.hypot(m[0] - x, m[1] - y) || 1; o.face([[...q, 0], [...low[j], 0], [...top[j], h], [...top[i], h]], rgb('#6b4a2e'), [(m[0] - x) / l, (m[1] - y) / l, 0], 4); });
    o.face(top.map((q): V => [...q, h * 0.85]), rgb('#b08a5c'), [0, 0, 1], 4);
    for (const [t, tallest, wide] of [[0.12, 1.75, 0.44], [-0.45, 1.35, 0.34]]) {
      o.walls(strip(at(t - 0.02), at(t + 0.02), r * 0.02), 0, r * tallest, WOOD, 4);
      // Ein Segel ist von beiden Seiten hell
      for (const side of [-1, 1]) o.face([[...at(t + side * 0.03, -wide), h + r * 0.3], [...at(t + 0.1 + side * 0.03, 0), h + r * 0.24], [...at(t + 0.1 + side * 0.03, 0), r * tallest * 0.92], [...at(t + side * 0.03, -wide * 0.85), r * tallest * 0.88]], cloth, [-0.3, 0.3, 0.8], 4), o.face([[...at(t + side * 0.03, wide), h + r * 0.3], [...at(t + 0.1 + side * 0.03, 0), h + r * 0.24], [...at(t + 0.1 + side * 0.03, 0), r * tallest * 0.92], [...at(t + side * 0.03, wide * 0.85), r * tallest * 0.88]], cloth, [-0.3, 0.3, 0.8], 4);
    }
  }
  for (const w of p.wells) { o.block(ring(w, 0.042, 8), 0, 0.03, STONE); o.cone(w, 0.05, 0.075, 0.1, WOOD, 4); }
  for (const [x, y, r] of p.trees) {
    const dice = lot([x, y]), f = 0.82 + 0.36 * dice, turn = dice * 6;
    if (needle) { const c: V = [0.19 * f, 0.36 * f, 0.24 * f]; o.cone([x, y], r * 0.9, r * 0.3, r * 3.1, c, 5); continue; }
    // Krone aus drei Ringen, je Ecke beleuchtet, damit sie rund wirkt
    const c: V = [0.36 * f, 0.52 * f, 0.22 * f], n = 7, lower = ring([x, y], r * 0.75, n, turn), wide = ring([x, y], r, n, turn + 0.45), over = ring([x, y], r * 0.66, n, turn + 0.9), z = [r * 0.45, r * 1.1, r * 1.75, r * 2.05];
    const point = (q: P, h: number) => { const n: V = [q[0] - x, q[1] - y, (h - r * 1.1) * 0.9], l = Math.hypot(...n) || 1; o.corner([...q, h], lit(c, [n[0] / l, n[1] / l, n[2] / l]), 3); };
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; point(lower[i], z[0]); point(lower[j], z[0]); point(wide[i], z[1]); point(lower[j], z[0]); point(wide[i], z[1]); point(wide[j], z[1]); point(wide[i], z[1]); point(wide[j], z[1]); point(over[i], z[2]); point(wide[j], z[1]); point(over[i], z[2]); point(over[j], z[2]); point(over[i], z[2]); point(over[j], z[2]); point([x, y], z[3]); }
  }
  return { at: o.at.subarray(0, o.n * 3), look: o.look.subarray(0, o.n * 4), n: o.n };
}
/** Turm mit Zinnen */
function crown(o: Heap, q: P[], h: number, color: V) {
  o.block(q, 0, h, color);
  const c = middle(q);
  for (let i = 0; i < q.length; i++) { const a = along(q[i], c, 0.12), b = along(q[(i + 1) % q.length], c, 0.12), l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 0.05)); for (let k = 0; k < n; k++) o.block(strip(along(a, b, (k + 0.2) / n), along(a, b, (k + 0.75) / n), 0.007), h, h + 0.022, color); }
}
/** Mauerstück mit Wehrgang und Zinnen, vor Toren bleibt eine Lücke */
function rampart(o: Heap, a: P, b: P, h: number, w: number, gates: [number, number, number][]) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (l < 0.02) return;
  const open = (p: P, r: number) => gates.some((g) => Math.hypot(g[0] - p[0], g[1] - p[1]) < r), step = Math.max(1, Math.ceil(l / 0.06));
  let from = -1;
  for (let i = 0; i <= step; i++) {
    const free = i < step && !open(along(a, b, (i + 0.5) / step), 0.09);
    if (free && from < 0) from = i;
    if (!free && from >= 0) { o.block(strip(along(a, b, from / step), along(a, b, i / step), w), 0, h, STONE); from = -1; }
    if (free) for (const s of [-w + 0.006, w - 0.006]) o.block(strip(along(a, b, (i + 0.2) / step), along(a, b, (i + 0.75) / step), 0.006, s), h, h + 0.022, STONE);
  }
}

const VERT = `
in vec3 position; in vec4 side;
uniform vec3 uEye, uRight, uUp, uFwd; uniform vec4 uLens;
out vec3 vAt; out vec4 vLook; out float vFar;
void main() {
  vec3 d = position - uEye; float w = dot(d, uFwd);
  vAt = position; vLook = side; vFar = w;
  gl_Position = vec4(dot(d, uRight) * uLens.x, dot(d, uUp) * uLens.y, w * uLens.z + uLens.w, w);
}`;
const HEAD = `precision highp float;
in vec3 vAt; in vec4 vLook; in float vFar; out vec4 outColor;
uniform vec3 uHaze; uniform float uHalf, uDist, uNight;
const vec3 LAMP = vec3(1.0, 0.72, 0.34);
// Abends erst warm, dann blau und dunkel
vec3 dusk(vec3 c) { return c * (uNight < 0.5 ? mix(vec3(1.0), vec3(0.88, 0.62, 0.52), uNight * 2.0) : mix(vec3(0.88, 0.62, 0.52), vec3(0.25, 0.32, 0.50), uNight * 2.0 - 1.0)); }
vec3 air(vec3 c) {
  float rim = smoothstep(uHalf * 0.9, uHalf * 2.9, length(vAt.xy)), far = 1.0 - exp(-max(0.0, vFar - uDist) * 0.035);
  return mix(c, uHaze, max(rim, far));
}`;
const HOUSE = `${HEAD}
void main() {
  vec3 c = vLook.rgb, glow = vec3(0.0); float kind = floor(vLook.a + 0.5);
  float fine = 1.0 - smoothstep(0.003, 0.011, length(fwidth(vAt)));
  if (kind < 0.5) c *= 1.0 - 0.13 * fine * step(0.6, fract(vAt.z / 0.0085));
  else if (kind < 3.5 && kind > 2.5) { vec3 q = floor(vAt / 0.011); c *= 1.0 + fine * (0.42 * fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453) - 0.24); }
  else if (kind < 2.5 || kind > 4.5) {
    vec3 n = normalize(cross(dFdx(vAt), dFdy(vAt)));
    float u = dot(vAt.xy, normalize(vec2(-n.y, n.x) + 1e-5));
    if (kind < 1.5 || kind > 4.5) {
      vec2 f = fract(vec2(u / 0.03, vAt.z / 0.036 + 0.1));
      float pane = step(0.34, f.x) * step(f.x, 0.66) * step(0.38, f.y) * step(f.y, 0.8);
      if (kind > 4.5) {
        // Fachwerk: Ständer und Riegel, in jedem dritten Feld eine Strebe
        vec2 at = floor(vec2(u / 0.03, vAt.z / 0.036 + 0.1)); float dice = fract(sin(dot(at, vec2(39.35, 11.13))) * 24634.63);
        float beam = max(max(step(f.x, 0.11), step(f.y, 0.13)), step(0.66, dice) * step(abs(f.x - (dice > 0.83 ? f.y : 1.0 - f.y)), 0.09)); pane *= step(dice, 0.66);
        c = mix(c * mix(1.0, 0.86, 1.0 - fine), vec3(0.34, 0.23, 0.16) * (0.7 + 0.5 * c.g), beam * 0.85 * fine);
      }
      c = mix(c, vec3(0.20, 0.24, 0.30), pane * 0.75 * fine);
      // Hinter manchen Fenstern brennt Licht. Von weitem bleibt davon ein Schimmer auf der Wand.
      vec2 cell = floor(vec2(u / 0.03, vAt.z / 0.036 + 0.1)); float on = step(0.52, fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453));
      glow = LAMP * smoothstep(0.25, 0.7, uNight) * mix(0.30, pane * on, fine);
      c *= 1.0 - 0.16 * fine * step(f.y, 0.08);
    } else {
      float row = floor(vAt.z / 0.014); vec2 f = fract(vec2(u / 0.03 + 0.5 * mod(row, 2.0), vAt.z / 0.014));
      c *= 1.0 - 0.14 * fine * max(step(f.x, 0.08), step(f.y, 0.14));
    }
    c *= mix(0.72, 1.0, smoothstep(0.0, 0.05, vAt.z));
  }
  outColor = vec4(air(dusk(c) + glow), 1.0);
}`;
/** Weiches Rauschen von 0 bis 1 */
const WAVE = `float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec4 k = fract(sin(vec4(dot(i, vec2(12.9898, 78.233)), dot(i + vec2(1.0, 0.0), vec2(12.9898, 78.233)), dot(i + vec2(0.0, 1.0), vec2(12.9898, 78.233)), dot(i + 1.0, vec2(12.9898, 78.233)))) * 43758.5453); return mix(mix(k.x, k.y, f.x), mix(k.z, k.w, f.x), f.y); }`;
const FLOOR = `${HEAD}
uniform sampler2D uPlan; uniform float uReach; uniform vec3 uEye, uSky;
${WAVE}
void main() {
  vec2 uv = vAt.xy / (2.0 * uHalf) + 0.5;
  // Jenseits des Plans geht das Land gespiegelt und verschwommen weiter, bis es im Dunst verschwindet
  vec2 over = max(abs(uv - 0.5) - 0.5, 0.0); uv = 1.0 - abs(1.0 - mod(uv, 2.0));
  vec3 c = texture(uPlan, uv, 5.0 * smoothstep(0.0, 0.25, max(over.x, over.y))).rgb;
  // Wasser: Der Plan malt es blau. Flach betrachtet spiegelt es den Himmel, dazu kleine Wellen.
  float wet = smoothstep(0.12, 0.22, c.b - c.r) * smoothstep(0.02, 0.06, c.b - c.g);
  vec3 mirror = vec3(0.0);
  if (wet > 0.0) {
    vec3 look = normalize(vAt - uEye); float near = 1.0 - smoothstep(0.004, 0.02, length(fwidth(vAt.xy))), bump = (wave(vAt.xy * vec2(60.0, 110.0)) + wave(vAt.xy * vec2(-95.0, 140.0) + 7.0) - 1.0) * near;
    float graze = pow(1.0 - clamp(-look.z + 0.12 * bump, 0.0, 1.0), 3.0); c *= 1.0 + 0.10 * bump; mirror = mix(uSky, uHaze, 0.45) * (0.10 + 0.75 * graze) + vec3(1.0, 0.95, 0.85) * smoothstep(0.62, 0.9, bump) * 0.35 * (1.0 - uNight);
  }
  // Laternen: helle Straßen und Plätze der Stadt leuchten nachts warm
  float lane = smoothstep(0.80, 0.90, min(c.r, c.g)) * (1.0 - smoothstep(uReach * 0.75, uReach, length(vAt.xy))) * smoothstep(0.3, 0.9, uNight);
  outColor = vec4(air(mix(dusk(c), dusk(c) * 0.72 + mirror, wet) + LAMP * lane * 0.55), 1.0);
}`;
const AIR = `precision highp float;
in vec3 vAt; out vec4 outColor;
uniform vec3 uRight, uUp, uFwd, uHaze, uSky; uniform vec4 uLens; uniform float uNight;
${WAVE}
void main() {
  vec3 d = normalize(uFwd + uRight * vAt.x / uLens.x + uUp * vAt.y / uLens.y);
  vec3 g = d * 90.0, i = floor(g); float dice = fract(sin(dot(i, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
  float star = step(0.985, dice) * smoothstep(0.42, 0.1, length(fract(g) - 0.5)) * smoothstep(0.7, 1.0, uNight) * smoothstep(0.02, 0.2, d.z);
  vec3 c = mix(uHaze, uSky, smoothstep(0.0, 0.42, d.z)) + star * 0.8;
  if (d.z > 0.0) {
    // Wolken als flache Schicht, zum Horizont hin gedrängt
    vec2 p = d.xy / (d.z + 0.12) * 1.5; float t = 0.0, k = 0.55, s = 0.0; for (int i = 0; i < 5; i++) { t += k * wave(p); s += k * wave(p + vec2(-0.16, 0.10)); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; k *= 0.5; }
    float body = smoothstep(0.52, 0.72, t) * smoothstep(0.01, 0.10, d.z), bright = clamp(0.65 + 2.2 * (t - s), 0.0, 1.0);
    vec3 day = mix(vec3(0.78, 0.83, 0.88), vec3(1.0), bright), eve = mix(vec3(0.62, 0.45, 0.55), vec3(1.0, 0.76, 0.56), bright), dark = mix(vec3(0.07, 0.10, 0.18), vec3(0.17, 0.22, 0.33), bright);
    c = mix(c, uNight < 0.5 ? mix(day, eve, uNight * 2.0) : mix(eve, dark, uNight * 2.0 - 1.0), body * 0.85);
  }
  outColor = vec4(c, 1.0);
}`;
const FULL = `in vec3 position; out vec3 vAt; void main() { vAt = position; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Town3d {
  readonly kit: Kit;
  private house: Program; private floor: Program; private air: Program;
  /** 0 = Tag, 0,5 = Abend, 1 = Nacht */
  night = 0;
  private reach = 4;
  private mesh?: Mesh; private plan?: Texture; private half = 8;
  private plane: Mesh; private screen: Mesh; private target?: FlatTarget;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.kit = new Kit(canvas);
    const { gl } = this.kit;
    this.house = new Program(gl, VERT, HOUSE); this.floor = new Program(gl, VERT, FLOOR); this.air = new Program(gl, FULL, AIR);
    const big = 60; this.plane = this.kit.mesh(new Float32Array([-big, -big, 0, big, -big, 0, big, big, 0, -big, -big, 0, big, big, 0, -big, big, 0]), 3, new Float32Array(24));
    this.screen = this.kit.mesh(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3);
  }
  /** `picture` zeigt den Boden von -half bis half */
  build(plan: Plan, needle: boolean, picture: HTMLCanvasElement, half: number) {
    const m = townMesh(plan, needle), { gl } = this.kit, more = gl.getExtension('EXT_texture_filter_anisotropic');
    this.kit.drop(this.mesh, this.plan);
    this.mesh = this.kit.mesh(m.at, 3, m.look); this.plan = this.kit.picture(picture); this.half = half; this.reach = plan.reach;
    if (more) gl.texParameterf(gl.TEXTURE_2D, more.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(more.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number));
  }
  /** `h` in Bildpunkten der Kamera, die Fläche selbst darf feiner sein */
  draw(c: TownCam, h: number, w = this.canvas.width, H = this.canvas.height) {
    if (!this.mesh || !this.plan) return;
    const { kit } = this, { gl } = kit;
    if (this.target?.w !== w || this.target.h !== H) { kit.drop(this.target); this.target = kit.flat(w, H, 4); }
    const { right, up, fwd } = axes(c), dist = (FOCAL * h) / c.zoom, near = Math.max(0.02, dist * 0.08), far = dist * 3 + 60;
    const all = { uEye: eyeOf(c, h, fwd), uRight: right, uUp: up, uFwd: fwd, uLens: [(2 * FOCAL * H) / w, 2 * FOCAL, (far + near) / (far - near), (-2 * far * near) / (far - near)], uHaze: blend([[0.87, 0.9, 0.9], [0.95, 0.72, 0.55], [0.09, 0.13, 0.24]], this.night), uSky: blend([[0.47, 0.66, 0.82], [0.42, 0.42, 0.62], [0.02, 0.04, 0.11]], this.night), uNight: this.night, uReach: this.reach, uHalf: this.half, uDist: dist, uPlan: this.plan };
    kit.target(this.target.multi!.frame, w, H);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    this.air.use(all); kit.draw(this.screen);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clear(gl.DEPTH_BUFFER_BIT);
    this.house.use(all); kit.draw(this.mesh);
    this.floor.use(all); kit.draw(this.plane);
    gl.disable(gl.DEPTH_TEST);
    kit.resolve(this.target);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.target.frame); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    gl.blitFramebuffer(0, 0, w, H, 0, 0, w, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  }
  /** Gibt die Grafikkarte wieder frei. Browser erlauben nur wenige Zeichner nebeneinander. */
  close() { this.kit.close(); }
}
