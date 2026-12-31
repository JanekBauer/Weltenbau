import { PLACE_WORDS, type Named } from './places';
import { readCalendar, type Calendar } from './calendar';
import { readMoons, type Moon } from './moons';
import { BIOME_NAMES, ORE_NAMES } from './land';
import { AGE_BYTES, ageHead, packAge, unpackAge } from './history/pack';
import { GOODS } from './history/trade';
import type { Age, Story } from './history/types';
import { readPowers, type Power } from './powers';
import type { Vec3 } from './vec';
import { Cause, EARTHLIKE, emptyFields, type ClimateParams, type Fields, type GeoEvent, type KeptChart, type Note, type Params, type Plate, type World } from './world';

/** Bytes je Zelle im gepackten Zustand. */
const BYTES = 12;
/** So viele waren es in Dateien der Version 1. Neue Werte stehen immer hinten, deshalb genügt Auffüllen mit Nullen. */
const BYTES_V1 = 10;

/**
 * Packt alle Zellwerte platzsparend: Höhen auf 1 m, Zeiten auf 1 Mio. Jahre gerundet.
 * Höhen stehen als Unterschied zur vorigen Zelle, getrennt nach unterem und oberem Byte. Das lässt sich gut komprimieren.
 */
export function packFields(f: Fields): Uint8Array {
  const n = f.height.length, out = new Uint8Array(n * BYTES);
  let prev = 0;
  for (let i = 0; i < n; i++) {
    const h = Math.max(-32000, Math.min(32000, Math.round(f.height[i])));
    const d = (h - prev) & 0xffff;
    prev = h;
    out[i] = d & 255; out[n + i] = d >> 8;
    const a = Math.min(65535, Math.round(f.age[i])), t = Math.min(65535, Math.round(f.causeT[i]));
    out[2 * n + i] = a & 255; out[3 * n + i] = a >> 8;
    out[4 * n + i] = t & 255; out[5 * n + i] = t >> 8;
  }
  out.set(f.plate, 6 * n); out.set(f.crust, 7 * n); out.set(f.cause, 8 * n); out.set(f.causeBy, 9 * n);
  out.set(f.biome, 10 * n); out.set(f.ore, 11 * n);
  return out;
}

export function unpackFields(b: Uint8Array, n: number): Fields {
  if (b.length !== n * BYTES) throw new Error('Die Geländedaten sind unvollständig.');
  const f = emptyFields(n);
  let h = 0;
  for (let i = 0; i < n; i++) {
    h = ((h + (b[i] | (b[n + i] << 8))) << 16) >> 16;
    f.height[i] = h;
    f.age[i] = b[2 * n + i] | (b[3 * n + i] << 8);
    f.causeT[i] = b[4 * n + i] | (b[5 * n + i] << 8);
  }
  f.plate.set(b.subarray(6 * n, 7 * n)); f.crust.set(b.subarray(7 * n, 8 * n));
  f.cause.set(b.subarray(8 * n, 9 * n)); f.causeBy.set(b.subarray(9 * n, 10 * n));
  f.biome.set(b.subarray(10 * n, 11 * n)); f.ore.set(b.subarray(11 * n));
  return f;
}

/** Kompletter Zustand einer Welt zu einem Zeitpunkt: für Rückgängig, Zeitleiste und Datei. */
export interface Snapshot {
  t: number;
  sea: number;
  /** fehlt in Dateien aus der Zeit vor dem Klima */
  climate?: ClimateParams;
  plates: Plate[];
  contact: Record<string, number>;
  events: GeoEvent[];
  data: Uint8Array;
}

export function takeSnapshot(w: World): Snapshot {
  return {
    t: w.t, sea: w.sea, climate: { ...w.climate }, contact: { ...w.contact }, events: w.events.slice(),
    plates: w.plates.map((p) => ({ ...p, w: [...p.w] as Vec3 })), data: packFields(w.f),
  };
}

export function restoreSnapshot(w: World, s: Snapshot): World {
  return {
    ...w, t: s.t, sea: s.sea, climate: { ...EARTHLIKE, ...s.climate }, contact: { ...s.contact }, events: s.events.slice(),
    plates: s.plates.map((p) => ({ ...p, w: [...p.w] as Vec3 })), f: unpackFields(s.data, w.cells),
  };
}

/* ---------- Weltdatei ---------- */

const MAGIC = 'WELTBAU1';
/** 4 steht nur in Dateien mit mehreren Verläufen, damit ältere Fassungen alle anderen weiter öffnen */
const VERSION = 4;
const MAX_BYTES = 600e6;

type FrameHead = Omit<Snapshot, 'data' | 'events'>;
interface Head {
  version: number;
  name: string; seed: string; cells: number; params: Params;
  events: GeoEvent[];
  charts?: KeptChart[];
  notes?: Note[];
  named?: Named[];
  calendar?: Calendar;
  moons?: Moon[];
  self?: Power[];
  now: FrameHead;
  frames: FrameHead[];
  /** ab Version 3: Geschichte der Völker, ihre Zellwerte stehen hinter dem Gelände */
  story?: Tale;
  /** ab Version 4: weitere Verläufe. Eine Zahl steht für einen Stand, der schon weiter vorn in der Datei liegt. */
  others?: Tale[];
}
interface Tale { t: number; name?: string; split?: number; origin?: number; now: object; log: Story['log']; dead?: Story['dead']; series: Story['series']; frames: (object | number)[] }

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const body = new Blob([data as BlobPart]).stream().pipeThrough(stream as ReadableWritablePair<Uint8Array, BufferSource>);
  return new Uint8Array(await new Response(body as ReadableStream<Uint8Array<ArrayBuffer>>).arrayBuffer());
}

/** Beim Zurückspulen kennt die Welt nur ihre Vergangenheit, spätere Stände kennen auch den Rest. */
const allEvents = (w: World, frames: Snapshot[]): GeoEvent[] =>
  frames.reduce((a, f) => (f.events.length > a.length ? f.events : a), w.events);

export async function encodeFile(w: World, frames: Snapshot[], story?: Story, others: Story[] = []): Promise<Uint8Array> {
  const now = takeSnapshot(w);
  const head = ({ t, sea, climate, plates, contact }: Snapshot): FrameHead => ({ t, sea, climate, plates, contact });
  // Sechs Stellen genügen der Geschichte und halten die Datei klein. Die Bewegung der Platten braucht die volle Genauigkeit.
  const ages: Age[] = [], place = new Map<Age, number>();
  const told = (x: Story, first: boolean): Tale => {
    ages.push(x.now);
    return { t: x.t, name: x.name, split: x.split, origin: x.origin, now: ageHead(x.now, true), log: x.log, dead: x.dead, series: x.series, frames: x.frames.map((f) => {
      const at = first ? undefined : place.get(f);
      if (at !== undefined) return at;
      place.set(f, ages.length); ages.push(f);
      return ageHead(f, false);
    }) };
  };
  const short = (x: Tale): Tale => JSON.parse(JSON.stringify(x, (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(6) : v)));
  const tale = story && short(told(story, true)), rest = story && others.length ? others.map((x) => short(told(x, false))) : undefined;
  const json = new TextEncoder().encode(JSON.stringify({
    version: rest ? VERSION : 3, name: w.name, seed: w.seed, cells: w.cells, params: w.params, events: allEvents(w, frames), charts: w.charts, notes: w.notes, ...(w.named?.length ? { named: w.named } : {}), calendar: w.calendar, ...(w.moons ? { moons: w.moons } : {}), self: w.self,
    now: head(now), frames: frames.map(head),
    story: tale, others: rest,
  } satisfies Head));
  const size = w.cells * BYTES, own = w.cells * AGE_BYTES, end = 12 + json.length + size * (frames.length + 1), raw = new Uint8Array(end + own * ages.length);
  raw.set(new TextEncoder().encode(MAGIC));
  new DataView(raw.buffer).setUint32(8, json.length, true);
  raw.set(json, 12);
  [now, ...frames].forEach((s, i) => raw.set(s.data, 12 + json.length + i * size));
  ages.forEach((a, i) => raw.set(packAge(a), end + i * own));
  return pipe(raw, new CompressionStream('gzip'));
}

const BAD = 'Das ist keine Weltenbau-Datei oder sie ist beschädigt.';

export async function decodeFile(file: Uint8Array): Promise<{ world: World; frames: Snapshot[]; story?: Story; others: Story[] }> {
  let raw: Uint8Array;
  try { raw = await pipe(file, new DecompressionStream('gzip')); } catch { throw new Error(BAD); }
  if (raw.length < 12 || raw.length > MAX_BYTES || new TextDecoder().decode(raw.subarray(0, 7)) !== MAGIC.slice(0, 7)) throw new Error(BAD);
  const jl = new DataView(raw.buffer, raw.byteOffset).getUint32(8, true);
  let h: Head;
  try { h = JSON.parse(new TextDecoder().decode(raw.subarray(12, 12 + jl))); } catch { throw new Error(BAD); }
  if (h.version > VERSION) throw new Error('Diese Welt stammt aus einer neueren Version von Weltenbau. Lade die Seite neu und versuche es noch einmal.');
  const tales = h.story ? [h.story, ...(Array.isArray(h.others) ? h.others : [])] : [];
  const size = h.cells * (h.version === 1 ? BYTES_V1 : BYTES);
  if (!Number.isInteger(h.cells) || h.cells < 1000 || h.cells > 1e6 || !h.now || !Array.isArray(h.frames)
    || !Array.isArray(h.events) || raw.length !== 12 + jl + size * (h.frames.length + 1) + h.cells * AGE_BYTES * tales.reduce((a, x) => a + 1 + (Array.isArray(x?.frames) ? x.frames.filter((f) => typeof f === 'object').length : NaN), 0)) throw new Error(BAD);
  const snap = (f: FrameHead, i: number): Snapshot => {
    const data = new Uint8Array(h.cells * BYTES);
    data.set(raw.subarray(12 + jl + i * size, 12 + jl + (i + 1) * size));
    // Jede Zelle muss auf eine bekannte Platte zeigen, sonst scheitert später die Drift.
    const ids = new Set(f.plates.map((p) => p.id));
    for (let c = 6 * h.cells; c < 7 * h.cells; c++) if (!ids.has(data[c])) throw new Error(BAD);
    for (let c = 8 * h.cells; c < 9 * h.cells; c++) if (data[c] > Cause.Riss) data[c] = Cause.Kern;
    for (let c = 10 * h.cells; c < 11 * h.cells; c++) if (data[c] >= BIOME_NAMES.length) data[c] = 0;
    for (let c = 11 * h.cells; c < 12 * h.cells; c++) if (data[c] >= ORE_NAMES.length) data[c] = 0;
    return { ...f, events: h.events.filter((e) => e.t <= f.t), data };
  };
  const now = snap(h.now, 0);
  const notes = (Array.isArray(h.notes) ? h.notes : []).filter((x) => Array.isArray(x?.at) && x.at.length === 3 && x.at.every(Number.isFinite)).map((x, i): Note => ({ id: Number.isInteger(x.id) ? x.id : i, at: x.at, title: String(x.title ?? ''), text: String(x.text ?? ''), kind: Number.isInteger(x.kind) && x.kind >= 0 ? x.kind : 0 }));
  const calendar = readCalendar(h.calendar), moons = readMoons(h.moons), named = (Array.isArray(h.named) ? h.named : []).filter((x) => Number.isInteger(x?.kind) && !!PLACE_WORDS[x.kind] && typeof x.name === 'string' && (x.name || (typeof x.text === 'string' && x.text)) && Array.isArray(x.at) && x.at.length === 3 && x.at.every(Number.isFinite)).map((x): Named => ({ kind: x.kind, at: x.at, name: x.name.slice(0, 40), ...(typeof x.text === 'string' && x.text ? { text: x.text.slice(0, 4000) } : {}) })), base = { notes, ...(named.length ? { named } : {}), ...(calendar ? { calendar } : {}), ...(moons ? { moons } : {}), self: readPowers(h.self), name: String(h.name), seed: String(h.seed), cells: h.cells, params: h.params, charts: Array.isArray(h.charts) ? h.charts.map((c) => ({ key: String(c.key), kind: String(c.kind), ...(Number.isInteger(c.realm) ? { realm: c.realm } : {}) })) : [] } as unknown as World;
  const [story, ...others] = readStories(tales, raw.subarray(12 + jl + size * (h.frames.length + 1)), h.cells);
  return { world: restoreSnapshot(base, now), frames: h.frames.map((f, i) => snap(f, i + 1)), story, others };
}

function readStories(tales: Tale[], b: Uint8Array, cells: number): Story[] {
  const own = cells * AGE_BYTES, made: Age[] = [];
  const age = (head: object) => { const i = made.length; made.push(unpackAge(head, b.slice(i * own, (i + 1) * own), GOODS.length)); return made[i]; };
  return tales.map((s): Story => {
    if (!Array.isArray(s.log) || typeof s.series !== 'object') throw new Error(BAD);
    const now = age(s.now), frames = s.frames.map((f) => { const a = typeof f === 'number' ? made[f] : age(f); if (!a) throw new Error(BAD); return a; });
    return { t: s.t, now, log: s.log, ...(Array.isArray(s.dead) ? { dead: s.dead.filter((p) => Number.isInteger(p?.id) && Array.isArray(p.stats) && Array.isArray(p.traits)) } : {}), series: s.series, frames, ...(s.name ? { name: String(s.name) } : {}), ...(Number.isFinite(s.split) ? { split: s.split } : {}), ...(Number.isInteger(s.origin) && s.origin! > 0 ? { origin: s.origin } : {}) };
  });
}

/* ---------- Zeitleiste ---------- */

const MAX_FRAMES = 40;

/** Merkt sich den Zustand. Bei zu vielen Ständen fällt jeder zweite ältere weg, der erste und die neuesten bleiben. */
export function addFrame(frames: Snapshot[], w: World): Snapshot[] {
  const list = frames.filter((f) => f.t < w.t);
  list.push(takeSnapshot(w));
  if (list.length <= MAX_FRAMES) return list;
  const keep = Math.floor(list.length / 2);
  return list.filter((_, i) => i >= keep || i % 2 === 0);
}
