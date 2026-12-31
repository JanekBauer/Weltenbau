import type { Noise3 } from './random';
import type { Sphere } from './sphere';
import { Cause, type Fields } from './world';

/** Vulkan in einer Zelle: 0 keiner, sonst einer dieser Werte */
export const Volcano = { Erloschen: 1, Aktiv: 2 } as const;
/** So weit stehen große Vulkane an einem Bogen auseinander, auf der Erde meist 50 bis 200 km */
const APART = 170;
/** Nach so vielen Millionen Jahren ohne Nachschub erlischt ein Vulkan, und nach so vielen ist sein Kegel abgetragen */
const QUIET = 10, GONE = 45;

/** Einzelne Vulkane auf Bögen und über heißen Stellen. Sie stehen auf den höchsten Stellen und halten Abstand voneinander. */
export function findVolcanoes(S: Sphere, f: Pick<Fields, 'height' | 'cause' | 'causeT'>, sea: number, noise: Noise3): Uint8Array {
  const { n, pos, off, nb } = S, out = new Uint8Array(n), list: number[] = [], rank = new Float32Array(n), near = Math.cos(APART / 6371);
  let now = 0;
  for (let c = 0; c < n; c++) now = Math.max(now, f.causeT[c]);
  for (let c = 0; c < n; c++) {
    const k = f.cause[c], h = f.height[c] - sea;
    if ((k !== Cause.Vulkanbogen && k !== Cause.Inselbogen && k !== Cause.Hotspot) || h <= (k === Cause.Vulkanbogen ? 500 : 0) || now - f.causeT[c] > GONE) continue;
    rank[c] = h * (1 + 0.5 * noise(pos[c * 3] * 60, pos[c * 3 + 1] * 60, pos[c * 3 + 2] * 60)) - 40 * (now - f.causeT[c]);
    list.push(c);
  }
  // Ein Bogen ist breit, seine Vulkane stehen aber in einer Reihe auf den Gipfeln
  const top = (c: number) => { for (let q = off[c]; q < off[c + 1]; q++) if (rank[nb[q]] > rank[c]) return false; return true; };
  const taken: number[] = [];
  for (const c of list.filter(top).sort((a, b) => rank[b] - rank[a] || a - b)) {
    if (taken.some((o) => pos[c * 3] * pos[o * 3] + pos[c * 3 + 1] * pos[o * 3 + 1] + pos[c * 3 + 2] * pos[o * 3 + 2] > near)) continue;
    taken.push(c);
    out[c] = now - f.causeT[c] <= QUIET ? Volcano.Aktiv : Volcano.Erloschen;
  }
  return out;
}

/** Bauart eines Vulkans. Steht nicht in Weltdateien, sie folgt aus Ursache und Kruste. */
export const Cone = { Schild: 0, Schicht: 1, Caldera: 2 } as const;
/** Feste Zahl von 0 bis 1 je Zelle, ohne die Würfel der Welt zu benutzen */
export const coneDice = (c: number) => ((Math.imul(c + 1, 2654435769) >>> 8) & 0xffff) / 65536;
/**
 * Über heißen Stellen im Meer fließt dünne Lava weit und baut flache Schilde. Unter einem Kontinent schmilzt dabei zäher Granit mit,
 * dort bricht öfter der ganze Gipfel ein. Über abtauchendem Boden enthält die Schmelze viel Wasser und Gas, das gibt steile Kegel aus Asche und Lava.
 */
export function coneOf(f: Pick<Fields, 'cause' | 'crust'>, c: number): number {
  const d = (coneDice(c) * 13.7) % 1, land = f.crust[c] > 0;
  if (f.cause[c] === Cause.Hotspot) return land && d < 0.45 ? Cone.Caldera : Cone.Schild;
  return d < (land ? 0.16 : 0.1) ? Cone.Caldera : Cone.Schicht;
}
