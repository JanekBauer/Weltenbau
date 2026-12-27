/** Gebäude in Städten: was sie kosten, erzeugen und bewirken. Gebaut werden sie nur im Herrscher-Modus. Eine Stadt ohne `works` rechnet genau wie ohne diese Datei. */
import { clamp } from '../vec';
import { lawful } from './acts';
import { gifts, knows, magicOf } from './lore';
import { alive, type Age, type City } from './types';

export type Branch = 'land' | 'handwerk' | 'handel' | 'volk' | 'geist' | 'macht';
export const BRANCHES: [Branch, string][] = [['land', 'Land'], ['handwerk', 'Handwerk'], ['handel', 'Handel'], ['volk', 'Leben in der Stadt'], ['geist', 'Wissen'], ['macht', 'Macht und Verwaltung']];
/** Wirkungen je Stufe. `room` Platz, `food` Nahrung, `wealth` Wohlstand, `calm` weniger Unruhe im Jahr, `hold` Verteidigung, `health` Schutz vor Seuchen, `learn` Wissen, `office` Amtskraft, `troops` Truppen, `fame` Ansehen im Jahr, `store` Lagerplatz, `crew` Baukolonnen, `toll` Marktzoll, `credit` Kredit */
export type Boon = 'room' | 'food' | 'wealth' | 'calm' | 'hold' | 'health' | 'learn' | 'office' | 'troops' | 'fame' | 'store' | 'crew' | 'toll' | 'credit';
export interface Work {
  name: string; branch: Branch; hint: string;
  /** Preis der ersten Stufe, Unterhalt und Gewinn je Stufe und Jahr, als Vielfaches des Ertrags der Stadt */
  cost: number; keep: number; gain: number;
  /** Baujahre je Stufe */
  years: number; most: number;
  /** nötiger Wissensstand des Volks */
  tech?: number;
  /** Vorher nötig: Gebäude und Stufe */
  needs?: [number, number];
  /** Nur sinnvoll, wenn das Umland eine dieser Waren hergibt */
  ore?: number[];
  port?: boolean; magic?: boolean;
  /** Nur am Sitz der gespielten Person */
  seat?: boolean;
  /** Zuwachs auf das, was das Umland ohnehin liefert: [Ware, Anteil] */
  grow?: [number, number][];
  /** Zusätzliche Arbeit je 1.000 Handwerker: [Ware, Menge], und was sie dafür verbraucht */
  make?: [number, number][]; use?: [number, number][];
  gives?: Partial<Record<Boon, number>>;
  /** Welche Truppenart im ganzen Reich dadurch häufiger wird: [Platz in TROOPS, Zuwachs] */
  drill?: [number, number][];
  /** Was die Stände davon halten, in der Reihenfolge von STRATA */
  likes?: number[];
}
const w = (branch: Branch, name: string, hint: string, cost: number, years: number, keep: number, gain: number, more: Partial<Work> = {}): Work => ({ branch, name, hint, cost, years, keep, gain, most: 5, ...more });
/** `City.works` merkt sich Plätze in dieser Liste: neue nur hinten anfügen. */
export const WORKS: Work[] = [
  w('land', 'Gutshöfe', 'Mehr Getreide für die Stadt und für den Verkauf.', 1, 2, 0.02, 0.11, { grow: [[0, 0.12]], likes: [2, 0, 0, 0, -1, -1] }),
  w('land', 'Viehweiden', 'Mehr Vieh, Fleisch und Leder.', 0.9, 2, 0.02, 0.1, { drill: [[3, 0.3]], ore: [2], grow: [[2, 0.15]], likes: [1, 0, 0, 0, 1, 0] }),
  w('land', 'Fischereihafen', 'Boote und Netze bringen mehr Fisch.', 1, 2, 0.02, 0.12, { port: true, ore: [1], grow: [[1, 0.25]], likes: [0, 0, 1, 0, 1, 0] }),
  w('land', 'Sägewerk', 'Mehr Holz. Damit wird auch das Bauen billiger.', 0.9, 2, 0.02, 0.1, { drill: [[2, 0.2]], ore: [3], grow: [[3, 0.2]], likes: [0, 0, 1, 2, 0, 0] }),
  w('land', 'Bergwerk', 'Eisen, Kupfer und Kohle aus der Tiefe.', 1.7, 3, 0.04, 0.23, { drill: [[4, 0.15]], ore: [5, 6, 9], grow: [[5, 0.25], [6, 0.25], [9, 0.25]], likes: [2, 0, 2, 2, -2, -4] }),
  w('land', 'Edelmine', 'Silber, Gold, Edelsteine und Sternerz.', 2.4, 3, 0.05, 0.33, { ore: [7, 8, 10, 11], grow: [[7, 0.25], [8, 0.25], [10, 0.25], [11, 0.2]], likes: [3, 0, 2, 1, -2, -5] }),
  w('land', 'Saline', 'Mehr Salz, das jede Küche braucht.', 1.1, 2, 0.02, 0.14, { ore: [4], grow: [[4, 0.3]], likes: [0, 0, 2, 1, 0, -1] }),
  w('land', 'Weinberge', 'Guter Wein für volle Tische und den Handel.', 1.1, 2, 0.02, 0.14, { ore: [13], grow: [[13, 0.25]], likes: [2, 2, 1, 0, 1, 0] }),
  w('land', 'Jagdhäuser', 'Mehr Pelze aus den Wäldern.', 0.9, 2, 0.02, 0.11, { drill: [[2, 0.3]], ore: [12], grow: [[12, 0.25]], likes: [3, 0, 1, 0, -1, 0] }),
  w('land', 'Gewürzgärten', 'Mehr Gewürze, begehrt bis in ferne Länder.', 1.2, 2, 0.02, 0.15, { ore: [14], grow: [[14, 0.25]], likes: [1, 0, 3, 0, 0, 0] }),
  w('land', 'Bewässerung', 'Kanäle machen das ganze Umland fruchtbarer.', 1.5, 3, 0.03, 0.05, { tech: 0.12, grow: [[0, 0.07], [2, 0.05], [13, 0.07], [14, 0.07]], gives: { food: 0.05 }, likes: [1, 0, 0, 0, 4, 1] }),
  w('handwerk', 'Webereien', 'Aus Wolle wird Tuch.', 1.2, 2, 0.03, 0.15, { make: [[15, 0.18]], use: [[2, 0.05]], likes: [0, 0, 2, 3, 1, 0] }),
  w('handwerk', 'Schmieden', 'Aus Eisen und Kohle werden Werkzeug und Waffen.', 1.3, 2, 0.03, 0.15, { drill: [[4, 0.35]], make: [[16, 0.09]], use: [[5, 0.04], [9, 0.03]], gives: { troops: 0.02 }, likes: [1, 0, 1, 4, 1, 0] }),
  w('handwerk', 'Goldschmieden', 'Aus Silber und Gold wird Schmuck.', 1.8, 2, 0.03, 0.2, { tech: 0.15, make: [[17, 0.01]], use: [[7, 0.01], [8, 0.004]], likes: [3, 1, 2, 3, 0, 0] }),
  w('handwerk', 'Zunfthaus', 'Alle Werkstätten der Stadt arbeiten besser zusammen.', 1.2, 2, 0.03, 0.06, { tech: 0.18, make: [[15, 0.04], [16, 0.03], [17, 0.002]], gives: { wealth: 0.05 }, likes: [0, 0, -1, 6, 0, 0] }),
  w('handwerk', 'Brauereien', 'Aus Getreide wird Bier. Das hebt die Laune.', 0.9, 1, 0.02, 0.1, { use: [[0, 0.06]], gives: { calm: 0.002 }, likes: [0, -1, 1, 3, 3, 1] }),
  w('handwerk', 'Köhlereien', 'Aus Holz wird Kohle, wo keine im Berg liegt.', 0.7, 1, 0.02, 0.07, { make: [[9, 0.07]], use: [[3, 0.12]], likes: [0, 0, 0, 2, -1, 0] }),
  w('handwerk', 'Manufaktur', 'Viele Hände, ein Dach und sehr viele Waren. Die Zünfte fürchten um ihr Brot.', 2.6, 3, 0.06, 0.34, { tech: 0.6, needs: [11, 2], make: [[15, 0.3], [16, 0.1]], use: [[2, 0.07], [5, 0.04], [9, 0.05]], gives: { wealth: 0.12 }, likes: [0, 0, 6, -6, -1, 0] }),
  w('handel', 'Markt', 'Mehr Händler, mehr Zoll, volle Stände.', 1.1, 2, 0.02, 0.1, { gives: { wealth: 0.14, toll: 0.1 }, likes: [0, 0, 5, 2, 1, 0] }),
  w('handel', 'Straßen', 'Wagen kommen schneller an, und deine Boten auch.', 1.4, 3, 0.03, 0.05, { gives: { wealth: 0.06, office: 0.5, toll: 0.06, calm: 0.001 }, likes: [1, 0, 3, 1, 1, 0] }),
  w('handel', 'Handelshafen', 'Kais, Kräne und Lagerhäuser für den Seehandel.', 1.9, 3, 0.04, 0.17, { port: true, tech: 0.16, gives: { wealth: 0.2, toll: 0.15 }, likes: [0, 0, 6, 2, 0, 0] }),
  w('handel', 'Handelskontor', 'Kaufleute aus aller Welt lassen sich nieder.', 1.9, 2, 0.03, 0.2, { tech: 0.3, needs: [18, 2], gives: { wealth: 0.12, toll: 0.05 }, likes: [-1, 0, 6, 0, 0, 0] }),
  w('handel', 'Bankhaus', 'Mehr Kredit zu besseren Zinsen.', 2.6, 3, 0.04, 0.24, { tech: 0.6, most: 3, needs: [21, 1], gives: { wealth: 0.1, credit: 1 }, likes: [-2, -2, 8, 0, 0, 0] }),
  w('handel', 'Kornspeicher', 'Mildert Hunger und schafft Platz für Vorräte.', 0.9, 2, 0.02, 0, { gives: { store: 1, food: 0.05, calm: 0.003 }, likes: [0, 1, 0, 2, 4, 3] }),
  w('volk', 'Wasserleitung', 'Sauberes Wasser: Die Stadt wächst, und Krankheiten gehen zurück.', 1.4, 3, 0.03, 0, { tech: 0.14, gives: { room: 0.06, health: 0.08 }, likes: [1, 0, 3, 3, 0, 1] }),
  w('volk', 'Spital', 'Kranke werden gepflegt. Seuchen fordern weniger Tote.', 1.3, 2, 0.05, 0, { tech: 0.2, gives: { health: 0.14, calm: 0.001 }, likes: [0, 3, 1, 2, 3, 4] }),
  w('volk', 'Tempel', 'Beruhigt die Stadt und erfreut die Geistlichen.', 1.5, 3, 0.04, 0.02, { gives: { calm: 0.005 }, likes: [1, 7, 0, 0, 2, 1] }),
  w('volk', 'Badehaus und Bühne', 'Wer lacht und badet, plant keinen Aufstand.', 1.2, 2, 0.05, 0.02, { gives: { calm: 0.005 }, likes: [2, -2, 4, 4, 0, 1] }),
  w('volk', 'Neue Viertel', 'Häuser für viele neue Menschen.', 1.6, 3, 0.02, 0.05, { gives: { room: 0.09 }, likes: [0, 0, 2, 4, 1, 1] }),
  w('geist', 'Schule', 'Dein Volk lernt schneller.', 1.4, 2, 0.05, 0, { tech: 0.12, gives: { learn: 1, office: 0.4 }, likes: [0, 1, 4, 2, 0, 0] }),
  w('geist', 'Akademie', 'Gelehrte aus aller Welt streiten hier über alles.', 2.8, 3, 0.09, 0, { tech: 0.42, most: 3, needs: [29, 2], gives: { learn: 3, office: 0.8, fame: 0.15 }, likes: [1, -2, 5, 0, 0, 0] }),
  w('geist', 'Magierturm', 'Hier wird geforscht, wovon andere nur flüstern.', 3, 4, 0.08, 0.06, { drill: [[6, 0.8]], most: 3, magic: true, gives: { learn: 2, hold: 0.08, health: 0.04 }, likes: [1, -5, 1, 0, -1, 0] }),
  w('macht', 'Stadtmauer', 'Macht die Stadt schwerer zu erobern.', 1.3, 2, 0.02, 0, { most: 4, gives: { hold: 0.1, calm: 0.001 }, likes: [1, 0, 3, 2, 1, 0] }),
  w('macht', 'Burg', 'Schützt Stadt und Umland. Von hier aus lässt sich herrschen.', 2, 4, 0.05, 0, { drill: [[3, 0.15]], gives: { hold: 0.14, troops: 0.06, calm: 0.003, office: 0.3 }, likes: [4, 0, -1, 0, -1, 0] }),
  w('macht', 'Kaserne', 'Mehr und besser ausgebildete Truppen.', 1.2, 2, 0.06, 0, { drill: [[1, 0.3], [4, 0.2]], gives: { troops: 0.22, calm: 0.002 }, likes: [2, 0, 0, 0, -2, 0] }),
  w('macht', 'Amtshaus', 'Schreiber und Siegel: Du kannst mehr Städte selbst verwalten.', 1.1, 2, 0.05, 0, { gives: { office: 2 }, likes: [-1, 0, 2, 0, -1, 0] }),
  w('macht', 'Bauhof', 'Jede Stufe stellt eine weitere Baukolonne.', 1.4, 2, 0.05, 0, { drill: [[5, 0.5]], most: 3, gives: { crew: 1 }, likes: [0, 0, 1, 3, 0, 0] }),
  w('macht', 'Residenz', 'Säle, Gärten und Feste. Dein Ansehen wächst von Jahr zu Jahr.', 2.6, 4, 0.08, 0, { seat: true, gives: { fame: 0.35 }, likes: [6, 2, 1, 1, -2, -1] }),
];
export const MARKT = 18, MAUER = 32, BURG = 33, KASERNE = 34, AMTSHAUS = 35, RESIDENZ = 37, SPEICHER = 23, SCHULE = 29;

/** Wie hart gearbeitet wird. Fehlt die Angabe, gilt „üblich“. Nur hinten anfügen. */
export const PACES: [string, string, number, number][] = [['Üblich', 'So wie überall.', 1, 1], ['Sparsam', 'Kostet halb so viel und bringt ein Drittel weniger.', 0.66, 0.5], ['Volle Kraft', 'Bringt ein Drittel mehr, kostet mehr Unterhalt und verärgert Handwerker und Bauern.', 1.33, 1.6]];
/** Gebäude, Stufe, Arbeitstempo */
export type Built = [number, number, number?];

/** Grundertrag einer Stadt im Jahr in Gold. An ihm hängen alle Preise und Gewinne, so lohnt sich ein Markt in großen wie in kleinen Städten. */
export const worthOf = (c: Pick<City, 'pop' | 'rural'>) => 30 + c.pop * 0.02 + c.rural * 0.0016;
export const levelOf = (c: City, kind: number) => c.works?.find(([k]) => k === kind)?.[1] ?? (kind === MAUER && c.walls ? 1 : 0);
/** Alle Gebäude einer Stadt. Eine Mauer aus alter Zeit zählt als erste Stufe. */
export const worksOf = (c: City): Built[] => (c.walls && !c.works?.some(([k]) => k === MAUER) ? [...(c.works ?? []), [MAUER, 1]] : c.works ?? []);
export const levels = (c: City) => worksOf(c).reduce((s, [, n]) => s + n, 0);
/** So viele Stufen passen in die Stadt. */
export const slots = (A: Age, c: City) => 3 + Math.floor(1.9 * Math.sqrt(c.pop / 1000) + 3 * A.cultures[c.culture].tech);
/** So viele Einwohner braucht die nächste Stufe. */
export const crowdFor = (level: number) => (level < 2 ? 0 : Math.round((level * level * 400) / 100) * 100);

/** Holz und Werkzeug vor Ort bestimmen, was ein Bau kostet. */
export const material = (c: City) => clamp(0.6 + 0.2 * (c.price[3] ?? 1) + (0.2 * (c.price[16] ?? 8)) / 8, 0.75, 1.7);
/** Preis der nächsten Stufe in Gold, noch ohne Gesetze und Vergünstigungen */
export const costOf = (c: City, kind: number, level: number) => WORKS[kind].cost * worthOf(c) * (1 + 0.35 * (level - 1)) * material(c);
/** Warum dieses Gebäude hier nicht weiter ausgebaut werden kann, sonst nichts. `planned` zählt Stufen, die schon in Auftrag sind. */
export function noSite(A: Age, c: City, kind: number, seat: boolean, planned: [number, number] = [0, 0]): string | undefined {
  const x = WORKS[kind], k = A.cultures[c.culture], level = levelOf(c, kind) + planned[0] + 1;
  if (x.port && !c.port) return 'Nur am Meer';
  if (x.ore && !x.ore.some((g) => (c.made[g] ?? 0) > 0.5)) return 'Das Umland gibt hier nichts davon her';
  if (x.magic && !(magicOf(A) > 0 && (knows(k, 19) || k.tech > 0.6))) return magicOf(A) ? 'Dein Volk versteht noch nichts von Magie' : 'In dieser Welt gibt es keine Magie';
  if (x.seat && !seat) return 'Nur an deinem Sitz';
  if (level > x.most) return 'Vollständig ausgebaut';
  if (x.tech && k.tech < x.tech + (level - 1) * 0.04) return level > 1 ? 'Für die nächste Stufe fehlt das Wissen' : 'Dafür fehlt deinem Volk noch das Wissen';
  if (x.needs && levelOf(c, x.needs[0]) < x.needs[1]) return `Braucht vorher ${WORKS[x.needs[0]].name}, Stufe ${x.needs[1]}`;
  if (c.pop < crowdFor(level)) return `Braucht ${crowdFor(level).toLocaleString('de-DE')} Einwohner`;
  if (levels(c) + planned[1] >= slots(A, c)) return 'Die Stadt hat keinen Platz mehr';
  return undefined;
}

const speed = (b: Built) => PACES[b[2] ?? 0] ?? PACES[0];
/** Was die Gebäude einer Stadt im Jahr erzeugen (plus) und verbrauchen (minus), je Ware */
export function worksOut(A: Age, c: City): number[] {
  const out = c.made.map(() => 0), k = A.cultures[c.culture], hands = (c.pop / 1000) * A.races[k.race].craft * gifts(k).craft;
  for (const b of c.works ?? []) {
    const x = WORKS[b[0]], n = b[1] * speed(b)[2];
    if (!x) continue;
    for (const [g, share] of x.grow ?? []) out[g] += (c.made[g] ?? 0) * share * n;
    // Ohne Rohstoff steht die Werkstatt fast still
    let full = 1;
    for (const [g, much] of x.use ?? []) full = Math.min(full, clamp((c.has[g] ?? 0) / (much * hands * n * 1.4 + 0.01), 0.2, 1));
    for (const [g, much] of x.make ?? []) out[g] += much * hands * n * full;
    for (const [g, much] of x.use ?? []) out[g] -= much * hands * n * full;
  }
  return out;
}
/** Wie gut ein Betrieb gerade läuft, von 0,4 bis 1,5: Knappe Waren bringen mehr, fehlende Rohstoffe weniger. */
export function trade(c: City, kind: number, base: (good: number) => number): number {
  const x = WORKS[kind], sell = [...(x.grow ?? []), ...(x.make ?? [])].map(([g]) => g).filter((g) => !x.ore || (c.made[g] ?? 0) > 0.5);
  const good = sell.length ? sell.reduce((s, g) => s + clamp((c.price[g] ?? base(g)) / base(g), 0.3, 2.2), 0) / sell.length : 1;
  const bad = x.use?.length ? x.use.reduce((s, [g]) => s + clamp((c.price[g] ?? base(g)) / base(g), 0.3, 2.5), 0) / x.use.length : 1;
  return clamp(0.45 + 0.55 * good - 0.22 * (bad - 1), 0.4, 1.5);
}

export type Boons = Record<Boon, number>;
const NONE: Readonly<Boons> = { room: 0, food: 0, wealth: 0, calm: 0, hold: 0, health: 0, learn: 0, office: 0, troops: 0, fame: 0, store: 0, crew: 0, toll: 0, credit: 0 };
/** Alle Wirkungen der Gebäude einer Stadt zusammen */
export function boonsOf(c: City): Readonly<Boons> {
  if (!c.works?.length) return NONE;
  const out = { ...NONE };
  for (const b of c.works) { const x = WORKS[b[0]]; if (x?.gives) for (const [k, v] of Object.entries(x.gives)) out[k as Boon] += v * b[1] * (b[2] === 1 ? 0.8 : 1); }
  // Auch die beste Pflege rettet nicht alle, und irgendwann ist jede Straße voll
  out.health = Math.min(0.75, out.health); out.room = Math.min(0.8, out.room); out.food = Math.min(0.35, out.food); out.wealth = Math.min(1.5, out.wealth); out.hold = Math.min(1, out.hold);
  return out;
}
export const BOONS: Record<Boon, (v: number) => string> = {
  room: (v) => `Einwohner +${Math.round(v * 100)} %`, food: () => 'weniger Hunger', wealth: (v) => `Wohlstand +${Math.round(v * 100)} %`, calm: () => 'weniger Unruhe', hold: (v) => `Verteidigung +${Math.round(v * 100)} %`, health: (v) => `Seuchen −${Math.round(v * 100)} %`,
  learn: () => 'dein Volk lernt schneller', office: (v) => `Amtskraft +${v.toLocaleString('de-DE', { maximumFractionDigits: 1 })}`, troops: (v) => `Truppen +${Math.round(v * 100)} %`, fame: () => 'Ansehen wächst', store: () => 'mehr Lagerplatz', crew: (v) => `${v === 1 ? 'eine Baukolonne' : `${v} Baukolonnen`} mehr`, toll: (v) => `Marktzoll +${Math.round(v * 100)} %`, credit: () => 'mehr Kredit, weniger Zinsen',
};

/** Fertig: Die Stufe steht. */
export function raise(A: Age, c: City, kind: number) {
  const at = c.works?.findIndex(([k]) => k === kind) ?? -1, level = levelOf(c, kind) + 1;
  c.works = at < 0 ? [...(c.works ?? []), [kind, level]] : c.works!.map((b, i) => (i === at ? [b[0], level, ...(b[2] ? [b[2]] : [])] as Built : b));
  if (kind === MAUER) c.walls ??= A.year;
}
/** Reißt eine Stufe ab. */
export function raze(c: City, kind: number) {
  const level = levelOf(c, kind) - 1;
  if (level < 0) return;
  c.works = level ? (c.works ?? []).map((b) => (b[0] === kind ? [b[0], level, ...(b[2] ? [b[2]] : [])] as Built : b)) : (c.works ?? []).filter(([k]) => k !== kind);
  if (!level && kind === MAUER) delete c.walls;
  if (!c.works.length) { delete c.works; delete c.extra; }
}
export function setPace(c: City, kind: number, pace: number) { if (c.works && PACES[pace]) c.works = c.works.map((b) => (b[0] === kind ? (pace ? [b[0], b[1], pace] : [b[0], b[1]]) : b)); }
/** Liest Gebäude aus einer Datei und lässt Unbrauchbares weg. */
export function readWorks(c: City) {
  if (c.works === undefined) return;
  const seen = new Set<number>(), list = (Array.isArray(c.works) ? c.works : []).filter((b) => Array.isArray(b) && WORKS[b[0]] && Number.isInteger(b[1]) && b[1] > 0 && !seen.has(b[0]) && seen.add(b[0])).map((b): Built => (b[2] && PACES[b[2]] ? [b[0], Math.min(b[1], WORKS[b[0]].most), b[2]] : [b[0], Math.min(b[1], WORKS[b[0]].most)]));
  if (list.length) c.works = list; else delete c.works;
}
/** Schulen und Akademien heben das Wissen eines Volks, aber mit jeder weiteren weniger. */
export function schooling(A: Age): Map<number, number> {
  const sum = new Map<number, number>();
  for (const c of A.cities) if (c.works && alive(c)) { const v = boonsOf(c).learn; if (v) sum.set(c.culture, (sum.get(c.culture) ?? 0) + v); }
  for (const r of A.realms) if (r.acts && alive(r)) { const v = lawful(A, r).learn * 4; if (v) sum.set(r.culture, (sum.get(r.culture) ?? 0) + v); }
  for (const [k, v] of sum) sum.set(k, (0.0007 * v) / (v + 14));
  return sum;
}
