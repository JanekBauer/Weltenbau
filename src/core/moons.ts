/**
 * Die Monde einer Welt. Ohne eigene Angaben folgen sie aus dem Samenwort, eigene stehen als `World.moons` in der Datei. Die Geschichte rechnet nicht mit ihnen.
 * Die Welt ist so schwer wie die Erde und die Monde sind so dicht wie unserer. Dann folgt alles aus Durchmesser und Umlaufzeit:
 * Abstand nach Kepler, Kraft auf das Meer ~ Masse / Abstand³, also Durchmesser³ / Umlaufzeit².
 */
import { hashStr, mulberry32 } from './random';

export interface Moon { name: string; /** Durchmesser in km */ size: number; /** Umlauf in Tagen */ days: number }
export const MOON_LIMITS = { moons: 4, size: [100, 8000], days: [3, 200], text: 40 } as const;
/** Unser Mond: Durchmesser in km, Umlauf in Tagen, Abstand in km */
export const LUNA = { size: 3474, days: 27.32, far: 384400 };
/** Die Sonne zieht am Meer mit knapp der Hälfte der Kraft unseres Mondes */
export const SUN = 0.46;
const NAMES = ['Selm', 'Ondra', 'Thale', 'Ivor', 'Mirne', 'Kessa', 'Orun', 'Talis', 'Veya', 'Brann', 'Ilun', 'Norre'];

export function makeMoons(seed: string): Moon[] {
  const r = mulberry32(hashStr(`${seed}/monde`)), roll = r(), n = roll < 0.6 ? 1 : roll < 0.9 ? 2 : 3, names = [...NAMES];
  return Array.from({ length: n }, (_, i) => {
    // Der erste Mond hebt das Meer etwa so stark wie unserer, weitere sind klein
    const size = i ? 400 + r() * 1300 : 2500 + r() * 1900, pull = i ? 0.05 + r() * 0.25 : 0.6 + r() * 0.9;
    return { name: names.splice(Math.floor(r() * names.length), 1)[0], size: Math.round(size / 10) * 10, days: +Math.max(4, LUNA.days * Math.sqrt((size / LUNA.size) ** 3 / pull)).toFixed(1) };
  });
}
export const moonsOf = (w: { seed: string; moons?: Moon[] }): Moon[] => w.moons ?? makeMoons(w.seed);
/** Prüft, was aus einer Datei oder einem Formular kommt. Eine leere Liste heißt: kein Mond. */
export function readMoons(x: unknown): Moon[] | undefined {
  if (!Array.isArray(x)) return undefined;
  const M = MOON_LIMITS, within = (v: unknown, [lo, hi]: readonly [number, number], or: number) => (Number.isFinite(+(v as number)) ? Math.min(hi, Math.max(lo, +(v as number))) : or);
  return x.filter((m) => m && typeof m === 'object').slice(0, M.moons).map((m, i) => ({ name: String(m.name ?? '').trim().slice(0, M.text) || `${i + 1}. Mond`, size: Math.round(within(m.size, M.size, LUNA.size)), days: +within(m.days, M.days, LUNA.days).toFixed(1) }));
}

export const distance = (m: Moon) => LUNA.far * (m.days / LUNA.days) ** (2 / 3);
/** Kraft auf das Meer, unser Mond = 1 */
export const pull = (m: Moon) => (m.size / LUNA.size) ** 3 * (LUNA.days / m.days) ** 2;
/** So breit steht er am Himmel, unser Mond = 1 */
export const looks = (m: Moon) => (m.size / LUNA.size) * (LUNA.far / distance(m));
/** Tage von Neumond zu Neumond. Weil die Welt um die Sonne läuft, dauert das länger als ein Umlauf. */
export const cycle = (m: Moon, year: number) => (m.days < year * 0.7 ? 1 / (1 / m.days - 1 / year) : m.days);
/** Mondphase von 0 (Neumond) über 0,5 (Vollmond) bis 1, dazu wie oft schon Neumond war. `day`: Tage seit Beginn der Zählung. */
export const turns = (m: Moon, i: number, day: number, year: number) => day / cycle(m, year) + i * 0.37;
/** Neumond (0) oder Vollmond (1) an diesem Tag, sonst -1 */
export function moonEvent(m: Moon, i: number, day: number, year: number): number {
  const a = turns(m, i, day, year), b = turns(m, i, day + 1, year);
  return Math.floor(a) !== Math.floor(b) ? 0 : Math.floor(a + 0.5) !== Math.floor(b + 0.5) ? 1 : -1;
}
/** Wie hoch die Flut an einem Tag steigt, 1 = Springflut auf der Erde. Zwei Flutberge laufen um die Welt, darum zählt der doppelte Winkel. */
export function tideOn(moons: Moon[], day: number, year: number): number {
  let x = SUN, y = 0;
  moons.forEach((m, i) => { const a = 4 * Math.PI * turns(m, i, day, year), p = pull(m); x += p * Math.cos(a); y += p * Math.sin(a); });
  return Math.hypot(x, y) / (1 + SUN);
}
/** Springflut, wenn alle zusammen ziehen, 1 = wie auf der Erde */
export const spring = (moons: Moon[]) => (SUN + moons.reduce((a, m) => a + pull(m), 0)) / (1 + SUN);
/** Nippflut, wenn sich die Kräfte am stärksten aufheben */
export function neap(moons: Moon[], year = 365): number { let v = Infinity; for (let d = 0; d < 730; d++) v = Math.min(v, tideOn(moons, d, year)); return v; }
