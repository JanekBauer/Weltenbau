import { RADIUS_KM } from '../core/sphere';
import { R2D, add, clamp, cross, dot, eastNorth, fromLonLat, norm, scale as scaled, smooth, toLonLat, type Vec3 } from '../core/vec';

export type Mode = 'karte' | 'globus' | 'relief';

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
  /** Nur im Relief: Neigung aus der Senkrechten, in Radiant */
  tilt = 0.9;
  /** Himmelsrichtung, die im Bild oben liegt, in Radiant. Auf dem Globus ist das Norden, nur nahe den Polen darf sie abweichen. */
  yaw = 0;
  /** Höhe des gezeichneten Bodens über der Kugel in Erdradien, ohne Überhöhung */
  ground: (d: Vec3) => number = () => 0;
  /** Breite des ganzen Bildes, wenn diese Kamera nur eine Kachel davon malt */
  wide?: number;
  freeW = 1;
  freeH = 1;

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
    if (mode === 'relief') return this.freeH * 2.2;
    return mode === 'globus'
      ? Math.min(this.freeW, this.freeH) * 0.47
      : Math.max(this.freeW / (2 * PI), Math.min(this.freeH / PI, this.freeW / PI));
  }
  reset() { this.scale = this.fit(); this.limit(); }
  setMode(m: Mode) {
    if (m === this.mode) return;
    const whole = this.scale <= this.fit() * 1.15;
    // Auf dem Globus liegt Norden oben, auch wenn das Relief gedreht war
    if (m === 'globus') this.yaw = 0;
    this.mode = m;
    if (whole || m === 'relief') this.scale = Math.max(this.scale, this.fit());
    if (whole && m !== 'relief') this.scale = this.fit();
    this.limit();
  }
  limit() {
    const min = this.mode === 'relief' ? this.fit() : this.mode === 'globus' ? this.fit() * 0.6 : this.w / (2 * PI);
    this.scale = clamp(this.scale, min, 7000);
    this.tilt = clamp(this.tilt, 0.25, 1.25); this.yaw = wrap(this.yaw);
    this.lon = wrap(this.lon);
    let maxLat = 1.5;
    if (this.mode === 'globus') maxLat = 1.566;
    if (this.mode === 'karte') {
      // Karte nicht weiter schieben, als dass der Rand die Mitte der freien Fläche erreicht
      const half = this.freeH / 2 / this.scale;
      maxLat = half >= PI / 2 ? 0 : PI / 2 - half * 0.6;
    }
    this.lat = clamp(this.lat, -maxLat, maxLat);
    // Wer vom Pol wegfährt, hat nach und nach wieder Norden oben
    if (this.mode === 'globus') { const most = PI * this.polar; this.yaw = clamp(this.yaw, -most, most); }
  }
  /** 0 fern der Pole, 1 in ihrer Nähe: Dort dreht sich schon bei kleinen Schritten die Richtung nach Norden */
  private get polar() { return smooth(0.8, 1.2, Math.abs(this.lat)); }
  /** Streckung in Ost-West-Richtung: beim Hineinzoomen auf der Karte winkeltreu zur Bildmitte */
  get kx(): number {
    if (this.mode !== 'karte') return 1;
    const z = this.scale / ((this.wide ?? this.w) / (2 * PI));
    return 1 + (Math.max(0.12, Math.cos(this.lat)) - 1) * smooth(2, 6, z);
  }
  get kmPerPx() { return RADIUS_KM / this.scale; }

  /** Überhöhung im Relief: Ein hohes Gebirge bleibt in jeder Vergrößerung etwa gleich viele Bildpunkte hoch, aus der Nähe ragt es stärker auf. */
  get exaggeration() { const k = this.scale / 1000; return 42 * k ** -0.85 + (70 * k ** -0.68 - 42 * k ** -0.85) * smooth(0.8, 5.2, k); }
  /** Anteil der Überhöhung an einem Ort. Zum Horizont hin wird sie kleiner, siehe `LOWER` in `shaders.ts`. */
  private lower(d: Vec3, r: { c: Vec3; ahead: Vec3; dist: number; lift: number }) { return r.lift * (1 - 0.6 * smooth(0.25, 1, dot(add(d, scaled(r.c, -1)), r.ahead) / r.dist)); }
  private steady = false;
  private eyes?: { of: number[]; relief?: ReturnType<Camera['stand']>; globe?: [Vec3, Vec3, Vec3] };
  /** Solange `draw` ein Bild zeichnet, stehen Blick und Boden still. Auge und Achsen werden dann nur einmal berechnet statt für jeden Buchstaben und jedes Zeichen. */
  still(draw: () => void) { this.steady = true; this.eyes = undefined; try { draw(); } finally { this.steady = false; } }
  /** Zwischenspeicher für genau diesen Blick, außerhalb von `still` immer leer */
  private view() {
    const e = this.eyes, now = [this.lon, this.lat, this.scale, this.yaw, this.tilt, this.h];
    return this.steady && e && now.every((x, i) => x === e.of[i]) ? e : (this.eyes = { of: now });
  }
  /** Auge und Achsen der Reliefansicht. Längen in Erdradien. */
  relief() { const v = this.view(); return (v.relief ??= this.stand()); }
  private stand() {
    const c = fromLonLat(this.lon, this.lat), [e, n] = eastNorth(c), s = Math.sin(this.yaw), k = Math.cos(this.yaw);
    const right = add(scaled(e, k), scaled(n, -s)), ahead = add(scaled(e, s), scaled(n, k));
    const focal = this.h * 1.5, lift = this.exaggeration, dist = focal / this.scale, st = Math.sin(this.tilt), ct = Math.cos(this.tilt);
    const eye = add(scaled(c, 1 + this.ground(c) * lift + dist * ct), scaled(ahead, -dist * st));
    return { c, right, ahead, look: add(scaled(c, -ct), scaled(ahead, st)), up: add(scaled(c, st), scaled(ahead, ct)), eye, focal, dist, lift };
  }

  toDir(x: number, y: number): Vec3 | null {
    if (this.mode === 'relief') {
      const r = this.relief(), v = norm(add(add(scaled(r.look, r.focal), scaled(r.right, x - this.cx)), scaled(r.up, this.cy - y)));
      let at = r.c;
      for (let i = 0; i < 5; i++) {
        const R = 1 + this.ground(at) * this.lower(at, r), b = dot(r.eye, v), q = b * b - dot(r.eye, r.eye) + R * R;
        if (q < 0) return null;
        at = norm(add(r.eye, scaled(v, -b - Math.sqrt(q))));
      }
      return at;
    }
    const px = (x - this.cx) / this.scale, py = (this.cy - y) / this.scale;
    if (this.mode === 'karte') {
      const lat = this.lat + py;
      return Math.abs(lat) > PI / 2 ? null : fromLonLat(this.lon + px / this.kx, lat);
    }
    const r2 = px * px + py * py;
    if (r2 > 1) return null;
    const [c, e, n] = this.globe(), z = Math.sqrt(1 - r2);
    return [e[0] * px + n[0] * py + c[0] * z, e[1] * px + n[1] * py + c[1] * z, e[2] * px + n[2] * py + c[2] * z];
  }
  /** Bildpunkt einer Richtung oder null, wenn sie auf der Rückseite liegt */
  toScreen(d: Vec3, /** Meter über dem Boden, nur im Relief */ more = 0): [number, number] | null {
    if (this.mode === 'relief') {
      const r = this.relief();
      // Hinter dem Horizont: vor der teuren Frage nach der Höhe
      if (dot(d, r.eye) < 1) return null;
      const v = add(scaled(d, 1 + (this.ground(d) + more / (RADIUS_KM * 1000)) * this.lower(d, r)), scaled(r.eye, -1)), z = dot(v, r.look);
      if (z < r.dist * 0.05) return null;
      return [this.cx + (dot(v, r.right) * r.focal) / z, this.cy - (dot(v, r.up) * r.focal) / z];
    }
    if (this.mode === 'karte') {
      const [lon, lat] = toLonLat(d);
      return [this.cx + wrap(lon - this.lon) * this.kx * this.scale, this.cy - (lat - this.lat) * this.scale];
    }
    const [c, e, n] = this.globe();
    if (dot(d, c) < 0.03) return null;
    return [this.cx + dot(d, e) * this.scale, this.cy - dot(d, n) * this.scale];
  }
  /** Globus: Bildmitte, rechts und oben als Richtungen */
  globe() { const v = this.view(); return (v.globe ??= this.axes()); }
  private axes(): [Vec3, Vec3, Vec3] { const c = fromLonLat(this.lon, this.lat), [e, n] = eastNorth(c), s = Math.sin(this.yaw), k = Math.cos(this.yaw); return [c, add(scaled(e, k), scaled(n, -s)), add(scaled(e, s), scaled(n, k))]; }
  panBy(dx: number, dy: number) {
    if (this.mode !== 'karte') {
      const y = this.mode === 'relief' ? dy / Math.cos(this.tilt) : dy, s = Math.sin(this.yaw), k = Math.cos(this.yaw);
      [dx, dy] = [dx * k - y * s, y * k + dx * s];
    }
    const k = this.mode !== 'karte' ? Math.max(0.2, Math.cos(this.lat)) : this.kx;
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
      if (this.mode !== 'karte' && this.polar > 0) { this.roll(now, before); continue; }
      const [l0, b0] = toLonLat(before), [l1, b1] = toLonLat(now);
      this.lon += clamp(wrap(l0 - l1), -0.3, 0.3);
      this.lat += clamp(b0 - b1, -0.3, 0.3);
      this.limit();
    }
  }
  /** Rollt die Kugel auf kürzestem Weg, bis `to` dort liegt, wo jetzt `from` liegt. Über Länge und Breite gerechnet, würde sich das Bild am Pol im Kreis drehen. */
  private roll(from: Vec3, to: Vec3) {
    const axis = cross(from, to), s = Math.hypot(...axis), k = dot(from, to);
    if (s < 1e-12) return;
    const a = scaled(axis, 1 / s), turn = (v: Vec3): Vec3 => add(add(scaled(v, k), scaled(cross(a, v), s)), scaled(a, dot(a, v) * (1 - k)));
    const [c, , up] = this.axes(), top = turn(up);
    [this.lon, this.lat] = toLonLat(turn(c));
    this.limit();
    const [e, n] = eastNorth(fromLonLat(this.lon, this.lat));
    this.yaw += wrap(Math.atan2(dot(top, e), dot(top, n)) - this.yaw) * this.polar;
    this.limit();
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
