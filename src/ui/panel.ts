import { GOODS } from '../core/history/trade';
import { BIOME_NAMES, ORE_NAMES } from '../core/land';
import { patchOf } from '../core/shown';
import { seasonText, stormText, stormsOf } from './stormtexts';
import { DEPOSITS, depositOf } from './oretexts';
import { PLACE_WORDS } from '../core/places';
import { placesOf, titleOf, type PlacePage } from './places';
import type { Session } from '../app/session';
import { landShare } from '../core/tectonics';
import { R2D, toLonLat, type Vec3 } from '../core/vec';
import type { ClimateParams, GeoEvent } from '../core/world';
import { age, h, icon, nf, jumps } from './dom';
import type { JourneyPage, Trip } from './journey';
import type { NotePage } from './notes';
import type { StoryPanel } from './storypanel';
import { rich, type Open, type Ref } from './storytext';
import { slider } from './dialogs';
import { ROCK_NAMES } from '../core/rocks';
import { lifeOf, lifeText, wildAt } from './wildtexts';
import { BEASTS } from './beasttexts';
import { PLANTS } from './planttexts';
import { WONDER_LIFE } from './wonderlife';
import { LAPSE } from '../core/climate';
import { climateChart, climateTwin, dangers, dayText, soilText, soilsOf } from './climatetexts';
import { sagaText, told, wonderName } from './sagas';
import { WONDERS, wonderAt, wonderText } from './wondertexts';
import { moveText } from './movetexts';
import { basinText } from './basintexts';
import { coastText } from './coasttexts';
import { tideText } from './tidetexts';
import { quakeText } from './quaketexts';
import { currentText, depthText } from './seatexts';
import { rockText, section } from './rocktexts';
import { eonAt } from '../core/eons';
import { eonSection, eonsOf } from './eontexts';
import { heightLike, heightRank } from './earthtexts';
import { PlatePage, type PlateActions, type PlateState } from './plates';
import { landingAt } from '../core/history/harbors';
import { siteText } from './citytexts';
import { ZONE_NAMES, natureText, climateFacts, climateWhy, coords, eventText, plateName, terrain, why } from './describe';

export interface PanelActions extends PlateActions {
  closePlace(): void;
  /** Zu einer Stelle fahren und sie aufschlagen */
  goPlace(d: Vec3): void;
  sea(m: number): void;
  climate(c: Partial<ClimateParams>): void;
  goTo(e: GeoEvent): void;
  /** Nur auf dem Handy: das Blatt schließen */
  close(): void;
  back(): void;
  addNote(at: Vec3): void;
  charts(): void;
  moons(): void;
}
export interface PanelState extends PlateState { /** Weltübersicht gewünscht */ over: boolean; /** Ansicht Tierwanderungen: ihr Text steht oben */ herds: boolean; trip: Trip | null; story: boolean; page: Ref | null; place: Vec3 | null }

const LIST = 40;
const w0 = (s: Session, c: number) => s.world.f.height[c] <= s.world.sea;

/** Rechte Seitenleiste, auf dem Handy ein Blatt von unten: Ort, Platte und Welt. */
export class Panel {
  private place = h('section', { class: 'place', 'aria-live': 'polite' });
  readonly plate: PlatePage;
  /** Regler für die ganze Welt. Sie stehen links in ihren Bereichen. */
  readonly sea; readonly warm; readonly wet;
  private facts = h('dl', { class: 'facts' });
  private plates = h('p');
  private events = h('ol', { class: 'events' });
  private eventKey = '';
  private earth: HTMLElement[];
  private times = h('section', {});
  private backBtn = h('button', { type: 'button', class: 'icon', 'aria-label': 'Eine Seite zurück', onclick: () => this.act.back() }, icon('seite'));
  private grip = h('button', { type: 'button', class: 'grip', 'aria-label': 'Blatt größer oder kleiner' });
  private tall = false;
  readonly el: HTMLElement;

  constructor(private s: Session, private act: PanelActions, private story: StoryPanel, private open: Open, private note: NotePage, private trip: JourneyPage, private nature: PlacePage) {
    this.plate = new PlatePage(s, act);
    this.sea = slider('Meeresspiegel', { min: -400, max: 400, step: 10, value: 0, text: (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} m` : 'normal'), input: act.sea, change: act.commit });
    this.warm = slider('Wärme', { min: -12, max: 12, value: 0, text: (v) => (v ? `${v > 0 ? '+' : '−'}${Math.abs(v)} °C` : 'wie auf der Erde'), input: (v) => act.climate({ warm: v }), change: act.commit });
    this.wet = slider('Regen', { min: 40, max: 200, step: 10, value: 100, text: (v) => (v === 100 ? 'wie auf der Erde' : `${v} %`), input: (v) => act.climate({ wet: v / 100 }), change: act.commit });
    this.earth = [h('section', { class: 'place' }, h('header', {}, h('h2', {}, 'Diese Welt'), h('button', { type: 'button', class: 'icon', 'aria-label': 'Schließen', onclick: () => act.close() }, icon('zu'))), this.facts, this.plates, h('button', { type: 'button', class: 'toggle', onclick: () => act.charts() }, 'Diagramme')),
      this.times, h('section', {}, h('h2', {}, 'Was geschah'), this.events)];
    const bar = h('div', { class: 'sheetbar' }, this.backBtn, this.grip, h('button', { type: 'button', class: 'icon', 'aria-label': 'Blatt schließen', onclick: () => act.close() }, icon('zu')));
    this.el = h('aside', { class: 'panel', 'aria-label': 'Angaben zur Welt' }, bar, note.el, trip.el, nature.el, this.place, this.plate.el, story.el, ...this.earth);
    this.sheet();
  }

  set canBack(on: boolean) { this.backBtn.style.visibility = on ? '' : 'hidden'; }
  /** Das Blatt auf dem Handy folgt dem Finger: hoch macht es groß, runter klein und dann zu. */
  private sheet() {
    let from = 0, high = 0, last = 0, speed = 0, held = false, moved = false;
    const stretch = (px: string) => { this.el.style.height = this.el.style.maxHeight = px; };
    const g = this.grip;
    g.addEventListener('pointerdown', (e) => { held = true; moved = false; speed = 0; from = last = e.clientY; high = this.el.offsetHeight; g.setPointerCapture(e.pointerId); });
    g.addEventListener('pointermove', (e) => {
      if (!held) return;
      speed = speed * 0.6 + (e.clientY - last) * 0.4; last = e.clientY;
      if (Math.abs(e.clientY - from) > 6) moved = true;
      if (moved) stretch(`${Math.max(44, Math.min(high + from - e.clientY, innerHeight * 0.72))}px`);
    });
    const end = (e: PointerEvent) => {
      if (!held) return;
      held = false; stretch('');
      const way = e.clientY - from + speed * 12;
      if (!moved || e.type === 'pointercancel') return;
      if (way < -40) this.size(true);
      else if (way > 60) { if (this.tall && way < high * 0.6) this.size(false); else { this.size(false); this.act.close(); } }
    };
    g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    g.addEventListener('click', () => { if (!moved) this.size(!this.tall); moved = false; });
  }
  small() { this.size(false); }
  private size(tall: boolean) { this.tall = tall; this.el.classList.toggle('tall', tall); }

  update(st: PanelState) {
    const { s } = this, w = s.world;
    const own = st.page?.kind === 'notiz' || st.page?.kind === 'reise' || st.page?.kind === 'natur';
    this.note.update(st.page?.kind === 'notiz' ? st.page.id : null);
    this.trip.update(st.page?.kind === 'reise' ? st.trip : null);
    this.nature.update(st.page?.kind === 'natur' ? st.page.id : null);
    this.el.classList.toggle('own', own);
    if (own) return;
    this.drawPlace(st);
    this.story.el.hidden = !st.story || (!st.page && !st.over) || (!st.page && !!st.place);
    for (const e of this.earth) e.hidden = st.story || !st.over || !!st.place || st.plateTool;
    if (st.story) { this.plate.el.hidden = true; this.story.update(st.page); return; }
    this.plate.update(st);
    this.facts.replaceChildren(...([
      ['Alter', age(w.t)], ['Land', `${Math.round(landShare(w) * 100)} %`], ['Meeresspiegel', w.sea ? `${w.sea > 0 ? '+' : '−'}${nf.format(Math.abs(w.sea))} m` : 'normal'], ['Platten', String(w.plates.filter((p) => p.alive).length)],
    ] as const).flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]));
    const size = new Map<number, number>();
    for (const p of w.f.plate) size.set(p, (size.get(p) ?? 0) + 1);
    this.plates.replaceChildren('Die größten Platten: ', ...[...size].sort((a, b) => b[1] - a[1]).slice(0, 5).flatMap(([p, n], i) => [i ? ', ' : '', h('button', { type: 'button', class: 'ref', onclick: () => this.act.showPlate(p) }, plateName(w, p)), ` (${Math.round((n / w.cells) * 100)} %)`]), '.');
    this.drawEvents();
    if (s.busy !== 'nein') { for (const b of this.times.querySelectorAll('button')) b.disabled = true; return; }
    const list = eonsOf(s);
    this.times.hidden = list.length < 2;
    this.times.replaceChildren(...eonSection(s, list, eonAt(list, w.t), (t) => s.seek(t)));
  }

  /** Regler auf den Stand der Welt bringen, auch wenn die Seitenleiste zu ist */
  knobs() {
    const w = this.s.world;
    this.sea.input.disabled = this.s.busy === 'entsteht';
    if (document.activeElement !== this.sea.input) this.sea.set(w.sea);
    this.warm.input.disabled = this.wet.input.disabled = this.s.busy === 'entsteht';
    if (document.activeElement !== this.warm.input) this.warm.set(w.climate.warm);
    if (document.activeElement !== this.wet.input) this.wet.set(Math.round(w.climate.wet * 100));
  }

  private drawPlace(st: PanelState) {
    this.place.hidden = !st.place;
    if (!st.place) return;
    const { world: w, sphere: S } = this.s, c = this.s.cellAt(st.place), m = Math.round((w.f.height[c] - w.sea) / 10) * 10, id = w.f.plate[c];
    const lat = toLonLat(st.place)[1] * R2D, k = this.s.nature?.climate, land = k && k.zone[c] > 0;
    const sight = this.sight(c), nature = this.s.nature ? natureText(w, this.s.nature, c, (d) => (this.inland(d) ? 'in ein Binnenmeer' : 'ins Meer')) : '';
    this.place.replaceChildren(
      h('header', {}, h('h2', {}, sight ?? terrain(w, c)), h('button', { type: 'button', class: 'icon', 'aria-label': 'Ort schließen', onclick: this.act.closePlace }, icon('zu'))),
      h('p', { class: 'meta' }, `${sight ? `${terrain(w, c)}. ` : ''}${m >= 0 ? `Im Mittel ${nf.format(m)} m hoch` : `Im Mittel ${nf.format(-m)} m tief`}, ${coords(st.place)}.${m > 0 ? ` ${heightLike(m)} ${heightRank(w, c)}` : ''}`),
      ...(sight ? [...this.wonder(c), ...this.around(c)] : this.around(c)),
      ...(st.herds ? this.moves(c) : []),
      ...this.dwellers(st, c),
      ...this.mine(st, c),
      ...this.siting(st, c),
      h('h3', {}, 'Warum ist das hier so?'), h('p', {}, why(w, c)),
      ...this.coast(c),
      ...this.tide(c),
      ...this.basin(c),
      h('h3', {}, 'Erdbeben'), h('p', {}, quakeText(this.s, c)),
      ...(this.s.nature?.land.rock[c] ? [h('h3', {}, `Gestein: ${ROCK_NAMES[this.s.nature.land.rock[c]]}`), h('p', {}, rockText(this.s.nature, c))] : []),
      ...(this.s.nature ? [section(S, w, this.s.nature, st.place, (p) => plateName(w, p), (d) => this.act.goPlace(d))] : []),
      ...(this.s.nature && !land && m <= 0 && !this.inland(c) ? [h('h3', {}, 'Im Meer'), ...[depthText(this.s, c), currentText(this.s, c), nature].filter(Boolean).map((t) => h('p', {}, t))] : nature ? [h('h3', {}, land ? 'Natur' : 'Im Meer'), h('p', {}, nature), ...(land ? [h('p', {}, soilText(soilsOf(S, w, this.s.nature!)[c]))] : [])] : []),
      ...this.wild(c),
      ...(st.herds ? [] : this.moves(c)),
      ...(k ? [h('h3', {}, land ? `Klima: ${ZONE_NAMES[k.zone[c]]}` : 'Klima'), h('p', {}, climateFacts(w, k, c)), ...(land ? [climateChart(k, w.f.height[c] - w.sea, lat, c)] : []), h('p', {}, [climateWhy(w, k, lat, c), seasonText(this.s, c), stormText(this.s, c), dayText(lat), land ? currentText(this.s, c) : '', land ? climateTwin(k.sea[c] - LAPSE * Math.max(0, w.f.height[c] - w.sea), k.swing[c], k.rain[c], k.summer[c]) : ''].filter(Boolean).join(' ')), ...(land ? [h('p', {}, dangers(S, w, this.s.nature!, c, stormsOf(this.s)?.hits[c]))] : [])] : []),
      h('button', { type: 'button', class: 'toggle', disabled: this.s.busy !== 'nein', onclick: () => this.act.addNote(st.place!) }, 'Notiz hier setzen'),
      h('button', { type: 'button', class: 'link', onclick: () => this.act.showPlate(id) }, `Platte ${plateName(w, id)} ansehen`));
    const heads = [...this.place.querySelectorAll<HTMLElement>('h3')];
    if (heads.length > 3) this.place.querySelector('.meta')!.after(jumps(heads, (t) => (t.startsWith('Warum') ? 'Entstehung' : t.split(':')[0])));
  }
  private coast(c: number): Node[] { const t = coastText(this.s, c); return t ? [h('h3', {}, `Küste: ${t.name}`), ...t.text.map((x) => h('p', {}, x))] : []; }
  private tide(c: number): Node[] { const t = tideText(this.s, c); return t.length ? [h('h3', {}, 'Ebbe und Flut'), ...t.map((x) => h('p', {}, x)), h('button', { type: 'button', class: 'link', onclick: () => this.act.moons() }, 'Monde ansehen und ändern')] : []; }
  private basin(c: number): Node[] {
    const t = this.s.busy === 'nein' || this.s.busy === 'erzählt' ? basinText(this.s, c) : null, L = placesOf(this.s), r = t?.river;
    return t ? [h('h3', {}, 'Flussgebiet'), ...t.text.map((x) => h('p', {}, x)), ...(r && L ? [h('p', {}, 'Der Hauptfluss: ', h('button', { type: 'button', class: 'ref', onclick: () => this.open({ kind: 'natur', id: r.id }) }, titleOf(L, r)))] : [])] : [];
  }
  /** Steht hier ein Naturwunder, heißt die Seite nach ihm */
  private sight(c: number): string | null { const w = this.s.busy === 'nein' || this.s.busy === 'erzählt' ? wonderAt(this.s, c) : null, name = w && wonderName(this.s, w); return w && `${WONDERS[w.kind].name}${name ? ` ${name}` : ''}`; }
  private wonder(c: number): Node[] {
    const w = this.s.busy === 'nein' || this.s.busy === 'erzählt' ? wonderAt(this.s, c) : null;
    if (!w) return [];
    const tale = told(this.s, w);
    return [h('h3', {}, 'Naturwunder'), ...wonderText(w).map((x) => h('p', {}, x)), h('h4', {}, 'Leben an diesem Ort'), h('p', {}, WONDER_LIFE[w.kind].life), h('h4', {}, 'Wer hierher reist'), h('p', {}, WONDER_LIFE[w.kind].visit), ...(tale ? sagaText(tale).map((x) => h('p', {}, x)) : [])];
  }
  private moves(c: number): Node[] { const t = this.s.busy === 'nein' || this.s.busy === 'erzählt' ? moveText(this.s, c) : []; return t.length ? [h('h3', {}, 'Tierwanderungen'), ...t.map((x) => h('p', {}, x))] : []; }
  private wild(c: number): Node[] {
    const L = this.s.busy === 'nein' || this.s.busy === 'erzählt' ? lifeOf(this.s) : null, t = L ? lifeText(this.s, L, placesOf(this.s), c) : [];
    const own = L ? wildAt(this.s, L, c) : null, told = (names: string[], from: Record<string, string>) => h('ul', { class: 'kinds' }, ...names.map((n) => h('li', {}, h('b', {}, `${n[0].toUpperCase()}${n.slice(1)}: `), from[n])));
    return t.length ? [h('h3', {}, 'Pflanzen und Tiere'), ...t.map((x) => h('p', {}, x)), ...(own ? [h('h4', {}, 'Tiere dieser Gegend'), told(own[1], BEASTS), h('h4', {}, 'Pflanzen dieser Gegend'), told(own[0], PLANTS)] : [])] : [];
  }
  /** Fluss, Gebirge, Meer oder Wald, zu dem die Stelle gehört */
  private around(c: number): Node[] {
    const L = placesOf(this.s), list = L?.places.of(c) ?? [];
    const w = this.s.world, B = this.s.nature?.land.biome, wild = B && w.f.height[c] > w.sea && this.s.busy !== 'läuft' ? [h('p', { class: 'around' }, `${BIOME_NAMES[B[c]]}, am Stück etwa ${nf.format(+((patchOf(this.s.sphere, c, (x) => (w.f.height[x] > w.sea ? B[x] : -1)).length * 510.07e6) / w.cells).toPrecision(2))} km².`)] : [];
    return list.length ? [...wild, h('p', { class: 'around' }, ...list.flatMap((p, i) => [i ? ', ' : '', `${L!.names.has(p.id) ? `${PLACE_WORDS[p.kind]} ` : ''}`, h('button', { type: 'button', class: 'ref', onclick: () => this.open({ kind: 'natur', id: p.id }) }, titleOf(L!, p))]))] : wild;
  }
  /** Ob hier eine Stadt entstehen könnte und warum */
  private siting(st: PanelState, c: number): Node[] {
    const G = this.s.busy === 'nein' || this.s.busy === 'erzählt' ? this.s.ground : undefined, A = st.story ? this.s.age : undefined;
    return !G || G.wet[c] || A?.cities.some((t) => t.cell === c && t.gone === undefined) ? [] : [h('h3', {}, 'Lage für eine Stadt'), h('p', {}, siteText(G, c, A && landingAt(A, c)?.use))];
  }
  /** Bodenschatz: wer ihn abbaut, mit Verweis auf die Ware */
  private mine(st: PanelState, c: number): Node[] {
    const ore = this.s.nature?.land.ore[c] ?? 0, A = this.s.age, good = GOODS.findIndex((g) => g.name === ORE_NAMES[ore]);
    const kind = this.s.nature ? depositOf(this.s.sphere, this.s.world, this.s.nature, c) : null;
    if (!kind) return [];
    const D = DEPOSITS[kind], word = ORE_NAMES[ore], out = [h('h3', {}, D.name.includes(word) || word === 'Sternerz' ? `Bodenschatz: ${D.name}` : `Bodenschatz: ${word}, ${D.name}`),
      h('p', {}, `${this.s.world.f.ore[c] ? 'Diesen Schatz hast du hier versteckt. ' : ''}${D.how}`), h('p', {}, `${D.sign} ${D.dig}`), h('p', {}, D.earth)];
    if (!st.story || !A || good < 0) return out;
    const t = A.cities[A.home[c]], ware = h('button', { type: 'button', class: 'ref', onclick: () => this.open({ kind: 'ware', id: good }) }, GOODS[good].name);
    return [...out, h('p', {}, ...(t ? ['Was die Menschen hier an ', ware, ' abbauen, geht zuerst nach ', h('button', { type: 'button', class: 'ref', onclick: () => this.open({ kind: 'stadt', id: t.id }) }, t.name), '.'] : ['Noch holt hier niemand ', ware, '. Dafür müsste erst eine Stadt in der Nähe entstehen.']))];
  }
  private dwellers(st: PanelState, c: number): Node[] {
    const A = this.s.age;
    if (!st.story || !A || w0(this.s, c)) return [];
    const k = A.cultures[A.folk[c]], r = A.realms[A.owner[c]], t = A.cities[A.home[c]], area = 510.07e6 / A.pop.length;
    return [h('h3', {}, 'Wer hier lebt'), h('p', {}, k ? `${k.name} (${A.races[k.race].name}), etwa ${nf.format(+(A.pop[c] / area).toPrecision(2))} je km².${k.from !== undefined ? ` Ihre Sprache ist seit dem Jahr ${k.since} eine eigene und mit der der ${A.cultures[k.from].name} verwandt.` : ''}` : 'Niemand, das Land ist unbesiedelt.', ' ',
      ...(r ? rich(A, `Das Land gehört zu {r:${r.id}}${t ? ` und versorgt {c:${t.id}}` : ''}.`, this.open) : k ? ['Kein Reich herrscht über sie.'] : []))];
  }
  /** Gehört die Wasserzelle zu einem kleinen, abgeschlossenen Becken? */
  private inland(c: number): boolean {
    const { sphere: S, world: w } = this.s, seen = new Set([c]), list = [c], most = w.cells * 0.05;
    for (let i = 0; i < list.length && list.length < most; i++) for (let q = S.off[list[i]]; q < S.off[list[i] + 1]; q++) {
      const m = S.nb[q];
      if (!seen.has(m) && w.f.height[m] <= w.sea) { seen.add(m); list.push(m); }
    }
    return list.length < most;
  }
  private drawEvents() {
    const list = this.s.events, now = this.s.world.t, key = `${list.length}/${list.at(-1)?.t}/${now}/${this.s.busy === 'nein'}/${this.s.world.seed}`;
    if (key === this.eventKey) return;
    this.eventKey = key;
    if (!list.length) { this.events.replaceChildren(h('li', { class: 'hint' }, 'Noch nichts. Lass die Zeit laufen, dann stehen hier Zusammenstöße und Brüche.')); return; }
    this.events.replaceChildren(...list.slice(-LIST).reverse().map((e) =>
      h('li', { class: e.t > now ? 'later' : '' }, h('button', { type: 'button', disabled: this.s.busy !== 'nein', onclick: () => this.act.goTo(e) },
        h('span', { class: 'when' }, `${nf.format(e.t)} Mio.`), h('span', {}, eventText(this.s.world, e))))));
  }
}
