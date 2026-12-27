/** Zufall und Rauschen, immer aus einem Startwert, damit eine Welt wiederholbar ist. */

export type Rand = () => number;

export function mulberry32(seed: number): Rand {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export type Noise3 = (x: number, y: number, z: number) => number;

/** 3D-Gradientenrauschen, Werte etwa zwischen −1 und 1. */
export function makeNoise(rand: Rand): Noise3 {
  const perm = new Uint8Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const r = Math.floor(rand() * (i + 1));
    [p[i], p[r]] = [p[r], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h: number, x: number, y: number, z: number) => {
    const g = h & 15;
    const u = g < 8 ? x : y;
    const v = g < 4 ? y : g === 12 || g === 14 ? x : z;
    return ((g & 1) === 0 ? u : -u) + ((g & 2) === 0 ? v : -v);
  };
  return (x, y, z) => {
    const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z);
    const X = fx & 255, Y = fy & 255, Z = fz & 255;
    x -= fx; y -= fy; z -= fz;
    const u = fade(x), v = fade(y), w = fade(z);
    const A = perm[X] + Y, B = perm[X + 1] + Y;
    const AA = perm[A & 255] + Z, AB = perm[(A + 1) & 255] + Z;
    const BA = perm[B & 255] + Z, BB = perm[(B + 1) & 255] + Z;
    const l = (t: number, a: number, b: number) => a + t * (b - a);
    return l(w,
      l(v, l(u, grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z)),
        l(u, grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z))),
      l(v, l(u, grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1)),
        l(u, grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1))));
  };
}

export function fbm(n: Noise3, x: number, y: number, z: number, octaves: number, gain = 0.5): number {
  let a = 1, f = 1, s = 0, t = 0;
  for (let o = 0; o < octaves; o++) {
    s += a * n(x * f, y * f, z * f);
    t += a;
    a *= gain;
    f *= 2.03;
  }
  return s / t;
}

const SY1 = ['Al', 'Bel', 'Cor', 'Dra', 'El', 'Fen', 'Gar', 'Hal', 'Ir', 'Kar', 'Lor', 'Mor', 'Nor', 'Os', 'Pel', 'Quel', 'Ras', 'Sil', 'Tor', 'Ul', 'Val', 'Wen', 'Yr', 'Zan', 'Ar', 'Bra', 'Cael', 'Dun', 'Eld', 'Grim', 'Ith', 'Kel', 'Myr', 'Thal', 'Vor', 'Ost', 'Rab', 'Fal', 'Hel', 'Mar', 'Ser', 'Tir', 'Gol'];
const SY2 = ['a', 'e', 'i', 'o', 'u', 'ae', 'ia', 'ar', 'en', 'or', 'an', 'el', 'ir', 'un'];
const SY3 = ['dor', 'heim', 'mar', 'gard', 'thal', 'wyn', 'mund', 'fall', 'mere', 'dun', 'grad', 'ria', 'land', 'hold', 'ros', 'vale', 'esh', 'oth'];

export function makeName(r: Rand): string {
  const pick = (a: string[]) => a[Math.floor(r() * a.length)];
  const n = (pick(SY1) + (r() < 0.5 ? pick(SY2) : '') + pick(SY3)).toLowerCase();
  return n[0].toUpperCase() + n.slice(1);
}
