/** Zeitalter der Erde: Wie Kontinente zusammenfinden und zerbrechen, abgelesen an den Ständen der Zeitleiste. Wird nie gespeichert. */
import type { Sphere } from './sphere';
import type { GeoEvent } from './world';

export type EonKind = 'urkontinent' | 'trennung' | 'vielfalt' | 'annaeherung';
/** Verteilung des Lands zu einem Zeitpunkt. `top`: Anteil der größten Landmasse am Land, `count`: Zahl der Kontinente, `high`: Anteil über 2.000 m */
export interface Spread { t: number; top: number; count: number; land: number; high: number }
export interface Eon { kind: EonKind; from: number; to: number; /** Das wievielte dieser Art, ab 1, und wie viele es davon gibt */ nth: number; of: number; start: Spread; end: Spread; /** Größter Anteil der größten Landmasse in dieser Zeit */ peak: number; /** Danach geht es wieder zurück, statt weiter */ back: boolean; events: GeoEvent[] }
/** Ab dieser Fläche in km² zählt eine Landmasse als Kontinent, Australien hat 7,7 Mio. */
const CONTINENT = 3e6;
/** Kürzere Abschnitte gehen in ihren Nachbarn auf, in Millionen Jahren */
const SHORT = 25;

export function spread(S: Sphere, height: Float32Array, sea: number, t: number): Spread {
  const { n, off, nb } = S, seen = new Uint8Array(n), stack = new Int32Array(n), one = 510.1e6 / n;
  let land = 0, high = 0, top = 0, count = 0;
  for (let c = 0; c < n; c++) {
    if (seen[c] || height[c] <= sea) continue;
    let size = 0, end = 1;
    stack[0] = c; seen[c] = 1;
    while (end) { const a = stack[--end]; size++; if (height[a] - sea > 2000) high++; for (let q = off[a]; q < off[a + 1]; q++) { const m = nb[q]; if (!seen[m] && height[m] > sea) { seen[m] = 1; stack[end++] = m; } } }
    land += size; top = Math.max(top, size);
    if (size * one >= CONTINENT) count++;
  }
  return { t, top: land ? top / land : 0, count, land: land / n, high: land ? high / land : 0 };
}

export function eons(list: Spread[], events: GeoEvent[]): Eon[] {
  if (list.length < 2) return [];
  const side = (s: Spread): EonKind | null => (s.top >= 0.7 ? 'urkontinent' : s.top < 0.5 ? 'vielfalt' : null);
  // Dazwischen zählt die Richtung: vom Urkontinent weg oder auf einen zu
  let last = list.map(side).find((k) => k) === 'urkontinent' ? 'vielfalt' : 'urkontinent';
  const runs: { kind: EonKind; from: number; i: number }[] = [], end = list[list.length - 1].t;
  const push = (kind: EonKind, from: number, i: number) => { if (runs[runs.length - 1]?.kind !== kind) runs.push({ kind, from, i }); };
  list.forEach((s, i) => { const k = side(s); if (k) last = k; push(k ?? (last === 'urkontinent' ? 'trennung' : 'annaeherung'), s.t, i); });
  const long = (i: number) => (runs[i + 1]?.from ?? end) - runs[i].from;
  for (;;) {
    let low = 0;
    for (let i = 1; i < runs.length; i++) if (long(i) < long(low)) low = i;
    if (runs.length < 2 || long(low) >= SHORT) break;
    if (low) runs.splice(low, 1); else { runs[1].from = runs[0].from; runs[1].i = runs[0].i; runs.shift(); }
    const rest = runs.splice(0);
    for (const r of rest) push(r.kind, r.from, r.i);
  }
  return runs.map((r, i) => {
    const next = runs[i + 1], to = next?.from ?? end;
    return { kind: r.kind, from: r.from, to, nth: runs.slice(0, i + 1).filter((x) => x.kind === r.kind).length, of: runs.filter((x) => x.kind === r.kind).length, start: list[r.i], end: list[next?.i ?? list.length - 1], peak: Math.max(...list.slice(r.i, next?.i ?? list.length).map((s) => s.top)), back: !!next && next.kind === runs[i - 1]?.kind, events: events.filter((e) => e.t > r.from && e.t <= to) };
  });
}
export const eonAt = (list: Eon[], t: number): Eon | undefined => list.filter((e) => e.from <= t).pop();
