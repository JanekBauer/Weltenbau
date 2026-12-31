/** Schlachten zum Nachspielen: so, wie sie geschah, oder mit eigenen Befehlen. Nichts hier verändert die Geschichte. */
import { mulberry32, type Rand } from '../random';
import { clamp } from '../vec';
import { TROOPS, edge, worth } from './troops';
import type { Battle, Told, War } from './types';

export interface Order { name: string; hint: string }
export const ORDERS: Order[] = [
  { name: 'Vorrücken', hint: 'Das Fußvolk geht geschlossen voran. Gut gegen Beschuss.' },
  { name: 'Stellung halten', hint: 'Weniger Verluste. Lässt Sturm und Reiterangriff auflaufen.' },
  { name: 'Reiter in die Flanke', hint: 'Stark gegen Schützen und Beschuss. Spieße in fester Stellung stoppen sie.' },
  { name: 'Beschuss', hint: 'Schützen, Geschütze und Magier arbeiten. Gut gegen alles, was stillsteht.' },
  { name: 'Alles nach vorn', hint: 'Der große Sturm. Er entscheidet schnell, in die eine oder andere Richtung.' },
];
export const [VOR, HALT, FLANKE, SCHUSS, STURM] = [0, 1, 2, 3, 4];
/** Wie sehr ein Befehl die Kraft jeder Truppenart zur Geltung bringt */
const USE = [[1.15, 1.15, 0.9, 0.9, 1.15, 0.8, 0.9], [0.75, 0.9, 0.95, 0.5, 0.8, 0.8, 0.9], [0.8, 0.8, 0.8, 2.1, 0.8, 0.7, 0.8], [0.4, 0.4, 1.7, 0.4, 0.4, 1.7, 1.6], [1.4, 1.35, 1, 1.4, 1.5, 0.9, 1.2]];
const TAKEN = [1, 0.62, 1.05, 0.85, 1.4];
/** Vorteil des einen Befehls gegen den anderen */
const VERSUS: Record<string, number> = { [`${VOR}${SCHUSS}`]: 1.25, [`${HALT}${STURM}`]: 1.4, [`${HALT}${FLANKE}`]: 1.3, [`${FLANKE}${SCHUSS}`]: 1.4, [`${SCHUSS}${HALT}`]: 1.4, [`${STURM}${VOR}`]: 1.2, [`${STURM}${SCHUSS}`]: 1.25 };

/** Wer gewann: 0 Angreifer, 1 Verteidiger der Stadt. Untergegangene Verbündete stehen nicht mehr in `sides`, darum zählt auch der Gegner. */
export function wonBy(w: Pick<War, 'sides'>, b: Battle): 0 | 1 {
  const [a, d] = b.told!.who, win = w.sides[b.won], lose = w.sides[1 - b.won];
  return win.includes(a) || lose.includes(d) ? 0 : win.includes(d) || lose.includes(a) ? 1 : b.told!.lost[0] <= b.told!.lost[1] ? 0 : 1;
}
type Pair<T> = [T, T];
export interface Round { orders: Pair<number>; /** Tote je Seite und Truppenart */ lost: Pair<number[]>; /** Kampfmut danach */ mood: Pair<number>; text: string }
/** Seite 0 greift an, Seite 1 verteidigt. */
export interface Fight { told: Told; men: Pair<number[]>; mood: Pair<number>; rounds: Round[]; winner?: 0 | 1 }
export const BREAK = 0.3, LAST = 8;
const sum = (a: readonly number[]) => a.reduce((x, y) => x + y, 0), share = (a: readonly number[]) => { const s = sum(a) || 1; return a.map((v) => v / s); };

export function open(told: Told): Fight {
  const men = told.mix.map((m, s) => { const p = share(TROOPS.map((_, i) => m[i] ?? 0)); return p.map((v) => v * told.men[s]); }) as Pair<number[]>;
  return { told, men, mood: [1, 1], rounds: [] };
}
/** Schlagkraft je Seite bei diesen Befehlen. Der Ausgangswert folgt dem Kräfteverhältnis, das die Geschichte errechnet hat. */
function force(F: Fight, orders: Pair<number>): Pair<number> {
  const { told: t } = F, start = share(t.mix[0]), other = share(t.mix[1]), mixes = F.men.map(share), base = [(t.odds ?? 1) * edge(start, other, t.field, t.walls), 1];
  return [0, 1].map((s) => {
    const value = (men: readonly number[], foe: readonly number[], use?: number[]) => men.reduce((a, m, i) => a + m * worth(i, foe, t.field, t.walls, s === 0) * (use?.[i] ?? 1), 0);
    const first = value((s ? other : start).map((v) => v * t.men[s]), s ? start : other) || 1;
    return base[s] * (value(F.men[s], mixes[1 - s], USE[orders[s]]) / first) * (0.55 + 0.45 * F.mood[s]) * (VERSUS[`${orders[s]}${orders[1 - s]}`] ?? 1);
  }) as Pair<number>;
}
const WHO = ['Die Angreifer', 'Die Verteidiger'];
const DOES = ['rücken in geschlossener Reihe vor', 'halten ihre Stellung', 'schicken die Reiter in die Flanke', 'decken den Gegner mit Geschossen ein', 'stürmen mit allem, was sie haben'];
function tell(orders: Pair<number>, lost: Pair<number>, size: Pair<number>): string {
  const a = lost[0] / Math.max(1, size[0]), b = lost[1] / Math.max(1, size[1]), end = a > b * 1.5 ? 'Es kostet die Angreifer mehr.' : b > a * 1.5 ? 'Die Verteidiger bluten.' : 'Keine Seite gibt nach.';
  return orders[0] === orders[1] ? `Beide Seiten ${orders[0] === HALT ? 'warten ab und halten ihre Stellung' : DOES[orders[0]]}. ${end}` : `${WHO[0]} ${DOES[orders[0]]}, die Verteidiger ${DOES[orders[1]]}. ${end}`;
}
/** Verluste treffen zuerst, wer vorne steht. */
function spread(men: readonly number[], total: number, order: number): number[] {
  const front = [1.2, 1.2, order === SCHUSS ? 0.9 : 0.6, order === FLANKE || order === STURM ? 1.6 : 0.6, 1, 0.4, 0.4], w = men.map((m, i) => m * front[i]), all = sum(w) || 1;
  return men.map((m, i) => Math.min(m, (total * w[i]) / all));
}
/** Ein Schlagabtausch. Verändert `F` und hängt den Abschnitt an. */
export function exchange(F: Fight, orders: Pair<number>, r: Rand): Round {
  const f = force(F, orders), size = F.men.map(sum) as Pair<number>, lost: Pair<number[]> = [[], []];
  for (const s of [0, 1] as const) {
    const ratio = clamp((f[1 - s] / Math.max(1e-6, f[s])) ** 0.62, 0.25, 3.5), part = Math.min(0.45, 0.062 * ratio * TAKEN[orders[s]] * (0.8 + 0.4 * r()));
    lost[s] = spread(F.men[s], size[s] * part, orders[s]);
    F.mood[s] = clamp(F.mood[s] - part * 2.1 - (orders[s] === STURM ? 0.05 : 0) + (orders[s] === HALT ? 0.015 : 0), 0, 1);
  }
  for (const s of [0, 1] as const) F.men[s] = F.men[s].map((m, i) => Math.max(0, m - lost[s][i]));
  const out: Round = { orders, lost, mood: [...F.mood], text: tell(orders, lost.map(sum) as Pair<number>, size) };
  F.rounds.push(out);
  const [a, b] = F.mood;
  if (a < BREAK || b < BREAK || F.rounds.length >= LAST) {
    // Kommt der Angriff bis zum Abend nicht durch, hat er verloren
    const win = a < BREAK || b < BREAK ? (a > b ? 0 : 1) : 1, l = (1 - win) as 0 | 1, chase = 0.05 + 0.12 * (share(F.men[win])[3] || 0);
    const more = F.men[l].map((m) => m * chase);
    F.men[l] = F.men[l].map((m, i) => m - more[i]); out.lost[l] = out.lost[l].map((v, i) => v + more[i]); F.mood[l] = out.mood[l] = Math.min(F.mood[l], 0.1);
    F.winner = win; out.text += finish(win, a < BREAK || b < BREAK);
  }
  return out;
}
const finish = (win: number, broke: boolean) => (win ? (broke ? ' Dann brechen ihre Reihen, und sie fliehen.' : ' Es wird Nacht, und die Angreifer ziehen ab.') : ' Dann brechen die Reihen der Verteidiger. Die Stadt fällt.');

/** Befehl des Gegners: Er spielt seine Stärken aus und beantwortet, was er zuletzt gesehen hat. */
export function answer(F: Fight, s: 0 | 1, r: Rand): number {
  const m = share(F.men[s]), foe = share(F.men[1 - s]), t = F.told, last = F.rounds.at(-1)?.orders[1 - s], shot = m[2] + m[5] * (s === 0 && t.walls ? 4 : 1.5) + m[6] * 3, horse = m[3] * (t.field === 0 && !t.walls ? 1 : 0.25);
  const w = [
    s ? (t.walls ? 0.15 : 0.6) : 1, s ? (t.walls ? 1.3 : 0.9) : 0.35, horse * 3.2 * (1 + foe[2] - foe[1]), shot * (F.rounds.length ? 1.6 : 3.2), (F.mood[1 - s] < 0.5 ? 1.2 : 0.15) * (s && t.walls ? 0.2 : 1),
  ];
  if (last === HALT) w[SCHUSS] *= 1.6; if (last === SCHUSS) { w[VOR] *= 1.5; w[FLANKE] *= 1.5; } if (last === STURM || last === FLANKE) w[HALT] *= 1.7;
  let x = r() * sum(w);
  return Math.max(0, w.findIndex((v) => (x -= v) <= 0));
}
const STEPS = 5;
/** Der wirkliche Verlauf: Ausgang und Verluste stehen fest, dazwischen läuft die Schlacht so, wie es zu den Heeren passt. */
export function replay(told: Told, winner: 0 | 1, seed: number): Fight {
  const r = mulberry32(seed), F = open(told), raw: Round[] = [];
  const G = open(told), pace = [0.5, 0.9, 1.2, 1.3, 1.6];
  for (let i = 0; i < STEPS; i++) {
    const orders: Pair<number> = i === STEPS - 1 ? [winner ? VOR : STURM, winner ? VOR : HALT] : [answer(G, 0, r), answer(G, 1, r)];
    raw.push(exchange(G, orders, r)); G.winner = undefined; G.mood = [Math.max(0.5, G.mood[0]), Math.max(0.5, G.mood[1])];
  }
  const all = [0, 1].map((s) => raw.reduce((a, x, i) => a + sum(x.lost[s]) * pace[i], 0));
  const short: Pair<number> = [0, 0];
  raw.forEach((x, i) => {
    const size = F.men.map(sum) as Pair<number>;
    const lost = x.lost.map((l, s) => {
      const due = (sum(l) * pace[i] * told.lost[s]) / (all[s] || 1) + short[s], own = l.map((v, k) => Math.min(F.men[s][k], (v * pace[i] * told.lost[s]) / (all[s] || 1)));
      // Ist eine Truppenart aufgerieben, trifft es die übrigen, sonst fielen hier weniger als in Wahrheit
      const more = Math.max(0, due - sum(own)), rest = Math.max(0, size[s] - sum(own)), f = rest > 0 ? Math.min(1, more / rest) : 0;
      short[s] = Math.max(0, more - rest);
      return own.map((v, k) => v + (F.men[s][k] - v) * f);
    }) as Pair<number[]>;
    F.men = F.men.map((m, s) => m.map((v, k) => v - lost[s][k])) as Pair<number[]>;
    const t = (i + 1) / STEPS;
    F.mood = [0, 1].map((s) => (s === winner ? 1 - 0.4 * t : 1 - 0.9 * t ** 1.4)) as Pair<number>;
    F.rounds.push({ orders: x.orders, lost, mood: [...F.mood], text: tell(x.orders, lost.map(sum) as Pair<number>, size) + (i === STEPS - 1 ? finish(winner, true) : '') });
  });
  F.winner = winner;
  return F;
}
export const fallen = (F: Fight): Pair<number> => [0, 1].map((s) => Math.round(F.rounds.reduce((a, x) => a + sum(x.lost[s]), 0))) as Pair<number>;
export const left = (F: Fight): Pair<number> => F.men.map((m) => Math.round(sum(m))) as Pair<number>;
