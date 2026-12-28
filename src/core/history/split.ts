/** Völker, die lange getrennt leben, entwickeln eigene Sprachen und werden zu eigenen Völkern. Andere gehen in ihren Nachbarn auf. */
import { clamp } from '../vec';
import { km, type Ground } from './ground';
import { compassName, daughterSpeech, folkName } from './peoples';
import { freshColor } from './distinct';
import type { Teller } from './teller';
import { NO_FOLK, NO_REALM, alive, type Age, type Culture } from './types';

/** Mehr Völker zugleich wären auf der Karte nicht mehr zu unterscheiden */
const LIVING = 40;
/** Kennungen werden nie neu vergeben und haben in den Zellen nur ein Byte */
export const MAX_IDS = 200;
/** So viele Jahre muss ein Volk eins gewesen sein und ein Teil für sich gelebt haben */
const TOGETHER = 200, APART = 150;

const lands = new WeakMap<Ground, Int32Array>();
/** Nummer der Landmasse je Zelle, -1 auf dem Wasser */
function masses(G: Ground): Int32Array {
  const known = lands.get(G);
  if (known) return known;
  const { S } = G, id = new Int32Array(S.n).fill(-1);
  let n = 0;
  for (const s of G.land) {
    if (id[s] >= 0) continue;
    const list = [s];
    id[s] = n;
    for (let i = 0; i < list.length; i++) for (let q = S.off[list[i]]; q < S.off[list[i] + 1]; q++) { const m = S.nb[q]; if (id[m] < 0 && !G.wet[m]) { id[m] = n; list.push(m); } }
    n++;
  }
  lands.set(G, id);
  return id;
}

/** Das Volk, von dem alle seine Verwandten abstammen */
export function rootOf(A: Age, k: number): number {
  for (let i = 0; i < 255; i++) { const up = A.cultures[k].from; if (up === undefined || !A.cultures[up]) break; k = up; }
  return k;
}
export const akin = (A: Age, a: number, b: number) => rootOf(A, a) === rootOf(A, b);

/** Macht aus einem Teil eines Volks ein eigenes. `mine` sagt, welche Zellen dazugehören. */
export function branch(A: Age, G: Ground, T: Teller, from: Culture, heart: number, old: number, mine: (c: number) => boolean): Culture {
  const id = A.cultures.length, speech = daughterSpeech(T.r, from.speech), taken = new Set(A.cultures.map((k) => k.name));
  let name = T.r() < 0.5 ? compassName(from.name, G.S.at(old), G.S.at(heart)) : '';
  for (let i = 0; i < 12 && (!name || taken.has(name)); i++) name = folkName(T.r, speech);
  const k: Culture = { id, race: from.race, name, color: freshColor(A.cultures.filter(alive).map((x) => x.color), [from.color], id), speech, faith: from.faith, tech: from.tech, arts: from.arts, from: from.id, since: A.year };
  A.cultures.push(k);
  for (const c of G.land) if (A.folk[c] === from.id && mine(c)) A.folk[c] = id;
  for (const c of A.cities) if (alive(c) && c.culture === from.id && mine(c.cell)) c.culture = id;
  for (const r of A.realms) if (alive(r) && r.culture === from.id && mine(A.cities[r.capital].cell)) r.culture = id;
  delete from.high;
  // Der Adel spricht wie sein Land
  for (const p of A.people ?? []) if (p.folk === from.id && p.at >= 0 && A.realms[p.at].culture === id) { p.folk = id; const h = A.houses![p.house]; if (h.folk === from.id && A.realms.some((r) => alive(r) && r.id === p.at && r.ruler.id === p.id)) h.folk = id; }
  return k;
}

/** Alle zehn Jahre: Wer hat sich auseinandergelebt, wer ist verschwunden? */
export function splitYear(A: Age, G: Ground, T: Teller) {
  const land = masses(G), n = A.cultures.length, all = new Float64Array(n), inRealm = new Map<number, number>(), onLand = new Map<number, number>();
  // Schlüssel aus Reich oder Landmasse und Volk
  const add = (m: Map<number, number>, at: number, k: number, p: number) => { m.set(at * 256 + k, (m.get(at * 256 + k) ?? 0) + p); };
  const put = (c: number, k: number, p: number, realm: number) => { all[k] += p; if (realm !== NO_REALM) add(inRealm, realm, k, p); add(onLand, land[c], k, p); };
  for (const c of G.land) if (A.folk[c] !== NO_FOLK) put(c, A.folk[c], A.pop[c], A.owner[c]);
  const eldest = new Map<number, number>();
  for (const c of A.cities) if (alive(c)) {
    put(c.cell, c.culture, c.pop, c.realm);
    const key = land[c.cell] * 256 + c.culture;
    eldest.set(key, Math.min(eldest.get(key) ?? Infinity, c.founded));
  }
  let living = 0;
  for (const k of A.cultures) {
    if (all[k.id] > 0) { living++; delete k.gone; continue; }
    // Ein eben erst erfundenes Volk hat noch kein Land und ist trotzdem nicht verschwunden
    if (k.gone !== undefined || A.year - (k.since ?? 1) < 50) continue;
    k.gone = A.year;
    const last = A.cities.find((c) => alive(c) && c.under[0]?.[0] !== undefined && akin(A, c.culture, k.id)) ?? A.cities.find(alive);
    if (last) T.tell('volk', last.cell, 2, `Niemand spricht mehr die Sprache der {k:${k.id}}. Die Letzten sind in ihren Nachbarn aufgegangen.`);
  }
  for (const k of A.cultures.slice(0, n)) {
    if (k.gone !== undefined || A.year - (k.since ?? 1) < TOGETHER || living >= LIVING || A.cultures.length >= MAX_IDS) continue;
    const own = A.realms.filter((r) => alive(r) && r.culture === k.id).sort((a, b) => b.pop - a.pop), towns = A.cities.filter((c) => alive(c) && c.culture === k.id).sort((a, b) => b.pop - a.pop);
    if (!towns.length) continue;
    const heart = own.length ? A.cities[own[0].capital].cell : towns[0].cell;
    // Lange Leben halten eine Sprache zusammen, viele Völker nebeneinander auch
    const pace = 0.05 * Math.sqrt(62 / A.races[k.race].life) * (1 - living / LIVING), most = all[k.id];
    const far = (c: number) => clamp(km(G.S, heart, c) / 2200, 0.25, 1.7) * (land[c] === land[heart] ? 1 : 1.5);
    const realm = own.slice(1).find((r) => {
      const c = A.cities[r.capital].cell, share = (inRealm.get(r.id * 256 + k.id) ?? 0) / most;
      return A.year - r.founded >= APART && share > 0.07 && share < 0.75 && T.r() < pace * far(c) * (A.ties[`${Math.min(r.id, own[0].id)}-${Math.max(r.id, own[0].id)}`]?.pact === 'bund' ? 0.5 : 1);
    });
    if (realm) {
      const cell = A.cities[realm.capital].cell, now = branch(A, G, T, k, cell, heart, (c) => A.owner[c] === realm.id), age = Math.round((A.year - realm.founded) / 10) * 10;
      T.tell('volk', cell, 3, `Nach ${age} Jahren im eigenen Reich versteht man in {r:${realm.id}} die Sprache der {k:${k.id}} kaum noch. Die Menschen nennen sich jetzt {k:${now.id}}.`, [realm.id]);
      living++;
      continue;
    }
    const over = towns.find((c, i) => land[c.cell] !== land[heart] && towns.findIndex((x) => land[x.cell] === land[c.cell]) === i
      && A.year - (eldest.get(land[c.cell] * 256 + k.id) ?? A.year) >= APART && (onLand.get(land[c.cell] * 256 + k.id) ?? 0) / most > 0.05 && T.r() < pace * far(c.cell) * 0.8);
    if (!over) {
      // Auch auf demselben Land: Zwischen weit entfernten Städten reißt das Gespräch ab
      const edge = towns.find((c) => land[c.cell] === land[heart] && km(G.S, heart, c.cell) > 1500 && A.year - c.founded >= APART);
      if (!edge || T.r() >= pace * far(edge.cell) * 0.5) continue;
      const near = (c: number) => km(G.S, c, edge.cell) < km(G.S, c, heart), now = branch(A, G, T, k, edge.cell, heart, near);
      T.tell('volk', edge.cell, 3, `Fern der alten Heimat, rund um {c:${edge.id}}, sprechen die {k:${k.id}} längst anders. Sie nennen sich jetzt {k:${now.id}}.`, [edge.realm]);
      living++;
      continue;
    }
    const there = land[over.cell], now = branch(A, G, T, k, over.cell, heart, (c) => land[c] === there);
    T.tell('volk', over.cell, 3, `Jenseits des Meeres, rund um {c:${over.id}}, ist aus der Sprache der {k:${k.id}} eine eigene geworden. Die Menschen dort nennen sich {k:${now.id}}.`, [over.realm]);
    living++;
  }
}
