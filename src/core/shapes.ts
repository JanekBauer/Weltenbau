/**
 * Formen des Landes und der Küste: Halbinseln, Buchten, Meerengen, Landengen, Hochebenen, Tiefebenen und Inselgruppen.
 * Was schmal ist, zeigt eine Öffnung: Erst schrumpft das Land um eine feste Breite, dann wächst es ebenso weit zurück.
 * Was dabei nicht wiederkommt, ist schmaler als die doppelte Breite und hängt als Zipfel oder Brücke am Rest.
 */
import type { Sphere } from './sphere';

export type Find = (kind: 'halbinsel' | 'bucht' | 'enge' | 'landenge' | 'hoch' | 'tief' | 'inseln', cell: number, cells: number[], width: number) => void;
/** Kleinste Größen in km² und die halben Breiten in km, bei denen gesucht wird */
const LEAST = { spit: 45000, bay: 45000, high: 90000, low: 220000 }, SCALES = [430, 210];

export function findShapes(S: Sphere, H: ArrayLike<number>, sea: number, lake: ArrayLike<number>, islands: number[][], find: Find) {
  const { n, off, nb } = S, step = S.spacingKm, one = (4 * Math.PI * 6371 ** 2) / n;
  const each = (c: number, f: (m: number) => void) => { for (let q = off[c]; q < off[c + 1]; q++) f(nb[q]); };
  const land = Uint8Array.from({ length: n }, (_, c) => +(H[c] > sea)), ocean = Uint8Array.from({ length: n }, (_, c) => +(!land[c] && !lake[c]));
  const spread = (from: number[], inside: (c: number) => boolean, most = Infinity) => {
    const d = new Int32Array(n).fill(-1), line = [...from];
    for (const c of line) d[c] = 0;
    for (let i = 0; i < line.length; i++) if (d[line[i]] < most) each(line[i], (m) => { if (d[m] < 0 && inside(m)) { d[m] = d[line[i]] + 1; line.push(m); } });
    return { d, line };
  };
  const pieces = (inside: (c: number) => boolean, among?: number[]) => {
    const id = new Int32Array(n).fill(-1), out: number[][] = [];
    const visit = (c: number) => { if (id[c] >= 0 || !inside(c)) return; const p = [c]; id[c] = out.length; for (let i = 0; i < p.length; i++) each(p[i], (m) => { if (id[m] < 0 && inside(m)) { id[m] = out.length; p.push(m); } }); out.push(p); };
    if (among) among.forEach(visit); else for (let c = 0; c < n; c++) visit(c);
    return { id, out };
  };
  /** Sucht Zipfel und Brücken in `self`, dem Land oder dem Meer */
  const narrow = (self: Uint8Array, tip: (cells: number[], neck: number, reach: number, end: number) => void, bridge: (path: number[], width: number) => void) => {
    // Seen sind für das Land keine Küste, sonst wäre jeder Streifen zwischen zwei Seen eine Landenge
    const rim: number[] = [];
    for (let c = 0; c < n; c++) if (self === land ? ocean[c] : land[c]) rim.push(c);
    const deep = spread(rim, () => true).d, used = new Uint8Array(n);
    /** Liegt das andere Ufer wirklich gegenüber? */
    const flanked = (c: number, t: number) => {
      const shore = spread([c], () => true, t).line.filter((m) => deep[m] === 0), v = shore.map((m) => { const d = [0, 1, 2].map((k) => S.pos[m * 3 + k] - S.pos[c * 3 + k]), l = Math.hypot(...d); return d.map((x) => x / l); });
      return v.some((a) => v.some((b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < -0.45));
    };
    let before = 0;
    for (const km of SCALES) {
      const r = Math.max(1, Math.round(km / step));
      if (r === before) break;
      before = r;
      const core: number[] = [];
      for (let c = 0; c < n; c++) if (self[c] && deep[c] > r) core.push(c);
      const { d } = spread(core, (c) => !!self[c], r + 1), open = pieces((c) => d[c] >= 0);
      for (const p of pieces((c) => !!self[c] && d[c] < 0).out) {
        // Berührungsstellen mit dem offenen Rest: eine macht einen Zipfel, zwei machen eine Brücke
        const touch = new Set<number>();
        for (const c of p) each(c, (m) => { if (d[m] >= 0) touch.add(m); });
        if (!touch.size) continue;
        const seen = new Set<number>(), doors: number[][] = [];
        for (const t of touch) if (!seen.has(t)) { const l = [t]; seen.add(t); for (let i = 0; i < l.length; i++) each(l[i], (m) => { if (d[m] >= 0) each(m, (o) => { if (touch.has(o) && !seen.has(o)) { seen.add(o); l.push(o); } }); if (touch.has(m) && !seen.has(m)) { seen.add(m); l.push(m); } }); doors.push(l); }
        const mine = new Set(p), hop = spread([...touch], (c) => mine.has(c)).d;
        if (doors.length > 1) {
          for (let k = 1; k < Math.min(doors.length, 4); k++) {
            if (self === land && open.id[doors[0][0]] === open.id[doors[k][0]]) continue;
            // Der breiteste Weg zählt: So weit vom Ufer weg wie möglich, erst dann so kurz wie möglich
            const from = new Set(doors[k]);
            for (let t = r; t >= 1; t--) {
              const way = spread(doors[0], (c) => (mine.has(c) && deep[c] >= t) || from.has(c)).d;
              let c = doors[k].reduce((a, b) => (way[b] >= 0 && (way[a] < 0 || way[b] < way[a]) ? b : a));
              if (way[c] < 0) continue;
              const path = [c];
              while (way[c] > 0) { let best = -1; each(c, (m) => { if (way[m] === way[c] - 1 && (best < 0 || deep[m] > deep[best])) best = m; }); if (best < 0) break; path.push((c = best)); }
              const inner = path.filter((x) => mine.has(x)), tight = inner.findIndex((x) => deep[x] === t && flanked(x, t));
              if (tight >= 0) bridge(inner.slice(Math.max(0, tight - 1), tight + 2), (2 * t - 1) * step);
              break;
            }
          }
        }
        const reach = Math.max(...p.map((c) => hop[c])) * step, neck = Math.max(...doors.map((x) => x.length)) * step;
        if (doors.length === 1 && p.filter((c) => used[c]).length < p.length * 0.4) { const end = p.reduce((a, b) => (hop[b] > hop[a] ? b : a)); tip(p, neck, reach, end); }
      }
    }
    return used;
  };
  const mark = (used: Uint8Array, cells: number[]) => { for (const c of cells) used[c] = 1; };
  /** Dieselbe Enge taucht bei beiden Breiten auf, deshalb zählt nur eine im Umkreis */
  const once = () => { const near = new Uint8Array(n); return (path: number[]) => { if (path.some((c) => near[c])) return false; mark(near, spread(path, () => true, Math.max(1, Math.round(350 / step))).line); return true; }; };
  const newPass = once(), newNeck = once(), middle = (p: number[]) => p[p.length >> 1], beside = (p: number[], self: Uint8Array) => [...new Set(p.flatMap((c) => { const l = [c]; each(c, (m) => { if (self[m]) l.push(m); }); return l; }))];
  const taken = { land: new Uint8Array(n), sea: new Uint8Array(n) }, free = (u: Uint8Array, p: number[]) => p.filter((c) => u[c]).length < p.length * 0.4;
  narrow(land, (p, neck, reach, end) => { if (p.length > 4 && p.length * one >= LEAST.spit && reach >= Math.max(2 * step, neck * 0.75) && free(taken.land, p)) { mark(taken.land, p); find('halbinsel', end, p, neck); } },
    (path, w) => { if (w <= 420 && newNeck(path)) find('landenge', middle(path), beside(path, land), w); });
  narrow(ocean, (p, neck, reach, end) => { if (p.length > 4 && p.length * one >= LEAST.bay && reach >= Math.max(2 * step, neck * 0.5) && free(taken.sea, p)) { mark(taken.sea, p); find('bucht', end, p, neck); } },
    (path, w) => { if (w <= 420 && newPass(path)) find('enge', path.reduce((a, b) => (H[b] > H[a] ? b : a)), beside(path, ocean), w); });

  // Ebenen: Entscheidend ist, wie weit die Höhen im Umkreis auseinanderliegen
  const flat = (c: number) => { let a = 0, k = 0; each(c, (m) => { if (land[m]) { a += Math.abs(H[m] - H[c]); k++; } }); return k ? a / k : 9999; };
  const flats = Float32Array.from({ length: n }, (_, c) => (land[c] ? flat(c) : 9999)), slope = Math.sqrt(step / 113);
  const calm = (ok: (c: number) => boolean) => (c: number) => { if (!land[c] || !ok(c)) return false; let yes = 0, all = 0; each(c, (m) => { all++; if (land[m] && ok(m)) yes++; }); return yes >= all * 0.5; };
  const heart = (p: number[]) => { let x = 0, y = 0, z = 0; for (const c of p) { x += S.pos[c * 3]; y += S.pos[c * 3 + 1]; z += S.pos[c * 3 + 2]; } const dot = (c: number) => S.pos[c * 3] * x + S.pos[c * 3 + 1] * y + S.pos[c * 3 + 2] * z; return p.reduce((a, b) => (dot(b) > dot(a) ? b : a)); };
  for (const p of pieces(calm((c) => H[c] - sea > 750 && flats[c] < 260 * slope)).out) if (p.length * one >= LEAST.high) find('hoch', heart(p), p, 0);
  for (const p of pieces(calm((c) => H[c] - sea < 260 && flats[c] < 70 * slope)).out) if (p.length * one >= LEAST.low) find('tief', heart(p), p, 0);

  // Inselgruppen: mindestens vier Inseln, jede nicht weiter als etwa 350 km von der nächsten
  const isle = new Int32Array(n).fill(-1), gap = Math.max(2, Math.round(350 / step)), group = islands.map((_, i) => i), root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])));
  islands.forEach((p, i) => p.forEach((c) => { isle[c] = i; }));
  islands.forEach((p, i) => { for (const c of spread(p, (m) => !land[m] || isle[m] >= 0, gap).line) if (isle[c] >= 0) group[root(isle[c])] = root(i); });
  const sets = new Map<number, number[]>();
  islands.forEach((_, i) => { const r = root(i); sets.set(r, [...(sets.get(r) ?? []), i]); });
  for (const l of sets.values()) if (l.length >= 4) { const p = l.flatMap((i) => islands[i]), big = l.reduce((a, b) => (islands[b].length > islands[a].length ? b : a)); find('inseln', islands[big][0], p, l.length); }
}
