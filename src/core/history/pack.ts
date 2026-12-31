import { readActs } from './acts';
import { clearFiefs } from './fiefs';
import { readPlay } from './play';
import { readWorks } from './works';
import type { Age, Story } from './types';
import { NO_FOLK, NO_REALM, NO_CITY, NO_PROV } from './types';

/** Bytes je Zelle und Stand: Volk (gerundet) 2, Kultur 1, Umland 2, gemaltes Reich 2, Reich 2 */
export const AGE_BYTES = 9;

/** Landvolk wird logarithmisch gerundet, der Fehler bleibt unter einem Tausendstel. */
export function packAge(A: Age): Uint8Array {
  const n = A.pop.length, out = new Uint8Array(n * AGE_BYTES);
  for (let i = 0; i < n; i++) {
    const p = Math.min(65535, Math.round(Math.log2(1 + A.pop[i]) * 2800));
    [p, A.home[i], A.claim[i], A.owner[i]].forEach((v, k) => { out[2 * k * n + i] = v & 255; out[(2 * k + 1) * n + i] = v >> 8; });
  }
  out.set(A.folk, 8 * n);
  return out;
}
/** Gemalte Provinzen stehen als Läufe im Kopf (Länge, Provinz, Länge, Provinz …), denn meist ist wenig oder nichts gemalt. */
function packCounty(a: Uint16Array): number[] | undefined {
  const out: number[] = [];
  for (let i = 0; i < a.length; i++) if (i && a[i] === a[i - 1]) out[out.length - 2]++; else out.push(1, a[i]);
  return out.length === 2 && out[1] === NO_PROV ? undefined : out;
}
function readCounty(runs: unknown, n: number, provinces: number): Uint16Array | undefined {
  if (!Array.isArray(runs) || !provinces) return undefined;
  const out = new Uint16Array(n).fill(NO_PROV);
  let i = 0;
  for (let k = 0; k + 1 < runs.length; k += 2) { const len = runs[k], p = runs[k + 1]; if (!Number.isInteger(len) || len < 1 || i + len > n) return undefined; if (Number.isInteger(p) && p >= 0 && p < provinces) out.fill(p, i, i + len); i += len; }
  return i === n ? out : undefined;
}
const ARRAYS = ['pop', 'folk', 'home', 'owner', 'claim'] as const;
/** Alles außer den Zellwerten. Zwischenwerte des Handels entstehen im nächsten Jahr von selbst neu. */
export function ageHead(A: Age, full: boolean): object {
  const { ...rest } = A as unknown as Record<string, unknown>;
  for (const k of ARRAYS) delete rest[k];
  rest.county = A.county && packCounty(A.county);
  if (!full) rest.routes = A.routes.map(({ flow: _, ...r }) => r);
  return rest;
}
export function unpackAge(head: object, b: Uint8Array, goods: number): Age {
  const A = head as Age, n = b.length / AGE_BYTES, u16 = (k: number) => Uint16Array.from({ length: n }, (_, i) => b[2 * k * n + i] | (b[(2 * k + 1) * n + i] << 8));
  if (!Array.isArray(A.cities) || !Array.isArray(A.realms) || !Array.isArray(A.cultures) || !Array.isArray(A.routes) || !Array.isArray(A.wars)) throw new Error('Die Geschichte in dieser Datei ist unvollständig.');
  A.pop = Float32Array.from(u16(0), (p) => 2 ** (p / 2800) - 1);
  A.home = u16(1); A.claim = u16(2); A.owner = u16(3); A.folk = b.slice(8 * n, 9 * n);
  for (let i = 0; i < n; i++) {
    if (A.folk[i] !== NO_FOLK && A.folk[i] >= A.cultures.length) A.folk[i] = NO_FOLK;
    if (A.folk[i] === NO_FOLK) A.pop[i] = 0;
    if (A.home[i] !== NO_CITY && A.home[i] >= A.cities.length) A.home[i] = NO_CITY;
    if (A.claim[i] !== NO_REALM && A.claim[i] >= A.realms.length) A.claim[i] = NO_REALM;
    if (A.owner[i] !== NO_REALM && A.owner[i] >= A.realms.length) A.owner[i] = NO_REALM;
  }
  const county = readCounty(A.county, n, A.provinces?.length ?? 0);
  if (county) A.county = county; else delete A.county;
  // Ohne brauchbare Personen entstehen die Familien neu
  if (!Array.isArray(A.people) || !Array.isArray(A.houses) || A.people.some((p) => !A.houses![p?.house] || !A.cultures[p.folk] || !Array.isArray(p.stats) || !Array.isArray(p.traits))) { delete A.people; delete A.houses; for (const r of A.realms) delete r.ruler?.id; }
  for (const r of A.routes) r.flow ??= new Array(goods).fill(0);
  if (A.villages) A.villages = Array.isArray(A.villages) ? A.villages.filter((v) => Number.isInteger(v?.cell) && v.cell >= 0 && v.cell < n && typeof v.name === 'string' && Number.isInteger(v.since) && Array.isArray(v.why)) : undefined;
  for (const c of A.cities) readWorks(c);
  for (const r of A.realms) readActs(r);
  readPlay(A);
  if (!A.play) clearFiefs(A);
  return A;
}

const MAX = 36;
/** Alte Stände werden ausgedünnt, das Jahr `keepYear` bleibt immer dabei. */
export function addAge(frames: Age[], now: Age, keepYear?: number): Age[] {
  const list = [...frames.filter((f) => f.year < now.year), now];
  if (list.length <= MAX) return list;
  const keep = Math.floor(list.length / 2);
  return list.filter((_, i) => i >= keep || i % 2 === 0 || list[i].year === keepYear);
}
/** Schneidet alles nach dem Jahr des Stands ab. */
export function rewind(s: Story, step: number): Story {
  const y = s.now.year, at = Math.floor(y / step);
  if (!s.log.some((e) => e.year > y) && !s.frames.some((f) => f.year > y)) return s;
  const series: Story['series'] = {};
  for (const [k, v] of Object.entries(s.series)) if (v.from <= at) series[k] = { from: v.from, v: v.v.slice(0, at - v.from + 1) };
  return { ...s, log: s.log.filter((e) => e.year <= y), ...(s.dead ? { dead: s.dead.filter((p) => p.died! <= y) } : {}), series, frames: s.frames.filter((f) => f.year <= y) };
}
