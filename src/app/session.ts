import { dab, keepPainted, type Brush } from '../core/edit';
import { Ore } from '../core/land';
import { addPlate, dissolvePlate, placePlate, settlePlates, type PlateFill } from '../core/plates';
import { addFrame, decodeFile, encodeFile, restoreSnapshot, takeSnapshot, type Snapshot } from '../core/pack';
import { bury, ensure } from '../core/history/dynasty';
import { settleEdit } from '../core/history/edit';
import { buildGround, type Ground } from '../core/history/ground';
import type { Start } from '../core/history/history';
import StoryWorker from '../core/history/history.worker?worker&inline';
import type { StoryReply, StoryRequest } from '../core/history/history.worker';
import { addAge, rewind } from '../core/history/pack';
import { tidy } from '../core/history/play';
import { tidyProvinces } from '../core/history/provinces';
import { Teller } from '../core/history/teller';
import { STEP, type Age, type Happening, type Story } from '../core/history/types';
import { everything, type Power } from '../core/powers';
import { STEP_MYR } from '../core/tectonics';
import type { Named, Place } from '../core/places';
import type { Nature, NatureInput } from '../core/nature';
import NatureWorker from '../core/nature.worker?worker&inline';
import type { SimReply, SimRequest } from '../core/sim.worker';
import SimWorker from '../core/sim.worker?worker&inline';
import { hashStr } from '../core/random';
import { lakeBed } from '../core/rivers';
import { shownCell } from '../core/shown';
import { buildSphere, type Sphere } from '../core/sphere';
import type { Vec3 } from '../core/vec';
import type { ClimateParams, GeoEvent, KeptChart, Note, Params, World } from '../core/world';
import type { Calendar } from '../core/calendar';
import type { Moon } from '../core/moons';
import type { Template } from '../core/template';

const MAX_UNDO = 25;
/** So viele Verläufe passen neben den gezeigten */
export const MAX_OTHERS = 3;
/** So lange läuft die Zeit höchstens am Stück weiter (2 Milliarden Jahre). */
const RUN_STEPS = 400;
/** Wie schnell die Zeit vergeht. Völker in Jahren: `years` je Bild, `stride` je Schritt von Hand. Erde in Mio. Jahren: `drift` je Bild, `leap` je Schritt. */
export interface Speeds { years: number; stride: number; drift: number; leap: number }
/** Abstand der Stände auf der Zeitleiste in Millionen Jahren */
const FRAME_MYR = 10;

/** Ein Punkt für Rückgängig. Die Stände der Zeitleiste werden nie verändert und deshalb gemeinsam benutzt. */
interface Checkpoint {
  base: World;
  now: Snapshot;
  frames: Snapshot[];
  story?: Story;
  others: Story[];
  /** Zu welcher geöffneten Welt der Punkt gehört */
  file: number;
}

/** 'erzählt': Die Geschichte der Völker läuft */
export type Busy = 'nein' | 'entsteht' | 'läuft' | 'erzählt';

/** Die offene Welt samt Zeitleiste und Rückgängig. Kennt keine Oberfläche. */
export class Session {
  sphere!: Sphere;
  world!: World;
  /** Zelle, die die Karte an dieser Stelle zeigt. Für alles, was jemand antippt, siehe core/shown.ts. */
  cellAt(d: Vec3): number { return shownCell(this.sphere, this.drawn(), this.world.sea, d); }
  private beds?: { of: Nature; sea: number; height: Float32Array };
  /** Höhen, wie die Karte sie zeichnet: Seen auf Meereshöhe liegen dort tiefer, siehe `lakeBed` */
  private drawn(): ArrayLike<number> {
    const { nature: N, world: { f: { height }, sea }, sphere: S } = this;
    if (!N || N.rivers.lake.length !== S.n || (this.busy !== 'nein' && this.busy !== 'erzählt')) return height;
    if (this.beds?.of !== N || this.beds.sea !== sea) this.beds = { of: N, sea, height: Float32Array.from(height, (h, c) => (N.rivers.lake[c] && h <= sea ? lakeBed(S, height, sea, N.rivers, c) : h)) };
    return this.beds.height;
  }
  frames: Snapshot[] = [];
  busy: Busy = 'nein';
  /** Geschichte der Völker, sobald es eine gibt */
  story?: Story;
  /** Weitere Verläufe derselben Welt, die gerade nicht gezeigt werden */
  others: Story[] = [];
  speeds: Speeds = { years: 5, stride: 1, drift: 5, leap: 5 };
  progress = 0;
  /** Klima und Natur zum Gelände, kurz nach jeder Änderung wieder aktuell */
  nature?: Nature;
  /** Auch während die Platten wandern mitrechnen */
  followNature = false;
  /** Klima und Natur sind neu berechnet */
  onNature = () => {};
  /** Zellwerte haben sich geändert: neu zeichnen */
  onFields = () => {};
  /** Irgendetwas hat sich geändert: Anzeigen auffrischen */
  onChange = () => {};
  /** Ein Bearbeitungsschritt ist abgeschlossen: merken */
  onCommit = () => {};
  /** Städte, Reiche oder Völker haben sich geändert */
  onStory = () => {};
  onError = (_message: string) => {};
  /** Eine Änderung in der Vergangenheit hat die spätere Zeit ersetzt */
  onFutureDropped = () => {};
  /** Die Vorgeschichte ist erzählt, die Zeit steht am Ausgangspunkt */
  onOrigin = (_year: number) => {};

  private worker?: Worker;
  private natureWorker?: Worker;
  private natureBusy = false;
  private natureStale = false;
  private undoList: Checkpoint[] = [];
  private redoList: Checkpoint[] = [];
  private pending?: Checkpoint;
  private spheres = new Map<number, Sphere>();

  get canUndo() { return this.undoList.length > 0 && this.busy === 'nein'; }
  get canRedo() { return this.redoList.length > 0 && this.busy === 'nein'; }
  /** Spätestes Weltalter auf der Zeitleiste */
  get end() { return Math.max(this.world.t, this.frames.at(-1)?.t ?? 0); }
  /** Ereignisse der ganzen Zeitleiste, auch wenn gerade zurückgespult ist */
  get events(): GeoEvent[] {
    const last = this.frames.at(-1);
    return last && last.events.length > this.world.events.length ? last.events : this.world.events;
  }

  private sphereFor(n: number): Sphere {
    let s = this.spheres.get(n);
    if (!s) this.spheres.set(n, (s = buildSphere(n)));
    return s;
  }
  private adopt(w: World) {
    if (w.cells !== this.world?.cells) this.nature = undefined;
    this.sphere = this.sphereFor(w.cells);
    this.world = w;
  }
  private checkpoint(): Checkpoint { return { base: this.world, now: takeSnapshot(this.world), frames: this.frames, story: this.story, others: this.others, file: this.file }; }
  private file = 0;
  /** Schließt ab, was gerade noch gemalt oder gezogen wird, bevor etwas anderes beginnt. */
  private finish() { this.waiting = undefined; this.endEdit(); this.endStory(); }
  private remember(c: Checkpoint) {
    this.undoList.push(c);
    if (this.undoList.length > MAX_UNDO) this.undoList.shift();
    this.redoList = [];
  }

  /* ---------- Rechnen im Hintergrund ---------- */

  /** Gelände hat sich geändert: neu zeichnen und die Natur nachziehen */
  private touched() { this.onFields(); this.refreshNature(); }
  /** Immer nur eine Berechnung auf einmal; was inzwischen veraltet ist, wird danach einmal nachgeholt. */
  refreshNature() {
    if (this.busy === 'entsteht' || (this.busy === 'läuft' && !this.followNature) || this.pending) { this.natureStale = true; return; }
    if (this.natureBusy) { this.natureStale = true; return; }
    if (!this.natureWorker) {
      this.natureWorker = new NatureWorker();
      this.natureWorker.onmessage = (e: MessageEvent<Nature>) => {
        this.natureBusy = false;
        if (e.data.climate.rain.length === this.world.cells) { this.nature = e.data; this.onNature(); }
        if (this.natureStale) this.refreshNature(); else this.waiting?.();
      };
      this.natureWorker.onerror = () => { this.natureBusy = false; this.waiting = undefined; this.onError('Das Klima konnte nicht berechnet werden. Lade die Seite neu, deine Welt bleibt erhalten.'); };
    }
    this.natureStale = false;
    this.natureBusy = true;
    const w = this.world, { height, cause, causeT, crust, biome, ore } = w.f;
    this.natureWorker.postMessage({ cells: w.cells, seed: w.seed, f: { height, cause, causeT, crust, biome, ore }, sea: w.sea, params: w.climate } satisfies NatureInput);
  }

  private send(m: SimRequest) {
    if (!this.worker) {
      this.worker = new SimWorker();
      this.worker.onmessage = (e: MessageEvent<SimReply>) => { this.receive(e.data); this.worker?.postMessage({ cmd: 'seen' } satisfies SimRequest); };
      this.worker.onerror = () => this.fail('Die Berechnung ist abgebrochen. Lade die Seite neu, deine Welt bleibt erhalten.');
    }
    this.worker.postMessage(m);
  }
  private fail(message: string) {
    this.worker?.terminate();
    this.worker = undefined;
    // Eine Welt, die nicht fertig geworden ist, macht der vorigen wieder Platz
    const last = this.busy === 'entsteht' ? this.undoList.pop() : undefined;
    this.busy = 'nein';
    if (last) this.load(last);
    this.onError(message);
    if (this.world) this.onChange();
  }
  private receive(m: SimReply) {
    if (this.busy === 'nein') return;
    if (m.type === 'error') return this.fail(m.message);
    // Name und Meeresspiegel lassen sich ändern, während gerechnet wird
    if (this.busy === 'läuft') { m.world.name = this.world.name; m.world.sea = this.world.sea; m.world.climate = this.world.climate; m.world.charts = this.world.charts; m.world.notes = this.world.notes; m.world.named = this.world.named; m.world.calendar = this.world.calendar; m.world.moons = this.world.moons; m.world.self = this.world.self; }
    else { m.world.self = this.making; if (m.done && this.begin) { if (this.begin.climate) m.world.climate = { ...this.begin.climate }; m.world.sea = this.begin.sea ?? m.world.sea; } }
    this.adopt(m.world);
    this.progress = m.progress;
    if (m.done || m.world.t - (this.frames.at(-1)?.t ?? -FRAME_MYR) >= FRAME_MYR) this.frames = addFrame(this.frames, m.world);
    if (m.done) this.busy = 'nein';
    this.touched();
    this.onChange();
    if (m.done) this.onCommit();
  }

  /** Handbetrieb der Welt, die gerade entsteht */
  private making?: Power[];
  /** Klima und Meeresspiegel der entstehenden Welt. Sie gelten erst am Ende der Vorgeschichte. */
  private begin?: { climate?: ClimateParams; sea?: number };
  create(name: string, seed: string, cells: number, params: Params, self?: Power[], template?: Template, begin?: { climate?: ClimateParams; sea?: number }) {
    this.making = self; this.begin = begin;
    this.finish();
    // Eine halb entstandene Welt ist kein Stand, zu dem jemand zurück möchte
    if (this.world && this.busy !== 'entsteht') this.remember(this.checkpoint());
    if (this.busy !== 'nein') { this.worker?.terminate(); this.worker = undefined; }
    this.file++;
    this.frames = [];
    this.storyWorker?.terminate(); this.storyWorker = undefined;
    this.story = undefined; this.others = [];
    this.onStory();
    this.busy = 'entsteht';
    this.progress = 0;
    this.send({ cmd: 'create', name, seed, cells, params, template });
    if (this.world) this.onChange();
  }
  run(steps = RUN_STEPS, single = false) {
    if (this.busy !== 'nein') return;
    this.single = single;
    this.finish();
    this.remember(this.checkpoint());
    if (this.world.t < this.end) this.onFutureDropped();
    this.frames = addFrame(this.frames, this.world);
    this.story = undefined; this.others = [];
    this.onStory();
    this.busy = 'läuft';
    this.send({ cmd: 'drift', world: this.world, steps, pace: single ? 1 : this.speeds.drift / STEP_MYR });
    this.onChange();
  }
  stop() { if (this.busy === 'erzählt') this.storyWorker?.postMessage({ cmd: 'stop' } satisfies StoryRequest); else if (this.busy !== 'nein') this.send({ cmd: 'stop' }); }

  /* ---------- Handbetrieb ---------- */

  /** Gerade wird nur ein einzelner Schritt gerechnet, gleich steht die Zeit wieder */
  single = false;
  /** Schaltet den Handbetrieb ein (die Zeit wartet auf den Knopf) oder aus. Gehört wie der Name nicht zu Rückgängig. */
  setByHand(on: boolean) {
    if (this.busy !== 'nein') return;
    this.finish();
    this.world.self = on ? everything() : undefined;
    this.onChange(); this.onCommit();
  }
  /** Ein Schritt der Erde */
  leap() { this.run(this.speeds.leap / STEP_MYR, true); }
  /** Lässt die Völker genau so viele Jahre erleben. Weite Schritte kommen in höchstens fünf Bildern an. */
  tellYears(n: number) { const y = this.age?.year; if (y !== undefined) { this.tellStory(undefined, y + n, Math.ceil(n / 5)); this.single = this.busy === 'erzählt'; } }

  /* ---------- Bearbeiten ---------- */

  beginEdit() { if (!this.pending && this.busy === 'nein') this.pending = this.checkpoint(); }
  dab(brush: Brush, d: Vec3, radiusKm: number, amount: number, value: number) {
    dab(this.sphere, this.world, brush, d, radiusKm, amount, value);
    // Gemaltes sofort zeigen, der Rest der Natur zieht nach dem Strich nach
    const L = this.nature?.land, f = this.world.f;
    if (L && brush === 'biome') f.biome.forEach((b, c) => { if (b && f.height[c] > this.world.sea) L.biome[c] = b; });
    if (L && brush === 'ore') f.ore.forEach((o, c) => { if (o) L.ore[c] = o === Ore.Keins ? 0 : o; });
    this.touched();
  }
  setMotion(plate: number, w: Vec3) {
    const p = this.world.plates.find((q) => q.id === plate);
    if (p) p.w = w;
  }
  /** Setzt eine neue Platte ein und liefert ihre Nummer oder -1. */
  placePlate(d: Vec3, radiusKm: number, fill: PlateFill): number { return this.replate((w) => placePlate(this.sphere, w, d, radiusKm, fill)) ?? -1; }
  /** Beginnt eine neue Platte, deren Form gleich gemalt wird. Gehört zum selben Schritt wie der Pinselstrich. */
  startPlate(d: Vec3): number {
    if (this.busy !== 'nein') return -1;
    this.beginEdit();
    const id = addPlate(this.sphere, this.world, d);
    if (id < 0) this.cancelEdit();
    return id;
  }
  dissolvePlate(id: number): boolean { return this.replate((w) => dissolvePlate(this.sphere, w, id)) ?? false; }
  private replate<T extends number | boolean>(job: (w: World) => T): T | undefined {
    if (this.busy !== 'nein') return undefined;
    this.finish();
    this.beginEdit();
    const r = job(this.world);
    if (r === -1 || r === false) this.cancelEdit(); else { this.touched(); this.endEdit(); }
    return r;
  }
  /** Der Name gilt zu jeder Zeit, deshalb bleiben spätere Stände erhalten. */
  renamePlate(id: number, name: string) {
    const old = this.world.plates.find((p) => p.id === id)?.name;
    if (this.busy !== 'nein' || !name || !old || name === old) return;
    this.finish();
    this.remember(this.checkpoint());
    const named = <T extends { plates: World['plates'] }>(x: T): T => ({ ...x, plates: x.plates.map((p) => (p.id === id ? { ...p, name } : p)) });
    this.world = named(this.world);
    this.frames = this.frames.map(named);
    this.onChange(); this.onCommit();
  }
  setSea(m: number) { this.world.sea = m; this.touched(); }
  setClimate(c: Partial<ClimateParams>) { this.world.climate = { ...this.world.climate, ...c }; this.refreshNature(); }
  endEdit() {
    if (!this.pending) return;
    const dropped = this.world.t < this.end;
    settlePlates(this.world);
    this.world = keepPainted(this.world, restoreSnapshot(this.world, this.pending.now).f.height);
    this.remember(this.pending);
    this.pending = undefined;
    this.frames = addFrame(this.frames, this.world);
    this.refreshNature();
    if (dropped) this.onFutureDropped();
    this.onChange();
    this.onCommit();
  }
  cancelEdit() {
    if (!this.pending) return;
    const p = this.pending;
    this.pending = undefined;
    this.load(p);
  }
  /** Gemerkte Diagramme gehören zur Datei, aber nicht zu Rückgängig */
  keepCharts(list: KeptChart[]) { this.world.charts = list; this.onCommit(); }
  editCalendar(calendar?: Calendar) {
    if (this.busy !== 'nein') return;
    this.finish();
    this.remember(this.checkpoint());
    this.world = { ...this.world, calendar };
    this.onChange(); this.onStory();
    this.onCommit();
  }
  /** Andere Monde heben das Meer anders, damit ändern sich auch die Wattküsten */
  editMoons(moons?: Moon[]) {
    if (this.busy !== 'nein') return;
    this.finish();
    this.remember(this.checkpoint());
    this.world = { ...this.world, moons };
    this.onFields(); this.onChange();
    this.onCommit();
  }
  editNotes(job: (list: Note[]) => Note[]) {
    if (this.busy !== 'nein') return;
    this.finish();
    this.remember(this.checkpoint());
    this.world = { ...this.world, notes: job(this.world.notes) };
    this.onChange();
    this.onCommit();
  }
  /** Gibt einem Fluss, Gebirge oder Meer einen eigenen Namen und eine Notiz. Ein leerer Name holt den der Völker zurück. */
  namePlace(p: Place, name: string, old?: Named, text = old?.text ?? '') {
    if (this.busy !== 'nein') return;
    this.finish();
    this.remember(this.checkpoint());
    const rest = (this.world.named ?? []).filter((x) => x !== old);
    this.world = { ...this.world, named: name || text ? [...rest, { kind: p.kind, at: this.sphere.at(p.cell).map((v) => +v.toFixed(6)) as Vec3, name, ...(text ? { text } : {}) }] : rest };
    this.onChange(); this.onStory();
    this.onCommit();
  }
  rename(name: string) {
    if (!this.world || !name || name === this.world.name) return;
    this.world.name = name;
    this.onChange();
    this.onCommit();
  }

  private load(c: Checkpoint) {
    // Name und gemerkte Diagramme gehören nicht zu Rückgängig, solange es dieselbe Welt ist
    const { name, charts, self } = c.file === this.file ? this.world : c.base;
    this.file = c.file;
    this.adopt({ ...restoreSnapshot(c.base, c.now), name, charts, self });
    this.frames = c.frames;
    this.story = c.story;
    this.others = c.others;
    this.touched();
    this.onStory();
    this.onChange();
  }
  undo() { this.swap(this.undoList, this.redoList); }
  redo() { this.swap(this.redoList, this.undoList); }
  private swap(from: Checkpoint[], to: Checkpoint[]) {
    if (this.busy !== 'nein') return;
    this.finish();
    const c = from.pop();
    if (!c) return;
    to.push(this.checkpoint());
    this.load(c);
    this.onCommit();
  }

  /* ---------- Zeitleiste ---------- */

  /** Springt zum Stand, der `t` am nächsten liegt. */
  seek(t: number) {
    if (this.busy !== 'nein' || !this.frames.length) return;
    this.finish();
    const f = this.frames.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    if (f.t === this.world.t) return;
    this.adopt(restoreSnapshot(this.world, f));
    this.touched();
    this.onChange();
  }

  /* ---------- Geschichte der Völker ---------- */

  /** Die Geschichte gehört zu einem Weltalter. Beim Zurückspulen der Erde ist sie verborgen. */
  get age(): Age | undefined { return this.story?.t === this.world?.t ? this.story?.now : undefined; }
  private groundOf?: { nature: Nature; ground: Ground };
  get ground(): Ground | undefined {
    if (!this.nature) return undefined;
    if (this.groundOf?.nature !== this.nature) this.groundOf = { nature: this.nature, ground: buildGround(this.sphere, this.world, this.nature) };
    return this.groundOf.ground;
  }
  private storyWorker?: Worker;
  private waiting?: () => void;
  /** Vor dem Ausgangspunkt läuft die Zeit genau bis dorthin. */
  private goal(start?: Start) {
    if (start) return start.origin ?? (this.world.self ? 1 : 5000);
    const y = this.story?.now.year ?? 0, o = this.story?.origin ?? 0;
    return o > y ? o : y + 5000;
  }
  /** Macht das gezeigte Jahr zum festen Ausgangspunkt. */
  setOrigin() {
    this.finish();
    if (this.busy !== 'nein' || !this.age || !this.story) return;
    this.remember(this.checkpoint());
    this.story = { ...this.story, origin: this.age.year };
    this.onStory(); this.onChange(); this.onCommit();
  }
  /** Beginnt eine neue Geschichte oder erzählt die vorhandene weiter. */
  tellStory(start?: Start, until = this.goal(start), pace = this.speeds.years) {
    if (this.busy !== 'nein' || !this.nature) return;
    this.finish();
    this.single = false;
    // Das Gelände hat sich eben erst geändert: warten, bis Klima und Flüsse dazu passen
    if (this.natureBusy) { this.waiting = () => this.tellStory(start, until, pace); return; }
    this.remember(this.checkpoint());
    const old = start ? undefined : this.age && this.story;
    if (old) {
      const s = rewind(old, STEP);
      if (s !== old) this.onFutureDropped();
      this.story = { ...s, log: s.log.slice(), dead: s.dead?.slice(), series: Object.fromEntries(Object.entries(s.series).map(([k, v]) => [k, { from: v.from, v: v.v.slice() }])), frames: addAge(s.frames, structuredClone(s.now), s.origin) };
    } else { this.story = undefined; this.others = []; }
    this.busy = 'erzählt';
    this.storyWorker ??= new StoryWorker();
    const W = this.storyWorker, w = this.world;
    W.onerror = () => this.storyFailed('Die Geschichte ist abgebrochen. Deine Welt bleibt erhalten.');
    W.onmessage = (e: MessageEvent<StoryReply>) => {
      const m = e.data;
      W.postMessage({ cmd: 'seen' } satisfies StoryRequest);
      if (this.busy !== 'erzählt') return;
      if (m.type === 'error') { this.storyFailed(m.message); return; }
      const s = (this.story ??= { ...(start?.origin ? { origin: start.origin } : {}), t: w.t, now: m.now, log: [], series: {}, frames: [structuredClone(m.now)] });
      s.now = m.now;
      s.log.push(...m.log);
      (s.dead ??= []).push(...m.dead);
      for (const [at, row] of m.rows) for (const [k, v] of Object.entries(row)) {
        const line = (s.series[k] ??= { from: at, v: [] });
        while (line.from + line.v.length < at) line.v.push(0);
        line.v[at - line.from] = v >= 1000 ? Math.round(v) : +v.toPrecision(3);
      }
      const last = s.frames.at(-1)?.year ?? 0;
      if (m.done || m.now.year - last >= 10) s.frames = addAge(s.frames, m.now, s.origin);
      if (m.done) this.busy = 'nein';
      this.onStory();
      this.onChange();
      if (m.done) this.onCommit();
      if (m.done && until === s.origin && m.now.year === until) this.onOrigin(until);
    };
    // Die Vorgeschichte bis zum Ausgangspunkt läuft zügig durch
    const early = (start?.origin ?? this.story?.origin ?? 0) > (this.story?.now.year ?? 0), { height, cause } = w.f;
    W.postMessage({ cmd: 'run', cells: w.cells, seed: w.seed, sea: w.sea, f: { height, cause } as never, nature: { land: this.nature.land, rivers: this.nature.rivers, fish: this.nature.fish }, now: this.story?.now, start, until, pace: early ? Math.max(25, pace) : pace, self: start?.origin ? undefined : w.self } satisfies StoryRequest);
    this.onChange();
  }
  /** Gilt sofort, auch während die Zeit läuft. Ein Schritt von Hand, der schon rechnet, bleibt, wie er ist. */
  setSpeed(key: keyof Speeds, n: number) {
    this.speeds = { ...this.speeds, [key]: n };
    if (!this.single && key === 'years' && this.busy === 'erzählt') this.storyWorker?.postMessage({ cmd: 'pace', pace: n } satisfies StoryRequest);
    if (!this.single && key === 'drift' && this.busy === 'läuft') this.send({ cmd: 'pace', pace: n / STEP_MYR });
    this.onChange();
  }
  private storyFailed(message: string) {
    this.storyWorker?.terminate(); this.storyWorker = undefined;
    this.busy = 'nein';
    this.onError(message); this.onChange();
  }
  seekYear(y: number) {
    this.finish();
    const s = this.story;
    if (this.busy !== 'nein' || !s?.frames.length) return;
    const f = s.frames.reduce((a, b) => (Math.abs(b.year - y) < Math.abs(a.year - y) ? b : a));
    if (f.year === s.now.year) return;
    this.story = { ...s, now: f };
    this.onStory(); this.onChange();
  }
  /* ---------- Was wäre wenn: mehrere Verläufe ---------- */

  /** Teilt die Geschichte im gezeigten Jahr. Der bisherige Verlauf bleibt ganz erhalten, gezeigt wird der neue. */
  fork(name: string, newLuck: boolean) {
    this.finish();
    const old = this.story;
    if (this.busy !== 'nein' || !this.age || !old || this.others.length >= MAX_OTHERS) return;
    this.remember(this.checkpoint());
    const last = old.frames.at(-1), cut = rewind(old, STEP), now = structuredClone(old.now);
    if (newLuck) now.dice = hashStr(`${old.now.dice}:${name}`) | 0;
    this.others = [...this.others, { ...old, name: old.name ?? 'Erster Verlauf', now: last && last.year > old.now.year ? last : old.now }];
    this.story = { ...cut, name, split: now.year, now, log: cut.log.slice(), dead: cut.dead?.slice(), frames: addAge(cut.frames, now, cut.origin) };
    this.onStory(); this.onChange(); this.onCommit();
  }
  /** Zeigt einen anderen Verlauf, der bisherige tritt an seine Stelle. */
  showBranch(i: number) {
    this.finish();
    const to = this.others[i];
    if (this.busy !== 'nein' || !to || !this.story) return;
    this.remember(this.checkpoint());
    this.others = this.others.map((x, k) => (k === i ? this.story! : x));
    this.story = to;
    this.onStory(); this.onChange(); this.onCommit();
  }
  dropBranch(i: number) {
    if (this.busy !== 'nein') return;
    this.finish();
    this.remember(this.checkpoint());
    this.others = this.others.filter((_, k) => k !== i);
    this.onChange(); this.onCommit();
  }
  /** `i` ist der Platz in `others`, -1 der gezeigte Verlauf */
  nameBranch(i: number, name: string) {
    if (this.busy !== 'nein' || !this.story) return;
    if (i < 0) this.story = { ...this.story, name }; else this.others = this.others.map((x, k) => (k === i ? { ...x, name } : x));
    this.onChange(); this.onCommit();
  }
  private strokeOf?: Checkpoint;
  /** Ein Eingriff von Hand. `stroke` hält mehrere zusammen, bis `endStory` kommt. */
  editStory(job: (A: Age, G: Ground) => Happening[] | void, stroke = false) {
    const G = this.ground;
    if (this.busy !== 'nein' || !this.age || !G || !this.story) return;
    if (!this.strokeOf) {
      this.strokeOf = this.checkpoint();
      const s = rewind(this.story, STEP);
      if (s !== this.story) this.onFutureDropped();
      this.story = { ...s, now: structuredClone(s.now), log: s.log.slice(), dead: s.dead?.slice() };
      ensure(this.story.now);
    }
    this.story.log.push(...(job(this.story.now, G) ?? []));
    if (stroke) { this.onStory(); return; }
    this.endStory();
  }
  /** Das Ergebnis des letzten Wurfs ist gelesen. Das ist keine Änderung für Rückgängig, deshalb verschwindet es auch aus dem gemerkten Stand. */
  readResult() { const P = this.age?.play; if (P?.last && !P.over) { P.last = undefined; this.onChange(); this.onCommit(); } }
  cancelStory() {
    const c = this.strokeOf;
    if (!c) return;
    this.strokeOf = undefined;
    this.story = c.story;
    this.onStory(); this.onChange();
  }
  endStory() {
    if (!this.strokeOf || !this.story || !this.ground) return;
    const now = this.story.now;
    if (now.dirty) { this.story.log.push(...settleEdit(now, this.ground, this.world.self)); now.dirty = true; }
    // Auch ein Aufstand oder ein Handel gibt Städte an ein anderes Reich, dann gehören sie nicht mehr zur alten Provinz
    tidyProvinces(now);
    // Stirbt die gespielte Person von Hand oder verliert sie ihren Thron, geht das Spiel gleich mit den Erben weiter
    if (now.play) { const T = new Teller(now); tidy(now, this.ground, T); this.story.log.push(...T.log); }
    (this.story.dead ??= []).push(...bury(now));
    this.story.frames = addAge(this.story.frames, now, this.story.origin);
    this.remember(this.strokeOf);
    this.strokeOf = undefined;
    this.onStory(); this.onChange(); this.onCommit();
  }

  /* ---------- Datei ---------- */

  /** Eine Welt, die noch entsteht, wird nicht gemerkt */
  get whole() { return !!this.world && this.busy !== 'entsteht'; }
  encode() { return encodeFile(this.world, this.frames, this.story, this.others); }
  async open(bytes: Uint8Array) {
    const { world, frames, story, others } = await decodeFile(bytes);
    if (this.busy !== 'nein') throw new Error('Halte zuerst die Zeit an.');
    this.finish();
    if (this.world) this.remember(this.checkpoint());
    this.file++;
    this.adopt(world);
    this.frames = frames.length ? frames : addFrame([], world);
    // Welten aus der Zeit vor den Dynastien bekommen Personen zu ihren Herrschern
    for (const x of [story, ...others]) if (x) ensure(x.now);
    this.story = story;
    this.others = others;
    this.touched();
    this.onStory();
    this.onChange();
    this.onCommit();
  }
}
