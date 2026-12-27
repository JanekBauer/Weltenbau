/** Gesetze eines Reichs: zwölf Bereiche mit je einigen Möglichkeiten. Ohne `Realm.acts` gilt, was dort Brauch ist, und an der Simulation ändert sich nichts. */
import type { Age, Realm } from './types';

/** `tax` Steuern, `toll` Zölle, `wealth` Wohlstand der Städte, `room` Platz für Menschen, `office` Amtskraft, `rot` Unterschlagung, `calm` weniger Unruhe, `mix` Unruhe von Städten mit fremdem Volk oder Glauben, `learn` Wissen, `army` Größe des Heers, `pay` Sold, `power` Schlagkraft, `build` Baupreise, `spend` Anteil der Einnahmen, den es kostet, `health` Schutz vor Seuchen, `free` Rückgang der Unfreien */
export type Effect = 'tax' | 'toll' | 'wealth' | 'room' | 'office' | 'rot' | 'calm' | 'mix' | 'learn' | 'army' | 'pay' | 'power' | 'build' | 'spend' | 'health' | 'free';
export interface Act { name: string; hint: string; tech?: number; gives: Partial<Record<Effect, number>>; /** Was die Stände davon halten, in der Reihenfolge von STRATA */ likes: number[] }
export interface Area { name: string; hint: string; acts: Act[] }
const a = (name: string, hint: string, likes: number[], gives: Act['gives'] = {}, tech?: number): Act => ({ name, hint, likes, gives, tech });
/** `Realm.acts` und offene Vorhaben merken sich Plätze in diesen Listen: Bereiche und Möglichkeiten nur hinten anfügen. */
export const AREAS: Area[] = [
  { name: 'Herrschaft', hint: 'Wer mitreden darf, wenn du entscheidest', acts: [
    a('Du allein', 'Niemand redet dir hinein. Die Großen nehmen es dir übel.', [-6, 0, -4, -2, -1, 0], { office: 1 }), a('Ein Kronrat', 'Die mächtigsten Familien beraten dich.', [4, 1, -1, -1, -1, 0]),
    a('Eine Ständeversammlung', 'Adel, Geistliche und Bürger stimmen über Steuern ab.', [1, 3, 6, 1, -1, 0], { tax: 0.05, calm: 0.001 }, 0.25), a('Eine Volksversammlung', 'Jede Stimme zählt gleich viel.', [-13, -5, 4, 7, 9, 3], { calm: 0.006, tax: 0.03, office: -1 }, 0.6)] },
  { name: 'Ämter', hint: 'Wer für dich verwaltet', acts: [
    a('Dein Gefolge', 'Wer dir treu ist, bekommt ein Amt.', [2, 0, -1, -1, -1, 0]), a('Erbliche Ämter', 'Ämter bleiben in der Familie. Bequem, aber teuer.', [8, 0, -4, -2, -2, 0], { office: 1.5, rot: 0.05 }),
    a('Käufliche Ämter', 'Wer zahlt, darf verwalten. Und holt sich das Geld zurück.', [-3, -1, 6, -1, -4, 0], { tax: 0.05, rot: 0.08 }, 0.28), a('Geprüfte Beamte', 'Nur wer eine Prüfung besteht, bekommt ein Amt.', [-9, -1, 6, 3, 2, 0], { office: 5, rot: -0.05, spend: 0.02 }, 0.45)] },
  { name: 'Land', hint: 'Wem die Felder gehören', acts: [
    a('Leibeigenschaft', 'Die Bauern gehören zum Hof und dürfen nicht fort.', [8, 2, -2, -1, -14, -3], { tax: 0.07, calm: -0.004, learn: -1 }), a('Pachthöfe', 'Die Bauern zahlen für ihr Feld und behalten den Rest.', [2, 1, 0, 0, 0, 0]),
    a('Freie Bauern', 'Wer das Feld bestellt, dem gehört es.', [-10, -2, 2, 2, 12, 3], { tax: -0.04, room: 0.04, army: 0.08 })] },
  { name: 'Unfreie', hint: 'Ob Menschen anderen gehören dürfen', acts: [
    a('Erlaubt', 'So war es hier schon immer.', [3, 0, 3, -2, 0, -12], { tax: 0.02 }), a('Kinder werden frei geboren', 'Mit jeder Generation werden es weniger.', [-2, 3, -2, 1, 1, 7], { free: 0.5 }, 0.15), a('Verboten', 'Niemand gehört einem anderen.', [-8, 4, -5, 3, 2, 26], { free: 0.95, calm: 0.002 }, 0.3)] },
  { name: 'Steuern', hint: 'Wonach sich bemisst, was jemand zahlt', acts: [
    a('Der Zehnte in Naturalien', 'Jeder gibt, was er erntet. Vieles verdirbt unterwegs.', [0, 1, 1, 1, 3, 0], { tax: -0.05 }), a('Kopfsteuer', 'Alle zahlen gleich viel, ob arm oder reich.', [2, 1, 1, -2, -4, -2]),
    a('Grundsteuer nach Maß', 'Das Land wird vermessen, große Höfe zahlen mehr.', [-6, -2, 2, 1, 3, 0], { tax: 0.09, office: -1.5 }, 0.3), a('Steuer nach Vermögen', 'Wer viel hat, gibt viel. Dafür braucht es viele Schreiber.', [-12, -5, -5, 4, 7, 2], { tax: 0.18, office: -3 }, 0.65)] },
  { name: 'Handel', hint: 'Was Kaufleute dürfen', acts: [
    a('Zollstraßen', 'An jeder Brücke wird ein wenig gezahlt.', [1, 0, 0, 0, 0, 0]), a('Stapelzwang', 'Fremde müssen ihre Waren erst bei euch anbieten.', [0, 0, 6, 2, -2, 0], { toll: 0.18, wealth: -0.04 }, 0.18),
    a('Kronmonopole', 'Salz, Eisen und Wein verkauft nur noch der Hof.', [1, 0, -12, -4, -5, -1], { toll: 0.35, wealth: -0.06, rot: 0.02 }), a('Freier Handel', 'Keine Zölle, keine Schranken. Die Städte blühen auf.', [-1, 0, 9, -4, 1, 0], { toll: -0.4, wealth: 0.14 }, 0.4)] },
  { name: 'Handwerk', hint: 'Wer eine Werkstatt eröffnen darf', acts: [
    a('Wie es kommt', 'Jeder arbeitet, so gut er kann.', [0, 0, 0, 0, 0, 0]), a('Zünfte', 'Meister prüfen jede Ware und jeden Neuling.', [0, 0, -2, 10, -1, 0], { wealth: 0.04, build: 0.05 }, 0.18), a('Gewerbefreiheit', 'Jeder darf alles herstellen und verkaufen.', [0, 0, 7, -9, 1, 1], { wealth: 0.1, build: -0.1 }, 0.55)] },
  { name: 'Heer', hint: 'Wer für dich kämpft', acts: [
    a('Aufgebot der Lehnsleute', 'Die Großen bringen ihre Leute mit.', [3, 0, 0, 0, 0, 0]), a('Bürgerwehr', 'Die Städte stellen Männer und Frauen und bezahlen sie selbst.', [-4, 0, 2, 3, -2, 0], { army: 0.05, pay: -0.2 }, 0.15),
    a('Söldner', 'Wer zahlt, bekommt sofort ein Heer.', [0, -1, 0, 0, 3, 0], { army: 0.15, pay: 0.3 }), a('Stehendes Heer', 'Berufssoldaten, die das ganze Jahr üben.', [-4, 0, 1, 1, -1, 0], { army: 0.2, pay: 0.2, power: 0.08, spend: 0.02 }, 0.5)] },
  { name: 'Glaube', hint: 'Wie viel Freiheit andere Glauben haben', acts: [
    a('Ein Glaube für alle', 'Wer anders betet, muss gehen oder schweigen.', [1, 10, -1, -1, 1, 0], { mix: 0.7, calm: 0.002 }), a('Duldung', 'Man lässt einander in Ruhe.', [0, 0, 0, 0, 0, 0]), a('Freier Glaube', 'Jeder Tempel ist gleich viel wert.', [0, -12, 5, 3, 0, 1], { mix: -0.7, learn: 1 }, 0.4)] },
  { name: 'Recht', hint: 'Worauf sich Richter berufen', acts: [
    a('Gewohnheit', 'Man richtet, wie es die Alten taten.', [1, 0, -1, 0, 0, 0]), a('Geschriebene Gesetze', 'Jeder kann nachlesen, was gilt.', [-2, 1, 4, 2, 2, 0], { calm: 0.004, office: -0.5 }, 0.18), a('Gleiches Recht für alle', 'Vor dem Richter zählt kein Titel.', [-10, -3, 5, 5, 8, 6], { calm: 0.008, office: -1, rot: -0.02 }, 0.55)] },
  { name: 'Schulen', hint: 'Wer lesen lernt', acts: [
    a('Nur wer es bezahlt', 'Lehrer unterrichten die Kinder der Reichen.', [1, 0, 0, 0, 0, 0]), a('Tempelschulen', 'Geistliche lehren Lesen und Beten.', [0, 6, 1, 1, 1, 0], { learn: 2, spend: 0.02 }, 0.12), a('Schulen für alle', 'Jedes Kind lernt lesen, schreiben und rechnen.', [-4, -4, 5, 5, 4, 3], { learn: 6, office: 1, spend: 0.055 }, 0.45)] },
  { name: 'Fürsorge', hint: 'Was Arme und Kranke bekommen', acts: [
    a('Nichts', 'Jeder sorgt für sich selbst.', [1, -2, 1, 0, 0, -1]), a('Almosen', 'An den Tempeltoren gibt es Brot und Suppe.', [0, 5, 0, 1, 3, 4], { calm: 0.002, spend: 0.015 }), a('Armenkasse', 'Wer krank oder alt ist, bekommt Hilfe von der Stadt.', [-4, -1, -3, 5, 9, 10], { calm: 0.005, spend: 0.05, health: 0.1 }, 0.42)] },
];
export const HERRSCHAFT = 0, AEMTER = 1, LAND = 2, UNFREIE = 3, STEUERN = 4, HANDEL = 5, HANDWERK = 6, HEER = 7, GLAUBE = 8, RECHT = 9, SCHULEN = 10, FUERSORGE = 11;

/** Was ohne Beschluss gilt */
export function customs(A: Age, r: Realm): number[] {
  const k = A.cultures[r.culture];
  return [r.gov === 3 || r.gov === 1 ? 2 : r.gov === 4 ? 0 : 1, r.gov === 4 ? 1 : 0, r.gov === 0 ? 2 : 1, 0, k.tech < 0.2 ? 0 : 1, 0, 0, r.gov === 3 ? 1 : 0, r.gov === 5 ? 0 : 1, 0, 0, 0];
}
export const actsOf = (A: Age, r: Realm): number[] => { const own = r.acts, base = customs(A, r); return own ? base.map((v, i) => (AREAS[i].acts[own[i]] ? own[i] : v)) : base; };
export type Effects = Record<Effect, number>;
const ZERO: Readonly<Effects> = { tax: 0, toll: 0, wealth: 0, room: 0, office: 0, rot: 0, calm: 0, mix: 0, learn: 0, army: 0, pay: 0, power: 0, build: 0, spend: 0, health: 0, free: 0 };
export function sumActs(acts: number[]): Effects {
  const out = { ...ZERO };
  acts.forEach((v, i) => { for (const [k, n] of Object.entries(AREAS[i]?.acts[v]?.gives ?? {})) out[k as Effect] += n; });
  return out;
}
/** Wirkung der Gesetze auf Städte und Heer. Nur wo schon einmal eines beschlossen wurde, sonst nichts. */
export const lawful = (A: Age, r: Realm): Readonly<Effects> => (r.acts ? sumActs(actsOf(A, r)) : ZERO);
export const EFFECTS: Record<Effect, [string, 1 | -1, 'p' | 'n' | 'w']> = {
  tax: ['Steuern', 1, 'p'], toll: ['Zölle', 1, 'p'], wealth: ['Wohlstand der Städte', 1, 'p'], room: ['Einwohner', 1, 'p'], office: ['Amtskraft', 1, 'n'], rot: ['Unterschlagung', -1, 'p'], calm: ['Ruhe im Land', 1, 'w'], mix: ['Unruhe unter Fremden', -1, 'w'], learn: ['Wissen', 1, 'w'],
  army: ['Größe des Heers', 1, 'p'], pay: ['Sold', -1, 'p'], power: ['Schlagkraft', 1, 'p'], build: ['Baupreise', -1, 'p'], spend: ['Ausgaben', -1, 'p'], health: ['Schutz vor Seuchen', 1, 'w'], free: ['Zahl der Unfreien', -1, 'w'],
};
/** Wirkungen in Worten: „Steuern +5 %“, `good` sagt, ob das gut ist. */
export function effectText(gives: Act['gives']): { text: string; good: boolean }[] {
  return Object.entries(gives).map(([k, v]) => { const [name, sign, form] = EFFECTS[k as Effect], up = v > 0; if (k === 'free') return { text: 'Immer weniger Unfreie', good: true };
    return { text: form === 'w' ? `${name} ${up ? 'steigt' : 'sinkt'}` : `${name} ${up ? '+' : '−'}${form === 'p' ? `${Math.round(Math.abs(v) * 100)} %` : Math.abs(v).toLocaleString('de-DE')}`, good: up === (sign > 0) }; });
}
export function readActs(r: Realm) {
  if (r.acts === undefined) return;
  if (!Array.isArray(r.acts) || !r.acts.every((v) => Number.isInteger(v) && v >= 0)) delete r.acts;
}
