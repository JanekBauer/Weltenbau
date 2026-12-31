/** Erdbeben: wo sie häufig sind und wie stark sie werden können. Folgt allein aus Lage und Bewegung der Platten. */
import type { Sphere } from './sphere';
import { velocityAt } from './tectonics';
import { dot, norm, sub, type Vec3 } from './vec';
import type { World } from './world';

/** Was am nächsten Plattenrand geschieht */
export const Rim = { Keiner: 0, Abtauchen: 1, Falten: 2, Gleiten: 3, Reissen: 4 } as const;
/** Je Art: Gewicht der Gefahr, stärkstes Beben, Reichweite in km. Neun von zehn Beben entstehen an Plattenrändern, die stärksten beim Abtauchen. */
const KIND = [[0, 0, 1], [1, 9.4, 260], [0.8, 8.5, 420], [0.75, 8, 130], [0.35, 7, 90]];

export interface Quakes {
  /** Gefahr je Zelle von 0 bis 1 */
  risk: Float32Array;
  /** Art des Plattenrands, von dem sie ausgeht, siehe `Rim` */
  kind: Uint8Array;
  /** Zelle an diesem Rand und die Platte jenseits davon */
  from: Int32Array; other: Uint8Array;
  /** Tempo der beiden Platten gegeneinander dort, in cm je Jahr */
  speed: Float32Array;
}

export function buildQuakes(S: Sphere, w: World): Quakes {
  const { plate, crust } = w.f, n = S.n, turn = new Map(w.plates.map((p) => [p.id, p.w]));
  const risk = new Float32Array(n), kind = new Uint8Array(n), from = new Int32Array(n).fill(-1), other = new Uint8Array(n), speed = new Float32Array(n);
  let list: number[] = [];
  for (let c = 0; c < n; c++) {
    const mine = turn.get(plate[c]), at = S.at(c);
    if (!mine) continue;
    for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q], o = plate[m], his = turn.get(o);
      if (o === plate[c] || !his) continue;
      const v = velocityAt(sub(his, mine) as Vec3, at), fast = Math.hypot(...v), part = dot(v, norm(sub(S.at(m), at))) / Math.max(1e-9, fast);
      if (fast < 0.3) continue;
      const k = part < -0.4 ? (crust[c] && crust[m] ? Rim.Falten : Rim.Abtauchen) : part > 0.4 ? Rim.Reissen : Rim.Gleiten;
      // Schnelle Platten bauen Spannung schneller auf
      const r = KIND[k][0] * Math.min(1, 0.45 + fast / 9);
      if (r > risk[c]) { risk[c] = r; kind[c] = k; from[c] = c; other[c] = o; speed[c] = fast; }
    }
    if (kind[c]) list.push(c);
  }
  // Von den Rändern ins Land hinein klingt die Gefahr ab
  for (let i = 0; i < 40 && list.length; i++) {
    const next = new Set<number>();
    for (const c of list) for (let q = S.off[c]; q < S.off[c + 1]; q++) {
      const m = S.nb[q], a = from[c], r = risk[a] * Math.exp(-Math.acos(Math.min(1, dot(S.at(a), S.at(m)))) * 6371 / KIND[kind[a]][2]);
      if (r > risk[m] * 1.001 && r > 0.03) { risk[m] = r; kind[m] = kind[a]; from[m] = a; other[m] = other[a]; speed[m] = speed[a]; next.add(m); }
    }
    list = [...next];
  }
  return { risk, kind, from, other, speed };
}
/** Stärkstes Beben, das an dieser Stelle zu erwarten ist. Auch im Inneren einer Platte bebt es selten bis etwa Stärke 6. */
export const strongest = (Q: Quakes, c: number) => { const k = KIND[Q.kind[c]]; return Q.risk[c] <= 0 ? 6 : Math.max(6, Math.round((k[1] - (Q.speed[c] < 2 ? 0.5 : 0)) * 10) / 10); };

let kept: { key: string; plate: unknown; Q: Quakes } | undefined;
/** Hängt nur an Flächen und Bewegung der Platten und wird deshalb erst bei deren Änderung neu gerechnet */
export function quakesOf(S: Sphere, w: World): Quakes {
  const key = `${w.seed}/${w.t}/${w.cells}/${w.plates.map((p) => p.w.map((v) => v.toFixed(5)))}`;
  if (kept?.key !== key || kept.plate !== w.f.plate) kept = { key, plate: w.f.plate, Q: buildQuakes(S, w) };
  return kept.Q;
}
