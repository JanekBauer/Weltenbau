/**
 * Warum an einem Ort eine Stadt entsteht. Drei Fragen, in dieser Reihenfolge:
 * Gibt es Wasser? Gibt es einen Grund, gerade hier zu wohnen? Und trägt der Grund auch in Wüste, Tundra und Hochgebirge?
 * Die Gründe folgen der Siedlungsgeographie (Flussübergang, Zusammenfluss, Naturhafen, Erz, Kreuzung). Die Idee, Küsten nach Schutz
 * und Flüsse nach Zusammenflüssen zu bewerten, kommt aus Azgaars Fantasy Map Generator (MIT). Der Code ist eigener.
 */
import { Biome, ORE_NAMES, Ore, type Land } from '../land';
import { RIVER, type Rivers } from '../rivers';
import type { Sphere } from '../sphere';
import { clamp, smooth } from '../vec';
import type { Ground } from './ground';

/** Gründe. Ihr Platz steht in Weltdateien (`City.why`): nur hinten anfügen. */
export const WHY = { Fluss: 0, Zusammenfluss: 1, Muendung: 2, Hafen: 3, See: 4, Erz: 5, Acker: 6, Kreuzung: 7, Pass: 8, Landeplatz: 9 } as const;
/** So heißt der Grund auf der Karte und in Sätzen. `at` passt hinter „liegt“ und „entsteht“. */
export const WHY_TEXTS: { name: string; at: string }[] = [
  { name: 'Flussübergang', at: 'an einem Fluss' }, { name: 'Zusammenfluss', at: 'am Zusammenfluss zweier Flüsse' }, { name: 'Flussmündung', at: 'an einer Flussmündung' },
  { name: 'Naturhafen', at: 'in einer geschützten Bucht' }, { name: 'Seeufer', at: 'am Ufer eines Sees' }, { name: 'Bodenschätze', at: 'bei reichen Vorkommen' },
  { name: 'fruchtbares Land', at: 'auf fruchtbarem Boden' }, { name: 'Kreuzung von Handelswegen', at: 'an einem viel genutzten Handelsweg' }, { name: 'Gebirgspass', at: 'an einem Pass durch die Berge' },
  { name: 'Landeplatz', at: 'an einem Landeplatz, von dem oft Boote in See stechen' },
];
export const whyAt = (G: Pick<Ground, 'ore'> | undefined, cell: number, why: number) => (why === WHY.Erz && G && G.ore[cell] > Ore.Keins ? `bei Vorkommen von ${ORE_NAMES[G.ore[cell]]}` : WHY_TEXTS[why]?.at ?? '');

/** Merkmale einer Zelle, die sich aus dem Gelände ergeben */
export const Trait = { Zusammenfluss: 1, Muendung: 2, See: 4, Pass: 8 } as const;
/** Ab hier taugt eine Küste von Natur aus als Hafen */
export const HAVEN = 0.5;
/** Kleinere Gewässer tragen keine Seefahrt, in km² */
const SMALL = 60000;
/** Wie sehr ein Vorkommen Menschen anzieht, Plätze wie in `Ore` */
const PULL = [0, 0, 0.6, 0.6, 0.7, 0.85, 0.4, 0.55, 0.75, 0.9];

/** Schutz der Küste (0 bis 1) und Merkmale der Lage */
export function lie(S: Sphere, wet: Uint8Array, coast: Uint8Array, h: Float32Array, sea: number, L: Pick<Land, 'biome'>, R: Rivers, area: number): { haven: Float32Array; trait: Uint8Array } {
  const { n, off, nb, pos } = S, haven = new Float32Array(n), trait = new Uint8Array(n), body = new Int32Array(n).fill(-1), size: number[] = [];
  for (let s = 0; s < n; s++) {
    if (!wet[s] || body[s] >= 0) continue;
    const id = size.length, list = [s];
    body[s] = id;
    for (let i = 0; i < list.length; i++) for (let q = off[list[i]]; q < off[list[i] + 1]; q++) { const m = nb[q]; if (wet[m] && body[m] < 0) { body[m] = id; list.push(m); } }
    size.push(list.length * area);
  }
  const arms = new Uint8Array(n);
  for (let c = 0; c < n; c++) if (!wet[c] && R.flow[c] >= RIVER && R.to[c] >= 0) arms[R.to[c]]++;
  for (let c = 0; c < n; c++) {
    if (wet[c]) continue;
    const river = R.flow[c] >= RIVER;
    if (river && arms[c] > 1) trait[c] |= Trait.Zusammenfluss;
    let wide = false, lake = R.pool[c] > 100, open = 0, all = 0, seas = 0;
    const high: number[] = [], low: number[] = [];
    for (let q = off[c]; q < off[c + 1]; q++) {
      const m = nb[q];
      if (wet[m]) { seas++; if (R.lake[m]) lake = true; if (size[body[m]] >= SMALL) wide = true; }
      else if (h[m] > h[c] + 350) high.push(m); else if (h[m] < h[c] + 100) low.push(m);
      for (let k = off[m]; k < off[m + 1]; k++) if (nb[k] !== c) { all++; open += wet[nb[k]]; }
    }
    if (lake) trait[c] |= Trait.See;
    if (river && R.to[c] >= 0 && wet[R.to[c]] && wide) trait[c] |= Trait.Muendung;
    // Ein Pass: links und rechts hohe Berge, davor und dahinter geht es hinunter
    const across = (list: number[]) => list.some((a) => list.some((b) => { let d = 0, x = 0, y = 0; for (let i = 0; i < 3; i++) { const u = pos[a * 3 + i] - pos[c * 3 + i], v = pos[b * 3 + i] - pos[c * 3 + i]; d += u * v; x += u * u; y += v * v; } return d < -0.6 * Math.sqrt(x * y); }));
    if (h[c] - sea > 500 && high.length > 1 && low.length > 1 && across(high) && across(low)) trait[c] |= Trait.Pass;
    if (!coast[c] || !wide) continue;
    // Je mehr Land ringsum, desto weniger Wellen. Wo nur eine Seite offen ist, liegt meist eine Bucht.
    const cold = L.biome[c] === Biome.Tundra || L.biome[c] === Biome.Eis;
    haven[c] = clamp(0.8 * (1 - smooth(0.2, 0.75, open / (all || 1))) + (seas === 1 ? 0.12 : 0) + (trait[c] & Trait.Muendung ? 0.25 : 0) - (h[c] - sea > 700 ? 0.25 : 0) - (cold ? 0.3 : 0) - (L.biome[c] === Biome.Sumpf ? 0.1 : 0), 0.05, 1);
  }
  return { haven, trait };
}

/** Hier wächst zu wenig, um eine Stadt zu ernähren. Ohne triftigen Grund baut dort niemand. */
export const isHarsh = (biome: number) => biome === Biome.Wueste || biome === Biome.Tundra || biome === Biome.Fels || biome === Biome.Eis;
/** Trinkwasser: ein Fluss, ein See oder genug Regen für Brunnen */
export const hasWater = (G: Ground, c: number) => !!G.river[c] || !!(G.trait[c] & Trait.See) || (G.biome[c] !== Biome.Wueste && G.biome[c] !== Biome.Eis);

export interface Merit { why: number; much: number }
/** Was für eine Stadt an diesem Ort spricht, das Stärkste zuerst. `traffic`: wie viel Handel hier durchkommt, 0 bis 1 */
export function merits(G: Ground, c: number, traffic = 0): Merit[] {
  const out: Merit[] = [], add = (why: number, much: number) => { if (much >= 0.15) out.push({ why, much }); }, t = G.trait[c];
  if (G.river[c]) add(WHY.Fluss, Math.min(0.65, 0.3 + 0.2 * Math.log10(G.flow[c] / RIVER)));
  if (t & Trait.Zusammenfluss) add(WHY.Zusammenfluss, 0.35);
  if (t & Trait.Muendung) add(WHY.Muendung, 0.4);
  if (t & Trait.See) add(WHY.See, 0.35);
  if (t & Trait.Pass) add(WHY.Pass, 0.35);
  if (G.haven[c] >= HAVEN) add(WHY.Hafen, 0.75 * G.haven[c]);
  add(WHY.Erz, PULL[G.ore[c]] ?? 0);
  if (G.fertile[c] > 0.45) add(WHY.Acker, (G.fertile[c] - 0.25) * 0.9);
  add(WHY.Kreuzung, 0.9 * traffic);
  return out.sort((a, b) => b.much - a.much);
}
/** Die drei stärksten Gründe, so wie sie in `City.why` stehen */
export const reasons = (G: Ground, c: number, traffic = 0) => merits(G, c, traffic).slice(0, 3).map((m) => m.why);
/** Davon kann eine Stadt leben, auch wenn ringsum fast nichts wächst */
const EARNS = new Set<number>([WHY.Erz, WHY.Hafen, WHY.Acker, WHY.Kreuzung]);
/** Wie gut der Ort für eine Stadt ist. 0 heißt: Hier entsteht von selbst keine. */
export function worth(G: Ground, c: number, list = merits(G, c)): number {
  if (G.wet[c] || G.biome[c] === Biome.Eis || !hasWater(G, c)) return 0;
  const sum = list.reduce((a, m) => a + m.much, 0);
  if (isHarsh(G.biome[c])) return sum >= 0.85 && list.some((m) => EARNS.has(m.why) && m.much >= 0.4) ? sum : 0;
  return sum >= 0.3 ? sum : 0;
}
/** Stufen für Karte und Text: [ab, Farbe, Name] */
export const GRADES: [number, string, string][] = [[0, '#d8d2c4', 'kein Grund für eine Stadt'], [0.01, '#cfdcae', 'möglich'], [0.7, '#8fbb72', 'gut'], [1.1, '#418a55', 'sehr gut'], [1.6, '#17503c', 'hervorragend']];
export const gradeOf = (v: number) => { let k = 0; for (let i = 0; i < GRADES.length; i++) if (v >= GRADES[i][0]) k = i; return k; };
/** Warum hier trotz allem niemand baut, als Satz */
export function lacks(G: Ground, c: number): string {
  if (G.biome[c] === Biome.Eis) return 'Auf dem Eis entsteht keine Stadt.';
  if (!hasWater(G, c)) return `Es gibt kein Trinkwasser${G.ore[c] > Ore.Keins ? `, also bleibt auch das Vorkommen (${ORE_NAMES[G.ore[c]]}) liegen` : ''}. Hier entsteht keine Stadt.`;
  return isHarsh(G.biome[c]) ? 'Hier wächst zu wenig. Eine Stadt entstünde nur mit einem triftigen Grund, etwa Erz am Wasser oder einem guten Hafen.' : 'Nichts zieht die Leute gerade hierher: kein Fluss, kein Hafen, kein Erz und kein besonders guter Boden.';
}
