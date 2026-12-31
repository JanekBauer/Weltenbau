/** Handelswege: Name nach der wichtigsten Ware, eigene Seite, Nummern für Verweise */
import { GOODS, atWar } from '../core/history/trade';
import { alive, tieKey, type Age, type Route } from '../core/history/types';
import { RADIUS_KM } from '../core/sphere';
import { dot } from '../core/vec';
import { short } from './chart';
import { h, nf } from './dom';
import { GOOD_TEXTS } from './goodtexts';
import type { StoryPanel } from './storypanel';

/** Bleibt gleich, solange es den Weg gibt, auch wenn die Liste neu entsteht */
export const wayId = (w: { a: number; b: number }) => w.a * 65536 + w.b;
export const wayOf = (A: Age, id: number) => A.routes.find((w) => wayId(w) === id && alive(A.cities[w.a]) && alive(A.cities[w.b]));
/** Platz der Ware, die auf diesem Weg am meisten wert ist, oder -1 */
export function mainGood(w: Route): number {
  let best = -1, top = 0;
  w.flow.forEach((f, k) => { const v = Math.abs(f) * GOODS[k].base; if (v > top) { top = v; best = k; } });
  return best;
}
export function wayName(w: Route): string {
  const k = mainGood(w);
  return k < 0 ? (w.sea ? 'Seeweg' : 'Straße') : `${GOOD_TEXTS[k].way}${w.sea ? 'route' : 'straße'}`;
}
/** Tage über Land, nach denen die Fracht so viel kostet wie die Ware selbst. Auf See reicht es doppelt so weit. */
export const landReach = (k: number) => GOODS[k].base / (GOODS[k].heavy * Math.min(3, GOODS[k].base ** 0.5) * 0.35);

export function wayPage(P: StoryPanel, A: Age, w: Route): HTMLElement[] {
  const S = P.s.sphere, a = A.cities[w.a], b = A.cities[w.b], ra = A.realms[a.realm], rb = A.realms[b.realm], km = w.cells.slice(1).reduce((s, c, i) => s + RADIUS_KM * Math.acos(Math.min(1, dot(S.at(w.cells[i]), S.at(c)))), 0);
  const place = 1 + A.routes.filter((x) => x.worth > w.worth).length, tie = A.ties[tieKey(a.realm, b.realm)], home = a.realm === b.realm, war = !home && atWar(A, a.realm, b.realm), shut = war || (!home && !!tie && tie.mood < -55), k = mainGood(w);
  const lands = [...new Set(w.cells.map((c) => A.owner[c]))].map((i) => A.realms[i]).filter((r) => r && alive(r) && r !== ra && r !== rb), much = (v: number) => short(Math.max(0.1, +v.toFixed(1)));
  const load = (from: typeof a, to: typeof b, sign: number) => {
    const list = w.flow.map((f, i) => ({ i, v: f * sign })).filter((x) => x.v > 0).sort((x, y) => y.v * GOODS[y.i].base - x.v * GOODS[x.i].base);
    return list.length ? [h('section', {}, h('h2', {}, `Nach ${to.name}`), ...P.long(`weg-${to.id}`, list.map(({ i, v }) => h('button', { type: 'button', class: 'realmrow who', onclick: () => P.act.open({ kind: 'ware', id: i }) }, h('i', { class: 'dot', style: `background:${GOODS[i].color}` }), h('span', {}, GOODS[i].name, h('small', {}, `Preis ${nf.format(+(from.price[i] / GOODS[i].base).toFixed(1))}-fach, am Ziel ${nf.format(+(to.price[i] / GOODS[i].base).toFixed(1))}-fach`)), h('b', {}, much(v))))))] : [];
  };
  return [
    h('section', { class: 'place' }, P.head(h('h2', {}, wayName(w))),
      h('p', { class: 'meta' }, w.sea ? 'Seeweg von ' : 'Handelsweg von ', P.ref('stadt', a.id, a.name), ' nach ', P.ref('stadt', b.id, b.name)),
      P.facts([['Länge', `${nf.format(+km.toPrecision(2))} km`], ['Reise mit Waren', `${nf.format(Math.max(1, Math.round(w.days)))} Tage`], ['Rang', w.worth > 0.4 ? `Platz ${nf.format(place)} von ${nf.format(A.routes.length)}` : 'kaum genutzt'],
        ['Reiche', home ? P.ref('reich', ra.id, ra.name) : h('span', { class: 'stack' }, P.ref('reich', ra.id, ra.name), P.ref('reich', rb.id, rb.name))], ['Führt auch durch', lands.length ? h('span', { class: 'stack' }, ...lands.map((r) => P.ref('reich', r.id, r.name))) : null],
        ['Zoll', shut ? null : home ? 'keiner, alles liegt in einem Reich' : tie?.pact ? 'niedrig, dank Vertrag' : 'üblich an der Grenze']]),
      shut ? h('p', {}, war ? 'Die beiden Reiche führen Krieg. Solange er dauert, kommt hier keine Ware durch.' : 'Die beiden Reiche sind verfeindet und lassen keine Händler durch.')
        : k < 0 ? h('p', {}, 'Zurzeit lohnt sich hier kein Handel. Die Preise in beiden Städten liegen zu nah beieinander für die Kosten des Weges.')
        : h('p', {}, `Händler verdienen am Unterschied der Preise. Die wertvollste Ladung auf diesem Weg: ${GOODS[k].name}. ${GOOD_TEXTS[k].earth}`),
      h('p', { class: 'hint' }, w.sea ? 'Ein Schiff trägt viel und braucht kein Futter. Im Römischen Reich war Fracht über Land je Kilometer vermutlich rund 25-mal so teuer wie über See.' : 'Zugtiere fressen unterwegs einen Teil dessen, was sie ziehen könnten. Schwere und billige Waren kommen deshalb über Land nicht weit.')),
    ...load(a, b, 1), ...load(b, a, -1),
  ];
}
