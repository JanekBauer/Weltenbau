/** Teilt die Städte eines Reichs in Provinzen auf: zusammenhängend, ähnlich groß und möglichst rund. Verändert nichts und würfelt nicht. */
import { km, type Ground } from './ground';
import { NO_CITY, type Age, type City } from './types';

/** So viele Städte hat eine Provinz im Mittel und höchstens. */
const USUAL = 3.4, MOST = 5;
/** Ein Umbau lohnt erst, wenn die neue Aufteilung um so viel besser ist. Sonst wanderten Grenzen ständig. */
const WORTH = 0.5;
/** Über das Meer oder leeres Land hinweg gehören Städte nur auf diese Entfernung zusammen (km). */
const LEAP = 900;

/** Liefert je Liste von Städten eine neue Aufteilung. Reiche, bei denen sich der Umbau nicht lohnt, fehlen im Ergebnis. */
export function layOut(A: Age, G: Ground, lists: City[][]): City[][][] {
  const { S } = G, cells = new Float64Array(A.cities.length), beside = new Map<number, Set<number>>();
  const join = (a: number, b: number) => { for (const [x, y] of [[a, b], [b, a]]) { const s = beside.get(x); if (s) s.add(y); else beside.set(x, new Set([y])); } };
  for (const c of G.land) {
    const a = A.home[c];
    if (a === NO_CITY) continue;
    cells[a]++;
    for (let q = S.off[c]; q < S.off[c + 1]; q++) { const b = A.home[S.nb[q]]; if (b > a && b !== NO_CITY && A.cities[a].realm === A.cities[b].realm) join(a, b); }
  }
  return lists.map((l) => divide(G, l, cells, beside)).filter((x) => x !== null);
}

function divide(G: Ground, towns: City[], cells: Float64Array, beside: Map<number, Set<number>>): City[][] | null {
  const n = towns.length, at = new Map(towns.map((c, i) => [c.id, i])), far = towns.map((a) => towns.map((b) => km(G.S, a.cell, b.cell)));
  if (!n) return null;
  const nb = towns.map((c) => new Set([...(beside.get(c.id) ?? [])].map((x) => at.get(x)).filter((x) => x !== undefined)));
  // Wer auf einer Insel oder abgeschnitten liegt, zählt zur nächsten Stadt, wenn sie nicht zu weit weg ist
  for (let i = 0; i < n; i++) if (!nb[i].size && n > 1) { let b = -1; for (let j = 0; j < n; j++) if (j !== i && far[i][j] < LEAP && (b < 0 || far[i][j] < far[i][b])) b = j; if (b >= 0) { nb[i].add(b); nb[b].add(i); } }
  const size = towns.map((c) => 1 + cells[c.id]), total = size.reduce((a, b) => a + b, 0), wanted = Math.max(1, Math.round(n / USUAL)), usual = total / wanted, wide = Math.sqrt((usual * G.area) / Math.PI);
  /** Wie schlecht eine Provinz ist: zu groß oder zu klein, zu viele oder zu wenige Städte, verstreut */
  const cost = (g: number[]) => {
    if (!g.length) return 0;
    let spread = 0, sum = 0;
    for (const i of g) { sum += size[i]; for (const j of g) spread += far[i][j]; }
    return Math.log(sum / usual) ** 2 + spread / (g.length * g.length * wide) + (g.length === 1 && n > 1 ? 0.7 : 0) + Math.max(0, g.length - MOST) * 3 + (pieces(g).length - 1) * 2 + 0.35;
  };
  const pieces = (g: number[]): number[][] => {
    const left = new Set(g), out: number[][] = [];
    for (const s of g) if (left.delete(s)) { const part = [s]; for (let k = 0; k < part.length; k++) for (const m of nb[part[k]]) if (left.delete(m)) part.push(m); out.push(part); }
    return out;
  };
  const all = (P: number[][]) => P.reduce((a, g) => a + cost(g), 0);
  // Keime liegen weit auseinander, dann nimmt immer die kleinste Provinz die nächste freie Nachbarstadt auf
  const of = new Int32Array(n).fill(-1), P: number[][] = [], start = (i: number) => { of[i] = P.length; P.push([i]); };
  start(towns.reduce((a, c, i) => (c.pop > towns[a].pop ? i : a), 0));
  while (P.length < wanted) { let b = -1, most = -1; for (let i = 0; i < n; i++) if (of[i] < 0) { const d = Math.min(...P.map((g) => far[i][g[0]])); if (d > most) { most = d; b = i; } } start(b); }
  for (;;) {
    let b = -1, to = -1, least = Infinity;
    P.forEach((g, k) => {
      const sum = g.reduce((a, i) => a + size[i], 0);
      if (g.length >= MOST || sum >= least) return;
      let near = Infinity, pick = -1;
      for (const i of g) for (const m of nb[i]) if (of[m] < 0 && far[g[0]][m] < near) { near = far[g[0]][m]; pick = m; }
      if (pick >= 0) { b = pick; to = k; least = sum; }
    });
    if (b < 0) { b = of.indexOf(-1); if (b < 0) break; start(b); continue; }
    of[b] = to; P[to].push(b);
  }
  // Feinschliff: eine Stadt wechselt zum Nachbarn oder macht sich selbständig, zwei Provinzen verschmelzen
  for (let round = 0; round < 40; round++) {
    let gain = 1e-6, best: [number, number[], number, number[]] | null = null;
    const attempt = (a: number, ga: number[], b: number, gb: number[]) => { const g = cost(P[a]) + cost(P[b] ?? []) - cost(ga) - cost(gb); if (g > gain) { gain = g; best = [a, ga, b, gb]; } };
    for (let i = 0; i < n; i++) {
      const a = of[i], rest = P[a].filter((x) => x !== i);
      for (const b of new Set([...nb[i]].map((m) => of[m]))) if (b !== a) { attempt(a, rest, b, [...P[b], i]); attempt(a, [], b, [...P[b], ...P[a]]); }
      if (rest.length) attempt(a, rest, P.length, [i]);
    }
    if (!best) break;
    const [a, ga, b, gb] = best as [number, number[], number, number[]];
    P[a] = ga; P[b] = gb;
    for (const i of ga) of[i] = a;
    for (const i of gb) of[i] = b;
  }
  const now = new Map<number, number[]>();
  towns.forEach((c, i) => { const key = c.prov ?? -1 - i, g = now.get(key); if (g) g.push(i); else now.set(key, [i]); });
  const fresh = P.filter((g) => g.length);
  if (towns.every((c) => c.prov !== undefined) && all(fresh) > all([...now.values()]) * WORTH) return null;
  return fresh.map((g) => g.map((i) => towns[i]));
}
