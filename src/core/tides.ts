/**
 * Ebbe und Flut: Tidenhub, also der Abstand von Niedrig- zu Hochwasser bei Springflut. Wird nie gespeichert und wirkt nicht auf die Geschichte.
 * Im tiefen Ozean ist die Flut kaum einen Meter hoch. Läuft sie in flaches Wasser und enge Buchten, staut sie sich auf (Greensches Gesetz: Höhe ~ Tiefe^-1/4 · Breite^-1/2),
 * Reibung nimmt ihr wieder Kraft. Die Zahlen unten sind an 34 Küsten der Erde geeicht und deshalb steiler als im Gesetz, weil Zellen von 100 km Buchten verschlucken.
 */
import { moonsOf, spring, type Moon } from './moons';
import type { Nature } from './nature';
import type { Sphere } from './sphere';
import { clamp } from './vec';

/** Höhe im Ozean, Abnahme zum Äquator, Reibung, Potenz der Tiefe und der Breite, größter Schritt je Zelle */
const OPEN = 1.34, TILT = 0.8, DRAG = 206, DEEP = 0.5, WIDE = 0.86, STEP = 2.5;
/** So wenig bleibt in Meeren, die nur durch Engen am Ozean hängen */
export const CALM = 0.1;
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Tidenhub in m je Meereszelle für einen Mond wie unseren, sonst 0 */
export function buildTides(S: Sphere, height: ArrayLike<number>, sea: number, lake?: ArrayLike<number>): Float32Array {
  const { n, off, nb } = S, out = new Float32Array(n), wet = new Uint8Array(n), late = new Float64Array(n).fill(Infinity), km = S.spacingKm, one = km * km * 0.87;
  for (let c = 0; c < n; c++) if (height[c] <= sea && !lake?.[c]) wet[c] = 1;
  const depth = (c: number) => Math.max(20, sea - height[c]), open = (c: number) => { let k = 0; for (let q = off[c]; q < off[c + 1]; q++) k += wet[nb[q]]; return Math.max(0.3, k / (off[c + 1] - off[c])); };
  // Nur im weiten, tiefen Ozean entsteht eine nennenswerte Flut, Randmeere bekommen sie von dort
  const seen = new Uint8Array(n), queue: [number, number][] = [];
  for (let s = 0; s < n; s++) {
    if (!wet[s] || seen[s] || depth(s) < 1000) continue;
    const part = [s]; seen[s] = 1;
    for (let i = 0; i < part.length; i++) for (let q = off[part[i]]; q < off[part[i] + 1]; q++) { const m = nb[q]; if (wet[m] && !seen[m] && depth(m) >= 1000) { seen[m] = 1; part.push(m); } }
    const size = smooth(5e5, 1.5e7, part.length * one);
    if (size < 0.02) { for (const c of part) seen[c] = 0; continue; }
    for (const c of part) { const cos2 = 1 - S.pos[c * 3 + 1] ** 2; out[c] = size * (OPEN - TILT * cos2); late[c] = 0; }
    for (const c of part) for (let q = off[c]; q < off[c + 1]; q++) if (wet[nb[q]] && depth(nb[q]) < 1000) { queue.push([0, c]); break; }
  }
  // Von dort läuft die Welle ins Flache, die schnellste zuerst
  const push = (t: number, c: number) => { let i = queue.length; queue.push([t, c]); while (i) { const p = (i - 1) >> 1; if (queue[p][0] <= t) break; queue[i] = queue[p]; i = p; } queue[i] = [t, c]; };
  const pop = () => { const top = queue[0], last = queue.pop()!; if (queue.length) { let i = 0; for (;;) { let k = 2 * i + 1; if (k >= queue.length) break; if (k + 1 < queue.length && queue[k + 1][0] < queue[k][0]) k++; if (queue[k][0] >= last[0]) break; queue[i] = queue[k]; i = k; } queue[i] = last; } return top; };
  while (queue.length) {
    const [t, c] = pop(); if (t > late[c]) continue;
    const dc = depth(c), wc = open(c);
    for (let q = off[c]; q < off[c + 1]; q++) {
      const m = nb[q]; if (!wet[m] || late[m] === 0) continue;
      const d = depth(m), mean = Math.min(1500, (dc + d) / 2), then = t + (km * 1000) / Math.sqrt(9.81 * mean);
      if (then >= late[m]) continue;
      late[m] = then;
      out[m] = out[c] * clamp((Math.min(dc, 1500) / Math.min(d, 1500)) ** DEEP * (wc / open(m)) ** WIDE, 1 / STEP, STEP) * Math.exp(-km / (DRAG * mean));
      push(then, m);
    }
  }
  for (let c = 0; c < n; c++) if (wet[c]) out[c] = late[c] === Infinity ? CALM : Math.max(CALM, Math.min(15, out[c]));
  return out;
}

type Seas = { f: { height: ArrayLike<number> }; sea: number; seed: string; moons?: Moon[] };
const kept = new WeakMap<Nature, { sea: number; base: Float32Array; lift: number; now: Float32Array }>();
/** Tidenhub in m mit den Monden dieser Welt */
export function tidesOf(S: Sphere, w: Seas, N: Nature): Float32Array {
  const lift = spring(moonsOf(w)); let got = kept.get(N);
  if (!got || got.sea !== w.sea || got.lift !== lift) {
    const base = got && got.sea === w.sea ? got.base : buildTides(S, w.f.height, w.sea, N.rivers.lake);
    kept.set(N, (got = { sea: w.sea, base, lift, now: base.map((v) => v * lift) }));
  }
  return got.now;
}
