/** Eingriffe von Hand in die Geschichte. Alle verändern den Stand `A` direkt. */
import type { Vec3 } from '../vec';
import type { Ground } from './ground';
import { addRealm, checkRealm, citiesOf, endWar, handOver, startWar, tie, warOf } from './politics';
import { addCity, room, spread } from './settle';
import { Teller } from './teller';
import { NO_FOLK, NO_REALM, alive, type Age, type City, type Happening } from './types';

function within(G: Ground, d: Vec3, radiusKm: number, each: (c: number) => void) {
  const p = G.S.pos, min = Math.cos(radiusKm / 6371), here = G.S.locate(...d);
  for (const c of G.land) if (c === here || p[c * 3] * d[0] + p[c * 3 + 1] * d[1] + p[c * 3 + 2] * d[2] >= min) each(c);
}
/** Malt Land für ein Reich, NO_REALM gibt es wieder der nächsten Stadt. Städte im gemalten Land wechseln den Herrscher. */
export function paintRealm(A: Age, G: Ground, d: Vec3, radiusKm: number, realm: number) {
  if (realm !== NO_REALM && !(A.realms[realm] && alive(A.realms[realm]))) return;
  const hit = new Set<number>();
  within(G, d, radiusKm, (c) => { A.claim[c] = realm; A.owner[c] = realm === NO_REALM ? A.owner[c] : realm; hit.add(c); });
  if (realm !== NO_REALM) for (const c of A.cities) if (alive(c) && hit.has(c.cell)) handOver(A, c, realm);
  A.dirty = true;
}
export function paintFolk(A: Age, G: Ground, d: Vec3, radiusKm: number, folk: number) {
  within(G, d, radiusKm, (c) => {
    A.folk[c] = folk;
    if (folk === NO_FOLK) A.pop[c] = 0; else A.pop[c] = Math.max(A.pop[c], room(A, G, c, folk) * 0.3);
  });
  for (const c of A.cities) if (alive(c) && A.folk[c.cell] !== NO_FOLK) c.culture = A.folk[c.cell];
  A.dirty = true;
}
/** Nach dem Malen oder Versetzen: Umland, Wege und untergegangene Reiche nachziehen */
export function settleEdit(A: Age, G: Ground): Happening[] {
  const T = new Teller(A);
  for (const r of A.realms) if (alive(r)) checkRealm(A, T, r.id);
  spread(A, G);
  return T.log;
}
export function placeCity(A: Age, G: Ground, cell: number): City {
  const T = new Teller(A), near = A.home[cell] === 65535 ? undefined : A.cities[A.home[cell]], folk = A.folk[cell] !== NO_FOLK ? A.folk[cell] : near?.culture ?? 0;
  if (A.folk[cell] === NO_FOLK) { A.folk[cell] = folk; A.pop[cell] = Math.max(500, room(A, G, cell, folk) * 0.3); }
  const c = addCity(A, G, T, cell, folk, 0), realm = A.owner[cell];
  c.pop = 5000;
  c.realm = realm !== NO_REALM && alive(A.realms[realm]) ? realm : addRealm(A, T, c).id;
  c.under = [[A.year, c.realm]];
  A.dirty = true;
  return c;
}
export const removeCity = (A: Age, id: number) => { A.cities[id].gone = A.year; A.dirty = true; };
export const moveCity = (A: Age, G: Ground, id: number, cell: number) => { A.cities[id].cell = cell; A.cities[id].port = !!G.coast[cell]; A.dirty = true; };
export const giveCity = (A: Age, id: number, realm: number) => {
  const c = A.cities[id], T = new Teller(A);
  handOver(A, c, realm < 0 ? addRealm(A, T, c).id : realm);
  for (let i = 0; i < A.home.length; i++) if (A.home[i] === id) A.claim[i] = NO_REALM;
  A.dirty = true;
};
export function decree(A: Age, what: 'krieg' | 'frieden' | 'bund' | 'handel' | 'trennen', a: number, b: number): Happening[] {
  const T = new Teller(A), t = tie(A, a, b);
  // Auch ein Vertrag setzt voraus, dass die beiden nicht mehr gegeneinander kämpfen
  const makePeace = () => { for (const w of warOf(A, a)) if (w.sides.some((x) => x.includes(a) && !x.includes(b)) && w.sides.some((x) => x.includes(b) && !x.includes(a))) endWar(A, T, w, true); };
  if (what === 'krieg') startWar(A, T, a, b, 'hand', 'So wollte es der Weltenbauer.');
  else if (what === 'frieden') { makePeace(); t.mood = Math.max(t.mood, 0); }
  else if (what === 'trennen') t.pact = undefined;
  else { makePeace(); t.pact = what; t.since = A.year; t.mood = Math.max(t.mood, what === 'bund' ? 50 : 30); T.tell('bund', A.cities[A.realms[a].capital].cell, 2, `{r:${a}} und {r:${b}} schließen ${what === 'bund' ? 'ein Bündnis' : 'einen Handelsvertrag'}.`, [a, b]); }
  return T.log;
}
export { citiesOf };
