/** Rundflug über einer Reise: Das Relief folgt dem Weg, der Blick geht nach vorn */
import type { Journey } from '../core/history/travel';
import { add, cross, dot, eastNorth, norm, scale, toLonLat, type Vec3 } from '../core/vec';
import type { Camera } from '../view/camera';

const STEPS = 240, KM = 6371;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Flight {
  /** Wo der Reisende gerade ist */
  at: Vec3;
  sea = false;
  /** Schaut der Reisende im Bild nach links? */
  left = false;
  private path: { at: Vec3; sea: boolean }[] = [];
  private soft: Vec3[];
  private time = 0;
  private readonly span: number;
  constructor(private cam: Camera, j: Journey) {
    const pts = j.pts, far = [0], gap = (a: Vec3, b: Vec3) => Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));
    for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + gap(pts[i - 1].at, pts[i].at));
    const all = far[far.length - 1];
    for (let i = 0, k = 0; i <= STEPS; i++) {
      const want = (all * i) / STEPS;
      while (k < pts.length - 2 && far[k + 1] < want) k++;
      const t = Math.min(1, Math.max(0, (want - far[k]) / Math.max(1e-9, far[k + 1] - far[k])));
      this.path.push({ at: norm(add(scale(pts[k].at, 1 - t), scale(pts[k + 1].at, t))), sea: pts[k + 1].sea });
    }
    // Die Kamera schneidet die Ecken des Weges ab
    const near = 14;
    this.soft = this.path.map((_, i) => { let v: Vec3 = [0, 0, 0]; for (let d = -near; d <= near; d++) v = add(v, scale(this.path[Math.max(0, Math.min(STEPS, i + d))].at, near + 1 - Math.abs(d))); return norm(v); });
    this.span = Math.max(8, Math.min(50, (all * KM) / 210)) * 1000;
    this.at = this.path[0].at;
  }
  /** Fliegt um `gap` Millisekunden weiter. Falsch, sobald das Ziel erreicht und kurz betrachtet ist. */
  step(gap: number): boolean {
    const c = this.cam;
    this.time += gap;
    // Erst einschwenken, dann aufbrechen
    const t = Math.max(0, Math.min(1, (this.time - 1300) / this.span)), p = t * STEPS, i = Math.min(STEPS - 1, Math.floor(p)), k = p - i;
    const mid = (l: Vec3[]) => norm(add(scale(l[i], 1 - k), scale(l[i + 1], k))), here = mid(this.soft), next = this.soft[Math.min(STEPS, i + 12)], last = this.soft[Math.max(0, i - 6)];
    this.at = norm(add(scale(this.path[i].at, 1 - k), scale(this.path[i + 1].at, k))); this.sea = this.path[i + 1].sea;
    const [e, n] = eastNorth(here), way = add(next, scale(last, -1)), yaw = Math.atan2(dot(way, e), dot(way, n)), [lon, lat] = toLonLat(here), soft = 1 - Math.exp(-gap / 420), slow = 1 - Math.exp(-gap / 1100);
    c.lon += wrap(lon - c.lon) * soft; c.lat += (lat - c.lat) * soft; c.scale *= Math.exp(Math.log(3200 / c.scale) * soft);
    c.yaw = wrap(c.yaw + wrap(yaw - c.yaw) * slow); c.tilt += (1.12 - c.tilt) * soft;
    c.limit();
    const a = this.path[Math.min(STEPS, i + 3)].at, s = c.toScreen(this.path[i].at), q = c.toScreen(a);
    if (s && q && Math.abs(q[0] - s[0]) > 1.5) this.left = q[0] < s[0];
    return this.time < 1300 + this.span + 1600;
  }
}
