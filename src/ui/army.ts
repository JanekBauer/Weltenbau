/** Abschnitt „Heer“ auf der Seite eines Reichs: Zusammensetzung, Stärken und die Aufstellung von Hand */
import { me } from '../core/history/me';
import { TROOPS, canRaise, even, lackOf, troopName, troopsOf } from '../core/history/troops';
import { type Age, type Realm } from '../core/history/types';
import { short } from './chart';
import { h, nf } from './dom';
import type { StoryPanel } from './storypanel';
import { TROOP_TEXTS, troopUse } from './wartexts';

export const armyBar = (mix: readonly number[]) => h('div', { class: 'strata', 'aria-hidden': 'true' }, ...mix.map((v, i) => (v > 0.004 ? h('i', { style: `flex:${v};background:${TROOPS[i].color}` }) : null)));
/** Anteile von Hand: Ein Regler hebt eine Art an, die übrigen teilen sich den Rest wie bisher. */
export function setShare(now: readonly number[], i: number, share: number): number[] {
  const v = Math.min(1, Math.max(0, share)), rest = now.reduce((a, b, j) => (j === i ? a : a + b), 0);
  return now.map((x, j) => (j === i ? v : rest > 0 ? (x / rest) * (1 - v) : j === (i ? 0 : 1) ? 1 - v : 0));
}
export function armySection(P: StoryPanel, A: Age, r: Realm): Node {
  const s = P.s, k = A.cultures[r.culture], mix = troopsOf(A, r), aim = r.wish ? even(k, r.wish) : mix, mine = A.play?.seat === r.id && !!me(A);
  const save = (wish: number[] | undefined) => s.editStory((B) => {
    const x = B.realms[r.id];
    if (wish) x.wish = wish; else delete x.wish;
    // Der Weltenbauer stellt um, wie er will. Wer mitspielt, muss seinem Heer Zeit zum Üben lassen.
    if (wish && !mine) x.troops = wish.map((v) => +v.toFixed(4));
  });
  const last = [...mix.keys()].filter((i) => mix[i] >= 0.005).sort((a, b) => mix[b] - mix[a]), lacks = TROOPS.map((_, i) => i).filter((i) => !canRaise(k, i) && (TROOPS[i].art! < 19 || A.magic));
  return h('section', {}, h('h2', {}, 'Heer'), armyBar(mix),
    h('dl', { class: 'facts troops' }, ...last.flatMap((i) => [h('dt', { title: TROOPS[i].hint }, h('i', { class: 'dot', style: `background:${TROOPS[i].color}` }), troopName(A, k, i)), h('dd', {}, `${short(Math.round(r.army * mix[i]))} (${nf.format(Math.round(mix[i] * 100))} %)`)])),
    h('details', { class: 'edit' }, h('summary', {}, 'Was diese Truppen können'), ...last.flatMap((i) => [h('h3', {}, troopName(A, k, i)), h('p', {}, `${TROOPS[i].hint} ${troopUse(i)}`), h('p', { class: 'hint' }, TROOP_TEXTS[i])])),
    P.edit('heer', 'Aufstellung ändern', h('p', { class: 'hint' }, mine ? 'Dein Heer übt sich nach und nach in die neue Aufstellung ein, das dauert einige Jahre.' : 'Die übrigen Truppen teilen sich den Rest.'),
      ...TROOPS.flatMap((t, i) => (canRaise(k, i) ? [P.slide(troopName(A, k, i), aim[i] * 100, (v) => `${v} %`, (v) => save(setShare(aim, i, v / 100))), h('p', { class: 'hint' }, t.hint)] : [])),
      ...lacks.map((i) => h('p', { class: 'hint' }, `${troopName(A, k, i)}: Dafür fehlt den ${k.name} noch das Wissen „${lackOf(i)}“.`)),
      !!r.wish && h('button', { type: 'button', class: 'toggle', disabled: s.busy !== 'nein', onclick: () => save(undefined) }, 'Wieder dem Reich überlassen')));
}
