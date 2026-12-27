import { dab, type Brush } from '../core/edit';
import { addFrame, decodeFile, encodeFile, restoreSnapshot, takeSnapshot, type Snapshot } from '../core/pack';
import type { SimReply, SimRequest } from '../core/sim.worker';
import SimWorker from '../core/sim.worker?worker&inline';
import { buildSphere, type Sphere } from '../core/sphere';
import type { Vec3 } from '../core/vec';
import type { GeoEvent, Params, World } from '../core/world';

const MAX_UNDO = 25;
/** So lange läuft die Zeit höchstens am Stück weiter (2 Milliarden Jahre). */
const RUN_STEPS = 400;
/** Abstand der Stände auf der Zeitleiste in Millionen Jahren */
const FRAME_MYR = 10;

/** Ein Punkt für Rückgängig. Die Stände der Zeitleiste werden nie verändert und deshalb gemeinsam benutzt. */
interface Checkpoint {
  base: World;
  now: Snapshot;
  frames: Snapshot[];
}

export type Busy = 'nein' | 'entsteht' | 'läuft';

/** Die offene Welt samt Zeitleiste und Rückgängig. Kennt keine Oberfläche. */
export class Session {
  sphere!: Sphere;
  world!: World;
  frames: Snapshot[] = [];
  busy: Busy = 'nein';
  progress = 0;
  /** Zellwerte haben sich geändert: neu zeichnen */
  onFields = () => {};
  /** Irgendetwas hat sich geändert: Anzeigen auffrischen */
  onChange = () => {};
  /** Ein Bearbeitungsschritt ist abgeschlossen: merken */
  onCommit = () => {};
  onError = (_message: string) => {};
  /** Eine Änderung in der Vergangenheit hat die spätere Zeit ersetzt */
  onFutureDropped = () => {};

  private worker?: Worker;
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
  private adopt(w: World) { this.sphere = this.sphereFor(w.cells); this.world = w; }
  private checkpoint(): Checkpoint { return { base: this.world, now: takeSnapshot(this.world), frames: this.frames }; }
  private remember(c: Checkpoint) {
    this.undoList.push(c);
    if (this.undoList.length > MAX_UNDO) this.undoList.shift();
    this.redoList = [];
  }

  /* ---------- Rechnen im Hintergrund ---------- */

  private send(m: SimRequest) {
    if (!this.worker) {
      this.worker = new SimWorker();
      this.worker.onmessage = (e: MessageEvent<SimReply>) => this.receive(e.data);
      this.worker.onerror = () => this.fail('Die Berechnung ist abgebrochen. Lade die Seite neu, deine Welt bleibt erhalten.');
    }
    this.worker.postMessage(m);
  }
  private fail(message: string) {
    this.worker?.terminate();
    this.worker = undefined;
    this.busy = 'nein';
    this.onError(message);
    this.onChange();
  }
  private receive(m: SimReply) {
    if (this.busy === 'nein') return;
    if (m.type === 'error') return this.fail(m.message);
    // Name und Meeresspiegel lassen sich ändern, während gerechnet wird
    if (this.busy === 'läuft') { m.world.name = this.world.name; m.world.sea = this.world.sea; }
    this.adopt(m.world);
    this.progress = m.progress;
    if (m.done || m.world.t % FRAME_MYR === 0) this.frames = addFrame(this.frames, m.world);
    if (m.done) this.busy = 'nein';
    this.onFields();
    this.onChange();
    if (m.done) this.onCommit();
  }

  create(name: string, seed: string, cells: number, params: Params) {
    if (this.world) this.remember(this.checkpoint());
    if (this.busy !== 'nein') { this.worker?.terminate(); this.worker = undefined; }
    this.frames = [];
    this.busy = 'entsteht';
    this.progress = 0;
    this.send({ cmd: 'create', name, seed, cells, params });
    if (this.world) this.onChange();
  }
  run() {
    if (this.busy !== 'nein') return;
    this.remember(this.checkpoint());
    if (this.world.t < this.end) this.onFutureDropped();
    this.frames = addFrame(this.frames, this.world);
    this.busy = 'läuft';
    this.send({ cmd: 'drift', world: this.world, steps: RUN_STEPS });
    this.onChange();
  }
  stop() { if (this.busy !== 'nein') this.send({ cmd: 'stop' }); }

  /* ---------- Bearbeiten ---------- */

  beginEdit() { if (!this.pending && this.busy === 'nein') this.pending = this.checkpoint(); }
  dab(brush: Brush, d: Vec3, radiusKm: number, amount: number, plate: number) {
    dab(this.sphere, this.world, brush, d, radiusKm, amount, plate);
    this.onFields();
  }
  setMotion(plate: number, w: Vec3) {
    const p = this.world.plates.find((q) => q.id === plate);
    if (p) p.w = w;
  }
  setSea(m: number) { this.world.sea = m; this.onFields(); }
  endEdit() {
    if (!this.pending) return;
    const dropped = this.world.t < this.end;
    this.remember(this.pending);
    this.pending = undefined;
    this.frames = addFrame(this.frames, this.world);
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
  rename(name: string) {
    if (!name || name === this.world.name) return;
    this.world.name = name;
    this.onChange();
    this.onCommit();
  }

  private load(c: Checkpoint) {
    this.adopt(restoreSnapshot(c.base, c.now));
    this.frames = c.frames;
    this.onFields();
    this.onChange();
  }
  undo() { this.swap(this.undoList, this.redoList); }
  redo() { this.swap(this.redoList, this.undoList); }
  private swap(from: Checkpoint[], to: Checkpoint[]) {
    if (this.busy !== 'nein' || this.pending) return;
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
    const f = this.frames.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
    if (f.t === this.world.t) return;
    this.adopt(restoreSnapshot(this.world, f));
    this.onFields();
    this.onChange();
  }

  /* ---------- Datei ---------- */

  encode() { return encodeFile(this.world, this.frames); }
  async open(bytes: Uint8Array) {
    const { world, frames } = await decodeFile(bytes);
    if (this.world) this.remember(this.checkpoint());
    this.adopt(world);
    this.frames = frames.length ? frames : addFrame([], world);
    this.onFields();
    this.onChange();
    this.onCommit();
  }
}
