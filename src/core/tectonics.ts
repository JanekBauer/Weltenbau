/**
 * Plattentektonik auf dem Kugelnetz.
 *
 * Übernommen aus dem alten Weltenbau (drift.js) und auf Kugelzellen umgestellt:
 * - Platten sind starr und drehen sich um die Kugelmitte.
 * - Kontinent schwimmt oben; Ozean gegen Ozean: die ältere, dichtere Platte taucht ab.
 * - Hebung an Gräben und bei Kollisionen, Verschmelzen, Slab-Pull und Aufbrechen in Anlehnung an
 *   Cortial et al. 2019, „Procedural Tectonic Planets“.
 * - Meerestiefe nach Alter des Bodens: Stein & Stein 1992 (GDH1).
 * Höhen sind Meter, Zeiten Millionen Jahre, Geschwindigkeiten cm pro Jahr.
 */
import { runs } from './powers';
import { fbm, hashStr, makeName, makeNoise, mulberry32, type Noise3, type Rand } from './random';
import { RADIUS_KM, type Sphere } from './sphere';
import { sample, type Template } from './template';
import { add, apply, clamp, cross, dot, eastNorth, len, norm, rotation, scale, smooth, sub, type Mat3, type Vec3 } from './vec';
import { EARTHLIKE, Cause, NO_PLATE, emptyFields, type Fields, type Params, type Plate, type World } from './world';

export const STEP_MYR = 5;
/** Üblicher Abstand der großen Querstörungen am Mittelozeanischen Rücken */
const FAULT_KM = 550;
/** Bruchzonen liegen so tief, als wäre ihr Boden um so viele Millionen Jahre älter */
const FAULT_AGE = 26;
/** So lange dehnt sich die Kruste nach einem Bruch höchstens, bevor sie reißt und Ozeanboden entsteht */
const STRETCH_MYR = 24;
/** 1 cm pro Jahr = 10 km je Million Jahre, als Winkel auf der Kugel */
export const CM_YR = 10 / RADIUS_KM;
const MAX_PLATES = 250;
const MAX_SPEED = 9;
/** Früheste Zeitpunkte, zu denen der Urkontinent aufreißt, in Mio. Jahren */
const RIFTS = [5, 30, 55, 80, 105, 135];
/** Weicht der Anteil des Landes so weit vom eingestellten ab, wirkt der Ausgleich an den Küsten voll */
const SLACK = 0.04;
/** Wie leicht eine Küstenzelle im Meer verschwindet, nach der Zahl ihrer Nachbarn im Meer. Vorsprünge gehen zuerst, so bleiben die Küsten glatt. */
const gnaw = (wet: number) => (wet >= 4 ? 0.3 : wet === 3 ? 0.15 : 0.03);
/** Tiefland liegt auf der Erde zur Hälfte unter 400 m. Was über dem Meer liegt, wird gestaucht, die Küste bleibt dabei, wo sie ist. */
const plains = (level: number) => (level <= 0 ? level : level * (0.52 + 0.48 * smooth(500, 2000, level)));
/** Wo die Kruste schon dick ist, staut sich der Druck und stapelt sie weiter auf: Hohes wächst schneller als der Rand. So entstehen Gipfelregionen statt gleich hoher Rücken. */
const stack = (h: number) => 0.8 + 0.85 * smooth(1500, 3500, h);
/** So viel wächst ein Gebirge in einem Schritt. `top` ist die Höhe, die die Kruste noch trägt, mehr als die Hälfte des Wegs dorthin geht nicht auf einmal. */
const pile = (up: number, h: number, top: number) => Math.min(up * stack(h) * clamp(1 - h / top, 0, 1), 0.5 * Math.max(0, top - h));
/** Ungefähre Höhe der Schneegrenze in Metern, `y` ist der Sinus der Breite: in den Tropen gut 5000 m, am Pol auf Meereshöhe */
const snowLine = (y: number) => 5200 * (1 - smooth(0.35, 1, Math.abs(y)));
/**
 * Anteil der Höhe, den Regen, Flüsse und Eis in 5 Mio. Jahren abtragen. `slope` ist das Gefälle zum tiefsten Nachbarn in m je km:
 * An steilen Rändern schneiden sich Flüsse schnell ein, das Innere eines Hochlands wie Tibet bleibt lange stehen.
 * Ganz oben ist es dort zu trocken für große Flüsse, und die doppelt dicke Kruste hebt nach.
 * In den Tropen verwittert das Gestein im Dauerregen am schnellsten, deshalb gibt es dort auf der Erde wenig Hochgebirge.
 * Über der Schneegrenze hobeln Gletscher, deshalb werden Gebirge in kalten Breiten nicht so hoch.
 */
const wear = (h: number, slope: number, y: number) =>
  0.1 * smooth(400, 1500, h) * (1 - smooth(0.12, 0.36, Math.abs(y))) +
  0.031 * (1 + 0.5 * smooth(1500, 3000, h)) * (1 - 0.7 * smooth(2800, 4000, h) * (1 - smooth(3, 12, slope))) + 0.05 * smooth(700, 2500, h) * smooth(1, 9, slope) + 0.05 * smooth(0, 1500, h - snowLine(y));
/** Ab diesem Anteil der Kontinentkruste in einem Stück gilt eine Landmasse als Urkontinent */
const SUPER = 0.6;
/** So lange nach einem Riss zerfällt ein Urkontinent weiter */
const SCATTER_MYR = 100;
/** So lange drücken zwei Kontinente gegeneinander, bis sie zu einer Platte verschmelzen. */
const WELD_MYR = 20;

export const oceanDepth = (age: number) =>
  -(age < 20 ? 2600 + 365 * Math.sqrt(Math.max(0, age)) : 5651 - 2473 * Math.exp(-0.0278 * age));

/**
 * Tiefe vor ruhigen Küsten. Der Schutt der Kontinente baut ein flaches Schelf, dahinter fällt der Hang steil ab
 * und läuft in einem Schuttfächer aus. `km` ist der Abstand zur Küste, `wide` die Breite des Schelfs, `deep` die Tiefe des Meeresbodens.
 */
const marginDepth = (km: number, wide: number, deep: number) => {
  const x = km - wide;
  return x <= 0 ? -60 - 90 * Math.max(0, km / wide) : deep + (-150 - deep) * (0.5 * Math.exp(-((x / 110) ** 2)) + 0.5 * Math.exp(-x / 320));
};

export function plateCenters(S: Sphere, plate: Uint8Array): Map<number, { c: Vec3; cells: number }> {
  const sum = new Float64Array(256 * 3), cnt = new Int32Array(256);
  for (let i = 0; i < S.n; i++) {
    const p = plate[i];
    cnt[p]++;
    for (let k = 0; k < 3; k++) sum[p * 3 + k] += S.pos[i * 3 + k];
  }
  const out = new Map<number, { c: Vec3; cells: number }>();
  for (let p = 0; p < 255; p++) if (cnt[p]) out.set(p, { c: norm([sum[p * 3], sum[p * 3 + 1], sum[p * 3 + 2]]), cells: cnt[p] });
  return out;
}

/** Bewegung am Punkt `c` in cm pro Jahr. */
/** Drehung so, dass ihr Kreuzprodukt mit einem Ort cm im Jahr ergibt */
export const velocityScale = (w: Vec3): Vec3 => scale(w, 1 / CM_YR);
export const velocityAt = (w: Vec3, c: Vec3): Vec3 => scale(cross(w, c), 1 / CM_YR);

/** Setzt die Bewegung am Punkt `c`, die Eigendrehung der Platte bleibt erhalten. */
export function withVelocity(w: Vec3, c: Vec3, v: Vec3): Vec3 {
  return add(scale(cross(c, v), CM_YR), scale(c, dot(w, c)));
}

function limitSpeed(w: Vec3, c: Vec3, max: number): Vec3 {
  const s = len(velocityAt(w, c));
  return s > max ? scale(w, max / s) : w;
}

/** Breitensuche von den Startzellen aus; liefert je Zelle die Quelle und den Abstand in km. */
function spread(S: Sphere, seeds: number[], maxKm: number, allow: (cell: number, seed: number) => boolean) {
  const src = new Int32Array(S.n).fill(-1), km = new Float32Array(S.n), queue: number[] = [];
  for (const s of seeds) if (src[s] < 0) { src[s] = s; queue.push(s); }
  const { pos, off, nb } = S;
  for (let x = 0; x < queue.length; x++) {
    const c = queue[x], s = src[c];
    for (let q = off[c]; q < off[c + 1]; q++) {
      const m = nb[q];
      if (src[m] >= 0 || !allow(m, s)) continue;
      const d = pos[m * 3] * pos[s * 3] + pos[m * 3 + 1] * pos[s * 3 + 1] + pos[m * 3 + 2] * pos[s * 3 + 2];
      const dist = Math.acos(clamp(d, -1, 1)) * RADIUS_KM;
      if (dist > maxKm) continue;
      src[m] = s; km[m] = dist; queue.push(m);
    }
  }
  return { src, km, cells: queue };
}

/** Zusammenhängende Zellen ab `start`, für die `inside` gilt. */
function component(S: Sphere, start: number, seen: Uint8Array, inside: (c: number) => boolean): number[] {
  const list = [start];
  seen[start] = 1;
  for (let x = 0; x < list.length; x++) for (let q = S.off[list[x]]; q < S.off[list[x] + 1]; q++) {
    const m = S.nb[q];
    if (!seen[m] && inside(m)) { seen[m] = 1; list.push(m); }
  }
  return list;
}

const randomDir = (r: Rand): Vec3 => {
  const y = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - y * y);
  return [Math.cos(a) * s, y, Math.sin(a) * s];
};

/** Anteile der großen Landmassen, ähnlich verteilt wie auf der Erde: zwei Riesen, einige mittlere, wenige kleine */
const SIZES = [0.34, 0.22, 0.17, 0.12, 0.08, 0.04, 0.03];
/** Eingeschlossene Meeresbecken unter diesem Anteil der Oberfläche verlanden (0,3 % sind rund 1,5 Mio. km²) */
const BASIN = 0.003;

/**
 * Legt die Kontinente an. Jeder besteht aus einigen alten Kernen, die in einer Reihe aneinanderliegen,
 * Rauschen verbiegt nur ihre Ränder. So entstehen wenige große, zusammenhängende Landmassen.
 * `of` nennt zu jeder Zelle ihren Kontinent, `starts` die Mitte jedes Kontinents.
 */
function continents(S: Sphere, crust: Uint8Array, params: Params, rand: Rand, noise: Noise3): { of: Uint8Array; starts: number[]; mid: Vec3; core: Uint8Array } {
  const { n } = S, of = new Uint8Array(n), core = new Uint8Array(n), score = new Float32Array(n), starts: number[] = [];
  if (params.layout === 'leer') return { of, starts, mid: S.at(0), core };
  const pangaea = params.layout === 'pangaea', islands = params.layout === 'inseln';
  const list: { v: Vec3; r: number; k: number }[] = [], bays: { v: Vec3; r: number }[] = [];
  const away = (from: Vec3, angle: number, dist: number): Vec3 => { const [e, no] = eastNorth(from); return apply(rotation(scale(cross(from, add(scale(e, Math.cos(angle)), scale(no, Math.sin(angle)))), dist)), from); };
  if (!islands) {
    const mids: Vec3[] = [];
    (pangaea ? [1] : SIZES).forEach((size, k) => {
      // Der beste von einigen Versuchen: weit weg von den anderen, nicht genau auf dem Pol
      let mid: Vec3 = [1, 0, 0], best = -9;
      for (let i = 0; i < 14; i++) {
        const d = randomDir(rand);
        let gap = 1.6;
        mids.forEach((m, j) => { gap = Math.min(gap, Math.acos(clamp(dot(m, d), -1, 1)) - 1.1 * Math.sqrt(4 * params.land * SIZES[j])); });
        const g = gap - 0.35 * Math.abs(d[1]) ** 3 + rand() * 0.15;
        if (g > best) { best = g; mid = d; }
      }
      mids.push(mid);
      starts.push(S.locate(...mid));
      // Radius einer Kappe mit dieser Fläche; mehrere kleinere Kerne in einer leicht gekrümmten Reihe
      const cap = Math.acos(clamp(1 - 2 * params.land * size, -1, 1)), parts = size > 0.1 ? 4 + Math.floor(rand() * 3) : 2;
      for (let i = 0, a = rand() * 6.3; size > 0.1 && i < 3; i++, a += 1.4 + rand() * 1.6) bays.push({ v: away(mid, a, cap * (0.75 + 0.45 * rand())), r: cap * (0.16 + 0.2 * rand()) });
      if (pangaea) {
        // Kerne in einem offenen Bogen um eine große Bucht, wie Pangaea um die Tethys
        const from = rand() * 6.3;
        for (let i = 0; i < 9; i++) list.push({ v: away(mid, from + (i / 8) * 4.4 + (rand() - 0.5) * 0.3, cap * (0.5 + 0.35 * rand())), r: cap * (0.28 + 0.2 * rand()), k });
        bays.push({ v: away(mid, from + 5.35, cap * 0.8), r: cap * 0.42 });
        return;
      }
      let way = norm(cross(mid, randomDir(rand))), at = mid;
      list.push({ v: mid, r: cap * 0.72, k });
      for (let i = 1; i < parts; i++) {
        const side = i % 2 ? 1 : -1, turn = apply(rotation(scale(mid, (rand() - 0.5) * 1.6)), way);
        at = apply(rotation(scale(turn, side * cap * (0.65 + 0.4 * rand()))), i > 2 ? at : mid);
        list.push({ v: at, r: cap * (0.4 + 0.3 * rand()), k });
        way = turn;
      }
    });
  }
  for (let c = 0; c < n; c++) {
    const v = S.at(c);
    if (islands) { score[c] = fbm(noise, v[0] * 3.6 + 5, v[1] * 3.6, v[2] * 3.6, 6, 0.55); continue; }
    const wx = v[0] + 0.16 * fbm(noise, v[0] * 2.6 + 31, v[1] * 2.6, v[2] * 2.6, 3), wy = v[1] + 0.16 * fbm(noise, v[0] * 2.6, v[1] * 2.6 + 47, v[2] * 2.6, 3), wz = v[2] + 0.16 * fbm(noise, v[0] * 2.6, v[1] * 2.6, v[2] * 2.6 + 59, 3);
    const u = norm([wx, wy, wz]);
    let best = -9;
    list.forEach((e, i) => {
      const g = e.r - Math.acos(clamp(dot(u, e.v), -1, 1));
      if (g > best) { best = g; of[c] = e.k; core[c] = i; }
    });
    for (const b of bays) best = Math.min(best, (Math.acos(clamp(dot(u, b.v), -1, 1)) - b.r) * 1.2);
    score[c] = best + 0.3 * fbm(noise, v[0] * 2.6 + 5, v[1] * 2.6, v[2] * 2.6, 6, 0.58);
  }
  // Inseln haben viel Küste, also viel Schelf unter Wasser. Dafür brauchen sie von Anfang an mehr Kruste.
  const limit = score.slice().sort()[clamp(Math.floor((1 - params.land * (islands ? 1.25 : 1)) * n), 0, n - 1)];
  for (let c = 0; c < n; c++) crust[c] = score[c] >= limit ? 1 : 0;
  if (!islands) for (const [want, size] of [[0, 0.02], [1, 0.0006]] as const) {
    const seen = new Uint8Array(n);
    for (let c = 0; c < n; c++) {
      if (seen[c] || crust[c] !== want) continue;
      const part = component(S, c, seen, (m) => crust[m] === want);
      if (part.length < size * n) for (const m of part) crust[m] = 1 - want;
    }
  }
  return { of, starts, mid: S.at(starts[0] ?? 0), core };
}

/** Ausgangslage: Platten und Kontinente, noch ohne Gebirge. Die Gebirge entstehen durch `driftStep`. */
export function createWorld(S: Sphere, name: string, seed: string, params: Params, template?: Template): World {
  const rand = mulberry32(hashStr('platten' + seed)), f = emptyFields(S.n);
  const noise = makeNoise(mulberry32(hashStr('kontinente' + seed)));

  const drawn = template && trace(S, template);
  if (drawn) f.crust.set(drawn.crust);
  const label = drawn ? masses(S, f.crust, rand) : continents(S, f.crust, params, rand, noise);

  // Platten wachsen in zufälliger Reihenfolge von ihren Startzellen aus. Jeder Kontinent bekommt zuerst eine eigene.
  const pangaea = params.layout === 'pangaea';
  // Der Urkontinent beginnt mit wenigen Platten. Die übrigen entstehen, wenn er zerbricht.
  const count = clamp(Math.round(params.plates * (pangaea ? 0.5 : 1)), pangaea ? 3 : 2, 40);
  f.plate.fill(NO_PLATE);
  const front: number[] = [], owner: number[] = [], seeds: number[] = [];
  if (pangaea) {
    // Er liegt ganz auf Platte 0. Auf einer Seite gehört auch Meeresboden dazu, dort bleibt die Küste ruhig.
    const quiet = randomDir(rand);
    owner[0] = 0;
    for (let c = 0; c < S.n; c++) if (f.crust[c]) {
      f.plate[c] = 0;
      if (dot(S.at(c), quiet) > dot(label.mid, quiet)) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (!f.crust[S.nb[q]]) { front.push(c); break; }
    }
  }
  for (let p = pangaea ? 1 : 0; p < count; p++) {
    let c = label.starts[p] ?? -1;
    if (c >= 0 && f.plate[c] === NO_PLATE) owner[p] = p;
    // Die übrigen liegen im Meer, möglichst weit weg von den schon gesetzten
    else {
      let far = -1;
      for (let i = 0; i < 12; i++) {
        const t = Math.floor(rand() * S.n), v = S.at(t);
        if (f.plate[t] !== NO_PLATE || (f.crust[t] && label.starts.length && i < 11)) continue;
        let d = 9;
        for (const o of seeds) d = Math.min(d, len(sub(v, S.at(o))));
        if (d > far) { far = d; c = t; }
      }
      if (far < 0) do c = Math.floor(rand() * S.n); while (f.plate[c] !== NO_PLATE);
    }
    f.plate[c] = p; front.push(c); seeds.push(c);
  }
  while (front.length) {
    const i = Math.floor(rand() * front.length), c = front[i];
    front[i] = front[front.length - 1]; front.pop();
    for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q];
      if (f.plate[m] === NO_PLATE) { f.plate[m] = f.plate[c]; front.push(m); }
    }
  }
  // Ein Binnenmeer im Urkontinent erreicht von außen keine Platte. Es gehört zu der, die es umgibt.
  for (let c = 0; c < S.n; c++) if (f.plate[c] === NO_PLATE) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (f.plate[S.nb[q]] !== NO_PLATE) { front.push(S.nb[q]); break; }
  for (let i = 0; i < front.length; i++) for (let q = S.off[front[i]]; q < S.off[front[i] + 1]; q++) if (f.plate[S.nb[q]] === NO_PLATE) { f.plate[S.nb[q]] = f.plate[front[i]]; front.push(S.nb[q]); }
  // Ein Kontinent liegt anfangs ganz auf seiner Platte. Sonst zerreißen ihn die ersten Schritte sofort.
  for (let c = 0; c < S.n; c++) if (f.crust[c] && owner[label.of[c]] !== undefined) f.plate[c] = owner[label.of[c]];
  smoothPlates(S, f.plate, 4);

  const edge: number[] = [], border: number[] = [];
  for (let c = 0; c < S.n; c++) for (let q = S.off[c]; q < S.off[c + 1]; q++) {
    if (f.crust[S.nb[q]] !== f.crust[c]) { edge.push(c); break; }
  }
  for (let c = 0; c < S.n; c++) for (let q = S.off[c]; q < S.off[c + 1]; q++) {
    if (f.plate[S.nb[q]] !== f.plate[c]) { border.push(c); break; }
  }
  const coast = spread(S, edge, 20000, () => true).km, ridge = spread(S, border, 20000, () => true).km;
  for (let c = 0; c < S.n; c++) {
    const v = S.at(c), hills = fbm(noise, v[0] * 6, v[1] * 6 + 9, v[2] * 6, 4);
    if (f.crust[c]) f.height[c] = -120 + 420 * smooth(0, 450, coast[c]) + hills * 700;
    else { f.age[c] = 5 + ridge[c] / 35; f.height[c] = oceanDepth(f.age[c]); f.cause[c] = Cause.Ruecken; }
  }

  if (drawn) settleDrawn(S, f, drawn, coast, noise);
  // Kleine Landmassen sind fast nur Küste und lägen halb unter Wasser. Die Kontinente heben sich, bis so viel Land trocken liegt wie eingestellt.
  else {
    const H = f.height.filter((_, c) => f.crust[c]).sort(), dry = Math.round(Math.min(params.land * S.n, 0.95 * H.length)), up = dry ? 1 - H[H.length - dry] : 0;
    if (up > 0) for (let c = 0; c < S.n; c++) if (f.crust[c]) f.height[c] += up;
  }

  // Alte Nahtgebirge, wo die Kerne vor langer Zeit zusammengewachsen sind
  const seam: number[] = [];
  if (params.layout !== 'inseln' && !(drawn && !template!.rough)) for (let c = 0; c < S.n; c++) if (f.crust[c]) for (let q = S.off[c]; q < S.off[c + 1]; q++) {
    const m = S.nb[q], a = label.core[c], b = label.core[m];
    if (f.crust[m] && a !== b && label.of[c] === label.of[m] && hashStr(`${seed}/${Math.min(a, b)}/${Math.max(a, b)}`) % 3) { seam.push(c); break; }
  }
  const belt = spread(S, seam, 330, (m) => f.crust[m] === 1);
  for (const c of belt.cells) {
    // Auf einer Vorlage bleibt die gezeichnete Küste, wie sie ist
    if (drawn && f.height[c] < 60) continue;
    const v = S.at(c), up = 2600 * params.mountains * (1 - belt.km[c] / 340) ** 1.5 * (0.6 + 0.8 * Math.abs(noise(v[0] * 9, v[1] * 9, v[2] * 9 + 3)));
    f.height[c] += up;
    if (up > 250) f.cause[c] = Cause.Kollision;
  }

  // Eine Vorlage bringt ihren eigenen Anteil Land mit. Danach richtet sich, wie viel später nachwächst.
  const share = (h: Float32Array) => h.reduce((s, x) => s + +(x > 0), 0) / h.length;
  // Bewegung: beim Urkontinent nach außen, sonst zufällig
  const centers = plateCenters(S, f.plate), used = new Set<string>(), plates: Plate[] = [];
  for (let p = 0; p < count; p++) {
    const c = centers.get(p)?.c ?? S.at(0);
    let dir = randomDir(rand);
    // Der Meeresboden ringsum taucht unter den Urkontinent, er selbst kommt kaum voran
    if (pangaea && p) dir = add(sub(label.mid, c), scale(dir, 0.5));
    dir = norm(sub(dir, scale(c, dot(dir, c))));
    plates.push({ id: p, name: plateName(rand, used), w: withVelocity(scale(c, (rand() - 0.5) * 2 * CM_YR), c, scale(dir, pangaea && !p ? 1 : 2.5 + rand() * 4)), alive: centers.has(p) });
  }
  // Auf den leeren Ozean malt man erst Land. Bis man die Platten selbst lenkt, stehen sie still.
  if (params.layout === 'leer') for (const p of plates) p.w = [0, 0, 0];
  const world: World = { name, seed, cells: S.n, t: 0, sea: 0, climate: { ...EARTHLIKE }, params: { ...params, ...(drawn ? { land: share(f.height) } : {}) }, plates, events: [], contact: {}, charts: [], notes: [], f };
  if (!drawn) sinkBasins(S, world, rand, 200);
  return world;
}

/** Was die Vorlage je Zelle zeigt: Anteil Land und Höhe. `crust` reicht als flaches Schelf etwas ins Meer. */
interface Drawn { crust: Uint8Array; share: Float32Array; height: Float32Array; rough: boolean; /** Das Bild zeigt auch Meerestiefen */ depths: boolean }
function trace(S: Sphere, T: Template): Drawn {
  const { n, off, nb } = S, crust = new Uint8Array(n), share = new Float32Array(n), height = new Float32Array(n), shore: number[] = [];
  let k = 0, sum = 0, sq = 0;
  for (let c = 0; c < n; c++) {
    // Die Zelle ist größer als ein Bildpunkt: an mehreren Stellen nachsehen
    const v = S.at(c), points = [v];
    for (let q = off[c]; q < off[c + 1]; q++) for (const t of [0.22, 0.42]) points.push(norm(add(scale(v, 1 - t), scale(S.at(nb[q]), t))));
    let land = 0, up = 0, down = 0;
    for (const p of points) { const h = sample(T, p); if (h > 0) { land++; up += h; } else down += h; }
    share[c] = land / points.length;
    const dry = share[c] >= 0.5;
    height[c] = dry ? up / land : down / (points.length - land);
    crust[c] = dry ? 1 : 0;
    if (dry) shore.push(c); else { k++; sum += height[c]; sq += height[c] ** 2; }
  }
  for (const c of spread(S, shore, 160, () => true).cells) crust[c] = 1;
  return { crust, share, height, rough: T.rough, depths: !T.rough && k > 0 && Math.sqrt(Math.max(0, sq / k - (sum / k) ** 2)) > 250 };
}
/** Zusammenhängende Landmassen als Kontinente, die größte zuerst. Kleine Inseln gehören zu keinem. */
function masses(S: Sphere, crust: Uint8Array, rand: Rand): ReturnType<typeof continents> {
  const of = new Uint8Array(S.n).fill(NO_PLATE), core = new Uint8Array(S.n), seen = new Uint8Array(S.n), list: number[][] = [];
  for (let c = 0; c < S.n; c++) if (crust[c] && !seen[c]) { const part = component(S, c, seen, (m) => crust[m] === 1); if (part.length > S.n * 0.003) list.push(part); }
  list.sort((a, b) => b.length - a.length);
  const starts = list.slice(0, 30).map((part, i) => {
    let x = 0, y = 0, z = 0;
    for (const c of part) { of[c] = i; const v = S.at(c); x += v[0]; y += v[1]; z += v[2]; }
    const mid = norm([x + 1e-9, y, z]);
    // Unsichtbare alte Kerne: An ihren Nähten stehen die alten Gebirge
    const cores = Array.from({ length: 2 + Math.round((part.length / S.n) * 45) }, () => S.at(part[Math.floor(rand() * part.length)]));
    let best = part[0], near = -9;
    for (const c of part) {
      const v = S.at(c), d = dot(v, mid); if (d > near) { near = d; best = c; }
      let top = -9; cores.forEach((o, j) => { const g = dot(v, o); if (g > top) { top = g; core[c] = j; } });
    }
    return best;
  });
  return { of, starts, mid: S.at(starts[0] ?? 0), core };
}
/** Höhen nach der Vorlage. Die Küste läuft dort, wo eine Zelle halb Land ist. */
function settleDrawn(S: Sphere, f: Fields, D: Drawn, edge: Float32Array, noise: Noise3) {
  const shore: number[] = [];
  for (let c = 0; c < S.n; c++) for (let q = S.off[c]; q < S.off[c + 1]; q++) if ((D.share[c] >= 0.5) !== (D.share[S.nb[q]] >= 0.5)) { shore.push(c); break; }
  const km = spread(S, shore, 20000, () => true).km;
  for (let c = 0; c < S.n; c++) {
    const v = S.at(c), hills = fbm(noise, v[0] * 6, v[1] * 6 + 9, v[2] * 6, 4), dry = D.share[c] >= 0.5, cut = (D.share[c] - 0.5) * 2;
    if (dry && D.rough) f.height[c] = Math.max(8, 160 * cut + 330 * smooth(0, 450, km[c]) + hills * 650 * smooth(-60, 300, km[c]));
    else if (dry) { f.height[c] = Math.max(4, D.height[c] * (0.15 + 0.85 * cut)); if (D.height[c] > 1500) f.cause[c] = Cause.Kollision; }
    else {
      const shelf = Math.min(-8, 200 * cut - 0.6 * km[c]);
      if (f.crust[c]) f.height[c] = D.depths ? Math.max(shelf - 200, D.height[c]) : shelf;
      else if (D.depths) f.height[c] = Math.min(-300 - 4 * edge[c], D.height[c]);
    }
  }
}

function plateName(rand: Rand, used: Set<string>): string {
  let n: string;
  do n = makeName(rand); while (used.has(n));
  used.add(n);
  return n;
}

/** Ein Name, den in dieser Welt noch keine Platte trug */
export const freshName = (rand: Rand, W: World) => plateName(rand, new Set(W.plates.map((q) => q.name)));

/** Mehrheitsregel: glättet ausgefranste Plattengrenzen. */
function smoothPlates(S: Sphere, plate: Uint8Array, passes: number) {
  const { off, nb } = S;
  const cnt = new Uint8Array(256);
  for (let it = 0; it < passes; it++) {
    const old = plate.slice();
    for (let c = 0; c < S.n; c++) {
      const from = off[c], to = off[c + 1];
      let best = old[c], bn = 0;
      for (let q = from; q < to; q++) {
        const p = old[nb[q]], k = ++cnt[p];
        if (k > bn) { bn = k; best = p; }
      }
      for (let q = from; q < to; q++) cnt[old[nb[q]]] = 0;
      if (bn > (to - from) / 2) plate[c] = best;
    }
  }
}

const noiseCache = new Map<string, Noise3>();
/** Breites Rauschen, das je Zelle immer gleich bleibt. Es jeden Schritt neu zu rechnen, kostete ein Zehntel der ganzen Drift. */
interface Still { broad: Float64Array; hills: Float64Array; level: Float64Array; root: Float64Array; shelf: Float64Array }
const stills = new WeakMap<Noise3, WeakMap<Sphere, Still>>();
function stillFor(S: Sphere, noise: Noise3): Still {
  let of = stills.get(noise);
  if (!of) stills.set(noise, (of = new WeakMap()));
  let s = of.get(S);
  if (!s) {
    const { n, pos } = S, field = (f: (x: number, y: number, z: number) => number) => Float64Array.from({ length: n }, (_, c) => f(pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]));
    of.set(S, (s = {
      broad: field((x, y, z) => noise(x * 1.9 + 40, y * 1.9, z * 1.9)),
      level: field((x, y, z) => 850 * noise(x * 2.1 + 11, y * 2.1, z * 2.1) + 380 * noise(x * 7.5, y * 7.5 + 5, z * 7.5)),
      hills: field((x, y, z) => clamp(0.55 + 0.9 * noise(x * 4.3, y * 4.3 + 17, z * 4.3) + 0.45 * noise(x * 11, y * 11, z * 11 + 9), 0, 1.3)),
      root: field((x, y, z) => clamp(1.25 - 2.2 * Math.abs(noise(x * 6 + 3, y * 6, z * 6)), 0, 1)),
      shelf: field((x, y, z) => smooth(-0.35, 0.5, noise(x * 3.1 + 21, y * 3.1, z * 3.1))),
    }));
  }
  return s;
}
function noiseFor(seed: string): Noise3 {
  let n = noiseCache.get(seed);
  if (!n) {
    noiseCache.clear();
    noiseCache.set(seed, (n = makeNoise(mulberry32(hashStr('gebirge' + seed)))));
  }
  return n;
}

/**
 * Gebirge bestehen aus Ketten, die neben der Naht herlaufen, dazwischen liegen Längstäler und Hochebenen.
 * `km` ist der Abstand zur Naht. Das Rauschen verbiegt die Ketten und lässt sie auslaufen, Werte etwa 0 bis 1.
 */
function chains(noise: Noise3, x: number, y: number, z: number, km: number, gap: number): number {
  const bend = noise(x * 5.5 + 21, y * 5.5, z * 5.5), wave = 0.5 + 0.5 * Math.cos((2 * Math.PI * km) / gap + 3.4 * bend), rough = 1 - Math.abs(noise(x * 13, y * 13, z * 13)) * 1.5;
  return clamp(0.68 * wave + 0.42 * rough, 0, 1.1);
}

const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Welche Platten (als Bit ihrer Nummer in `live`) liegen höchstens so viele Zellen entfernt? Mehr als 32 passen nicht hinein, die gelten überall als nah. */
function platesNear(S: Sphere, plate: Uint8Array, live: Plate[], rings: number): Int32Array {
  const { n, off, nb } = S, bit = new Int32Array(256);
  live.forEach((p, i) => { if (i < 32) bit[p.id] = 1 << i; });
  let near = new Int32Array(n), next = new Int32Array(n);
  for (let c = 0; c < n; c++) near[c] = bit[plate[c]];
  for (let r = 0; r < rings; r++) {
    for (let c = 0; c < n; c++) { let v = near[c]; for (let q = off[c], end = off[c + 1]; q < end; q++) v |= near[nb[q]]; next[c] = v; }
    [near, next] = [next, near];
  }
  return near;
}

/** Woher kommt das Gestein, das nach der Drehung der Platten an jeder Zelle liegt, und wo überlappen sie sich? */
function carryRock(S: Sphere, F: Fields, live: Plate[], back: { id: number; m: Mat3 }[], around: Int32Array, contCells: Int32Array, seaAge: Float64Array, dt: number) {
  const { n } = S, turn: (Mat3 | undefined)[] = [], spin: (Vec3 | undefined)[] = [];
  for (const b of back) turn[b.id] = b.m;
  for (const p of live) spin[p.id] = p.w;
  const G = emptyFields(n);
  G.plate.fill(NO_PLATE);
  const under = new Uint8Array(n).fill(NO_PLATE), clash = new Uint8Array(n), rel = new Float32Array(n); // clash: 1 Kontinente, 2 Abtauchen
  const candP: number[] = [], candS: number[] = [];
  const beats = (p: number, s: number, p2: number, s2: number) => {
    if (F.crust[s] !== F.crust[s2]) return F.crust[s] > F.crust[s2];
    if (F.crust[s]) return contCells[p] !== contCells[p2] ? contCells[p] > contCells[p2] : p < p2;
    return seaAge[p] !== seaAge[p2] ? seaAge[p] < seaAge[p2] : p < p2;
  };
  // Diese Schleife ist die teuerste der ganzen Drift. Sie rechnet deshalb mit einzelnen Zahlen statt mit Vektoren.
  const { pos, off, nb } = S, { plate: FP, crust: FC, height: FH, age: FA } = F;
  for (let c = 0; c < n; c++) {
    const vx = pos[c * 3], vy = pos[c * 3 + 1], vz = pos[c * 3 + 2];
    candP.length = 0; candS.length = 0;
    // Nur Platten aus der Nähe kommen in Frage, tief im Inneren nur die eigene
    for (let i = 0, bits = around[c]; i < back.length; i++) {
      if (i < 32 && !((bits >>> i) & 1)) continue;
      const { id, m } = back[i];
      const s = S.locate(m[0] * vx + m[1] * vy + m[2] * vz, m[3] * vx + m[4] * vy + m[5] * vz, m[6] * vx + m[7] * vy + m[8] * vz);
      if (FP[s] === id) { candP.push(id); candS.push(s); }
    }
    if (!candP.length) continue;
    let w = 0;
    for (let i = 1; i < candP.length; i++) if (beats(candP[i], candS[i], candP[w], candS[w])) w = i;
    const p = candP[w], s = candS[w];
    G.plate[c] = p; G.crust[c] = F.crust[s];
    G.cause[c] = F.cause[s]; G.causeT[c] = F.causeT[s]; G.causeBy[c] = F.causeBy[s];
    G.biome[c] = F.biome[s]; G.ore[c] = F.ore[s];
    // Höhe und Alter zwischen den Nachbarn derselben Platte mitteln
    const R = turn[p]!, kind0 = FC[s];
    const ux = R[0] * vx + R[1] * vy + R[2] * vz, uy = R[3] * vx + R[4] * vy + R[5] * vz, uz = R[6] * vx + R[7] * vy + R[8] * vz;
    let sw = 0, sh = 0, sa = 0, ring = 0, count = 0, low = Infinity, top = -Infinity, near = 0;
    for (let q = off[s] - 1, end = off[s + 1]; q < end; q++) {
      const m = q < off[s] ? s : nb[q];
      if (FP[m] !== p || FC[m] !== kind0) continue;
      const dx = pos[m * 3] - ux, dy = pos[m * 3 + 1] - uy, dz = pos[m * 3 + 2] - uz;
      const l = (dx * dx + dy * dy + dz * dz) * n + 0.15, g = 1 / (l * l * l);
      sw += g; sh += g * FH[m]; sa += g * FA[m];
      ring += FH[m]; count++; low = Math.min(low, FH[m]); top = Math.max(top, FH[m]);
      if (m === s) near = l - 0.15;
    }
    G.height[c] = sh / sw;
    // Mitteln verwischt bei jeder Drehung etwas. Ohne Ausgleich wären nach 200 Mio. Jahren alle alten Bergzüge glatt.
    if (kind0) G.height[c] = clamp(G.height[c] + Math.min(1, near / 3) * (G.height[c] - ring / count), low, top);
    G.age[c] = F.crust[s] ? 0 : sa / sw + dt;
    for (let i = 0; i < candP.length; i++) {
      if (i === w) continue;
      const o = candP[i], cm = len(velocityAt(sub(spin[p]!, spin[o]!), [vx, vy, vz]));
      if (cm < 0.6) continue;
      const kind = F.crust[s] && F.crust[candS[i]] ? 1 : F.crust[candS[i]] ? 0 : 2;
      if (kind && (!clash[c] || kind < clash[c] || cm > rel[c])) { clash[c] = kind; under[c] = o; rel[c] = cm; }
    }
  }
  return { G, under, clash, rel };
}

/**
 * Neuer Meeresboden entsteht nicht an einer glatten Linie. Der Rücken ist in Abschnitte zerlegt, die an Querstörungen gegeneinander
 * versetzt sind. Jeder Abschnitt baut mal der einen, mal der anderen Platte mehr Boden an und wandert dadurch zur Seite.
 * Die Störungen laufen auf Kreisen um den Drehpol der beiden Platten und bleiben als lange Narben im Boden stehen (Bruchzonen).
 *
 * Reißt ein Kontinent, wird seine Kruste zuerst nur gedehnt. Der Graben öffnet sich stückweise zum Meer: Erst ist er ein Tal mit Seen
 * wie in Ostafrika, dann laufen einzelne Becken voll wie das Rote Meer, und erst danach trennt ein Ozean die beiden Hälften.
 */
function fillGaps(S: Sphere, W: World, G: Fields, noise: Noise3, dt: number) {
  const { n, pos, off, nb } = S, spin = new Map(W.plates.map((p) => [p.id, p.w]));
  // Von allen Rändern zugleich hineinwachsen und je Zelle die beiden nächsten Platten samt Abstand merken
  const p1 = new Uint8Array(n).fill(NO_PLATE), p2 = new Uint8Array(n).fill(NO_PLATE), d1 = new Uint16Array(n), d2 = new Uint16Array(n), open: number[] = [], cells: number[] = [], by: number[] = [], far: number[] = [], firm = new Uint8Array(n), solid: number[] = [];
  const torn = new Map(W.events.filter((e) => e.kind === 'bruch' && W.t - e.t < 40).map((e) => [pairKey(e.a, e.b), e.t]));
  for (let c = 0; c < n; c++) {
    if (G.plate[c] === NO_PLATE) { open.push(c); continue; }
    for (let q = off[c]; q < off[c + 1]; q++) if (G.plate[nb[q]] === NO_PLATE) { cells.push(c); by.push(G.plate[c]); far.push(0); solid.push(G.crust[c]); break; }
  }
  for (let x = 0; x < cells.length; x++) for (let q = off[cells[x]]; q < off[cells[x] + 1]; q++) {
    const m = nb[q], p = by[x], d = far[x] + 1;
    if (G.plate[m] !== NO_PLATE || p1[m] === p || p2[m] !== NO_PLATE) continue;
    if (p1[m] === NO_PLATE) { p1[m] = p; d1[m] = d; } else { p2[m] = p; d2[m] = d; }
    firm[m] += solid[x];
    cells.push(m); by.push(p); far.push(d); solid.push(solid[x]);
  }
  const width = Math.max(FAULT_KM, 5 * S.spacingKm), era = Math.floor(W.t / 30);
  for (const c of open) {
    const x = pos[c * 3], y = pos[c * 3 + 1], z = pos[c * 3 + 2];
    let to = p1[c], scar = 0, land = false;
    if (p2[c] !== NO_PLATE) {
      const a = Math.min(p1[c], p2[c]), b = Math.max(p1[c], p2[c]), da = p1[c] === a ? d1[c] : d2[c], turn = sub(spin.get(a)!, spin.get(b)!);
      const since = torn.get(pairKey(a, b));
      land = firm[c] === 2 && since !== undefined && W.t + dt - since <= STRETCH_MYR * clamp(0.5 + 0.9 * noise(x * 3.7 + 13, y * 3.7, z * 3.7), 0.12, 1);
      if (len(turn) > 0) {
        const at = (Math.acos(clamp(dot(norm(turn), [x, y, z]), -1, 1)) * RADIUS_KM) / width, u = at + 0.6 * noise(at * 0.7, a * 3.7, b * 5.3), part = Math.floor(u);
        const lean = 0.45 * (2 * mulberry32(hashStr(`ruecken${W.seed}:${a}-${b}:${part}:${era}`))() - 1);
        to = da - 0.5 < (d1[c] + d2[c] - 1) * (0.5 + lean) ? a : b;
        if (Math.min(u - part, part + 1 - u) * width < 0.8 * S.spacingKm) scar = FAULT_AGE;
      }
    }
    G.plate[c] = to;
    if (land) {
      G.crust[c] = 1; G.age[c] = 0; G.height[c] = 120 + 900 * noise(x * 17, y * 17 + 3, z * 17);
      G.cause[c] = Cause.Riss; G.causeT[c] = W.t + dt; G.causeBy[c] = to === p1[c] ? p2[c] : p1[c];
      continue;
    }
    G.age[c] = scar;
    G.height[c] = oceanDepth(scar) + 250 * noise(x * 20, y * 20, z * 20);
    G.cause[c] = Cause.Ruecken; G.causeT[c] = W.t + dt;
  }
}

/** Ein Zeitschritt. Verändert `W` direkt. */
/** Ab dieser mittleren Höhe der Nachbarn in Metern gilt eine tiefe Zelle als Loch im Gebirge */
const PIT_HIGH = 1800;

/** Länge in km der zusammenhängenden Front, zu der jede Zelle gehört. Lücken von einer Zelle trennen nicht. */
function frontLength(S: Sphere, cells: number[], same: (a: number, b: number) => boolean): Float32Array {
  const { off, nb } = S, open = new Uint8Array(S.n), out = new Float32Array(S.n);
  for (const c of cells) open[c] = 1;
  for (const start of cells) if (open[start]) {
    const list = [start];
    open[start] = 0;
    for (let i = 0; i < list.length; i++) for (let a = off[list[i]]; a < off[list[i] + 1]; a++) for (let b = off[nb[a]]; b < off[nb[a] + 1]; b++) {
      const m = nb[b];
      if (open[m] && same(m, start)) { open[m] = 0; list.push(m); }
    }
    for (const c of list) out[c] = list.length * S.spacingKm;
  }
  return out;
}

export function driftStep(S: Sphere, W: World, dt = STEP_MYR): void {
  const { n, pos, off, nb } = S, F = W.f, k = dt / 5;
  /** Abstand der Bergketten; schmaler als gut zwei Zellen kann das Netz keine zeigen */
  const gap = Math.max(250, 2.5 * S.spacingKm);
  const rand = mulberry32(hashStr(`schritt${W.seed}:${W.t}`)), noise = noiseFor(W.seed);
  const mt = W.params.mountains;
  const live = W.plates.filter((p) => p.alive), byId = new Map(W.plates.map((p) => [p.id, p]));
  const centers = plateCenters(S, F.plate);

  const contCells = new Int32Array(256), seaCells = new Int32Array(256), seaAge = new Float64Array(256);
  for (let c = 0; c < n; c++) {
    const p = F.plate[c];
    if (F.crust[c]) contCells[p]++;
    else { seaCells[p]++; seaAge[p] += F.age[c]; }
  }
  for (let p = 0; p < 256; p++) if (seaCells[p]) seaAge[p] /= seaCells[p];

  // --- 1. Platten drehen: Woher kommt das Gestein, das jetzt an dieser Zelle liegt? ---
  let maxDisp = 0;
  const back = live.map((p) => { maxDisp = Math.max(maxDisp, len(p.w) * dt * RADIUS_KM); return { id: p.id, m: rotation(scale(p.w, -dt)) }; });
  const around = platesNear(S, F.plate, live, Math.ceil(maxDisp / (0.75 * S.spacingKm)) + 2);

  const { G, under, clash, rel } = carryRock(S, F, live, back, around, contCells, seaAge, dt);

  // --- 2. Lücken: neuer Ozeanboden am Mittelozeanischen Rücken ---
  fillGaps(S, W, G, noise, dt);
  W.t += dt;
  const mark = (c: number, cause: number, by: number) => { G.cause[c] = cause; G.causeT[c] = W.t; G.causeBy[c] = by; };

  // Einzelne überlappende Zellen sind Rundung an Scherzonen, breite Streifen sind echter Druck.
  const press = new Float32Array(n);
  for (let c = 0; c < n; c++) if (clash[c]) {
    let same = 0;
    for (let q = off[c]; q < off[c + 1]; q++) if (clash[nb[q]] === clash[c]) same++;
    press[c] = clamp((same - 0.5) / 3, 0, 1);
  }

  // --- 3. Kontinent gegen Kontinent: Faltengebirge ---
  const collide: number[] = [], pairs = new Map<string, { a: number; b: number; cells: number; cell: number }>();
  for (let c = 0; c < n; c++) if (clash[c] === 1 && press[c] > 0) {
    collide.push(c);
    const key = pairKey(G.plate[c], under[c]), e = pairs.get(key);
    if (e) e.cells++;
    else pairs.set(key, { a: G.plate[c], b: under[c], cells: 1, cell: c });
  }
  if (collide.length) {
    const sp = spread(S, collide, 1100, (m) => G.crust[m] === 1);
    const reach = frontLength(S, collide, (a, b) => pairKey(G.plate[a], under[a]) === pairKey(G.plate[b], under[b]));
    for (const c of sp.cells) {
      // Die untere Platte faltet sich zu einem schmalen Gebirge wie der Himalaya, auf der oberen hebt sich dahinter ein breites Hochland wie Tibet
      const s = sp.src[c], v = rel[s], below = G.plate[c] === under[s], wide = below ? 160 + 35 * v : 220 + 65 * v, x = sp.km[c] / wide;
      if (x >= 1) {
        // Das Gewicht des Gebirges drückt das Vorland ein. Dort sammelt sich Schutt, es entstehen weite Ebenen.
        if (x < 1.45 && G.height[c] > 60) G.height[c] -= Math.min(G.height[c] - 40, 170 * k * press[s] * Math.sin((Math.PI * (x - 1)) / 0.45));
        continue;
      }
      const ridge = chains(noise, pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2], sp.km[c], gap);
      const up = 2100 * k * mt * (0.8 + 1.8 * smooth(500, 4000, reach[s])) * Math.min(1.3, 0.3 + v / 6) * press[s] * (below ? (1 - x * x) ** 2 * (0.35 + ridge) : 1.4 * (1 - x ** 3) ** 2 * (0.6 + 0.65 * ridge));
      G.height[c] += pile(up, G.height[c], 9000 * Math.max(0.4, mt));
      if (up > 200) mark(c, Cause.Kollision, G.plate[c] === under[s] ? G.plate[s] : under[s]);
    }
  }

  // --- 4. Abtauchen: Tiefseegraben, davor Vulkane ---
  const trenchSide: number[] = [], pull = new Map<number, { axis: Vec3; n: number }>();
  for (let c = 0; c < n; c++) if (clash[c] === 2 && press[c] > 0) {
    let touches = false;
    for (let q = off[c]; q < off[c + 1]; q++) {
      const m = nb[q];
      if (G.plate[m] !== under[c]) continue;
      touches = true;
      if (!G.crust[m]) { G.height[m] = Math.min(G.height[m], -5200 - 420 * rel[c] * press[c]); mark(m, Cause.Graben, G.plate[c]); }
    }
    if (!touches) continue;
    trenchSide.push(c);
    const pc = centers.get(under[c])?.c;
    if (pc) {
      const e = pull.get(under[c]) ?? { axis: [0, 0, 0] as Vec3, n: 0 };
      e.axis = add(e.axis, norm(cross(pc, S.at(c)))); e.n++;
      pull.set(under[c], e);
    }
  }
  if (trenchSide.length) {
    // Nur wo ein Ozean auf Tausenden Kilometern abtaucht, wächst ein Gebirge wie die Anden. Kurze Fronten tragen bloß Vulkankegel.
    const reach = frontLength(S, trenchSide, (a, b) => G.plate[a] === G.plate[b]);
    const sp = spread(S, trenchSide, 700, (m, s) => G.plate[m] === G.plate[s]);
    for (const c of sp.cells) {
      const s = sp.src[c], g = Math.min(1.4, rel[s] / 6) * press[s] * k * mt, d = sp.km[c];
      const x = pos[c * 3], y = pos[c * 3 + 1], z = pos[c * 3 + 2];
      if (G.crust[c]) {
        const ridge = chains(noise, x, y, z, d - 110, gap);
        const up = 900 * g * (0.1 + 2.2 * smooth(1500, 6000, reach[s])) * smooth(-60, 130, d) * (1 - smooth(170, 480, d)) * (0.5 + 0.85 * ridge);
        G.height[c] += pile(up, G.height[c], 6800 * Math.max(0.4, mt));
        if (up > 90) mark(c, Cause.Vulkanbogen, under[s]);
      } else {
        const spot = smooth(0.02, 0.4, noise(x * 17 + 3, y * 17, z * 17));
        const up = 2600 * g * Math.exp(-(((d - 190) / 95) ** 2)) * spot;
        G.height[c] += up * clamp(1 - G.height[c] / 2600, 0, 1);
        if (up > 250) mark(c, Cause.Inselbogen, under[s]);
      }
    }
  }

  // --- 5. Hotspots: ortsfeste Vulkane, die Platte zieht darüber hinweg ---
  const on = runs(W.self);
  const hr = mulberry32(hashStr('hotspot' + W.seed));
  if (on('wetter')) for (let h = 0; h < 6; h++) {
    const v = randomDir(hr), c = S.locate(v[0], v[1], v[2]);
    for (let q = off[c] - 1; q < off[c + 1]; q++) {
      const m = q < off[c] ? c : nb[q], top = q < off[c];
      if (!top && rand() < 0.6) continue;
      if (G.crust[m]) G.height[m] += (top ? 500 : 150) * k;
      else G.height[m] = Math.max(G.height[m], top ? 900 + rand() * 1800 : -700 + rand() * 900);
      mark(m, Cause.Hotspot, NO_PLATE);
    }
  }

  // --- 6. Abtragung, Schelf, alternder Ozeanboden ---
  if (!on('wetter')) {
    // Im Handbetrieb bleibt das Land, wie es ist. Nur junger Meeresboden sinkt mit dem Alter ab.
    for (let c = 0; c < n; c++) if (!G.crust[c] && G.cause[c] === Cause.Ruecken) G.height[c] += (oceanDepth(G.age[c]) - G.height[c]) * 0.3 * k;
  } else {
    const H = G.height, old = H.slice(), front = new Uint8Array(n), still = stillFor(S, noise), far = inland(S, old);
    for (const c of trenchSide) front[c] = 1;
    // Fehlt Kontinent, weil viel zusammengeschoben wurde, wächst er an ruhigen Küsten durch Ablagerungen nach. Zum Land gehören gut 10 % Schelf.
    let crust = 0, dry = 0;
    for (let c = 0; c < n; c++) { crust += G.crust[c]; if (H[c] > 0) dry++; }
    // Schrumpft das Land durch Zusammenstöße, ist die Kruste dicker geworden und schwimmt höher auf
    const want = W.params.land, thick = want ? 250 * clamp((0.9 * want - dry / n) / (0.25 * want), 0, 1) : 0;
    // Inseln sind fast nur Küste und brauchen mehr Schelf, deshalb zählt auch, wie viel Land wirklich trocken liegt.
    const short = clamp((want - dry / n - 0.01) / SLACK, 0, 1), lack = Math.max(clamp(1 - crust / Math.max(1, 1.12 * want * n), 0, 0.4), 0.02 * short), was = G.crust.slice(), basin = smallBasins(S, was);
    const quiet: number[] = [];
    for (let c = 0; c < n; c++) if (was[c] && !front[c]) for (let q = off[c]; q < off[c + 1]; q++) if (!was[nb[q]]) { quiet.push(c); break; }
    // Ohne Gegengewicht verlanden mehr Buchten, als Land verloren geht, und die Kontinente wachsen immer weiter zu. Liegt mehr Land
    // trocken als eingestellt, ruht das Verlanden, und Brandung und abtauchende Platten nagen die Küsten ab.
    const over = want ? clamp((dry / n - want + 0.01) / SLACK, 0, 1) : 0, fill = 1 - over;
    // Fehlt Land, sinken die Küsten langsamer ein. Sonst verlöre eine Inselwelt, die fast nur aus Küste besteht, anfangs ein Viertel.
    const hold = 1 - 0.9 * Math.min(1, 2.5 * short);
    const margin = spread(S, quiet, 1300, (m) => !was[m] && G.cause[m] !== Cause.Graben);
    for (let c = 0; c < n; c++) {
      let sum = 0, same = 0, seaSide = false, active = false;
      const deg = off[c + 1] - off[c];
      let low = old[c];
      for (let q = off[c]; q < off[c + 1]; q++) {
        const m = nb[q];
        if (old[m] < low) low = old[m];
        if (was[m] === was[c]) { sum += old[m]; same++; }
        if (!was[m]) seaSide = true;
        if (front[m]) active = true;
      }
      if (was[c]) {
        if (same) H[c] += (sum / same - old[c]) * 0.05 * k;
        // Leichte Kruste schwimmt auf. Wie hoch, hängt von langsamen Strömungen im Mantel ab: Manche Senke bleibt ein Flachmeer.
                // Über heißem Mantel wölben sich weite Hochländer auf, wie im Süden Afrikas oder in Brasilien
        const high = 880 * smooth(0.08, 0.42, still.broad[c]), deep = smooth(400, 1400, far[c]),
          // Flüsse aus dem Inneren haben einen weiten Weg und brauchen Gefälle: Weit weg vom Meer liegt das Land höher, als Hügelland und flache Becken
          hills = deep * (60 + 420 * still.hills[c]), base = plains(150 + thick + high + still.level[c]), level = base + (base > 0 ? hills : 0);
        // Unter alten Gebirgen steckt dicke, leichte Kruste, die nachhebt, was der Regen abträgt. So blieben Ural und Appalachen über 300 Mio. Jahre stehen.
        const root = G.cause[c] === Cause.Kollision ? 780 * (1 + 0.5 * deep) * (1 - smooth(250, 600, W.t - G.causeT[c])) * still.root[c] : 0;
        const plain = clamp(level, -130, 600 + high + hills) + root;
        // Eingesunkene Becken bleiben eine Weile unter Wasser, dann sind sie zugeschüttet
        const sunk = G.cause[c] === Cause.Senke;
        if (sunk && W.t - G.causeT[c] > 60 + ((G.causeT[c] * 7.3) % 80)) G.cause[c] = Cause.Kern;
        if (sunk) H[c] += (-120 - H[c]) * 0.35 * k;
        else if (H[c] > plain) H[c] -= (H[c] - plain) * Math.min(0.5, wear(H[c], (old[c] - Math.max(0, low)) / S.spacingKm, pos[c * 3 + 1]) * k);
        if (H[c] < -160) H[c] += (-160 - H[c]) * 0.3 * k;
        if (seaSide) {
          if (!active && H[c] > -90 && H[c] < 1500) H[c] += (-90 - H[c]) * 0.14 * hold * k;
          // Die Brandung nimmt Spitzen weg, die nur noch an einer Zelle hängen
          if ((same <= 1 && G.cause[c] !== Cause.Inselbogen && rand() < 0.12 * k) || (over && rand() < over * gnaw(deg - same) * k)) { G.crust[c] = 0; G.age[c] = 80; H[c] = -1200; G.cause[c] = Cause.Ruecken; G.causeBy[c] = NO_PLATE; }
        } else if (!sunk) {
          if (H[c] < level) H[c] += (level - H[c]) * 0.09 * k;
        }
      } else {
        const island = G.cause[c] === Cause.Hotspot || G.cause[c] === Cause.Inselbogen, land = deg - same;
        // Auf altem Boden liegt viel Schlamm. Junge Risse haben noch kein Schelf, alte Küsten je nach Gegend ein schmales oder breites.
        const age = G.age[c];
        let bed = oceanDepth(age) + 3.5 * Math.min(age, 140);
        if (margin.src[c] >= 0) {
          const wide = 30 + 300 * smooth(10, 70, age) * still.shelf[c];
          bed = Math.max(bed, marginDepth(margin.km[c] - S.spacingKm * 0.5, wide, bed));
        }
        // Zieht der Graben weiter, erlischt der Inselbogen dahinter. Er kühlt aus und sinkt, wie die Rücken östlich der Philippinen.
        const dead = G.cause[c] === Cause.Inselbogen && W.t - G.causeT[c] >= 10;
        H[c] += (bed - H[c]) * (dead ? 0.16 : island ? 0.05 : 0.3) * k;
        if (G.cause[c] === Cause.Inselbogen && H[c] > 350) { G.crust[c] = 1; G.age[c] = 0; }
        // Buchten, enge Spalten und abgeschnittene Becken füllen sich mit dem Schutt der Kontinente ringsum
        else if (land >= 2 && rand() < k * (basin[c] ? 0.4 * fill : active ? 0 : land >= 4 ? 0.12 * fill : land === 3 ? lack * 2 : land === 2 ? lack * 0.5 : 0)) { G.crust[c] = 1; G.age[c] = 0; H[c] = -140; G.cause[c] = Cause.Kern; G.causeBy[c] = NO_PLATE; }
        else if (G.cause[c] === Cause.Graben && W.t - G.causeT[c] > 15) { G.cause[c] = Cause.Ruecken; G.causeBy[c] = NO_PLATE; }
      }
    }
  }
  W.f = G;
  if (on('wetter')) sinkBasins(S, W, rand, 4);
  if (on('wetter') && on('platten')) tear(S, W, noise, k);

  if (on('wetter')) silt(S, G, k);

  // --- 7. Kräfte: bremsende Kollision, Verschmelzen, Zug der abtauchenden Platten ---
  const contact: Record<string, number> = {};
  for (const [key, e] of pairs) {
    if (e.cells < 4) { if (W.contact[key]) contact[key] = W.contact[key]; continue; }
    const before = W.contact[key] ?? 0;
    contact[key] = before + dt;
    if (!before && e.cells >= 8) W.events.push({ t: W.t, kind: 'kollision', a: e.a, b: e.b, cell: e.cell });
    if (!on('platten')) continue;
    const A = byId.get(e.a)!, B = byId.get(e.b)!, ma = contCells[e.a] + 1, mb = contCells[e.b] + 1, d = sub(B.w, A.w), brake = 1 - 0.7 ** k;
    A.w = add(A.w, scale(d, (brake * mb) / (ma + mb)));
    B.w = sub(B.w, scale(d, (brake * ma) / (ma + mb)));
    if (contact[key] >= WELD_MYR || mb < 60) { weld(S, W, e.a, e.b, e.cell, clash, ma, mb); delete contact[key]; }
  }
  W.contact = contact;
  if (on('platten')) for (const [id, e] of pull) {
    const p = byId.get(id)!;
    if (len(e.axis) > 1e-6) p.w = add(p.w, scale(norm(e.axis), 0.35 * k * CM_YR * Math.min(1, e.n / 30)));
  }

  // --- 8. Aufbrechen großer Platten ---
  const now = plateCenters(S, G.plate), alive = W.plates.filter((p) => now.has(p.id));
  // Der Urkontinent reißt nacheinander auf, immer am größten Rest. Das dauert wie auf der Erde gut 100 Mio. Jahre.
  const drifting = on('platten'), breaking = W.params.layout === 'pangaea' && W.t <= RIFTS.at(-1)! + 15;
  let broke = false;
  if (drifting && breaking && RIFTS.some((t, i) => Math.ceil((t + (hashStr(`${W.seed}/riss${i}`) % 15)) / dt) * dt === W.t)) {
    const crust = new Int32Array(256);
    let all = 0;
    for (let c = 0; c < n; c++) if (G.crust[c]) { crust[G.plate[c]]++; all++; }
    const big = alive.filter((p) => crust[p.id] > all * 0.14).sort((a, b) => crust[b.id] - crust[a.id]);
    for (const p of big.slice(0, 2)) if ((broke = split(S, W, p, now.get(p.id)!.c, noise, rand, true))) break;
  }
  if (drifting && !breaking) broke = disperse(S, W, now, noise, rand, dt);
  if (drifting) for (const p of alive) {
    const info = now.get(p.id)!, share = info.cells / n;
    if (broke || breaking || share < 0.1 || W.plates.length >= MAX_PLATES) continue;
    const rate = 0.0035 * (share / 0.1) * (contCells[p.id] / info.cells > 0.25 ? 1.5 : 0.7) * (alive.length < W.params.plates * 0.7 ? 2.5 : 1);
    if (rand() < 1 - Math.exp(-rate * dt)) broke = split(S, W, p, info.c, noise, rand);
  }

  tidy(S, W);
  const end = plateCenters(S, G.plate);
  for (const p of W.plates) {
    if (!p.alive) continue;
    const info = end.get(p.id);
    if (!info) {
      p.alive = false;
      if (!W.events.some((e) => e.kind === 'verschmelzung' && e.b === p.id && e.t === W.t)) W.events.push({ t: W.t, kind: 'abgetaucht', a: p.id, b: NO_PLATE, cell: 0 });
      continue;
    }
    p.w = limitSpeed(p.w, info.c, MAX_SPEED);
    const s = len(velocityAt(p.w, info.c));
    if (drifting && s < 1.5 && s > 1e-3) p.w = scale(p.w, 1.12);
  }
  fillPits(S, G);
}

/**
 * Einzelne Zellen mitten im Hochgebirge, die weit unter ihren Nachbarn liegen, sehen wie Löcher aus: oft ein Rest Meeresboden,
 * den die zusammenstoßenden Platten eingeschlossen haben. Sie füllen sich mit dem Schutt der Berge. Gemessen wird am
 * zweitniedrigsten Nachbarn, damit auch Löcher aus zwei Zellen verschwinden. Senken am Rand eines Gebirges bleiben.
 */
export function fillPits(S: Sphere, F: Fields) {
  const H = F.height, fill: [number, number][] = [];
  for (let c = 0; c < S.n; c++) {
    let lo = Infinity, next = Infinity, sum = 0;
    for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const h = H[S.nb[q]];
      sum += h;
      if (h < lo) { next = lo; lo = h; } else if (h < next) next = h;
    }
    const mean = sum / (S.off[c + 1] - S.off[c]);
    if (mean > PIT_HIGH && H[c] < next - 300 && H[c] < mean - 900) fill.push([c, next - 150]);
  }
  for (const [c, h] of fill) {
    if (!F.crust[c]) { F.crust[c] = 1; F.age[c] = 0; F.cause[c] = Cause.Kern; F.causeBy[c] = NO_PLATE; }
    H[c] = h;
  }
}

/**
 * Ein Urkontinent hält nicht ewig. Unter ihm staut sich die Wärme des Mantels, nach einiger Zeit reißt er auf, und dem ersten
 * Riss folgen bald weitere. Solange er zerfällt, treiben alle Stücke von der gemeinsamen Mitte weg, denn dort steigt der Mantel
 * auf und ringsum taucht Meeresboden ab. Ohne diesen Zug nach außen blieben sie an den Enden der Risse verbunden, und statt
 * neuer Ozeane entstünden nur Meere mitten im Land. Liefert, ob in diesem Schritt eine Platte gerissen ist.
 */
function disperse(S: Sphere, W: World, now: Map<number, { c: Vec3; cells: number }>, noise: Noise3, rand: Rand, dt: number): boolean {
  const f = W.f, seen = new Uint8Array(S.n);
  let mass: number[] = [], all = 0;
  for (let c = 0; c < S.n; c++) {
    if (!f.crust[c]) continue;
    all++;
    if (seen[c]) continue;
    const list = component(S, c, seen, (m) => f.crust[m] === 1);
    if (list.length > mass.length) mass = list;
  }
  if (mass.length < SUPER * all) return false;
  const parts = new Map<number, { sum: Vec3; cells: number }>();
  let sum: Vec3 = [0, 0, 0];
  for (const c of mass) {
    const v = S.at(c), e = parts.get(f.plate[c]) ?? { sum: [0, 0, 0] as Vec3, cells: 0 };
    e.sum = add(e.sum, v); e.cells++; sum = add(sum, v);
    parts.set(f.plate[c], e);
  }
  const big = [...parts].filter(([, e]) => e.cells > 0.05 * mass.length).sort((a, b) => b[1].cells - a[1].cells), ids = new Set(big.map(([id]) => id));
  const torn = W.events.filter((e) => e.kind === 'bruch' && W.t - e.t < SCATTER_MYR && ids.has(e.a) && ids.has(e.b)).length > 0;
  if (!big.length) return false;
  const [id, top] = big[0];
  let broke = false;
  if (top.cells > 0.3 * mass.length && W.plates.length < MAX_PLATES && rand() < 1 - Math.exp(-dt / (torn ? 25 : 110))) broke = split(S, W, W.plates[id], now.get(id)!.c, noise, rand, true);
  if (torn) {
    const mid = norm(sum);
    for (const [p, e] of big) {
      const c = norm(e.sum), out = sub(scale(c, dot(c, mid)), mid);
      W.plates[p].w = add(W.plates[p].w, scale(cross(c, out), 0.8 * (dt / 5) * CM_YR));
    }
  }
  return broke;
}

/**
 * Lässt im Inneren der Kontinente Becken einsinken, in denen Binnenmeere und große Seen stehen, vom Umfang des
 * Viktoriasees bis zum Kaspischen Meer. Eine Welt mit erdähnlich viel Land hat im Schnitt gut 20 davon.
 */
function sinkBasins(S: Sphere, W: World, rand: Rand, tries: number) {
  const { n, off, nb } = S, f = W.f, H = f.height, seen = new Uint8Array(n), sizes: number[] = [];
  let land = 0;
  for (let c = 0; c < n; c++) {
    if (H[c] > 0) land++;
    else if (!seen[c]) sizes.push(component(S, c, seen, (m) => H[m] <= 0).length);
  }
  const want = (18 + (hashStr('seen' + W.seed) % 10)) * Math.min(1.5, land / n / 0.29) * (W.params.layout === 'inseln' ? 0.4 : 1);
  let missing = Math.round(want) - (sizes.length - 1);
  const dry = (c: number) => { if (!f.crust[c] || H[c] <= 0) return false; for (let q = off[c]; q < off[c + 1]; q++) if (H[nb[q]] <= 0) return false; return true; };
  for (let i = 0; i < tries && missing > 0; i++) {
    const c = Math.floor(rand() * n);
    if (!dry(c) || H[c] > 900) { if (!f.crust[c]) i -= 0.7; continue; }
    // Langgestreckt in eine Richtung, wie Grabenseen, Größe von 15.000 bis 350.000 km²
    const cells = Math.max(1, Math.round((n / 510e6) * 15000 * 23 ** (rand() ** 1.6))), way = randomDir(rand), at = S.at(c), list = [c], inside = new Set(list);
    while (list.length < cells) {
      let next = -1, low = Infinity;
      for (const x of list) for (let q = off[x]; q < off[x + 1]; q++) {
        const m = nb[q];
        if (inside.has(m) || !dry(m) || H[m] > 1500) continue;
        const d = sub(S.at(m), at), g = len(d) * (1 - 0.6 * Math.abs(dot(norm(d), way))) * (0.6 + 0.8 * rand());
        if (g < low) { low = g; next = m; }
      }
      if (next < 0) break;
      list.push(next); inside.add(next);
    }
    for (const x of list) { H[x] = -60 - 80 * rand(); f.cause[x] = Cause.Senke; f.causeT[x] = W.t; f.causeBy[x] = NO_PLATE; }
    missing--;
  }
}

/**
 * Flache, schmale Rinnen, die sich über tausende Kilometer mitten durch einen Kontinent ziehen, gibt es auf der Erde nicht: Flüsse
 * und Küsten schütten sie zu. Kurze Meerengen, tiefe Gräben und Meere zwischen zwei Platten bleiben.
 */
function silt(S: Sphere, f: Fields, k: number) {
  const { n, off, nb, pos } = S, H = f.height, narrow = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    if (H[c] > 0 || H[c] < -600 || f.cause[c] === Cause.Riss || f.cause[c] === Cause.Senke) continue;
    const ring = new Set<number>();
    for (let q = off[c]; q < off[c + 1]; q++) for (const m of [nb[q], ...nb.subarray(off[nb[q]], off[nb[q] + 1])]) if (H[m] > 0) ring.add(m);
    // Eng ist es, wenn sich Land auf zwei gegenüberliegenden Seiten befindet
    const dirs = [...ring].map((m) => norm([pos[m * 3] - pos[c * 3], pos[m * 3 + 1] - pos[c * 3 + 1], pos[m * 3 + 2] - pos[c * 3 + 2]]));
    if (dirs.some((a, i) => dirs.some((b, j) => j > i && dot(a, b) < -0.8))) narrow[c] = 1;
  }
  const seen = new Uint8Array(n);
  for (let c = 0; c < n; c++) {
    if (!narrow[c] || seen[c]) continue;
    const part = component(S, c, seen, (m) => narrow[m] === 1);
    if (part.length * S.spacingKm < 2000 || part.some((x) => f.plate[x] !== f.plate[c])) continue;
    for (const x of part) H[x] += (60 - H[x]) * 0.25 * k;
  }
}

/** Abstand jeder Zelle zum nächsten Meer in km, in Zellschritten gezählt und deshalb nur ungefähr */
function inland(S: Sphere, H: Float32Array): Float32Array {
  const { n, off, nb } = S, km = new Float32Array(n).fill(-1), queue = new Int32Array(n);
  let end = 0;
  for (let c = 0; c < n; c++) if (H[c] <= 0) { km[c] = 0; queue[end++] = c; }
  for (let i = 0; i < end; i++) for (let q = off[queue[i]]; q < off[queue[i] + 1]; q++) {
    const m = nb[q];
    if (km[m] < 0) { km[m] = km[queue[i]] + S.spacingKm; queue[end++] = m; }
  }
  return km;
}

/** So lange zerrt es an einem Grabenbruch, danach schüttet der Schutt ihn zu */
const TEAR_MYR = 30;
/**
 * Grabenbrüche wie in Ostafrika und am Baikalsee: Ein Kontinent wird gedehnt, reißt aber (noch) nicht durch. Der Boden sinkt ein,
 * die Ränder heben sich, daneben brechen Vulkane aus. In den tiefsten Stücken stehen lange, schmale Seen.
 */
function tear(S: Sphere, W: World, noise: Noise3, k: number) {
  const { n, off, nb } = S, f = W.f, H = f.height, rand = mulberry32(hashStr(`graben${W.seed}:${W.t}`));
  const inner = (c: number) => { if (!f.crust[c] || H[c] < 60) return false; for (let q = off[c]; q < off[c + 1]; q++) if (H[nb[q]] <= 0) return false; return true; };
  let old = Infinity;
  for (let c = 0; c < n; c++) if (f.cause[c] === Cause.Riss) old = Math.min(old, W.t - f.causeT[c]);
  // Ein neuer Graben entsteht, wenn der letzte zur Ruhe kommt
  if (old >= TEAR_MYR * 0.7 && rand() < 0.35 * k) {
    let best: number[] = [];
    for (let go = 0; go < 24; go++) {
      let c = Math.floor(rand() * n);
      if (!inner(c) || H[c] > 1800) continue;
      // Der Riss läuft in eine Richtung und schlängelt sich dabei
      const path = [c], far = (1600 + 2200 * rand()) / S.spacingKm, at = S.at(c), way = randomDir(rand);
      let d = norm(sub(way, scale(at, dot(way, at))));
      while (path.length < far) {
        const v = S.at(c), bend = 0.5 * noise(v[0] * 6 + 31, v[1] * 6, v[2] * 6), side = cross(v, d), to = norm(add(d, scale(side, bend)));
        let next = -1, top = 0.35;
        for (let q = off[c]; q < off[c + 1]; q++) { const m = nb[q], x = dot(norm(sub(S.at(m), v)), to); if (x > top && inner(m) && H[m] < 2600) { top = x; next = m; } }
        if (next < 0) break;
        d = norm(sub(d, scale(S.at(next), dot(d, S.at(next))))); c = next; path.push(c);
      }
      if (path.length > best.length) best = path;
    }
    if (best.length * S.spacingKm > 900) for (const c of best) { f.cause[c] = Cause.Riss; f.causeT[c] = W.t; f.causeBy[c] = NO_PLATE; }
  }
  for (let c = 0; c < n; c++) {
    if (f.cause[c] !== Cause.Riss) continue;
    const ago = W.t - f.causeT[c];
    if (ago >= TEAR_MYR * 2) { f.cause[c] = Cause.Kern; continue; }
    if (ago >= TEAR_MYR) continue;
    // Der Graben besteht aus einzelnen Becken mit Schwellen dazwischen
    const v = S.at(c), floor = 620 + 900 * noise(v[0] * 17, v[1] * 17 + 3, v[2] * 17);
    if (H[c] > floor) H[c] += (Math.max(180, floor) - H[c]) * 0.45 * k;
    for (let q = off[c]; q < off[c + 1]; q++) {
      const m = nb[q];
      if (f.cause[m] === Cause.Riss || !inner(m)) continue;
      const u = S.at(m), rim = 1900 + 1300 * noise(u[0] * 11 + 5, u[1] * 11, u[2] * 11);
      if (H[m] < rim) H[m] += (rim - H[m]) * 0.3 * k;
      if (ago > 5 && rand() < 0.012 * k) { H[m] = Math.max(H[m], 3200 + 2200 * rand()); f.cause[m] = Cause.Hotspot; f.causeT[m] = W.t; f.causeBy[m] = NO_PLATE; }
    }
  }
}

/** Meeresbecken ohne Verbindung zum Weltmeer, die klein genug sind, um zu verlanden */
function smallBasins(S: Sphere, crust: Uint8Array): Uint8Array {
  const seen = new Uint8Array(S.n), out = new Uint8Array(S.n);
  for (let c = 0; c < S.n; c++) {
    if (seen[c] || crust[c]) continue;
    const part = component(S, c, seen, (m) => crust[m] === 0);
    if (part.length < BASIN * S.n) for (const m of part) out[m] = 1;
  }
  return out;
}

/** Der Kontinent der schwächeren Platte wird an die stärkere angeschweißt. */
function weld(S: Sphere, W: World, winner: number, loser: number, cell: number, clash: Uint8Array, mw: number, ml: number) {
  const f = W.f, seen = new Uint8Array(S.n);
  let moved = 0;
  for (let c = 0; c < S.n; c++) {
    if (clash[c] !== 1 || f.plate[c] !== winner) continue;
    for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q];
      if (seen[m] || f.plate[m] !== loser || !f.crust[m]) continue;
      for (const x of component(S, m, seen, (y) => f.plate[y] === loser && f.crust[y] === 1)) { f.plate[x] = winner; moved++; }
    }
  }
  const A = W.plates[winner], B = W.plates[loser];
  A.w = scale(add(scale(A.w, mw), scale(B.w, ml)), 1 / (mw + ml));
  if (moved > 30) W.events.push({ t: W.t, kind: 'verschmelzung', a: winner, b: loser, cell });
}

/**
 * Teilt eine Platte entlang einer unregelmäßigen Linie. Beide Teile treiben auseinander.
 * Mit `rift` geht der Riss durch den Kontinent, und zwar von mehreren möglichen durch die schmalste Stelle.
 */
function split(S: Sphere, W: World, p: Plate, c: Vec3, noise: Noise3, rand: Rand, rift = false): boolean {
  const f = W.f;
  if (rift) {
    let sum: Vec3 = [0, 0, 0];
    for (let i = 0; i < S.n; i++) if (f.plate[i] === p.id && f.crust[i]) sum = add(sum, S.at(i));
    c = norm(sum);
  }
  let part: number[] = [], first = -1, side: Vec3 = c, best = Infinity;
  for (let go = 0; go < (rift ? 10 : 1); go++) {
    const d = randomDir(rand), to = norm(sub(d, scale(c, dot(d, c)))), shift = rift ? (rand() - 0.5) * 0.35 : 0, mine: number[] = [];
    let start = -1, total = 0, crust = 0, cut = 0, long = 0;
    for (let i = 0; i < S.n; i++) {
      if (f.plate[i] !== p.id) continue;
      total++; crust += f.crust[i];
      const v = S.at(i), g = dot(v, to) + shift + 0.24 * noise(v[0] * 2.6 + 7, v[1] * 2.6, v[2] * 2.6) + 0.09 * noise(v[0] * 7, v[1] * 7, v[2] * 7) + 0.03 * noise(v[0] * 19, v[1] * 19, v[2] * 19);
      if (f.crust[i] && Math.abs(g) < 0.03) long++;
      if (g > 0) { mine.push(i); cut += f.crust[i]; if (start < 0 && g < 0.03 && (f.crust[i] || !rift)) start = i; }
    }
    if (start < 0) continue;
    // Kontinente reißen in der Mitte auf, kleine Splitter bricht kein Graben ab
    const less = Math.min(cut, crust - cut);
    if (rift ? less < 0.22 * crust : mine.length < total * 0.2 || mine.length > total * 0.8 || (less > 0.03 * crust && less < 0.25 * crust)) continue;
    if (long < best) { best = long; part = mine; first = start; side = to; }
  }
  if (first < 0) return false;
  const id = W.plates.length;
  for (const i of part) f.plate[i] = id;
  const push = scale(cross(c, side), 2.2 * CM_YR);
  W.plates.push({ id, name: freshName(rand, W), w: add(p.w, push), alive: true });
  p.w = sub(p.w, push);
  W.events.push({ t: W.t, kind: 'bruch', a: p.id, b: id, cell: first });
  return true;
}

function tidy(S: Sphere, W: World) {
  smoothPlates(S, W.f.plate, 1);
  absorbBits(S, W.f.plate);
}
/** Bis zu so vielen Zellen verschlucken die Nachbarn eine Platte im nächsten Zeitschritt. */
export const smallest = (cells: number) => Math.max(6, cells / 2500);
/** Winzige abgerissene Plattenreste gehen an die Nachbarplatte. `keep` bleibt, wie sie ist. */
export function absorbBits(S: Sphere, plate: Uint8Array, keep = -1) {
  const seen = new Uint8Array(S.n), limit = smallest(S.n);
  for (let c = 0; c < S.n; c++) {
    if (seen[c]) continue;
    const p = plate[c], list = component(S, c, seen, (m) => plate[m] === p);
    if (list.length > limit || p === keep) continue;
    const around = new Map<number, number>();
    for (const x of list) for (let q = S.off[x]; q < S.off[x + 1]; q++) {
      const o = plate[S.nb[q]];
      if (o !== p) around.set(o, (around.get(o) ?? 0) + 1);
    }
    const best = [...around].sort((a, b) => b[1] - a[1])[0];
    if (best) for (const x of list) plate[x] = best[0];
  }
}

export function landShare(W: World): number {
  let land = 0;
  for (const h of W.f.height) if (h > W.sea) land++;
  return land / W.f.height.length;
}

/** Blickrichtung, aus der am meisten Land zu sehen ist */
export function landSide(S: Sphere, W: World): Vec3 {
  let best: Vec3 = [0, 0, 1], most = -1;
  for (let i = 0; i < 160; i++) {
    const y = (1 - (2 * i + 1) / 160) * 0.6, r = Math.sqrt(1 - y * y), v: Vec3 = [Math.cos(i * 2.39996) * r, y, Math.sin(i * 2.39996) * r];
    let sum = 0;
    for (let c = 0; c < S.n; c += 16) if (W.f.height[c] > W.sea) sum += Math.max(0, dot(v, S.at(c)));
    if (sum > most) { most = sum; best = v; }
  }
  return best;
}
