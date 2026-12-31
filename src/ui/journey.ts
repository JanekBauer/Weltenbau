import type { Session } from '../app/session';
import { RIDES, travel, type Journey, type Stop, type Wish } from '../core/history/travel';
import { h, icon, nf } from './dom';
import { placesOf, titleOf } from './places';
import { rich, type Ref } from './storytext';
import { diary, span, supplies, tripLike } from './triptexts';

export interface Trip extends Wish { from: number; to: number }
const LEVEL = ['Ruhige Reise', 'Reise mit Vorsicht', 'Gefährliche Reise'];
export interface TripActions { open(r: Ref): void; close(): void; change(t: Trip): void; again(): void; /** Rundflug über dem Weg beginnen oder anhalten */ fly(): void; flying(): boolean; back(): (() => void) | undefined }

export class JourneyPage {
  readonly el = h('div', { class: 'story journey' });
  /** gemerkt, damit nicht jedes Auffrischen neu sucht */
  private made: { key: string; age: unknown; j: Journey | null } | null = null;
  constructor(private s: Session, private act: TripActions) {}
  find(t: Trip | null): Journey | null {
    const A = this.s.age, G = this.s.ground;
    if (!t || t.to < 0 || !A || !G) return null;
    const key = [t.from, t.to, t.ride, t.ship].join();
    // Während die Jahre laufen, bleibt der gefundene Weg stehen
    if (this.made?.key !== key || (this.made.age !== A && this.s.busy === 'nein')) this.made = { key, age: A, j: travel(A, G, t.from, t.to, t) };
    return this.made.j;
  }
  private compare = false;
  /** Dieselbe Reise mit jeder Fortbewegung. Erst beim Aufklappen gesucht, das kostet je einen Weg. */
  private others(t: Trip) {
    const A = this.s.age!, G = this.s.ground!, list = h('dl', { class: 'facts' }), fill = () => list.replaceChildren(...RIDES.flatMap(([n], i) => { const d = i === t.ride ? this.find(t) : travel(A, G, t.from, t.to, { ...t, ride: i }); return [h('dt', {}, n), h('dd', {}, d ? `${nf.format(Math.max(1, Math.ceil(d.days)))} ${d.days <= 1 ? 'Tag' : 'Tage'}` : 'kein Weg')]; }));
    if (this.compare) fill();
    return h('details', { class: 'edit', open: this.compare, ontoggle: (e: Event) => { const o = (e.target as HTMLDetailsElement).open; if (o && !this.compare) fill(); this.compare = o; } }, h('summary', {}, 'Wie lange es sonst dauert'), list);
  }
  private tale(j: Journey) {
    const G = this.s.ground!, L = placesOf(this.s), legs = diary(G, j, L ? (c) => L.places.of(c).filter((p) => L.names.has(p.id) && p.kind > 2).map((p) => p.id) : undefined);
    return h('ol', { class: 'events chron legs' }, ...legs.map((x) => h('li', { class: 'w1' }, h('b', {}, span(x.from, x.to)), h('p', {}, x.text, ...(L && x.seen.length ? [' Auf der Karte steht hier: ', ...x.seen.slice(0, 4).flatMap((id, i) => [i ? ', ' : '', h('button', { type: 'button', class: 'ref', onclick: () => this.act.open({ kind: 'natur', id }) }, titleOf(L, L.places.byId.get(id)!))]), '.'] : [])))));
  }
  /** Name eines Ortes: die Stadt selbst oder die nächste */
  place(cell: number, exact = true): string {
    const A = this.s.age!, c = A.cities.find((x) => x.cell === cell && x.gone === undefined);
    if (c) return c.name;
    const home = A.cities[A.home[cell]];
    return home && home.gone === undefined ? `${exact ? 'Umland von ' : ''}${home.name}` : 'Wildnis';
  }
  update(t: Trip | null) {
    this.el.hidden = !t;
    if (!t || !this.s.age) return;
    if (this.el.contains(document.activeElement) && (document.activeElement as HTMLElement).matches('select')) return;
    const A = this.s.age, j = this.find(t), back = this.act.back(), change = (x: Partial<Trip>) => this.act.change({ ...t, ...x });
    const ride = h('select', { id: 'rs-art', onchange: () => { ride.blur(); change({ ride: +ride.value }); } }, ...RIDES.map(([n], i) => h('option', { value: i }, n)));
    ride.value = String(t.ride);
    const ship = h('input', { type: 'checkbox', id: 'rs-schiff', checked: t.ship, onchange: () => change({ ship: ship.checked }) });
    const btn = (text: string, on: () => void) => h('button', { type: 'button', class: 'toggle', onclick: on }, text);
    const day = (v: number) => (v < 1 ? 'Tag 1' : `Tag ${Math.floor(v) + 1}`), town = (x: Stop) => (x.city === undefined ? this.place(x.cell) : h('button', { type: 'button', class: 'ref', onclick: () => this.act.open({ kind: 'stadt', id: x.city! }) }, A.cities[x.city].name));
    const said = { start: ['Aufbruch: '], stadt: [''], ablegen: ['Leinen los: '], landen: ['An Land: '], ziel: ['Ankunft: '] };
    this.el.replaceChildren(
      h('section', { class: 'place' }, h('header', {}, back && h('button', { type: 'button', class: 'icon', 'aria-label': 'Eine Seite zurück', onclick: back }, icon('seite')), h('h2', {}, `Von ${this.place(t.from, false)} nach ${this.place(t.to, false)}`), h('button', { type: 'button', class: 'icon', 'aria-label': 'Reise schließen', onclick: () => this.act.close() }, icon('zu'))),
        ...(j ? [h('p', { class: `level l${j.level}` }, LEVEL[j.level]), h('dl', { class: 'facts' }, ...([['Dauer', j.days < 1 ? 'weniger als ein Tag' : `${nf.format(Math.ceil(j.days))} ${Math.ceil(j.days) === 1 ? 'Tag' : 'Tage'}`], ['Strecke', `${nf.format(Math.round(j.km / 5) * 5)} km`], ...(j.seaKm > 5 ? [['Davon zur See', `${nf.format(Math.round(j.seaKm / 5) * 5)} km`]] : []), ...(j.days > 365 ? [['Ankunft im Jahr', String(A.year + Math.floor(j.days / 365))]] : [])] as string[][]).flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])), h('p', {}, supplies(j)), ...(tripLike(j.km) ? [h('p', { class: 'hint' }, `Der Weg ist ${tripLike(j.km)}.`)] : []), this.others(t)]
          : [h('p', {}, t.ship ? 'Dorthin führt kein Weg. Schiffe legen nur in Städten mit Hafen ab, und von hier ist keine zu erreichen.' : 'Dorthin führt kein Landweg. Erlaube Schiffe, um das Meer zu überqueren.')]),
        h('div', { class: 'field' }, h('label', { for: 'rs-art' }, 'Fortbewegung'), ride), h('label', { class: 'check' }, ship, 'Schiffe erlauben'),
        ...(j && j.pts.length > 1 ? [h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'primary', onclick: () => this.act.fly() }, this.act.flying() ? 'Flug anhalten' : 'Weg abfliegen'))] : []),
        h('div', { class: 'buttons' }, btn('Umkehren', () => change({ from: t.to, to: t.from })), btn('Neue Reise', () => this.act.again()))),
      ...(j ? [h('section', {}, h('h2', {}, 'Gefahren'), j.dangers.length ? h('ul', { class: 'dangers' }, ...j.dangers.map((d) => h('li', { class: `w${d.weight}` }, d.war === undefined ? h('span', {}, ...rich(A, d.text, this.act.open)) : h('button', { type: 'button', class: 'ref', onclick: () => this.act.open({ kind: 'krieg', id: d.war! }) }, ...rich(A, d.text, this.act.open).map((x) => (typeof x === 'string' ? x : x.textContent!)))))) : h('p', {}, 'Auf diesem Weg droht nichts Besonderes.')),
        h('section', {}, h('h2', {}, 'Reisetagebuch'), this.tale(j)),
        h('section', {}, h('h2', {}, 'Stationen'), h('ol', { class: 'events chron' }, ...j.stops.map((x) => h('li', { class: x.what === 'stadt' ? 'w1' : 'w2' }, h('span', { class: 'when' }, day(x.day)), h('p', {}, said[x.what][0], town(x)))))),
        ...(j.realms.length ? [h('section', {}, h('h2', {}, 'Durchquerte Reiche'), h('div', { class: 'list' }, ...j.realms.map((r) => h('button', { type: 'button', class: 'ref', onclick: () => this.act.open({ kind: 'reich', id: r }) }, A.realms[r].name))))] : [])] : []));
  }
}
