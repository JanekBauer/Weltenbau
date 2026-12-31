/** Was das Land aus seinen Bewohnern macht: Landschaften, Nahrung, Schätze und Gefahren eines Volks, eines Reichs oder einer Stadt. */
import type { Session } from '../app/session';
import type { Age } from '../core/history/types';
import { Biome, BIOME_NAMES } from '../core/land';
import { PlaceKind } from '../core/places';
import { Volcano } from '../core/volcanoes';
import { BIOME_COLORS } from '../view/shaders';
import { h, nf } from './dom';
import { percent } from './mixture';
import { DEPOSITS, depositOf, type DepositId } from './oretexts';
import { placesOf } from './places';
import { quakesOf } from '../core/quakes';
import { stormsOf } from './stormtexts';
import { names, type Open } from './storytext';
import { eruptions } from './volcanotexts';

/** So lebt man auf vorindustrielle Art in jeder Landschaft */
export const LIVING: Record<number, string> = {
  [Biome.Regenwald]: 'Sie brennen kleine Felder in den Wald und ziehen nach wenigen Jahren weiter, weil der Boden schnell karg wird. Yams und Bananen machen satt.',
  [Biome.Trockenwald]: 'Reis und Hirse wachsen in der Regenzeit. In der Trockenzeit leben sie von Vorräten und dem Wasser aus Teichen.',
  [Biome.Savanne]: 'Hirse und Rinder ernähren sie. Wenn die Trockenzeit kommt, wandern Hirten mit ihren Herden zu den letzten Wasserstellen.',
  [Biome.Wueste]: 'Gelebt wird in Oasen und an Flüssen, dazwischen ziehen Karawanen. Dattelpalmen geben Nahrung und Schatten.',
  [Biome.Steppe]: 'Schafe und Pferde bedeuten hier mehr als Felder. Viele leben in Zelten und folgen dem frischen Gras.',
  [Biome.Hartlaub]: 'Weizen, Oliven und Wein tragen auch ohne Sommerregen. Ziegen weiden an den Hängen.',
  [Biome.Laubwald]: 'Sie haben den Wald für Äcker gerodet. Korn, Schweine und viel Holz machen das Land reich.',
  [Biome.Mischwald]: 'Roggen und Hafer halten das kühle Wetter aus. Im Herbst treibt man die Schweine in den Wald.',
  [Biome.Nadelwald]: 'Sie leben von Jagd, Fischen und Pelzen. Felder tragen nur im kurzen Sommer, meist Gerste.',
  [Biome.Tundra]: 'Bäume und Felder gibt es nicht. Rentiere, Robben und Fische liefern Nahrung, Kleidung und Zelte.',
  [Biome.Eis]: 'Auf dem Eis lebt niemand auf Dauer. Jäger kommen nur für wenige Wochen.',
  [Biome.Fels]: 'Sie bauen Terrassen an die Hänge und bringen im Sommer das Vieh auf die hohen Weiden.',
  [Biome.Sumpf]: 'Häuser stehen auf Pfählen oder Erdhügeln, und Boote ersetzen die Wagen. Fische und Vögel gibt es reichlich.',
  [Biome.Grasland]: 'Der tiefe, schwarze Boden trägt reiche Ernten, sobald ein schwerer Pflug die Grasnarbe bricht.',
};
export interface Land { cells: number; shares: [biome: number, share: number][]; home: number; ores: DepositId[]; quake: number; storm: number; fire: number[] }
/** Zählt ein Gebiet aus. `of` sagt, welche Zellen dazugehören, `folk` wie viele Menschen dort leben. */
export function surveyLand(s: Session, of: (c: number) => boolean, folk: ArrayLike<number>): Land | null {
  const N = s.nature, w = s.world;
  if (!N) return null;
  const area = new Map<number, number>(), live = new Map<number, number>(), ores = new Map<DepositId, number>(), Q = quakesOf(s.sphere, w), W = stormsOf(s), fire: number[] = [];
  let cells = 0, all = 0, quake = 0, storm = 0;
  for (let c = 0; c < folk.length; c++) if (of(c) && N.land.biome[c] > Biome.Meer) {
    const b = N.land.biome[c], p = folk[c], d = N.land.ore[c] ? depositOf(s.sphere, w, N, c) : null;
    cells++; all += p; area.set(b, (area.get(b) ?? 0) + 1); live.set(b, (live.get(b) ?? 0) + p);
    if (Q.risk[c] > 0.45) quake += p; if (W && W.hits[c] > 0.1) storm += p;
    if (d) ores.set(d, (ores.get(d) ?? 0) + 1);
    if (N.land.volcano[c] === Volcano.Aktiv) fire.push(c);
  }
  if (!cells) return null;
  const sort = <T>(m: Map<T, number>) => [...m].sort((a, b) => b[1] - a[1]);
  return { cells, shares: sort(area).map(([b, n]) => [b, n / cells]), home: sort(live)[0][0], ores: sort(ores).slice(0, 4).map(([d]) => d), quake: quake / Math.max(1, all), storm: storm / Math.max(1, all), fire };
}
/** Bodenschätze und Gefahren in ganzen Sätzen */
export function landLines(L: Land): string[] {
  const out: string[] = [];
  if (L.ores.length) out.push(`In ihrem Boden findet man vor allem ${names(L.ores.map((d) => DEPOSITS[d].name))}.`);
  const risk = [L.quake > 0.3 ? `${percent(L.quake)} leben, wo die Erde stark beben kann` : '', L.storm > 0.15 ? `${percent(L.storm)} dort, wo Wirbelstürme durchziehen` : ''].filter(Boolean);
  if (risk.length) out.push(`${risk.join(', ').replace(/^(\d+ %) dort,/, '$1 leben dort,')}.`);
  return out;
}
/** Abschnitt „Land und Natur“ für die Seite eines Volks oder Reichs */
export function landSection(s: Session, A: Age, of: (c: number) => boolean, open: Open): HTMLElement[] {
  const L = surveyLand(s, of, A.pop);
  if (!L) return [];
  const top = L.shares.slice(0, 5), rest = L.shares.slice(5).reduce((a, [, v]) => a + v, 0), P = placesOf(s), hills = P ? L.fire.map((c) => P.places.of(c).find((q) => q.kind === PlaceKind.Vulkan)).filter((q) => !!q).slice(0, 4) : [];
  return [h('section', {}, h('h2', {}, 'Land und Natur'),
    h('div', { class: 'strata', 'aria-hidden': 'true' }, ...top.map(([b, v]) => h('i', { style: `flex:${v};background:${BIOME_COLORS[b]}` })), rest ? h('i', { style: `flex:${rest};background:#8b9ba2` }) : ''),
    h('p', {}, `${names(top.filter(([, v], i) => !i || v >= 0.03).map(([b, v]) => `${percent(v).replace(' ', '\u00a0')}\u00a0${BIOME_NAMES[b]}`))}${top.length > 1 ? `. Die meisten leben hier: ${BIOME_NAMES[L.home]}` : ''}.`),
    h('p', {}, LIVING[L.home]), ...landLines(L).map((t) => h('p', {}, t)),
    hills.length ? h('p', {}, hills.length > 1 ? 'Aktive Vulkane: ' : 'Aktiver Vulkan: ', ...hills.flatMap((q, i) => [i ? ', ' : '', h('button', { type: 'button', class: 'ref', onclick: () => open({ kind: 'natur', id: q!.id }) }, P!.names.get(q!.id) ?? 'ohne Namen')]), L.fire.length > hills.length ? ` und ${nf.format(L.fire.length - hills.length)} weitere` : '', '.') : '')];
}
/** Vorkommen vor der Stadt und was ihr droht */
export function cityLand(s: Session, c: number): string[] {
  const N = s.nature;
  if (!N) return [];
  const S = s.sphere, d = N.land.ore[c] ? depositOf(S, s.world, N, c) : null, out: string[] = [], Q = quakesOf(S, s.world), storm = stormsOf(s)?.hits[c] ?? 0, ring = [c, ...S.nb.subarray(S.off[c], S.off[c + 1])], fire = ring.find((m) => N.land.volcano[m] === Volcano.Aktiv), log = fire === undefined ? [] : eruptions(s, fire);
  if (d) out.push(`Bei der Stadt gibt es ein Vorkommen: ${DEPOSITS[d].name}. ${DEPOSITS[d].dig}`);
  if (fire !== undefined) out.push(`Über den Dächern steht ein aktiver Vulkan. Seine Asche macht die Felder fruchtbar, ${log.length ? `aber zuletzt brach er im Jahr ${nf.format(log[0].year)} aus` : 'aber niemand weiß, wann er ausbricht'}.`);
  const list = [Q.risk[c] > 0.45 ? 'Die Erde bebt hier oft. Kluge Bauherren nehmen Holz, das nachgibt, statt hoher Mauern aus Stein.' : '', storm > 0.12 ? `${storm > 0.7 ? 'Fast jedes Jahr' : `Etwa alle ${nf.format(Math.round(1 / storm))} Jahre`} zieht ein Wirbelsturm vorbei. Dann ${ring.some((m) => s.world.f.height[m] <= s.world.sea) ? 'bleiben die Schiffe im Hafen, und Dächer werden' : 'werden Dächer'} mit Steinen beschwert.` : ''].filter(Boolean);
  return [...out, ...list];
}
