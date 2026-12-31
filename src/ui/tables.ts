import { ROCK_NAMES, Rock } from '../core/rocks';
import { SOIL_NAMES } from '../core/soils';
import { SOIL_COLORS, soilsOf } from './climatetexts';
import { faunaRows, lifeOf } from './wildtexts';
import { ROCK_COLORS } from './rocktexts';
import type { Session } from '../app/session';
import { BIOME_NAMES, Biome, ORE_NAMES } from '../core/land';
import { TROOPS } from '../core/history/troops';
import { GOODS } from '../core/history/trade';
import { STEP, type Age } from '../core/history/types';
import { unpackFields } from '../core/pack';
import { landShare } from '../core/tectonics';
import { BIOME_COLORS, ZONE_COLORS } from '../view/shaders';
import { plateColor } from '../view/renderer';
import type { Table } from './chart';
import { ZONE_NAMES } from './describe';
import { age } from './dom';
import { ORE_MARKS } from './overlay';
import { makeups } from './mixture';
import { STRATA_COLORS } from './storypanel';
import { lastEntry, line } from './storytext';

/** Eine Frage, die sich als Diagramm beantworten lässt */
export interface Topic {
  key: string;
  group: string;
  name: string;
  /** Braucht eine Geschichte; `scoped`: gibt es auch für ein einzelnes Reich */
  story?: boolean;
  scoped?: boolean;
  table(s: Session, realm?: number): Table;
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

const inYear = (i: number) => `Jahr ${i}`;
/** Baut eine Tafel aus aufgezeichneten Reihen. */
function fromSeries(s: Session, title: string, unit: string, rows: [string, string | undefined, string][], whole = true): Table {
  const A = s.age!, series = s.story!.series, to = lastEntry(A), from = Math.min(to, ...rows.map(([, , k]) => series[k]?.from ?? to)), lines = rows.map(([, , k]) => line(series, k, from, to));
  return { title, unit, whole, timeText: inYear, times: Array.from({ length: to - from + 1 }, (_, i) => Math.max(1, (from + i) * STEP)), lines, parts: rows.map(([name, color], i) => ({ name, color, value: lines[i].at(-1) ?? 0 })) };
}
/** Bevölkerung nach Volk oder Glauben. Ältere Weltdateien kennen den Verlauf nur für die ganze Welt, dann bleibt es für ein Reich beim heutigen Stand. */
function mixTable(s: Session, title: string, pre: string, key: 'volk' | 'glaube', all: { id: number; name: string; color: string }[]): Table {
  const t = fromSeries(s, title, '', all.map((x) => [x.name, x.color, `${pre}${key}.${x.id}`]));
  if (!pre || t.parts.some((p) => p.value)) return t;
  const m = makeups(s.age!).get(+pre.slice(1, -1))?.[key === 'volk' ? 'folk' : 'faith'];
  return { title, unit: '', parts: all.map((x) => ({ name: x.name, color: x.color, value: m?.get(x.id) ?? 0 })) };
}
function storyTopics(): Topic[] {
  const of = (s: Session, r?: number) => (r === undefined ? ['', ''] : [`r${r}.`, ` in ${s.age!.realms[r].name}`]);
  const topic = (key: string, group: string, name: string, scoped: boolean, table: (s: Session, A: Age, pre: string, where: string) => Table): Topic => ({ key, group, name, scoped, story: true, table: (s, r) => table(s, s.age!, ...(of(s, scoped ? r : undefined) as [string, string])) });
  const goods = (pre: string): [string, string, string][] => GOODS.map((g, i) => [g.name, g.color, `${pre}.${i}`]);
  const realms = (key: string, name: string, title: string, unit: string) => topic(key, 'Reiche', name, false, (s, A) => fromSeries(s, title, unit, A.realms.map((r) => [r.name, r.color, `r${r.id}.${key}`])));
  const single = (key: string, group: string, name: string, title: string, rows: [string, string, string][], whole = false) => topic(key, group, name, false, (s) => fromSeries(s, title, '', rows, whole));
  return [
    topic('rasse', 'Bevölkerung', 'Rassen', true, (s, A, p, w) => fromSeries(s, `Bevölkerung${w} nach Rasse`, '', A.races.map((r) => [r.name, r.color, `${p}rasse.${r.id}`]))),
    topic('schicht', 'Bevölkerung', 'Schichten', true, (s, A, p, w) => fromSeries(s, `Bevölkerung${w} nach Schicht`, '', A.strata.map((n, i) => [n, STRATA_COLORS[i], `${p}schicht.${i}`]))),
    topic('volk', 'Bevölkerung', 'Völker', true, (s, A, p, w) => mixTable(s, `Bevölkerung${w} nach Volk`, p, 'volk', A.cultures)),
    topic('glaube', 'Bevölkerung', 'Glauben', true, (s, A, p, w) => mixTable(s, `Bevölkerung${w} nach Glauben`, p, 'glaube', A.faiths)),
    single('wohnen', 'Bevölkerung', 'Stadt und Land', 'Menschen in Stadt und Land', [['Land', '#008a17', 'landvolk'], ['Stadt', '#257de0', 'stadtvolk']], true),
    realms('leute', 'Bevölkerung der Reiche', 'Bevölkerung der Reiche', ''), realms('land', 'Fläche der Reiche', 'Fläche der Reiche', 'km²'), realms('staedte', 'Städte der Reiche', 'Städte der Reiche', ''),
    realms('gold', 'Staatsschatz', 'Staatsschatz der Reiche', ''), realms('heer', 'Heere', 'Größe der Heere', ''), single('truppe', 'Reiche', 'Truppenarten', 'Truppenarten aller Heere', TROOPS.map((t, i): [string, string, string] => [t.name, t.color, `truppe.${i}`]), true), realms('handel', 'Handel der Reiche', 'Handel der Reiche', ''),
    topic('ware', 'Waren', 'Erzeugung', true, (s, _, p, w) => fromSeries(s, `Erzeugte Waren${w}`, '', goods(`${p}ware`))),
    topic('verkauft', 'Waren', 'Gehandelte Mengen', false, (s) => fromSeries(s, 'Gehandelte Waren', '', goods('handel'))),
    topic('preis', 'Waren', 'Preise', false, (s) => fromSeries(s, 'Mittlere Preise', '', goods('preis'), false)),
    topic('wissen', 'Bevölkerung', 'Wissen der Völker', false, (s, A) => fromSeries(s, 'Wissen der Völker', 'Punkte', A.cultures.map((k) => [k.name, k.color, `wissen.${k.id}`]), false)),
    single('zahl', 'Ereignisse', 'Zahl der Reiche und Kriege', 'Reiche und laufende Kriege', [['Reiche', '#257de0', 'reiche'], ['Kriege', '#ec4647', 'kriege']]),
    single('orte', 'Ereignisse', 'Zahl der Städte', 'Zahl der Städte', [['Städte', '#257de0', 'staedte']]),
    single('witterung', 'Ereignisse', 'Klima der Jahrhunderte', 'Ernten in kühlen Ländern, 100 ist üblich', [['Ernte', '#f2a600', 'witterung']]),
    single('tote', 'Ereignisse', 'Kriegstote', 'Kriegstote seit Beginn', [['Tote', '#ec4647', 'tote']]),
  ];
}

export const TOPICS: Topic[] = [
  { key: 'landschaft', group: 'Erde', name: 'Landschaften', table: (s) => {
    const a = areas(s, s.nature?.land.biome ?? [], (c) => s.nature!.land.biome[c] > 1);
    return { title: 'Landschaften nach Fläche', unit: 'km²', parts: BIOME_NAMES.slice(2).map((name, i) => ({ name, color: i + 2 === Biome.Eis ? '#c3d3da' : BIOME_COLORS[i + 2], value: a[i + 2] ?? 0 })) };
  } },
  { key: 'gestein', group: 'Erde', name: 'Gesteine', table: (s) => {
    const a = areas(s, s.nature?.land.rock ?? [], (c) => s.nature!.land.rock[c] > 0);
    return { title: 'Gesteine nach Fläche', unit: 'km²', parts: ROCK_NAMES.slice(1).map((name, i) => ({ name, color: i + 1 === Rock.Salz ? '#b9c6c8' : ROCK_COLORS[i + 1], value: a[i + 1] ?? 0 })) };
  } },
  { key: 'bodenart', group: 'Erde', name: 'Bodenarten', table: (s) => {
    const l = s.nature ? soilsOf(s.sphere, s.world, s.nature) : [], a = areas(s, l, (c) => l[c] > 0);
    return { title: 'Bodenarten nach Fläche', unit: 'km²', parts: SOIL_NAMES.slice(1).map((name, i) => ({ name, color: name === 'Eis' ? '#cfdfe6' : SOIL_COLORS[i + 1], value: a[i + 1] ?? 0 })) };
  } },
  { key: 'tierwelt', group: 'Erde', name: 'Tierreiche', table: (s) => {
    const L = lifeOf(s), rows = faunaRows(s);
    return { title: 'Tierreiche nach Fläche', unit: 'km²', parts: (L?.realms ?? []).map((r, i) => ({ name: rows[i][1], color: rows[i][0], value: r.area })) };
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
  ...storyTopics(),
];
