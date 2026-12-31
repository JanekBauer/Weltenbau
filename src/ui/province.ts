/** Seite einer Provinz und die Felder, mit denen man Provinzen von Hand umbaut */
import { countyOf, foundProvince, joinProvinces, moveTown, provinceOf, provincesOf, realmOf, townsOf } from '../core/history/provinces';
import { calledOf, living, person } from '../core/history/persons';
import { alive, type Age, type City, type Province, type Realm } from '../core/history/types';
import { short } from './chart';
import { provinceWork } from './realmtexts';
import { h, nf } from './dom';
import type { StoryPanel } from './storypanel';
import { names } from './storytext';

const people = (n: number) => short(Math.round(n));
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
const folkIn = (C: City[]) => C.reduce((a, c) => a + c.pop + c.rural, 0);
/** Fläche in Zellen und Menschen in Stadt und Land je Provinz */
function extent(A: Age): { cells: number; people: number }[] {
  const out = (A.provinces ?? []).map(() => ({ cells: 0, people: 0 }));
  for (let i = 0; i < A.home.length; i++) { const p = countyOf(A, i); if (p >= 0) { out[p].cells++; out[p].people += A.pop[i]; } }
  for (const c of A.cities) if (alive(c) && c.prov !== undefined && out[c.prov]) out[c.prov].people += c.pop;
  return out;
}

export function provincePage(P: StoryPanel, A: Age, p: Province): Node[] {
  const s = P.s, seat = A.cities[p.seat], log = s.story!.log.filter((e) => e.year <= A.year && e.text.includes(`{v:${p.id}}`));
  const chronicle = () => h('section', {}, h('h2', {}, 'Chronik'), P.log(log, A, 'Keine Einträge.'));
  if (!alive(p)) return [h('section', { class: 'place' }, P.head(h('h2', {}, p.name)), h('p', { class: 'meta' }, `Provinz vom Jahr ${p.since} bis ${p.gone!}, Hauptort war `, P.ref('stadt', seat.id, seat.name))), chronicle()];
  const r = realmOf(A, p), C = townsOf(A, p.id).sort((a, b) => b.pop - a.pop);
  const { cells, people: all } = extent(A)[p.id];
  const share = (of: (c: City) => number, list: { name: string }[]) => { const m = new Map<number, number>(); for (const c of C) m.set(of(c), (m.get(of(c)) ?? 0) + c.pop + c.rural); return names([...m].sort((a, b) => b[1] - a[1]).map(([id]) => list[id].name)); };
  const others = provincesOf(A, r.id).filter((x) => x.id !== p.id).sort(byName), guests = A.cities.filter((c) => alive(c) && c.realm === r.id && c.prov !== p.id).sort(byName);
  const show = P.act.counties?.(), holders = [...new Set(C.map((c) => c.lord))].map((id) => person(A, id)).filter((q) => living(q));
  const lords = seat.under.filter(([y], i, a) => (a[i + 1]?.[0] ?? A.year + 1) > p.since || y >= p.since);
  return [
    h('section', { class: 'place' }, P.head(P.name(p.name, 'Name der Provinz', (v) => s.editStory((B) => { B.provinces![p.id].name = v; }))),
      h('p', { class: 'meta' }, 'Provinz von ', P.ref('reich', r.id, r.name), `, eingerichtet im Jahr ${p.since}`),
      P.facts([['Hauptort', P.ref('stadt', seat.id, seat.name)], ['Bevölkerung', people(all)], ['Anteil am Reich', r.pop > 0 ? `${nf.format(Math.min(100, Math.round((all / r.pop) * 100)))} %` : null], ['Fläche', `${short(cells * 510.07e6 / A.pop.length)} km²`], ['Völker', share((c) => c.culture, A.cultures)], ['Glaube', share((c) => c.faith, A.faiths)], ['Stimmung', mood(C)], ['Lehen von', holders.length ? h('span', {}, ...holders.flatMap((q, i) => [i ? ', ' : '', P.ref('person', q.id, calledOf(q))])) : null]]),
      provinceWork(A, r.id, C) ? h('p', {}, provinceWork(A, r.id, C)!) : null,
      C.some((c) => P.mine(c)) ? h('button', { type: 'button', class: 'toggle', disabled: s.busy !== 'nein', onclick: () => P.act.desk?.('staedte', C.find((c) => P.mine(c))!.id) }, 'Städte hier verwalten') : null,
      show ? h('button', { type: 'button', class: 'toggle', onclick: show }, 'Provinzen auf der Karte zeigen') : null,
      P.edit('provinz', 'Grenzen und Hauptort ändern',
        P.pick('pv-ort', 'Hauptort', C.map((c) => [c.id, c.name]), p.seat, (v) => s.editStory((B) => { B.provinces![p.id].seat = v; })),
        guests.length > 0 && P.pick('pv-stadt', 'Stadt aufnehmen', [[-1, 'Stadt wählen'], ...guests.map((c): [number, string] => [c.id, `${c.name}${provinceOf(A, c) ? ` (${provinceOf(A, c)!.name})` : ''}`])], -1, (v) => { if (v >= 0) s.editStory((B) => { moveTown(B, v, p.id); }); }),
        others.length > 0 && P.pick('pv-eins', 'Vereinen mit', [[-1, 'Provinz wählen'], ...others.map((x): [number, string] => [x.id, x.name])], -1, (v) => { if (v >= 0) s.editStory((B) => joinProvinces(B, v, p.id)); }))),
    h('section', {}, h('h2', {}, 'Städte'), h('div', { class: 'list' }, ...C.map((c) => h('button', { type: 'button', class: 'realmrow', onclick: () => P.act.open({ kind: 'stadt', id: c.id }) }, h('span', {}, c.name + (c.id === p.seat ? ' (Hauptort)' : '')), h('b', {}, people(c.pop)))))),
    lords.length > 1 ? h('section', {}, h('h2', {}, 'Wechselnde Herren'), h('p', {}, ...lords.flatMap(([y, id], i) => [i ? ', ' : '', P.ref('reich', id, A.realms[id].name), ` (ab ${Math.max(y, i ? y : p.since)})`]), '.')) : null,
    chronicle(),
  ].filter((x) => x !== null);
}
function mood(C: City[]) { const u = C.reduce((a, c) => a + c.unrest * (c.pop + c.rural), 0) / Math.max(1, folkIn(C)); return u > 0.7 ? 'kurz vor dem Aufstand' : u > 0.35 ? 'unruhig' : 'ruhig'; }

/** Abschnitt auf der Seite eines Reichs */
export function provinceList(P: StoryPanel, A: Age, r: Realm): Node[] {
  const size = extent(A), list = provincesOf(A, r.id).map((p) => ({ p, C: townsOf(A, p.id) })).sort((a, b) => size[b.p.id].people - size[a.p.id].people);
  return list.length ? [h('section', {}, h('h2', {}, 'Provinzen'), ...P.long('mehr-provinzen', list.map(({ p, C }) => h('button', { type: 'button', class: 'realmrow', onclick: () => P.act.open({ kind: 'provinz', id: p.id }) }, h('span', {}, `${p.name} (${C.length === 1 ? 'eine Stadt' : `${C.length} Städte`})`), h('b', {}, people(size[p.id].people))))))] : [];
}
/** Auswahl auf der Seite einer Stadt */
export function provincePick(P: StoryPanel, A: Age, c: City): Node {
  const now = provinceOf(A, c), alone = !!now && townsOf(A, now.id).length === 1, list = provincesOf(A, c.realm).sort(byName);
  return P.pick('st-provinz', 'Provinz', [...(now ? [] : [[-2, 'keine'] as [number, string]]), ...list.map((x): [number, string] => [x.id, x.name]), ...(alone ? [] : [[-1, 'Eigene Provinz gründen'] as [number, string]])], now?.id ?? -2,
    (v) => { if (v !== -2) P.s.editStory((B) => { if (v >= 0) moveTown(B, c.id, v); else if (B.cities[c.id].prov === undefined) foundProvince(B, B.cities[c.id]).fixed = true; else moveTown(B, c.id); }); });
}
