import type { Session } from '../app/session';
import { BIOME_NAMES, Biome, ORE_NAMES } from '../core/land';
import { unpackFields } from '../core/pack';
import { landShare } from '../core/tectonics';
import { BIOME_COLORS, ZONE_COLORS } from '../view/shaders';
import { plateColor } from '../view/renderer';
import type { Table } from './chart';
import { ZONE_NAMES } from './describe';
import { age } from './dom';
import { ORE_MARKS } from './overlay';

/** Eine Frage, die sich als Diagramm beantworten lässt */
export interface Topic {
  key: string;
  group: string;
  name: string;
  table(s: Session): Table;
}

const EARTH_KM2 = 510.07e6;
/** Zählt Zellen je Nummer und rechnet sie in Fläche um. */
function areas(s: Session, of: ArrayLike<number>, only?: (c: number) => boolean): number[] {
  const out: number[] = [];
  for (let c = 0; c < of.length; c++) if (!only || only(c)) out[of[c]] = (out[of[c]] ?? 0) + EARTH_KM2 / s.world.cells;
  return out;
}
const hex = (id: number) => '#' + plateColor(id).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
/** Entpackte Stände kosten Zeit, deshalb merkt sich dies die letzte Auswertung. */
let platesOf: { frames: unknown; times: number[]; rows: number[][]; land: number[] } | undefined;
function pastPlates(s: Session) {
  if (platesOf?.frames === s.frames) return platesOf;
  const times: number[] = [], rows: number[][] = [], land: number[] = [];
  for (const f of s.frames) {
    const w = { ...s.world, sea: f.sea, f: unpackFields(f.data, s.world.cells) };
    times.push(f.t); rows.push(areas(s, w.f.plate)); land.push(landShare(w) * 100);
  }
  return (platesOf = { frames: s.frames, times, rows, land });
}

const HEIGHTS: [number, string, string][] = [[-1e9, 'Tiefsee unter 4.000 m', '#2e6da3'], [-4000, 'Ozean bis 4.000 m', '#5a9bc4'], [-200, 'Flachmeer bis 200 m', '#9cc9dc'], [0, 'Tiefland bis 200 m', '#7fae5c'], [200, 'Hügelland bis 1.000 m', '#c9b96a'], [1000, 'Bergland bis 2.500 m', '#b9824c'], [2500, 'Hochgebirge darüber', '#7d4a35']];

export const TOPICS: Topic[] = [
  { key: 'landschaft', group: 'Erde', name: 'Landschaften', table: (s) => {
    const a = areas(s, s.nature?.land.biome ?? [], (c) => s.nature!.land.biome[c] > 1);
    return { title: 'Landschaften nach Fläche', unit: 'km²', parts: BIOME_NAMES.slice(2).map((name, i) => ({ name, color: i + 2 === Biome.Eis ? '#c3d3da' : BIOME_COLORS[i + 2], value: a[i + 2] ?? 0 })) };
  } },
  { key: 'klima', group: 'Erde', name: 'Klimazonen', table: (s) => {
    const a = areas(s, s.nature?.climate.zone ?? [], (c) => s.nature!.climate.zone[c] > 0);
    return { title: 'Klimazonen nach Fläche', unit: 'km²', parts: ZONE_NAMES.slice(1).map((name, i) => ({ name, color: ZONE_COLORS[i + 1], value: a[i + 1] ?? 0 })) };
  } },
  { key: 'hoehen', group: 'Erde', name: 'Höhen und Tiefen', table: (s) => {
    const { height } = s.world.f, a = areas(s, Array.from(height, (h) => HEIGHTS.filter(([from]) => h - s.world.sea > from).length - 1));
    return { title: 'Höhenstufen nach Fläche', unit: 'km²', parts: HEIGHTS.map(([, name, color], i) => ({ name, color, value: a[i] ?? 0 })) };
  } },
  { key: 'schaetze', group: 'Erde', name: 'Bodenschätze', table: (s) => {
    const n: number[] = [];
    for (const o of s.nature?.land.ore ?? []) if (o) n[o] = (n[o] ?? 0) + 1;
    return { title: 'Vorkommen von Bodenschätzen', unit: '', parts: ORE_NAMES.slice(2).map((name, i) => ({ name, color: ORE_MARKS[i + 2][1] === '#ffffff' ? '#a9bcc4' : ORE_MARKS[i + 2][1], value: n[i + 2] ?? 0 })) };
  } },
  { key: 'platten', group: 'Erde', name: 'Platten', table: (s) => {
    const p = pastPlates(s), now = areas(s, s.world.f.plate);
    return { title: 'Größe der Platten', unit: 'km²', timeText: age, times: p.times, lines: s.world.plates.map((q) => p.rows.map((r) => r[q.id] ?? 0)), parts: s.world.plates.map((q) => ({ name: q.name, color: hex(q.id), value: now[q.id] ?? 0 })) };
  } },
  { key: 'land', group: 'Erde', name: 'Land und Meer', table: (s) => {
    const p = pastPlates(s), l = landShare(s.world) * 100;
    return { title: 'Land und Meer', unit: '%', timeText: age, times: p.times, lines: [p.land, p.land.map((x) => 100 - x)], parts: [{ name: 'Land', color: '#7fae5c', value: l }, { name: 'Meer', color: '#2e6da3', value: 100 - l }] };
  } },
];
