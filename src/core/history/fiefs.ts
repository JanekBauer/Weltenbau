/** Lehen und Ränge: Wer Städte für ein Reich verwaltet, vom Baron bis zum Herzog. Gibt es nur an dem Hof, an dem gerade gespielt wird. */
import { clamp } from '../vec';
import { household, noble } from './dynasty';
import { feudal, guardGoal, office, worthAll } from './estate';
import { km } from './ground';
import { ask, booksOf, offer, type Ctx } from './me';
import { AUFRICHTIG, CHARME, EHRGEIZ, GENUEGSAM, GIERIG, MISSTRAUISCH, addPerson, bonus, grown, grownAt, kin, lifeOf, living, nameRef, person, rulerOf, seatOf, type Person } from './persons';
import { citiesOf } from './politics';
import { townsOf } from './provinces';
import { alive, type Age, type City, type Province } from './types';

/** Ränge ohne Thron. Nummern stehen in Weltdateien. */
export const RANKS: [string, string][] = [['Ritter', 'Ritterin'], ['Baron', 'Baronin'], ['Graf', 'Gräfin'], ['Herzog', 'Herzogin']];
export const NEXT = ['Dafür brauchst du eine eigene Stadt.', 'Dafür brauchst du drei Städte oder eine ganze Provinz mit mindestens zwei.', 'Dafür brauchst du sechs Städte oder zwei ganze Provinzen mit zusammen mindestens vier.'];

export const holdings = (A: Age, p: number): City[] => A.cities.filter((c) => c.lord === p && alive(c));
/** Provinzen, die ganz in einer Hand sind */
function whole(A: Age, l: City[], p: number): Province[] {
  const ids = [...new Set(l.map((c) => c.prov))].filter((v) => v !== undefined);
  return ids.filter((id) => { const t = townsOf(A, id); return t.length > 1 && t.every((c) => c.lord === p); }).map((id) => A.provinces![id]);
}
export function rankOf(A: Age, p: number, l = holdings(A, p)): number {
  if (!l.length) return 0;
  const w = whole(A, l, p).length;
  return l.length >= 6 || (w > 1 && l.length >= 4) ? 3 : l.length >= 3 || (w > 0 && l.length >= 2) ? 2 : 1;
}
/** „Gräfin von Thal“. Barone heißen nach ihrer Stadt, alle darüber nach der Provinz, in der sie am meisten haben. */
export function lordTitle(A: Age, p: Person, l = holdings(A, p.id)): string | undefined {
  if (!l.length) return undefined;
  const rank = rankOf(A, p.id, l), seat = l.reduce((a, b) => (b.pop > a.pop ? b : a)), folk = new Map<number, number>();
  for (const c of l) if (c.prov !== undefined) folk.set(c.prov, (folk.get(c.prov) ?? 0) + c.pop + c.rural);
  const best = [...folk].sort((a, b) => b[1] - a[1])[0];
  return `${RANKS[rank][p.sex]} von ${rank > 1 && best ? A.provinces![best[0]].name : seat.name}`;
}
/** Alle Lehnsleute eines Reichs außer der gespielten Person, die mächtigsten zuerst */
export function lordsOf(A: Age, realm: number, not?: number): { p: Person; l: City[] }[] {
  const m = new Map<number, City[]>();
  for (const c of A.cities) if (c.lord !== undefined && c.lord !== not && c.realm === realm && alive(c)) { const l = m.get(c.lord); if (l) l.push(c); else m.set(c.lord, [c]); }
  return [...m].map(([id, l]) => ({ p: person(A, id), l })).filter((x): x is { p: Person; l: City[] } => living(x.p)).sort((a, b) => worthAll(b.l) - worthAll(a.l));
}
/** Soldaten, die ein Lehnsmann aus eigener Kraft aufbringt */
export const menOf = (l: City[]) => l.reduce((s, c) => s + (c.pop + c.rural) * 0.0022, 0);
export const bondOf = (x: Ctx, p: number) => booksOf(x.P).bonds[p] ?? 50;
export function bind(x: Ctx, p: number, v: number) { const b = booksOf(x.P).bonds; b[p] = clamp((b[p] ?? 50) + v, 0, 100); }
export const bondWord = (v: number) => (v >= 75 ? 'treu ergeben' : v >= 55 ? 'wohlgesonnen' : v >= 38 ? 'kühl' : v >= 20 ? 'verärgert' : 'zum Verrat bereit');

/** Was einen Lehnsmann an die gespielte Person bindet oder von ihr trennt: Grund und Wert, Ausgang ist 50 */
export function ties(x: Ctx, p: Person): [string, number][] {
  const B = booksOf(x.P), out: [string, number][] = [['Dein Auftreten', bonus(x.m.stats[CHARME]) * 2.5]], put = (n: string, v: number) => { if (v) out.push([n, v]); };
  put('Verwandt mit dir', kin(p, x.m) || kin(x.m, p) || p.house === x.m.house ? 14 : 0);
  if (x.R) {
    put('Abgaben', [16, 7, 0, -17][B.dues]); put('Sitz im Rat', x.P.council.includes(p.id) ? 15 : 0); put('Anderes Volk', p.folk !== x.R.culture ? -6 : 0);
    put('Kriegsmüde', x.R.tired > 0.15 ? -12 * x.R.tired : 0); put('Prächtiger Hof', [-5, 0, 4, 7][B.court]); put('Rechte des Adels', clamp((B.mood[0] - 50) * 0.35, -14, 12));
  } else put('Rivalen am selben Hof', -4);
  put('Ehrgeizig', p.traits.includes(EHRGEIZ) ? -11 : 0); put('Genügsam', p.traits.includes(GENUEGSAM) ? 9 : 0); put('Aufrichtig', p.traits.includes(AUFRICHTIG) ? 8 : 0); put('Misstrauisch', p.traits.includes(MISSTRAUISCH) ? -6 : 0); put('Gierig', p.traits.includes(GIERIG) ? -5 : 0);
  return out;
}

/** Gibt jemandem Städte als Lehen, `undefined` holt sie zurück an den Thron. */
export function enfeoff(l: City[], p: Person | undefined) { for (const c of l) if (p) c.lord = p.id; else delete c.lord; }
/** Passt ein Mensch als Lehnsmann? */
export const worthy = (x: Ctx, p: Person | undefined): p is Person => living(p) && p !== x.m && p.at === x.H?.id && grown(x.A, p) && !seatOf(x.A, p);

/** Zu Beginn schwören alle Großen: In einem alten, großen Reich gehört das Land längst nicht mehr nur dem Hof. Geschieht, sobald die ersten Karten gelesen sind, damit niemand eine Stadt einrichtet, die gleich darauf vergeben wird. */
export function swear(x: Ctx) {
  const { A, T, H, R, m } = x, B = booksOf(x.P);
  B.sworn = true;
  if (!H || !feudal(H) || H.cities < 8) return;
  const cap = A.cities[H.capital], king = rulerOf(A, H), far = (c: City) => km(x.G.S, cap.cell, c.cell), groups = new Map<number, City[]>();
  for (const c of citiesOf(A, H.id)) if (c.lord === undefined && c.id !== cap.id && (c.prov === undefined || c.prov !== cap.prov)) { const key = c.prov ?? -1 - c.id, l = groups.get(key); if (l) l.push(c); else groups.set(key, [c]); }
  const all = [...groups.values()].sort((a, b) => Math.max(...b.map(far)) - Math.max(...a.map(far))), direct = () => citiesOf(A, H.id).filter((c) => c.lord === undefined).length;
  // Auf dem Thron behältst du, was deine Ämter schaffen. Andere geben gut die Hälfte her.
  const keep = R ? Math.max(4, Math.floor(office(x).has * 0.92)) : Math.max(4, Math.ceil(H.cities * 0.45));
  const court = (A.people ?? []).filter((p) => worthy(x, p) && p.id !== king?.mate && p.id !== m.mate && !(king && kin(p, king) === 1) && !holdings(A, p.id).length && p.dad !== m.id && p.mom !== m.id);
  let n = 0;
  for (const l of all) {
    if (n > 17 || direct() - l.length < Math.min(keep, 4) || direct() <= keep) break;
    let p = n % 2 ? court.shift() : undefined;
    if (!p) { p = noble(A, T, l[0].culture, H.id); household(A, T, p); }
    enfeoff(l, p); n++;
    B.bonds[p.id] = clamp(50 + ties(x, p).reduce((s, [, v]) => s + v, 0) * 0.7 + (T.r() - 0.5) * 16, 15, 90);
  }
  if (n && R) ask(A, { id: 'huldigung', n });
}
/** Der Hof belehnt jemand Neues mit einer ganzen Provinz. */
function grant(x: Ctx, direct: City[]) {
  const { A, T, H } = x, cap = A.cities[H!.capital], c = T.pick(direct), l = c.prov === undefined || c.prov === cap.prov ? [c] : direct.filter((d) => d.prov === c.prov), p = noble(A, T, c.culture, H!.id);
  household(A, T, p); enfeoff(l, p); booksOf(x.P).bonds[p.id] = 50;
  x.P.news.push([`{r:${H!.id}} belehnt ${nameRef(p)} mit ${l.length === 1 ? `{c:${c.id}}` : `${l.length} Städten`}.`]);
}
/** Stirbt ein Lehnsmann oder verlässt er das Reich, erbt sein Haus. Ohne Erben fällt das Land an den Hof zurück. */
function inherit(x: Ctx) {
  const { A, T, H, R, m } = x, B = booksOf(x.P);
  if (!H) return;
  const dead = new Set(citiesOf(A, H.id).flatMap((c) => { const p = person(A, c.lord); return c.lord !== undefined && c.lord !== m.id && !(living(p) && p.at === H.id && !seatOf(A, p)) ? [c.lord] : []; }));
  for (const id of dead) {
    const l = holdings(A, id).filter((c) => c.realm === H.id), old = person(A, id);
    // Wer selbst gekrönt wird, bringt sein Land mit
    if (living(old) && seatOf(A, old) === H) { enfeoff(l, undefined); continue; }
    const kids = (A.people ?? []).filter((p) => living(p) && p.at === H.id && !seatOf(A, p) && p !== m && (p.dad === id || p.mom === id || (old && p.house === old.house && !old.sits))).sort((a, b) => Number(b.dad === id || b.mom === id) - Number(a.dad === id || a.mom === id) || a.born - b.born);
    let next: Person | undefined = kids[0];
    if (!next && old && T.r() < 0.7) { const L = lifeOf(A, old); next = addPerson(A, T, { folk: old.folk, house: old.house, born: Math.round(A.year - Math.max(grownAt(L) + 1, L * (0.25 + 0.2 * T.r()))), at: H.id }); household(A, T, next); }
    enfeoff(l, next);
    if (next) { B.bonds[next.id] ??= clamp(50 + ((B.bonds[id] ?? 50) - 50) * 0.5, 10, 90); if (R && l.length > 2) x.P.news.push([`${nameRef(next)} erbt ${l.length === 1 ? `{c:${l[0].id}}` : `${l.length} Städte`} als dein Lehen.`]); }
    else if (R) ask(A, { id: 'heimfall', city: l[0].id, ids: l.map((c) => c.id), words: [old ? nameRef(old) : 'Ein Lehnsmann'] });
    else x.P.news.push([`${old ? nameRef(old) : 'Ein Lehnsmann'} hinterlässt keine Erben. ${l.length === 1 ? `{c:${l[0].id}} fällt` : `${l.length} Städte fallen`} an den Hof zurück.`]);
    delete B.bonds[id];
  }
}
/** Lehen gelten nur am Hof der gespielten Person. Überall sonst und auf einem eigenen Thron verfallen sie. Kommt das eigene Land in Frieden unter einen anderen Herrscher, zieht sie mit. */
export function tidyFiefs(x: Ctx) {
  const { A, R, m } = x;
  if (!R) {
    const folk = new Map<number, number>();
    for (const c of holdings(A, m.id)) folk.set(c.realm, (folk.get(c.realm) ?? 0) + worthAll([c]));
    const to = [...folk].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (to !== undefined && to !== m.at) {
      const from = m.at;
      for (const p of A.people ?? []) if (living(p) && !seatOf(A, p) && (p === m || p.id === m.mate || ((p.dad === m.id || p.mom === m.id) && p.at === from))) p.at = to;
      x.H = x.land = A.realms[to]; booksOf(x.P).sworn = false; delete booksOf(x.P).post; x.P.favor = 3;
      x.P.news.push([`Dein Land gehört jetzt zu {r:${to}}. Du schwörst dort den Lehnseid.`]);
    }
  }
  const H = x.H;
  for (const c of A.cities) if (c.lord !== undefined && (!alive(c) || c.realm !== H?.id || (c.id === H.capital && c.lord !== m.id) || (R && c.lord === m.id))) delete c.lord;
  x.own = R ? citiesOf(A, R.id).filter((c) => c.lord === undefined) : H ? holdings(A, m.id) : [];
  x.lent = R ? citiesOf(A, R.id).filter((c) => c.lord !== undefined) : [];
}
export function clearFiefs(A: Age) { for (const c of A.cities) delete c.lord; }

/** Das Jahr der Lehnsleute. Läuft vor der Verwaltung. */
export function fiefYear(x: Ctx) {
  const { A, R, P, T, m } = x, B = booksOf(P), H = x.H;
  if (!H) { B.guard *= 0.5; delete B.post; climb(x); return; }
  if (!B.sworn) swear(x);
  inherit(x);
  tidyFiefs(x);
  const lords = lordsOf(A, H.id, m.id), known = new Set(lords.map(({ p }) => String(p.id)));
  for (const id of Object.keys(B.bonds)) if (!known.has(id)) delete B.bonds[id];
  for (const { p } of lords) { const goal = clamp(50 + ties(x, p).reduce((s, [, v]) => s + v, 0), 0, 100), now = B.bonds[p.id] ?? 50; B.bonds[p.id] = clamp(now + (goal - now) * 0.2 + (T.r() - 0.5) * 5, 0, 100); }
  if (R) {
    delete B.post;
    const angry = lords.filter(({ p }) => B.bonds[p.id] < 24);
    if (angry.length && angry.reduce((s, { l }) => s + l.length, 0) >= Math.max(2, R.cities * 0.12) && T.r() < 0.3) offer(A, 'adelsbund', 7, { realm: R.id, who: angry[0].p.id, ids: angry.slice(0, 5).map(({ p }) => p.id) });
  } else {
    B.guard += (guardGoal(x) - B.guard) * 0.35;
    if (B.post !== undefined) { P.favor = Math.min(10, P.favor + 0.25); if (P.favor < 1) { delete B.post; P.news.push(['Du hast die Gunst des Hofs verspielt und verlierst dein Amt.']); } }
    else if (P.favor > 5) P.favor -= 0.15;
    // Auch ein fremder Hof vergibt Land, das ihm zu viel wird
    const direct = citiesOf(A, H.id).filter((c) => c.lord === undefined && c.id !== H.capital);
    if (feudal(H) && H.cities >= 8 && direct.length > H.cities * 0.6 && T.r() < 0.16) grant(x, direct);
    const war = A.wars.find((w) => w.end === undefined && w.sides.some((s) => s.includes(H.id)));
    if (war && x.own.length && B.guard > 20) offer(A, 'heerfolge', 3, { war: war.id, realm: H.id });
    if (P.favor < 0.6 && x.own.length && T.r() < 0.25) offer(A, 'ungnade', 6, { realm: H.id, city: x.own.reduce((a, b) => (b.pop > a.pop ? a : b)).id });
  }
  climb(x);
}
/** Auf- und Abstieg im Rang */
function climb(x: Ctx) {
  const { A, R, P, m } = x, B = booksOf(P), rank = R ? 4 : rankOf(A, m.id), own = R ? [] : x.own.map((c) => c.id), lost = R ? [] : B.towns.filter((id) => !own.includes(id)).map((id) => A.cities[id]);
  if (lost.length) {
    P.news.push([`Du hast ${lost.length === 1 ? `{c:${lost[0].id}}` : `${lost.length} Städte`} verloren.`]);
    // Der neue Herr der letzten Stadt braucht vielleicht selbst jemanden, der sie verwaltet
    const now = lost.filter((c) => alive(c) && c.lord === undefined && c.realm !== x.H?.id), q = now[0]?.realm;
    if (!own.length && q !== undefined && alive(A.realms[q])) ask(A, { id: 'neuerherr', realm: q, city: now[0].id, ids: now.filter((c) => c.realm === q).map((c) => c.id) });
  }
  if (!R && rank > B.rank && B.rank < 4) ask(A, { id: 'rang', n: rank });
  B.rank = rank; B.towns = own;
}
/** Preis einer Stadt als Lehen: gut vier Jahre ihres Ertrags */
export const landPrice = (x: Ctx, c: City) => Math.round(worthAll([c]) * (4.2 + 0.4 * x.own.length));
