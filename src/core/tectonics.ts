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
import { fbm, hashStr, makeName, makeNoise, mulberry32, type Noise3, type Rand } from './random';
import { RADIUS_KM, type Sphere } from './sphere';
import { add, apply, clamp, cross, dot, len, norm, rotation, scale, smooth, sub, type Vec3 } from './vec';
import { Cause, NO_PLATE, emptyFields, type Params, type Plate, type World } from './world';

export const STEP_MYR = 5;
/** 1 cm pro Jahr = 10 km je Million Jahre, als Winkel auf der Kugel */
export const CM_YR = 10 / RADIUS_KM;
const MAX_PLATES = 250;
const MAX_SPEED = 9;
/** So lange drücken zwei Kontinente gegeneinander, bis sie zu einer Platte verschmelzen. */
const WELD_MYR = 20;

export const oceanDepth = (age: number) =>
  -(age < 20 ? 2600 + 365 * Math.sqrt(Math.max(0, age)) : 5651 - 2473 * Math.exp(-0.0278 * age));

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

/** Ausgangslage: Platten und Kontinente, noch ohne Gebirge. Die Gebirge entstehen durch `driftStep`. */
export function createWorld(S: Sphere, name: string, seed: string, params: Params): World {
  const rand = mulberry32(hashStr('platten' + seed)), f = emptyFields(S.n);
  const noise = makeNoise(mulberry32(hashStr('kontinente' + seed)));

  // Platten wachsen in zufälliger Reihenfolge von ihren Startzellen aus
  const count = clamp(Math.round(params.plates), 2, 40);
  f.plate.fill(NO_PLATE);
  const front: number[] = [];
  for (let p = 0; p < count; p++) {
    let c: number;
    do c = Math.floor(rand() * S.n); while (f.plate[c] !== NO_PLATE);
    f.plate[c] = p; front.push(c);
  }
  while (front.length) {
    const i = Math.floor(rand() * front.length), c = front[i];
    front[i] = front[front.length - 1]; front.pop();
    for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q];
      if (f.plate[m] === NO_PLATE) { f.plate[m] = f.plate[c]; front.push(m); }
    }
  }
  smoothPlates(S, f.plate, 4);

  // Kontinente: Rauschen plus Schwerpunkte, dann genau der gewünschte Anteil
  const cores = Array.from({ length: params.layout === 'pangaea' ? 1 : 5 }, () => randomDir(rand));
  if (params.layout === 'pangaea') cores[0] = norm([cores[0][0], cores[0][1] * 0.3, cores[0][2]]);
  const freq = params.layout === 'inseln' ? 3.6 : 1.7, pull = params.layout === 'pangaea' ? 1.6 : params.layout === 'erde' ? 0.45 : 0;
  const score = new Float32Array(S.n);
  for (let c = 0; c < S.n; c++) {
    const v = S.at(c);
    let near = -1;
    for (const k of cores) near = Math.max(near, dot(v, k));
    score[c] = fbm(noise, v[0] * freq + 5, v[1] * freq, v[2] * freq, 6, 0.55) + pull * near;
  }
  const limit = score.slice().sort()[clamp(Math.floor((1 - params.land) * S.n), 0, S.n - 1)];
  const edge: number[] = [], border: number[] = [];
  for (let c = 0; c < S.n; c++) f.crust[c] = score[c] >= limit ? 1 : 0;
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

  // Bewegung: beim Urkontinent nach außen, sonst zufällig
  const centers = plateCenters(S, f.plate), used = new Set<string>(), plates: Plate[] = [];
  for (let p = 0; p < count; p++) {
    const c = centers.get(p)?.c ?? S.at(0);
    let dir = randomDir(rand);
    if (params.layout === 'pangaea') dir = add(sub(c, cores[0]), scale(dir, 0.4));
    dir = norm(sub(dir, scale(c, dot(dir, c))));
    plates.push({ id: p, name: plateName(rand, used), w: withVelocity(scale(c, (rand() - 0.5) * 2 * CM_YR), c, scale(dir, 2.5 + rand() * 4)), alive: centers.has(p) });
  }
  return { name, seed, cells: S.n, t: 0, sea: 0, params: { ...params }, plates, events: [], contact: {}, f };
}

function plateName(rand: Rand, used: Set<string>): string {
  let n: string;
  do n = makeName(rand); while (used.has(n));
  used.add(n);
  return n;
}

/** Mehrheitsregel: glättet ausgefranste Plattengrenzen. */
function smoothPlates(S: Sphere, plate: Uint8Array, passes: number) {
  const cnt = new Map<number, number>();
  for (let it = 0; it < passes; it++) {
    const old = plate.slice();
    for (let c = 0; c < S.n; c++) {
      cnt.clear();
      let best = old[c], bn = 0;
      for (let q = S.off[c]; q < S.off[c + 1]; q++) {
        const p = old[S.nb[q]], k = (cnt.get(p) ?? 0) + 1;
        cnt.set(p, k);
        if (k > bn) { bn = k; best = p; }
      }
      if (bn > (S.off[c + 1] - S.off[c]) / 2) plate[c] = best;
    }
  }
}

const noiseCache = new Map<string, Noise3>();
function noiseFor(seed: string): Noise3 {
  let n = noiseCache.get(seed);
  if (!n) {
    noiseCache.clear();
    noiseCache.set(seed, (n = makeNoise(mulberry32(hashStr('gebirge' + seed)))));
  }
  return n;
}

const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Ein Zeitschritt. Verändert `W` direkt. */
export function driftStep(S: Sphere, W: World, dt = STEP_MYR): void {
  const { n, pos, off, nb } = S, F = W.f, k = dt / 5;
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
  const backOf = new Map(back.map((b) => [b.id, b.m]));
  const rim: number[] = [];
  for (let c = 0; c < n; c++) for (let q = off[c]; q < off[c + 1]; q++) if (F.plate[nb[q]] !== F.plate[c]) { rim.push(c); break; }
  const nearRim = spread(S, rim, maxDisp + 3 * S.spacingKm, () => true).src;

  const G = emptyFields(n);
  G.plate.fill(NO_PLATE);
  const under = new Uint8Array(n).fill(NO_PLATE), clash = new Uint8Array(n), rel = new Float32Array(n); // clash: 1 Kontinente, 2 Abtauchen
  const candP: number[] = [], candS: number[] = [];
  const beats = (p: number, s: number, p2: number, s2: number) => {
    if (F.crust[s] !== F.crust[s2]) return F.crust[s] > F.crust[s2];
    if (F.crust[s]) return contCells[p] !== contCells[p2] ? contCells[p] > contCells[p2] : p < p2;
    return seaAge[p] !== seaAge[p2] ? seaAge[p] < seaAge[p2] : p < p2;
  };
  for (let c = 0; c < n; c++) {
    const v = S.at(c);
    candP.length = 0; candS.length = 0;
    const test = (id: number, m: ReturnType<typeof rotation>) => {
      const u = apply(m, v), s = S.locate(u[0], u[1], u[2]);
      if (F.plate[s] === id) { candP.push(id); candS.push(s); }
    };
    if (nearRim[c] < 0) test(F.plate[c], backOf.get(F.plate[c])!);
    else for (const b of back) test(b.id, b.m);
    if (!candP.length) continue;
    let w = 0;
    for (let i = 1; i < candP.length; i++) if (beats(candP[i], candS[i], candP[w], candS[w])) w = i;
    const p = candP[w], s = candS[w];
    G.plate[c] = p; G.crust[c] = F.crust[s];
    G.cause[c] = F.cause[s]; G.causeT[c] = F.causeT[s]; G.causeBy[c] = F.causeBy[s];
    // Höhe und Alter zwischen den Nachbarn derselben Platte mitteln
    const u = apply(backOf.get(p)!, v);
    let sw = 0, sh = 0, sa = 0;
    const mix = (m: number) => {
      if (F.plate[m] !== p || F.crust[m] !== F.crust[s]) return;
      const dx = pos[m * 3] - u[0], dy = pos[m * 3 + 1] - u[1], dz = pos[m * 3 + 2] - u[2];
      const g = 1 / ((dx * dx + dy * dy + dz * dz) * n + 0.15) ** 3;
      sw += g; sh += g * F.height[m]; sa += g * F.age[m];
    };
    mix(s);
    for (let q = off[s]; q < off[s + 1]; q++) mix(nb[q]);
    G.height[c] = sh / sw; G.age[c] = F.crust[s] ? 0 : sa / sw + dt;
    for (let i = 0; i < candP.length; i++) {
      if (i === w) continue;
      const o = candP[i], cm = len(velocityAt(sub(byId.get(p)!.w, byId.get(o)!.w), v));
      if (cm < 0.6) continue;
      const kind = F.crust[s] && F.crust[candS[i]] ? 1 : F.crust[candS[i]] ? 0 : 2;
      if (kind && (!clash[c] || kind < clash[c] || cm > rel[c])) { clash[c] = kind; under[c] = o; rel[c] = cm; }
    }
  }

  // --- 2. Lücken: neuer Ozeanboden am Mittelozeanischen Rücken ---
  {
    const queue: number[] = [];
    for (let c = 0; c < n; c++) if (G.plate[c] !== NO_PLATE) for (let q = off[c]; q < off[c + 1]; q++) if (G.plate[nb[q]] === NO_PLATE) { queue.push(c); break; }
    for (let x = 0; x < queue.length; x++) for (let q = off[queue[x]]; q < off[queue[x] + 1]; q++) {
      const m = nb[q];
      if (G.plate[m] !== NO_PLATE) continue;
      G.plate[m] = G.plate[queue[x]];
      G.height[m] = oceanDepth(0) + 250 * noise(pos[m * 3] * 20, pos[m * 3 + 1] * 20, pos[m * 3 + 2] * 20);
      G.cause[m] = Cause.Ruecken; G.causeT[m] = W.t + dt;
      queue.push(m);
    }
  }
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
    for (const c of sp.cells) {
      const s = sp.src[c], v = rel[s], x = sp.km[c] / (260 + 90 * v);
      if (x >= 1) continue;
      const ridge = 1 - Math.abs(noise(pos[c * 3] * 13, pos[c * 3 + 1] * 13, pos[c * 3 + 2] * 13)) * 1.5;
      const up = 2300 * k * mt * Math.min(1.3, 0.3 + v / 6) * press[s] * (1 - x * x) ** 2 * (0.45 + 0.75 * ridge);
      G.height[c] += up * clamp(1 - G.height[c] / (9000 * Math.max(0.4, mt)), 0, 1);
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
    const sp = spread(S, trenchSide, 700, (m, s) => G.plate[m] === G.plate[s]);
    for (const c of sp.cells) {
      const s = sp.src[c], g = Math.min(1.4, rel[s] / 6) * press[s] * k * mt, d = sp.km[c];
      const x = pos[c * 3], y = pos[c * 3 + 1], z = pos[c * 3 + 2];
      if (G.crust[c]) {
        const ridge = 1 - Math.abs(noise(x * 13, y * 13, z * 13)) * 1.5;
        const up = 1000 * g * smooth(-60, 130, d) * (1 - smooth(200, 620, d)) * (0.4 + 0.8 * ridge);
        G.height[c] += up * clamp(1 - G.height[c] / (6800 * Math.max(0.4, mt)), 0, 1);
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
  const hr = mulberry32(hashStr('hotspot' + W.seed));
  for (let h = 0; h < 6; h++) {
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
  {
    const H = G.height, old = H.slice(), front = new Uint8Array(n);
    for (const c of trenchSide) front[c] = 1;
    // Fehlt Kontinent, weil viel zusammengeschoben wurde, wächst er an ruhigen Küsten durch Ablagerungen nach.
    let crust = 0;
    for (let c = 0; c < n; c++) crust += G.crust[c];
    const lack = clamp(1 - crust / (W.params.land * n), 0, 0.4);
    for (let c = 0; c < n; c++) {
      let sum = 0, land = 0, seaSide = false, active = false;
      for (let q = off[c]; q < off[c + 1]; q++) {
        const m = nb[q];
        if (G.crust[m] === G.crust[c]) { sum += old[m]; land++; }
        if (!G.crust[m]) seaSide = true;
        if (front[m]) active = true;
      }
      if (G.crust[c]) {
        if (land) H[c] += (sum / land - old[c]) * 0.05 * k;
        if (H[c] > 450) H[c] -= (H[c] - 450) * 0.022 * k;
        if (H[c] < -160) H[c] += (-160 - H[c]) * 0.3 * k;
        if (seaSide && !active && H[c] > -90 && H[c] < 1500) H[c] += (-90 - H[c]) * 0.14 * k;
      } else {
        const island = G.cause[c] === Cause.Hotspot || G.cause[c] === Cause.Inselbogen;
        H[c] += (oceanDepth(G.age[c]) - H[c]) * (island ? 0.05 : 0.3) * k;
        if (G.cause[c] === Cause.Inselbogen && H[c] > 350) { G.crust[c] = 1; G.age[c] = 0; }
        else if (!active && lack > 0.04 && (S.off[c + 1] - S.off[c]) - land >= 2 && rand() < lack * 0.2 * k) { G.crust[c] = 1; G.age[c] = 0; H[c] = -140; G.cause[c] = Cause.Kern; }
        else if (G.cause[c] === Cause.Graben && W.t - G.causeT[c] > 15) { G.cause[c] = Cause.Ruecken; G.causeBy[c] = NO_PLATE; }
      }
    }
  }
  W.f = G;

  // --- 7. Kräfte: bremsende Kollision, Verschmelzen, Zug der abtauchenden Platten ---
  const contact: Record<string, number> = {};
  for (const [key, e] of pairs) {
    if (e.cells < 4) { if (W.contact[key]) contact[key] = W.contact[key]; continue; }
    const before = W.contact[key] ?? 0;
    contact[key] = before + dt;
    if (!before && e.cells >= 8) W.events.push({ t: W.t, kind: 'kollision', a: e.a, b: e.b, cell: e.cell });
    const A = byId.get(e.a)!, B = byId.get(e.b)!, ma = contCells[e.a] + 1, mb = contCells[e.b] + 1, d = sub(B.w, A.w), brake = 1 - 0.7 ** k;
    A.w = add(A.w, scale(d, (brake * mb) / (ma + mb)));
    B.w = sub(B.w, scale(d, (brake * ma) / (ma + mb)));
    if (contact[key] >= WELD_MYR || mb < 60) { weld(S, W, e.a, e.b, e.cell, clash, ma, mb); delete contact[key]; }
  }
  W.contact = contact;
  for (const [id, e] of pull) {
    const p = byId.get(id)!;
    if (len(e.axis) > 1e-6) p.w = add(p.w, scale(norm(e.axis), 0.35 * k * CM_YR * Math.min(1, e.n / 30)));
  }

  // --- 8. Aufbrechen großer Platten ---
  const now = plateCenters(S, G.plate), alive = W.plates.filter((p) => now.has(p.id));
  let broke = false;
  for (const p of alive) {
    const info = now.get(p.id)!, share = info.cells / n;
    if (broke || share < 0.1 || W.plates.length >= MAX_PLATES) continue;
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
    if (s < 1.5 && s > 1e-3) p.w = scale(p.w, 1.12);
  }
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

/** Teilt eine Platte entlang einer unregelmäßigen Linie. Beide Teile treiben auseinander. */
function split(S: Sphere, W: World, p: Plate, c: Vec3, noise: Noise3, rand: Rand): boolean {
  const f = W.f, d = randomDir(rand), side = norm(sub(d, scale(c, dot(d, c)))), part: number[] = [];
  let first = -1, total = 0;
  for (let i = 0; i < S.n; i++) {
    if (f.plate[i] !== p.id) continue;
    total++;
    const v = S.at(i), g = dot(v, side) + 0.22 * noise(v[0] * 2.6 + 7, v[1] * 2.6, v[2] * 2.6) + 0.06 * noise(v[0] * 9, v[1] * 9, v[2] * 9);
    if (g > 0) { part.push(i); if (first < 0 && g < 0.03) first = i; }
  }
  if (part.length < total * 0.2 || part.length > total * 0.8 || first < 0) return false;
  const id = W.plates.length;
  for (const i of part) f.plate[i] = id;
  const push = scale(cross(c, side), 2.2 * CM_YR);
  W.plates.push({ id, name: plateName(rand, new Set(W.plates.map((q) => q.name))), w: add(p.w, push), alive: true });
  p.w = sub(p.w, push);
  W.events.push({ t: W.t, kind: 'bruch', a: p.id, b: id, cell: first });
  return true;
}

/** Winzige abgerissene Plattenreste gehen an die Nachbarplatte. */
function tidy(S: Sphere, W: World) {
  smoothPlates(S, W.f.plate, 1);
  const plate = W.f.plate, seen = new Uint8Array(S.n), limit = Math.max(6, S.n / 2500);
  for (let c = 0; c < S.n; c++) {
    if (seen[c]) continue;
    const p = plate[c], list = component(S, c, seen, (m) => plate[m] === p);
    if (list.length > limit) continue;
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
