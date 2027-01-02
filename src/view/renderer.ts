import { CONES, coneData, type Vent } from './cones';
import { SCAPES, scapeData, type Scape } from './scapes';
import { mulberry32 } from '../core/random';
import { LAKE_REACH, poolShapes } from '../core/shown';
import { RADIUS_KM, type Sphere } from '../core/sphere';
import { zonalTemp } from '../core/climate';
import { coastsOf } from '../core/coasts';
import { RIVER, deltas, lakeBed } from '../core/rivers';
import { NOISE_SIZE, STEPS, bend, noiseBlock, strandsOf, unbend } from '../core/strands';
import { Reef } from '../core/fish';
import { waters } from '../core/waters';
import type { Nature } from '../core/nature';
import { LINES_W, LineTable } from './lines';
import { R2D, add, cross, dot, eastNorth, fromLonLat, norm, scale, sub, type Vec3 } from '../core/vec';
import type { World } from '../core/world';
import { velocityScale } from '../core/tectonics';
import type { Camera } from './camera';
import { STYLES } from './styles';
import { glyphSheet } from './glyphs';
import { Kit, Program, type CubeTarget, type FlatTarget, type Mesh, type Texture, type Uniforms } from './gl';
import { woodFrag, woodVert } from './woods';
import { BEASTS_MAX, HERDS, beastFrag, beastVert, glades, herdData, herdsIn, type Herd } from './beasts';
import { RIM_COLORS, STORMS, cloudFrag, lightFrag, bedFrag, lakeFrag, dyeFrag, reefFrag, paintFrag, copyFrag, depthFrag, glyphFrag, glyphVert, reliefFrag, reliefVert, liftedVert, skyFrag, BIOME_COLORS, RAIN_TINTS, SOIL_TINTS, TEMP_TINTS, TINTS, ZONE_COLORS, cubeVert, heightFrag, landFrag, riverFrag, riverVert, plateFrag, screenFrag, screenVert } from './shaders';

const DATA_W = 512;
export const SPACE = '#153243';
const DEEP = [0x15 / 255, 0x32 / 255, 0x43 / 255];
/** Grund um Karte und Globus: auf Papier heller */
const SPACES: Record<number, number[]> = { 1: [0.82, 0.73, 0.55], 2: [0.90, 0.90, 0.88] };
/** Hintergrund des Reliefs bei gezeichneten Karten und Nachtkarte: Farbe und Anteil statt Himmel */
const BLANK: Record<number, number[]> = { 1: [0.90, 0.82, 0.65, 1], 2: [0.95, 0.95, 0.93, 1], 4: [0.05, 0.10, 0.15, 1] };
/** Stand der Sonne nach rechts, oben und zum Betrachter hin: Tag, Abend, Nacht */
const SUNS = [[-0.56, 0.42, 0.78], [-0.9, 0.3, 0.05], [-0.72, 0.42, -0.62]];

export function plateColor(id: number): [number, number, number] {
  // Farbton je Platte weit auseinander, Sättigung und Helligkeit fest
  const h = ((id * 137.508 + 20) % 360) / 30, a = 0.42 * Math.min(0.55, 1 - 0.55), f = (n: number) => { const k = (n + h) % 12; return 255 * (0.55 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))); };
  return [f(0), f(8), f(4)];
}

/** So hoch ist ein gezeichneter Baum im Relief höchstens, sonst überragt der Wald von weitem die Vulkane */
const TREE_KM = 15;
/**
 * Zeichnet Karte und Globus aus denselben Daten: Das Zellnetz wird auf einen Würfel gemalt,
 * danach berechnet jeder Bildpunkt selbst, auf welche Richtung der Kugel er blickt.
 * So gibt es keine Nahtstelle und keine verzerrten Pole.
 */
export class WorldRenderer {
  private kit: Kit;
  private net?: Mesh;
  private quad: Mesh;
  private grid: Mesh;
  private prog: Record<'height' | 'plate' | 'land' | 'paint' | 'river' | 'bed' | 'screen' | 'sky' | 'copy' | 'cloud' | 'light' | 'lake' | 'dye' | 'reef', Program>;
  /** Das Relief braucht eine eigene Fassung der ganzen Karte. Übersetzt wird sie erst, wenn jemand es ansieht. */
  private lifted?: { lift: Program; depth: Program; skin: Program; net: Mesh };
  private signs?: { prog: Program; card: Mesh };
  private woods?: { prog: Program; card: Mesh };
  private beasts?: { prog: Program; card: Mesh };
  /** Drei Texel je Tier, siehe `herdData` */
  private beastData = new Float32Array(BEASTS_MAX * 12);
  private beastTex: Texture;
  /** Werte für alle Programme zusammen, gleiche Namen bedeuten überall dasselbe */
  private u: Uniforms;
  private heightCube: CubeTarget;
  private plateCube: CubeTarget;
  private landCube: CubeTarget;
  private riverCube: CubeTarget;
  /** Alle Flusslinien, siehe view/lines.ts */
  private linesTex?: Texture;
  /** Noch nicht gerechnete Tabelle dazu */
  private lines?: LineTable;
  private bedCube: CubeTarget;
  private paintOn: CubeTarget;
  /** Zweite Farbe je Zelle für Streifen, entsteht erst, wenn jemand welche sehen will */
  private paintOver?: CubeTarget;
  private stripes = false;
  private cloudCube: CubeTarget;
  private lightCube: CubeTarget;
  private lakeCube: CubeTarget;
  private focusOn?: CubeTarget;
  private stage?: FlatTarget;
  private data = new Float32Array(0);
  private pos = new Float32Array(0);
  private rows = 0;
  /** Vulkane, die als Kegel im Gelände stehen */
  vents: Vent[] = [];
  /** Naturwunder, ebenfalls im Gelände */
  scapes: Scape[] = [];
  /** Tierherden, sichtbar nur im Relief aus der Nähe */
  herds: Herd[] = [];
  /** Sind im letzten Bild Tiere zu sehen? Nur dann lassen sie sich antippen. */
  herdsShown = false;
  private netSize: number;
  private dataTex?: Texture;
  /** Drehung jeder Platte in cm im Jahr, für die Farbe der Ränder */
  private turnTex: Texture;
  private turns = new Float32Array(256 * 4);
  private moving: World['plates'] = [];
  private posTex?: Texture;
  private rivers?: Nature['rivers'];
  private sphere?: Sphere;
  private sea = 0;
  private platesFresh = false;
  private landFresh = false;
  private cloudFresh = false;
  /** Zählt jede Änderung am Inhalt der Karte, `drawn` beschreibt das Bild, das gerade zu sehen ist */
  private stamp = 0;
  private drawn = '';
  /** Flächenfarbe für Reiche, Völker und Ähnliches; `paintEdge` 1 zeichnet Grenzen */
  paintMix = 0;
  paintEdge = 1;
  /** Wie stark alles zurücktritt, was `focus` nicht meint */
  focusMix = 0;
  /** 1: Alles andere wird grau und blass, wie bei der Legende. Darunter bleibt es besser zu lesen. */
  focusDull = 1;
  /** Wie deckend die Flächenfarbe ist: 1 = auf ruhigem Grund, 0.5 = das Land scheint durch, 0 = nur ein Saum an den Grenzen */
  paintTint = 1;
  /** 0 = nur grobe Zellen (während die Platten wandern), 1 = volles Gelände */
  detail = 1;
  plateMix = 0;
  selected = -1;
  /** Nummer der gezeigten Ebene, 0 = Gelände */
  layer = 0;
  layerMix = 0;
  /** Kartenstil, Platz in `STYLES` */
  style = 0;
  /** Wolken von 0 bis 1, und Sonnenlicht mit Nachtseite auf dem Globus */
  cloudMix = 0;
  sunMix = 0;
  /** Zeit im Jahr von 0 bis 1 (0 = tiefster Winter im Norden) und wie stark die Karte sie zeigt */
  season = 0;
  seasonMix = 0;
  /** Gezeichnete Berge und Bäume, nur in den Stilen auf Papier */
  glyphs = false;
  /** Abend und Nacht im Relief, je 0 bis 1 */
  eve = 0;
  dark = 0;
  /** Felder rund um die Städte, nur über der Landschaft */
  fields = 0;
  /** Abstand der Höhenlinien in m, 0 = keine */
  contour = 0;
  /** Platz in `SUNS` */
  hour = 0;
  quality = 1;
  /** Während einer Bewegung: Das Schräglicht entsteht aus Nachbarpunkten, das kostet nur etwa ein Drittel. */
  swift = false;

  constructor(readonly canvas: HTMLCanvasElement, private cam: Camera, private small: boolean) {
    const kit = (this.kit = new Kit(canvas)), { gl } = kit, size = small ? 768 : 1024, rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const make = (vert: string, frag: string) => new Program(gl, vert, frag);
    this.prog = {
      screen: make(screenVert, screenFrag), height: make(cubeVert, heightFrag), land: make(cubeVert, landFrag), paint: make(cubeVert, paintFrag), plate: make(cubeVert, plateFrag),
      river: make(riverVert, riverFrag), bed: make(riverVert, bedFrag), sky: make(screenVert, skyFrag), copy: make(screenVert, copyFrag), cloud: make(screenVert, cloudFrag), light: make(riverVert, lightFrag), lake: make(riverVert, lakeFrag), dye: make(riverVert, dyeFrag), reef: make(riverVert, reefFrag),
    };
    this.heightCube = kit.cube(size, true, true);
    this.plateCube = kit.cube(size, false); this.paintOn = kit.cube(size, false);
    this.landCube = kit.cube(size, true); this.riverCube = kit.cube(small ? size : 1536, true, false, true); this.bedCube = kit.cube(small ? 512 : 768, true, true, true); this.cloudCube = kit.cube(small ? 512 : 768, true); this.lightCube = kit.cube(small ? 512 : 768, true); this.lakeCube = kit.cube(size, true);

    const pc = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) pc.set([...plateColor(i), 255], i * 4);
    const storms = this.storms();
    this.u = {
      uBeasts: (this.beastTex = kit.table(3, BEASTS_MAX, this.beastData)), uGlades: 0, uGlade: new Array<number>(HERDS * 4).fill(0),
      uCloud: this.cloudCube, uLight: this.lightCube, uLake: this.lakeCube, uCloudMix: 0, uFields: 0, uContour: 0, uSun: [0, 0, 1], uSeason: [0, 0, 0], uShade: 0, uGlyphs: 0, uLight3: [0, 0, 1], uSunMix: 0, uFaceSize: [this.cloudCube.size, this.cloudCube.size], uStorm: storms.flatMap((x) => x.at), uStormSize: storms.map((x) => x.size),
      uScapes: 0, uScape: new Array<number>(SCAPES * 4).fill(0), uScapeHow: new Array<number>(SCAPES * 4).fill(0), uScapeWay: new Array<number>(SCAPES * 3).fill(0),
      uCones: 0, uCone: new Array<number>(CONES * 4).fill(0), uConeHow: new Array<number>(CONES * 4).fill(0),
      uFace: 0, uBiome: BIOME_COLORS.flatMap(rgb), uCenter: [0, 0], uScale: 1, uLon: 0, uLat: 0, uKx: 1, uRoll: [1, 0], uGlobe: 1, uSea: 0, uDetail: 1, uCell: 0.014, uPlateMix: 0, uSel: -1, uSpace: rgb(SPACE), uSwift: 0, uStyle: 0,
      uHeight: this.heightCube, uPlate: this.plateCube, uLand: this.landCube, uRiver: this.riverCube, uBed: this.bedCube, uLines: kit.table(1, 1, new Float32Array(4)), uRiverKm: 0, uPaint: this.paintOn, uPaintOver: this.paintOn, uStripe: 0, uPaintMix: 0, uPaintEdge: 1, uPaintTint: 1, uPaintKin: 0, uFocus: this.paintOn, uFocusMix: 0, uFocusSea: 0, uFocusDull: 1, uNoise: kit.block(NOISE_SIZE, noiseBlock()), uPlateCol: kit.table(256, 1, pc), uPlateTurn: (this.turnTex = kit.table(256, 1, this.turns)), uRim: RIM_COLORS.flatMap(rgb),
      uSoil: SOIL_TINTS.flatMap(rgb), uLayer: 0, uLayerMix: 0, uZone: ZONE_COLORS.flatMap(rgb),
      uTemp: TEMP_TINTS.flatMap(([, c]) => rgb(c)), uTempStep: TEMP_TINTS.map(([v]) => v), uRain: RAIN_TINTS.flatMap(([, c]) => rgb(c)), uRainStep: RAIN_TINTS.map(([v]) => v),
      uTint: TINTS.flatMap(([, c]) => rgb(c)), uStep: TINTS.map(([h]) => h),
    };
    this.quad = kit.mesh(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3);
    // Gitter für das Relief
    const net = (this.netSize = small ? 240 : 420), row = net + 1, at = new Float32Array(row * row * 3), index = new Uint32Array(net * net * 6);
    for (let y = 0, i = 0; y <= net; y++) for (let x = 0; x <= net; x++, i += 3) { at[i] = (x / net) * 2 - 1; at[i + 1] = 1 - (y / net) * 2; }
    for (let y = 0, i = 0; y < net; y++) for (let x = 0; x < net; x++, i += 6) { const a = y * row + x, b = a + row; index.set([a, b, a + 1, b, b + 1, a + 1], i); }
    this.grid = kit.mesh(at, 3, undefined, index);
  }

  /** Tiefs ziehen in mittleren Breiten um die Welt, dazu ein paar kleine Wirbelstürme in den Tropen. Sie stehen immer an denselben Stellen und gehören nicht zur Welt. */
  private storms(): { at: Vec3; size: number }[] {
    const r = mulberry32(815);
    return Array.from({ length: STORMS }, (_, i) => {
      const hot = i % 4 === 3, lat = (hot ? 13 + 7 * r() : 42 + 20 * r()) / R2D * (i % 2 ? 1 : -1);
      return { at: fromLonLat((i / STORMS + 0.05 * r()) * 2 * Math.PI, lat), size: hot ? 0.10 + 0.05 * r() : 0.2 + 0.2 * r() };
    });
  }

  setSphere(S: Sphere) {
    if (this.sphere === S) return;
    this.sphere = S;
    const { kit } = this, rows = (this.rows = Math.ceil(S.n / DATA_W));
    const pos = (this.pos = new Float32Array(DATA_W * rows * 4));
    for (let c = 0; c < S.n; c++) for (let k = 0; k < 3; k++) pos[c * 4 + k] = S.pos[c * 3 + k];
    this.data = new Float32Array(DATA_W * rows * 4);
    kit.drop(this.posTex, this.dataTex, this.net);
    this.u.uPos = this.posTex = kit.table(DATA_W, rows, pos); this.u.uData = this.dataTex = kit.table(DATA_W, rows, this.data);
    const { tri } = S, ids = new Float32Array(tri.length * 3);
    for (let t = 0, i = 0; t < tri.length; t += 3) for (let v = 0; v < 3; v++) { ids[i++] = tri[t]; ids[i++] = tri[t + 1]; ids[i++] = tri[t + 2]; }
    this.net = kit.mesh(ids, 3);
    this.u.uCell = Math.sqrt((4 * Math.PI) / S.n);
    this.stamp++;
  }

  /** Farbe je Zelle als 0xRRGGBB, 0 = keine. `kin` nennt je Zelle eine Gruppe von 1 bis 63: Zwischen Gruppen verläuft die Grenze kräftiger als in ihnen. Eine Gruppe ohne Farbe zeigt nur ihre Grenze. `stripes` legt je Zelle eine zweite Farbe als Streifen darüber. Wasser übernimmt die Farbe der Küste, sonst blieben dort Lücken. */
  paint(colors: Uint32Array, kin?: Uint8Array, stripes?: Uint32Array) {
    if ((this.stripes = !!stripes)) { this.u.uPaintOver = this.paintOver ??= this.kit.cube(this.paintOn.size, false); this.cover(this.paintOver, stripes!); }
    this.cover(this.paintOn, colors, kin);
    this.stamp++;
  }
  /** Hebt Zellen hervor, alles andere tritt mit `focusMix` zurück. `where` sagt, ob nur Land, nur Wasser oder beides gemeint sein kann. */
  focus(cells: Uint8Array, where: 'land' | 'wasser' | 'alles') {
    const S = this.sphere!, f = this.pos, kin = this.u.uPaintKin, at = (this.u.uFocus = this.focusOn ??= this.kit.cube(this.paintOn.size, false));
    for (let c = 0; c < S.n; c++) {
      let v = cells[c];
      // Die gezeichnete Küste weicht von den Zellen ab. Wasser übernimmt deshalb das Land daneben und umgekehrt, was nicht gemeint ist, bleibt matt.
      const wet = this.data[c * 4] <= this.sea;
      if (!v && where !== 'alles' && wet === (where === 'land')) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (this.data[S.nb[q] * 4] <= this.sea !== wet) { v = cells[S.nb[q]]; break; }
      f[c * 4 + 3] = v ? 0xffffff : 0;
    }
    this.kit.fill(this.posTex!, DATA_W, this.rows, this.pos);
    this.u.uPaintKin = 0; this.u.uFocusSea = where === 'land' ? 0 : where === 'alles' ? 1 : 2;
    this.paintCube(at, this.prog.paint);
    this.u.uPaintKin = kin;
    this.stamp++;
  }
  private cover(target: CubeTarget, colors: Uint32Array, kin?: Uint8Array) {
    const S = this.sphere!, f = this.pos;
    for (let c = 0; c < S.n; c++) {
      let v = colors[c], from = c;
      if (!v && !kin?.[c]) for (let q = S.off[c]; q < S.off[c + 1] && !v; q++) if (this.data[c * 4] <= this.sea) { v = colors[S.nb[q]]; if (v || kin?.[S.nb[q]]) from = S.nb[q]; }
      // Echtes Schwarz wird um eine Stufe heller, denn Schwarz heißt hier: nur Grenze, keine Farbe
      f[c * 4 + 3] = kin ? (v ? Math.max(64, ((v >> 18) & 63) * 262144 + ((v >> 10) & 63) * 4096 + ((v >> 2) & 63) * 64) : 0) + kin[from] : v;
    }
    this.kit.fill(this.posTex!, DATA_W, this.rows, this.pos);
    this.u.uPaintKin = kin ? 1 : 0;
    this.paintCube(target, this.prog.paint);
  }
  /** Nach jeder Änderung an Höhen, Platten oder Natur aufrufen. Solange das Klima noch rechnet, gilt der Breitengrad. `settled` ist false, während Platten wandern: Dann passen die alten Täler nicht mehr. */
  upload(W: World, N?: Nature, settled = true) {
    this.moving = W.plates;
    const f = W.f, S = this.sphere!, k = N?.climate, cut = settled ? N?.rivers.carve : undefined, edge = N && settled ? coastsOf(S, W, N) : undefined, briny = (c: number) => N!.rivers.lake[c] === 2 && k!.sea[c] > 6, fans = N && settled ? deltas(S, f.height, W.sea, N.rivers) : undefined;
    for (let c = 0; c < f.height.length; c++) {
      const lat = k ? 0 : Math.asin(S.pos[c * 3 + 1]) * R2D;
      // Meer übernimmt Klimazone und Landschaft der Küste, sonst läge an Land ein blauer Schleier
      let as = c;
      if (N && f.height[c] <= W.sea) for (let q = S.off[c]; q < S.off[c + 1]; q++) if (f.height[S.nb[q]] > W.sea) { as = S.nb[q]; break; }
      this.data[c * 4] = f.height[c] + (cut ? cut[c] : 0);
      this.data[c * 4 + 1] = f.plate[c] + (k ? k.zone[as] * 256 + Math.min(63, Math.round(k.swing[c])) * 4096 + N!.land.biome[as] * 262144 + Math.round(N!.land.fertile[as] * 3) * 4194304 : Math.round(Math.abs(lat) * 0.15) * 4096);
      this.data[c * 4 + 2] = k ? k.sea[c] : zonalTemp(lat) + W.climate.warm;
      this.data[c * 4 + 3] = k ? Math.min(16383, Math.round(k.rain[c])) + (settled ? (briny(c) || (!edge![as] && [...S.nb.subarray(S.off[c], S.off[c + 1])].some(briny)) ? 11 : edge![as]) * 16384 : 0) : 0;
    }
    if (N && settled) for (let c = 0; c < S.n; c++) if (N.rivers.lake[c] && f.height[c] <= W.sea) this.data[c * 4] = lakeBed(S, f.height, W.sea, N.rivers, c);
    // Vor einem Delta ist das Meer seicht, dadurch wölbt sich die Küste dort nach außen
    if (fans) for (const [c, fan] of fans) {
      const d = N!.rivers.to[c], raise = (m: number, to: number) => { if (f.height[m] <= W.sea) this.data[m * 4] = Math.max(this.data[m * 4], W.sea + to); };
      raise(d, -7 + 4 * fan);
      for (let q = S.off[c]; q < S.off[c + 1]; q++) for (let w = S.off[d]; w < S.off[d + 1]; w++) if (S.nb[q] === S.nb[w]) raise(S.nb[q], -16 + 6 * fan);
    }
    this.kit.fill(this.dataTex!, DATA_W, this.rows, this.data);
    this.stamp++;
    this.u.uSea = this.sea = W.sea;
    this.paintCube(this.heightCube, this.prog.height);
    this.platesFresh = this.landFresh = this.cloudFresh = false;
    if (N?.rivers !== this.rivers) this.drawRivers(N?.rivers, fans, f.height, W.sea, N ? waters(S, f.height, W.sea, N) : undefined, N?.reef);
  }

  /** Die Tabelle der Flusslinien braucht nur, wer nah dran ist. Bis dahin spart die laufende Zeit sich die Rechnung. */
  private zoomed(scale: number): number {
    if (this.lines && scale > 1500) {
      const { kit } = this, all = this.lines.build();
      kit.drop(this.linesTex); this.u.uLines = this.linesTex = kit.table(LINES_W, all.length / 4 / LINES_W, all); this.lines = undefined;
    }
    return scale;
  }

  /** Malt jeden Fluss als weiches Band. Im Bild wird daraus eine Linie, die in jeder Vergrößerung scharf bleibt. */
  private drawRivers(R?: Nature['rivers'], fans = new Map<number, number>(), height: ArrayLike<number> = [], level = 0, tone?: Uint8Array, reef?: Uint8Array) {
    this.rivers = R;
    const S = this.sphere!, km = S.spacingKm * 0.36, reach = km / RADIUS_KM, pos: number[] = [], side: number[] = [], dye: number[] = [], hue: number[] = [], deep: number[] = [], lines = new LineTable(), strip = Math.min(1, 14 / km);
    if (R) {
      /** Legt ein Band um eine Linie. `look` nennt je Punkt Größe und Wasserfarbe. */
      const ribbon = (line: Vec3[], look: (i: number) => [number, number], rise: (i: number) => number) => {
        let last: [Vec3, Vec3, number, number, number, number] | undefined;
        lines.add(line, look);
        for (let i = 0; i < line.length; i++) {
          const p = line[i], d = sub(line[Math.min(line.length - 1, i + 1)], line[Math.max(0, i - 1)]), over = norm(cross(p, d)), s = scale(over, reach), [e, no] = eastNorth(p), x = dot(over, e), y = dot(over, no), [big, k1] = look(i);
          if (last) {
            const [q, r, w, u, v, k0] = last, A = add(q, r), B = sub(q, r), C = add(p, s), D = sub(p, s);
            pos.push(...A, ...B, ...C, ...C, ...B, ...D);
            const a = add(q, scale(r, strip)), b = sub(q, scale(r, strip)), c = add(p, scale(s, strip)), d = sub(p, scale(s, strip));
            dye.push(...a, ...b, ...c, ...c, ...b, ...d); for (const k of [k0, k0, k1, k1, k0, k1]) hue.push(k, 0, 0, 0);
            const h0 = rise(i - 1) / 1000, h1 = rise(i) / 1000;
            deep.push(1, h0, 0, 0, -1, h0, 0, 0, 1, h1, 0, 0, 1, h1, 0, 0, -1, h0, 0, 0, -1, h1, 0, 0);
            side.push(1, w, u, v, -1, w, u, v, 1, big, x, y, 1, big, x, y, -1, w, u, v, -1, big, x, y);
          }
          last = [p, s, big, x, y, k1];
        }
      };
      const big = (c: number) => Math.min(1, Math.log10(Math.max(1, R.flow[c] / RIVER)) / 3), kind = (c: number) => tone?.[c] ?? 1, cell = Math.sqrt((4 * Math.PI) / S.n);
      // Der größere Fluss wird später gemalt, denn seine Farbe gilt auch dort, wo ein kleiner einmündet
      for (const { cells, line, level: up, inlets } of [...strandsOf(S, height, level, R)].reverse()) {
        // Verliert ein Fluss in der Wüste Wasser, bleibt er so breit gezeichnet. Sonst wäre aus der Ferne nur sein Oberlauf zu sehen, und er endete im Nichts.
        let most = 0; const size = cells.map((c) => (most = Math.max(most, big(c)))), n = cells.length;
        for (const x of inlets) { const c = cells[Math.min(cells.length - 1, Math.floor(x.at / STEPS))]; ribbon(x.line, () => [Math.min(1, Math.log10(Math.max(1, x.flow / RIVER)) / 3), kind(c)], () => up[x.at]); }
        ribbon(line, (i) => { const x = i / STEPS, k = Math.min(n - 1, Math.floor(x)), l = Math.min(n - 1, k + 1), t = Math.min(1, x - k); return [(size[k] + (size[l] - size[k]) * t) * (inlets[0]?.at === 0 ? 1 : Math.min(1, x * 2)), kind(cells[k]) + (kind(cells[l]) - kind(cells[k])) * t]; }, (i) => up[i]);
        const c = cells[n - 1], fan = fans.get(c);
        if (!fan) continue;
        const at = S.at(c), next = S.at(R.to[c]);
        // Der Strom teilt sich vor der Küste in Arme, die wie Finger auseinanderlaufen. Den mittleren bildet der Lauf selbst.
        const arms = fan > 0.6 ? 5 : 3, way = sub(next, at), across = cross(at, way), wide = size[n - 1];
        for (let i = 0; i < arms; i++) {
          if (2 * i === arms - 1) continue;
          const x = (i / (arms - 1) - 0.5) * 2, turn = x * (0.45 + 0.25 * fan) + 0.1 * Math.sin(c * 1.7 + i * 2.3), far = 1.9 - 0.3 * x * x;
          const end = norm(add(at, add(scale(way, far * Math.cos(turn)), scale(across, far * Math.sin(turn)))));
          // Ein Arm, der wieder an Land enden würde, entfällt
          if (height[S.locate(...end)] > level) continue;
          const root = line[(n - 1) * STEPS + (i % 2)], from = bend(root, cell), over = norm(add(at, add(scale(way, 0.75), scale(across, 0.2 * x)))), arm: Vec3[] = [root];
          for (let j = 1; j <= 10; j++) { const t = j / 10, u = 1 - t; arm.push(unbend(norm(add(add(scale(from, u * u), scale(over, 2 * u * t)), scale(end, t * t))), cell, arm[j - 1])); }
          ribbon(arm, (j) => [wide * 0.6 + (Math.max(0.12, wide * (0.5 - 0.15 * Math.abs(x))) - wide * 0.6) * (j / 10), kind(c)], (j) => up[(n - 1) * STEPS] * (1 - j / 10));
        }
      }
    }
    const { kit } = this, { gl } = kit, mesh = pos.length ? kit.mesh(new Float32Array(pos), 3, new Float32Array(side)) : undefined, beds = pos.length ? kit.mesh(new Float32Array(pos), 3, new Float32Array(deep)) : undefined;
    this.lines = pos.length ? lines : undefined;
    // Wo sich Bänder überdecken, zählt der nächste Fluss
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    this.riverCube.faces.forEach((f, face) => {
      kit.target(f, this.riverCube.size, this.riverCube.size);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (mesh) { this.u.uFace = face; this.prog.river.use(this.u); kit.draw(mesh); }
    });
    this.bedCube.faces.forEach((f, face) => {
      kit.target(f, this.bedCube.size, this.bedCube.size);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (beds) { this.u.uFace = face; this.prog.bed.use(this.u); kit.draw(beds); }
    });
    gl.disable(gl.DEPTH_TEST);
    kit.drop(mesh); kit.drop(beds);
    this.u.uRiverKm = mesh ? km : 0;
    this.drawLakes(R, dye, hue, reef);
  }

  /** Seen, Salzpfannen und Riffe. Die Form der Seen steht in `poolShapes` (core/shown.ts), damit Karte, Umrandung und Antippen dieselbe benutzen. */
  private drawLakes(R: Nature['rivers'] | undefined, dye: number[], hue: number[], reef?: Uint8Array) {
    const { kit } = this, { gl } = kit, S = this.sphere!, pos: number[] = [], side: number[] = [];
    /** `b` unter null heißt: ein Streifen mit runden Enden statt einer Ellipse */
    const lay = (at: Vec3, u: Vec3, v: Vec3, a: number, b: number) => {
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(...add(at, add(scale(u, (i * (a + LAKE_REACH)) / RADIUS_KM), scale(v, (j * (Math.abs(b) + LAKE_REACH)) / RADIUS_KM)))); side.push(i, j, a, b); }
    };
    for (let c = 0; R && c < S.n; c++) for (const q of poolShapes(S, R, c)) lay(q.at, q.u, q.v, q.a, q.b);
    // Salzpfannen, in denen die Flüsse der Trockengebiete enden. Je mehr Wasser ankommt, desto größer.
    for (let c = 0; R && c < S.n; c++) if (R.lake[c] === 3 && !(R.pool[c] > 0)) {
      const at = S.at(c), [e, n] = eastNorth(at), t = c * 2.4, u = add(scale(e, Math.cos(t)), scale(n, Math.sin(t))), v = add(scale(e, -Math.sin(t)), scale(n, Math.cos(t))), size = Math.min(0.42 * S.spacingKm, 15 + 9 * Math.sqrt(R.flow[c] / RIVER));
      // Erst mehrere Lappen ergeben eine Ebene mit Buchten und Zungen, ein einzelnes Oval sähe aus wie ein Fleck
      const from = side.length;
      lay(at, u, v, 1.3 * size, 0.55 * size);
      for (let k = 0; k < 3; k++) { const a = c * 1.7 + k * 2.1, f = (0.55 + 0.35 * ((c * 0.618034 + k * 0.37) % 1)) * size, x = Math.cos(a), y = Math.sin(a); lay(add(at, scale(add(scale(u, x), scale(v, 0.75 * y)), f / RADIUS_KM)), add(scale(u, x), scale(v, y)), add(scale(u, -y), scale(v, x)), (0.75 - 0.13 * k) * size, (0.42 - 0.07 * k) * size); }
      // Benachbarte Pfannen sind eine Ebene
      for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; if (m > c && R.lake[m] === 3 && !(R.pool[m] > 0)) { const way = sub(S.at(m), at), l = Math.hypot(...way), x = scale(way, 1 / l); lay(add(at, scale(way, 0.5)), x, cross(at, x), (l * RADIUS_KM) / 2, -0.4 * size); } }
      for (let i = from; i < side.length; i += 4) side[i + 2] = -side[i + 2];
    }
    const mesh = pos.length ? kit.mesh(new Float32Array(pos), 3, new Float32Array(side)) : undefined, water = dye.length ? kit.mesh(new Float32Array(dye), 3, new Float32Array(hue)) : undefined;
    const spot: number[] = [], kind: number[] = [];
    for (let c = 0; reef && c < S.n; c++) if (reef[c]) {
      const at = S.at(c), [e, n] = eastNorth(at), ring = reef[c] === Reef.Atoll, r = ring ? 45 / RADIUS_KM : (1.15 * S.spacingKm) / RADIUS_KM;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { spot.push(...add(at, add(scale(e, x * r), scale(n, y * r)))); kind.push(x, y, ring ? 1 : 0, 0); }
    }
    const corals = spot.length ? kit.mesh(new Float32Array(spot), 3, new Float32Array(kind)) : undefined;
    // Überdecken sich zwei Seen, zählt das nähere Ufer
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX);
    this.lakeCube.faces.forEach((f, face) => {
      kit.target(f, this.lakeCube.size, this.lakeCube.size); gl.clear(gl.COLOR_BUFFER_BIT);
      if (mesh) { this.u.uFace = face; this.prog.lake.use(this.u); kit.draw(mesh); }
      if (corals) { this.u.uFace = face; this.prog.reef.use(this.u); kit.draw(corals); }
      // Im blauen Kanal steht die Farbe des Flusswassers, siehe `Water`
      if (water) { gl.disable(gl.BLEND); gl.colorMask(false, false, true, false); this.u.uFace = face; this.prog.dye.use(this.u); kit.draw(water); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); }
    });
    gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
    kit.drop(mesh); kit.drop(water); kit.drop(corals);
  }

  /** Städte als Lichter für die Nachtseite, `size` von 0 bis 1, und im grünen Kanal Straßen als Schneisen im Wald */
  lights(towns: { at: Vec3; size: number }[], roads: Vec3[][] = []) {
    const { kit } = this, { gl } = kit, pos: number[] = [], side: number[] = [];
    for (const { at, size } of towns) {
      const [e, n] = eastNorth(at), r = 0.009 + 0.02 * size, corner = (x: number, y: number) => { pos.push(...add(at, add(scale(e, x * r), scale(n, y * r)))); side.push(x, y, 0.35 + 0.65 * size, 0); };
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) corner(x, y);
    }
    for (const line of roads) for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], over = scale(norm(cross(a, b)), 0.0035);
      for (const [p, x] of [[a, -1], [a, 1], [b, 1], [a, -1], [b, 1], [b, -1]] as const) { pos.push(...add(p, scale(over, x))); side.push(x, 0, 0, 1); }
    }
    const mesh = pos.length ? kit.mesh(new Float32Array(pos), 3, new Float32Array(side)) : undefined;
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    this.lightCube.faces.forEach((f, face) => {
      kit.target(f, this.lightCube.size, this.lightCube.size); gl.clear(gl.COLOR_BUFFER_BIT);
      if (mesh) { this.u.uFace = face; this.prog.light.use(this.u); kit.draw(mesh); }
    });
    gl.disable(gl.BLEND);
    kit.drop(mesh);
    this.stamp++;
  }

  private paintCube(target: CubeTarget, prog: Program) {
    if (!this.net) return;
    target.faces.forEach((f, face) => {
      this.kit.target(f, target.size, target.size);
      this.u.uFace = face;
      prog.use(this.u);
      this.kit.draw(this.net!);
    });
  }

  /** Zeichnet nur, wenn sich am Bild etwas geändert hat, außer mit `always`. */
  draw(dpr = Math.min(window.devicePixelRatio || 1, 2) * this.quality, always = false) {
    const { u, cam: c, canvas } = this, k = dpr;
    if (!this.net) return;
    const w = Math.max(1, Math.round(c.w * k)), h = Math.max(1, Math.round(c.h * k));
    if (this.plateMix > 0) { for (const p of this.moving) this.turns.set(velocityScale(p.w), p.id * 4); this.kit.fill(this.turnTex, 256, 1, this.turns); }
    const mid = fromLonLat(c.lon, c.lat), cones = coneData(this.vents, c, mid), scapes = scapeData(this.scapes, c, mid); Object.assign(u, { uScapes: scapes.count, uScape: scapes.at, uScapeHow: scapes.how, uScapeWay: scapes.way, uCones: cones.count, uCone: cones.at, uConeHow: cones.how });
    const looks = [cones.count, cones.at.slice(0, 4), scapes.count, scapes.at.slice(0, 4), this.herds.length, this.plateMix > 0 && this.moving.map((p) => p.w).join(), this.stamp, this.layer, this.layerMix, this.plateMix, this.selected, this.detail, this.paintMix, this.paintEdge, this.paintTint, this.focusMix, this.focusDull, this.swift, this.style, this.cloudMix, this.sunMix, this.eve, this.dark, this.fields, this.hour, this.glyphs, this.seasonMix && [this.season, this.seasonMix]].join();
    const all = [looks, w, h, c.mode, c.cx, c.cy, c.scale, c.lon, c.lat, c.kx, c.yaw, c.tilt, c.w, c.h, c.exaggeration].join();
    if (all === this.drawn && !always) return;
    this.drawn = all;
    // Auf alten Karten stehen die Zeichen über jeder Ansicht der Erde, im Atlas nur, wo man die Landschaft selbst sieht
    const plain = this.style === 0 && this.layer === 4 && this.layerMix > 0.5 && this.paintMix * this.paintTint <= 0 && this.focusMix <= 0;
    const signs = this.glyphs && c.mode !== 'relief' && this.plateMix <= 0 && (plain || (!!STYLES[this.style].drawn && (this.layer === 0 || this.layer === 4 || this.layerMix <= 0)));
    // Bäume im Relief nur dort, wo man die Landschaft selbst sieht
    const woods = this.glyphs && c.mode === 'relief' && this.layer === 4 && this.layerMix > 0.5 && this.paintMix * this.paintTint <= 0 && this.plateMix <= 0 && c.scale > 1500 && (this.style === 0 || STYLES[this.style].key === 'satellit');
    this.herdsShown = woods && this.herds.length > 0;
    if ((signs || woods || (this.style === 0 && this.detail > 0 && c.scale * k > 1700) || this.plateMix > 0 || (this.layer === 3 && this.layerMix > 0)) && !this.platesFresh) { this.paintCube(this.plateCube, this.prog.plate); this.platesFresh = true; }
    if (this.layer >= 4 && this.layerMix > 0 && !this.landFresh) { this.paintCube(this.landCube, this.prog.land); this.landFresh = true; }
    if (this.cloudMix > 0 && !this.cloudFresh) { this.cloudCube.faces.forEach((f, face) => { u.uFace = face; this.pass(this.prog.cloud, f, this.cloudCube.size, this.cloudCube.size); }); this.cloudFresh = true; }
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    u.uDetail = this.detail; u.uPlateMix = this.plateMix; u.uSel = this.selected; u.uSwift = this.swift ? 1 : 0;
    u.uStyle = this.style; u.uSpace = SPACES[this.style] ?? DEEP; u.uFields = this.fields; u.uContour = this.contour; u.uLayer = this.layer; u.uLayerMix = this.layerMix; u.uPaintMix = this.paintMix; u.uPaintEdge = this.paintEdge; u.uPaintTint = this.paintTint; u.uFocusMix = this.focusMix; u.uFocusDull = this.focusDull; u.uStripe = this.stripes ? k : 0; u.uCloudMix = c.mode === 'relief' ? 0 : this.cloudMix; u.uSunMix = this.sunMix;
    u.uSeason = [-Math.cos(2 * Math.PI * this.season), Math.sin(2 * Math.PI * this.season), this.seasonMix];
    u.uGlyphs = signs ? 1 : 0;
    if (c.mode === 'relief') { this.drawRelief(w, h, k, woods); return; }
    u.uCenter = [c.cx * k, (c.h - c.cy) * k];
    u.uScale = this.zoomed(c.scale * k); u.uLon = c.lon; u.uLat = c.lat; u.uKx = c.kx; u.uRoll = c.mode === 'globus' ? [Math.cos(c.yaw), Math.sin(c.yaw)] : [1, 0];
    // Die Sonne steht fest zum Betrachter, so bleibt beim Drehen immer dieselbe Seite hell
    const [at, e, n] = c.globe();
    u.uSun = norm(add(add(scale(e, SUNS[this.hour][0]), scale(n, SUNS[this.hour][1])), scale(at, SUNS[this.hour][2])));
    u.uGlobe = c.mode === 'globus' ? 1 : 0;
    this.pass(this.prog.screen, null, w, h);
    if (signs) this.drawGlyphs(w, h);
  }

  private pass(prog: Program, frame: WebGLFramebuffer | null, w: number, h: number) {
    this.kit.target(frame, w, h);
    prog.use(this.u);
    this.kit.draw(this.quad);
  }
  private drawGlyphs(w: number, h: number) {
    const { u, kit, cam: c } = this, { gl } = kit;
    if (!this.signs) { u.uSheet = kit.picture(glyphSheet()); this.signs = { prog: new Program(gl, glyphVert, glyphFrag), card: kit.mesh(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3) }; }
    // Jede Stufe ist viermal so dicht wie die vorige, die Zeichen sind dadurch 15 bis 30 Bildpunkte groß
    const count = 3000 * 4 ** Math.max(0, Math.min(5, Math.floor(Math.log2(c.scale / 15 / Math.sqrt(3000 / (4 * Math.PI)))))), step = Math.sqrt((4 * Math.PI) / count);
    // Nur die Breiten, die zu sehen sind. Auf dem Globus reicht der Blick je nach Neigung bis über den Pol.
    const reach = Math.max(c.cy, c.h - c.cy) / c.scale, span = c.mode === 'globus' ? Math.asin(Math.min(1, reach)) + 0.1 : reach;
    const first = Math.max(0, Math.floor((Math.PI / 2 - c.lat - span) / step) - 3), rows = Math.min(Math.ceil(Math.PI / step), Math.ceil((Math.PI / 2 - c.lat + span) / step) + 3) - first;
    // Auf der Karte dazu nur die Längen im Bild, auf dem Globus der ganze Kreis
    const ring = Math.ceil((2 * Math.PI) / step), across = c.mode === 'globus' ? ring : Math.min(ring, Math.ceil((2 * Math.max(c.cx, c.w - c.cx)) / (c.scale * c.kx * step)) + 8);
    Object.assign(u, { uGlyphStep: step, uFirst: first, uAcross: across, uSize: [w, h] });
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
    this.signs.prog.use(u);
    kit.repeat(this.signs.card, Math.max(0, rows * across));
    gl.disable(gl.BLEND);
  }

  /** Lässt das Relief übersetzen, ohne darauf zu warten. Früh genug aufgerufen, öffnet es sich ohne Pause. */
  warm() { const { gl } = this.kit; return (this.lifted ??= { lift: new Program(gl, reliefVert, depthFrag, ['vWorld', 'gl_Position']), depth: new Program(gl, liftedVert, depthFrag), skin: new Program(gl, liftedVert, reliefFrag), net: this.kit.shadow(this.grid, (this.netSize + 1) ** 2) }); }
  /** Himmel, dann das angehobene Gitter: zuerst nur seine Tiefe, dann die Karte darauf */
  private drawRelief(w: number, h: number, k: number, woods: boolean) {
    const { u, kit, cam: c } = this, { gl } = kit, r = c.relief(), [e, n] = eastNorth(r.c);
    const { lift: raise, depth, skin, net } = this.warm();
    if (this.stage?.w !== w || this.stage.h !== h) { kit.drop(this.stage); this.stage = kit.flat(w, h, this.small ? 2 : 4); }
    const stage = this.stage, frame = stage.multi!.frame, lift = c.exaggeration / (RADIUS_KM * 1000), eye = Math.hypot(...r.eye), foot = norm(r.eye), high = eye - 1;
    // Nach vorn reicht der Fächer bis hinter den Horizont, so weit wie hohe Gipfel noch darüber ragen
    const down = Math.atan(Math.max(c.h - c.cy, 0) / r.focal), up = Math.atan(Math.max(c.cy, 0) / r.focal), brink = Math.acos(1 / eye) + Math.sqrt(2 * 7000 * lift);
    // Winkel aus der Senkrechten unter dem Auge. Gipfel ragen dem Auge entgegen, deshalb beginnt der Fächer etwas vor dem Bildrand.
    const lean = Math.acos(Math.min(1, -dot(foot, r.look))), low = Math.tan(Math.max(-1, lean - down)), peak = Math.min(7000 * lift, 0.6 * high);
    const near = (low > 0 ? high - peak : high) * low - 0.18 * r.dist, top = lean + up < 1.3 ? Math.min(brink, high * Math.tan(lean + up) * 1.7 + 0.2 * r.dist) : brink;
    Object.assign(u, {
      uSize: [w, h], uView: [c.w, c.h], uMid: [c.cx, c.cy], uZenith: foot, uDip: Math.sqrt(1 - 1 / (eye * eye)), uFoot: foot, uAhead: norm(cross(foot, r.right)), uEye: r.eye, uLook: r.look, uRight: r.right, uUp: r.up,
      uFan: [high, Math.max(near, -0.8 * high), Math.max(top, near + 0.1 * r.dist), (Math.max(c.cx, c.w - c.cx) / r.focal) * (1.35 + 1.6 * Math.min(1, high))], uMesh: this.netSize, uDist: r.dist,
      uLight3: norm(add(add(scale(e, -0.6), scale(n, 0.65)), scale(r.c, 0.5))), uLift: lift, uFocal: r.focal, uNear: r.dist * 0.05, uFar: r.dist + 2, uScale: this.zoomed(c.scale * k), uGlobe: 0,
      // Der Lichtstrahl steigt gegenüber dem Gelände umso langsamer, je stärker es überhöht ist
      uDusk: [this.eve, this.dark], uPuffs: BLANK[this.style] ? 0 : 1, uBlank: BLANK[this.style] ?? [0, 0, 0, 0], uShade: (3500 * (1 - 0.5 * this.eve)) / c.exaggeration, uSun: r.c,
    });
    // Die Höhe jeder Ecke ist teuer. Sie wird einmal gerechnet und für Tiefe und Bild benutzt.
    raise.use(u); kit.lift(this.grid, net, (this.netSize + 1) ** 2);
    this.pass(this.prog.sky, frame, w, h);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.colorMask(false, false, false, false);
    depth.use(u); kit.draw(net);
    gl.colorMask(true, true, true, true);
    skin.use(u); kit.draw(net);
    if (woods) this.drawLife(r.dist);
    gl.disable(gl.DEPTH_TEST);
    kit.resolve(stage);
    u.uSkin = stage;
    this.pass(this.prog.copy, null, w, h);
  }

  /** Tiere stehen auf Lichtungen, deshalb müssen die Bäume die Herden kennen */
  private drawLife(dist: number) {
    const { u, kit, cam: c } = this, { gl } = kit, seen = herdsIn(this.herds, c, fromLonLat(c.lon, c.lat)), open = glades(seen);
    Object.assign(u, { uGlades: open.count, uGlade: open.at });
    this.drawWoods(dist);
    if (!seen.length) return;
    const n = herdData(seen, this.beastData);
    kit.fill(this.beastTex, 3, BEASTS_MAX, this.beastData);
    this.beasts ??= { prog: new Program(gl, beastVert, beastFrag), card: this.woods!.card };
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    this.beasts.prog.use(u); kit.repeat(this.beasts.card, n);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
  /** Bäume: je einer ein Dreieck, auf dem der Shader den Körper abtastet. Ihre Ränder glättet die Mehrfachabtastung, deshalb ist die Reihenfolge gleich. */
  private drawWoods(dist: number) {
    const { u, kit, cam: c } = this, { gl } = kit, reach = dist * (this.small ? 1.9 : 2.4);
    if (!this.woods) { this.woods = { prog: new Program(gl, woodVert, woodFrag), card: kit.mesh(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3) }; }
    // Doppelt so viele Orte je Stufe, die Bäume stehen dadurch in der Bildmitte 8 bis 12 Bildpunkte auseinander, auf kleinen Geräten etwas weiter
    const count = 3000 * 2 ** Math.max(0, Math.min(12, Math.floor(2 * Math.log2(c.scale / (this.small ? 12 : 8) / Math.sqrt(3000 / (4 * Math.PI)))))), step = Math.sqrt((4 * Math.PI) / count);
    // Fenster aus Reihen und Spalten um die Bildmitte. Zum Pol hin ist der Bogen auf dem Breitenkreis länger als der gerade Weg.
    const top = Math.max(0, Math.floor((Math.PI / 2 - c.lat - reach) / step) - 1), rows = Math.min(Math.ceil(Math.PI / step), Math.ceil((Math.PI / 2 - c.lat + reach) / step) + 1) - top;
    let half = reach;
    for (let i = -32; i <= 32; i++) {
      const lat = c.lat + (reach * i) / 32; if (Math.abs(lat) >= Math.PI / 2) continue;
      half = Math.max(half, Math.cos(lat) * Math.acos(Math.max(-1, Math.min(1, (Math.cos(reach) - Math.sin(lat) * Math.sin(c.lat)) / (Math.cos(lat) * Math.cos(c.lat) + 1e-9)))));
    }
    const across = Math.ceil((2.06 * half) / step) + 4;
    Object.assign(u, { uGlyphStep: step, uTall: Math.min(step, TREE_KM / RADIUS_KM), uReach: reach, uFirst: top, uAcross: across, uLon: c.lon });
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    this.woods.prog.use(u); kit.repeat(this.woods.card, Math.max(0, rows * across));
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }

  /** Aktuelle Ansicht als PNG in doppelter Auflösung */
  async image(): Promise<Blob> {
    this.draw(2, true);
    return new Promise((ok, no) => this.canvas.toBlob((b) => (b ? ok(b) : no(new Error('Das Bild konnte nicht erzeugt werden.'))), 'image/png'));
  }

  /** Gibt die Grafikkarte wieder frei. Browser erlauben nur wenige solcher Zeichner gleichzeitig. */
  dispose() {
    this.kit.close();
  }
}
