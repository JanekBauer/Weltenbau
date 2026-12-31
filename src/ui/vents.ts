/** Vulkane der gezeigten Welt, für das Gelände (`view/renderer.ts`) und die Zeichen darüber (`overlay.ts`) */
import type { Session } from '../app/session';
import { dot } from '../core/vec';
import { coneDice, coneOf } from '../core/volcanoes';
import { Cause } from '../core/world';
import type { Vent } from '../view/cones';

let last: { key: unknown; t: number; list: Vent[] } | undefined;
/** Welten ohne dieses Wissen bekommen Vulkane auf Gipfeln, an denen vor kurzem welche entstanden, nie zwei dicht beieinander. */
export function ventsOf(s: Session): Vent[] {
  const { world: w, sphere: S } = s, { height: h, cause, causeT } = w.f, known = (s.nature?.land as { volcano?: Uint8Array } | undefined)?.volcano, key = known ?? h, t = known ? 0 : w.t;
  if (last && last.key === key && last.t === t) return last.list;
  const list: Vent[] = [];
  last = { key, t, list };
  const room = (c: number) => { const ring = new Set([c]); let d = 1e4; for (let k = 0; k < 3; k++) for (const m of [...ring]) for (let q = S.off[m]; q < S.off[m + 1]; q++) ring.add(S.nb[q]); for (const m of ring) if (h[m] <= w.sea) d = Math.min(d, Math.acos(Math.min(1, dot(S.at(c), S.at(m)))) * 6371 - S.spacingKm); return d; };
  if (known) {
    known.forEach((v, c) => { if (v && h[c] > w.sea) list.push({ at: S.at(c), dice: coneDice(c), live: v === 2, cone: coneOf(w.f, c), room: room(c) }); });
    return list;
  }
  const gap = Math.cos((2.6 * S.spacingKm) / 6371);
  for (let c = 0; c < S.n; c++) {
    if (h[c] - w.sea < 700 || w.t - causeT[c] > 15 || (cause[c] !== Cause.Vulkanbogen && cause[c] !== Cause.Hotspot && cause[c] !== Cause.Inselbogen)) continue;
    const dice = coneDice(c);
    if (dice > 0.5) continue;
    let top = true; for (let k = S.off[c]; k < S.off[c + 1]; k++) if (h[S.nb[k]] > h[c]) { top = false; break; }
    const at = S.at(c);
    if (top && list.every((v) => dot(v.at, at) < gap)) list.push({ at, dice: dice * 2, live: dice < 0.38, cone: coneOf(w.f, c), room: room(c) });
  }
  return list;
}
