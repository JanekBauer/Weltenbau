import type { Arms } from './arms';
import type { Envoy } from './envoys';
import type { Play } from './me';
import type { House, Person } from './persons';
import type { Race, Speech } from './peoples';
import type { Built } from './works';

export const NO_CITY = 65535, NO_REALM = 65535, NO_FOLK = 255, NO_PROV = 65535;

export interface Culture { id: number; race: number; name: string; color: string; speech: Speech; faith: number; /** Können von 0 (Steinzeit) bis etwa 1 (Buchdruck) */ tech: number; /** Erfindungen, Platz in `ARTS` und das Jahr dazu */ arts?: Record<number, number>; /** Stadtbewohner auf dem Höhepunkt, verblasst langsam */ high?: number; /** Volk, von dem es sich abgespalten hat */ from?: number; /** Jahr, in dem es entstanden ist, sonst seit Beginn */ since?: number; /** Jahr, in dem der Letzte seine Sprache sprach */ gone?: number }
export interface Faith { id: number; name: string; color: string; since: number; /** Glaube, von dem er sich abgespalten hat */ from?: number; /** heilige Stadt */ holy?: number; /** wichtigstes Gebot, Platz in `RULES` */ rule?: number; /** Jahr, in dem der letzte Tempel verfiel */ gone?: number }

export interface City {
  id: number;
  name: string;
  cell: number;
  founded: number;
  /** Jahr, in dem sie verlassen oder zerstört wurde */
  gone?: number;
  /** warum es sie nicht mehr gibt, als Satz */
  end?: string;
  /** meiste Einwohner, die sie je hatte */
  peak?: number;
  /** Seit diesem Jahr fehlt ihr die Grundlage: Hafen versandet, Mine leer. Sie schrumpft, bis sie verlassen wird. */
  fades?: number;
  culture: number;
  faith: number;
  realm: number;
  pop: number;
  wealth: number;
  unrest: number;
  /** hat einen Hafen. Nur am Meer möglich, aber nicht jede Küstenstadt hat einen. */
  port: boolean;
  /** warum sie hier entstand, Plätze in `WHY`, das Wichtigste zuerst. Fehlt in älteren Dateien. */
  why?: number[];
  /** seit wann hier das Dorf stand, aus dem die Stadt wuchs */
  hamlet?: number;
  /** Jahr des Mauerbaus */
  walls?: number;
  wonder?: string;
  /** Herrscher über die Zeit: Jahr und Reich */
  under: [number, number][];
  /** Vorrat, Bedarf und Preis je Ware, vom letzten Jahr */
  made: number[]; has: number[]; price: number[];
  /** Landbevölkerung im Umland */
  rural: number;
  /** Provinz, zu der sie gehört */
  prov?: number;
  /** von Hand geänderter Stadtplan */
  plan?: PlanEdit;
  /** Gebäude aus dem Herrscher-Modus und was sie im letzten Jahr erzeugten (plus) und verbrauchten (minus) */
  works?: Built[]; extra?: number[];
  /** Person, die diese Stadt als Lehen hält. Gibt es nur, solange jemand gespielt wird. */
  lord?: number;
}
/** Änderungen am erzeugten Stadtplan, der Rest entsteht immer neu aus der Stadt */
export interface PlanEdit { seed?: number; /** Art je Viertel, Nummer in WARDS */ wards?: Record<string, number>; names?: Record<string, string>; walls?: boolean; castle?: boolean; notes?: { x: number; y: number; text: string }[]; moved?: Record<string, [number, number]>;
  /** Verschobene Ecken der Viertel. Der Schlüssel nennt die drei Viertel, die sich dort treffen. */ corners?: Record<string, [number, number]>;
  /** Von Hand gemalte Wege, `kind` ist der Platz in WAYS */ ways?: { kind: number; pts: [number, number][]; name?: string }[];
  /** Von Hand gesetzte Bauwerke, `kind` ist der Platz in THINGS */ things?: { kind: number; at: [number, number]; turn: number; name?: string }[];
  /** Hier wurde ein Haus abgerissen */ gone?: [number, number][];
  /** false blendet die Hauptstraßen aus, die von selbst entstehen */ roads?: boolean }

/** Das Amt. Name und Werte stehen auch in der Person `id`; solange sie minderjährig ist, zählen die Werte des Regenten. */
export interface Ruler { name: string; house: string; born: number; since: number; /** 0 bis 1 */ war: number; wise: number; /** fehlt in Dateien aus der Zeit vor den Dynastien */ id?: number; /** Städte beim Antritt */ got?: number; /** Person, die für ein Kind regiert */ regent?: number }
export const GOVS = ['Stammesbund', 'Freie Stadt', 'Königreich', 'Republik', 'Kaiserreich', 'Priesterstaat'] as const;
export const STRATA = ['Adel', 'Klerus', 'Bürger', 'Handwerker', 'Bauern', 'Unfreie'] as const;

/** Ein Dorf. Seine Bewohner zählen zum Landvolk der Zelle. `why`: Plätze in `WHY` (sites.ts), das Wichtigste zuerst */
export interface Village { cell: number; name: string; since: number; why: number[] }

export interface Realm {
  id: number;
  name: string;
  color: string;
  culture: number;
  faith: number;
  capital: number;
  founded: number;
  gone?: number;
  gov: number;
  ruler: Ruler;
  gold: number;
  /** Jahr des letzten Staatsbankrotts */
  broke?: number;
  army: number;
  /** Kriegsmüdigkeit, ab 1 will das Volk Frieden */
  tired: number;
  /** Erbrecht und Vorrang, Plätze in `LAWS` und `LINES` */
  law?: number; line?: number;
  /** seit wann die heutige Ordnung gilt, siehe rust.ts */
  order?: { year: number; house: string; gov: number };
  /** wie oft ein Herrschername schon vorkam */
  names?: Record<string, number>;
  /** Anteile der Truppenarten am Heer, Plätze in `TROOPS`, Summe 1 */
  troops?: number[];
  /** von Hand gewünschte Aufstellung, der das Heer sich langsam annähert */
  wish?: number[];
  /** Vielfaches je Truppenart durch Kasernen, Ställe und Ähnliches */
  drill?: number[];
  /** Vielfaches der Schlagkraft durch einen großen Feldherrn */
  might?: number;
  /** von Hand gestaltetes Wappen, sonst entsteht es aus Farbe und Nummer */
  arms?: Arms;
  /** Völker, die im Reich zahlreich sind und am Hof vertreten sein wollen, siehe envoys.ts */
  envoys?: Envoy[];
  /** Anteile der Schichten, Summe 1 */
  strata: number[];
  /** beschlossene Gesetze, Plätze in `AREAS`. Fehlt es, gilt das Übliche. */
  acts?: number[];
  /** Kennzahlen, jedes Jahr neu */
  pop: number; cities: number; cells: number; trade: number;
}

/** Verhältnis zweier Reiche, Schlüssel „kleinere-größere ID“ */
export interface Tie { mood: number; pact?: 'handel' | 'bund'; since?: number; truce?: number; /** Reich, das etwas zurückwill, die verlorene Stadt und das Jahr */ grudge?: [number, number, number]; /** Reich, dessen Haus den Thron des anderen beansprucht, und seit wann */ claim?: number; claimed?: number; touch: number; /** zuletzt ertappter Spion: Auftraggeber und Jahr */ spy?: [number, number] }

export type Reason = 'land' | 'schatz' | 'rache' | 'volk' | 'glaube' | 'thron' | 'zoll' | 'beute' | 'aufstand' | 'hand' | 'spion';
/** `won`: Seite im Krieg. `told` fehlt bei Schlachten aus älteren Dateien und bei Eroberungen von Hand. */
export interface Battle { year: number; cell: number; won: 0 | 1; told?: Told }
/** Was man zum Nachspielen braucht: Stadt, führende Reiche (Angreifer, Verteidiger), Köpfe, Tote, Truppenanteile in Prozent, Gelände und Mauern */
export interface Told { city: number; who: [number, number]; men: [number, number]; lost: [number, number]; mix: [number[], number[]]; field: 0 | 1 | 2; walls: boolean; /** Kräfteverhältnis Angreifer zu Verteidiger ohne Würfel und Aufstellung, 1 = offen */ odds?: number; /** von der gespielten Person geführt, das geht nur einmal */ led?: boolean }
export interface War {
  id: number;
  name: string;
  sides: [number[], number[]];
  start: number;
  end?: number;
  reason: Reason;
  /** Begründung mit Platzhaltern wie im Logbuch */
  why: string;
  goal?: number;
  score: number;
  dead: number;
  battles: Battle[];
  result?: string;
}

export interface Route { a: number; b: number; cells: number[]; days: number; sea: boolean; /** Menge je Ware, positiv von a nach b */ flow: number[]; worth: number }
/** Teil eines Reichs mit einem Hauptort (Stadt `seat`). `fixed`: von Hand geformt, wird nicht von selbst zusammengelegt */
export interface Province { id: number; name: string; seat: number; since: number; gone?: number; fixed?: boolean }
/** Berühmter Schatz, `kind` ist der Platz in `RELICS`. `city`: wo er liegt oder zuletzt lag, `realm`: wem die Stadt gehörte, `born`: Stadt, aus der er stammt, `by`: wer ihn schuf oder trug, `at`: Zelle, an der er verloren ging, `due`: Reich, das ihn zurückwill, und seit wann */
export interface Relic { id: number; kind: number; name: string; made: number; born: number; city: number; realm: number; by?: string; arm?: string; faith?: number; lost?: number; at?: number; due?: [number, number] }
/** Piratennest */
export interface Nest { id: number; name: string; cell: number; captain: string; since: number; gone?: number; ships: number; loot: number; /** Reich, das ihnen einen Kaperbrief gab */ boss?: number }
/** `kill`: Anteil der Toten, `wave`: die wievielte Rückkehr, `dead`: Tote bisher. Fehlt in älteren Dateien. */
export interface Plague { name: string; now: number[]; done: number[]; kill?: number; wave?: number; dead?: number }
/** Klima der Jahrhunderte: -1 kalt, 1 mild. `now` nähert sich `goal`, im Jahr `till` schlägt es um */
export interface Weather { now: number; goal: number; till: number }

/** Zustand der Völker in einem Jahr. */
export interface Age {
  year: number;
  /** Zustand des Zufalls, damit jeder Stand gleich weiterläuft */
  dice: number;
  races: Race[];
  cultures: Culture[];
  faiths: Faith[];
  cities: City[];
  realms: Realm[];
  /** fehlt in Dateien aus der Zeit vor den Provinzen */
  provinces?: Province[];
  ties: Record<string, Tie>;
  wars: War[];
  routes: Route[];
  plagues: Plague[];
  /** Seuchen, die wiederkommen */
  echoes?: { name: string; year: number; kill: number; wave: number }[];
  weather?: Weather;
  nests?: Nest[];
  /** berühmte Schätze, fehlt in älteren Dateien */
  relics?: Relic[];
  /** Dörfer, fehlen in älteren Dateien und entstehen dort im nächsten Jahr von selbst */
  villages?: Village[];
  /** Landeplätze an Küsten ohne Hafen: wie viel dort los ist, ab 1 entsteht eine Hafenstadt */
  landings?: { cell: number; use: number; since: number }[];
  /** größte Stadt der Welt, von der zuletzt erzählt wurde */
  prime?: number;
  found: number;
  /** Wer gerade lebt oder eben erst gestorben ist, die Häuser und die nächste freie Personennummer */
  people?: Person[]; houses?: House[]; next?: number;
  /** Herrscher-Modus: wer gerade selbst gespielt wird */
  play?: Play;
  /** Dieselbe Rolle, solange der Herrscher-Modus abgeschaltet ist (`core/features.ts`). `fiefs` sind Stadt, Lehnsmann und Reich. Die Rechnung kennt sie nicht. */
  idle?: Play & { fiefs: [number, number, number][] };
  /** wie viel Magie es gibt, Platz in `MAGIC`, sonst keine */
  magic?: number;
  /** Namen der sechs Schichten */
  strata: string[];
  /** je Zelle: Landbevölkerung, Kultur, Stadt des Umlands, Reich, von Hand gemaltes Reich */
  pop: Float32Array;
  folk: Uint8Array;
  home: Uint16Array;
  owner: Uint16Array;
  claim: Uint16Array;
  /** von Hand gemalte Provinz je Zelle, NO_PROV folgt der Stadt des Umlands. Fehlt, solange niemand malt. */
  county?: Uint16Array;
  /** von Hand geändert: Umland und Wege im nächsten Jahr neu berechnen */
  dirty?: boolean;
}

export type Kind = 'stadt' | 'reich' | 'krieg' | 'frieden' | 'schlacht' | 'bund' | 'herrscher' | 'seuche' | 'not' | 'wissen' | 'aufstand' | 'glaube' | 'bau' | 'hand' | 'volk' | 'familie' | 'intrige' | 'held' | 'pirat' | 'spion';
/** Eintrag im Logbuch. {r:3} steht für das Reich 3, {c:7} für die Stadt 7, {k:2} für die Kultur 2, {f:1} für den Glauben 1, {h:4} für das Haus 4. Personen verlassen den Stand, wenn sie tot sind, deshalb steht ihr Name dabei: {p:12|Alrich}. */
export interface Happening { year: number; kind: Kind; text: string; cell: number; realms: number[]; /** 1 = Randnotiz, 3 = Weltereignis */ weight: number }

/** Alles Zählbare im Abstand von `STEP` Jahren. Eine Reihe beginnt beim Eintrag `from`. */
export const STEP = 5;
export type Series = Record<string, { from: number; v: number[] }>;

/** `t` ist das Weltalter in Mio. Jahren, zu dem diese Geschichte spielt */
export interface Story { /** Name des Verlaufs, sobald es mehrere gibt */ name?: string; /** Jahr, in dem er sich von einem anderen getrennt hat */ split?: number; /** Ausgangspunkt: das feste Jahr, von dem alles weitergeht */ origin?: number; t: number; now: Age; log: Happening[]; /** Verstorbene aus den Herrscherhäusern */ dead?: Person[]; series: Series; frames: Age[] }

export const tieKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);
export const alive = <T extends { gone?: number }>(x: T) => x.gone === undefined;
