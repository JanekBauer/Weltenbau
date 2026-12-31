import type { Ground } from '../core/history/ground';
import { habitableOf, km } from '../core/history/ground';
import { landingAt } from '../core/history/harbors';
import { gapOf } from '../core/history/settle';
import { WHY, isHarsh, whyAt } from '../core/history/sites';
import { NO_FOLK, NO_REALM, alive, type Age, type Village } from '../core/history/types';
import { RIPE, villagers } from '../core/history/villages';
import { h, nf } from './dom';
import { names } from './storytext';
import type { StoryPanel } from './storypanel';

/** Was dem Dorf noch fehlt, um Stadt zu werden */
export function villageHope(A: Age, G: Ground, v: Village): string {
  const near = A.cities.filter(alive).map((c) => ({ c, d: km(G.S, c.cell, v.cell) })).sort((a, b) => a.d - b.d)[0];
  if (A.cities.filter(alive).length >= A.found) return 'Die Welt hat zurzeit so viele Städte, wie sie tragen soll. Erst wenn eine vergeht, kann aus einem Dorf eine neue werden.';
  if (near && near.d < gapOf(A, A.found, habitableOf(G)) * 0.65) return `${near.c.name} liegt nur ${nf.format(Math.round(near.d / 10) * 10)} km entfernt und zieht die Leute an. Solange die Stadt besteht, bleibt es wohl ein Dorf.`;
  if (A.year - v.since < RIPE) return 'Das Dorf ist noch jung. Hält es sich, kann daraus einmal eine Stadt werden.';
  return A.pop[v.cell] < G.area * 0.9 ? 'Ringsum leben noch wenige Leute. Werden es mehr, kann daraus eine Stadt werden.' : 'Der Ort ist gut. Aus diesem Dorf kann mit der Zeit eine Stadt werden.';
}
/** Warum das Dorf hier steht und wovon es lebt */
export function villageStory(A: Age, G: Ground, v: Village): string {
  const dock = v.why.includes(WHY.Landeplatz) || !!landingAt(A, v.cell), why = v.why.filter((w) => w !== WHY.Landeplatz && w !== WHY.Kreuzung).slice(0, 2).map((w) => whyAt(G, v.cell, w));
  const live = v.why.includes(WHY.Erz) ? 'Die meisten arbeiten in den Gruben.' : dock ? 'Die meisten leben vom Fischfang, und oft stechen von hier Boote in See.' : isHarsh(G.biome[v.cell]) ? 'Ringsum wächst wenig, die Leute kommen gerade so durch.' : 'Die meisten leben von Feldern und Vieh.';
  return `${v.name} liegt ${names(why) || (dock ? 'an einem Landeplatz' : 'an einem Handelsweg')}. ${live}`;
}
export function villagePage(P: StoryPanel, A: Age, G: Ground | undefined, v: Village): Node[] {
  const folk = A.folk[v.cell], k = folk === NO_FOLK ? undefined : A.cultures[folk], r = A.owner[v.cell] === NO_REALM ? undefined : A.realms[A.owner[v.cell]], town = A.cities[A.home[v.cell]];
  return [h('section', { class: 'place' }, P.head(P.name(v.name, 'Name des Dorfs', (n) => P.s.editStory((B) => { const x = B.villages?.find((y) => y.cell === v.cell); if (x) x.name = n; }))),
    h('p', { class: 'meta' }, `${v.why[0] === WHY.Landeplatz ? 'Fischerdorf' : v.why[0] === WHY.Erz ? 'Bergmannsdorf' : 'Dorf'} seit dem Jahr ${v.since}`),
    P.facts([['Einwohner', `rund ${nf.format(villagers(A, v))}`], ['Volk', k && P.ref('volk', k.id, k.name)], ['Reich', r ? P.ref('reich', r.id, r.name) : 'gehört zu keinem Reich'], ['Nächster Markt', town && alive(town) ? P.ref('stadt', town.id, town.name) : null]]),
    ...(G ? [h('p', {}, villageStory(A, G, v)), h('p', {}, villageHope(A, G, v))] : []))];
}
