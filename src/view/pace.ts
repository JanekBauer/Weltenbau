/**
 * Entscheidet während einer Bewegung, wie fein gezeichnet wird. Gemessen wird der Abstand zwischen zwei Bildern.
 * Die gefundene Feinheit bleibt für die nächste Bewegung erhalten, sonst ruckelte jede am Anfang neu.
 */
export class Pace {
  /** Anteil der vollen Auflösung während einer Bewegung */
  quality = 1;
  /** Ab diesem Bildabstand in Millisekunden gilt eine Bewegung als ruckelig */
  private limit = 28;
  private gaps: number[] = [];
  /** Feinheit und Abstand, bevor es gröber wurde: Bringt gröberes Zeichnen nichts, geht es dorthin zurück */
  private before?: { quality: number; gap: number; steps: number };
  private calm = 0;
  private patience = 60;

  /** Abstand zum vorigen Bild, nur für Bilder, die unmittelbar aufeinander folgen */
  frame(gap: number) {
    this.gaps.push(gap);
    if (this.gaps.length < 5) return;
    const mid = [...this.gaps].sort((a, b) => a - b)[2];
    this.gaps = [];
    if (mid <= this.limit) {
      this.before = undefined;
      this.calm = mid < this.limit * 0.7 ? this.calm + 5 : 0;
      // Lange flüssig: vorsichtig wieder feiner. Jeder Fehlversuch verdoppelt die Wartezeit.
      if (this.quality < 1 && this.calm >= this.patience) { this.calm = 0; this.patience *= 2; this.quality = Math.min(1, this.quality / 0.8); }
      return;
    }
    this.calm = 0;
    const was = (this.before ??= { quality: this.quality, gap: mid, steps: 0 });
    if (was.steps >= 3 && mid > was.gap * 0.9) {
      // Die Auflösung ist nicht schuld, etwa wenn ein Gerät im Stromsparmodus nur 30 Bilder zulässt
      this.quality = was.quality;
      this.limit = was.gap * 1.4;
      this.before = undefined;
      return;
    }
    was.steps++;
    this.quality = Math.max(0.35, this.quality * 0.8);
  }
  /** Eine Pause beginnt: Der nächste Abstand sagt nichts über das Tempo. */
  rest() { this.gaps = []; }
}
