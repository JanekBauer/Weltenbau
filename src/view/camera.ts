import { RADIUS_KM } from '../core/sphere';
import { R2D, clamp, cross, dot, eastNorth, fromLonLat, smooth, toLonLat, type Vec3 } from '../core/vec';

export type Mode = 'karte' | 'globus';

const PI = Math.PI;
const wrap = (a: number) => a - 2 * PI * Math.round(a / (2 * PI));

/** Gemeinsame Kamera für Karte und Globus. Ort und Maßstab bleiben beim Wechsel erhalten. */
export class Camera {
  mode: Mode = 'globus';
  lon = 0.3;
  lat = 0.25;
  /** Bildpunkte je Radiant im Bildzentrum */
  scale = 300;
  w = 1;
  h = 1;
  /** Bildmitte in CSS-Pixeln; verschoben, wenn Leisten Platz wegnehmen */
  cx = 0;
  cy = 0;
  private freeW = 1;
  private freeH = 1;

  /** `cover` ist die Höhe eines Blatts, das unten über der Karte liegt: Es rückt die Mitte nach oben, ohne zu verkleinern. */
  resize(w: number, h: number, pad: { l: number; r: number; t: number; b: number; cover?: number }) {
    const fresh = this.w === 1, zoom = this.scale / this.fit();
    this.w = w; this.h = h;
    this.freeW = Math.max(120, w - pad.l - pad.r); this.freeH = Math.max(120, h - pad.t - pad.b);
    this.cx = pad.l + this.freeW / 2; this.cy = pad.t + (this.freeH - (pad.cover ?? 0)) / 2;
    this.scale = this.fit() * (fresh ? 1 : zoom);
    this.limit();
  }
  /** Maßstab, bei dem die ganze Welt zu sehen ist */
  fit(mode = this.mode): number {
    return mode === 'globus'
      ? Math.min(this.freeW, this.freeH) * 0.47
      : Math.max(this.freeW / (2 * PI), Math.min(this.freeH / PI, this.freeW / PI));
  }
  reset() { this.scale = this.fit(); this.limit(); }
  setMode(m: Mode) {
    if (m === this.mode) return;
    const whole = this.scale <= this.fit() * 1.15;
    this.mode = m;
    if (whole) this.scale = this.fit();
    this.limit();
  }
  limit() {
    const min = this.mode === 'globus' ? this.fit() * 0.6 : this.w / (2 * PI);
    this.scale = clamp(this.scale, min, 5000);
    this.lon = wrap(this.lon);
    let maxLat = 1.5;
    if (this.mode === 'karte') {
      // Karte nicht weiter schieben, als dass der Rand die Mitte der freien Fläche erreicht
      const half = this.freeH / 2 / this.scale;
      maxLat = half >= PI / 2 ? 0 : PI / 2 - half * 0.6;
    }
    this.lat = clamp(this.lat, -maxLat, maxLat);
  }
  /** Streckung in Ost-West-Richtung: beim Hineinzoomen auf der Karte winkeltreu zur Bildmitte */
  get kx(): number {
    if (this.mode === 'globus') return 1;
    const z = this.scale / (this.w / (2 * PI));
    return 1 + (Math.max(0.12, Math.cos(this.lat)) - 1) * smooth(2, 6, z);
  }
  get kmPerPx() { return RADIUS_KM / this.scale; }

  toDir(x: number, y: number): Vec3 | null {
    const px = (x - this.cx) / this.scale, py = (this.cy - y) / this.scale;
    if (this.mode === 'karte') {
      const lat = this.lat + py;
      return Math.abs(lat) > PI / 2 ? null : fromLonLat(this.lon + px / this.kx, lat);
    }
    const r2 = px * px + py * py;
    if (r2 > 1) return null;
    const c = fromLonLat(this.lon, this.lat), [e, n] = eastNorth(c), z = Math.sqrt(1 - r2);
    return [e[0] * px + n[0] * py + c[0] * z, e[1] * px + n[1] * py + c[1] * z, e[2] * px + n[2] * py + c[2] * z];
  }
  /** Bildpunkt einer Richtung oder null, wenn sie auf der Rückseite liegt */
  toScreen(d: Vec3): [number, number] | null {
    if (this.mode === 'karte') {
      const [lon, lat] = toLonLat(d);
      return [this.cx + wrap(lon - this.lon) * this.kx * this.scale, this.cy - (lat - this.lat) * this.scale];
    }
    const c = fromLonLat(this.lon, this.lat);
    if (dot(d, c) < 0.03) return null;
    const [e, n] = eastNorth(c);
    return [this.cx + dot(d, e) * this.scale, this.cy - dot(d, n) * this.scale];
  }
  panBy(dx: number, dy: number) {
    const k = this.mode === 'globus' ? Math.max(0.2, Math.cos(this.lat)) : this.kx;
    this.lon -= dx / (this.scale * k);
    this.lat += dy / this.scale;
    this.limit();
  }
  /** Zoomt so, dass der Ort unter dem Zeiger dort bleibt. */
  zoomAt(x: number, y: number, factor: number) {
    const before = this.toDir(x, y);
    this.scale *= factor;
    this.limit();
    if (!before) return;
    for (let i = 0; i < 3; i++) {
      const now = this.toDir(x, y);
      if (!now) return;
      const [l0, b0] = toLonLat(before), [l1, b1] = toLonLat(now);
      this.lon += clamp(wrap(l0 - l1), -0.3, 0.3);
      this.lat += clamp(b0 - b1, -0.3, 0.3);
      this.limit();
    }
  }
  centerOn(d: Vec3) { [this.lon, this.lat] = toLonLat(d); this.limit(); }
}

/** Richtung (0° = Norden, im Uhrzeigersinn) und Tempo einer Bewegung an einem Ort. */
export function heading(c: Vec3, v: Vec3): { deg: number; speed: number } {
  const [e, n] = eastNorth(c), x = dot(v, e), y = dot(v, n);
  return { deg: (Math.atan2(x, y) * R2D + 360) % 360, speed: Math.hypot(x, y) };
}
export function fromHeading(c: Vec3, deg: number, speed: number): Vec3 {
  const [e, n] = eastNorth(c), a = deg / R2D, s = Math.sin(a) * speed, k = Math.cos(a) * speed;
  return [e[0] * s + n[0] * k, e[1] * s + n[1] * k, e[2] * s + n[2] * k];
}
/** Ort in `rad` Entfernung von `c` in Richtung der Bewegung `v` */
export function ahead(c: Vec3, v: Vec3, rad: number): Vec3 {
  const l = Math.hypot(...v) || 1, a = cross(c, v).map((x) => x / l) as Vec3, t = cross(a, c), k = Math.cos(rad), s = Math.sin(rad);
  return [c[0] * k + t[0] * s, c[1] * k + t[1] * s, c[2] * k + t[2] * s];
}
