/** Wissen und Magie: Jedes Volk erschließt sich einen Baum aus Erfindungen, die Ernten, Handel und Krieg verändern. */
import { clamp } from '../vec';
import { learned } from './faith';
import type { Teller } from './teller';
import { alive, type Age, type Culture } from './types';
import { schooling } from './works';

export type Branch = 'land' | 'handwerk' | 'krieg' | 'geist' | 'handel' | 'magie';
export const BRANCHES: [Branch, string][] = [['land', 'Land'], ['handwerk', 'Handwerk'], ['krieg', 'Krieg'], ['geist', 'Geist'], ['handel', 'Handel und Seefahrt'], ['magie', 'Magie']];
/** Vielfache der sonstigen Werte: Ernte, Stadtgröße, Bergbau, Handwerk, Landwege, Seewege, Handel, Kampfkraft, Zusammenhalt, Lernen, Tote bei Seuchen */
export type Gift = 'feed' | 'city' | 'mine' | 'craft' | 'road' | 'sail' | 'trade' | 'power' | 'grip' | 'learn' | 'plague';
export interface Art {
  name: string;
  /** im Satz: „erfinden die Halmar das Wasserrad“ */
  what: string;
  branch: Branch;
  /** nötiger Wissensstand des Volks */
  at: number;
  needs: number[];
  gives: Partial<Record<Gift, number>>;
  hint: string;
}
const art = (branch: Branch, at: number, name: string, what: string, needs: number[], gives: Art['gives'], hint: string): Art => ({ name, what, branch, at, needs, gives, hint });
/** `Culture.arts` merkt sich Plätze in dieser Liste: neue nur hinten anfügen. */
export const ARTS: Art[] = [
  art('land', 0.12, 'Bewässerung', 'die Bewässerung der Felder', [], { feed: 1.08 }, 'Mehr Menschen werden satt.'),
  art('land', 0.4, 'Dreifelderwirtschaft', 'die Dreifelderwirtschaft', [0], { feed: 1.08 }, 'Die Böden bleiben länger fruchtbar.'),
  art('land', 0.75, 'Neue Feldfrüchte', 'neue Feldfrüchte', [1], { feed: 1.12 }, 'Auch karges Land trägt reiche Ernten.'),
  art('handwerk', 0.14, 'Bronzeguss', 'den Bronzeguss', [], { craft: 1.08, power: 1.04 }, 'Bessere Werkzeuge und Waffen.'),
  art('handwerk', 0.28, 'Eisenschmieden', 'das Schmieden von Eisen', [3], { craft: 1.1, power: 1.1, mine: 1.1 }, 'Eisen verändert Acker, Werkstatt und Schlachtfeld.'),
  art('handwerk', 0.48, 'Wasserrad', 'das Wasserrad', [4], { craft: 1.15, city: 1.06 }, 'Mühlen und Hämmer laufen von selbst.'),
  art('handwerk', 0.95, 'Dampfkraft', 'die Dampfkraft', [5, 9], { craft: 1.3, mine: 1.3, city: 1.1 }, 'Maschinen ersetzen Muskelkraft.'),
  art('krieg', 0.24, 'Belagerungskunst', 'die Belagerungskunst', [], { power: 1.08 }, 'Mauern halten Angreifer nicht mehr so lange auf.'),
  art('krieg', 0.36, 'Burgenbau', 'den Bau von Burgen', [7], { grip: 1.06 }, 'Große Reiche halten besser zusammen.'),
  art('krieg', 0.55, 'Stahl', 'das Härten von Stahl', [4], { power: 1.12, craft: 1.05 }, 'Härtere Klingen, festere Rüstungen.'),
  art('krieg', 0.82, 'Schießpulver', 'das Schießpulver', [9], { power: 1.25, mine: 1.1 }, 'Kanonen entscheiden Schlachten.'),
  art('geist', 0.18, 'Schrift', 'die Schrift', [], { learn: 1.06, grip: 1.04 }, 'Gesetze und Wissen überdauern ihre Urheber.'),
  art('geist', 0.42, 'Heilkunst', 'die Heilkunst', [11], { plague: 0.7 }, 'Seuchen fordern weniger Tote.'),
  art('geist', 0.7, 'Buchdruck', 'den Buchdruck', [11], { learn: 1.25 }, 'Wissen verbreitet sich schneller.'),
  art('handel', 0.16, 'Segel', 'das Segel', [], { sail: 1.12 }, 'Schiffe kommen weiter.'),
  art('handel', 0.26, 'Münzen', 'das Prägen von Münzen', [], { trade: 1.12 }, 'Handel ohne Tausch.'),
  art('handel', 0.38, 'Straßenbau', 'den Bau fester Straßen', [], { road: 1.12, grip: 1.03, trade: 1.05 }, 'Städte versorgen ein größeres Umland.'),
  art('handel', 0.58, 'Kompass', 'den Kompass', [14], { sail: 1.2, trade: 1.05 }, 'Der Weg über das offene Meer wird sicher.'),
  art('handel', 0.62, 'Bankwesen', 'das Bankwesen', [15, 11], { trade: 1.2 }, 'Kredite finanzieren weite Fahrten.'),
  art('magie', 0.2, 'Runenkunde', 'die Macht der Runen', [11], { learn: 1.04 }, 'Der Anfang aller Magie.'),
  art('magie', 0.38, 'Heilzauber', 'den Heilzauber', [19], { plague: 0.6 }, 'Viele Kranke überleben.'),
  art('magie', 0.5, 'Kampfmagie', 'die Kampfmagie', [19], { power: 1.18 }, 'Magier ziehen mit in die Schlacht.'),
  art('magie', 0.56, 'Wettermagie', 'die Wettermagie', [19, 0], { feed: 1.1, sail: 1.1 }, 'Regen und Wind kommen auf Befehl.'),
  art('magie', 0.72, 'Golems', 'den Bau von Golems', [21, 4], { mine: 1.3, craft: 1.15 }, 'Sie arbeiten im Berg, ohne müde zu werden.'),
  art('magie', 0.88, 'Fernportale', 'die Fernportale', [22, 23], { grip: 1.12, trade: 1.2, road: 1.1 }, 'Weit entfernte Orte liegen einen Schritt auseinander.'),
  art('geist', 0.9, 'Fernrohr', 'das Fernrohr', [13], { learn: 1.1, sail: 1.08 }, 'Der Blick zu den Sternen lenkt auch die Schiffe.'),
  art('krieg', 0.96, 'Gezogene Läufe', 'Gewehre mit gezogenen Läufen', [10], { power: 1.15 }, 'Schützen treffen auf dreifache Entfernung.'),
  art('geist', 0.98, 'Impfung', 'die Impfung', [12, 13], { plague: 0.5 }, 'Die schlimmsten Seuchen verlieren ihren Schrecken.'),
  art('land', 1, 'Dünger aus dem Werk', 'den Dünger aus dem Werk', [2], { feed: 1.1 }, 'Müde Böden tragen wieder.'),
  art('magie', 1, 'Luftschiffe', 'den Bau von Luftschiffen', [22, 23], { sail: 1.2, road: 1.08, power: 1.05 }, 'Kein Gebirge und kein Meer hält sie auf.'),
  art('handel', 1.02, 'Eisenbahn', 'die Eisenbahn', [6, 16], { road: 1.2, trade: 1.2, grip: 1.05 }, 'Waren fahren in Tagen, wo sie früher Monate brauchten.'),
  art('handwerk', 1.05, 'Elektrischer Strom', 'den elektrischen Strom', [6], { craft: 1.2, city: 1.08 }, 'Licht und Kraft kommen aus der Leitung.'),
  art('handel', 1.07, 'Telegraf', 'den Telegrafen', [18, 31], { grip: 1.12, trade: 1.08 }, 'Eine Nachricht braucht Minuten statt Wochen.'),
];
const WHAT: Record<Gift, string> = { feed: 'Ernte', city: 'Städte', mine: 'Bergbau', craft: 'Handwerk', road: 'Umland', sail: 'Reichweite der Schiffe', trade: 'Handel', power: 'Kampfkraft', grip: 'Zusammenhalt', learn: 'Lernen', plague: 'Tote bei Seuchen' };
export const giftText = (a: Art) => Object.entries(a.gives).map(([k, v]) => `${WHAT[k as Gift]} ${v > 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)} %`).join(', ');
/** 0 = keine, 1 = selten, 2 = verbreitet */
export const MAGIC = ['Keine', 'Selten', 'Verbreitet'];
export const magicOf = (A: Age) => A.magic ?? 0;

const known = new WeakMap<object, Record<Gift, number>>();
const NONE = Object.fromEntries(Object.keys(WHAT).map((k) => [k, 1])) as Record<Gift, number>;
/** Alle Wirkungen eines Volks zusammen. `arts` wird nie verändert, sondern ersetzt, deshalb darf das Ergebnis gemerkt werden. */
export function gifts(k: Culture): Record<Gift, number> {
  if (!k.arts) return NONE;
  let out = known.get(k.arts);
  if (!out) {
    out = { ...NONE };
    for (const id of Object.keys(k.arts)) for (const [g, v] of Object.entries(ARTS[+id]?.gives ?? {})) out[g as Gift] *= v;
    known.set(k.arts, out);
  }
  return out;
}
export const knows = (k: Culture, id: number) => k.arts?.[id] !== undefined;
/** Voraussetzungen erfüllt, aber noch nicht erfunden */
export const ready = (A: Age, k: Culture, id: number) => !knows(k, id) && ARTS[id].needs.every((n) => knows(k, n)) && (ARTS[id].branch !== 'magie' || magicOf(A) > 0);

/** Von Hand: lernen samt allem, was dafür nötig ist, oder vergessen samt allem, was darauf aufbaut. */
export function setArt(k: Culture, id: number, on: boolean, year: number) {
  const arts = { ...(k.arts ?? {}) };
  const learn = (i: number) => { if (arts[i] === undefined) { ARTS[i].needs.forEach(learn); arts[i] = year; } };
  const lose = (i: number) => { delete arts[i]; ARTS.forEach((a, j) => { if (arts[j] !== undefined && a.needs.includes(i)) lose(j); }); };
  if (on) learn(id); else lose(id);
  k.arts = arts;
}
/** Völker aus älteren Dateien oder von Hand kennen schon, was zu ihrem Wissensstand passt. */
export function seed(k: Culture, year: number) {
  k.arts = {};
  ARTS.forEach((a, i) => { if (a.branch !== 'magie' && a.at < k.tech - 0.06 && a.needs.every((n) => k.arts![n] !== undefined)) k.arts![i] = year; });
}

/** Höchster Wissensstand */
const TOP = 1.1;
/** Verfallen die Städte eines Volks, fehlen Meister und Schüler: Wissen geht verloren, das Schwierigste zuerst. Handel mit Kundigen bewahrt es. */
function decline(A: Age, T: Teller, k: Culture, town: number, meet: Set<number>) {
  k.high = Math.max(town, (k.high ?? town) * 0.997);
  if (town > k.high * 0.4 || k.high < 20000) return;
  k.tech = Math.max(0.1, k.tech - 0.0012);
  const lost = Object.keys(k.arts!).map(Number).filter((i) => !ARTS.some((a, j) => knows(k, j) && a.needs.includes(i)) && ![...meet].some((m) => knows(A.cultures[m], i))).sort((a, b) => ARTS[b].at - ARTS[a].at)[0];
  if (lost === undefined || ARTS[lost].at < 0.2 || T.r() > 0.012) return;
  setArt(k, lost, false, A.year);
  const c = A.cities.reduce<(typeof A.cities)[number] | undefined>((b, c) => (alive(c) && c.culture === k.id && (!b || c.pop > b.pop) ? c : b), undefined);
  if (c) T.tell('wissen', c.cell, 2, `Mit dem Verfall ihrer Städte vergessen die {k:${k.id}} {w:${lost}|${ARTS[lost].what}}.`, [c.realm]);
}

export function loreYear(A: Age, T: Teller) {
  const n = A.cultures.length, town = new Float64Array(n), ports = new Float64Array(n), star = new Uint8Array(n), top = new Float64Array(n), meet: Set<number>[] = A.cultures.map(() => new Set());
  for (const c of A.cities) if (alive(c)) { town[c.culture] += c.pop; if (c.port) ports[c.culture] += c.pop; if ((c.made[11] ?? 0) > 5) star[c.culture] = 1; }
  for (const w of A.routes) { const a = A.cities[w.a].culture, b = A.cities[w.b].culture; if (a !== b) { meet[a].add(b); meet[b].add(a); top[a] = Math.max(top[a], A.cultures[b].tech); top[b] = Math.max(top[b], A.cultures[a].tech); } }
  const first = ARTS.map((_, i) => !A.cultures.some((k) => knows(k, i))), taught_ = schooling(A);
  for (const k of A.cultures) {
    if (k.gone !== undefined) continue;
    if (!k.arts) seed(k, A.year);
    const race = A.races[k.race], known = gifts(k);
    decline(A, T, k, town[k.id], meet[k.id]);
    // Das Leichte ist schnell gefunden. Je weiter ein Volk ist, desto mühsamer wird der nächste Schritt.
    k.tech = Math.min(TOP, k.tech + Math.min(1, Math.max(0, TOP - k.tech) / 0.35) * ((0.00022 + 0.00042 * clamp(Math.log10(town[k.id] + 1) / 6, 0, 1) * (0.5 + 0.5 * race.craft) * learned(A, k.faith)) * known.learn + Math.max(0, top[k.id] - k.tech) * 0.006 + (taught_.get(k.id) ?? 0)));
    if (!town[k.id]) continue;
    // Was liegt diesem Volk nahe? Nachbarn, die es schon können, sind die besten Lehrer.
    // Seltene Magie braucht Sternerz, ein langes Leben oder schlicht eine Begabung
    const gift = magicOf(A) === 2 ? 1.2 : magicOf(A) === 1 && (star[k.id] || race.life > 100 || (k.id * 7) % 10 === 3) ? 0.7 : 0;
    const sea = ports[k.id] / town[k.id], taste: Record<Branch, number> = { land: 1.1 * race.growth, handwerk: 0.4 + 0.8 * race.craft, krieg: 0.2 + 0.9 * race.war, geist: learned(A, k.faith) * 1.1, handel: 0.3 + 0.5 * race.trade + 0.5 * sea, magie: gift * (star[k.id] ? 2 : 1) * (race.life > 100 ? 1.6 : 1) };
    const list: [number, number][] = [];
    let all = 0;
    ARTS.forEach((a, i) => {
      if (!ready(A, k, i) || k.tech < a.at) return;
      const taught = [...meet[k.id]].some((m) => knows(A.cultures[m], i));
      const v = taste[a.branch] * (taught ? 3 : 1) * (1 + 4 * (k.tech - a.at));
      if (v > 0) { all += v; list.push([i, v]); }
    });
    if (!list.length || T.r() > Math.min(0.03, 0.003 * all)) continue;
    let x = T.r() * all;
    const id = (list.find(([, v]) => (x -= v) <= 0) ?? list[0])[0];
    setArt(k, id, true, A.year);
    const c = A.cities.reduce<(typeof A.cities)[number] | undefined>((b, c) => (alive(c) && c.culture === k.id && (!b || c.pop > b.pop) ? c : b), undefined)!;
    const news = first[id];
    first[id] = false;
    T.tell('wissen', c.cell, news ? 3 : 1, news ? `In {c:${c.id}} ${ARTS[id].branch === 'magie' ? 'entdecken' : 'erfinden'} die {k:${k.id}} {w:${id}|${ARTS[id].what}}.` : `Auch die {k:${k.id}} beherrschen jetzt {w:${id}|${ARTS[id].what}}.`, [c.realm]);
  }
}
