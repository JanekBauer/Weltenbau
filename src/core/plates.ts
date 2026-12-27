/** Platten von Hand: neue einsetzen, auflösen, aufräumen und die Stelle finden, an der Name und Pfeil sitzen. */
import { cellsAround } from './edit';
import { fbm, hashStr, makeNoise, mulberry32 } from './random';
import { RADIUS_KM, type Sphere } from './sphere';
import { absorbBits, freshName, oceanDepth, plateCenters } from './tectonics';
import { clamp, dot, type Vec3 } from './vec';
import { Cause, NO_PLATE, type World } from './world';

/** Was auf der neuen Platte liegt: das vorhandene Gelände, ein neuer Kontinent oder nur Meeresboden */
export type PlateFill = 'gleich' | 'kontinent' | 'meer';
/** Umkreis in km. Kleinere Platten verschluckt der nächste Zeitschritt, größere ließen anderen keinen Platz. */
export const PLATE_KM = { min: 600, max: 5000 } as const;
/** Mehr Nummern gibt es nicht: Jede Zelle speichert ihre Platte in einem Byte, auch vergangene behalten ihre Nummer. */
const ROOM = NO_PLATE;

/**
 * Mitte jeder Platte. Ist sie gebogen oder liegt eine andere darin, fällt der Schwerpunkt daneben.
 * Dann gilt die Stelle der Platte, die am weitesten im Inneren und dabei nah am Schwerpunkt liegt.
 */
export function plateHearts(S: Sphere, plate: Uint8Array): Map<number, { c: Vec3; cells: number }> {
  const out = plateCenters(S, plate), lost = new Set<number>();
  for (const [id, { c }] of out) if (plate[S.locate(...c)] !== id) lost.add(id);
  if (!lost.size) return out;
  // Abstand zum Rand in Zellen
  const deep = new Int32Array(S.n), queue: number[] = [];
  for (let c = 0; c < S.n; c++) if (lost.has(plate[c])) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (plate[S.nb[q]] !== plate[c]) { deep[c] = 1; queue.push(c); break; }
  for (let x = 0; x < queue.length; x++) for (let q = S.off[queue[x]]; q < S.off[queue[x] + 1]; q++) {
    const m = S.nb[q];
    if (!deep[m] && plate[m] === plate[queue[x]]) { deep[m] = deep[queue[x]] + 1; queue.push(m); }
  }
  const best = new Map<number, { c: number; g: number }>();
  for (const c of queue) {
    const id = plate[c], away = Math.acos(clamp(dot(S.at(c), out.get(id)!.c), -1, 1)) * RADIUS_KM, g = deep[c] * S.spacingKm - away * 0.25;
    if (g > (best.get(id)?.g ?? -Infinity)) best.set(id, { c, g });
  }
  for (const [id, b] of best) out.set(id, { c: S.at(b.c), cells: out.get(id)!.cells });
  return out;
}

/** Legt eine Platte an, noch ohne Fläche. Sie bewegt sich zunächst wie die Platte, die bei `d` liegt. -1, wenn keine Nummer mehr frei ist. */
export function addPlate(S: Sphere, w: World, d: Vec3): number {
  const id = w.plates.length;
  if (id >= ROOM) return -1;
  const host = w.plates[w.f.plate[S.locate(...d)]];
  w.plates.push({ id, name: freshName(mulberry32(hashStr(`eigene${w.seed}:${id}:${w.t}`)), w), w: host ? [...host.w] : [0, 0, 0], alive: true });
  return id;
}

/** Setzt eine neue Platte mit unregelmäßigem Rand ein und liefert ihre Nummer oder -1. */
export function placePlate(S: Sphere, w: World, d: Vec3, radiusKm: number, fill: PlateFill): number {
  const id = addPlate(S, w, d);
  if (id < 0) return id;
  const f = w.f, km = clamp(radiusKm, PLATE_KM.min, PLATE_KM.max), noise = makeNoise(mulberry32(hashStr(`rand${w.seed}:${id}`)));
  const start = S.locate(...d), inside = new Map<number, number>(), list = [start];
  for (const { c } of cellsAround(S, d, km * 1.4)) {
    const v = S.at(c), away = (Math.acos(clamp(dot(v, d), -1, 1)) * RADIUS_KM) / km;
    const g = 1 - away + 0.45 * fbm(noise, v[0] * 4, v[1] * 4, v[2] * 4, 4);
    if (g > 0) inside.set(c, g);
  }
  // Nur was mit der Mitte zusammenhängt, sonst lägen Splitter in der Nachbarplatte
  const mine = new Set(list);
  for (const c of list) for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; if (inside.has(m) && !mine.has(m)) { mine.add(m); list.push(m); } }
  for (const c of list) {
    f.plate[c] = id;
    const v = S.at(c), g = inside.get(c) ?? 1, land = f.height[c] > w.sea, rough = fbm(noise, v[0] * 7 + 9, v[1] * 7, v[2] * 7, 4);
    if (fill === 'kontinent' && !land) {
      // Die Küste liegt ein Stück innerhalb des Plattenrands, davor ein flaches Schelf
      const up = g - 0.24 + 0.25 * rough;
      if (up <= -0.08) continue;
      f.height[c] = w.sea + (up > 0 ? 60 + 420 * Math.min(1, up * 2) + 260 * Math.max(0, rough) : -120);
      f.crust[c] = 1; f.age[c] = 0;
    } else if (fill === 'meer' && (land || f.crust[c])) {
      f.crust[c] = 0; f.age[c] = 60; f.height[c] = w.sea + oceanDepth(60); f.biome[c] = 0; f.ore[c] = 0;
    } else continue;
    f.cause[c] = Cause.Hand; f.causeT[c] = w.t; f.causeBy[c] = NO_PLATE;
  }
  absorbBits(S, f.plate, id);
  settlePlates(w);
  return id;
}

/** Löst eine Platte auf, ihre Fläche geht an die Nachbarn. Die letzte Platte bleibt. */
export function dissolvePlate(S: Sphere, w: World, id: number): boolean {
  const plate = w.f.plate, front: number[] = [];
  for (let c = 0; c < S.n; c++) if (plate[c] !== id) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (plate[S.nb[q]] === id) { front.push(c); break; }
  if (!front.length) return false;
  for (let x = 0; x < front.length; x++) for (let q = S.off[front[x]]; q < S.off[front[x] + 1]; q++) {
    const m = S.nb[q];
    if (plate[m] === id) { plate[m] = plate[front[x]]; front.push(m); }
  }
  settlePlates(w);
  return true;
}

/** Nach einem Eingriff: Übermalte Platten sind vergangen, sonst meldete der nächste Zeitschritt, sie seien abgetaucht. */
export function settlePlates(w: World): void {
  const there = new Uint8Array(256);
  for (const p of w.f.plate) there[p] = 1;
  for (const p of w.plates) if (!there[p.id]) p.alive = false;
  for (const key of Object.keys(w.contact)) if (key.split('-').some((p) => !there[+p])) delete w.contact[key];
}
