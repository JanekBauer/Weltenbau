/**
 * Gezeichneter Lauf der Flüsse. Die Karte verbiegt die geraden Kanten der Zellen (`bend` im Shader). Früher wurde der Fluss mit verbogen.
 * Wo sich die Verbiegung überschlägt, zerfiel er dabei in Ringe und lose Stücke. Hier läuft die Rechnung andersherum:
 * Jeder Punkt des Laufs wird einmal dorthin gelegt, wo die Karte sein Tal zeigt. So bleibt jeder Fluss eine einzige Linie,
 * und Zeichnung, Hervorhebung und Antippen benutzen dieselbe. Wird nie gespeichert.
 */
import { mulberry32 } from './random';
import { RIVER, type Rivers } from './rivers';
import { RADIUS_KM, type Sphere } from './sphere';
import { add, clamp, dot, eastNorth, norm, scale, smooth, sub, type Vec3 } from './vec';

/** Würfel der Zufallswerte mit 64 Stufen je Kante, den auch der Shader benutzt */
export const NOISE_SIZE = 64;
let block: Uint8Array | undefined;
export function noiseBlock(): Uint8Array {
  if (!block) { const r = mulberry32(4711); block = new Uint8Array(NOISE_SIZE ** 3 * 4); for (let i = 0; i < block.length; i++) block[i] = r() * 256; }
  return block;
}
/** Dasselbe wie `noise` im Shader: vier weiche Zufallswerte von -1 bis 1 */
export function noise(x: number, y: number, z: number, out: number[] = []): number[] {
  const B = noiseBlock(), i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (f: number) => f * f * (3 - 2 * f), a = s(x - i), b = s(y - j), c = s(z - k);
  out[0] = out[1] = out[2] = out[3] = -1;
  for (let q = 0; q < 8; q++) {
    const u = q & 1, v = (q >> 1) & 1, w = q >> 2, g = ((u ? a : 1 - a) * (v ? b : 1 - b) * (w ? c : 1 - c) * 2) / 255, at = ((((k + w) & 63) * 64 + ((j + v) & 63)) * 64 + ((i + u) & 63)) * 4;
    for (let m = 0; m < 4; m++) out[m] += B[at + m] * g;
  }
  return out;
}
/** Dreht wie `TURN` im Shader */
export const turn = (d: Vec3): Vec3 => [-0.8 * d[1] - 0.6 * d[2], 0.8 * d[0] + 0.36 * d[1] - 0.48 * d[2], 0.6 * d[0] - 0.48 * d[1] + 0.64 * d[2]];
/** Dasselbe wie im Shader: mal glatte, mal zerklüftete Gegend */
export function wildness(d: Vec3): number { const q = turn(d); return 0.45 + 1.1 * smooth(-0.25, 0.45, noise(q[0] * 2.3 + 3, q[1] * 2.3 + 3, q[2] * 2.3 + 3)[0]); }
/** Dasselbe wie `bend(d, wildness(d))` im Shader: die Stelle im Zellnetz, die die Karte bei `d` zeigt. `cell` ist die Breite einer Zelle in Radiant. */
export function bend(d: Vec3, cell: number): Vec3 {
  const q = turn(d), t = turn(q), k = 0.9 / cell, f = k * 2.3, wild = Math.min(wildness(d), 1);
  const a = noise(q[0] * k, q[1] * k, q[2] * k), b = noise(t[0] * f + 7, t[1] * f + 7, t[2] * f + 7), s = cell * wild;
  return norm([d[0] + (a[1] * 0.55 + b[1] * 0.17) * s, d[1] + (a[2] * 0.55 + b[2] * 0.17) * s, d[2] + (a[3] * 0.55 + b[3] * 0.17) * s]);
}
/** Umkehrung von `bend`: wo die Karte die Stelle `to` des Zellnetzes zeigt. Die Suche beginnt bei `from`, damit Nachbarpunkte beieinander bleiben. */
export function unbend(to: Vec3, cell: number, from: Vec3 = to): Vec3 {
  let d = from, best = from, least = Infinity;
  for (let i = 0; i < 14; i++) {
    const b = bend(d, cell), x = to[0] - b[0], y = to[1] - b[1], z = to[2] - b[2], miss = Math.hypot(x, y, z);
    if (miss < least) { least = miss; best = d; }
    if (miss < 0.01 * cell) break;
    d = norm([d[0] + 0.75 * x, d[1] + 0.75 * y, d[2] + 0.75 * z]);
  }
  return best;
}
/** Wie `unbend`, sucht aber auch dort weiter, wo sich die Verbiegung überschlägt: Ein Urbild gibt es immer, nur läuft die einfache Suche
 *  manchmal daran vorbei. Dann sucht ein Newton-Verfahren von Stellen rund um das Ziel aus. Für einzelne Punkte wie die Mitte eines Sees;
 *  Linien nehmen `unbend`, sonst springen sie. */
export function seenAt(to: Vec3, cell: number): Vec3 {
  const off = (d: Vec3): Vec3 => { const b = bend(d, cell); return [b[0] - to[0], b[1] - to[1], b[2] - to[2]]; };
  let best = unbend(to, cell), least = Math.hypot(...off(best));
  const [e, n] = eastNorth(to), h = 1e-3 * cell;
  for (let s = 0; s < 49 && least >= 0.02 * cell; s++) {
    // Startpunkte auf Ringen um das Ziel, von innen nach außen
    const ring = s && 1 + ((s - 1) >> 3), turnBy = ((s - 1) & 7) * (Math.PI / 4) + ring * 0.4, r = ring * 0.3 * cell;
    let d = norm(add(to, add(scale(e, r * Math.cos(turnBy)), scale(n, r * Math.sin(turnBy))))), f = off(d);
    for (let i = 0; i < 12; i++) {
      const miss = Math.hypot(...f);
      if (miss < least) { least = miss; best = d; }
      if (miss < 0.01 * cell) break;
      const [x, y] = eastNorth(d), u = scale(sub(off(norm(add(d, scale(x, h)))), f), 1 / h), v = scale(sub(off(norm(add(d, scale(y, h)))), f), 1 / h);
      const uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), det = uu * vv - uv * uv;
      if (!(Math.abs(det) > 1e-9)) break;
      let a = (uv * dot(v, f) - vv * dot(u, f)) / det, b = (uv * dot(u, f) - uu * dot(v, f)) / det;
      // Kein Schritt weiter als eine Drittelzelle, sonst schießt er über die Falte hinaus
      const long = Math.hypot(a, b) / (0.33 * cell);
      if (long > 1) { a /= long; b /= long; }
      d = norm(add(d, add(scale(x, a), scale(y, b))));
      f = off(d);
    }
  }
  return best;
}

/** Biegt das letzte Stück eines Nebenflusses so, dass es schräg flussabwärts in die Richtung `onto` mündet. Quelle und Mündung bleiben.
 *  Kommt der Fluss dem Hauptfluss entgegen, bleibt er, wie er ist, sonst entstünde ein Haken. */
function merge(line: Vec3[], onto: Vec3): Vec3[] {
  const n = line.length - 1, k = Math.min(n - 1, STEPS), a = line[n - k], b = line[n], way = sub(b, a), len = Math.hypot(...way);
  if (!(len > 0) || dot(way, onto) < -0.25 * len) return line;
  const knee = sub(b, scale(onto, 0.3 * len));
  return line.map((p, i) => {
    if (i <= n - k || i === n) return p;
    const t = (i - (n - k)) / k;
    return norm(add(add(scale(a, (1 - t) ** 2), scale(knee, 2 * t * (1 - t))), scale(b, t * t)));
  });
}

/** Rundet scharfe Knicke aus: Wo die Linie an einem Punkt um mehr als rund 25 Grad abbiegt, rücken er und seine Nachbarn zur Mitte, bis es passt. Der Rest bleibt, wie er ist. */
function ease(line: Vec3[]): Vec3[] {
  const last = line.length - 1;
  for (let r = 0; r < 40; r++) {
    const near = new Set<number>();
    for (let i = 1; i < last; i++) {
      const u = sub(line[i], line[i - 1]), v = sub(line[i + 1], line[i]);
      if (dot(u, v) < 0.9 * Math.hypot(...u) * Math.hypot(...v)) for (let j = Math.max(1, i - 2); j <= Math.min(last - 1, i + 2); j++) near.add(j);
    }
    if (!near.size) break;
    line = line.map((p, i) => (near.has(i) ? norm(add(scale(p, 2), add(line[i - 1], line[i + 1]))) : p));
  }
  return line;
}

/** Punkte je Zelle */
export const STEPS = 8;
export interface Strand {
  /** Zellen von der Quelle bis zur Mündung, ohne das Ziel. Eine Salzpfanne, in der er versiegt, gehört dazu. */ cells: number[];
  /** Linie von der Quelle bis ins Ziel, `STEPS` Punkte je Zelle. Punkt `i * STEPS` gehört zu Zelle `i`. */ line: Vec3[];
  /** So viele Punkte liegen an Land. Dahinter führt die Linie noch ein Stück ins Meer, damit an der Küste keine Lücke bleibt. */ shore: number;
  /** Höhe des Wassers über dem Meer in m an jedem Punkt der Linie, zur Mündung hin nie höher. Die Karte legt das Land am Ufer auf diese Höhe. */ level: Float32Array;
  /** Zuläufe aus Seen auf Meereshöhe: von der Mitte des Sees bis zum Punkt `at` der Linie. Nur zum Zeichnen. */
  inlets: { line: Vec3[]; at: number; flow: number }[];
}
const known = new WeakMap<Rivers, Strand[]>();
/** Alle Flüsse einer Welt, der wasserreichste zuerst. An jeder Mündung zweier Arme gibt der wasserreichere den Lauf vor, der andere endet genau auf dessen Linie. */
export function strandsOf(S: Sphere, height: ArrayLike<number>, sea: number, R: Rivers): Strand[] {
  let out = known.get(R);
  if (out) return out;
  const { to, flow, order, carve } = R, cell = Math.sqrt((4 * Math.PI) / S.n), main = new Int32Array(S.n).fill(-1), river = (c: number) => flow[c] >= RIVER && height[c] > sea, ends: number[] = [];
  for (const c of order) if (river(c) && to[c] >= 0 && (main[to[c]] < 0 || flow[c] > flow[main[to[c]]])) main[to[c]] = c;
  for (const c of order) if (river(c) && (to[c] < 0 ? main[c] >= 0 : !(main[to[c]] === c && river(to[c])))) ends.push(c);
  // Abflüsse von Seen auf Meereshöhe: erste Landzelle und Zelle des Sees
  const source = new Map<number, number>(), where = new Map<number, Vec3>();
  for (const c of order) if (height[c] <= sea && to[c] >= 0 && river(to[c])) source.set(to[c], c);
  out = [];
  /** Fließrichtung an jeder Stelle, an der ein Nebenfluss münden kann */
  const ahead = new Map<number, Vec3>();
  // Ein Nebenfluss kommt nach dem Fluss, in den er mündet: von der Mündung her gesehen steht dessen Zelle weiter hinten in `order`
  for (const end of ends.reverse()) {
    const cells: number[] = [];
    for (let c = end; c >= 0 && river(c); c = main[c]) cells.push(c);
    cells.reverse();
    const goal = to[end], join = where.get(goal), knots = (goal >= 0 ? [...cells, goal] : cells).map((c) => S.at(c)), n = knots.length - 1, raw: Vec3[] = [];
    // Weicher Bogen durch die Nähe der Zellmitten (quadratische B-Splines), dann jeder Punkt an seine Stelle auf der Karte
    for (let i = 0; i < n * STEPS + 1; i++) {
      const k = Math.min(n, Math.round(i / STEPS)), t = i / STEPS - k, a = knots[Math.max(0, k - 1)], b = knots[k], c = knots[Math.min(n, k + 1)];
      const p = k === 0 || k === n ? norm(add(scale(b, 1 - Math.abs(t)), scale(k ? a : c, Math.abs(t)))) : norm(add(add(scale(a, 0.5 * (0.5 - t) ** 2), scale(b, 0.75 - t * t)), scale(c, 0.5 * (0.5 + t) ** 2)));
      raw.push(unbend(p, cell, raw.length ? raw[raw.length - 1] : undefined));
    }
    if (join) raw[raw.length - 1] = join;
    // Glätten: Was enger ist als eine halbe Zelle, war nur die Verbiegung. Die Enden bleiben.
    let line = raw;
    for (let r = 0; r < 14; r++) line = line.map((p, i) => (i && i < line.length - 1 ? norm(add(scale(p, 2), add(line[i - 1], line[i + 1]))) : p));
    // Ein Nebenfluss schwenkt in die Richtung ein, in die das Wasser weiterfließt
    const onto = join && ahead.get(goal);
    if (onto) line = merge(line, onto);
    // Windungen quer zum Lauf: stark im flachen Land, im Gebirge folgt er fast geradewegs seinem Tal. Quer und flacher als lang, darum kreuzt er sich nicht.
    line = line.map((p, i) => {
      const c = cells[Math.min(cells.length - 1, Math.round(i / STEPS))], fade = Math.min(1, (line.length - 1 - i) / 4, i / 3), flat = (1 - 0.8 * smooth(250, 1400, height[c] - sea)) * fade * cell;
      if (flat <= 0) return p;
      const along = norm(sub(line[i + 1], line[i - 1])), side: Vec3 = [p[1] * along[2] - p[2] * along[1], p[2] * along[0] - p[0] * along[2], p[0] * along[1] - p[1] * along[0]];
      // Bogen von gut einer Zelle Länge, Takt und Stärke schwanken, damit es nicht nach Welle aussieht
      const q = turn(p), f = 2.2 / cell, a = noise(q[0] * f + 11, q[1] * f + 11, q[2] * f + 11), sway = Math.sin((i * 2 * Math.PI) / 11 + 5 * a[1] + cells[0]) * (0.11 + 0.08 * a[2]) + 0.1 * a[3];
      return norm(add(p, scale(side, sway * flat)));
    });
    cells.forEach((c, i) => { const j = Math.min(i * STEPS + 1, line.length - 1); ahead.set(c, norm(sub(line[Math.min(j + 4, line.length - 1)], line[j]))); });
    // Ecken, die dabei an dicht liegenden Punkten entstehen, wieder ausrunden
    for (let r = 0; r < 2; r++) line = line.map((p, i) => (i && i < line.length - 1 ? norm(add(scale(p, 2), add(line[i - 1], line[i + 1]))) : p));
    line = ease(line);
    cells.forEach((c, i) => where.set(c, line[Math.min(i * STEPS + 1, line.length - 1)]));
    const up = height[end] + carve[end] - sea, down = sea - height[goal], coast = goal >= 0 && height[goal] <= sea ? clamp(up / (up + down || 1), 0.4, 1) : 1;
    const level = new Float32Array(line.length), bed = [...cells, ...(goal >= 0 ? [goal] : [])].map((c) => Math.max(0, height[c] + carve[c] - sea));
    for (let i = 0, low = Infinity; i < level.length; i++) { const k = Math.min(bed.length - 1, Math.floor(i / STEPS)), l = Math.min(bed.length - 1, k + 1); level[i] = low = Math.min(low, bed[k] + (bed[l] - bed[k]) * (i / STEPS - k)); }
    const inlets: Strand['inlets'] = [];
    cells.forEach((c, i) => {
      const lake = source.get(c), at = i ? Math.min(i * STEPS + 1, line.length - 1) : 0;
      if (lake === undefined || (i && flow[lake] < RIVER)) return;
      const from = S.at(lake), goal = bend(line[at], cell), way: Vec3[] = [];
      for (let j = 0; j < STEPS; j++) way.push(unbend(norm(add(scale(from, 1 - j / STEPS), scale(goal, j / STEPS))), cell, way[j - 1]));
      inlets.push({ line: [...way, line[at]], at, flow: Math.min(flow[lake], flow[c]) });
    });
    out.push({ cells, line, level, inlets, shore: Math.min(line.length, Math.round((n - 1 + coast) * STEPS) + 1) });
  }
  out.sort((a, b) => flow[b.cells[b.cells.length - 1]] - flow[a.cells[a.cells.length - 1]]);
  known.set(R, out);
  return out;
}
/** Länge einer Linie in km */
export const lineKm = (l: Vec3[]) => l.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1], p[2] - l[i - 1][2]) * RADIUS_KM : 0), 0);
