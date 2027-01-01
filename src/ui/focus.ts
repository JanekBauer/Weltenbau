/**
 * Hervorheben aus der Legende: Welche Zellen gehören zu welchem Eintrag? Die Nummern stehen als `data-mark` an den Zeilen der Legende.
 * Einträge ab `SIGNS` meinen Zeichen und Linien (Strömungen, Sturmbahnen, Bodenschätze), die `Overlay` selbst zeichnet, und keine Flächen.
 */
import type { Session } from '../app/session';
import { LAPSE } from '../core/climate';
import { coastsOf } from '../core/coasts';
import { faithAt } from '../core/history/makeup';
import { rulerOf } from '../core/history/persons';
import { gradeOf, worth } from '../core/history/sites';
import { NO_FOLK, NO_REALM, type Age } from '../core/history/types';
import { PlaceKind, isWater, type Place } from '../core/places';
import { quakesOf } from '../core/quakes';
import { patchOf } from '../core/shown';
import type { Vec3 } from '../core/vec';
import { SOIL_GROUPS } from '../core/soils';
import { RAIN_TINTS, TEMP_TINTS, TINTS } from '../view/shaders';
import { LORE_STEPS, loreColor } from './arts';
import { REST_DRAIN, drainsOf } from './basintexts';
import { soilsOf } from './climatetexts';
import { GROUPS_FROM, isStory, type Layer } from './layers';
import { AGE_STOPS, RISK_STOPS } from './quaketexts';
import { BREAD, DENSITY, storyColors } from './storymap';
import { HIT_STOPS, WET_STOPS, stormsOf } from './stormtexts';
import { TIDE_STOPS, tideField, tideStep } from './tidetexts';
import { RICH_TINTS, lifeOf } from './wildtexts';

export interface Mark { layer: Layer; id: number }
export const SIGNS = 100;
/** Diese Ansichten haben nur Zeichen, keine Flächen */
const ONLY_SIGNS: Layer[] = ['wunder', 'wanderungen', 'handel'];
export const isSign = (m: Mark | null) => !!m && (m.id >= SIGNS && !isStory(m.layer) && m.layer !== 'flussgebiete' && m.layer !== 'tierwelt' || ONLY_SIGNS.includes(m.layer));
/** Ansichten, in denen auch das Meer zu einem Eintrag gehört */
const SEA_TOO: Layer[] = ['temperatur', 'stroemung', 'meeresalter', 'beben', 'stuerme', 'gezeiten', 'gelaende'];
export const marksWhere = (l: Layer) => (SEA_TOO.includes(l) ? 'alles' : 'land');

/** Erste Stufe an Land */
const SHORE = TINTS.findIndex(([v]) => v === 0);

type Stops = readonly (readonly [number, unknown])[];
/** Stufe, die an diesem Wert beginnt */
export const band = (stops: Stops, v: number) => { let k = 0; for (let i = 1; i < stops.length; i++) if (v >= stops[i][0]) k = i; return k; };
/** Stufe, deren Farbe diesem Wert am nächsten kommt, für Farben, die ineinander übergehen */
export const nearest = (stops: Stops, v: number) => { let k = 0; for (let i = 1; i < stops.length; i++) if (v >= (stops[i - 1][0] + stops[i][0]) / 2) k = i; return k; };
const RISKS = RISK_STOPS.filter((_, i) => i !== 1), HITS = HIT_STOPS.filter((_, i) => i !== 1);

/** Nennt je Zelle den Eintrag der Legende, -1 = keiner */
export function entryOf(s: Session, A: Age | undefined, l: Layer): ((c: number) => number) | null {
  const w = s.world, { height, crust, age } = w.f, dry = (c: number) => height[c] > w.sea;
  if (isStory(l)) {
    if (!A) return null;
    if (l === 'menschen' || l === 'preise' || l === 'wissen') {
      const num = (hex: string) => parseInt(hex.slice(1), 16);
      if (l === 'wissen') { const step = A.cultures.map((k) => { const c = loreColor(A, k); return LORE_STEPS.findIndex((x) => x[1] === c); }); return (c) => (dry(c) && A.folk[c] !== NO_FOLK ? step[A.folk[c]] : -1); }
      const tone = storyColors(A, l, 510.07e6 / w.cells, dry), steps = (l === 'menschen' ? DENSITY : BREAD).map((x) => num(x[1]));
      return (c) => steps.indexOf(tone[c]);
    }
    const house = l === 'haeuser' ? A.realms.map((r) => rulerOf(A, r)?.house ?? -1) : null, own = (c: number) => (A.owner[c] === NO_REALM ? -1 : A.owner[c]);
    return (c) => { if (!dry(c)) return -1; if (house) return house[own(c)] ?? -1; if (l === 'reiche') return own(c); if (A.folk[c] === NO_FOLK) return -1; return l === 'voelker' ? A.folk[c] : l === 'rassen' ? A.cultures[A.folk[c]].race : l === 'glaube' ? faithAt(A, c) : -1; };
  }
  if (l === 'gelaende') return (c) => (dry(c) ? Math.max(SHORE, band(TINTS, height[c] - w.sea)) : Math.min(SHORE - 1, band(TINTS, height[c] - w.sea)));
  if (l === 'meeresalter') return (c) => (crust[c] ? AGE_STOPS.length : nearest(AGE_STOPS, age[c]));
  if (l === 'beben') { const Q = quakesOf(s.sphere, w); return (c) => nearest(RISKS, Q.risk[c]); }
  const N = s.nature;
  if (!N || N.climate.rain.length !== w.cells) return null;
  const k = N.climate, L = N.land, land = (of: (c: number) => number) => (c: number) => (dry(c) ? of(c) : -1);
  switch (l) {
    case 'landschaft': return land((c) => L.biome[c] - 2);
    case 'klima': return land((c) => k.zone[c] - 1);
    case 'gestein': return land((c) => L.rock[c] - 1);
    case 'bodenart': { const soil = soilsOf(s.sphere, w, N); return land((c) => soil[c] - 1); }
    case 'kuesten': { const kind = coastsOf(s.sphere, w, N); return land((c) => kind[c] - 1); }
    case 'boden': return land((c) => Math.min(4, Math.round(L.fertile[c] * 4)));
    case 'temperatur': case 'stroemung': return (c) => band(TEMP_TINTS, k.sea[c] - LAPSE * Math.max(0, height[c] - w.sea));
    case 'regen': return land((c) => band(RAIN_TINTS, k.rain[c]));
    case 'regenzeit': return land((c) => (k.rain[c] < 210 ? WET_STOPS.length : WET_STOPS.length - 1 - nearest(WET_STOPS, k.summer[c])));
    case 'stuerme': { const Q = stormsOf(s); return Q && ((c) => nearest(HITS, Q.hits[c])); }
    case 'gezeiten': { const T = tideField(s); return T && ((c) => (dry(c) ? TIDE_STOPS.length : T[c] ? tideStep(T[c]) : -1)); }
    case 'tierwelt': { const F = lifeOf(s); return F && land((c) => F.realm[c]); }
    case 'vielfalt': { const F = lifeOf(s); return F && land((c) => nearest(RICH_TINTS, F.rich[c])); }
    case 'lagen': { const G = s.ground, at = new Set(G?.land); return G ? land((c) => (at.has(c) ? gradeOf(worth(G, c)) : -1)) : null; }
    case 'flussgebiete': { const D = drainsOf(s); return D && land((c) => { const b = D.B.of[c]; return b < 0 ? -1 : D.drains[D.to[b]].color === REST_DRAIN.color ? REST_DRAIN.id : D.to[b]; }); }
    default: return null;
  }
}
/**
 * Fläche, die durch Antippen gewählt ist: ein Ort der Natur oder, wo keiner einen Namen trägt, das zusammenhängende Stück Landschaft um die Stelle.
 * null bei Flüssen, Gipfeln, Vulkanen und Seen im Hochland, die zeichnet `PlaceMap` selbst.
 */
export function chosenArea(s: Session, p: Place | undefined, spot: Vec3 | null): { key: string; where: 'land' | 'wasser'; cells(): Uint8Array } | null {
  const H = s.world.f.height, sea = s.world.sea, mask = (list: number[]) => { const out = new Uint8Array(s.world.cells); for (const c of list) out[c] = 1; return out; };
  if (p) return p.area > 0 && p.kind !== PlaceKind.Fluss && !(p.kind === PlaceKind.See && H[p.cell] > sea) ? { key: `ort:${p.id}`, where: isWater(p.kind) ? 'wasser' : 'land', cells: () => mask(p.cells) } : null;
  const B = s.nature?.land.biome, c = spot && B?.length === s.world.cells ? s.cellAt(spot) : -1;
  return c >= 0 && H[c] > sea ? { key: `stelle:${c}`, where: 'land', cells: () => mask(patchOf(s.sphere, c, (x) => (H[x] > sea ? B![x] : -1))) } : null;
}
/** Alle Zellen eines Eintrags. null, wenn er keine Flächen meint */
export function cellsOf(s: Session, A: Age | undefined, m: Mark): Uint8Array | null {
  const of = isSign(m) ? null : entryOf(s, A, m.layer);
  const group = m.layer === 'bodenart' ? SOIL_GROUPS[m.id - GROUPS_FROM]?.soils : undefined;
  return of && Uint8Array.from({ length: s.world.cells }, (_, c) => ((group ? group.includes(of(c) + 1) : of(c) === m.id) ? 1 : 0));
}
