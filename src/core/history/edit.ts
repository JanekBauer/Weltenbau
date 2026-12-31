/** Eingriffe von Hand in die Geschichte. Alle verändern den Stand `A` direkt. */
import { HAVEN, reasons } from './sites';
import { runs, type Power } from '../powers';
import type { Vec3 } from '../vec';
import type { Ground } from './ground';
import { seed } from './lore';
import { faithName, folkName, newSpeech } from './peoples';
import { addRealm, checkRealm, citiesOf, endLost, endWar, handOver, realmColor, startWar, tie, warOf } from './politics';
import { crownKin, enthrone, ensure, found, kill, mourn, noble, view, wed } from './dynasty';
import { addHouse, addPerson, ageOf, by, grown, grownAt, lifeOf, living, mateOf, nameRef, person, rulerOf, seatOf, type House, type Person } from './persons';
import { provinceYear } from './provinces';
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
  seed(k, A.year);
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
  // Nach Rückgängig kann das gewählte Volk fehlen
  if (folk !== NO_FOLK && !A.cultures[folk]) return;
  within(G, d, radiusKm, (c) => {
    A.folk[c] = folk;
    if (folk === NO_FOLK) A.pop[c] = 0; else A.pop[c] = Math.max(A.pop[c], room(A, G, c, folk) * 0.3);
  });
  for (const c of A.cities) if (alive(c) && A.folk[c.cell] !== NO_FOLK) c.culture = A.folk[c.cell];
  A.dirty = true;
}
/** Siedelt ein Volk an einer Stelle an, so wie die ersten Stämme beginnen: auf dieser Zelle und ihren Nachbarn. */
export function settleFolk(A: Age, G: Ground, cell: number, folk: number): Happening[] {
  if (!A.cultures[folk] || G.wet[cell]) return [];
  const T = new Teller(A), { S } = G, k = A.cultures[folk], ring = [cell, ...S.nb.slice(S.off[cell], S.off[cell + 1])].filter((c) => !G.wet[c]), first = !A.folk.includes(folk);
  // Auch in kargem Land überlebt die erste Generation, danach entscheidet der Boden
  for (const c of ring) { A.folk[c] = folk; A.pop[c] = Math.max(A.pop[c], room(A, G, c, folk) * 0.35, 200); }
  const here = new Set(ring);
  for (const c of A.cities) if (alive(c) && here.has(c.cell)) c.culture = folk;
  delete k.gone;
  A.dirty = true;
  T.tell('volk', cell, first ? 2 : 1, first ? `Die {k:${folk}} (${A.races[k.race].name}) werden sesshaft.` : `Die {k:${folk}} siedeln in einer neuen Gegend.`);
  return T.log;
}
/** Nach dem Malen oder Versetzen: Umland, Wege und untergegangene Reiche nachziehen */
export function settleEdit(A: Age, G: Ground, self?: readonly Power[]): Happening[] {
  const T = new Teller(A);
  for (const r of A.realms) if (alive(r)) checkRealm(A, T, r.id);
  endLost(A, T);
  spread(A, G);
  provinceYear(A, G, T, runs(self));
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
export const moveCity = (A: Age, G: Ground, id: number, cell: number) => { A.cities[id].cell = cell; A.cities[id].port = G.haven[cell] >= HAVEN; A.cities[id].why = reasons(G, cell); A.dirty = true; };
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
/** Läuft der Krieg noch und hat sich um die Stadt seither nichts getan, kann eine Schlacht auch anders ausgegangen sein. */
export function canRewrite(A: Age, war: number, at: number): boolean {
  const w = A.wars[war], b = w?.battles[at], t = b?.told;
  if (!t || w.end !== undefined) return false;
  const side = w.sides.findIndex((s) => s.includes(t.who[0])), c = A.cities[t.city];
  return side >= 0 && w.sides[1 - side].includes(t.who[1]) && t.who.every((r) => alive(A.realms[r])) && alive(c) && c.cell === b.cell && c.realm === t.who[b.won === side ? 0 : 1]
    && !A.wars.some((x) => x.battles.some((y, i) => y.cell === b.cell && (x === w ? i > at : y.year > b.year)));
}
/** Schreibt eine nachgespielte Schlacht in die Geschichte. `winner`: 0 Angreifer, 1 Verteidiger der Stadt. */
export function rewrite(A: Age, war: number, at: number, winner: 0 | 1, lost: [number, number]): Happening[] {
  if (!canRewrite(A, war, at)) return [];
  const T = new Teller(A), w = A.wars[war], b = w.battles[at], t = b.told!, c = A.cities[t.city], side = w.sides[0].includes(t.who[0]) ? 0 : 1, before = b.won === side ? 0 : 1;
  t.who.forEach((r, i) => { A.realms[r].army = Math.max(10, A.realms[r].army + t.lost[i] - lost[i]); });
  w.dead = Math.max(0, w.dead + lost[0] + lost[1] - t.lost[0] - t.lost[1]);
  t.lost = [...lost];
  if (winner === before) return [];
  b.won = (winner ? 1 - side : side) as 0 | 1;
  w.score += (side ? -1 : 1) * (winner ? -1.4 : 1.4);
  const last = c.under.at(-1);
  if (winner && last && c.under.length > 1 && last[0] === b.year && last[1] === t.who[0]) c.under.pop();
  c.realm = t.who[winner];
  if (c.under.at(-1)?.[1] !== c.realm) c.under.push([A.year, c.realm]);
  for (let i = 0; i < A.home.length; i++) if (A.home[i] === c.id) A.claim[i] = NO_REALM;
  T.tell('schlacht', c.cell, 2, winner ? `{c:${c.id}} hält stand. {r:${t.who[1]}} wirft {r:${t.who[0]}} zurück.` : `{r:${t.who[0]}} erobert {c:${c.id}} von {r:${t.who[1]}}.`, [...t.who]);
  for (const r of t.who) checkRealm(A, T, r, t.who[winner]);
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
/* ---------- Personen ---------- */

const home = (A: Age, p: Person) => { const r = A.realms[p.at] && alive(A.realms[p.at]) ? A.realms[p.at] : A.realms.find(alive); return { cell: r ? A.cities[r.capital].cell : 0, realms: r ? [r.id] : [] }; };
/** Ändert eine Person und zieht nach, was davon in ihrem Amt steht. */
export function shape(A: Age, id: number, job: (p: Person) => void) {
  ensure(A);
  const p = person(A, id);
  if (!p) return;
  job(p);
  for (const r of A.realms) if (alive(r) && (r.ruler.id === id || r.ruler.regent === id)) view(A, r);
}
/** Setzt eine lebende Person auf einen Thron. */
export function crownPerson(A: Age, realm: number, id: number): Happening[] {
  ensure(A);
  const T = new Teller(A), r = A.realms[realm], p = person(A, id), last = rulerOf(A, r);
  if (!living(p) || !alive(r) || last === p) return [];
  const old = seatOf(A, p);
  enthrone(A, T, r, p);
  // Wer den Thron wechselt, hinterlässt den alten seiner Familie
  if (old && old !== r) crownKin(A, T, old);
  T.tell('herrscher', A.cities[r.capital].cell, 2, `In {r:${realm}} folgt ${nameRef(p)} aus dem Haus {h:${p.house}}${last ? ` auf ${nameRef(last)}` : ''}.`, [realm]);
  return T.log;
}
/** `mate` ohne Wert: jemand aus einem kleinen Haus im eigenen Land */
export function marry(A: Age, id: number, mate?: number): Happening[] {
  ensure(A);
  const T = new Teller(A), p = person(A, id);
  if (!living(p) || !grown(A, p)) return [];
  const q = mate === undefined ? noble(A, T, p.folk, p.at, p.sex ? 0 : 1, Math.min(0.7, Math.max(grownAt(lifeOf(A, p)) / lifeOf(A, p) + 0.03, ageOf(A, p) / lifeOf(A, p)))) : person(A, mate);
  if (!living(q) || q === p) return [];
  const { cell, realms } = home(A, p), from = q.at;
  wed(A, p, q);
  T.tell('familie', cell, 2, `${nameRef(p)} heiratet ${nameRef(q)} aus dem Haus {h:${q.house}}.`, [...new Set([...realms, ...(from >= 0 && alive(A.realms[from]) ? [from] : [])])]);
  return T.log;
}
/** Eine Person stirbt, und die Nachfolge wird sofort geregelt. */
export function endLife(A: Age, G: Ground | undefined, id: number): Happening[] {
  ensure(A);
  const T = new Teller(A), p = person(A, id);
  if (!living(p)) return [];
  const { cell, realms } = home(A, p), seat = seatOf(A, p);
  kill(A, p, 'nach dem Willen des Weltenbauers');
  T.tell(seat ? 'herrscher' : 'familie', cell, seat ? 2 : 1, `${nameRef(p)}${seat ? ` von {r:${seat.id}}` : ''} stirbt mit ${ageOf(A, p)} Jahren.`, realms);
  mourn(A, G, T);
  return T.log;
}
/** Ein Kind für diese Person, vom Ehepartner oder außer der Ehe */
export function bear(A: Age, id: number): Happening[] {
  ensure(A);
  const T = new Teller(A), p = person(A, id);
  if (!living(p) || !grown(A, p)) return [];
  const m = mateOf(A, p), other = m && m.sex !== p.sex ? m : undefined, dad = p.sex ? other : p, mom = p.sex ? p : other, c = addPerson(A, T, { folk: p.folk, house: p.house, born: A.year, at: p.at, dad, mom }), { cell, realms } = home(A, p);
  T.tell('familie', cell, 1, `${nameRef(p)} bekommt ${c.sex ? 'eine Tochter' : 'einen Sohn'}: ${nameRef(c)}.`, realms);
  return T.log;
}
/** Eine Person gründet ihr eigenes Haus. Die Kinder kommen mit. */
export function foundHouse(A: Age, id: number, name = '', color = ''): Happening[] {
  ensure(A);
  const T = new Teller(A), p = person(A, id);
  if (!living(p)) return [];
  const h: House = addHouse(A, T, p.folk, color || realmColor(A.houses!.length * 3 + 7), { from: p.house, first: p.id, ...(name ? { name } : {}) }), old = p.house, { cell, realms } = home(A, p);
  const move = (x: Person) => { x.house = h.id; for (const c of A.people!) if ((c.dad === x.id || c.mom === x.id) && c.house === old && living(c)) move(c); };
  move(p);
  for (const r of A.realms) if (alive(r) && r.ruler.id !== undefined) view(A, r);
  T.tell('familie', cell, 2, `${nameRef(p)} gründet ${by(p, 'sein', 'ihr')} eigenes Haus: {h:${h.id}}.`, realms);
  return T.log;
}
/** Eigener Eintrag in der Chronik. Geschweifte Klammern stehen dort für Verweise und fallen deshalb weg. */
export const note = (A: Age, text: string, weight: number, cell: number, realms: number[]): Happening[] => [{ year: A.year, kind: 'hand', text: text.replace(/[{}]/g, ''), cell, realms, weight }];
export { citiesOf };
