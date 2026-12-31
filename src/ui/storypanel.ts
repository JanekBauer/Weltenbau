import { cityLand, landSection } from './landtexts';
import { eraText, when } from './calendar';
import type { Session } from '../app/session';
import { conquer, crown, decree, giveCity, removeCity, settleWar } from '../core/history/edit';
import { runs } from '../core/powers';
import { ageName } from '../core/history/history';
import { epochAt, epochsOf, type Epoch } from '../core/history/epochs';
import { weatherName } from '../core/history/seasons';
import { borders, grip, citiesOf, reasonName, warOf } from '../core/history/politics';
import { GOODS } from '../core/history/trade';
import { crewText, pirateSection, smokeOut, spyDialog } from './shadow';
import { ARTS } from '../core/history/lore';
import { WONDER_TEXTS, cityStory, curve, popCurve } from './citytexts';
import { areaLike, govText, heirsOf, pactText, rise, tieWhy, warRecord } from './realmtexts';
import { artPage } from './arts';
import { loreDialog } from './lore';
import { goodPage } from './goods';
import { faithDialog, faithPage, faithSection } from './faiths';
import { GOVS, alive, tieKey, type Age, type City, type Happening, type Kind, type Nest, type Province, type Realm, type War } from '../core/history/types';
import { annals } from '../core/history/annals';
import { armsOf } from '../core/history/arms';
import { lordTitle } from '../core/history/fiefs';
import { calledOf, grown, inherits, person, rulerOf, signed } from '../core/history/persons';
import { WORKS, worksOf } from '../core/history/works';
import { provinceOf } from '../core/history/provinces';
import type { Vec3 } from '../core/vec';
import { armySection } from './army';
import { battleList } from './battle';
import { tideFigure, warStory } from './wartexts';
import { EPOCH_EARTH, records } from './records';
import { armsDialog, armsSvg } from './arms';
import { short } from './chart';
import { slider } from './dialogs';
import { h, icon, nf, jumps } from './dom';
import { court, housePage, past, personPage, titleFor } from './family';
import { folkPage } from './folkpage';
import { mixSection } from './mixture';
import { handSection, writeDialog } from './hand';
import { kinDialog } from './kin';
import { playPage, role } from './play';
import { portrait } from './portrait';
import { provinceList, provincePage, provincePick } from './province';
import type { Stage } from './stage';
import { look, pips } from './stage';
import type { Tab } from '../core/history/manage';
import { relicsIn, relicsOf } from '../core/history/relics';
import { wayId, wayName, wayOf, wayPage } from './ways';
import { villageAt } from '../core/history/villages';
import { villagePage } from './villagepage';
import { relicPage, relicSection, treasures } from './relics';
import { rust } from '../core/history/rust';
import { dearText, govName, names, plain, rich, stateOf, type Ref } from './storytext';

export interface StoryActions {
  open(r: Ref | null): void;
  look(at: Vec3): void;
  charts(realm?: number, key?: string): void;
  peoples(): void;
  plan?(city: number): void;
  /** Springt zu diesem Jahr */
  year?(y: number): void;
  /** Der nächste Tipp auf die Karte versetzt diese Stadt. */
  move(city: number): void;
  /** Eine Seite zurück. Ohne Funktion gibt es keine. */
  back?(): (() => void) | undefined;
  said?(text: string): void;
  /** Zelle in der Bildmitte */
  middle?(): number;
  search?(): void;
  /** Fenster für mehrere Verläufe */
  whatIf?(): void;
  book?(): void;
  /** Kartenebene der Provinzen einschalten, ohne Funktion ist sie es schon */
  counties?(): (() => void) | undefined;
  lapse?(): void;
  /** Reise planen, die in dieser Stadt beginnt */
  trip?(city: number): void;
  /** Herrscher-Modus: Rolle wählen, Spieltisch, ein Jahr weiter und weiter bis zur nächsten Entscheidung */
  begin?(who?: number): void;
  stage?: Stage;
  /** Fenster für die Verwaltung des eigenen Landes, wenn gewünscht gleich bei einer Stadt */
  desk?(tab?: Tab, city?: number): void;
  next?(): void;
  skip?(): void;
}
const FILTERS: [string, string, (e: Happening) => boolean][] = [
  ['wichtig', 'Wichtiges', (e) => e.weight >= 2], ['welt', 'Nur Weltereignisse', (e) => e.weight >= 3], ['alles', 'Alles', () => true],
  ...([['krieg', 'Kriege und Frieden', ['krieg', 'frieden', 'schlacht', 'aufstand']], ['bund', 'Verträge', ['bund']], ['reich', 'Reiche und Herrscher', ['reich', 'herrscher']], ['familie', 'Familien, Intrigen und Helden', ['familie', 'intrige', 'held']], ['stadt', 'Städte und Bauten', ['stadt', 'bau']], ['wissen', 'Wissen und Glauben', ['wissen', 'glaube']], ['volk', 'Völker und Sprachen', ['volk']], ['schatten', 'Piraten und Spione', ['pirat', 'spion']], ['not', 'Seuchen und Not', ['seuche', 'not']]] as [string, string, Kind[]][])
    .map(([k, n, kinds]): [string, string, (e: Happening) => boolean] => [k, n, (e) => kinds.includes(e.kind)]),
];
export const STRATA_COLORS = ['#6a4ce2', '#ee7fac', '#257de0', '#f2a600', '#008a17', '#8b9ba2'];
const people = (n: number) => short(Math.round(n));
const mood = (m: number) => (m > 45 ? 'eng befreundet' : m > 18 ? 'freundlich' : m > -12 ? 'kühl' : m > -40 ? 'gespannt' : 'verfeindet');

const listed = (l: Node[]) => h('span', {}, ...l.flatMap((x, i) => (i ? [', ', x] : [x])));

/** Seitenleiste der Geschichte: Welt, Reich, Stadt oder Krieg */
export class StoryPanel {
  readonly el = h('div', { class: 'story' });
  private filter = 'wichtig';
  private more = 40;
  private key = '';
  private allRealms = false;
  private allTribes = false;
  private allFaiths = false;
  /** Aufgeklappte Bereiche zum Ändern bleiben offen, wenn sich die Seite auffrischt */
  private opened = new Set<string>(['taten-reich', 'taten-familie', 'taten-selbst']);
  private mute = false;
  constructor(readonly s: Session, readonly act: StoryActions) { this.el.addEventListener('change', (e) => { if (this.mute) e.stopPropagation(); }, true); }
  private known() { const A = this.s.age, l = this.last; return !!A && (!l || !!(l.kind === 'spiel' ? A.play : l.kind === 'nest' ? A.nests?.[l.id] : l.kind === 'dorf' ? villageAt(A, l.id) : l.kind === 'schatz' ? A.relics?.[l.id] : l.kind === 'glaube' ? A.faiths[l.id] : l.kind === 'ware' ? GOODS[l.id] : l.kind === 'weg' ? wayOf(A, l.id) : l.kind === 'kunst' ? ARTS[l.id] : l.kind === 'provinz' ? A.provinces?.[l.id] : l.kind === 'volk' ? A.cultures[l.id] : l.kind === 'reich' ? A.realms[l.id] : l.kind === 'stadt' ? A.cities[l.id] : l.kind === 'person' ? annals(this.s.story, A).get(l.id) : l.kind === 'haus' ? A.houses?.[l.id] : A.wars[l.id])); }

  update(page: Ref | null) {
    let A = this.s.age;
    const key = `${page?.kind}${page?.id}`, typing = this.el.contains(document.activeElement) && (document.activeElement as HTMLElement).matches('input:not([type=checkbox]), select');
    // Wer gerade etwas eintippt oder auswählt, dem wird das Feld nicht unter der Hand ersetzt
    if (typing && key === this.key) return;
    // Vor dem Seitenwechsel wird eine angefangene Eingabe übernommen, solange es das Reich oder die Stadt noch gibt
    if (typing) { this.mute = !this.known(); this.key = key; (document.activeElement as HTMLElement).blur(); this.mute = false; A = this.s.age; this.key = ''; }
    if (key !== this.key) this.more = 40;
    this.key = key;
    if (!A) { this.el.replaceChildren(h('section', {}, h('h2', {}, 'Noch keine Völker'), h('p', {}, 'Diese Welt ist leer. Setz die ersten Stämme aus und sieh zu, wie Städte, Reiche und Handelswege entstehen.'), h('button', { type: 'button', class: 'primary', disabled: this.s.busy !== 'nein' || !this.s.nature, onclick: () => this.act.peoples() }, 'Völker erschaffen'))); return; }
    if (page?.kind === 'spiel' && A.play) { this.last = page; this.el.replaceChildren(...playPage(this, A)); return; }
    if (page?.kind === 'volk' && A.cultures[page.id]) { this.last = page; this.fill(...folkPage(this, A, A.cultures[page.id])); return; }
    const who = page?.kind === 'person' ? annals(this.s.story, A).get(page.id) : undefined, house = page?.kind === 'haus' ? A.houses?.[page.id] : undefined;
    if (who || house) { this.last = page; this.fill(...(who ? personPage(this, A, who) : housePage(this, A, house!))); return; }
    const village = page?.kind === 'dorf' ? villageAt(A, page.id) : undefined;
    if (village) { this.last = page; this.fill(...villagePage(this, A, this.s.ground, village)); return; }
    this.fill(...(page?.kind === 'reich' && A.realms[page.id] ? this.realm(A, A.realms[page.id]) : page?.kind === 'stadt' && A.cities[page.id] ? this.city(A, A.cities[page.id]) : page?.kind === 'krieg' && A.wars[page.id] ? this.war(A, A.wars[page.id]) : page?.kind === 'ware' && GOODS[page.id] ? goodPage(this, A, page.id) : page?.kind === 'weg' && wayOf(A, page.id) ? wayPage(this, A, wayOf(A, page.id)!) : page?.kind === 'kunst' && ARTS[page.id] ? artPage(this, A, page.id) : page?.kind === 'glaube' && A.faiths[page.id] ? faithPage(this, A, A.faiths[page.id]) : page?.kind === 'schatz' && A.relics?.[page.id] ? relicPage(this, A, A.relics[page.id]) : page?.kind === 'nest' && A.nests?.[page.id] ? this.nest(A, A.nests[page.id]) : page?.kind === 'provinz' && A.provinces?.[page.id] ? this.province(A, A.provinces[page.id]) : this.world(A)));
  }

  /** Setzt die Seite ein. Lange Seiten bekommen unter der Überschrift Sprungmarken zu ihren Abschnitten. */
  private fill(...kids: (Node | string)[]) {
    this.el.replaceChildren(...kids);
    const heads = [...this.el.querySelectorAll<HTMLElement>(':scope > section:not(.place) h2')], head = this.el.querySelector('.place > header');
    if (heads.length < 4 || !head) return;
    const meta = this.el.querySelector('.place > .meta');
    (meta ?? head).after(jumps(heads));
  }
  /** Lange Liste: die ersten Zeilen sofort, der Rest zum Aufklappen */
  long(key: string, rows: Node[], first = 5): Node[] {
    if (rows.length <= first + 2) return [h('div', { class: 'list' }, ...rows)];
    return [h('div', { class: 'list' }, ...rows.slice(0, first)), this.edit(key, `${rows.length - first} weitere`, h('div', { class: 'list' }, ...rows.slice(first)))];
  }
  head(title: Node) { const back = this.act.back?.(); return h('header', {}, back && h('button', { type: 'button', class: 'icon', 'aria-label': 'Eine Seite zurück', onclick: back }, icon('seite')), title, h('button', { type: 'button', class: 'icon', 'aria-label': 'Schließen', onclick: () => this.act.open(null) }, icon('zu'))); }
  facts(list: [string, string | Node | null | undefined][]) { return h('dl', { class: 'facts' }, ...list.filter(([, b]) => b).flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b as string)])); }
  /** Farbschlüssel zur Karte, solange die Seite offen ist */
  colors(list: [string, string][]) { return h('p', { class: 'mapkey' }, ...list.map(([c, t]) => h('span', {}, h('i', { style: `background:${c}` }), t))); }
  ref(kind: Ref['kind'], id: number, text: string) { return h('button', { type: 'button', class: 'ref', onclick: () => this.act.open({ kind, id }) }, text); }
  private chip(r: Realm) { return h('button', { type: 'button', class: 'realmrow', onclick: () => this.act.open({ kind: 'reich', id: r.id }) }, armsSvg(armsOf(this.s.age!, r, this.s.world.seed), 22), h('span', {}, r.name), h('b', {}, people(r.pop))); }
  name(value: string, label: string, save: (v: string) => void) {
    const i = h('input', { type: 'text', class: 'rename', value, maxlength: 40, enterkeyhint: 'done', 'aria-label': label, disabled: this.s.busy !== 'nein', autocomplete: 'off', spellcheck: 'false' });
    i.addEventListener('change', () => { const v = i.value.trim(); i.blur(); if (v && v !== value) save(v); else i.value = value; });
    i.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); i.value = value; } if (e.key === 'Enter' || e.key === 'Escape') i.blur(); });
    return i;
  }

  edit(key: string, title: string, ...kids: (Node | false)[]) {
    return h('details', { class: 'edit', open: this.opened.has(key), ontoggle: (e: Event) => { if ((e.target as HTMLDetailsElement).open) this.opened.add(key); else this.opened.delete(key); } }, h('summary', {}, title), ...kids);
  }
  /** Auswahlfeld, das sofort wirkt */
  pick(id: string, label: string, options: [number, string][], value: number, save: (v: number) => void) {
    const p = h('select', { id, disabled: this.s.busy !== 'nein', onchange: () => { const v = +p.value; p.blur(); save(v); } }, ...options.map(([v, n]) => h('option', { value: v }, n)));
    p.value = String(value);
    return h('div', { class: 'field' }, h('label', { for: id }, label), p);
  }
  slide(label: string, value: number, text: (v: number) => string, save: (v: number) => void) {
    const x = slider(label, { min: 0, max: 100, value: Math.round(value), text, change: (v) => { x.input.blur(); save(v); } });
    x.input.disabled = this.s.busy !== 'nein';
    return x.el;
  }
  /** Regler für Werte von 3 bis 18, daneben steht der Zuschlag */
  points(label: string, value: number, save: (v: number) => void) {
    const x = slider(label, { min: 3, max: 18, value, text: (v) => `${v} (${signed(Math.floor((v - 10) / 2))})`, change: (v) => { x.input.blur(); save(v); } });
    x.input.disabled = this.s.busy !== 'nein';
    return x.el;
  }
  years(label: string, value: number, max: number, save: (v: number) => void) {
    const x = slider(label, { min: 0, max: Math.max(max, value), value, text: (v) => (v === 1 ? '1 Jahr' : `${v} Jahre`), change: (v) => { x.input.blur(); save(v); } });
    x.input.disabled = this.s.busy !== 'nein';
    return x.el;
  }
  word(id: string, label: string, value: string, save: (v: string) => void, empty = false) {
    const i = h('input', { type: 'text', id, value, maxlength: 40, disabled: this.s.busy !== 'nein', autocomplete: 'off', enterkeyhint: 'done' });
    i.addEventListener('change', () => { const v = i.value.trim(); i.blur(); if ((v || empty) && v !== value) save(v); else i.value = value; });
    i.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); i.value = value; } if (e.key === 'Enter' || e.key === 'Escape') i.blur(); });
    return h('div', { class: 'field' }, h('label', { for: id }, label), i);
  }
  writer(cell: number, realms: number[], about: string) { return h('button', { type: 'button', class: 'toggle', disabled: this.s.busy !== 'nein', onclick: () => writeDialog(this.s, cell, realms, about) }, 'Eintrag schreiben'); }

  log(list: Happening[], A: Age, empty: string) {
    const S = this.s.sphere, now = A.year, back = list.slice(-this.more).reverse();
    return h('ol', { class: 'events chron' }, ...(back.length ? back.map((e) => h('li', { class: `${e.year > now ? 'later ' : ''}w${e.weight}` },
      h('button', { type: 'button', class: 'when', title: 'Dort hinsehen', onclick: () => this.act.look(S.at(e.cell)) }, String(e.year)), h('p', {}, ...rich(A, e.text, this.act.open), ...(this.s.world.calendar ? [h('small', { class: 'day' }, when(this.s, e))] : [])))) : [h('li', { class: 'hint' }, empty)]),
      ...(list.length > this.more ? [h('li', {}, h('button', { type: 'button', class: 'link', onclick: () => { this.more += 80; this.update(this.last); } }, 'Ältere Einträge zeigen'))] : []));
  }
  private last: Ref | null = null;

  private branches() {
    const s = this.s;
    if (!s.others.length) return [];
    const pick = h('select', { id: 'vl-wahl', disabled: s.busy !== 'nein', onchange: () => { pick.blur(); s.showBranch(+pick.value); } }, h('option', { value: -1 }, s.story!.name ?? 'Erster Verlauf'), ...s.others.map((o, i) => h('option', { value: i }, o.name ?? `Verlauf ${i + 2}`)));
    return [h('div', { class: 'field branch' }, h('label', { for: 'vl-wahl' }, 'Gezeigter Verlauf'), pick)];
  }
  /** Das feste Jahr, von dem alles weitergeht */
  private origin(A: Age) {
    const s = this.s, o = s.story!.origin, free = s.busy === 'nein', years = (n: number) => (n === 1 ? 'Ein Jahr' : `${nf.format(n)} Jahre`);
    const text = o === undefined ? 'Lege ein Jahr fest, von dem alles weitergeht. Die Zeit davor ist dann die Vorgeschichte, und du kommst immer mit einem Tippen dorthin zurück.'
      : A.year === o ? `Das ist dein fester Ausgangspunkt, Jahr ${o}. Von hier geht alles weiter.` : `Fester Ausgangspunkt ist das Jahr ${o}. ${A.year > o ? `${years(A.year - o)} sind seitdem vergangen.` : `Du siehst die Vorgeschichte, ${years(o - A.year).toLowerCase()} davor.`}`;
    return h('section', { class: 'origin' }, h('h2', {}, 'Ausgangspunkt'), h('p', {}, text), ...(A.year === o ? [] : [h('div', { class: 'buttons' },
      ...(o !== undefined && s.story!.frames.some((f) => f.year === o) ? [h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => s.seekYear(o) }, `Zum Jahr ${o}`)] : []),
      h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => s.setOrigin() }, `Jahr ${A.year} festlegen`))]));
  }
  /** Alle Völker, Tochtervölker eingerückt unter ihrer Mutter */
  private tribes(A: Age) {
    const kids = (id?: number): HTMLElement[] => A.cultures.filter((k) => k.from === id).map((k) => {
      const town = A.cities.filter((c) => alive(c) && c.culture === k.id).sort((a, b) => b.pop - a.pop)[0], below = kids(k.id), cell = town?.cell ?? A.folk.indexOf(k.id);
      const what = `${k.from === undefined ? A.races[k.race].name : `eigene Sprache seit ${k.since}`}${k.gone !== undefined ? `, erloschen ${k.gone}` : ''}`;
      return h('li', { class: k.gone !== undefined ? 'gone' : '' }, h('button', { type: 'button', disabled: cell < 0, onclick: () => this.act.look(this.s.sphere.at(cell)) }, h('i', { class: 'dot', style: `background:${k.color}` }), h('span', {}, k.name, h('small', {}, what))), ...(below.length ? [h('ul', {}, ...below)] : []));
    });
    if (!A.cultures.length) return [];
    const n = A.cultures.filter((k) => k.gone === undefined).length;
    return [h('section', {}, h('div', { class: 'between' }, h('h2', {}, 'Völker und Sprachen'), h('button', { type: 'button', class: 'toggle', onclick: () => kinDialog(this.s, (r) => this.act.open(r)) }, 'Stammbaum')), h('details', { class: 'tribes', open: this.allTribes, ontoggle: (e: Event) => { this.allTribes = (e.target as HTMLDetailsElement).open; } }, h('summary', {}, `${n === 1 ? 'Ein Volk' : `${n} Völker`} mit ${n === 1 ? 'seiner' : 'ihren'} Verwandten`), h('ul', {}, ...kids())))];
  }
  /** Die Geschichte in Zeitaltern. Aufgeklappt steht, was sie ausmacht, und ein Tippen führt dorthin. */
  private eras(A: Age, list: Epoch[], now?: Epoch) {
    if (list.length < 2) return [];
    const free = this.s.busy === 'nein';
    return [h('section', {}, h('h2', {}, 'Zeitalter'), h('div', { class: 'epochs' }, ...list.map((e) => h('details', { class: e === now ? 'now' : '', open: this.era === e.from, ontoggle: (x: Event) => { if ((x.target as HTMLDetailsElement).open) this.era = e.from; else if (this.era === e.from) this.era = -1; } },
      h('summary', { 'aria-current': e === now ? 'true' : false }, h('i', { class: e.kind }), h('span', {}, plain(A, e.name)), h('small', {}, `${e.from} bis ${e.to}`)),
      h('p', {}, ...rich(A, e.text, this.act.open)), h('p', { class: 'hint' }, EPOCH_EARTH[e.kind]),
      h('ol', { class: 'events chron' }, ...e.events.map((x) => h('li', { class: `w${x.weight}` }, h('button', { type: 'button', class: 'when', title: 'Dort hinsehen', onclick: () => this.act.look(this.s.sphere.at(x.cell)) }, String(x.year)), h('p', {}, ...rich(A, x.text, this.act.open))))),
      h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => this.s.seekYear(e.from) }, `Zum Jahr ${e.from}`)))))];
  }
  private era = -1;
  private best = false;
  private seek = '';
  /** Einstieg in den Herrscher-Modus oder der Weg zurück zur eigenen Figur */
  private playing(A: Age) {
    const me = role(A), over = A.play?.over;
    if (me && !over) return h('section', {}, h('h2', {}, 'Du spielst'), h('button', { type: 'button', class: 'realmrow who', onclick: () => this.act.open({ kind: 'spiel', id: 0 }) }, portrait(A, me.p, 38), h('span', {}, me.title, h('small', {}, me.seat ? me.seat.name : me.land ?? 'ohne Thron'))));
    return h('section', {}, h('h2', {}, 'Herrscher spielen'), h('p', {}, 'Schlüpfe in eine Person dieser Welt oder erschaffe eine eigene. Deine Stärken zählen beim Würfeln, und stirbst du, spielst du deine Erben weiter.'),
      h('button', { type: 'button', class: 'primary', disabled: this.s.busy !== 'nein' || !this.s.nature, onclick: () => this.act.begin?.() }, 'Rolle wählen'), ...(over ? [this.ref('spiel', 0, 'Zum Ende deines letzten Hauses')] : []));
  }
  private world(A: Age) {
    this.last = null;
    const R = A.realms.filter(alive).sort((a, b) => b.pop - a.pop), wars = A.wars.filter((w) => w.end === undefined), log = this.s.story!.log, all = R.reduce((a, r) => a + r.pop, 0), test = FILTERS.find(([k]) => k === this.filter)![2];
    const pick = h('select', { 'aria-label': 'Chronik filtern', onchange: () => { this.filter = pick.value; this.more = 40; pick.blur(); this.update(null); } }, ...FILTERS.map(([k, n]) => h('option', { value: k }, n)));
    pick.value = this.filter;
    const fits = () => { const w = this.seek.trim().toLowerCase(); return log.filter((e) => e.year <= A.year && ((w && this.filter === FILTERS[0][0]) || test(e)) && (!w || plain(A, e.text).toLowerCase().includes(w) || String(e.year) === w)); };
    let shown = this.log(fits(), A, this.seek ? 'Dazu steht nichts in der Chronik.' : 'Noch nichts geschehen.');
    const find = h('input', { type: 'search', class: 'chronfind', placeholder: 'Wort, Name oder Jahr', 'aria-label': 'In der Chronik suchen', value: this.seek, oninput: () => { this.seek = find.value; this.more = 40; const next = this.log(fits(), A, 'Dazu steht nichts in der Chronik.'); shown.replaceWith(next); shown = next; } });
    const eras = epochsOf(this.s.story!), era = epochAt(eras, A.year);
    return [
      h('section', { class: 'place' }, this.head(h('h2', {}, `Jahr ${A.year}`)), eraText(this.s, A.year) ? h('p', { class: 'hint' }, eraText(this.s, A.year)) : '', ...this.branches(), this.facts([['Zeitalter', era && plain(A, era.name)], ['Fortschritt', ageName(Math.max(0, ...A.cultures.map((k) => k.tech)))], ['Klima', A.weather && weatherName(A.weather.now)], ['Bevölkerung', people(all || A.pop.reduce((a, b) => a + b, 0))], ['Städte', nf.format(A.cities.filter(alive).length)], ['Reiche', nf.format(R.length)]]),
        h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'toggle', onclick: () => this.act.charts() }, 'Diagramme'), h('button', { type: 'button', class: 'toggle', onclick: () => this.act.search?.() }, 'Suchen'), h('button', { type: 'button', class: 'toggle', disabled: this.s.busy !== 'nein', onclick: () => this.act.whatIf?.() }, 'Was wäre wenn'), h('button', { type: 'button', class: 'toggle', disabled: this.s.busy !== 'nein', onclick: () => this.act.book?.() }, 'Weltbuch'), h('button', { type: 'button', class: 'toggle', disabled: this.s.busy !== 'nein', onclick: () => this.act.lapse?.() }, 'Zeitraffer'), h('button', { type: 'button', class: 'toggle', disabled: this.s.busy !== 'nein', onclick: () => loreDialog(this.s, (x) => this.act.open(x)) }, 'Wissen'), h('button', { type: 'button', class: 'toggle', onclick: () => this.act.peoples() }, 'Völker'))),
      ...handSection(this.s, false),
      ...(role(A) ? [this.playing(A)] : []),
      ...(wars.length ? [h('section', {}, h('h2', {}, 'Im Krieg'), h('div', { class: 'list' }, ...wars.map((w) => this.ref('krieg', w.id, plain(A, w.name)))))] : []),
      ...((L) => (L.length ? [h('section', {}, h('h2', {}, 'Die blutigsten Kriege'), h('div', { class: 'list' }, ...L.map((w) => h('button', { type: 'button', class: 'realmrow', onclick: () => this.act.open({ kind: 'krieg', id: w.id }) }, h('i', { style: `background:${A.realms[w.sides[0][0]].color}` }), h('span', {}, `${plain(A, w.name)}, ab ${w.start}`), h('b', {}, `${short(w.dead)} Tote`)))))] : []))([...A.wars].filter((w) => w.dead > 0).sort((a, b) => b.dead - a.dead).slice(0, 5)),
      h('section', {}, h('h2', {}, 'Reiche'), h('div', { class: 'list' }, ...(R.length ? R.slice(0, 8).map((r) => this.chip(r)) : [h('p', { class: 'hint' }, 'Noch keine. Ein Reich beginnt mit seiner ersten Stadt.')])), ...(R.length > 8 ? [h('details', { open: this.allRealms, ontoggle: (e: Event) => { this.allRealms = (e.target as HTMLDetailsElement).open; } }, h('summary', {}, `${R.length - 8} weitere`), h('div', { class: 'list' }, ...R.slice(8).map((r) => this.chip(r))))] : [])),
      ...this.eras(A, eras, era),
      // Erst beim Aufklappen gerechnet, weil die Seite während der laufenden Geschichte ständig neu entsteht
      ...(A.year > 50 && R.length ? [h('section', {}, h('h2', {}, 'Rekorde'), h('details', { open: this.best, ontoggle: (e: Event) => { const o = (e.target as HTMLDetailsElement).open; if (o !== this.best) { this.best = o; this.update(null); } } }, h('summary', {}, 'Die größten, längsten und schlimmsten'), h('dl', { class: 'records' }, ...(this.best ? records(this.s.story!, A, annals(this.s.story, A)) : []).flatMap((x) => [h('dt', {}, x.title), h('dd', {}, ...rich(A, x.text, this.act.open))]))))] : []),
      ...relicSection(this, A),
      ...pirateSection(A, (id) => this.act.open({ kind: 'nest', id })),
      ...this.tribes(A),
      ...faithSection(A, this.allFaiths, (o) => { this.allFaiths = o; }, (id) => this.act.open({ kind: 'glaube', id })),
      ...(role(A) || !this.act.begin ? [] : [this.playing(A)]),
      this.origin(A),
      h('section', {}, h('div', { class: 'between' }, h('h2', {}, 'Chronik'), pick), log.length > 20 ? find : '', shown, this.writer(this.act.middle?.() ?? 0, [], '')),
    ];
  }

  /** Ein Satz über den Herrscher mit Verweisen auf Person und Haus */
  private lead(A: Age, r: Realm): (Node | string)[] {
    const w = r.ruler, p = rulerOf(A, r), how = `${A.year - w.born} Jahre alt, ${w.war > 0.65 ? 'kriegerisch' : w.war < 0.35 ? 'friedliebend' : 'besonnen'} und ${w.wise > 0.6 ? 'klug' : w.wise < 0.3 ? 'verschwenderisch' : 'redlich'}.`;
    if (!p) return [`Es herrscht ${w.name}${r.gov === 3 ? '' : ` aus dem Haus ${w.house}`}, ${how}`];
    const child = !grown(A, p), face = h('button', { type: 'button', class: 'face', title: 'Seite öffnen', 'aria-label': `Seite von ${calledOf(p)} öffnen`, onclick: () => this.act.open({ kind: 'person', id: p.id }) }, portrait(A, p, 58));
    return [face, `${titleFor(r, p)} ist `, this.ref('person', p.id, calledOf(p)), p.nick ? ` ${p.nick}` : '', ...(inherits(r.gov) ? [' aus dem Haus ', this.ref('haus', p.house, w.house)] : []), child ? `, erst ${A.year - p.born} Jahre alt.` : `, ${how}`];
  }
  private realm(A: Age, r: Realm) {
    this.last = { kind: 'reich', id: r.id };
    const s = this.s, free = s.busy === 'nein', C = citiesOf(A, r.id).sort((a, b) => b.pop - a.pop), k = A.cultures[r.culture], log = s.story!.log.filter((e) => e.year <= A.year && e.realms.includes(r.id));
    const color = h('input', { type: 'color', value: r.color, 'aria-label': 'Farbe auf der Karte', disabled: !free, onchange: () => { color.blur(); s.editStory((B) => { B.realms[r.id].color = color.value; }); } });
    const rename = this.name(r.name, 'Name des Reichs', (v) => s.editStory((B) => { B.realms[r.id].name = v; }));
    const life = rise(s.story!.frames, A, r.id), km = (n: number) => n * 510.07e6 / A.pop.length, fought = warRecord(A, r.id), high = life.peak && this.act.year && free && life.year !== A.year ? h('button', { type: 'button', class: 'toggle', onclick: () => this.act.year!(life.year) }, `Höhepunkt im Jahr ${life.year} ansehen`) : '';
    const size = life.peak && areaLike(km(life.peak.cells));
    if (!alive(r)) { const took = heirsOf(A, r).slice(0, 4); return [h('section', { class: 'place' }, this.head(h('h2', {}, r.name)), h('p', { class: 'meta' }, `Bestand vom Jahr ${r.founded} bis ${r.gone!}.`),
      this.facts([['Volk', this.ref('volk', k.id, k.name)], ['Zuletzt', GOVS[r.gov]], ['Größte Bevölkerung', life.peak ? `${people(life.peak.pop)} im Jahr ${life.year}` : null], ['Größte Fläche', life.peak ? `${short(km(life.peak.cells))} km²` : null], ['Seine Städte gingen an', took.length ? h('span', { class: 'stack' }, ...took.map(([id, n]) => h('span', {}, this.ref('reich', id, A.realms[id].name), n > 1 ? ` (${n})` : ''))) : null]]),
      size ? h('p', {}, `${size}.`) : '', fought ? h('p', {}, fought) : '', curve(life.list) ?? '', high), ...past(this, A, r), h('section', {}, h('h2', {}, 'Chronik'), this.log(log, A, 'Keine Einträge.'))]; }
    const edges = borders(A), wars = warOf(A, r.id), foes = new Set(wars.flatMap((w) => (w.sides[0].includes(r.id) ? w.sides[1] : w.sides[0])));
    const ties = Object.entries(A.ties).filter(([key, t]) => key.split('-').map(Number).includes(r.id) && (A.year - t.touch < 12 || t.pact || foes.size)).map(([key, t]) => ({ t, o: A.realms[key.split('-').map(Number).find((x) => x !== r.id)!] })).filter(({ o, t }) => alive(o) && (A.year - t.touch < 12 || t.pact || foes.has(o.id))).sort((a, b) => b.t.mood - a.t.mood);
    const allies = ties.filter((x) => x.t.pact === 'bund').map((x) => x.o), lately = log.filter((e) => e.weight >= 2 && e.year > A.year - 60).slice(-3).reverse();
    const relation = ({ t, o }: (typeof ties)[number]) => {
      const war = foes.has(o.id), pick = h('select', { 'aria-label': `Verhältnis zu ${o.name} ändern`, disabled: !free, onchange: () => { const v = pick.value as never; pick.blur(); s.editStory((B) => decree(B, v, r.id, o.id, runs(s.world.self)('politik'))); } },
        h('option', { value: '' }, war ? 'im Krieg' : t.pact === 'bund' ? 'verbündet' : t.pact === 'handel' ? 'Handelsvertrag' : mood(t.mood)),
        ...(war ? [h('option', { value: 'frieden' }, 'Frieden schließen')] : [h('option', { value: 'krieg' }, 'Krieg erklären'), ...(t.pact !== 'bund' ? [h('option', { value: 'bund' }, 'Verbünden')] : []), ...(!t.pact ? [h('option', { value: 'handel' }, 'Handelsvertrag schließen')] : [h('option', { value: 'trennen' }, 'Vertrag auflösen')])]));
      const why = tieWhy(A, r, o, t, edges.get(tieKey(r.id, o.id))), told = [war ? '' : pactText(A, t), why.good.length ? `Verbindet: ${names(why.good)}.` : '', why.bad.length ? `Trennt: ${names(why.bad)}.` : ''].filter(Boolean).join(' ');
      return h('div', { class: `tie ${war ? 'war' : ''}` }, h('i', { style: `background:${o.color}` }), this.ref('reich', o.id, o.name), pick, told ? h('small', {}, told) : '');
    };
    const S = r.strata, ruler = r.ruler, shield = h('button', { type: 'button', class: 'shield', disabled: !free, title: 'Wappen ändern', 'aria-label': `Wappen von ${r.name} ändern`, onclick: () => armsDialog(r.name, armsOf(A, r, s.world.seed), k.race, (a) => s.editStory((B) => { if (a) B.realms[r.id].arms = a; else delete B.realms[r.id].arms; })) }, armsSvg(armsOf(A, r, s.world.seed), 64));
    return [
      h('section', { class: 'place' }, this.head(rename), h('p', { class: 'meta' }, `${govName(r)} der `, `${k.name} (${A.races[k.race].name}), gegründet im Jahr ${r.founded}`),
        h('div', { class: 'withshield' }, shield, h('p', {}, ...this.lead(A, r))),
        this.facts([['Im Krieg', wars.length ? listed(wars.map((w) => this.ref('krieg', w.id, plain(A, w.name)))) : null], ['Verbündet mit', allies.length ? listed(allies.map((o) => this.ref('reich', o.id, o.name))) : null], ['Bevölkerung', people(r.pop)], ['Städte', nf.format(r.cities)], ['Fläche', `${short(r.cells * 510.07e6 / A.pop.length)} km²`], ['Heer', people(r.army)], ['Staatsschatz', r.gold < 0 ? `${short(-r.gold)} Schulden` : short(r.gold)], ['Bankrott', r.broke && A.year - r.broke < 60 ? `im Jahr ${r.broke}` : null], ['Handel im Jahr', short(r.trade)], ['Schätze', treasures(this, relicsOf(A, r.id))], ['Glaube', this.ref('glaube', r.faith, A.faiths[r.faith].name)], ['Zusammenhalt', r.cities > grip(A, r) ? 'überdehnt' : r.cities > grip(A, r) * 0.75 ? 'angespannt' : 'fest'], ['Kriegsmüde', r.tired > 0.15 ? `${Math.min(100, Math.round(r.tired * 100))} %` : null]]),
        r.cities > grip(A, r) && h('p', { class: 'hint' }, `Das Reich ist größer, als ${ruler.name} zusammenhalten kann. Ferne Städte werden unruhig.`),
        rust(A, r) > 0.5 && h('p', { class: 'hint' }, `Seit dem Jahr ${r.order?.year ?? r.founded} hat sich hier nichts erneuert. Ämter sind erblich, und das Umland murrt. Ein kluger Herrscher oder ein neues Haus könnte das ändern.`),
        h('div', { class: 'between' }, h('span', {}, 'Farbe auf der Karte'), color),
        h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => loreDialog(s, (x) => this.act.open(x), r.culture) }, `Wissen der ${k.name}`),
        this.edit('reich', 'Herrscher, Regierung und Heer ändern',
          h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => s.editStory((B) => crown(B, r.id, true)) }, 'Erbe folgt nach'), h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => s.editStory((B) => crown(B, r.id, false)) }, 'Neues Haus')),
          this.pick('rc-form', 'Regierung', GOVS.map((n, i) => [i, n]), r.gov, (v) => s.editStory((B) => { B.realms[r.id].gov = v; })),
          this.pick('rc-hof', 'Hauptstadt', C.map((c) => [c.id, c.name]), r.capital, (v) => s.editStory((B) => { B.realms[r.id].capital = v; })),
          this.pick('rc-glaube', 'Glaube', A.faiths.filter((f) => f.gone === undefined || f.id === r.faith).map((f) => [f.id, f.name]), r.faith, (v) => s.editStory((B) => { B.realms[r.id].faith = v; })),
          this.slide('Heer', Math.min(100, (r.army / (r.pop * 0.1 + 1)) * 100), (v) => people(r.pop * 0.1 * v / 100), (v) => s.editStory((B) => { B.realms[r.id].army = Math.max(10, r.pop * 0.1 * v / 100); })),
          this.slide('Staatsschatz', Math.min(100, Math.max(0, r.gold / (r.pop * 0.12 + 2000)) * 100), (v) => short((r.pop * 0.12 + 2000) * v / 100), (v) => s.editStory((B) => { B.realms[r.id].gold = (r.pop * 0.12 + 2000) * v / 100; })))),
      h('section', {}, h('h2', {}, 'Über das Reich'), h('p', {}, `${GOVS[r.gov]}: ${govText(r).text} ${govText(r).effect}`), h('p', { class: 'hint' }, `Auf der Erde: ${govText(r).earth}`),
        areaLike(km(r.cells)) ? h('p', {}, `${areaLike(km(r.cells))}. ${r.pop > 0 ? `Auf einem Quadratkilometer leben im Schnitt ${short(r.pop / km(r.cells))} Menschen.` : ''}`) : '', fought ? h('p', {}, fought) : '', curve(life.list) ?? '', high),
      ...(lately.length ? [h('section', {}, h('h2', {}, 'Zuletzt'), h('ol', { class: 'events chron' }, ...lately.map((e) => h('li', { class: `w${e.weight}` }, h('button', { type: 'button', class: 'when', title: 'Dort hinsehen', onclick: () => this.act.look(s.sphere.at(e.cell)) }, String(e.year)), h('p', {}, ...rich(A, e.text, this.act.open))))))] : []),
      ...mixSection(this, A, r), ...landSection(s, A, (c) => A.owner[c] === r.id, this.act.open),
      ...court(this, A, r),
      h('section', {}, h('h2', {}, 'Nachbarn'), ...(ties.some((x) => x.t.pact) ? [h('p', { class: 'hint' }, 'Ein Vertrag senkt den Zoll zwischen zwei Reichen von 15 auf 4 %. Verbündete helfen einander außerdem im Krieg.')] : []), ...(ties.length ? ties.map(relation) : [h('p', { class: 'hint' }, 'Noch kein Kontakt zu anderen Reichen.')]), ...(ties.length ? [h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => spyDialog(s, r.id, ties.map((t) => t.o.id), (t) => this.act.said?.(t)) }, 'Spion aussenden')] : [])),
      h('section', {}, h('h2', {}, 'Städte'), ...this.long('mehr-staedte', C.map((c) => h('button', { type: 'button', class: 'realmrow', onclick: () => this.act.open({ kind: 'stadt', id: c.id }) }, h('span', {}, c.name + (c.id === r.capital ? ' (Hauptstadt)' : '')), h('b', {}, people(c.pop)))))),
      ...provinceList(this, A, r),
      armySection(this, A, r),
      h('section', {}, h('h2', {}, 'Schichten'), h('div', { class: 'strata', 'aria-hidden': 'true' }, ...S.map((v, i) => h('i', { style: `flex:${v};background:${STRATA_COLORS[i]}` }))),
        h('dl', { class: 'facts' }, ...S.flatMap((v, i) => [h('dt', {}, h('i', { class: 'dot', style: `background:${STRATA_COLORS[i]}` }), A.strata[i]), h('dd', {}, `${nf.format(+(v * 100).toFixed(1))} %`)])),
        h('button', { type: 'button', class: 'toggle', onclick: () => this.act.charts(r.id) }, 'Diagramme zu diesem Reich')),
      h('section', {}, h('h2', {}, 'Chronik'), this.log(log, A, 'Keine Einträge.'), this.writer(A.cities[r.capital].cell, [r.id], r.name)),
    ];
  }

  private city(A: Age, c: City) {
    this.last = { kind: 'stadt', id: c.id };
    const s = this.s, free = s.busy === 'nein', r = A.realms[c.realm], k = A.cultures[c.culture], log = s.story!.log.filter((e) => e.year <= A.year && e.text.includes(`{c:${c.id}}`));
    if (!alive(c)) return [h('section', { class: 'place' }, this.head(h('h2', {}, c.name)), h('p', { class: 'meta' }, `${c.end ? 'Ruinen einer Stadt, bewohnt' : 'Stadt, bewohnt'} vom Jahr ${c.founded} bis ${c.gone!}`), c.end ? h('p', {}, plain(A, c.end)) : '', this.facts([['Volk', this.ref('volk', k.id, `${k.name} (${A.races[k.race].name})`)], ['Einst lebten hier', c.peak ? `bis zu ${people(c.peak)} Menschen` : null], ['Wunderwerk', c.wonder], ['Herrscher', names([...new Set(c.under.map(([, q]) => A.realms[q]?.name).filter(Boolean))].slice(-4))]]), curve(popCurve(s.story!.frames, A, c.id)) ?? ''), h('section', {}, h('h2', {}, 'Chronik'), this.log(log, A, 'Keine Einträge.'))];
    const dear = GOODS.map((g, i) => ({ n: `{g:${i}}`, f: c.price[i] / g.base })), rare = dear.filter((x) => x.f > 2).sort((a, b) => b.f - a.f).slice(0, 3), rich_ = GOODS.map((g, i) => ({ n: `{g:${i}}`, v: c.made[i] * g.base, f: c.price[i] / g.base })).filter((x) => x.f < 1 && x.v > 1).sort((a, b) => b.v - a.v).slice(0, 3);
    const mates = A.routes.filter((w) => (w.a === c.id || w.b === c.id) && w.worth > 1).sort((a, b) => b.worth - a.worth).slice(0, 5).map((w) => ({ w, to: A.cities[w.a === c.id ? w.b : w.a] }));
    const owner = h('select', { id: 'st-reich', disabled: !free, onchange: () => { const v = +owner.value; owner.blur(); s.editStory((B) => giveCity(B, c.id, v)); } }, ...A.realms.filter(alive).sort((a, b) => a.name.localeCompare(b.name)).map((x) => h('option', { value: x.id }, x.name)), h('option', { value: -1 }, 'Eigenes Reich gründen'));
    owner.value = String(c.realm);
    const at = Math.round(Math.log10(c.pop / 200) * 25), size = slider('Einwohner', { min: 0, max: 100, value: at, text: (v) => people(v === at ? c.pop : 200 * 10 ** (v / 25)), change: (v) => { size.input.blur(); s.editStory((B) => { B.cities[c.id].pop = Math.round(200 * 10 ** (v / 25)); }); } });
    size.input.disabled = !free;
    return [
      h('section', { class: 'place' }, this.head(this.name(c.name, 'Name der Stadt', (v) => s.editStory((B) => { B.cities[c.id].name = v; }))),
        h('p', { class: 'meta' }, `${r.capital === c.id ? 'Hauptstadt' : stateOf(c)} von `, this.ref('reich', r.id, r.name), ...(provinceOf(A, c) ? [', Provinz ', this.ref('provinz', c.prov!, provinceOf(A, c)!.name)] : []), `, gegründet im Jahr ${c.founded}`),
        this.facts([['Einwohner', people(c.pop)], ['Umland', people(c.rural)], ['Volk', this.ref('volk', k.id, `${k.name} (${A.races[k.race].name})`)], ['Glaube', this.ref('glaube', c.faith, A.faiths[c.faith].name)], ['Heilige Stadt', A.faiths.some((f) => f.holy === c.id && f.gone === undefined) ? h('span', { class: 'stack' }, ...A.faiths.filter((f) => f.holy === c.id && f.gone === undefined).map((f) => this.ref('glaube', f.id, f.name))) : null], ['Wunderwerk', c.wonder], ['Schätze', treasures(this, relicsIn(A, c.id))], ['Stadtmauer', c.walls ? `seit dem Jahr ${c.walls}` : null], ['Lehen von', c.lord !== undefined && person(A, c.lord)?.died === undefined && person(A, c.lord) ? this.ref('person', c.lord, `${lordTitle(A, person(A, c.lord)!)}, ${calledOf(person(A, c.lord)!)}`) : null], ['Unruhe', c.unrest > 0.4 ? (c.unrest > 0.9 ? 'kurz vor dem Aufstand' : 'wachsend') : null]]),
        this.act.plan && h('button', { type: 'button', class: 'primary', onclick: () => this.act.plan!(c.id) }, 'Stadtplan öffnen'),
        this.mine(c) && h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => this.act.desk?.('bauen', c.id) }, 'Hier bauen und verwalten'),
        h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => this.act.trip?.(c.id) }, 'Reise von hier planen')),
      h('section', {}, h('h2', {}, 'Über die Stadt'), ...cityStory(A, s.ground, c, s.nature?.land.rock[c.cell]).map((t) => h('p', {}, t)), ...cityLand(s, c.cell).map((t) => h('p', {}, t)), curve(popCurve(s.story!.frames, A, c.id)) ?? ''),
      ...(c.wonder && WONDER_TEXTS[c.wonder] ? [h('section', {}, h('h2', {}, c.wonder), h('p', {}, WONDER_TEXTS[c.wonder].text), h('p', { class: 'hint' }, `Auf der Erde: ${WONDER_TEXTS[c.wonder].earth}`))] : []),
      ...(c.works ? [h('section', {}, h('h2', {}, 'Bauten'), h('ul', { class: 'built' }, ...worksOf(c).map(([k, n]) => h('li', {}, WORKS[k].name, pips(n, WORKS[k].most, 'Stufe')))))] : []),
      h('section', {}, h('h2', {}, 'Markt'),
        h('p', {}, ...rich(A, `${rich_.length ? `Liefert vor allem ${names(rich_.map((x) => x.n))}. ` : ''}${rare.length ? `Knapp und teuer: ${dearText(rare)}.` : 'Es fehlt an nichts.'}`, this.act.open)),
        ...(mates.length ? [h('p', {}, 'Handelt über diese Wege:'), h('div', { class: 'list' }, ...mates.map(({ w, to }) => h('button', { type: 'button', class: 'realmrow', onclick: () => this.act.open({ kind: 'weg', id: wayId(w) }) }, h('span', {}, `${wayName(w)} nach ${to.name}`), h('b', {}, `${Math.max(1, Math.round(w.days))} Tage`))))] : [h('p', { class: 'hint' }, 'Kein Handelsweg führt hierher.')])),
      h('section', {}, h('h2', {}, 'Ändern'), size.el, h('div', { class: 'field' }, h('label', { for: 'st-reich' }, 'Gehört zu'), owner), provincePick(this, A, c),
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => this.act.move(c.id) }, 'Versetzen'), h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => { s.editStory((B) => removeCity(B, c.id)); this.act.open(null); this.act.said?.(`${c.name} ist entfernt. Rückgängig holt die Stadt zurück.`); } }, 'Entfernen')),
        this.edit('stadt', 'Volk, Glaube und Bauten ändern',
          this.pick('st-volk', 'Volk', A.cultures.map((x) => [x.id, x.name]), c.culture, (v) => s.editStory((B) => { B.cities[c.id].culture = v; })),
          this.pick('st-glaube', 'Glaube', A.faiths.filter((f) => f.gone === undefined || f.id === c.faith).map((f) => [f.id, f.name]), c.faith, (v) => s.editStory((B) => { B.cities[c.id].faith = v; })),
          h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => faithDialog(s, c.id) }, 'Neuen Glauben stiften'), A.faiths[c.faith].holy !== c.id && h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => s.editStory((B) => { B.faiths[c.faith].holy = c.id; }) }, 'Zur heiligen Stadt machen')),
          this.pick('st-mauer', 'Stadtmauer', [[0, 'keine'], [1, 'vorhanden']], c.walls ? 1 : 0, (v) => s.editStory((B) => { B.cities[c.id].walls = v ? B.year : undefined; })),
          this.word('st-wunder', 'Wunderwerk', c.wonder ?? '', (v) => s.editStory((B) => { B.cities[c.id].wonder = v || undefined; }), true))),
      h('section', {}, h('h2', {}, 'Chronik'), ...(c.under.length > 1 ? [h('p', {}, 'Herrscher: ', ...c.under.flatMap(([y, id], i) => [i ? ', ' : '', this.ref('reich', id, A.realms[id].name), ` (ab ${y})`]))] : []), this.log(log, A, 'Keine Einträge.')),
    ];
  }

  /** Verwaltet die gespielte Person diese Stadt selbst? */
  mine(c: City) { const P = this.s.age?.play; return !!P && !P.over && !!look(this.s)?.own.some((o) => o.id === c.id); }
  private province(A: Age, p: Province) { this.last = { kind: 'provinz', id: p.id }; return provincePage(this, A, p); }
  private nest(A: Age, n: Nest) {
    this.last = { kind: 'nest', id: n.id };
    const live = n.gone === undefined, free = this.s.busy === 'nein', log = this.s.story!.log.filter((e) => e.year <= A.year && e.kind === 'pirat' && e.text.includes(`„${n.name}“`));
    return [h('section', { class: 'place' }, this.head(h('h2', {}, n.name)), h('p', { class: 'meta' }, live ? `Piratennest seit dem Jahr ${n.since}` : `Piratennest vom Jahr ${n.since} bis ${n.gone!}`),
      ...(live ? [this.facts([['Anführer', n.captain], ['Flotte', crewText(n)], ['Beute bisher', short(n.loot)], ['Kaperbrief', n.boss === undefined ? null : this.ref('reich', n.boss, A.realms[n.boss].name)]]),
        h('p', {}, n.boss === undefined ? 'Von hier aus überfallen sie Handelsschiffe in weitem Umkreis. Reiche mit starkem Heer und guten Schiffen verlieren weniger.' : `Schiffe aus ${A.realms[n.boss].name} lassen sie in Ruhe und teilen mit dem Reich die Beute.`),
        h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => smokeOut(this.s, n.id) }, 'Nest ausräuchern')] : [])),
      h('section', {}, h('h2', {}, 'Chronik'), this.log(log, A, 'Keine Einträge.'))];
  }

  private war(A: Age, w: War) {
    this.last = { kind: 'krieg', id: w.id };
    const side = (ids: number[]) => ids.flatMap((id, i) => [i ? ', ' : '', this.ref('reich', id, A.realms[id].name)]);
    return [h('section', { class: 'place' }, this.head(h('h2', {}, plain(A, w.name))), h('p', { class: 'meta' }, w.end === undefined ? `Seit dem Jahr ${w.start}` : `Jahr ${w.start} bis ${w.end}`),
      h('h3', {}, `Grund: ${reasonName(w.reason)}`), h('p', {}, ...rich(A, w.why, this.act.open)),
      h('h3', {}, 'Angreifer'), h('p', {}, ...side(w.sides[0])), h('h3', {}, 'Verteidiger'), h('p', {}, ...side(w.sides[1])),
      this.facts([['Schlachten', nf.format(w.battles.length)], ['Tote', people(w.dead)], ['Stand', w.end === undefined ? (Math.abs(w.score) < 1 ? 'offen' : w.score > 0 ? 'Angreifer im Vorteil' : 'Verteidiger im Vorteil') : null]]),
      h('h3', {}, 'Verlauf'), ...((F) => (F ? [F] : []))(tideFigure(A, w)), ...warStory(A, w).map((t) => h('p', {}, ...rich(A, t, this.act.open))), ...(w.result ? [h('p', {}, ...rich(A, w.result, this.act.open))] : []),
      ...(w.battles.length ? [h('p', { class: 'hint' }, 'Die Nummern auf der Karte zeigen, wo und in welcher Reihenfolge gekämpft wurde.')] : []),
      ...(w.end === undefined ? [h('h3', {}, 'Selbst entscheiden'),
        this.pick('kr-stadt', 'Stadt erobern lassen', [[-1, 'Stadt wählen'], ...w.sides.flat().flatMap((id) => citiesOf(A, id)).sort((a, b) => a.name.localeCompare(b.name)).map((c): [number, string] => [c.id, `${c.name} (${A.realms[c.realm].name})`])], -1, (v) => { if (v >= 0) this.s.editStory((B) => conquer(B, w.id, v)); }),
        h('div', { class: 'buttons' }, ...([['Angreifer siegen', 0], ['Verteidiger siegen', 1], ['Unentschieden', null]] as const).map(([n, v]) => h('button', { type: 'button', class: 'toggle', disabled: this.s.busy !== 'nein', onclick: () => this.s.editStory((B) => settleWar(B, w.id, v)) }, n)))] : []),
      ...battleList(this, A, w))];
  }
}
