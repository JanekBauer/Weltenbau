/**
 * Alle Flusslinien in einer Tabelle für den Shader, mit einem Raster auf den sechs Seiten eines Würfels. Jedes Feld nennt die Bögen, deren Fluss es berührt.
 * So rechnet die Karte aus der Nähe den genauen Abstand zu jedem Fluss. Ein Bild mit dem nächsten Fluss je Texel reicht dafür nicht: An Mündungen und in
 * engen Kehren liegen mehrere Läufe in einem Texel, daraus wurden Zacken oder Lücken.
 *
 * Aufbau in Vierergruppen: Kopf (Beginn des Rasters, Beginn der Listen), Punkte, Raster, Listen. Raster und Listen stehen dicht, vier Zahlen je Gruppe.
 * Seite `face` zählt wie in `nearRiver` im Shader: Achse mal zwei, dazu eins auf der Seite mit Minus.
 */
import { RADIUS_KM } from '../core/sphere';
import { clamp, type Vec3 } from '../core/vec';

/** Breite der Tabelle */
export const LINES_W = 2048;
/** Felder je Kante einer Würfelseite, rund 20 km */
export const LINES_GRID = 512;

export class LineTable {
  /** x, y, z und dahinter Größe (ganze Zahl bis 1000) mit Wasserfarbe (Bruch) */
  private dots: number[] = [0, 0, 0, 0];
  /** Mittlere Punkte aller Bögen */
  private arcs: number[] = [];

  /** `look` nennt je Punkt Größe von 0 bis 1 und Wasserfarbe von 0 bis 3 */
  add(line: Vec3[], look: (i: number) => [number, number]) {
    const put = (i: number) => { const [big, dye] = look(i); this.dots.push(...line[i], Math.round(big * 1000) + clamp(dye, 0, 3.9) / 4); };
    // Erster und letzter Punkt stehen doppelt, damit der Bogen genau dort endet
    put(0);
    for (let i = 0; i < line.length; i++) { this.arcs.push(this.dots.length / 4); put(i); }
    put(line.length - 1);
  }

  /** Die fertige Tabelle, aufgefüllt auf ganze Zeilen */
  build(): Float32Array {
    const { dots, arcs } = this, G = LINES_GRID, count = new Uint32Array(6 * G * G);
    /** Jede Berührung von Feld und Bogen, in der Reihenfolge der Bögen */
    const cells: number[] = [], owner: number[] = [], cell = (x: number) => Math.floor((x * 0.5 + 0.5) * G);
    for (const k of arcs) {
      const o = k * 4, big = Math.max(dots[o - 1], dots[o + 3], dots[o + 7]) * 0.003;
      // Halbe Breite in km, im kleinsten Maßstab, in dem die Tabelle voll gilt, und aus nächster Nähe (`riverWide` im Shader)
      const reach = Math.max((1.5 + 0.75 * big) * 2.8, 0.5 * (0.9 + 0.75 * 10 ** (0.45 * big)) + 4) / RADIUS_KM;
      for (let face = 0; face < 6; face++) {
        // Der Bogen liegt im Dreieck aus der Mitte davor, dem Punkt und der Mitte danach. Davon zählt das Rechteck auf der Seite des Würfels.
        const m = face >> 1, iz = o + m, ix = o + ((m + 1) % 3), iy = o + ((m + 2) % 3), sign = face & 1 ? -1 : 1;
        if (dots[iz] * sign <= 0.3) continue;
        let u0 = 9, u1 = -9, v0 = 9, v1 = -9;
        for (let q = -4; q <= 4; q += 4) {
          const z = (dots[iz] + dots[iz + q]) * sign, u = (dots[ix] + dots[ix + q]) / z, v = (dots[iy] + dots[iy + q]) / z;
          u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
        }
        // Zum Rand der Seite hin wird ein km auf ihr länger
        const far = reach * (1 + Math.max(u0 * u0, u1 * u1) + Math.max(v0 * v0, v1 * v1)) * 1.05;
        const x0 = Math.max(0, cell(u0 - far)), x1 = Math.min(G - 1, cell(u1 + far)), y0 = Math.max(0, cell(v0 - far)), y1 = Math.min(G - 1, cell(v1 + far));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = (face * G + y) * G + x; cells.push(c); owner.push(k); count[c]++; }
      }
    }
    // Platz 0 der Listen bleibt frei, denn 0 im Raster heißt: kein Fluss
    const grid = dots.length / 4, lists = grid + count.length / 4, next = new Uint32Array(count.length);
    let sum = 1;
    for (let i = 0; i < count.length; i++) { next[i] = sum; sum += count[i]; }
    const out = new Float32Array(Math.ceil((lists + Math.ceil(sum / 4)) / LINES_W) * LINES_W * 4);
    out.set(dots); out[0] = grid; out[1] = lists;
    for (let i = 0; i < count.length; i++) if (count[i]) out[grid * 4 + i] = next[i];
    // Der letzte Bogen einer Liste steht mit Minus
    cells.forEach((c, i) => { out[lists * 4 + next[c]++] = --count[c] ? owner[i] : -owner[i]; });
    return out;
  }
}
