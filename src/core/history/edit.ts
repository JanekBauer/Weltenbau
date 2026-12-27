/** Eingriffe von Hand in die Geschichte. Alle verändern den Stand `A` direkt. */
import type { Vec3 } from '../vec';
import type { Ground } from './ground';
import { faithName, folkName, newSpeech } from './peoples';
import { addRealm, checkRealm, citiesOf, endLost, endWar, handOver, realmColor, startWar, tie, warOf } from './politics';
import { crownKin, found } from './dynasty';
import { nameRef, rulerOf } from './persons';
import { addCity, room, spread } from './settle';
import { Teller } from './teller';
import { NO_FOLK, NO_REALM, alive, type Age, type City, type Culture, type Happening, type War } from './types';

/** Die Zellwerte haben für Völker nur ein Byte, und die Farben sollen unterscheidbar bleiben */
export const MAX_FOLK = 250;
/** Ein neues Volk, noch ohne Land. Ohne Namen bekommt es einen in seiner Sprache. */
export function addFolk(A: Age, race: number, name = '', color = ''): Culture {
  const T = new Teller(A), id = A.cultures.length, speech = newSpeech(T.r, A.races[race]), taken = A.faiths.map((f) => f.name);
  A.faiths.push({ id: A.faiths.length, name: faithName(T.r, taken), color: realmColor(A.faiths.length * 5 + 2), since: A.year });
  const best = Math.max(0.1, ...A.cultures.map((k) => k.tech * 0.8));
  const k: Culture = { id, race, name: name || folkName(T.r, speech), color: color || realmColor(id * 4 + 1), speech, faith: A.faiths.length - 1, tech: best, since: A.year };
  A.cultures.push(k);
  return k;
}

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
  endLost(A, T);
  spread(A, G);
  return T.log;
}
/** `folk` gilt, wenn hier und ringsum noch niemand lebt. Mit `own` gründet die Stadt auch in fremdem Land ein eigenes Reich. */
export function placeCity(A: Age, G: Ground, cell: number, prefer = 0, own = false): City {
  const T = new Teller(A), near = A.home[cell] === 65535 ? undefined : A.cities[A.home[cell]], folk = A.folk[cell] !== NO_FOLK ? A.folk[cell] : near?.culture ?? (A.cultures[prefer] ? prefer : 0);
  if (A.folk[cell] === NO_FOLK) { A.folk[cell] = folk; A.pop[cell] = Math.max(500, room(A, G, cell, folk) * 0.3); }
  const c = addCity(A, G, T, cell, folk, 0), realm = A.owner[cell];
  c.pop = 5000;
  c.realm = !own && realm !== NO_REALM && alive(A.realms[realm]) ? realm : addRealm(A, T, c).id;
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
/** `allies`: Verbündete dürfen selbst entscheiden, ob sie mitkämpfen */
export function decree(A: Age, what: 'krieg' | 'frieden' | 'bund' | 'handel' | 'trennen', a: number, b: number, allies = true): Happening[] {
  const T = new Teller(A), t = tie(A, a, b);
  // Auch ein Vertrag setzt voraus, dass die beiden nicht mehr gegeneinander kämpfen
  const makePeace = () => { for (const w of warOf(A, a)) if (w.sides.some((x) => x.includes(a) && !x.includes(b)) && w.sides.some((x) => x.includes(b) && !x.includes(a))) endWar(A, T, w, true); };
  if (what === 'krieg') { if (!warOf(A, a).some((w) => w.sides.flat().includes(b))) startWar(A, T, a, b, 'hand', 'So wollte es der Weltenbauer.', undefined, allies); }
  else if (what === 'frieden') { makePeace(); t.mood = Math.max(t.mood, 0); }
  else if (what === 'trennen') t.pact = undefined;
  else { makePeace(); t.pact = what; t.since = A.year; t.mood = Math.max(t.mood, what === 'bund' ? 50 : 30); T.tell('bund', A.cities[A.realms[a].capital].cell, 2, `{r:${a}} und {r:${b}} schließen ${what === 'bund' ? 'ein Bündnis' : 'einen Handelsvertrag'}.`, [a, b]); }
  return T.log;
}
/** Eine Seite erobert eine Stadt der anderen. */
export function conquer(A: Age, war: number, city: number): Happening[] {
  const T = new Teller(A), w = A.wars[war], c = A.cities[city], side = w.sides[0].includes(c.realm) ? 1 : 0, to = w.sides[side][0], from = c.realm;
  if (w.end !== undefined || !w.sides[1 - side].includes(from) || !alive(c) || !alive(A.realms[to])) return [];
  const foe = A.realms[from], capital = foe.capital === city;
  w.battles.push({ year: A.year, cell: c.cell, won: side as 0 | 1 });
  w.score += side ? -1 : 1;
  handOver(A, c, to);
  for (let i = 0; i < A.home.length; i++) if (A.home[i] === city) A.claim[i] = NO_REALM;
  T.tell('schlacht', c.cell, capital ? 2 : 1, `{r:${to}} erobert {c:${city}}${capital ? `, die Hauptstadt von {r:${from}}` : ` von {r:${from}}`}.`, [to, from]);
  checkRealm(A, T, from, to);
  endLost(A, T);
  A.dirty = true;
  return T.log;
}
/** Beendet einen Krieg mit dem gewünschten Ausgang: 0 Angreifer, 1 Verteidiger, sonst unentschieden. */
export function settleWar(A: Age, war: number, winner: 0 | 1 | null): Happening[] {
  const T = new Teller(A), w: War = A.wars[war];
  if (winner !== null) w.score = (winner ? -1 : 1) * Math.max(1, Math.abs(w.score));
  endWar(A, T, w, winner === null);
  return T.log;
}
/** Setzt einen Nachfolger ein, aus demselben oder aus einem neuen Haus. */
export function crown(A: Age, realm: number, sameHouse: boolean): Happening[] {
  const T = new Teller(A), r = A.realms[realm], last = rulerOf(A, r), name = last ? nameRef(last) : r.ruler.name, p = sameHouse ? crownKin(A, T, r) : found(A, T, r);
  T.tell('herrscher', A.cities[r.capital].cell, 2, `In {r:${realm}} folgt ${nameRef(p)}${sameHouse ? '' : ` aus dem Haus {h:${p.house}}`} auf ${name}.`, [realm]);
  return T.log;
}
/** Eigener Eintrag in der Chronik. Geschweifte Klammern stehen dort für Verweise und fallen deshalb weg. */
export const note = (A: Age, text: string, weight: number, cell: number, realms: number[]): Happening[] => [{ year: A.year, kind: 'hand', text: text.replace(/[{}]/g, ''), cell, realms, weight }];
export { citiesOf };
