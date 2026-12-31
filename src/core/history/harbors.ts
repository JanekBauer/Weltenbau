/**
 * Häfen wachsen, wo Leute in See stechen. Boote sammeln sich an der geschütztesten Stelle ihrer Küste (Landeplatz). Kommen Fischer, Fracht
 * aus dem Hinterland und vorbeifahrende Schiffe zusammen, wird daraus eine Hafenstadt. Küstenstädte bauen einen Hafen, sobald sie ihn brauchen.
 */
import { km, type Ground } from './ground';
import { gifts } from './lore';
import { HAVEN, hasWater } from './sites';
import type { Teller } from './teller';
import { NO_CITY, NO_FOLK, alive, type Age, type City } from './types';

/** Ab diesem Betrieb entsteht eine Stadt, ab `HAMLET` steht dort ein Fischerdorf */
export const BUSY = 1, HAMLET = 0.35;
const anchors = new WeakMap<Uint8Array, Int32Array>();
/** Zu jeder Küstenzelle die geschützteste Stelle im Umkreis von zwei Zellen, sonst -1. Hängt nur am Gelände. */
export function anchorsOf(G: Ground): Int32Array {
  const known = anchors.get(G.coast);
  if (known) return known;
  const { S } = G, out = new Int32Array(S.n).fill(-1);
  for (const c of G.land) {
    if (!G.coast[c]) continue;
    let best = G.haven[c] > 0.15 ? c : -1;
    const look = (m: number) => { if (G.haven[m] > Math.max(0.15, best < 0 ? 0 : G.haven[best])) best = m; };
    for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; if (G.wet[m]) continue; look(m); for (let k = S.off[m]; k < S.off[m + 1]; k++) look(S.nb[k]); }
    out[c] = best;
  }
  anchors.set(G.coast, out);
  return out;
}

/** Wie viel Handel durch jede Zelle zieht, 0 bis 1. Seewege zählen für die Küste, an der sie vorbeiführen. */
export function trafficOf(A: Age, G: Ground): Float32Array {
  const { S } = G, sum = new Float32Array(S.n);
  for (const r of A.routes) if (r.worth > 1) for (const c of r.cells) sum[c] += r.worth;
  const out = new Float32Array(S.n);
  for (const c of G.land) {
    let sea = 0;
    if (G.coast[c]) for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; if (G.wet[m]) sea = Math.max(sea, sum[m]); }
    const v = sum[c] + sea * G.haven[c];
    out[c] = v / (v + 900);
  }
  return out;
}

/** Zählt alle fünf Jahre, wo Boote ablegen. Liefert die Stellen, an denen es für eine Stadt reicht, die belebteste zuerst. */
export function landingYear(A: Age, G: Ground, traffic: Float32Array): number[] {
  const anchor = anchorsOf(G), load = new Map<number, number>(), add = (c: number, v: number) => { const a = anchor[c]; if (a >= 0) load.set(a, (load.get(a) ?? 0) + v); };
  const towns = A.cities.filter(alive), ports = towns.filter((c) => c.port);
  // Fischer und Küstenbewohner
  for (const c of G.land) if (G.coast[c] && A.folk[c] !== NO_FOLK) { const k = A.cultures[A.folk[c]]; add(c, (A.pop[c] / 260000) * Math.min(2, G.fish[c]) * (0.4 + k.tech) * gifts(k).sail); }
  // Fracht: Städte ohne eigenen Hafen schicken ihre Waren an die beste Stelle ihrer Küste
  const gate = new Map<number, number>();
  for (const c of G.land) { const h = A.home[c], a = anchor[c]; if (a < 0 || h === NO_CITY || A.cities[h].port) continue; const b = gate.get(h); if (b === undefined || G.haven[a] > G.haven[b]) gate.set(h, a); }
  for (const [id, a] of gate) add(a, Math.min(0.4, Math.sqrt(Math.max(0, A.cities[id].wealth)) / 700));
  const was = new Map((A.landings ?? []).map((l) => [l.cell, l])), out: typeof A.landings = [];
  for (const cell of new Set([...load.keys(), ...was.keys()])) {
    if (G.wet[cell] || !G.haven[cell]) continue;
    // Nahe einem Hafen legen die Boote dort ab
    const served = ports.some((p) => km(G.S, p.cell, cell) < 220), l = was.get(cell) ?? { cell, use: 0, since: A.year };
    const goal = served ? 0 : (load.get(cell) ?? 0) * (0.4 + G.haven[cell]) + 0.6 * traffic[cell];
    const use = Math.round((l.use + (goal - l.use) * 0.2) * 100) / 100;
    if (use >= 0.2) out.push({ cell, use, since: l.since });
  }
  A.landings = out;
  // Einer Stadt im Binnenland darf der Hafen direkt vor der Tür liegen, wie Ostia vor Rom
  const near = Math.max(130, G.S.spacingKm * 2.1), beside = Math.max(40, G.S.spacingKm * 0.7);
  return out.filter((l) => l.use >= BUSY && A.folk[l.cell] !== NO_FOLK && hasWater(G, l.cell) && towns.every((t) => km(G.S, t.cell, l.cell) > (G.coast[t.cell] ? near : beside))).sort((a, b) => b.use - a.use).map((l) => l.cell);
}
export const landingAt = (A: Age, cell: number) => A.landings?.find((l) => l.cell === cell);

/** So viele Einwohner braucht eine Stadt, bis sich der Hafenbau lohnt. An offener Küste müssen erst Molen her. */
export const harborNeeds = (G: Ground, c: City, tech: number) => 1200 / G.haven[c.cell] ** 2 / (0.4 + tech);
/** Städte an der Küste bauen ihren Hafen. */
export function harborYear(A: Age, G: Ground, T: Teller) {
  for (const c of A.cities) {
    if (!alive(c) || c.port || c.fades || !G.haven[c.cell] || c.pop < harborNeeds(G, c, A.cultures[c.culture].tech)) continue;
    c.port = true; A.dirty = true;
    T.tell('bau', c.cell, 1, G.haven[c.cell] >= HAVEN ? `{c:${c.id}} baut seinen Landeplatz zu einem Hafen aus.` : `{c:${c.id}} schüttet Molen auf und bekommt einen Hafen.`, [c.realm]);
  }
}
