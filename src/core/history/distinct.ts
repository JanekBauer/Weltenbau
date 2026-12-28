/** Farben und Namen, die sich nicht mit denen der Nachbarn verwechseln lassen. */
import { NO_REALM, alive, type Age, type City } from './types';

type Lab = [number, number, number];
const labs = new Map<string, Lab>();
/** Farbe im Raum Oklab, dort entspricht der Abstand ungefähr dem, was das Auge sieht */
export function lab(hex: string): Lab {
  const known = labs.get(hex);
  if (known) return known;
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459945 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const out: Lab = [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  labs.set(hex, out);
  return out;
}
/** Die Helligkeit zählt halb: Auf der Karte liegt Schatten über den Farben. */
export const apart = (a: string, b: string) => { const x = lab(a), y = lab(b); return Math.hypot((x[0] - y[0]) * 0.5, x[1] - y[1], x[2] - y[2]); };

const hsl = (h: number, s: number, l: number) => { const a = s * Math.min(l, 1 - l), f = (n: number) => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
const CHOICE = [[0.62, 0.56], [0.45, 0.68], [0.66, 0.42], [0.34, 0.5]].flatMap(([s, l], k) => Array.from({ length: 24 }, (_, i) => hsl(i * 15 + k * 4, s, l)));
/** Sucht die Farbe, die allen lebenden am unähnlichsten ist. `near` zählt mehr als doppelt. Gleichstand entscheidet die Nummer. */
export function freshColor(all: string[], near: string[], id: number): string {
  let best = CHOICE[0], most = -1;
  for (let i = 0; i < CHOICE.length; i++) {
    const c = CHOICE[(i + id * 37) % CHOICE.length];
    let d = 1;
    for (const x of all) d = Math.min(d, apart(c, x));
    for (const x of near) d = Math.min(d, apart(c, x) * 0.42);
    if (d > most + 1e-6) { most = d; best = c; }
  }
  return best;
}
/** Reiche rund um eine Stadt: ihr bisheriges und alle, zu denen ein Weg führt */
export function around(A: Age, c: City): Set<number> {
  const out = new Set<number>(A.realms[c.realm] && c.under.length ? [c.realm] : []);
  for (const w of A.routes) if (w.a === c.id || w.b === c.id) out.add(A.cities[w.a === c.id ? w.b : w.a].realm);
  out.delete(NO_REALM);
  return out;
}
export function realmTint(A: Age, c: City): string {
  const near = around(A, c), live = A.realms.filter(alive);
  return freshColor(live.map((r) => r.color), live.filter((r) => near.has(r.id)).map((r) => r.color), A.realms.length);
}

const fold = (x: string) => x.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
/** 0 = ganz verschieden, 1 = gleich. Gleicher Anfang und wenige andere Buchstaben machen Namen verwechselbar. */
export function likeness(a: string, b: string): number {
  const x = fold(a), y = fold(b);
  if (x === y) return 1;
  let p = 0;
  while (p < x.length && x[p] === y[p]) p++;
  let row = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) { const now = [i]; for (let j = 1; j <= y.length; j++) now.push(Math.min(now[j - 1] + 1, row[j] + 1, row[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1))); row = now; }
  return Math.min(0.99, Math.max(1 - row[y.length] / Math.max(x.length, y.length), p / Math.max(4, Math.min(x.length, y.length))));
}
/** Würfelt, bis ein Name keinem in `others` zu ähnlich ist, sonst nimmt es den besten Versuch. `taken` darf nie wiederkommen. */
export function freshName(make: () => string, others: string[], taken: Set<string>, most = 12): string {
  let best = '', least = 9;
  for (let i = 0; i < most; i++) {
    const n = make(), v = taken.has(n) ? 2 : others.reduce((m, o) => Math.max(m, likeness(n, o)), 0);
    if (v < least) { least = v; best = n; }
    if (v < 0.5) break;
  }
  return best;
}
