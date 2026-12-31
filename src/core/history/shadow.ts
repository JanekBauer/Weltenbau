/** Was im Verborgenen geschieht: Piraten lauern Schiffen auf, Reiche schicken einander Spione. */
import { clamp } from '../vec';
import { km, type Ground } from './ground';
import { ARTS, gifts, knows, ready, setArt } from './lore';
import { played } from './me';
import { WHY, hasWater } from './sites';
import { personName } from './peoples';
import { addRealm, citiesOf, cityOf, tie } from './politics';
import { foundProvince } from './provinces';
import { addCity } from './settle';
import { phrase, Teller } from './teller';
import { atWar } from './trade';
import { NO_FOLK, NO_REALM, alive, type Age, type Happening, type Nest, type Realm, type Route } from './types';

/** So weit fahren Piraten von ihrem Nest aus, in km */
export const HUNT = 900;
const NESTS = 6;

const seas = new WeakMap<Ground, Map<number, Uint8Array>>();
/** Meer in Reichweite eines Nests */
function reach(G: Ground, cell: number): Uint8Array {
  let all = seas.get(G);
  if (!all) seas.set(G, (all = new Map()));
  let mask = all.get(cell);
  if (!mask) { mask = new Uint8Array(G.S.n); for (let c = 0; c < mask.length; c++) if (G.wet[c] && km(G.S, c, cell) < HUNT) mask[c] = 1; all.set(cell, mask); }
  return mask;
}
const passing = (G: Ground, n: Nest, r: Route) => { const m = reach(G, n.cell); return r.cells.some((c) => m[c]); };
/** Kriegsschiffe, die ein Reich aufbieten kann */
const fleet = (A: Age, r: Realm) => Math.sqrt(Math.max(0, r.army)) * 0.07 * gifts(A.cultures[r.culture]).sail * (A.cities.some((c) => alive(c) && c.realm === r.id && c.port) ? 1 : 0.1);

const BAYS = ['Bucht', 'Klippe', 'Lagune', 'Insel', 'Höhle', 'Brandung', 'Grotte', 'Sandbank', 'Landzunge', 'Förde', 'Reede'], HOW = ['Schwarze', 'Rote', 'Krumme', 'Verlorene', 'Stille', 'Tote', 'Salzige', 'Blutige', 'Graue', 'Lange', 'Neblige', 'Vergessene'];
export function addNest(A: Age, T: Teller, cell: number, ships = 6): Nest {
  const taken = new Set((A.nests ?? []).map((n) => n.name)), folk = A.folk[cell] !== NO_FOLK ? A.folk[cell] : A.cities.find(alive)?.culture ?? 0;
  let name = '';
  for (let i = 0; i < 30 && (!name || taken.has(name)); i++) name = `${T.pick(HOW)} ${T.pick(BAYS)}`;
  const n: Nest = { id: (A.nests ??= []).length, name, cell, captain: A.cultures[folk] ? personName(T.r, A.cultures[folk].speech) : 'Namenlos', since: A.year, ships, loot: 0 };
  A.nests.push(n);
  return n;
}

/** Ein Ort für ein neues Nest: Küste an einem reichen Seeweg, möglichst weit weg von Städten */
function hideout(A: Age, G: Ground, T: Teller): number {
  const rich = A.routes.filter((r) => r.sea && r.worth > 3 && r.cells.length > 2).sort((a, b) => b.worth - a.worth).slice(0, 40);
  if (!rich.length) return -1;
  const at = T.pick(rich), mid = at.cells[Math.floor(at.cells.length / 2)], towns = A.cities.filter(alive);
  let best = -1, most = 120;
  for (let i = 0; i < 400; i++) {
    const c = G.land[Math.floor(T.r() * G.land.length)];
    if (!G.coast[c] || km(G.S, c, mid) > HUNT * 0.8 || (A.nests ?? []).some((n) => n.gone === undefined && km(G.S, n.cell, c) < HUNT)) continue;
    const lone = towns.reduce((m, t) => Math.min(m, km(G.S, t.cell, c)), 2000) * (A.owner[c] === NO_REALM ? 2 : 1);
    if (lone > most) { most = lone; best = c; }
  }
  return best;
}

function pirates(A: Age, G: Ground, T: Teller) {
  const { r } = T, live = (A.nests ?? []).filter((n) => n.gone === undefined);
  if (live.length < NESTS && r() < 0.035) {
    const cell = hideout(A, G, T);
    if (cell >= 0) { const n = addNest(A, T, cell); live.push(n); T.tell('pirat', cell, 2, `${n.captain} sammelt Gesetzlose um sich. Von „${n.name}“ aus lauern sie den Handelsschiffen auf.`); }
  }
  for (const n of live) {
    if (n.boss !== undefined && !alive(A.realms[n.boss])) delete n.boss;
    const hurt = new Map<number, number>(), towns = new Set<number>();
    let take = 0;
    for (const w of A.routes) {
      if (!w.sea || w.worth < 0.5) continue;
      const a = A.cities[w.a], b = A.cities[w.b];
      // Wer den Piraten einen Kaperbrief gibt, dessen Schiffe lassen sie in Ruhe
      if (n.boss !== undefined && (a.realm === n.boss || b.realm === n.boss)) continue;
      if (!passing(G, n, w)) continue;
      const guard = fleet(A, A.realms[a.realm]) + (a.realm === b.realm ? 0 : fleet(A, A.realms[b.realm])), got = w.worth * 0.35 * (n.ships / (n.ships + 6 + guard));
      take += got; w.worth -= got;
      a.wealth = Math.max(0, a.wealth - got * 6); b.wealth = Math.max(0, b.wealth - got * 6);
      hurt.set(a.realm, (hurt.get(a.realm) ?? 0) + got); hurt.set(b.realm, (hurt.get(b.realm) ?? 0) + got);
      for (const c of [a, b]) if (km(G.S, c.cell, n.cell) < HUNT) towns.add(c.id);
    }
    n.loot += take * 6;
    n.ships += (3 + 11 * Math.log10(1 + take) - n.ships) * 0.08;
    if (n.boss !== undefined) A.realms[n.boss].gold += take * 2;
    // Überfall auf einen Hafen
    if (n.ships > 9 && towns.size && r() < 0.035) {
      const c = A.cities[T.pick([...towns])], x = A.realms[c.realm], prey = c.wealth * 0.35;
      c.wealth -= prey; c.pop *= 0.96; c.unrest += 0.12; n.loot += prey;
      T.tell('pirat', c.cell, c.pop > 60000 ? 2 : 1, phrase(A, c.id, [`Piraten von „${n.name}“ plündern den Hafen von {c:${c.id}}.`, `In {c:${c.id}} brennen die Speicher am Kai. Die Schiffe kamen von „${n.name}“.`, `Im Morgennebel überfallen Piraten von „${n.name}“ {c:${c.id}} und verschwinden mit voller Ladung.`]), [x.id]);
    }
    // Der am meisten Geschädigte schickt seine Flotte
    const [who, loss] = [...hurt].sort((a, b) => b[1] - a[1])[0] ?? [-1, 0], x = A.realms[who];
    if (x && alive(x) && loss > 1 && r() < 0.005 + Math.min(0.012, loss * 0.0003)) {
      const own = fleet(A, x) * (0.6 + 0.8 * r());
      if (own > n.ships * (0.6 + 0.8 * r())) {
        n.gone = A.year; x.gold += n.loot * 0.3;
        T.tell('pirat', n.cell, 2, `Die Flotte von {r:${x.id}} räuchert „${n.name}“ aus. ${n.captain} endet am Galgen.`, [x.id]);
        continue;
      }
      x.army = Math.max(10, x.army * 0.94); n.ships *= 1.15;
      T.tell('pirat', n.cell, 1, `{r:${x.id}} schickt Kriegsschiffe gegen „${n.name}“, doch die Piraten entkommen im Nebel.`, [x.id]);
    }
    // Lohnt sich nichts mehr, zerstreuen sie sich
    if (A.year - n.since > 15 && take < 0.3 && r() < 0.08) { n.gone = A.year; T.tell('pirat', n.cell, 1, `„${n.name}“ liegt verlassen da. Hier gibt es nichts mehr zu holen.`); continue; }
    if (A.year - n.since > 45 && r() < 0.03) { const k = A.folk[n.cell] !== NO_FOLK ? A.folk[n.cell] : 0; n.captain = personName(r, A.cultures[k].speech); }
    if (A.year - n.since > 70 && n.ships > 14 && A.owner[n.cell] === NO_REALM && A.folk[n.cell] !== NO_FOLK && hasWater(G, n.cell) && r() < 0.02) {
      const c = addCity(A, G, T, n.cell, A.folk[n.cell], 0);
      c.port = true;
      if (!c.why?.length) c.why = [WHY.Hafen]; // Ein gutes Versteck reicht als Grund
      const y = addRealm(A, T, c);
      c.realm = y.id; c.under = [[A.year, y.id]]; c.pop = 4000; c.wealth = Math.min(1e5, n.loot * 0.2); y.gov = 3; y.gold = Math.min(1e5, n.loot * 0.2); y.army = n.ships * 60;
      n.gone = A.year; A.dirty = true;
      if (A.provinces) foundProvince(A, c);
      T.tell('pirat', n.cell, 3, `Aus dem Piratennest „${n.name}“ wird eine freie Stadt. In {c:${c.id}} regieren die Kapitäne selbst und nennen ihr Reich {r:${y.id}}.`, [y.id]);
    }
  }
}

export type Mission = 'sabotage' | 'unruhe' | 'geheimnis' | 'kaperbrief';
export const MISSIONS: { id: Mission; name: string; hint: string }[] = [
  { id: 'sabotage', name: 'Sabotage', hint: 'Speicher und Waffenkammern brennen. Das Heer schrumpft, der Staatsschatz auch.' },
  { id: 'unruhe', name: 'Unruhe stiften', hint: 'Die unzufriedenste Stadt des anderen Reichs gerät in Aufruhr.' },
  { id: 'geheimnis', name: 'Geheimnis stehlen', hint: 'Dein Volk lernt eine Erfindung, die nur die anderen kennen.' },
  { id: 'kaperbrief', name: 'Kaperbrief', hint: 'Piraten verschonen deine Schiffe und geben dir einen Teil der Beute von den anderen.' },
];
/** Erfindung, die sich `x` bei `y` abschauen könnte */
const secret = (A: Age, x: Realm, y: Realm) => { const a = A.cultures[x.culture], b = A.cultures[y.culture]; return a === b ? -1 : ARTS.findIndex((_, i) => knows(b, i) && ready(A, a, i)); };
/** Die stärksten Piraten, die noch für niemanden fahren */
const crew = (A: Age): Nest | undefined => (A.nests ?? []).filter((n) => n.gone === undefined && n.boss === undefined).sort((a, b) => b.ships - a.ships)[0];
/** Warum dieser Auftrag gerade nicht geht, oder nichts */
export function noMission(A: Age, what: Mission, a: number, b: number): string | undefined {
  const x = A.realms[a], y = A.realms[b];
  if (what === 'geheimnis' && secret(A, x, y) < 0) return `${y.name} weiß nichts, was ihr brauchen könntet.`;
  if (what === 'unruhe' && citiesOf(A, b).every((c) => c.id === y.capital)) return `${y.name} besteht nur aus der Hauptstadt, dort gelingt das nicht.`;
  if (what === 'kaperbrief' && !crew(A)) return 'Es gibt gerade keine Piraten, die ihr anwerben könntet.';
}

/** Schickt einen Spion von `a` zu `b`. Vorher mit `noMission` prüfen. `luck` legt fest, wie es ausgeht, sonst entscheiden die Herrscher und der Zufall. */
export function spy(A: Age, T: Teller, what: Mission, a: number, b: number, luck?: { done: boolean; caught: boolean }): { done: boolean; caught: boolean } {
  const { r } = T, x = A.realms[a], y = A.realms[b], t = tie(A, a, b), at = cityOf(A, y);
  const skill = 0.45 + 0.35 * (x.ruler.wise - y.ruler.wise) + 0.25 * (A.cultures[x.culture].tech - A.cultures[y.culture].tech), done = luck?.done ?? r() < clamp(skill, 0.12, 0.88), caught = luck?.caught ?? r() < (done ? 0.3 : 0.7);
  if (done) {
    if (what === 'sabotage') { y.army *= 0.82; y.gold -= Math.max(0, y.gold) * 0.2; T.tell('spion', at.cell, 1, `In den Waffenkammern von {c:${at.id}} bricht Feuer aus. Niemand glaubt an einen Zufall.`, caught ? [a, b] : [b]); }
    else if (what === 'unruhe') {
      const c = citiesOf(A, b).filter((c) => c.id !== y.capital).sort((p, q) => q.unrest - p.unrest)[0];
      if (c) { c.unrest = Math.min(1.3, c.unrest + 0.5); T.tell('spion', c.cell, 1, `Fremde Redner ziehen durch {c:${c.id}} und wiegeln das Volk gegen {r:${b}} auf.`, caught ? [a, b] : [b]); }
    } else if (what === 'geheimnis') {
      const i = secret(A, x, y);
      if (i >= 0) { setArt(A.cultures[x.culture], i, true, A.year); T.tell('spion', cityOf(A, x).cell, 2, `Ein Spion bringt {r:${a}} ein gehütetes Geheimnis aus {r:${b}}: Die {k:${x.culture}} beherrschen jetzt ${ARTS[i].what}.`, [a, b]); }
    } else { const n = crew(A); if (n) { n.boss = a; T.tell('spion', n.cell, 2, `{r:${a}} stellt ${n.captain} von „${n.name}“ einen Kaperbrief aus. Seine Schiffe jagen jetzt nur noch die anderen.`, [a, b]); } }
  }
  if (caught) {
    t.mood = Math.max(-100, t.mood - 22); t.spy = [a, A.year];
    if (t.pact) { t.pact = undefined; T.tell('bund', at.cell, 1, `Der Vertrag zwischen {r:${Math.min(a, b)}} und {r:${Math.max(a, b)}} zerbricht.`, [a, b]); }
    T.tell('spion', at.cell, 1, `{r:${b}} fasst einen Spion aus {r:${a}}. ${r() < 0.5 ? 'Er gesteht alles.' : 'Der Gesandte muss das Land verlassen.'}`, [a, b]);
  }
  return { done, caught };
}
/** Von Hand geschickt */
export function sendSpy(A: Age, what: Mission, a: number, b: number): { log: Happening[]; done: boolean; caught: boolean } {
  const T = new Teller(A), out = spy(A, T, what, a, b);
  if (!out.done && !out.caught) T.tell('spion', cityOf(A, A.realms[a]).cell, 1, `Ein Spion von {r:${a}} kehrt mit leeren Händen aus {r:${b}} zurück.`, [a]);
  return { log: T.log, ...out };
}

function spies(A: Age, T: Teller) {
  for (const [key, t] of Object.entries(A.ties)) {
    if (t.spy && A.year - t.spy[1] > 40) t.spy = undefined;
    if (A.year - t.touch > 5 || t.mood > 0 || t.pact === 'bund' || T.r() > 0.009 * (1 - t.mood / 60)) continue;
    const ids = key.split('-').map(Number), [a, b] = T.r() < 0.5 ? ids : ids.reverse(), x = A.realms[a], y = A.realms[b];
    if (!alive(x) || !alive(y) || A.cultures[x.culture].tech < 0.15 || played(A, x)) continue;
    const list = MISSIONS.filter((m) => !noMission(A, m.id, a, b) && (m.id !== 'sabotage' || t.mood < -20 || atWar(A, a, b)) && (m.id !== 'kaperbrief' || T.r() < 0.3));
    if (list.length) spy(A, T, T.pick(list).id, a, b);
  }
}

export function shadowYear(A: Age, G: Ground, T: Teller) { pirates(A, G, T); spies(A, T); }

/** Von Hand: Das Nest verschwindet, oder die Piraten verlieren ihren Auftraggeber. */
export function dismiss(A: Age, id: number): Happening[] {
  const n = A.nests?.[id], T = new Teller(A);
  if (!n || n.gone !== undefined) return [];
  n.gone = A.year; delete n.boss;
  T.tell('pirat', n.cell, 2, `„${n.name}“ wird ausgeräuchert. Die Schiffe von ${n.captain} liegen auf dem Meeresgrund.`);
  return T.log;
}
/** Nächste Küste für ein Nest von Hand, oder -1 */
export function shore(G: Ground, cell: number, most = 700): number {
  let best = -1, d = most;
  for (const c of G.land) if (G.coast[c]) { const e = km(G.S, c, cell); if (e < d) { d = e; best = c; } }
  return best;
}
