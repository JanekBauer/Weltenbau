/** Provinzen fassen zwei bis fünf Städte eines Reichs zusammen. Zellen gehören über ihre Stadt dazu (`Age.home`). */
import { runs, type Runs } from '../powers';
import { hashStr, mulberry32 } from '../random';
import { km, type Ground } from './ground';
import { landName } from './peoples';
import type { Teller } from './teller';
import { alive, type Age, type City, type Province, type Realm } from './types';

/** So viele Städte verwaltet ein Statthalter höchstens, und so weit reist er dafür (km) */
export const TOWNS = 5;
const REACH = 900;

export const provinceOf = (A: Age, c: City | undefined): Province | undefined => (c?.prov === undefined ? undefined : A.provinces?.[c.prov]);
export const townsOf = (A: Age, id: number): City[] => A.cities.filter((c) => c.prov === id && alive(c));
/** Eine Provinz gehört immer dem Reich, das ihren Hauptort hält. */
export const realmOf = (A: Age, p: Province): Realm => A.realms[A.cities[p.seat].realm];
export const provincesOf = (A: Age, realm: number): Province[] => (A.provinces ?? []).filter((p) => alive(p) && A.cities[p.seat].realm === realm);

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

/** Ordnet Städte ohne Provinz ein und legt winzige Provinzen zusammen. `on` ohne `provinzen`: nur aufräumen. */
export function provinceYear(A: Age, G: Ground, T: Teller, on: Runs = runs()) {
  tidyProvinces(A);
  if (!on('provinzen')) return;
  const first = !A.provinces, loose = A.cities.filter((c) => alive(c) && c.prov === undefined).sort((a, b) => b.pop - a.pop);
  A.provinces ??= [];
  if (!loose.length && A.year % 10) return;
  const size = A.provinces.map(() => 0);
  for (const c of A.cities) if (alive(c) && c.prov !== undefined) size[c.prov]++;
  const nearest = (c: City, room: number, not = -1) => {
    let best: Province | undefined, d = REACH;
    for (const p of A.provinces!) {
      if (!alive(p) || p.id === not || size[p.id] > room || A.cities[p.seat].realm !== c.realm) continue;
      const e = km(G.S, A.cities[p.seat].cell, c.cell);
      if (e < d) { d = e; best = p; }
    }
    return best;
  };
  for (const c of loose) {
    const p = nearest(c, TOWNS - 1);
    if (p) { c.prov = p.id; size[p.id]++; continue; }
    const n = foundProvince(A, c);
    size[n.id] = 1;
    // Mit dem Reich selbst entsteht seine erste Provinz, das muss niemand eigens berichten
    if (!first && A.realms[c.realm].founded !== A.year) T.tell('stadt', c.cell, 1, `Rund um {c:${c.id}} entsteht die Provinz {v:${n.id}}.`, [c.realm]);
  }
  // Alle zehn Jahre: Eine kleine Provinz geht in einer Nachbarprovinz auf, die noch Platz hat. Von Hand geformte bleiben.
  if (A.year % 10 === 0) for (const p of A.provinces) if (alive(p) && !p.fixed && size[p.id] < 3 && size[p.id] && A.year - p.since >= 30) {
    const c = A.cities[p.seat], to = A.realms[c.realm].capital === c.id ? undefined : nearest(c, TOWNS - size[p.id], p.id);
    if (to) { for (const x of townsOf(A, p.id)) x.prov = to.id; size[to.id] += size[p.id]; size[p.id] = 0; p.gone = A.year; }
  }
}

/* ---------- Von Hand ---------- */

/** Legt eine Stadt in eine andere Provinz desselben Reichs, ohne Ziel bekommt sie eine eigene. */
export function moveTown(A: Age, city: number, to?: number): Province | undefined {
  const c = A.cities[city], p = to === undefined ? undefined : A.provinces?.[to];
  if (!alive(c) || (to !== undefined && (!p || !alive(p) || A.cities[p.seat].realm !== c.realm))) return undefined;
  if (p && c.prov === p.id) return p;
  // Auch was übrig bleibt, ist von Hand geformt. Sonst ginge der Rest im nächsten runden Jahr gleich in der neuen Provinz auf.
  const old = provinceOf(A, c);
  if (old) old.fixed = true;
  delete c.prov;
  // Ohne ihren Hauptort sucht sich die alte Provinz sofort einen neuen, sonst könnte die Stadt sie gleich wiederbeleben
  tidyProvinces(A);
  if (p) c.prov = p.id;
  const now = p ?? foundProvince(A, c);
  now.fixed = true;
  return now;
}
/** Alle Städte von `from` kommen zu `to`. */
export function joinProvinces(A: Age, from: number, to: number) {
  const a = A.provinces?.[from], b = A.provinces?.[to];
  if (!a || !b || a === b || realmOf(A, a) !== realmOf(A, b)) return;
  for (const c of townsOf(A, from)) c.prov = to;
  b.fixed = true;
  tidyProvinces(A);
}
