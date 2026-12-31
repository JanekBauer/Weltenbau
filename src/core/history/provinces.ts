/** Provinzen fassen zwei bis fünf Städte eines Reichs zusammen. Zellen gehören über ihre Stadt dazu (`Age.home`), außer jemand hat sie von Hand gemalt (`Age.county`). */
import { worth } from './sites';
import { runs, type Runs } from '../powers';
import { hashStr, mulberry32 } from '../random';
import { km, type Ground } from './ground';
import { landName } from './peoples';
import type { Teller } from './teller';
import type { Vec3 } from '../vec';
import { layOut } from './layout';
import { room, addCity } from './settle';
import { NO_CITY, NO_FOLK, NO_PROV, NO_REALM, alive, type Age, type City, type Province, type Realm } from './types';

/** So viele Städte verwaltet ein Statthalter höchstens, und so weit reist er dafür (km) */
export const TOWNS = 5;
const REACH = 900;

export const provinceOf = (A: Age, c: City | undefined): Province | undefined => (c?.prov === undefined ? undefined : A.provinces?.[c.prov]);
export const townsOf = (A: Age, id: number): City[] => A.cities.filter((c) => c.prov === id && alive(c));
/** Eine Provinz gehört immer dem Reich, das ihren Hauptort hält. */
export const realmOf = (A: Age, p: Province): Realm => A.realms[A.cities[p.seat].realm];
export const provincesOf = (A: Age, realm: number): Province[] => (A.provinces ?? []).filter((p) => alive(p) && A.cities[p.seat].realm === realm);

/** Provinz einer Zelle oder -1. Gemaltes gilt, solange die Provinz lebt und dem Reich gehört, das hier herrscht. */
export function countyOf(A: Age, c: number): number {
  const realm = A.owner[c], own = A.county?.[c] ?? NO_PROV, p = own === NO_PROV ? undefined : A.provinces?.[own];
  if (realm === NO_REALM) return -1;
  if (p && alive(p) && A.cities[p.seat].realm === realm) return own;
  const t = A.home[c] === NO_CITY ? undefined : A.cities[A.home[c]];
  return t && t.realm === realm && t.prov !== undefined ? t.prov : -1;
}

/** Der Name würfelt für sich, damit neue Provinzen den Lauf der Geschichte nicht verändern. */
function nameFor(A: Age, c: City): string {
  const r = mulberry32(hashStr(`${c.id}/${c.name}/${A.provinces!.length}`)), taken = new Set([...A.provinces!, ...A.realms].map((x) => x.name));
  let n = landName(r, A.cultures[c.culture].speech);
  for (let i = 0; i < 12 && taken.has(n); i++) n = landName(r, A.cultures[c.culture].speech);
  return n;
}
/** Neue Provinz um eine Stadt. Hatte die Stadt früher eine, kehrt deren Name zurück. */
export function foundProvince(A: Age, seat: City): Province {
  const list = (A.provinces ??= []), old = list.find((p) => p.seat === seat.id && !alive(p));
  const p: Province = old ?? { id: list.length, name: nameFor(A, seat), seat: seat.id, since: A.year };
  if (old) delete old.gone; else list.push(p);
  seat.prov = p.id;
  return p;
}

/** Hält fest, was immer gelten muss: Jede Provinz hat einen lebenden Hauptort, und alle ihre Städte dienen demselben Reich. */
export function tidyProvinces(A: Age) {
  if (!A.provinces) return;
  // Eine Stadt auf gemaltem Land gehört zu der Provinz, die dort gemalt ist
  if (A.county) for (const c of A.cities) { const own = A.county[c.cell], p = A.provinces[own]; if (alive(c) && p && alive(p) && A.cities[p.seat].realm === c.realm) c.prov = own; }
  const towns: City[][] = A.provinces.map(() => []);
  for (const c of A.cities) if (c.prov !== undefined) { if (alive(c) && towns[c.prov]) towns[c.prov].push(c); else delete c.prov; }
  for (const p of A.provinces) {
    const own = towns[p.id];
    if (!own.length) { p.gone ??= A.year; continue; }
    delete p.gone;
    if (!own.some((c) => c.id === p.seat)) p.seat = own.reduce((a, b) => (b.pop > a.pop ? b : a)).id;
    const realm = A.cities[p.seat].realm;
    for (const c of own) if (c.realm !== realm) delete c.prov;
  }
}

/** Ordnet Städte ohne Provinz ein und teilt Reiche neu auf, deren Provinzen aus der Form geraten sind. `on` ohne `provinzen`: nur aufräumen. */
export function provinceYear(A: Age, G: Ground, T: Teller, on: Runs = runs()) {
  tidyProvinces(A);
  if (!on('provinzen')) return;
  const first = !A.provinces, loose = A.cities.filter((c) => alive(c) && c.prov === undefined).sort((a, b) => b.pop - a.pop);
  A.provinces ??= [];
  if (!first) {
    const size = A.provinces.map(() => 0);
    for (const c of A.cities) if (alive(c) && c.prov !== undefined) size[c.prov]++;
    for (const c of loose) {
      let best: Province | undefined, d = REACH;
      for (const p of A.provinces) {
        if (!alive(p) || size[p.id] >= TOWNS || A.cities[p.seat].realm !== c.realm) continue;
        const e = km(G.S, A.cities[p.seat].cell, c.cell);
        if (e < d) { d = e; best = p; }
      }
      if (best) { c.prov = best.id; size[best.id]++; continue; }
      const n = foundProvince(A, c);
      size[n.id] = 1;
      // Mit dem Reich selbst entsteht seine erste Provinz, das muss niemand eigens berichten
      if (A.realms[c.realm].founded !== A.year) T.tell('stadt', c.cell, 1, `Rund um {c:${c.id}} entsteht die Provinz {v:${n.id}}.`, [c.realm]);
    }
  }
  if (first ? loose.length : A.year % 20 === 0) reform(A, G);
}
/** Teilt jedes Reich neu auf, wenn das deutlich besser gelingt als bisher. Von Hand geformte Provinzen und Reiche mit Lehen bleiben, wie sie sind. */
function reform(A: Age, G: Ground) {
  const towns = new Map<number, City[]>(), bound = new Set(A.cities.filter((c) => alive(c) && c.lord !== undefined).map((c) => c.realm));
  for (const c of A.cities) if (alive(c) && !bound.has(c.realm) && !provinceOf(A, c)?.fixed) { const l = towns.get(c.realm); if (l) l.push(c); else towns.set(c.realm, [c]); }
  for (const groups of layOut(A, G, [...towns.values()])) {
    // Jede neue Provinz erbt Namen und Nummer der alten, aus der die meisten ihrer Leute kommen
    const claims = groups.flatMap((g, i) => { const m = new Map<number, number>(); for (const c of g) if (c.prov !== undefined) m.set(c.prov, (m.get(c.prov) ?? 0) + c.pop + (A.provinces![c.prov].seat === c.id ? 1e9 : 0)); return [...m].map(([p, v]) => ({ i, p, v })); }).sort((a, b) => b.v - a.v || a.p - b.p);
    const heir = new Map<number, number>(), used = new Set<number>();
    for (const { i, p } of claims) if (!heir.has(i) && !used.has(p)) { heir.set(i, p); used.add(p); }
    for (const g of groups) for (const c of g) delete c.prov;
    groups.forEach((g, i) => {
      const p = heir.has(i) ? A.provinces![heir.get(i)!] : foundProvince(A, g.reduce((a, b) => (b.pop > a.pop ? b : a)));
      for (const c of g) c.prov = p.id;
    });
  }
  tidyProvinces(A);
}

/* ---------- Von Hand ---------- */

/** Legt eine Stadt in eine andere Provinz desselben Reichs, ohne Ziel bekommt sie eine eigene. */
export function moveTown(A: Age, city: number, to?: number): Province | undefined {
  const c = A.cities[city], p = to === undefined ? undefined : A.provinces?.[to];
  if (!alive(c) || (to !== undefined && (!p || !alive(p) || A.cities[p.seat].realm !== c.realm))) return undefined;
  if (p && c.prov === p.id) return p;
  // Auch was übrig bleibt, ist von Hand geformt. Sonst ginge der Rest im nächsten runden Jahr gleich in der neuen Provinz auf.
  const old = provinceOf(A, c), land = old && A.county;
  if (old) old.fixed = true;
  delete c.prov;
  // Gemaltes Umland zieht mit der Stadt um
  const mine: number[] = [];
  if (land) for (let i = 0; i < land.length; i++) if (land[i] === old.id && A.home[i] === c.id) { mine.push(i); land[i] = NO_PROV; }
  // Ohne ihren Hauptort sucht sich die alte Provinz sofort einen neuen, sonst könnte die Stadt sie gleich wiederbeleben
  tidyProvinces(A);
  if (p) c.prov = p.id;
  const now = p ?? foundProvince(A, c);
  now.fixed = true;
  for (const i of mine) land![i] = now.id;
  return now;
}
/** Alle Städte von `from` kommen zu `to`. */
export function joinProvinces(A: Age, from: number, to: number) {
  const a = A.provinces?.[from], b = A.provinces?.[to];
  if (!a || !b || a === b || realmOf(A, a) !== realmOf(A, b)) return;
  for (const c of townsOf(A, from)) c.prov = to;
  if (A.county) for (let i = 0; i < A.county.length; i++) if (A.county[i] === from) A.county[i] = to;
  b.fixed = true;
  tidyProvinces(A);
}

/** Schreibt fest, welches Land eine Provinz gerade hat. Danach ändert nur noch der Pinsel daran etwas. */
function freeze(A: Age, ids: Set<number>) {
  const land = (A.county ??= new Uint16Array(A.home.length).fill(NO_PROV));
  for (let i = 0; i < land.length; i++) { const p = countyOf(A, i); if (ids.has(p)) land[i] = p; }
  for (const id of ids) A.provinces![id].fixed = true;
}
/**
 * Malt Land für eine Provinz, NO_PROV gibt es wieder der Stadt, zu der es gehört. Gemalt wird nur im eigenen Reich.
 * Liefert, wie viele Zellen der Pinsel getroffen hat.
 */
export function paintProvince(A: Age, G: Ground, d: Vec3, radiusKm: number, id: number): number {
  const p = A.provinces?.[id];
  if (id !== NO_PROV && !(p && alive(p))) return 0;
  const S = G.S, min = Math.cos(radiusKm / 6371), here = S.locate(...d), realm = p && realmOf(A, p).id, hit: number[] = [], touched = new Set<number>(p ? [id] : []);
  for (const c of G.land) if ((c === here || S.pos[c * 3] * d[0] + S.pos[c * 3 + 1] * d[1] + S.pos[c * 3 + 2] * d[2] >= min) && A.owner[c] !== NO_REALM && (!p || A.owner[c] === realm)) {
    const was = countyOf(A, c);
    hit.push(c);
    if (was >= 0) touched.add(was);
  }
  if (!hit.length || (!p && !A.county)) return hit.length;
  if (p) freeze(A, touched);
  const on = new Set(hit);
  for (const c of hit) A.county![c] = id;
  if (p) for (const c of A.cities) if (alive(c) && on.has(c.cell)) c.prov = id;
  return hit.length;
}
/** Beginnt eine leere Provinz im Reich, das an dieser Stelle herrscht. Ihren Hauptort bekommt sie mit `closeProvince`, wenn der Strich zu Ende ist. */
export function openProvince(A: Age, cell: number): Province | undefined {
  const realm = A.owner[cell];
  if (realm === NO_REALM || !alive(A.realms[realm])) return undefined;
  const list = (A.provinces ??= []), lead = A.cities[A.home[cell]], near = lead && lead.realm === realm ? lead : A.cities[A.realms[realm].capital], p: Province = { id: list.length, name: nameFor(A, near), seat: near.id, since: A.year, fixed: true };
  list.push(p);
  return p;
}
/** Eine gemalte Provinz ohne Stadt bekommt eine neue am besten Platz. Liefert sie, falls eine entstand. */
export function closeProvince(A: Age, G: Ground, T: Teller, id: number): City | undefined {
  const p = A.provinces?.[id], own = p ? townsOf(A, id) : [];
  if (!p || !A.county) return undefined;
  if (own.length) { if (!own.some((c) => c.id === p.seat)) p.seat = own.reduce((a, b) => (b.pop > a.pop ? b : a)).id; return undefined; }
  const realm = A.cities[p.seat].realm, taken = new Set(A.cities.filter(alive).map((c) => c.cell)), folkAt = (c: number) => (A.folk[c] === NO_FOLK ? A.realms[realm].culture : A.folk[c]);
  let best = -1, most = -1;
  for (const c of G.land) if (A.county[c] === id && A.owner[c] === realm && !taken.has(c)) {
    let edge = 0;
    for (let q = G.S.off[c]; q < G.S.off[c + 1]; q++) if (A.county[G.S.nb[q]] !== id && !G.wet[G.S.nb[q]]) edge++;
    const v = (room(A, G, c, folkAt(c)) + 1) * (0.6 + worth(G, c)) * (1 - 0.12 * edge);
    if (v > most) { most = v; best = c; }
  }
  if (best < 0) return undefined;
  const folk = folkAt(best);
  if (A.folk[best] === NO_FOLK) { A.folk[best] = folk; A.pop[best] = Math.max(500, room(A, G, best, folk) * 0.3); }
  const c = addCity(A, G, T, best, folk, realm);
  c.pop = 3000; c.prov = id; p.seat = c.id;
  A.dirty = true;
  T.tell('stadt', best, 1, `Als Hauptort der neuen Provinz {v:${id}} entsteht {c:${c.id}}.`, [realm]);
  return c;
}
