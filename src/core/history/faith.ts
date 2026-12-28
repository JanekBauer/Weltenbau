/** Glauben entstehen, breiten sich mit dem Handel aus, spalten sich und ziehen in den Krieg. */
import type { Runs } from '../powers';
import { km, type Ground } from './ground';
import { faithName, personName, schismName } from './peoples';
import { played } from './me';
import { freshColor } from './distinct';
import { cityOf, setGov, startWar, tie, warOf } from './politics';
import { phrase, type Teller } from './teller';
import { alive, type Age, type City, type Faith, type Realm } from './types';

/** Was ein Glaube seinen Anhängern vor allem gebietet. `Faith.rule` ist der Platz in dieser Liste: neue nur hinten anfügen. */
export const RULES: { name: string; hint: string }[] = [
  { name: 'Kampf', hint: 'Seine Reiche ziehen gern gegen Andersgläubige.' },
  { name: 'Frieden', hint: 'Seine Reiche beginnen seltener Kriege.' },
  { name: 'Gelehrsamkeit', hint: 'Seine Völker lernen schneller.' },
  { name: 'Verkündigung', hint: 'Er breitet sich leichter aus.' },
  { name: 'Gastfreundschaft', hint: 'Seine Reiche kommen durch Handel schneller ins Gespräch.' },
];
const [FIGHT, PEACE, LEARN, PREACH, HOST] = RULES.map((_, i) => i);
/** Mehr Glauben zugleich wären auf der Karte nicht zu unterscheiden, und ganz neue Lehren lassen Platz für Spaltungen */
const LIVING = 22, FRESH = 15, MOST = 120;
/** So lange bleibt eine Spaltung eine offene Wunde */
const SORE = 200;

/** Haben sich die beiden Glauben erst vor Kurzem voneinander getrennt? */
export function schism(A: Age, a: number, b: number): boolean {
  const x = A.faiths[a], y = A.faiths[b];
  return (x.from === b && A.year - x.since < SORE) || (y.from === a && A.year - y.since < SORE);
}
/** Lust auf Krieg, soweit sie vom Glauben kommt */
export const temper = (A: Age, r: Realm) => (A.faiths[r.faith].rule === PEACE ? 0.6 : A.faiths[r.faith].rule === FIGHT ? 1.15 : 1);
export const zealous = (A: Age, r: Realm) => A.faiths[r.faith].rule === FIGHT;
export const learned = (A: Age, faith: number) => (A.faiths[faith]?.rule === LEARN ? 1.25 : 1);
/** Gemeinsamer Handel verbindet Gastfreundliche mehr. */
export const welcome = (A: Age, a: Realm, b: Realm, worth: number) => (worth > 3 && (A.faiths[a.faith].rule === HOST || A.faiths[b.faith].rule === HOST) ? 6 : 0);

export function addFaith(A: Age, T: Teller, city: City, o: { name?: string; from?: number; rule?: number } = {}): Faith {
  const taken = A.faiths.map((f) => f.name), up = o.from === undefined ? undefined : A.faiths[o.from];
  const f: Faith = { id: A.faiths.length, name: o.name || (up ? schismName(T.r, up.name, taken) : faithName(T.r, taken)), color: freshColor(A.faiths.filter(alive).map((x) => x.color), up ? [up.color] : [], A.faiths.length), since: A.year, holy: city.id, rule: o.rule ?? Math.floor(T.r() * RULES.length), ...(up ? { from: up.id } : {}) };
  A.faiths.push(f);
  city.faith = f.id;
  return f;
}

/** Alle zehn Jahre: heilige Städte, erloschene Glauben und Spaltungen */
function council(A: Age, G: Ground, T: Teller) {
  const { r } = T, flock = A.faiths.map(() => [] as City[]);
  for (const c of A.cities) if (alive(c)) flock[c.faith].push(c);
  for (const k of A.cultures) {
    const own = A.cities.filter((c) => alive(c) && c.culture === k.id), all = own.reduce((a, c) => a + c.pop, 0), sum = new Map<number, number>();
    for (const c of own) sum.set(c.faith, (sum.get(c.faith) ?? 0) + c.pop);
    for (const [f, n] of sum) if (n > all * 0.55) k.faith = f;
  }
  const kept = new Set(A.cultures.filter((k) => k.gone === undefined).map((k) => k.faith));
  let living = 0;
  for (const f of A.faiths) {
    const C = flock[f.id];
    if (C.length || kept.has(f.id)) { delete f.gone; living++; } else if (f.gone === undefined && A.year - f.since > 20 && A.cities.length) {
      f.gone = A.year;
      const at = A.cities[f.holy ?? 0];
      if (at) T.tell('glaube', at.cell, 2, `Der letzte Tempel des Glaubens „{f:${f.id}}“ verfällt.`);
    }
    f.rule ??= Math.floor(r() * RULES.length);
    if (C.length && (f.holy === undefined || !alive(A.cities[f.holy]))) {
      const was = f.holy, home = C.reduce((a, b) => (b.founded < a.founded ? b : a));
      f.holy = home.id;
      T.tell('glaube', home.cell, was === undefined ? 1 : 2, was === undefined ? `{c:${home.id}} gilt als heilige Stadt des Glaubens „{f:${f.id}}“.` : `{c:${was}} ist verloren. Die Pilger des Glaubens „{f:${f.id}}“ ziehen jetzt nach {c:${home.id}}.`, [home.realm]);
    }
  }
  for (const f of A.faiths.slice()) {
    const C = flock[f.id];
    if (living >= LIVING || A.faiths.length >= MOST || f.gone !== undefined || C.length < 10 || A.year - f.since < 150 || f.holy === undefined) continue;
    const holy = A.cities[f.holy], rebels = A.realms.filter((x) => alive(x) && x.faith === f.id && x.id !== holy.realm && x.cities >= 2 && A.cities[x.capital].faith === f.id);
    const x = rebels.find((x) => {
      const far = Math.min(1.6, km(G.S, holy.cell, cityOf(A, x).cell) / 3000), cold = A.ties[`${Math.min(x.id, holy.realm)}-${Math.max(x.id, holy.realm)}`]?.mood ?? 0;
      return r() < 0.012 * (0.4 + far) * (cold < -10 ? 1.8 : cold > 25 ? 0.4 : 1);
    });
    if (!x) continue;
    const cap = cityOf(A, x), n = addFaith(A, T, cap, { from: f.id });
    x.faith = n.id;
    for (const c of C) if (c.realm === x.id && c.id !== holy.id && r() < 0.85) c.faith = n.id;
    const t = tie(A, x.id, holy.realm); t.mood -= 25;
    living++;
    T.tell('glaube', cap.cell, 3, `Der Glaube „{f:${f.id}}“ zerbricht. In {c:${cap.id}} verkündet ${personName(r, A.cultures[cap.culture].speech)} die Lehre „{f:${n.id}}“, und {r:${x.id}} sagt sich von der heiligen Stadt {c:${holy.id}} los.`, [x.id, holy.realm]);
  }
}

/** Liegt die heilige Stadt in fremder Hand, rufen ihre Gläubigen zum Krieg. Das gespielte Reich zieht nur mit, wenn sein Herrscher es will. */
function crusades(A: Age, T: Teller) {
  for (const f of A.faiths) {
    if (f.holy === undefined || f.gone !== undefined) continue;
    const holy = A.cities[f.holy], foe = A.realms[holy.realm];
    if (!alive(holy) || !alive(foe) || foe.faith === f.id || T.r() > (f.rule === FIGHT ? 0.2 : f.rule === PEACE ? 0.03 : 0.1)) continue;
    const near = (x: Realm) => { const t = A.ties[`${Math.min(x.id, foe.id)}-${Math.max(x.id, foe.id)}`]; return !!t && A.year - t.touch < 5 && t.pact !== 'bund' && (t.truce ?? 0) <= A.year; };
    const able = A.realms.filter((x) => alive(x) && !played(A, x) && x.faith === f.id && x.tired < 0.5 && !warOf(A, x.id).length && near(x)).sort((a, b) => b.army - a.army);
    const lead = able[0];
    if (!lead || able.reduce((a, x) => a + x.army, 0) < foe.army * 0.6) continue;
    const w = startWar(A, T, lead.id, foe.id, 'glaube', `{c:${holy.id}}, die heilige Stadt des Glaubens „{f:${f.id}}“, soll nicht länger Andersgläubigen gehören.`, holy.id);
    w.name = `Heiliger Krieg um {c:${holy.id}}`;
    for (const x of able.slice(1, 5)) {
      if (w.sides.flat().includes(x.id) || w.sides[1].some((e) => tie(A, x.id, e).pact === 'bund') || T.r() > 0.6) continue;
      for (const e of w.sides[1]) { const t = tie(A, x.id, e); t.pact = undefined; t.mood -= 40; }
      w.sides[0].push(x.id);
      T.tell('krieg', cityOf(A, x).cell, 2, `{r:${x.id}} folgt dem Ruf nach {c:${holy.id}} und zieht an der Seite von {r:${lead.id}} in den Krieg.`, [x.id, lead.id, foe.id]);
    }
  }
}

export function faithYear(A: Age, G: Ground, T: Teller, on: Runs) {
  const { r } = T;
  if (A.year % 10 === 0) council(A, G, T);
  if (on('politik')) crusades(A, T);
  for (const f of A.faiths) if (f.holy !== undefined && f.gone === undefined) { const c = A.cities[f.holy]; if (alive(c) && c.faith === f.id) c.wealth += c.pop * 0.006; } // Pilger bringen Geld
  for (const w of A.routes) {
    const a = A.cities[w.a], b = A.cities[w.b];
    if (a.faith === b.faith || r() > 0.004 + Math.min(0.01, w.worth * 0.0002)) continue;
    // Eine heilige Stadt hält länger an ihrem Glauben fest
    const sum = (c: City) => c.pop * (A.realms[c.realm].faith === c.faith ? 1.7 : 1) * (A.faiths[c.faith].holy === c.id ? 6 : 1) * (A.faiths[c.faith].rule === PREACH ? 1.6 : 1) * r();
    if (sum(a) > sum(b)) b.faith = a.faith; else a.faith = b.faith;
  }
  for (const x of A.realms) if (alive(x)) {
    const cap = cityOf(A, x);
    if (cap.faith !== x.faith && r() < 0.05) { x.faith = cap.faith; T.tell('glaube', cap.cell, 2, phrase(A, x.id, [`{r:${x.id}} nimmt den Glauben „{f:${x.faith}}“ an.`, `Der Hof in {c:${cap.id}} bekennt sich zu „{f:${x.faith}}“. Bald folgt ganz {r:${x.id}}.`, `„{f:${x.faith}}“ wird Glaube des Hofs von {r:${x.id}}.`]), [x.id]); }
    for (const c of A.cities) if (alive(c) && c.realm === x.id && c.faith !== x.faith && A.faiths[c.faith].holy !== c.id && r() < 0.006) c.faith = x.faith;
  }
  if (A.faiths.length < MOST && r() < 0.0035 && A.faiths.filter((f) => f.gone === undefined).length < FRESH) {
    const big = A.cities.filter((c) => alive(c) && c.pop > 15000 && A.faiths[c.faith].holy !== c.id);
    if (big.length) {
      const c = T.pick(big), f = addFaith(A, T, c);
      T.tell('glaube', c.cell, 2, `In {c:${c.id}} predigt ${personName(r, A.cultures[c.culture].speech)} eine neue Lehre: „{f:${f.id}}“.`, [c.realm]);
      if (r() < 0.25 && A.realms[c.realm].capital === c.id) setGov(A, T, A.realms[c.realm], 5);
    }
  }
}
