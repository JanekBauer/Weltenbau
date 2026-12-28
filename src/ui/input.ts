/** Übersetzt Maus, Touchpad, Finger und Stift in dieselben wenigen Handlungen. */

export type WheelMode = 'auto' | 'maus' | 'touchpad';

export interface Actions {
  /** Beginnt einen Strich oder greift einen Pfeil. false heißt: Hier wird geschoben. */
  strokeStart(x: number, y: number, pressure: number): boolean;
  strokeMove(x: number, y: number, pressure: number): void;
  strokeEnd(cancelled: boolean): void;
  pan(dx: number, dy: number): void;
  zoom(x: number, y: number, factor: number): void;
  /** Rechte Maustaste gezogen oder zwei Finger gedreht, im Bogenmaß. false heißt: Hier wird nicht gedreht, die rechte Taste schiebt. */
  turn?(angle: number, tilt: number): boolean;
  /** Kurzes Tippen oder Klicken */
  tap(x: number, y: number, touch: boolean): void;
  /** Zweites Tippen kurz danach an derselben Stelle. false heißt: Es zählt als gewöhnlicher Tipp. */
  twice?(x: number, y: number): boolean;
  /** true heißt: Es ist noch ein Menü offen, dieses Tippen schließt es nur. */
  busy?(): boolean;
  /** Rechtsklick oder langes Drücken */
  info(x: number, y: number): void;
  hover(x: number, y: number, over: boolean): void;
  undo(): void;
  redo(): void;
}

interface Finger { x: number; y: number; x0: number; y0: number; type: string; }

const TAP_MOVE = 12, TAP_MS = 350, MANY_MS = 450, HOLD_MS = 520, TWICE_MS = 330, TWICE_MOVE = 32;

export class Input {
  wheel: WheelMode = 'auto';
  /** Ein Stift wurde benutzt: Finger malen dann nicht mehr, sie schieben nur noch. */
  penSeen = false;
  private fingers = new Map<number, Finger>();
  private job: 'nichts' | 'offen' | 'strich' | 'schieben' | 'zwei' | 'fertig' = 'nichts';
  private lead = -1;
  private started = 0;
  private maxFingers = 0;
  private moved = false;
  private mute = false;
  private right = false;
  private lastTap = { t: -1e9, x: 0, y: 0 };
  private hold = 0;
  private space = false;
  private pinch = { x: 0, y: 0, d: 1, a: 0 };
  private lastWheel = { t: 0, pad: false };

  constructor(private el: HTMLElement, private act: Actions) {
    el.addEventListener('pointerdown', (e) => this.down(e));
    el.addEventListener('pointermove', (e) => this.move(e));
    el.addEventListener('pointerup', (e) => this.up(e, false));
    el.addEventListener('pointercancel', (e) => this.up(e, true));
    el.addEventListener('pointerleave', (e) => { if (!this.fingers.size) act.hover(e.offsetX, e.offsetY, false); });
    // Ohne das schickt der Browser nach dem Tippen noch einen Klick hinterher. Der träfe das Blatt, das sich gerade geöffnet hat.
    el.addEventListener('touchend', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    // Safari meldet Zoomgesten auf dem Touchpad als eigene Ereignisse
    let g = 1;
    const box = (e: Event) => { const r = el.getBoundingClientRect(), m = e as MouseEvent; return [m.clientX - r.left, m.clientY - r.top] as const; };
    el.addEventListener('gesturestart', (e) => { e.preventDefault(); g = 1; });
    el.addEventListener('gesturechange', (e) => {
      e.preventDefault();
      if (this.fingers.size) return; // auf dem iPad übernehmen das die Zeigerereignisse
      const s = (e as Event & { scale: number }).scale;
      act.zoom(...box(e), s / g);
      g = s;
    });
    window.addEventListener('keydown', (e) => { if (e.code === 'Space' && !isField(e.target)) { this.space = true; if (e.target === document.body) e.preventDefault(); } });
    window.addEventListener('keyup', (e) => { if (e.code === 'Space') this.space = false; });
    window.addEventListener('blur', () => { this.space = false; });
  }

  private down(e: PointerEvent) {
    const { offsetX: x, offsetY: y } = e, first = this.fingers.size === 0;
    if (e.pointerType === 'pen') {
      // Aufgelegter Handballen: Der Stift gewinnt, was die Finger gerade tun, wird abgebrochen.
      if (!this.penSeen) this.penSeen = true;
      if (!first) { this.abort(); this.fingers.clear(); }
    } else if (e.pointerType === 'touch' && this.fingers.get(this.lead)?.type === 'pen') return;
    // Wer noch in einem Feld tippt, beendet das hier. Sonst ginge der Text beim Wechsel der Seite verloren.
    const field = document.activeElement;
    if (field instanceof HTMLElement && field.matches('input, select, textarea')) field.blur();
    try { this.el.setPointerCapture(e.pointerId); } catch { /* Zeiger ist schon wieder weg */ }
    this.fingers.set(e.pointerId, { x, y, x0: x, y0: y, type: e.pointerType });
    if (this.fingers.size === 1) {
      this.lead = e.pointerId;
      this.started = e.timeStamp;
      this.moved = false;
      this.maxFingers = 1;
      this.right = e.pointerType === 'mouse' && e.button === 2;
      this.mute = !!this.act.busy?.();
      if (this.mute) { this.job = 'offen'; clearTimeout(this.hold); return; }
      if (e.pointerType === 'mouse' && e.button === 2) { this.job = 'schieben'; return; }
      if (e.button === 1 || this.space) { this.job = 'schieben'; this.moved = true; e.preventDefault(); return; }
      const paints = !(e.pointerType === 'touch' && this.penSeen);
      if (paints && this.act.strokeStart(x, y, pressure(e))) this.job = 'strich';
      else this.job = 'offen';
      clearTimeout(this.hold);
      if (e.pointerType !== 'mouse' && this.job === 'offen') this.hold = window.setTimeout(() => {
        if (this.job !== 'offen' || this.moved) return;
        this.job = 'fertig';
        navigator.vibrate?.(12);
        this.act.info(x, y);
      }, HOLD_MS);
      return;
    }
    this.maxFingers = Math.max(this.maxFingers, this.fingers.size);
    clearTimeout(this.hold);
    if (this.fingers.size === 2) {
      // Zweiter Finger: Ein gerade begonnener Strich war keiner.
      if (this.job === 'strich') this.act.strokeEnd(e.timeStamp - this.started < (this.moved ? 250 : 600));
      this.job = 'zwei';
      this.pinch = this.span();
    }
    // Mehrere Finger landen selten gleichzeitig. Der Tipp zählt deshalb ab dem letzten, der zügig dazukam.
    if (e.timeStamp - this.started < TAP_MS) this.started = e.timeStamp;
  }

  private move(e: PointerEvent) {
    const f = this.fingers.get(e.pointerId);
    if (e.pointerType !== 'touch') this.act.hover(e.offsetX, e.offsetY, true);
    if (!f) return;
    const dx = e.offsetX - f.x, dy = e.offsetY - f.y;
    if (this.job === 'strich' && e.pointerId === this.lead) {
      const all = e.getCoalescedEvents?.() ?? [], r = this.el.getBoundingClientRect();
      for (const c of all.length ? all : [e]) this.act.strokeMove(c.clientX - r.left, c.clientY - r.top, pressure(c));
    }
    f.x = e.offsetX; f.y = e.offsetY;
    if (Math.hypot(f.x - f.x0, f.y - f.y0) > (f.type === 'mouse' ? 4 : TAP_MOVE)) {
      if (!this.moved && (this.job === 'offen' || this.job === 'schieben')) {
        this.moved = true;
        clearTimeout(this.hold);
        this.job = 'schieben';
        this.slide(f.x - f.x0, f.y - f.y0);
        return;
      }
      this.moved = true;
    }
    if (this.job === 'schieben' && this.moved) this.slide(dx, dy);
    else if (this.job === 'zwei') {
      const now = this.span(), old = this.pinch;
      this.pinch = now;
      if (!this.moved) return;
      this.act.pan(now.x - old.x, now.y - old.y);
      this.act.zoom(now.x, now.y, now.d / old.d);
      this.act.turn?.(Math.atan2(Math.sin(old.a - now.a), Math.cos(old.a - now.a)), 0);
    }
  }

  private slide(dx: number, dy: number) { if (!this.right || !this.act.turn?.(dx * 0.008, dy * 0.006)) this.act.pan(dx, dy); }

  private up(e: PointerEvent, cancelled: boolean) {
    const f = this.fingers.get(e.pointerId);
    if (!f) return;
    this.fingers.delete(e.pointerId);
    clearTimeout(this.hold);
    const many = this.job === 'zwei' && e.timeStamp - this.started < MANY_MS && !this.moved && !cancelled;
    if (this.job === 'strich' && e.pointerId === this.lead) {
      this.act.strokeEnd(cancelled); this.job = 'fertig';
      // Auch der Griff an einem Viertel oder Pfeil kann der zweite Tipp eines Doppeltipps sein
      if (!this.moved && !cancelled && this.again(e.timeStamp, f)) this.act.twice?.(f.x, f.y);
    }
    else if (this.job === 'zwei') {
      if (this.fingers.size >= 2) this.pinch = this.span();
      else if (this.fingers.size === 1 && this.moved) this.job = 'schieben';
    } else if (!this.fingers.size && !this.moved && !cancelled && !this.mute) {
      if (e.button === 2) this.act.info(f.x, f.y);
      else if (this.job === 'offen') {
        if (!this.again(e.timeStamp, f) || !this.act.twice?.(f.x, f.y)) this.act.tap(f.x, f.y, f.type === 'touch');
      }
    }
    if (this.fingers.size) return;
    if (many) (this.maxFingers === 2 ? this.act.undo : this.act.redo).call(this.act);
    this.job = 'nichts';
  }

  /** Folgt dieses Tippen kurz auf ein anderes an derselben Stelle? */
  private again(t: number, f: Finger): boolean {
    const l = this.lastTap, twice = t - l.t < TWICE_MS && Math.hypot(f.x - l.x, f.y - l.y) < TWICE_MOVE;
    this.lastTap = { t: twice ? -1e9 : t, x: f.x, y: f.y };
    return twice;
  }
  private abort() {
    clearTimeout(this.hold);
    if (this.job === 'strich') this.act.strokeEnd(true);
    this.job = 'nichts';
  }
  private span() {
    const [a, b] = [...this.fingers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), a: Math.atan2(b.y - a.y, b.x - a.x) };
  }

  private onWheel(e: WheelEvent) {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1, dx = e.deltaX * unit, dy = e.deltaY * unit;
    // Zoomgesten auf dem Touchpad kommen in allen Browsern als Mausrad mit gedrückter Strg-Taste an.
    if (e.ctrlKey || e.metaKey) { this.act.zoom(e.offsetX, e.offsetY, Math.exp(-dy * (Math.abs(dy) < 40 ? 0.012 : 0.002))); return; }
    if (this.wheel === 'touchpad' || (this.wheel === 'auto' && this.looksLikePad(e, dx, dy))) this.act.pan(-dx, -dy);
    else this.act.zoom(e.offsetX, e.offsetY, Math.exp(-(e.shiftKey && !dy ? dx : dy) * 0.0018));
  }
  /** Ein Mausrad springt in großen Schritten nur senkrecht, ein Touchpad gleitet in kleinen und auch schräg. */
  private looksLikePad(e: WheelEvent, dx: number, dy: number): boolean {
    const w = this.lastWheel;
    if (e.timeStamp - w.t > 400) w.pad = e.deltaMode === 0 && (dx !== 0 || Math.abs(dy) < 50) && !e.shiftKey;
    else if (dx !== 0 && dy !== 0) w.pad = true;
    w.t = e.timeStamp;
    return w.pad;
  }
}

const isField = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input, textarea, select, button, dialog');
/** Stiftdruck von 0 bis 1; Maus und Finger drücken immer gleich stark. */
const pressure = (e: PointerEvent) => (e.pointerType === 'pen' && e.pressure > 0 ? 0.25 + e.pressure * 1.5 : 1);
