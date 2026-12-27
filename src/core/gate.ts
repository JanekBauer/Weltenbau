/**
 * Hält Rechnung und Anzeige im Takt. Ohne das rechnet der Hintergrund auf Vorrat, und nach „Anhalten“ liefe
 * noch alles ab, was schon in der Warteschlange steht.
 */
export class Gate {
  private open = 0;
  private wake?: () => void;
  /** So viele Schritte dürfen höchstens unterwegs sein */
  constructor(private most = 2) {}
  /** Zu Beginn eines Laufs: Was vom vorigen noch unterwegs war, zählt nicht mehr. */
  reset() { this.open = 0; this.free(); }
  sent() { this.open++; }
  /** Die Anzeige hat einen Schritt übernommen. */
  seen() { this.open = Math.max(0, this.open - 1); this.free(); }
  /** Weckt eine wartende Rechnung, auch wenn die Anzeige noch nicht so weit ist, etwa beim Anhalten. */
  free() { const w = this.wake; this.wake = undefined; w?.(); }
  /** Wartet, bis wieder Platz ist oder jemand weckt. */
  async room() { if (this.open >= this.most) await new Promise<void>((ok) => { this.wake = ok; }); }
}
