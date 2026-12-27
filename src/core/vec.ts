export type Vec3 = [number, number, number];
/** 3×3-Matrix, zeilenweise. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

export const D2R = Math.PI / 180;
export const R2D = 180 / Math.PI;

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const norm = (a: Vec3): Vec3 => {
  const l = len(a);
  return l > 1e-12 ? scale(a, 1 / l) : [0, 1, 0];
};

/** Drehung um die Achse `w`; der Winkel ist die Länge von `w` in Radiant. */
export function rotation(w: Vec3): Mat3 {
  const a = len(w);
  if (a < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const [x, y, z] = scale(w, 1 / a), c = Math.cos(a), s = Math.sin(a), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y,
    t * x * y + s * z, t * y * y + c, t * y * z - s * x,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}
export const apply = (m: Mat3, v: Vec3): Vec3 => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];

/** Länge und Breite (Radiant) zu Richtung. y zeigt zum Nordpol, z zu Länge 0. */
export const fromLonLat = (lon: number, lat: number): Vec3 =>
  [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
export const toLonLat = (v: Vec3): [number, number] =>
  [Math.atan2(v[0], v[2]), Math.asin(clamp(v[1], -1, 1))];
/** Einheitsvektoren nach Osten und Norden an einem Punkt der Kugel. */
export function eastNorth(v: Vec3): [Vec3, Vec3] {
  const [lon] = toLonLat(v);
  const e: Vec3 = [Math.cos(lon), 0, -Math.sin(lon)];
  return [e, cross(v, e)];
}
