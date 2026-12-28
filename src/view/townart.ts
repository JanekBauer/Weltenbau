/** Was die Zeichnung einer Stadt aus dem Plan ableitet: Dächer mit First, Höhen, Schatten. Gilt für den Plan von oben und für die Stadt in 3D. */
import { W, middle, type Block, type P, type Plan } from '../core/history/cityplan';

/** Dachfarbe je Art des Viertels */
export const ROOF: Record<number, string> = { [W.Markt]: '#b5673f', [W.Tempel]: '#7b6aa8', [W.Burg]: '#6d7680', [W.Adelsviertel]: '#54719c', [W.Kaufleute]: '#c07a3e', [W.Handwerker]: '#b8704f', [W.Hafen]: '#8c7a5e', [W.Gerber]: '#9a7f45', [W.Kaserne]: '#7a4a45', [W.Wohnviertel]: '#c48663', [W.Armenviertel]: '#a08a76', [W.Park]: '#5b8f8a', [W.Friedhof]: '#8d938f', [W.Gelehrte]: '#4f8480', [W.Vorstadt]: '#bd8a62', [W.Feld]: '#b98a5a', [W.Wald]: '#b98a5a' };

/** Eine Dachfläche: Traufe unten, First oben. `up` sagt je Ecke, ob sie auf dem First liegt. */
export interface Facet { pts: P[]; up: boolean[]; /** Richtung, in die das Wasser abläuft */ fall: P }

const areaOf = (q: P[]) => { let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
/** Dieselbe Umlaufrichtung für alle Vielecke, sonst löschen sich überlappende Schatten aus. */
const turned = (q: P[]) => (areaOf(q) < 0 ? [...q].reverse() : q);
/** Fester Zufall aus der Lage, damit ein Haus beim Ändern der Stadt gleich aussieht */
export const lot = (p: P) => { const x = Math.sin(p[0] * 127.1 + p[1] * 311.7) * 43758.5453; return x - Math.floor(x); };

/** Legt über ein gewölbtes Vieleck ein Dach. Der First folgt der längsten Seite, an den Enden ist es abgewalmt oder steht der Giebel. */
export function roof(poly: P[], hip = 0.6): Facet[] {
  const q = turned(poly), n = q.length, c = middle(q);
  let ax = 1, ay = 0, most = 0;
  for (let i = 0; i < n; i++) { const a = q[i], b = q[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > most) { most = l; ax = (b[0] - a[0]) / l; ay = (b[1] - a[1]) / l; } }
  const along = q.map((p) => (p[0] - c[0]) * ax + (p[1] - c[1]) * ay), across = q.map((p) => (p[1] - c[1]) * ax - (p[0] - c[0]) * ay);
  const half = (Math.max(...across) - Math.min(...across)) / 2, mid = (Math.max(...across) + Math.min(...across)) / 2, from = Math.min(Math.min(...along) + half * hip, 0), to = Math.max(Math.max(...along) - half * hip, 0);
  const top = (t: number): P => [c[0] + ax * t - ay * mid * 0.5, c[1] + ay * t + ax * mid * 0.5], left = top(from), right = top(to), over = along.map((t) => t > 0);
  return q.map((a, i): Facet => {
    const j = (i + 1) % n, b = q[j], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, fall: P = [(b[1] - a[1]) / l, (a[0] - b[0]) / l], A = over[i] ? right : left;
    return over[i] === over[j] ? { pts: [a, b, A], up: [false, false, true], fall } : { pts: [a, b, over[j] ? right : left, A], up: [false, false, true, true], fall };
  });
}

/** Höhe der Wände in Einheiten des Plans. Die Häuser sind im Plan größer als in echt, also wächst die Höhe mit dem Grundriss. */
export function tall(b: Block): number {
  const size = Math.sqrt(Math.abs(areaOf(b.poly))), k = b.kind;
  if (k === W.Friedhof) return 0.02;
  if (b.step) return 0.085 * b.step + (b.step > 3 ? 0.03 : 0);
  if (b.great) return k === W.Burg ? 0.34 : k === W.Tempel ? 0.26 : k === W.Park ? 0.09 : 0.17;
  const f = k === W.Armenviertel || k === W.Vorstadt || k === W.Feld ? 0.36 : k === W.Adelsviertel || k === W.Kaufleute ? 0.62 : 0.48;
  return Math.min(0.13, Math.max(0.014, size * f)) * (0.8 + 0.4 * lot(b.poly[0]));
}

/** Umriss, der alle Punkte einschließt */
function hull(pts: P[]): P[] {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), side = (a: P, b: P, c: P) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const run = (l: P[]) => { const o: P[] = []; for (const p of l) { while (o.length > 1 && side(o[o.length - 2], o[o.length - 1], p) <= 0) o.pop(); o.push(p); } o.pop(); return o; };
  return [...run(s), ...run(s.reverse())];
}
/** Licht von links oben, wie auf Karten üblich */
const LIGHT: P = [-0.6, -0.8], SHADES = 7;

/** Schatten aller Häuser, Mauern und Bäume auf dem Boden. `light` zeigt zur Sonne, `long` ist die Länge je Höhe. */
export function shadows(plan: Plan, light: P, long: number, trees = false): Path2D {
  const out = new Path2D(), cast = (q: P[], h: number) => add(out, hull([...q, ...q.map((p): P => [p[0] - light[0] * h * long, p[1] - light[1] * h * long])]));
  for (const b of plan.blocks) cast(b.poly, tall(b));
  if (!trees) return out;
  const round = (x: number, y: number, r: number): P[] => Array.from({ length: 8 }, (_, i) => [x + r * Math.cos(i * 0.7854), y + r * Math.sin(i * 0.7854)]);
  for (const [x, y, r] of plan.trees) cast(round(x, y, r * 0.8), r * 1.7);
  for (const q of plan.walls) for (let i = 1; i < q.length; i++) if (Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]) > 0.01) cast([q[i - 1], q[i]], 0.15);
  for (const q of plan.keep) q.forEach((p, i) => cast([p, q[(i + 1) % q.length]], 0.13));
  for (const [x, y] of [...plan.towers, ...plan.keep.flat()]) cast(round(x, y, 0.07), 0.2);
  return out;
}

/** Schiffe neben den Stegen: Ort, Richtung des Bugs, Größe. Etwa jeder zweite Steg ist belegt, draußen liegt ab und zu eines vor Anker. */
export function ships(plan: Plan): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (const [a, b] of plan.piers) {
    const dice = lot(a), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u: P = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], turn = Math.atan2(u[1], u[0]), size = 0.09 + 0.07 * lot(b);
    if (dice < 0.6) out.push([b[0] - u[0] * size * 0.7 - u[1] * (size * 0.3 + 0.045), b[1] - u[1] * size * 0.7 + u[0] * (size * 0.3 + 0.045), turn, size]);
    if (dice > 0.8) { const d = 0.5 + 1.1 * lot([b[0], a[1]]); out.push([b[0] + u[0] * d, b[1] + u[1] * d, turn + 1.2 + dice * 3, size * 1.2]); }
  }
  return out;
}
/** Umriss eines Rumpfs, vorn spitz */
export const hullOf = ([x, y, a, s]: readonly number[], k = 1): P[] => ([[-0.9, -0.24], [0.35, -0.3], [1.05, 0], [0.35, 0.3], [-0.9, 0.24]] as P[]).map(([p, q]) => [x + (p * Math.cos(a) - q * Math.sin(a)) * s * k, y + (p * Math.sin(a) + q * Math.cos(a)) * s * k]);

export interface TownArt {
  /** Schatten aller Häuser */ shadow: Path2D;
  /** Dachflächen nach Helligkeit, mit der Farbe, die darüberkommt */ sides: { path: Path2D; tone: string }[];
  /** Häuser, die etwas heller oder dunkler gedeckt sind */ hues: { path: Path2D; tone: string }[];
  /** Firste */ ridge: Path2D;
  /** Bäume: Schatten, Krone, Licht */ trees: [Path2D, Path2D, Path2D];
}
const add = (path: Path2D, q: P[]) => { q.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1]))); path.closePath(); };

/** Einmal je Plan. Beim Schieben und Zoomen werden nur noch fertige Pfade gefüllt. */
export function townArt(plan: Plan): TownArt {
  const ridge = new Path2D(), sides = Array.from({ length: SHADES }, (_, i) => { const l = (i / (SHADES - 1)) * 2 - 1; return { path: new Path2D(), tone: l > 0 ? `rgba(255,240,205,${(l * 0.3).toFixed(2)})` : `rgba(30,22,44,${(-l * 0.36).toFixed(2)})` }; });
  const hues = ['rgba(60,20,10,.16)', 'rgba(255,220,150,.14)', 'rgba(70,80,90,.14)'].map((tone) => ({ path: new Path2D(), tone }));
  for (const b of plan.blocks) {
    const hue = Math.floor(lot(b.poly[1]) * 7);
    if (b.kind === W.Friedhof) continue;
    if (hue < hues.length) add(hues[hue].path, b.poly);
    for (const f of roof(b.poly)) {
      add(sides[Math.round(((f.fall[0] * LIGHT[0] + f.fall[1] * LIGHT[1] + 1) / 2) * (SHADES - 1))].path, f.pts);
      if (f.pts.length === 4) { ridge.moveTo(...f.pts[2]); ridge.lineTo(...f.pts[3]); }
    }
  }
  const trees: TownArt['trees'] = [new Path2D(), new Path2D(), new Path2D()], ball = (path: Path2D, x: number, y: number, r: number) => { path.moveTo(x + r, y); path.arc(x, y, r, 0, 7); };
  for (const [x, y, r] of plan.trees) { ball(trees[0], x - LIGHT[0] * r * 0.75, y - LIGHT[1] * r * 0.75, r); ball(trees[1], x, y, r); ball(trees[2], x + LIGHT[0] * r * 0.32, y + LIGHT[1] * r * 0.32, r * 0.5); }
  return { shadow: shadows(plan, LIGHT, 0.55), sides, hues, ridge, trees };
}
