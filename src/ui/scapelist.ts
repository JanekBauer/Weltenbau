/** Naturwunder der gezeigten Welt für das Gelände: genauer Ort, Laufrichtung und Platz bis zum Meer (`view/scapes.ts`) */
import type { Session } from '../app/session';
import { STEPS } from '../core/strands';
import { add, dot, norm, scale, sub, type Vec3 } from '../core/vec';
import { coneDice } from '../core/volcanoes';
import { WonderKind as K, type Wonder } from '../core/wonders';
import type { Scape } from '../view/scapes';
import { placesOf } from './places';
import { wondersOf } from './wondertexts';

const made = new WeakMap<Wonder[], Scape[]>();
export function scapesOf(s: Session): Scape[] {
  const all = wondersOf(s), old = made.get(all);
  if (old || !all.length) return old ?? [];
  const { sphere: S, world: w } = s, H = w.f.height, to = s.nature!.rivers.to, rivers = placesOf(s)?.places.list.filter((p) => p.path.length > 2 && p.cells.length > 1) ?? [];
  const list = all.map((v): Scape => {
    const c = v.cell, dice = coneDice(c); let at = S.at(c), way: Vec3 = [0, 0, 0];
    // Bergab, an der Küste zum Meer hin
    for (let q = S.off[c]; q < S.off[c + 1]; q++) { const m = S.nb[q]; way = add(way, scale(sub(S.at(m), at), H[c] - H[m] + (H[m] <= w.sea ? 2000 : 0))); }
    if (v.kind === K.Wasserfall || v.kind === K.Schlucht) {
      // Genau auf den gezeichneten Lauf, sonst fiele das Wasser neben dem Fluss
      const r = rivers.find((p) => p.path.length >= (p.cells.length - 1) * STEPS && p.cells.includes(c));
      if (r) { const i = Math.min(r.path.length - 1, r.cells.indexOf(c) * STEPS); at = r.path[i]; way = sub(r.path[Math.min(r.path.length - 1, i + 2)], r.path[Math.max(0, i - 2)]); }
      else if (to[c] >= 0) way = sub(S.at(to[c]), at);
    }
    way = sub(way, scale(at, dot(way, at)));
    if (Math.hypot(...way) < 1e-9) way = sub([0, 1, 0], scale(at, at[1]));
    const ring = new Set([c]); let room = 1e4;
    for (let k = 0; k < 3; k++) for (const m of [...ring]) for (let q = S.off[m]; q < S.off[m + 1]; q++) ring.add(S.nb[q]);
    for (const m of ring) if (H[m] <= w.sea) room = Math.min(room, Math.acos(Math.min(1, dot(at, S.at(m)))) * 6371 - 0.6 * S.spacingKm);
    return { kind: v.kind, at, way: norm(way), dice, room };
  });
  made.set(all, list);
  return list;
}
