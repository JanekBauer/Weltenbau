import type { Calendar } from './calendar';
import type { Moon } from './moons';
import type { Named } from './places';
import type { Power } from './powers';
import type { Vec3 } from './vec';

/** Warum eine Zelle so aussieht, wie sie aussieht. Die Werte stehen in Weltdateien: nur hinten anfügen. */
export const Cause = {
  Kern: 0,
  Kollision: 1,
  Vulkanbogen: 2,
  Inselbogen: 3,
  Graben: 4,
  Ruecken: 5,
  Hotspot: 6,
  Hand: 7,
  Senke: 8,
  Riss: 9,
} as const;

export interface Plate {
  id: number;
  name: string;
  /** Drehung um die Kugelmitte in Radiant je Million Jahre */
  w: Vec3;
  /** false, sobald die Platte ganz abgetaucht oder verschmolzen ist; der Name bleibt für die Geschichte */
  alive: boolean;
}

export type GeoEventKind = 'kollision' | 'verschmelzung' | 'bruch' | 'abgetaucht';

export interface GeoEvent {
  /** Weltalter in Millionen Jahren */
  t: number;
  kind: GeoEventKind;
  a: number;
  b: number;
  /** Zelle, an der es passiert ist */
  cell: number;
}

/** Werte je Zelle. */
export interface Fields {
  /** Meter über dem Nullpunkt; der Meeresspiegel ist `World.sea` */
  height: Float32Array;
  plate: Uint8Array;
  /** 1 = Kontinent, 0 = Ozeanboden */
  crust: Uint8Array;
  /** Alter des Ozeanbodens in Millionen Jahren */
  age: Float32Array;
  cause: Uint8Array;
  /** Weltalter, zu dem die Ursache zuletzt gewirkt hat */
  causeT: Float32Array;
  /** andere beteiligte Platte */
  causeBy: Uint8Array;
  /** von Hand gemalte Landschaft, 0 = automatisch */
  biome: Uint8Array;
  /** von Hand gesetzter Bodenschatz, 0 = automatisch */
  ore: Uint8Array;
}

/** 'leer': nur Ozean, das Land malt man selbst. 'vorlage': nach einem eigenen Bild, siehe template.ts. */
export type Layout = 'erde' | 'pangaea' | 'inseln' | 'leer' | 'vorlage';

export interface Params {
  layout: Layout;
  /** Anteil der Kontinente an der Oberfläche, 0 bis 1 */
  land: number;
  plates: number;
  /** Höhe neuer Gebirge, 1 = wie auf der Erde */
  mountains: number;
  /** Millionen Jahre, die vor dem ersten Blick schon vergangen sind */
  prehistory: number;
}

/** Regler für das Klima der ganzen Welt */
export interface ClimateParams {
  /** °C wärmer oder kälter als die Erde */
  warm: number;
  /** Regenmenge, 1 = wie auf der Erde */
  wet: number;
}
export const EARTHLIKE: ClimateParams = { warm: 0, wet: 1 };

/** Ein gemerktes Diagramm: Thema und Form */
export interface KeptChart { key: string; kind: string; /** nur für dieses Reich */ realm?: number }

/** Von Hand gesetzte Notiz auf der Karte. `kind` ist die Nummer in NOTE_KINDS. */
export interface Note { id: number; at: Vec3; title: string; text: string; kind: number }

export interface World {
  name: string;
  seed: string;
  cells: number;
  t: number;
  sea: number;
  climate: ClimateParams;
  params: Params;
  plates: Plate[];
  events: GeoEvent[];
  /** Millionen Jahre, die zwei Kontinente schon aneinanderdrücken, Schlüssel „kleinere-größere Platten-ID“ */
  contact: Record<string, number>;
  charts: KeptChart[];
  notes: Note[];
  /** Selbst vergebene Namen für Flüsse, Gebirge und alles andere aus places.ts */
  named?: Named[];
  /** Eigener Kalender, fehlt er, zählt die Welt nur Jahre */
  calendar?: Calendar;
  /** Eigene Monde, fehlen sie, folgen sie aus dem Samenwort. Leer = kein Mond */
  moons?: Moon[];
  /** Handbetrieb: Die Zeit rückt nur auf Knopfdruck weiter. Darin stehen alle Kräfte, die bei einem Schritt wirken. Fehlt die Liste, läuft die Zeit von selbst. */
  self?: Power[];
  f: Fields;
}

export const NO_PLATE = 255;

export function emptyFields(n: number): Fields {
  return {
    height: new Float32Array(n), plate: new Uint8Array(n), crust: new Uint8Array(n), age: new Float32Array(n),
    cause: new Uint8Array(n), causeT: new Float32Array(n), causeBy: new Uint8Array(n).fill(NO_PLATE), biome: new Uint8Array(n), ore: new Uint8Array(n),
  };
}

export function cloneFields(f: Fields): Fields {
  return {
    height: f.height.slice(), plate: f.plate.slice(), crust: f.crust.slice(), age: f.age.slice(),
    cause: f.cause.slice(), causeT: f.causeT.slice(), causeBy: f.causeBy.slice(), biome: f.biome.slice(), ore: f.ore.slice(),
  };
}

export function cloneWorld(w: World): World {
  return {
    ...w,
    climate: { ...w.climate },
    params: { ...w.params },
    plates: w.plates.map((p) => ({ ...p, w: [...p.w] as Vec3 })),
    events: w.events.map((e) => ({ ...e })),
    contact: { ...w.contact },
    f: cloneFields(w.f),
  };
}
