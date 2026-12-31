/** Der schnellste Weg zwischen zwei Orten, seine Stationen und Gefahren. */
import { Biome } from '../land';
import { add, norm, scale, type Vec3 } from '../vec';
import { Heap, km, type Ground } from './ground';
import { HUNT } from './shadow';
import { warOf } from './politics';
import { NO_REALM, alive, type Age, type City } from './types';

export const RIDES = [['Zu Fuß', 1], ['Zu Pferd', 0.58], ['Mit dem Wagen', 1.3]] as const;
export interface Wish { ride: number; ship: boolean }
/** Tage bis zum Ablegen im Hafen, bis zum Anlegen dort und bis man an offener Küste mit dem Beiboot an Land ist. Ablegen geht nur im Hafen einer Stadt. */
const PORT = 1, DOCK = 0.5, SHORE = 2;

export interface Stop { day: number; what: 'start' | 'stadt' | 'ablegen' | 'landen' | 'ziel'; city?: number; cell: number }
export interface Danger { text: string; war?: number; /** 1 = lästig, 3 = lebensgefährlich */ weight: number }
export interface Journey { cells: number[]; /** Tag der Ankunft in jeder Zelle */ when: number[]; pts: { at: Vec3; sea: boolean }[]; days: number; km: number; seaKm: number; stops: Stop[]; dangers: Danger[]; realms: number[]; level: 0 | 1 | 2 }

export function travel(A: Age, G: Ground, from: number, to: number, wish: Wish): Journey | null {
  const { S } = G, n = S.n, pace = RIDES[wish.ride][1], road = new Uint8Array(n), port = new Uint8Array(n);
  for (const r of A.routes) if (r.worth > 0.4) for (const c of r.cells) if (!G.wet[c]) road[c] = 1;
  const at = new Map<number, City>();
  for (const c of A.cities) if (alive(c)) { at.set(c.cell, c); if (c.port) port[c.cell] = 1; }
  // Mit Pferd und Wagen verliert man in den Bergen den Vorteil, auf Straßen gewinnt man ihn
  const cost = (c: number) => G.wet[c] ? G.days[c] : G.days[c] * (road[c] ? 0.72 : 1) * (wish.ride === 1 && G.biome[c] === Biome.Fels ? 0.95 : wish.ride === 2 && !road[c] ? pace * 1.25 : pace);
  const D = new Float64Array(n).fill(Infinity), back = new Int32Array(n).fill(-1), heap = new Heap();
  if (G.wet[from] || G.wet[to]) return null;
  D[from] = 0; heap.push(0, from);
  while (heap.size) {
    const [d, c] = heap.pop();
    if (c === to) break;
    if (d > D[c]) continue;
    for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q];
      if (G.wet[m] && !wish.ship) continue;
      if (G.wet[m] && !G.wet[c] && !port[c]) continue;
      const board = !G.wet[c] && G.wet[m] ? PORT : G.wet[c] && !G.wet[m] ? (port[m] ? DOCK : SHORE) : 0, v = d + (cost(c) + cost(m)) * 0.5 + board;
      if (v < D[m]) { D[m] = v; back[m] = c; heap.push(v, m); }
    }
  }
  if (D[to] === Infinity) return null;
  const cells: number[] = [];
  for (let c = to; c >= 0; c = back[c]) cells.push(c);
  cells.reverse();
  // Das Netz macht den Weg eckig. Geglättet stimmt auch die Länge.
  let line = cells.map((c) => S.at(c));
  for (let k = 0; k < 3; k++) line = line.map((p, i) => (i && i < line.length - 1 ? norm(add(scale(p, 0.5), scale(add(line[i - 1], line[i + 1]), 0.25))) : p));
  const pts = line.map((p, i) => ({ at: p, sea: !!G.wet[cells[i]] }));
  let len = 0, seaKm = 0;
  for (let i = 1; i < line.length; i++) { const d = Math.acos(Math.min(1, line[i][0] * line[i - 1][0] + line[i][1] * line[i - 1][1] + line[i][2] * line[i - 1][2])) * 6371; len += d; seaKm += (d * (+pts[i].sea + +pts[i - 1].sea)) / 2; }

  const stops: Stop[] = [{ day: 0, what: 'start', city: at.get(from)?.id, cell: from }], seen = new Set<number>([at.get(from)?.id ?? -1, at.get(to)?.id ?? -1]);
  const spent = { Wueste: 0, Eis: 0, Fels: 0, wild: 0, sea: 0 }, wars = new Map<number, number>(), sick = new Set<number>(), realms: number[] = [];
  let voyage = 0, volcano = false;
  const pest = new Set(A.plagues.flatMap((p) => p.now));
  cells.forEach((c, i) => {
    const day = D[c], step = i ? day - D[cells[i - 1]] : 0, wet = !!G.wet[c], was = i ? !!G.wet[cells[i - 1]] : false;
    if (i && wet !== was) { const town = at.get(wet ? cells[i - 1] : c); stops.push({ day: wet ? D[cells[i - 1]] : day, what: wet ? 'ablegen' : 'landen', city: town?.id, cell: wet ? cells[i - 1] : c }); if (town) seen.add(town.id); }
    if (wet) { voyage += G.days[c]; spent.sea = Math.max(spent.sea, voyage); return; }
    voyage = 0;
    // Städte am Weg, auch die gleich daneben
    for (const m of [c, ...S.nb.slice(S.off[c], S.off[c + 1])]) { const t = at.get(m); if (t && !seen.has(t.id) && (m === c || t.pop > 8000)) { seen.add(t.id); stops.push({ day, what: 'stadt', city: t.id, cell: m }); } if (t && pest.has(t.id)) sick.add(t.id); }
    const b = G.biome[c], o = A.owner[c];
    if (b === Biome.Wueste) spent.Wueste += step; else if (b === Biome.Eis || b === Biome.Tundra) spent.Eis += step; else if (b === Biome.Fels) spent.Fels += step;
    if (o === NO_REALM) spent.wild += step; else if (realms.at(-1) !== o) realms.push(o);
    if (G.volcano[c]) volcano = true;
    if (o !== NO_REALM) for (const w of warOf(A, o)) {
      const near = w.battles.filter((x) => x.year > A.year - 6 && km(S, x.cell, c) < 450).length;
      if (near) wars.set(w.id, Math.max(wars.get(w.id) ?? 0, near)); else if (!wars.has(w.id)) wars.set(w.id, 0);
    }
  });
  stops.push({ day: D[to], what: 'ziel', city: at.get(to)?.id, cell: to });
  const days = (v: number) => { const k = Math.max(1, Math.round(v)); return k === 1 ? 'einen Tag' : `${k} Tage`; }, dangers: Danger[] = [];
  for (const [id, near] of wars) dangers.push(near ? { text: `Hier wird gekämpft: ${A.wars[id].name}.`, war: id, weight: 3 } : { text: `Das Land liegt im Krieg: ${A.wars[id].name}.`, war: id, weight: 1 });
  if (sick.size) dangers.push({ text: `Seuche in ${[...sick].map((x) => `{c:${x}}`).join(', ')}.`, weight: 3 });
  if (spent.Wueste > 1) dangers.push({ text: `Der Weg führt ${days(spent.Wueste)} durch die Wüste. Nehmt genug Wasser mit.`, weight: spent.Wueste > 8 ? 3 : 2 });
  if (spent.Eis > 1) dangers.push({ text: `Es geht ${days(spent.Eis)} durch Kälte und Schnee.`, weight: spent.Eis > 12 ? 3 : 2 });
  if (spent.Fels > 1) dangers.push({ text: `Der Weg führt ${days(spent.Fels)} durch das Hochgebirge.`, weight: 2 });
  if (spent.wild > 2) dangers.push({ text: `Es geht ${days(spent.wild)} durch herrenlose Wildnis, ohne Wachen und Gasthäuser.`, weight: spent.wild > 10 ? 2 : 1 });
  if (spent.sea > 6) dangers.push({ text: `Ihr seid ${days(spent.sea)} am Stück auf See. Stürme sind möglich.`, weight: spent.sea > 20 ? 3 : 2 });
  for (const n of A.nests ?? []) if (n.gone === undefined && cells.some((c) => G.wet[c] && km(S, c, n.cell) < HUNT)) dangers.push({ text: `Piraten von „${n.name}“ lauern in diesen Gewässern.`, weight: n.ships > 15 ? 3 : 2 });
  if (volcano) dangers.push({ text: 'Der Weg führt an einem Vulkan vorbei.', weight: 1 });
  dangers.sort((a, b) => b.weight - a.weight);
  const load = dangers.reduce((a, x) => a + x.weight, 0);
  return { cells, when: cells.map((c) => D[c]), pts, days: D[to], km: len, seaKm, stops, dangers, realms: [...new Set(realms)], level: dangers.some((x) => x.weight === 3) || load > 6 ? 2 : load > 1 ? 1 : 0 };
}
