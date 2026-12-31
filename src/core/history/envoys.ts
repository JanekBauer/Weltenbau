/**
 * Völker am Hof: Lebt in einem Reich neben dem Volk der Herrschenden ein weiteres in großer Zahl, kann es jemanden an den Hof
 * entsenden, der dort ein Amt bekommt. Wer eine Stimme hat, murrt weniger. Wem sie verwehrt wird, der murrt mehr.
 */
import { makeupOf, shares } from './makeup';
import { POSTS } from './me';
import { CHARME, GRAUSAM, GROSSZUEGIG, GUETIG, KLUG, LEIB, MISSTRAUISCH, by, living, nameRef, person, rulerOf, type Person } from './persons';
import { noble } from './dynasty';
import { cityOf } from './politics';
import type { Teller } from './teller';
import { alive, type Age, type Realm } from './types';

/** Volk, seine Vertretung (Nummer der Person), ihr Amt als Platz in `POSTS` und seit wann. Ohne `who` wartet das Volk vergeblich auf einen Sitz. */
export interface Envoy { folk: number; who?: number; post?: number; since: number; /** Hatte schon einmal einen Sitz */ heard?: boolean }
/** Ab diesem Anteil fordert ein Volk eine Stimme, unter dem zweiten verliert es sie wieder. */
export const VOICE = 0.1, SILENT = 0.05;
const MOST = 3;

/** Wie sehr ein fremdes Volk im Reich gärt, verglichen mit einem ohne Forderung */
export const voice = (r: Realm, folk: number): number => { const e = r.envoys?.find((x) => x.folk === folk); return !e ? 1 : e.who === undefined ? 1.25 : 0.85; };

const holds = (A: Age, r: Realm, e: Envoy) => { const p = person(A, e.who); return living(p) && p.at === r.id && r.ruler.id !== p.id; };

/** Leibärzte brauchen Klugheit, nicht Gesundheit. */
const fit = (p: Person, post: number) => p.stats[post === LEIB ? KLUG : post];

export function envoyYear(A: Age, T: Teller) {
  for (const r of A.realms) if (alive(r) && r.envoys) for (const e of r.envoys) if (e.who !== undefined && !holds(A, r, e)) { delete e.who; delete e.post; e.since = A.year; }
  if (A.year % 5) return;
  const all = makeupOf(A);
  for (const r of A.realms) {
    if (!alive(r)) { delete r.envoys; continue; }
    const king = rulerOf(A, r), had = r.envoys ?? [], asks = r.cities < 2 ? [] : shares(all.get(r.id), 'folk').filter(([k, v]) => k !== r.culture && v >= (had.some((e) => e.folk === k) ? SILENT : VOICE)).slice(0, MOST);
    // Wer keinen Sitz mehr hat, bleibt als Gast am Hof
    const list = asks.map(([folk]) => had.find((e) => e.folk === folk) ?? { folk, since: A.year } as Envoy);
    if (list.length) r.envoys = list; else delete r.envoys;
    if (!king) continue;
    for (const e of list) {
      if (e.who !== undefined) continue;
      const has = (i: number) => king.traits.includes(i), kin = A.cultures[e.folk].race === A.cultures[r.culture].race;
      const open = 0.1 + 0.3 * king.stats[KLUG] + 0.2 * king.stats[CHARME] + (kin ? 0.12 : 0) + (has(GUETIG) || has(GROSSZUEGIG) ? 0.2 : 0) - (has(GRAUSAM) ? 0.3 : 0) - (has(MISSTRAUISCH) ? 0.15 : 0);
      if (T.r() > open) continue;
      const p = noble(A, T, e.folk, r.id), free = POSTS.map((_, i) => i).filter((i) => !list.some((x) => x.post === i));
      e.who = p.id; e.post = free.reduce((a, b) => (fit(p, b) > fit(p, a) ? b : a)); e.since = A.year;
      // Nur der erste Sitz ist eine Nachricht, Nachfolger kommen still
      if (r.cities > 4 && !e.heard) T.tell('familie', cityOf(A, r).cell, 1, `Am Hof von {r:${r.id}} bekommen die {k:${e.folk}} eine Stimme: ${nameRef(p)} wird ${by(p, ...POSTS[e.post])}.`, [r.id]);
      e.heard = true;
    }
  }
}
