import '@fontsource/alegreya-sans/latin-400.css';
import type { Tab } from './core/history/manage';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya/latin-500-italic.css';
import '@fontsource/alegreya/latin-700-italic.css';
import './style.css';
import { Session } from './app/session';
import { download, downloadWorld, fileName, loadSaved, readWorld, save, setAside, setting } from './app/storage';
import type { Brush } from './core/edit';
import { landSide, withVelocity } from './core/tectonics';
import { clamp, norm, toLonLat, type Vec3 } from './core/vec';
import type { GeoEvent } from './core/world';
import { chartDialog } from './ui/charts';
import { choice, defaults, helpDialog, newWorldDialog, slider } from './ui/dialogs';
import { age, h, icon, nf, onBack, setIcon, type Icon } from './ui/dom';
import { BIOME_NAMES, ORE_NAMES } from './core/land';
import { LAYERS, STORY_LAYERS, isStory, layerNumber, legend, type Layer } from './ui/layers';
import { CityView } from './ui/cityview';
import { JourneyPage, type Trip } from './ui/journey';
import { FATES, fate, whyNot, type Fate } from './core/history/fate';
import { NotePage } from './ui/notes';
import { branchDialog } from './ui/branches';
import { bookView } from './ui/book';
import { calendarDialog, eraText } from './ui/calendar';
import { exportDialog } from './ui/export';
import { posterDialog } from './ui/poster';
import { timelapseDialog } from './ui/timelapse';
import { searchDialog } from './ui/search';
import { peoplesDialog } from './ui/peoples';
import { StoryMap, storyColors } from './ui/storymap';
import { STYLES, styleIndex } from './view/styles';
import { StoryPanel } from './ui/storypanel';
import { DeskWindow } from './ui/desk';
import { heroDialog } from './ui/hero';
import { role } from './ui/play';
import { portrait } from './ui/portrait';
import { Stage, pips } from './ui/stage';
import { MOST_WILL, waiting } from './core/history/me';
import { POWERS } from './core/powers';
import { plain, type Ref } from './ui/storytext';
import { Ticker } from './ui/ticker';
import { annals } from './core/history/annals';
import { moveCity, paintFolk, paintRealm, placeCity } from './core/history/edit';
import { NO_FOLK, NO_REALM, alive, type Age } from './core/history/types';
import { folkDialog, strideName } from './ui/hand';
import { Input, type WheelMode } from './ui/input';
import { Overlay } from './ui/overlay';
import { Panel } from './ui/panel';
import type { PlateDraft } from './ui/plates';
import { Camera, fromHeading, type Mode } from './view/camera';
import { Pace } from './view/pace';
import { WorldRenderer } from './view/renderer';

type Tool = 'ansehen' | 'land' | 'heben' | 'senken' | 'glaetten' | 'natur' | 'platten' | 'reich' | 'volk' | 'stadt' | 'schicksal' | 'reise';
/** Zwei Zeitalter der Bedienung: die Erde in Millionen Jahren, die Völker in Jahren */
type Era = 'erde' | 'voelker';
const TOOLS: [Tool, Icon, string, string][] = [
  ['ansehen', 'ansehen', 'Ansehen', 'V'], ['land', 'land', 'Land', 'A'], ['heben', 'heben', 'Heben', 'H'], ['senken', 'senken', 'Senken', 'S'], ['glaetten', 'glaetten', 'Glätten', 'G'], ['natur', 'natur', 'Natur', 'N'], ['platten', 'platten', 'Platten', 'P'],
];
const STORY_TOOLS: typeof TOOLS = [['ansehen', 'ansehen', 'Ansehen', 'V'], ['reich', 'reich', 'Reiche', 'R'], ['volk', 'volk', 'Völker', 'B'], ['stadt', 'stadt', 'Stadt', 'T'], ['schicksal', 'schicksal', 'Schicksal', 'S'], ['reise', 'reise', 'Reise', 'I']];
const app = document.getElementById('app')!;
const small = Math.min(screen.width, screen.height) < 700;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 760px) and (orientation: portrait), (max-width: 600px)');
/** So schmal, dass der Name der Welt oben nicht mehr lesbar ist. Er steht dann im Menü. */
const slim = matchMedia('(max-width: 520px)');

const s = new Session(), cam = new Camera();
const st = {
  tool: 'ansehen' as Tool, layer: 'landschaft' as Layer, km: 450, strength: 4, paintPlate: false, selected: -1, draft: null as PlateDraft | null, stuff: 'b2',
  place: null as Vec3 | null, panel: !phone.matches,
  era: 'erde' as Era, askedLegend: false, earthLayer: 'landschaft' as Layer, page: null as Ref | null, realm: -1, folk: -1, moving: -1,
  /** Der nächste Tipp auf die Karte setzt eine Notiz (-1) oder versetzt die mit dieser Nummer. */
  pinning: null as number | null,
  fate: 'vulkan' as Fate, trip: null as Trip | null,
  /** Werkzeug Land: Ozean statt Land malen */
  drown: false,
  hover: null as { x: number; y: number } | null,
};

/* ---------- Aufbau der Oberfläche ---------- */

const map = h('canvas', { class: 'map', 'aria-hidden': 'true' }), over = h('canvas', { class: 'over', tabindex: 0, role: 'application', 'aria-label': 'Karte der Welt. Pfeiltasten schieben, Plus und Minus zoomen, Leertaste zeigt den Ort in der Bildmitte.' });
const overlay = new Overlay(over, cam, s);
const storyMap = new StoryMap(over, cam, s);
let view: WorldRenderer;

const iconButton = (name: Icon, label: string, on: () => void) => h('button', { type: 'button', class: 'icon', 'aria-label': label, title: label, onclick: on }, icon(name));
const undo = iconButton('zurueck', 'Rückgängig', () => s.undo()), redo = iconButton('vor', 'Wiederherstellen', () => s.redo());
const panelBtn = iconButton('welt', 'Angaben zur Welt', () => { if (!st.panel && !st.page && st.trip && st.trip.to >= 0) { openPage({ kind: 'reise', id: 0 }); return; } st.panel = !st.panel; layout(); });

const title = h('input', { class: 'title', type: 'text', maxlength: 40, enterkeyhint: 'done', 'aria-label': 'Name der Welt', autocomplete: 'off', spellcheck: 'false' });
title.addEventListener('change', () => { s.rename(title.value.trim()); refresh(); });
title.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { if (e.key === 'Escape') title.value = s.world?.name ?? ''; title.blur(); } });

const MODES: [Mode, string][] = [['karte', 'Karte'], ['globus', 'Globus'], ['relief', 'Relief']];
const modes = MODES.map(([m, text]) => h('button', { type: 'button', 'aria-pressed': 'false', title: text, onclick: () => setMode(m) }, icon(m), h('span', {}, text)));
const turn = (yaw: number, tilt: number) => { cam.yaw += yaw; cam.tilt += tilt; cam.limit(); redraw(); };
const swivel = h('div', { class: 'swivel', role: 'group', 'aria-label': 'Blickwinkel', hidden: true },
  iconButton('linksrum', 'Nach links drehen (Q)', () => turn(-0.26, 0)), iconButton('rechtsrum', 'Nach rechts drehen (W)', () => turn(0.26, 0)),
  iconButton('steiler', 'Mehr von oben (Bild auf)', () => turn(0, -0.12)), iconButton('flacher', 'Flacher über das Land (Bild ab)', () => turn(0, 0.12)));

const wheel = choice<WheelMode>('Mausrad oder Touchpad', [['auto', 'Automatisch'], ['maus', 'Mausrad'], ['touchpad', 'Touchpad']], (setting('rad') as WheelMode) ?? 'auto', (v) => { input.wheel = v; town.wheel(v); setting('rad', v); });
const item = (text: string, on: () => void) => h('button', { type: 'button', onclick: () => { toggleMenu(false); on(); } }, text);
const nameRow = h('label', { class: 'worldname' }, h('span', {}, 'Name der Welt'));
const menu = h('div', { class: 'menu', id: 'menu', hidden: true }, nameRow,
  item('Suchen', openSearch), item('Herrscher spielen', () => openRole()), item('Notiz setzen', () => pinNext(-1)), item('Was wäre wenn', openBranches), item('Weltbuch', openBook), item('Kalender', openCalendar), item('Zeitraffer', openLapse), item('Neue Welt', newWorld), item('Welt als Datei sichern', saveFile), item('Weltdatei öffnen', () => picker.click()), item('Diagramme', () => openCharts()), item('Karte als Bild', openPoster), item('Ansicht als Bild', saveImage), item('Für andere Programme', openExport), item('Bedienung', helpDialog),
  // Ohne Maus oder Touchpad gibt es hier nichts einzustellen
  h('div', { class: 'wheel' }, wheel.el, h('p', { class: 'hint' }, 'Falls Zoomen und Schieben vertauscht sind, stell hier dein Gerät ein.')));
const menuBtn = h('button', { type: 'button', class: 'icon', 'aria-label': 'Menü', 'aria-expanded': 'false', 'aria-controls': 'menu', onclick: () => toggleMenu(!!menu.hidden) }, icon('menue'));
const picker = h('input', { type: 'file', hidden: true, 'aria-label': 'Weltdatei' });
picker.addEventListener('change', () => { const f = picker.files?.[0]; picker.value = ''; if (f) void openFile(f); });

const toolButtons = TOOLS.map(([t, ic, text, key]) => h('button', { type: 'button', 'aria-pressed': 'false', title: `${text} (${key})`, onclick: () => setTool(t) }, icon(ic), h('span', {}, text)));
const storyButtons = STORY_TOOLS.map(([t, ic, text, key]) => h('button', { type: 'button', 'aria-pressed': 'false', title: `${text} (${key})`, onclick: () => setTool(t) }, icon(ic), h('span', {}, text)));
const ALL_LAYERS = [...STORY_LAYERS, ...LAYERS].map(([k, text]) => [k, text] as [Layer, string]);
const layerItems = ALL_LAYERS.map(([k, text]) => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': 'false', onclick: () => { setLayer(k); toggleLayers(false); layerBtn.focus(); } }, text));
const look = h('select', { id: 'kartenstil', onchange: () => { setStyle(+look.value); setting('stil', STYLES[+look.value].key); } }, ...STYLES.map((x, i) => h('option', { value: i }, x.name)));
const layerMenu = h('div', { class: 'menu layers', role: 'menu', id: 'ebenen', 'aria-label': 'Karte zeigt', hidden: true }, ...layerItems, h('div', { class: 'field' }, h('label', { for: 'kartenstil' }, 'Kartenstil'), look));
const layerBtn = h('button', { type: 'button', class: 'layer', 'aria-expanded': 'false', 'aria-controls': 'ebenen', title: 'Ebenen (E)', onclick: () => toggleLayers(!!layerMenu.hidden) }, icon('ebenen'), h('span', {}, 'Ebenen'));
const rail = h('nav', { class: 'tools', 'aria-label': 'Werkzeuge' }, ...toolButtons, ...storyButtons, layerBtn);
const legendBox = h('div', { class: 'legendbox', hidden: true });

const kmOf = (v: number) => Math.round((80 * 40 ** (v / 100)) / 10) * 10, vOf = (km: number) => (Math.log(km / 80) / Math.log(40)) * 100;
const size = slider('Pinselgröße', { min: 0, max: 100, value: vOf(st.km), text: (v) => `${nf.format(kmOf(v) * 2)} km`, input: (v) => { st.km = kmOf(v); showBrush(); } });
const strength = slider('Stärke', { min: 1, max: 10, value: st.strength, text: String, input: (v) => { st.strength = v; } });
const option = (kind: string) => (n: string, i: number) => h('option', { value: kind + i }, n);
const stuff = h('select', { 'aria-label': 'Was gemalt wird', onchange: () => { st.stuff = stuff.value; setLayer(st.stuff[0] === 'o' ? 'boden' : 'landschaft'); } },
  h('optgroup', { label: 'Landschaft' }, ...BIOME_NAMES.map(option('b')).filter((_, i) => i !== 1)), h('optgroup', { label: 'Bodenschatz' }, ...ORE_NAMES.map(option('o'))));
stuff.value = st.stuff;
const whose = h('select', { 'aria-label': 'Was gemalt wird', onchange: () => { const v = +whose.value; whose.blur(); if (st.tool === 'reich') st.realm = v; else if (v === FRESH) { whose.value = String(st.folk); newFolk(); } else st.folk = v; } });
/** Eintrag in den Listen für ein Volk oder Reich, das es noch nicht gibt */
const FRESH = -2;
const omen = h('select', { 'aria-label': 'Was geschehen soll', onchange: () => { st.fate = omen.value as Fate; omen.blur(); layout(); } },
  ...[false, true].map((good) => h('optgroup', { label: good ? 'Glück' : 'Unglück' }, ...FATES.filter((f) => f.good === good).map((f) => h('option', { value: f.id }, f.name)))));
const omenText = h('p', { class: 'hint' });
const shore = h('select', { 'aria-label': 'Was gemalt wird', onchange: () => { st.drown = shore.value === 'meer'; shore.blur(); } }, h('option', { value: 'land' }, 'Land'), h('option', { value: 'meer' }, 'Ozean'));
const brushBar = h('div', { class: 'brush', role: 'group', 'aria-label': 'Einstellungen zum Werkzeug' }, shore, stuff, whose, size.el, strength.el, omen, omenText);

const play = h('button', { type: 'button', class: 'play', onclick: () => playOrStop() }, icon('start'), h('span', {}, 'Weiterlaufen'));
/** Im Herrscher-Modus: die eigene Figur, und weiter bis zur nächsten Entscheidung */
const hero = h('button', { type: 'button', class: 'myself', hidden: true, onclick: () => { if (waiting(s.age) && s.busy === 'nein') stage.open(); else if (st.page?.kind === 'spiel' && st.panel && phone.matches) closeSheet(); else openPage({ kind: 'spiel', id: 0 }); } });
const skip = h('button', { type: 'button', class: 'skip', hidden: true, 'aria-label': 'Weiter, bis etwas geschieht', title: 'Weiter, bis etwas geschieht', onclick: () => skipYears() }, icon('spulen'));
const clock = h('output', { class: 'clock' }), ticks = h('div', { class: 'ticks', 'aria-hidden': 'true' });
const time = h('input', { type: 'range', min: 0, max: 1, step: 5, value: 0, 'aria-label': 'Zeitleiste' });
time.addEventListener('input', () => { if (st.era === 'voelker') s.seekYear(+time.value); else s.seek(+time.value); });
time.addEventListener('change', () => refresh());
const ERAS: [Era, string][] = [['erde', 'Erde'], ['voelker', 'Völker']];
const eraButtons = ERAS.map(([e, text]) => h('button', { type: 'button', 'aria-pressed': 'false', title: `${text} (Z)`, onclick: () => setEra(e) }, text));
const eras = h('div', { class: 'eras', role: 'group', 'aria-label': 'Was du gestaltest' }, ...eraButtons);
const pace = h('select', { class: 'pace', 'aria-label': 'Wie die Zeit vergeht', onchange: () => { const v = pace.value; pace.blur(); if (v !== 'hand' && v !== 'auto') s.setPace(+v); byHand(v === 'hand'); } });
const PACES: Record<Era, [string, string][]> = { erde: [['auto', 'Von selbst'], ['hand', 'Von Hand']], voelker: [['1', 'Langsam'], ['5', 'Normal'], ['25', 'Schnell'], ['hand', 'Von Hand']] };
/** Schaltet zwischen Handbetrieb und selbst laufender Zeit um. */
function byHand(on: boolean) {
  if (!s.world || on === !!s.world.self) return;
  // Mitten in einem Schritt gilt die Wahl, sobald er fertig ist
  if (s.busy !== 'nein') { wanted = 0; switchTo = on; return; }
  s.setSelf(on ? [] : undefined);
  if (on && !phone.matches && !st.page) { st.panel = true; layout(); }
  say(on ? 'Ab jetzt rückt die Zeit nur auf Knopfdruck weiter. In der Seitenleiste stellst du ein, was dabei von selbst geschehen darf.' : 'Ab jetzt läuft wieder alles von selbst.', 8000);
}
const dock = h('div', { class: 'dock', role: 'group', 'aria-label': 'Zeit' }, eras, hero, pace, play, skip, clock, h('div', { class: 'track' }, ticks, time));

/** Aufgeschlagene Seiten für den Weg zurück */
const trail: { page: Ref; top: number }[] = [];
const same = (a: Ref | null, b: Ref | null) => a?.kind === b?.kind && a?.id === b?.id;
function goBack() {
  const last = trail.pop();
  openPage(last?.page ?? null, false);
  if (last) panel.el.scrollTop = last.top;
}
function closeSheet() { panel.small(); st.panel = false; st.page = null; st.place = null; trail.length = 0; layout(); }
function openPage(r: Ref | null, keep = true) {
  if (!r) trail.length = 0;
  else if (keep && st.page && !same(st.page, r)) { trail.push({ page: st.page, top: panel.el.scrollTop }); if (trail.length > 30) trail.shift(); }
  st.page = r; st.place = null; st.moving = -1; st.pinning = null;
  if (r) st.panel = true;
  layout();
  panel.el.scrollTop = 0;
}
/** Aus Listen und Texten heraus: Seite aufschlagen und hinsehen */
function visit(r: Ref | null) {
  // Die Seite kann noch aus einem Jahr stammen, das gerade nicht mehr gezeigt wird
  if (r && !exists(r)) { lastPage = ''; refresh(); return; }
  openPage(r);
  const n = r?.kind === 'notiz' && s.world.notes.find((x) => x.id === r.id);
  if (n) { fly(n.at); return; }
  const A = s.age, c = r && A && (r.kind === 'stadt' ? A.cities[r.id] : r.kind === 'reich' ? A.cities[A.realms[r.id].capital] : r.kind === 'nest' ? A.nests?.[r.id] ?? null : r.kind === 'provinz' ? A.cities[A.provinces![r.id].seat] : null);
  if (c) { const p = cam.toScreen(s.sphere.at(c.cell)), m = 60; if (!p || p[0] < m || p[1] < m || p[0] > cam.w - (phone.matches ? m : 340) || p[1] > cam.h - (phone.matches ? cam.h * 0.66 : 90)) fly(s.sphere.at(c.cell)); }
  redraw();
}
/** Aus dem Spieltisch heraus einem Namen folgen */
const stage = new Stage(s, (r) => visit(r)), desk = new DeskWindow(s, stage, (r) => visit(r), () => nextYear());
const town = new CityView(s, tell, () => { layout(); });
const chapters = new StoryPanel(s, {
  plan: (id) => { toggleMenu(false); town.open(id); },
  open: visit, middle: () => s.sphere.locate(...(cam.toDir(cam.cx, cam.cy) ?? [0, 0, 1])), look: (at) => fly(at), back: () => (trail.length ? goBack : undefined), said: say, search: openSearch, whatIf: openBranches, book: openBook, lapse: openLapse, trip: (id) => { const c = s.age!.cities[id]; setTool('reise'); startTrip(c.cell); }, charts: (realm) => openCharts(realm === undefined ? { key: 'rasse' } : { key: 'schicht', realm }), peoples: openPeoples,
  counties: () => (st.layer === 'provinzen' ? undefined : () => { setLayer('provinzen'); lastPage = ''; refresh(); }),
  begin: openRole, stage, next: nextYear, skip: skipYears, desk: openDesk,
  move: (id) => { st.moving = id; if (phone.matches) st.panel = false; layout(); say('Tippe auf die neue Stelle für die Stadt.', 8000); },
});
const journey = new JourneyPage(s, {
  open: visit, back: () => (trail.length ? goBack : undefined),
  close: () => { st.trip = null; if (phone.matches) closeSheet(); else openPage(null); },
  change: (t) => { st.trip = t; refresh(); },
  again: () => { st.trip = null; openPage(null); setTool('reise'); },
});
const panel = new Panel(s, {
  closePlace: () => { st.place = null; if (phone.matches && st.tool !== 'platten') st.panel = false; layout(); },
  showPlate: (id) => { st.place = null; setTool('platten'); selectPlate(id); },
  setMotion: (deg, speed) => steer(deg, speed),
  commit: () => s.endEdit(),
  draft: (d) => {
    const other = !st.draft !== !d;
    st.draft = d; st.paintPlate = false;
    layout();
    if (other) panel.el.scrollTop = 0;
    if (d?.way === 'setzen') showBrush();
  },
  renamePlate: (name) => { s.renamePlate(st.selected, name); refresh(); },
  dissolvePlate: () => { const p = s.world.plates.find((q) => q.id === st.selected); say(s.dissolvePlate(st.selected) ? `${p?.name} ist aufgelöst, die Nachbarn teilen sich die Fläche. Rückgängig holt sie zurück.` : 'Die letzte Platte lässt sich nicht auflösen.', 5000); layout(); },
  paintPlate: (on) => { st.paintPlate = on; if (on && phone.matches) st.panel = false; layout(); },
  sea: (m) => { s.beginEdit(); s.setSea(m); refresh(); },
  climate: (c) => { s.beginEdit(); s.setClimate(c); refresh(); },
  goTo,
  charts: () => openCharts(),
  close: closeSheet, back: goBack, addNote,
}, chapters, visit, new NotePage(s, {
  close: () => { if (trail.length) goBack(); else if (phone.matches) closeSheet(); else openPage(null); }, look: (n) => fly(n.at), said: say,
  move: (id) => pinNext(id),
}), journey);
const note = h('div', { class: 'note', role: 'status' });
let noteTimer = 0;
function say(text: string, ms = 5000) {
  note.textContent = text;
  note.classList.add('on');
  clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => note.classList.remove('on'), ms);
}

const ticker = new Ticker((cell) => fly(s.sphere.at(cell), Math.max(cam.scale, 500)));
const nameBox = h('div', { class: 'name' }, menuBtn);
const top = h('header', { class: 'top' }, nameBox, h('div', { class: 'modes', role: 'group', 'aria-label': 'Ansicht' }, ...modes), h('div', { class: 'right' }, undo, redo, iconButton('suche', 'Suchen (F)', openSearch), panelBtn));
const bottom = h('div', { class: 'bottom' }, swivel, legendBox, brushBar, dock);
app.append(map, over, top, menu, layerMenu, rail, bottom, panel.el, note, ticker.el, picker, town.el);

/* ---------- Zeichnen: nur, wenn sich etwas geändert hat ---------- */

let viewDirty = true, fieldsDirty = false, storyDirty = false, frame = 0, lastFrame = 0;
/** Bis wann die Karte als bewegt gilt, und ob das vorige Bild neu gezeichnet wurde */
let movingUntil = 0, drew = false, lastView = '';
const flow = new Pace();
const target = { paint: 0, plates: 0, detail: 1, layer: 0 };
/** Eine frisch entstandene Welt dreht am Ende ihre Landseite nach vorn, außer man hat sie schon selbst gedreht. */
let turnToLand = false, glide: { lon: number; lat: number; scale: number } | null = null;
/** Fährt sanft zu einem Ort. */
function fly(d: Vec3, scale = cam.scale) { const [lon, lat] = toLonLat(d); glide = { lon, lat, scale }; redraw(); }
function redraw() { viewDirty = true; if (!frame) frame = requestAnimationFrame(tick); }
function tick(now: number) {
  frame = 0;
  const gap = now - lastFrame;
  lastFrame = now;
  if (!view || !s.world) return;
  if (movingUntil) {
    // Solange sich etwas bewegt, läuft jedes Bild durch: Nur so zeigt der Abstand, wie lange das Zeichnen wirklich dauert.
    if (drew) flow.frame(gap);
    drew = false;
    if (!viewDirty && now < movingUntil) { frame = requestAnimationFrame(tick); return; }
  }
  if (stroke) paintFrame(now);
  const still = s.busy === 'nein' || s.busy === 'erzählt', A = st.era === 'voelker' ? s.age : undefined;
  if (fieldsDirty) { view.setSphere(s.sphere); view.upload(s.world, s.nature, still); fieldsDirty = false; storyDirty = true; }
  if (storyDirty && A && isStory(st.layer)) { view.paint(storyColors(A, st.layer, 510.07e6 / s.world.cells, (c) => s.world.f.height[c] > s.world.sea)); view.paintEdge = st.layer === 'menschen' || st.layer === 'preise' ? 0 : 1; storyDirty = false; }
  target.paint = A && isStory(st.layer) ? 1 : 0;
  const step = calm.matches ? 1 : Math.min(gap, 50) / 350;
  let moving = !!stroke;
  if (glide) {
    const k = calm.matches ? 1 : 1 - Math.exp(-Math.min(gap, 50) / 180), dx = Math.atan2(Math.sin(glide.lon - cam.lon), Math.cos(glide.lon - cam.lon)), dy = glide.lat - cam.lat, dz = Math.log(glide.scale / cam.scale), was = [cam.lon, cam.lat, cam.scale];
    cam.lon += dx * k; cam.lat += dy * k; cam.scale *= Math.exp(dz * k); cam.limit();
    // Am Ziel oder am Anschlag ist die Fahrt zu Ende
    if ((Math.abs(dx) + Math.abs(dy)) * cam.scale < 1 && Math.abs(dz) < 0.004 || (was[0] === cam.lon && was[1] === cam.lat && was[2] === cam.scale)) glide = null; else moving = true;
  }
  // Ebenenwechsel: erst ausblenden, dann die neue Ebene einblenden
  // Landschaft folgt den Platten nicht schnell genug, solange sie wandern, zeigt die Karte deshalb das Gelände
  const layer = layerNumber((st.layer === 'landschaft' || isStory(st.layer)) && (!still || !s.nature) ? 'gelaende' : st.layer);
  if (view.layer !== layer && (view.layerMix <= 0 || layer > 0)) view.layer = layer || view.layer;
  target.layer = layer ? 1 : 0;
  for (const [key, goal] of [['paintMix', target.paint], ['layerMix', target.layer], ['plateMix', target.plates], ['detail', target.detail]] as const) {
    const d = goal - view[key];
    if (Math.abs(d) <= step || (key === 'detail' && goal === 0)) view[key] = goal;
    else { view[key] += Math.sign(d) * step; moving = true; }
  }
  view.selected = st.tool === 'platten' ? st.selected : -1;
  viewDirty = false;
  // In Bewegung einfacher zeichnen, im Stand wieder ganz genau
  const at = [cam.mode, cam.lon, cam.lat, cam.scale, cam.yaw, cam.tilt, cam.cx, cam.cy].join();
  if (moving || (lastView && at !== lastView)) movingUntil = now + 220;
  else if (now >= movingUntil) { movingUntil = 0; flow.rest(); }
  lastView = at;
  view.swift = drew = movingUntil > 0;
  view.quality = view.swift ? flow.quality : 1;
  view.draw();
  overlay.draw({ plates: st.tool === 'platten', selected: st.selected, marker: st.place, wind: st.layer === 'regen', ores: st.layer === 'boden', note: st.page?.kind === 'notiz' ? st.page.id : -1, brush: brushRing() });
  if (A) storyMap.draw({ layer: st.layer, city: st.page?.kind === 'stadt' ? st.page.id : -1, province: st.page?.kind === 'provinz' ? st.page.id : -1, realm: st.page?.kind === 'reich' ? st.page.id : st.page?.kind === 'spiel' ? A.play?.seat ?? -1 : -1, keep: overlay.noteBoxes, trip: journey.find(st.trip), from: st.trip?.from ?? -1 });
  if (moving) viewDirty = true;
  if ((viewDirty || movingUntil) && !frame) frame = requestAnimationFrame(tick);
}

function brushRing() {
  const plate = placing();
  if (!painting() && !plate) return null;
  const at = stroke ?? st.hover ?? (ringUntil > performance.now() ? { x: cam.cx, y: cam.cy } : null);
  return at && { x: at.x, y: at.y, km: plate?.km ?? st.km, value: '' };
}
let ringUntil = 0;
function showBrush() { ringUntil = performance.now() + 900; redraw(); setTimeout(redraw, 950); }

/* ---------- Anzeigen ---------- */

function refresh() {
  if (!s.world) return;
  if (st.selected >= 0 && !s.world.plates.some((p) => p.id === st.selected && p.alive)) { st.selected = -1; st.paintPlate = false; }
  const w = s.world, free = s.busy === 'nein' || s.single;
  if (document.activeElement !== title) title.value = w.name;
  document.title = `${w.name} – Weltenbau`;
  undo.disabled = !s.canUndo; redo.disabled = !s.canRedo;
  const people = st.era === 'voelker', A = s.age;
  const mine = playing(), steps = mine || (!!w.self && (!people || !!A)), label = !free ? 'Anhalten' : mine ? 'Nächstes Jahr' : steps ? `${people ? strideName(s.stride) : '5 Mio. Jahre'} weiter` : !people ? 'Zeit laufen lassen' : A ? 'Geschichte weiter' : 'Völker erschaffen';
  setIcon(play, !free ? 'pause' : steps ? 'schritt' : 'start');
  play.classList.toggle('step', steps && free); play.dataset.kurz = mine ? '+1' : people ? `+${s.stride}` : '+5';
  hero.hidden = skip.hidden = !mine; dock.classList.toggle('playing', mine); pace.hidden = mine; skip.disabled = !free;
  if (mine) drawHero(A!);
  play.disabled = people && free && !s.nature;
  const hand = !!w.self, speeds = people ? A ? PACES.voelker : PACES.erde : PACES.erde;
  if (pace.options.length !== speeds.length) pace.replaceChildren(...speeds.map(([v, n]) => h('option', { value: v }, n)));
  if (document.activeElement !== pace) pace.value = hand ? 'hand' : speeds === PACES.erde ? 'auto' : String([1, 5, 25].includes(s.pace) ? s.pace : 5);
  pace.disabled = s.busy !== 'nein' && (hand || s.busy !== 'erzählt') && !s.single;
  for (const o of pace.options) o.disabled = o.value === 'hand' && s.busy !== 'nein' && !s.single;
  play.lastChild!.textContent = label; play.setAttribute('aria-label', label);
  play.classList.toggle('running', !free);
  clock.textContent = s.busy === 'entsteht' ? `Die Welt entsteht, ${age(w.t)}` : !people ? age(w.t) : A ? `Jahr ${A.year}` : 'Noch keine Völker';
  const stands = people ? (A ? s.story!.frames : []).map((f) => f.year) : s.frames.map((f) => f.t), here = people ? A?.year ?? 0 : w.t;
  const from = stands[0] ?? 0, to = Math.max(people ? Math.max(here, stands.at(-1) ?? 0) : s.end, from + 5);
  time.min = String(from); time.max = String(to); time.step = people ? '1' : '5'; time.value = String(here);
  time.disabled = !free || stands.length < 2;
  clock.title = people && A ? eraText(s, A.year) : '';
  time.setAttribute('aria-valuetext', people ? `Jahr ${here}` : age(w.t));
  time.style.setProperty('--at', `${((here - from) / (to - from)) * 100}%`);
  ticks.replaceChildren(...(people ? (A ? s.story!.log.filter((e, i, all) => e.weight === 3 && !all.slice(Math.max(0, i - 60), i).some((o) => o.weight === 3 && Math.floor((o.year / to) * 45) === Math.floor((e.year / to) * 45))).filter((e) => e.weight === 3 && e.year >= from && e.year <= to).map((e) => ({ kind: e.kind, t: e.year })) : []) : s.events.filter((e) => e.t >= from)).map((e) => h('i', { class: e.kind, style: `left:${((e.t - from) / (to - from)) * 100}%` })), ...(people && A && s.story!.origin !== undefined && s.story!.origin >= from && s.story!.origin <= to ? [h('i', { class: 'origin', title: `Ausgangspunkt, Jahr ${s.story!.origin}`, style: `left:${((s.story!.origin - from) / (to - from)) * 100}%` })] : []));
  for (const [i, [t]] of TOOLS.entries()) {
    toolButtons[i].setAttribute('aria-pressed', String(t === st.tool));
    toolButtons[i].disabled = !free && t !== 'ansehen' && t !== 'platten';
  }
  for (const [i, [t]] of STORY_TOOLS.entries()) {
    storyButtons[i].setAttribute('aria-pressed', String(t === st.tool));
    storyButtons[i].disabled = t !== 'ansehen' && (!free || !A || !s.nature);
  }
  for (const [i, [e]] of ERAS.entries()) eraButtons[i].setAttribute('aria-pressed', String(e === st.era));
  if (st.page && !exists(st.page)) st.page = null;
  drawLegend();
  town.refresh();
  desk.update();
  ticker.update(A, s.story?.log ?? [], s.busy === 'erzählt', people && !st.panel);
  for (const [i, [m]] of MODES.entries()) modes[i].setAttribute('aria-pressed', String(cam.mode === m));
  panelBtn.setAttribute('aria-pressed', String(st.panel));
  // Solange im Blatt gedrückt oder mit der Tastatur gewählt wird, bleibt es stehen, sonst ginge der Klick ins Leere
  const still = s.busy === 'nein' || s.busy === 'erzählt', resting = s.busy === 'erzählt' && samePage();
  panel.canBack = !!st.page && trail.length > 0;
  if (st.panel && !resting) panel.update({ story: people, page: st.page, place: st.place, trip: st.trip, plateTool: st.tool === 'platten', selected: st.selected, anchor: overlay.centerOf(st.selected), painting: st.paintPlate, draft: st.draft });
  target.plates = st.tool === 'platten' ? 1 : 0;
  target.detail = still ? 1 : 0;
  redraw();
}

/** Gibt es die Seite im gezeigten Stand noch? */
function exists(r: Ref): boolean {
  if (r.kind === 'reise') return st.era === 'voelker' && !!s.age && !!st.trip && st.trip.to >= 0 && Math.max(st.trip.from, st.trip.to) < s.world.cells;
  if (r.kind === 'notiz') return s.world.notes.some((n) => n.id === r.id);
  const A = st.era === 'voelker' ? s.age : undefined;
  if (r.kind === 'nest') return !!A?.nests?.[r.id];
  if (r.kind === 'provinz') return !!A?.provinces?.[r.id];
  if (r.kind === 'spiel') return !!A?.play;
  if (A && r.kind === 'person') return !!annals(s.story, A).get(r.id);
  return !!A && !!(r.kind === 'stadt' ? A.cities : r.kind === 'reich' ? A.realms : r.kind === 'haus' ? A.houses ?? [] : A.wars)[r.id];
}
let pressed = false, lastPanel = 0, lastPage = '';
panel.el.addEventListener('pointerdown', () => { pressed = true; });
for (const e of ['pointerup', 'pointercancel']) window.addEventListener(e, () => { setTimeout(() => { pressed = false; }, 50); });
function samePage() {
  const now = [st.era, st.page?.kind, st.page?.id, st.place?.join()].join();
  if (now === lastPage && (pressed || performance.now() - lastPanel < 700 || panel.el.matches(':has(:focus-visible)'))) return true;
  lastPage = now; lastPanel = performance.now();
  return false;
}
let legendKey = '', unwatch: (() => void) | undefined;
/** Auf Android schließt die Zurück-Geste zuerst das Blatt und verlässt nicht gleich die Seite. */
function watchBack(on: boolean) {
  if (on && !unwatch) unwatch = onBack(() => { unwatch = undefined; if (trail.length && st.page) goBack(); else closeSheet(); });
  else if (!on && unwatch) { unwatch(); unwatch = undefined; }
}
function drawLegend() {
  const A = s.age, key = [st.layer, A?.faiths.length, A?.cultures.length, A && [...A.cultures, ...A.faiths].filter((k) => k.gone !== undefined).length, A && [...A.races, ...A.cultures, ...A.faiths].map((r) => r.name + r.color).join()].join('|');
  if (key === legendKey) return;
  // Kommt nur ein Glaube dazu, bleibt eine geschlossene Erklärung zu
  const closed = legendBox.hidden && legendKey.split('|')[0] === st.layer;
  legendKey = key;
  const box = isStory(st.layer) && !A ? null : legend(st.layer, A);
  legendBox.hidden = !box || closed || (st.layer === 'landschaft' && !st.askedLegend);
  legendBox.replaceChildren(...(box ? [box, iconButton('zu', 'Farberklärung schließen', () => { legendBox.hidden = true; layout(); })] : []));
}
function fillWhose() {
  const A = s.age;
  if (!A || (st.tool !== 'reich' && st.tool !== 'volk')) return;
  const realm = st.tool === 'reich', own = realm ? 'Neues Reich' : 'Neues Volk …', list = realm ? A.realms.filter(alive).sort((a, b) => b.pop - a.pop) : A.cultures.filter((k) => k.gone === undefined || k.id === st.folk);
  if (realm && !list.some((r) => r.id === st.realm) && st.realm !== NO_REALM && st.realm !== FRESH) { const open = st.page?.kind === 'reich' ? st.page.id : -1; st.realm = (list.find((r) => r.id === open) ?? list[0])?.id ?? FRESH; }
  if (!realm && st.folk !== NO_FOLK && !A.cultures[st.folk]) st.folk = A.cultures.length ? 0 : NO_FOLK;
  whose.replaceChildren(...list.map((x) => h('option', { value: x.id }, x.name)), h('option', { value: FRESH }, own), h('option', { value: realm ? NO_REALM : NO_FOLK }, realm ? 'Wie von selbst' : 'Unbesiedelt'));
  whose.value = String(realm ? st.realm : st.folk);
}
function layout() {
  const isPhone = phone.matches;
  watchBack(isPhone && st.panel);
  panel.el.hidden = !st.panel;
  const fateful = st.tool === 'schicksal' && !!s.age && s.busy === 'nein';
  brushBar.hidden = !painting() && !fateful;
  size.el.hidden = fateful; omen.hidden = omenText.hidden = !fateful;
  omenText.textContent = FATES.find((f) => f.id === st.fate)!.hint;
  const people = st.era === 'voelker';
  layerBtn.classList.toggle('on', st.layer !== (people ? 'reiche' : 'landschaft'));
  ALL_LAYERS.forEach(([k], i) => { layerItems[i].setAttribute('aria-checked', String(k === st.layer)); layerItems[i].hidden = isStory(k) && !people; });
  for (const b of toolButtons) b.hidden = people;
  for (const b of storyButtons) b.hidden = !people;
  whose.hidden = st.tool !== 'reich' && st.tool !== 'volk';
  if (!whose.hidden) fillWhose();
  strength.el.hidden = !['heben', 'senken', 'glaetten'].includes(st.tool);
  stuff.hidden = st.tool !== 'natur'; shore.hidden = st.tool !== 'land';
  app.classList.toggle('phone', isPhone);
  const home = slim.matches ? nameRow : nameBox;
  if (title.parentElement !== home) home.append(title);
  nameRow.hidden = !slim.matches;
  const w = app.clientWidth, height = app.clientHeight, box = (e: HTMLElement) => e.getBoundingClientRect();
  if (!w || !height) return;
  cam.resize(w, height, isPhone
    ? { l: 0, r: 0, t: box(top).bottom, b: height - box(dock).top, cover: st.panel ? Math.min(height * 0.42, box(dock).top - box(panel.el).top) : 0 }
    : { l: box(rail).right, r: st.panel ? w - box(panel.el).left : 0, t: box(top).bottom, b: height - box(dock).top });
  // Was unten über der Zeitleiste liegt, bleibt zwischen Werkzeugen und Seitenleiste
  const left = Math.max(0, box(rail).right + 10 - box(bottom).left), free = (st.panel ? box(panel.el).left : w) - box(rail).right;
  bottom.style.setProperty('--links', isPhone ? '' : `${left}px`); bottom.style.setProperty('--frei', isPhone ? '' : `${free - 20}px`);
  if (!brushBar.hidden) brushBar.style.marginLeft = isPhone ? '' : `${Math.max(left, cam.cx - box(bottom).left - box(brushBar).width / 2)}px`;
  for (const e of [note, ticker.el]) { e.style.left = `${cam.cx}px`; e.style.maxWidth = `${isPhone ? w - 20 : Math.min(440, free - 20)}px`; }
  refresh();
}
/** Das Blatt auf dem Handy soll den angetippten Ort nicht verdecken. */
function keepVisible(d: Vec3 | null) {
  const at = d && phone.matches && cam.toScreen(d), edge = panel.el.getBoundingClientRect().top - 70;
  if (at && at[1] > edge) { cam.panBy(0, edge - at[1]); redraw(); }
}

function toggleMenu(on: boolean) { menu.hidden = !on; menuBtn.setAttribute('aria-expanded', String(on)); }

/* ---------- Handlungen ---------- */

const painting = () => s.busy === 'nein' && (st.tool === 'land' || st.tool === 'heben' || st.tool === 'senken' || st.tool === 'glaetten' || st.tool === 'natur' || ((st.tool === 'reich' || st.tool === 'volk') && !!s.age && !!s.nature) || (st.tool === 'platten' && (st.draft?.way === 'malen' || (st.paintPlate && st.selected >= 0))));
/** Eine neue Platte wartet darauf, eingesetzt zu werden */
const placing = () => st.tool === 'platten' && st.draft?.way === 'setzen' && s.busy === 'nein' ? st.draft : null;

function setLayer(l: Layer, asked = true) {
  st.layer = l;
  s.followNature = l !== 'gelaende' && l !== 'landschaft';
  storyDirty = true; legendKey = ''; st.askedLegend = asked;
  drawLegend();
  layout();
}
function setStyle(i: number) { view.style = storyMap.style = i; look.value = String(i); redraw(); }
function toggleLayers(on: boolean) {
  layerMenu.hidden = !on;
  layerBtn.setAttribute('aria-expanded', String(on));
  if (!on) return;
  toggleMenu(false);
  const b = layerBtn.getBoundingClientRect(), up = phone.matches;
  layerMenu.style.left = up ? '' : `${b.right + 8}px`;
  layerMenu.style.top = up ? '' : `${Math.min(b.top, app.clientHeight - layerMenu.offsetHeight - 10)}px`;
  layerItems[ALL_LAYERS.findIndex(([k]) => k === st.layer)].focus();
}
function setMode(m: Mode) { glide = null; cam.setMode(m); setting('ansicht', m); swivel.hidden = m !== 'relief'; refresh(); }
function setTool(t: Tool) {
  if (stroke) { stroke = null; s.endStory(); s.endEdit(); }
  st.tool = t;
  if (t !== 'reise' && st.page?.kind !== 'reise' && !trail.some((x) => x.page.kind === 'reise')) st.trip = null;
  st.paintPlate = false; st.draft = null; st.moving = -1; st.pinning = null;
  if (t === 'reich') { if (st.page?.kind === 'reich') st.realm = st.page.id; setLayer('reiche'); }
  if (t === 'volk') setLayer('voelker');
  if (t === 'stadt') say('Tippe auf Land, um eine Stadt zu gründen. Ziehe eine Stadt, um sie zu versetzen.', 7000);
  if (t === 'schicksal') say('Wähle ein Ereignis und tippe auf die Stelle, an der es geschehen soll.', 7000);
  if (t === 'reise') { st.trip = null; if (st.page?.kind === 'reise') st.page = null; say('Tippe auf die Stadt oder den Ort, wo die Reise beginnt.', 7000); }
  if (t === 'platten') { st.page = null; trail.length = 0; if (!phone.matches) st.panel = true; else if (st.selected < 0) say('Tippe eine Platte an, um sie zu lenken.'); }
  else if (phone.matches && t !== 'ansehen') { st.panel = false; st.place = null; }
  if (t === 'land' && st.layer !== 'gelaende') setLayer('landschaft', false);
  if ((t === 'volk' || t === 'stadt') && s.age && !s.age.cultures.length) { note.classList.remove('on'); newFolk(); }
  if (t === 'natur') setLayer(st.stuff[0] === 'o' ? 'boden' : 'landschaft');
  layout();
}
function selectPlate(id: number) {
  // Eine offene Notiz würde sonst die Angaben zur Platte verdecken
  st.page = null; trail.length = 0;
  st.selected = id; st.draft = null;
  st.panel = true;
  note.classList.remove('on');
  layout();
  panel.el.scrollTop = 0;
  // Name und Pfeil sitzen immer in der Mitte der Platte. Liegt sie außerhalb des Bilds, fährt die Karte hin.
  const mid = overlay.centerOf(id), at = mid && cam.toScreen(mid);
  if (mid && (!at || at[0] < 40 || at[1] < 70 || at[0] > cam.w - 40 || at[1] > cam.h - 70)) { turnToLand = false; fly(mid); } else keepVisible(mid);
}
function showPlace(x: number, y: number) {
  const d = cam.toDir(x, y);
  if (!d || !s.world) return;
  st.page = null; trail.length = 0;
  st.place = d;
  st.panel = true;
  note.classList.remove('on');
  layout();
  panel.el.scrollTop = 0;
  keepVisible(d);
}
const NO_ROOM = 'Diese Welt hatte schon 255 Platten, mehr kann sie sich nicht merken.';
function dropPlate(d: Vec3, { km, fill }: PlateDraft) {
  const id = s.placePlate(d, km, fill);
  if (id < 0) { say(NO_ROOM, 5000); return; }
  selectPlate(id);
  say('Ziehe am Pfeil, um der Platte Richtung und Tempo zu geben.', 5000);
}
function steer(deg: number, speed: number) {
  const p = s.world.plates.find((q) => q.id === st.selected), mid = overlay.centerOf(st.selected);
  if (!p || !mid || s.busy !== 'nein') return;
  s.beginEdit();
  s.setMotion(p.id, withVelocity(p.w, mid, fromHeading(mid, deg, speed)));
  refresh();
}
function goTo(e: GeoEvent) {
  s.seek(e.t);
  if (e.kind !== 'abgetaucht') { st.place = s.sphere.at(e.cell); cam.centerOn(st.place); }
  refresh();
}

function newWorld() {
  const w = s.world;
  newWorldDialog(w ? { ...defaults(small), cells: w.cells, params: { ...w.params } } : defaults(small), (n) => {
    st.place = null; st.selected = -1;
    turnToLand = true;
    wanted = 0; switchTo = null;
    setEra('erde');
    st.trip = null;
    s.create(n.name, n.seed, n.cells, n.params, n.self, n.template);
    cam.reset();
    layout();
    if (n.params.layout === 'leer') { fresh = true; turnToLand = false; }
  });
}
/** Auf einer leeren Welt liegt nach dem Entstehen gleich der Pinsel für Land bereit. */
let fresh = false;
function newFolk() {
  folkDialog(s, (id) => { st.folk = id; if (st.tool !== 'stadt') setTool('volk'); else layout(); say(st.tool === 'stadt' ? 'Tippe jetzt auf Land, um die erste Stadt zu gründen.' : `Male jetzt, wo die ${s.age!.cultures[id].name} leben.`, 8000); }, say);
}
/** Im Handbetrieb: genau ein Schritt. Wer schneller tippt, als gerechnet wird, bekommt trotzdem jeden Schritt. */
let wanted = 0;
/** Handbetrieb an oder aus, gewählt, während noch ein Schritt lief */
let switchTo: boolean | null = null;
function stepOn() {
  if (playing() && s.busy === 'nein') { nextYear(); return; }
  if (s.busy !== 'nein') { wanted = Math.min(wanted + 1, 20); return; }
  if (st.era === 'voelker') s.tellYears(s.stride);
  else { if (s.age) say('Die Erde bewegt sich, damit endet die Geschichte der Völker. Rückgängig holt sie zurück.', 9000); s.run(1); }
}
/* ---------- Herrscher-Modus ---------- */

const playing = () => st.era === 'voelker' && !!s.age?.play && !s.age.play.over;
let heroKey = '', ran = false;
function drawHero(A: Age) {
  const me = role(A), wait = waiting(A), P = A.play!, key = [P.who, me?.title, P.will, wait, A.year - (me?.p.born ?? 0), !!me?.seat, phone.matches].join();
  if (!me || key === heroKey) return;
  heroKey = key;
  hero.replaceChildren(portrait(A, me.p, 40), h('span', {}, h('b', {}, phone.matches ? me.short : me.title), wait ? h('small', { class: 'due' }, 'Entscheiden') : pips(P.will, MOST_WILL, 'Tatkraft')));
  hero.classList.toggle('waiting', wait);
  hero.title = wait ? 'Eine Entscheidung wartet auf dich' : 'Deine Rolle (C)'; hero.setAttribute('aria-label', `${me.title}. ${hero.title}`);
}
/** Ein Jahr weiter. Steht noch etwas an, kommt zuerst das auf den Tisch. */
function nextYear() {
  if (s.busy !== 'nein') return;
  if (waiting(s.age)) { wanted = 0; stage.open(); return; }
  s.tellYears(1);
}
function skipYears() {
  if (s.busy !== 'nein') { s.stop(); return; }
  if (waiting(s.age)) { stage.open(); return; }
  s.tellStory();
}
/** Nach jedem Lauf: anstehende Entscheidung zeigen, sonst kurz melden, was war. */
function yearDone() {
  const P = s.age?.play;
  if (!P || !playing()) { if (P?.over && st.era === 'voelker') openPage({ kind: 'spiel', id: 0 }); return; }
  if (waiting(s.age)) { wanted = 0; stage.open(); return; }
  if (P.news.length && !(st.panel && st.page?.kind === 'spiel')) say(P.news.slice(0, 2).map(([t]) => plain(s.age!, t)).join(' '), 7000);
}
function openRole(who?: number) {
  if (!s.world) return;
  if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; }
  if (st.era !== 'voelker') setEra('voelker');
  if (!s.age) { say('Erschaffe zuerst Völker und lass ein paar Jahrhunderte vergehen. Dann kannst du dir jemanden aussuchen.', 8000); return; }
  if (!s.ground) { say('Einen Moment, das Land wird noch berechnet.'); return; }
  if (who === undefined && playing()) { openPage({ kind: 'spiel', id: 0 }); return; }
  heroDialog(s, () => {
    trail.length = 0; st.trip = null; setTool('ansehen'); setLayer('reiche', false);
    // Im Handbetrieb stünde die Welt um die Figur herum sonst still
    const all = POWERS.filter((p) => !p.earth).map((p) => p.id);
    if (s.world.self && all.some((p) => !s.world.self!.includes(p))) { s.setSelf([...new Set([...s.world.self, ...all])]); say('Damit die Welt um dich herum lebt, geschieht bei den Völkern jetzt wieder alles von selbst.', 9000); }
    const A = s.age!, r = A.play?.seat ?? role(A)?.p.at ?? -1;
    openPage({ kind: 'spiel', id: 0 });
    if (r >= 0 && A.realms[r]) fly(s.sphere.at(A.cities[A.realms[r].capital].cell), Math.max(cam.scale, 500));
    stage.open();
  }, who);
}
/** Verwaltung des eigenen Landes, oder erst eine Rolle wählen */
function openDesk(tab?: Tab, city?: number) {
  if (!playing()) { openRole(); return; }
  if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; }
  if (!s.ground) { say('Einen Moment, das Land wird noch berechnet.'); return; }
  desk.open(tab, city);
}
function openSearch() {
  if (!s.world) return;
  searchDialog(s, (r) => { if (r.kind !== 'notiz') setEra('voelker'); visit(r); }, (y) => { setEra('voelker'); s.seekYear(y); refresh(); });
}
function openBranches() {
  if (!s.age) { say('Erschaffe zuerst Völker. Danach kannst du ihre Geschichte ein zweites Mal erzählen.'); return; }
  if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; }
  setEra('voelker');
  branchDialog(s, say, () => { trail.length = 0; st.page = null; st.trip = null; });
}
/** Buch und Film brauchen eine Geschichte, die gerade stillsteht. */
function toldStory(): boolean {
  if (!s.age || s.story!.frames.length < 2) { say('Dafür braucht es eine Geschichte. Erschaffe Völker und lass ein paar Jahrhunderte vergehen.', 7000); return false; }
  if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return false; }
  return true;
}
function openBook() { if (toldStory()) void bookView(s, small, tell).catch(tell); }
function openPoster() { if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; } posterDialog(s, cam, st.layer, small, st.era === 'voelker', view.style, tell); }
function openCalendar() { if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; } calendarDialog(s, st.era === 'voelker', say); }
function openExport() { if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; } exportDialog(s, st.era === 'voelker', tell); }
function openLapse() { if (toldStory()) timelapseDialog(s, small, tell); }
function pinNext(id: number) {
  if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; }
  if (st.tool !== 'ansehen') setTool('ansehen');
  if (phone.matches) { st.panel = false; layout(); }
  st.pinning = id;
  say(id < 0 ? 'Tippe auf die Stelle für die Notiz.' : 'Tippe auf die neue Stelle.', 8000);
}
function addNote(at: Vec3) {
  if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; }
  const id = 1 + Math.max(0, ...s.world.notes.map((n) => n.id)), round = at.map((v) => +v.toFixed(6)) as Vec3;
  s.editNotes((l) => [...l, { id, at: round, title: 'Neue Notiz', text: '', kind: 0 }]);
  openPage({ kind: 'notiz', id });
  keepVisible(at);
  const f = panel.el.querySelector<HTMLInputElement>('.notepage input');
  f?.focus({ preventScroll: true }); f?.select();
}
function openCharts(start?: Parameters<typeof chartDialog>[2]) { if (s.world) chartDialog(s, tell, start ?? (st.era === 'voelker' && s.age ? { key: 'rasse' } : {})); }
function openPeoples() {
  if (s.busy !== 'nein' || !s.nature) return;
  peoplesDialog(s, (o) => { st.page = null; if (phone.matches) st.panel = false; setLayer('reiche'); s.tellStory(o); if (!o.cultures) say('Das Land ist leer. Wähle „Völker“, um das erste Volk zu erfinden und seine Heimat zu malen.', 9000); });
}
function playOrStop() {
  note.classList.remove('on');
  if ((s.world?.self || playing()) && (s.busy === 'nein' || s.single) && (st.era === 'erde' || s.age)) { stepOn(); return; }
  if (s.busy !== 'nein') { s.stop(); return; }
  if (st.era === 'voelker') { if (s.age) s.tellStory(); else openPeoples(); return; }
  if (s.age) say('Die Erde bewegt sich, damit endet die Geschichte der Völker. Rückgängig holt sie zurück.', 9000);
  s.run();
}
function setEra(e: Era) {
  if (e === st.era) return;
  // Wartende Schritte galten dem anderen Zeitalter
  wanted = 0;
  note.classList.remove('on');
  if (!isStory(st.layer)) st.earthLayer = st.layer;
  st.era = e; st.place = null; st.page = null; st.moving = -1; trail.length = 0;
  setTool('ansehen');
  if (phone.matches) st.panel = e === 'voelker' && !s.age;
  setLayer(e === 'voelker' ? 'reiche' : st.earthLayer, false);
}
async function saveFile() {
  try { await downloadWorld(s.world.name, await s.encode()); } catch (e) { tell(e); }
}
async function saveImage() {
  try { await download(fileName(s.world.name, '.png'), await view.image()); } catch (e) { tell(e); }
  redraw();
}
async function openFile(f: File) {
  if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; }
  try {
    await s.open(await readWorld(f));
    st.page = null; st.trip = null; trail.length = 0; setEra(s.age ? 'voelker' : 'erde');
    st.place = null; st.selected = -1;
    cam.reset();
    layout();
    say(`${s.world.name} ist geöffnet.`);
  } catch (e) { tell(e); }
}
function tell(e: unknown) {
  // Eigene Meldungen sind verständlich, Fehler des Programms nicht
  const own = e instanceof Error && e.constructor === Error;
  if (!own) console.error(e);
  say(own ? e.message : 'Das hat nicht geklappt. Versuche es noch einmal.', 8000);
}

/* ---------- Malen ---------- */

let stroke: { x: number; y: number; p: number; path: { x: number; y: number; p: number }[]; last: number } | null = null;
let dragging = false;
/** Stadt, die gerade gezogen wird */
let carried = -1, carriedFrom: [number, number] | null = null;
/** Landzelle an dieser Stelle oder eine Meldung, warum es nicht geht */
function landAt(d: Vec3, id = -1): number {
  const c = s.sphere.locate(...d), there = s.age?.cities.find((x) => alive(x) && x.cell === c && x.id !== id);
  if (there) { say(`Dort steht schon ${there.name}.`); return -1; }
  if (s.world.f.height[c] > s.world.sea) return c;
  say('Städte brauchen festes Land.');
  return -1;
}
function carry(id: number, at: Vec3) { const c = landAt(at, id); if (c >= 0) { s.editStory((A, G) => moveCity(A, G, id, c)); openPage({ kind: 'stadt', id }); } }
/** Lässt das gewählte Ereignis geschehen und erzählt davon. */
function strike(cell: number) {
  const G = s.ground, A = s.age;
  if (!G || !A) return;
  const no = whyNot(A, G, st.fate, cell);
  if (no) { say(no); return; }
  let text = '';
  s.editStory((B, g) => { const log = fate(B, g, st.fate, cell); text = log.length ? plain(B, log[0].text) : ''; return log; });
  if (text) say(text, 9000);
}
/** Der erste Strich eines neuen Reichs setzt seine Hauptstadt, der Rest malt das Land dazu. */
function foundRealm(d: Vec3): boolean {
  if (!s.age!.cultures.length) { newFolk(); return false; }
  const c = landAt(d);
  if (c < 0) return false;
  s.editStory((A, G) => { const n = placeCity(A, G, c, st.folk, true); st.realm = n.realm; return [{ year: A.year, kind: 'reich', cell: c, weight: 2, text: `Die {k:${n.culture}} gründen {c:${n.id}}. Daraus wächst {r:${n.realm}}.`, realms: [n.realm] }]; }, true);
  return true;
}
function startTrip(cell: number) {
  st.trip = { from: cell, to: -1, ride: st.trip?.ride ?? 1, ship: st.trip?.ship ?? true };
  if (st.page?.kind === 'reise') st.page = null;
  if (phone.matches) st.panel = false;
  layout();
  say(`Start: ${journey.place(cell)}. Tippe jetzt auf das Ziel.`, 9000);
}
function endTrip(cell: number) {
  const t = (st.trip = { ...st.trip!, to: cell });
  note.classList.remove('on');
  trail.length = 0; st.page = null;
  openPage({ kind: 'reise', id: 0 });
  // Den ganzen Weg ins Bild holen
  const j = journey.find(t), pts = (j?.pts ?? [t.from, t.to].map((c) => ({ at: s.sphere.at(c) }))).map((p) => p.at), mid = norm(pts.reduce<Vec3>((a, p) => [a[0] + p[0], a[1] + p[1], a[2] + p[2]], [0, 0, 0]));
  const wide = 2 * Math.max(...pts.map((p) => Math.acos(Math.min(1, p[0] * mid[0] + p[1] * mid[1] + p[2] * mid[2])))), room = Math.min(cam.freeW, cam.freeH - (phone.matches ? panel.el.offsetHeight : 0)) * 0.7;
  fly(mid, Math.min(Math.max(cam.scale, 500), room / Math.max(0.03, wide)));
}
function tapStory(x: number, y: number, touch: boolean) {
  const A = s.age!, d = cam.toDir(x, y);
  if (!d) return;
  if (st.moving >= 0) { const id = st.moving; st.moving = -1; carry(id, d); return; }
  if (st.tool === 'schicksal' && s.busy === 'nein') { strike(s.sphere.locate(...d)); return; }
  const hit = storyMap.hit(x, y, touch ? 20 : 9);
  if (st.tool === 'reise') {
    const pin = overlay.noteAt(x, y, touch ? 10 : 2), note_ = s.world.notes.find((n) => n.id === pin), cell = hit?.kind === 'stadt' ? A.cities[hit.id].cell : s.sphere.locate(...(note_?.at ?? d));
    if (!s.ground) { say('Einen Moment, das Land wird noch berechnet.'); return; }
    if (s.ground.wet[cell]) { say('Eine Reise beginnt und endet an Land.'); return; }
    if (!st.trip || st.trip.to >= 0) startTrip(cell); else if (st.trip.from === cell) say('Tippe auf ein anderes Ziel.'); else endTrip(cell);
    return;
  }
  if (hit && (hit.kind === 'stadt' || st.tool !== 'stadt')) { openPage(hit); keepVisible(d); return; }
  if (st.tool === 'stadt' && s.busy === 'nein') {
    const c = landAt(d);
    if (c < 0) return;
    let id = -1;
    if (!A.cultures.length) { newFolk(); return; }
    s.editStory((B, G) => { const n = placeCity(B, G, c, st.folk); id = n.id; return [{ year: B.year, kind: 'stadt', cell: c, weight: 1, text: B.realms[n.realm].founded === B.year && B.realms[n.realm].capital === n.id ? `Die {k:${n.culture}} gründen {c:${n.id}}. Daraus wächst {r:${n.realm}}.` : `{r:${n.realm}} gründet {c:${n.id}}.`, realms: [n.realm] }]; });
    if (id >= 0) openPage({ kind: 'stadt', id });
    return;
  }
  const r = A.owner[s.sphere.locate(...d)];
  const prov = st.layer === 'provinzen' ? A.cities[A.home[s.sphere.locate(...d)]] : undefined;
  if (prov?.prov !== undefined && prov.realm === r) { openPage({ kind: 'provinz', id: prov.prov }); keepVisible(d); return; }
  if (r !== NO_REALM && isStory(st.layer)) { openPage({ kind: 'reich', id: r }); keepVisible(d); return; }
  showPlace(x, y);
}

function paintAt(x: number, y: number, p: number) {
  const d = cam.toDir(x, y);
  if (!d) return;
  if (st.tool === 'reich') { if (st.realm !== NO_REALM && st.realm !== FRESH && !(s.age?.realms[st.realm] && alive(s.age.realms[st.realm]))) fillWhose(); s.editStory((A, G) => paintRealm(A, G, d, st.km, st.realm), true); return; }
  if (st.tool === 'volk') { if (st.folk !== NO_FOLK && !s.age?.cultures[st.folk]) fillWhose(); s.editStory((A, G) => paintFolk(A, G, d, st.km, st.folk), true); return; }
  s.beginEdit();
  if (st.tool === 'natur') { s.dab(st.stuff[0] === 'o' ? 'ore' : 'biome', d, st.km, 1, +st.stuff.slice(1)); return; }
  if (st.tool === 'land') { s.dab(st.drown ? 'meer' : 'land', d, st.km, 1, 0); return; }
  const brush: Brush = st.tool === 'platten' ? 'platte' : (st.tool as Brush);
  s.dab(brush, d, st.km, brush === 'glaetten' ? 0.07 * st.strength * p : 28 * st.strength * p, st.selected);
}
/** Einmal je Bild: Abdrücke in gleichem Abstand entlang des Wegs, beim Stillhalten nach Zeit. */
function paintFrame(now: number) {
  if (!painting()) { stroke = null; return; }
  const k = stroke!, gap = Math.max(3, (st.km / cam.kmPerPx) * 0.25);
  let any = false;
  for (const to of k.path) {
    for (let l = Math.hypot(to.x - k.x, to.y - k.y); l >= gap; l = Math.hypot(to.x - k.x, to.y - k.y)) {
      k.x += ((to.x - k.x) * gap) / l; k.y += ((to.y - k.y) * gap) / l;
      paintAt(k.x, k.y, to.p);
      any = true;
    }
    k.p = to.p;
  }
  k.path.length = 0;
  if (any) k.last = now;
  else if (now - k.last > 60) { paintAt(k.x, k.y, k.p); k.last = now; }
}

let tapped: Vec3 | null = null, tappedAt = { t: -1e9, x: 0, y: 0 };
/* Das Blatt öffnet sich oft genau unter dem Finger. Der zweite Tipp eines Doppeltipps gilt trotzdem der Karte. */
let caught = false;
panel.el.addEventListener('pointerdown', (e) => {
  caught = e.pointerType === 'touch' && e.timeStamp - tappedAt.t < 350 && Math.hypot(e.clientX - tappedAt.x, e.clientY - tappedAt.y) < 32;
  if (!caught) return;
  e.stopPropagation(); tappedAt.t = -1e9;
  if (st.tool === 'ansehen' && tapped) fly(tapped, cam.scale * 2.2);
}, true);
panel.el.addEventListener('touchend', (e) => { if (caught) e.preventDefault(); }, { capture: true, passive: false });

/** Kleiner Ring unter dem Finger: Der Tipp ist angekommen. */
function ripple(x: number, y: number) {
  const r = h('i', { class: 'ripple', style: `left:${x}px;top:${y}px`, 'aria-hidden': 'true' });
  r.addEventListener('animationend', () => r.remove());
  setTimeout(() => r.remove(), 600);
  over.after(r);
}
const input = new Input(over, {
  strokeStart(x, y, p) {
    if (!s.world) return false;
    toggleMenu(false);
    if (st.tool === 'platten' && !painting()) {
      if (st.draft) return false;
      const t = overlay.tip({ plates: true, selected: st.selected, marker: null, brush: null });
      dragging = !!t && s.busy === 'nein' && Math.hypot(t[0] - x, t[1] - y) < 30;
      return dragging;
    }
    if (st.tool === 'stadt') { if (s.busy === 'nein' && s.age) { carried = storyMap.cityAt(x, y, 18); carriedFrom = [x, y]; } return carried >= 0; }
    if (!painting() || !cam.toDir(x, y)) return false;
    if (st.tool === 'reich' && st.realm === FRESH && !foundRealm(cam.toDir(x, y)!)) return false;
    if (st.tool === 'platten' && st.draft) {
      const id = s.startPlate(cam.toDir(x, y)!);
      if (id < 0) { say(NO_ROOM, 5000); return false; }
      st.selected = id; st.draft = null; st.paintPlate = true;
    }
    stroke = { x, y, p, path: [], last: performance.now() };
    paintAt(x, y, p);
    redraw();
    return true;
  },
  strokeMove(x, y, p) {
    if (carried >= 0) {
      // Erst ein echtes Ziehen versetzt die Stadt, ein wackliger Finger nicht
      if (carriedFrom && Math.hypot(x - carriedFrom[0], y - carriedFrom[1]) < 12) return;
      carriedFrom = null; st.place = cam.toDir(x, y); redraw();
    }
    else if (dragging) { const mid = overlay.centerOf(st.selected), m = mid && overlay.motionTo(mid, x, y); if (m) steer(m.deg, m.speed); }
    else if (stroke) { stroke.path.push({ x, y, p }); redraw(); }
  },
  strokeEnd(cancelled) {
    if (stroke && !cancelled) paintFrame(stroke.last);
    stroke = null; dragging = false;
    if (carried >= 0) { const id = carried, at = st.place; carried = -1; st.place = null; if (at && !cancelled) carry(id, at); else if (!cancelled) openPage({ kind: 'stadt', id }); redraw(); return; }
    if (cancelled) { s.cancelStory(); s.cancelEdit(); if (st.tool === 'reich' && !s.age?.realms[st.realm] && st.realm !== NO_REALM) st.realm = FRESH; } else { s.endStory(); s.endEdit(); }
    if (!whose.hidden) fillWhose();
  },
  pan(dx, dy) { turnToLand = false; glide = null; cam.panBy(dx, dy); redraw(); },
  zoom(x, y, f) { turnToLand = false; glide = null; cam.zoomAt(x, y, f); redraw(); },
  busy: () => !menu.hidden || !layerMenu.hidden,
  twice(x, y) {
    if (st.tool !== 'ansehen' || st.pinning !== null || st.moving >= 0) return false;
    // Nach dem ersten Tippen kann das Blatt die Karte verschoben haben, gemeint ist der Ort von vorhin
    const d = tapped ?? cam.toDir(x, y);
    if (d) { turnToLand = false; fly(d, cam.scale * 2.2); }
    return true;
  },
  tap(x, y, touch) {
    tapped = cam.toDir(x, y);
    tappedAt = { t: performance.now(), x, y };
    if (!tapped && phone.matches && st.panel) { closeSheet(); return; }
    note.classList.remove('on');
    if (touch) ripple(x, y);
    if (st.pinning !== null && tapped) {
      const id = st.pinning, at = tapped.map((v) => +v.toFixed(6)) as Vec3;
      st.pinning = null;
      if (id < 0) addNote(at); else { s.editNotes((l) => l.map((n) => (n.id === id ? { ...n, at } : n))); openPage({ kind: 'notiz', id }); }
      return;
    }
    if (st.tool === 'ansehen' && st.moving < 0) { const n = overlay.noteAt(x, y, touch ? 10 : 2); if (n >= 0) { openPage({ kind: 'notiz', id: n }); if (tapped) keepVisible(tapped); return; } }
    if (st.era === 'voelker' && s.age) { tapStory(x, y, touch); return; }
    if (st.tool !== 'platten') { showPlace(x, y); return; }
    const d = cam.toDir(x, y);
    const plate = placing();
    if (d && plate) { dropPlate(d, plate); return; }
    if (d && s.world && !st.draft) selectPlate(s.world.f.plate[s.sphere.locate(...d)]);
  },
  info: showPlace,
  hover(x, y, on) {
    st.hover = on ? { x, y } : null;
    over.style.cursor = on && st.era === 'voelker' && s.age && st.tool === 'ansehen' && storyMap.hit(x, y, 9) || on && st.tool === 'ansehen' && overlay.noteAt(x, y, 2) >= 0 ? 'pointer' : '';
    if (painting() || placing()) redraw();
  },
  undo() { if (s.canUndo) { s.undo(); say('Rückgängig gemacht.', 1600); } },
  redo() { if (s.canRedo) { s.redo(); say('Wiederhergestellt.', 1600); } },
});
input.wheel = (setting('rad') as WheelMode) ?? 'auto';
town.wheel(input.wheel);

window.addEventListener('keydown', (e) => {
  const at = e.target as HTMLElement;
  if (at.closest('dialog') || town.isOpen) return;
  if (at.matches('input[type=text], textarea')) return;
  // Mitten im Strich oder beim Ziehen einer Stadt gelten keine Tasten
  if (stroke || dragging || carried >= 0) return;
  if (e.key === 'Escape') { if (!layerMenu.hidden) { toggleLayers(false); layerBtn.focus(); } else if (!menu.hidden) { toggleMenu(false); menuBtn.focus(); } else if (st.pinning !== null) { st.pinning = null; note.classList.remove('on'); } else if (st.moving >= 0) { st.moving = -1; note.classList.remove('on'); } else if (st.draft) { st.draft = null; layout(); } else if (st.place) { st.place = null; layout(); } else if (st.page) openPage(null); return; }
  if (at.matches('select')) return;
  if (e.ctrlKey || e.metaKey) {
    const k = e.key.toLowerCase();
    if (k === 'z') { e.preventDefault(); if (e.shiftKey) s.redo(); else s.undo(); }
    else if (k === 'y') { e.preventDefault(); s.redo(); }
    else if (k === 's') { e.preventDefault(); void saveFile(); }
    return;
  }
  if (e.altKey) return;
  const pan: Record<string, [number, number]> = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] };
  if (pan[e.key]) { if (at.matches('input')) return; e.preventDefault(); cam.panBy(...pan[e.key]); redraw(); return; }
  const set = st.era === 'erde' ? TOOLS : STORY_TOOLS, tool = set.findIndex(([, , , k]) => k.toLowerCase() === e.key.toLowerCase());
  if (tool >= 0) { if (!(st.era === 'erde' ? toolButtons : storyButtons)[tool].disabled) setTool(set[tool][0]); return; }
  switch (e.key.length === 1 ? e.key.toLowerCase() : e.key) {
    case 'z': setEra(st.era === 'erde' ? 'voelker' : 'erde'); break;
    case 'c': openRole(); break;
    case 'm': openDesk(); break;
    case 'e': toggleLayers(!!layerMenu.hidden); break;
    case 'd': openCharts(); break;
    case 'f': e.preventDefault(); openSearch(); break;
    case '1': setMode('karte'); break;
    case '2': setMode('globus'); break;
    case '3': setMode('relief'); break;
    case 'q': case 'w': if (cam.mode === 'relief') turn(e.key === 'q' ? -0.13 : 0.13, 0); break;
    case 'PageUp': case 'PageDown': if (cam.mode === 'relief') turn(0, e.key === 'PageUp' ? -0.08 : 0.08); break;
    case '+': case '=': cam.zoomAt(cam.cx, cam.cy, 1.25); redraw(); break;
    case '-': cam.zoomAt(cam.cx, cam.cy, 0.8); redraw(); break;
    case 'k': case 'l': size.set(clamp(size.value + (e.key === 'l' ? 6 : -6), 0, 100)); st.km = kmOf(size.value); showBrush(); break;
    case 'Enter': if (at === over || at === document.body) play.click(); break;
    case ' ': if (at === over) { const d = cam.toDir(cam.cx, cam.cy), plate = placing(); if (d && plate) dropPlate(d, plate); else showPlace(cam.cx, cam.cy); } break;
  }
});
document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target as Node) && !menuBtn.contains(e.target as Node)) toggleMenu(false); if (!layerMenu.hidden && !layerMenu.contains(e.target as Node) && !layerBtn.contains(e.target as Node)) toggleLayers(false); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer?.files[0]; if (f) void openFile(f); });
new ResizeObserver(layout).observe(app);
phone.addEventListener('change', () => { st.panel = !phone.matches; layout(); });

/* ---------- Welt und Merken ---------- */

s.onFields = () => { overlay.forgetCenters(); storyMap.forget(); fieldsDirty = true; redraw(); };
s.onStory = () => { storyMap.forget(); storyDirty = true; redraw(); };
s.onNature = () => { fieldsDirty = true; refresh(); };
s.onChange = () => {
  if (turnToLand && s.busy === 'entsteht' && s.world.t === 0) cam.centerOn(landSide(s.sphere, s.world));
  if (turnToLand && s.busy === 'nein') { turnToLand = false; if (cam.mode === 'globus') fly(landSide(s.sphere, s.world)); }
  // Auch eine lange laufende Zeit wird zwischendurch gesichert
  if ((s.busy === 'läuft' || s.busy === 'erzählt') && performance.now() - lastSave > RUN_SAVE_MS) saveNow();
  refresh();
  if (s.busy === 'erzählt') ran = true;
  if (s.busy === 'nein') {
    s.single = false;
    if (ran) { ran = false; yearDone(); }
    if (fresh) { fresh = false; setTool('land'); say('Male jetzt Land auf den Ozean. Unten wechselst du zwischen Land und Ozean und änderst die Pinselgröße.', 10000); }
    if (switchTo !== null) { const on = switchTo; switchTo = null; byHand(on); }
    if (wanted > 0) { wanted--; queueMicrotask(stepOn); }
  }
};
s.onError = (m) => { wanted = 0; switchTo = null; fresh = false; turnToLand = false; say(m, 8000); };
s.onOrigin = (y) => say(`Jahr ${y}, dein Ausgangspunkt. Sieh dich um, ändere, was du willst, und lass die Zeit dann weiterlaufen.`, 9000);
s.onFutureDropped = () => say('Ab hier entsteht eine neue Zukunft. Rückgängig holt die alte zurück.');

/** Zwei offene Fenster merken sich an derselben Stelle ihre Welt. Das zuletzt geänderte gewinnt, das andere soll es wissen. */
const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('weltenbau') : null;
let twin = false;
if (tabs) tabs.onmessage = () => { if (!twin) say('Weltenbau ist noch in einem anderen Fenster offen. Gemerkt wird nur die Welt, die du zuletzt geändert hast. Sichere die andere als Datei.', 12000); twin = true; };
let saveTimer = 0, saving = Promise.resolve(), warned = false, lastSave = 0;
function saveNow() {
  clearTimeout(saveTimer);
  saveTimer = 0; lastSave = performance.now();
  if (!s.whole) return;
  saving = saving.then(async () => {
    // Ein Fehler darf das Merken nur dieses eine Mal ausfallen lassen
    const ok = await s.encode().then(save).catch(() => false);
    if (ok) tabs?.postMessage('gemerkt');
    if (!ok && !warned) { warned = true; say('Dieser Browser merkt sich die Welt nicht. Sichere sie im Menü als Datei.', 9000); }
  });
}
s.onCommit = () => { clearTimeout(saveTimer); saveTimer = window.setTimeout(saveNow, 1200); };
// Handys beenden Seiten im Hintergrund ohne Warnung, deshalb vorher noch sichern
document.addEventListener('visibilitychange', () => {
  // Ein angefangener Text gilt erst, wenn sein Feld verlassen wird
  const f = document.activeElement;
  if (document.hidden && f instanceof HTMLElement && !f.closest('dialog') && f.matches('input[type=text], textarea')) f.blur();
  if (document.hidden && s.world && (saveTimer || s.busy === 'läuft' || s.busy === 'erzählt')) saveNow();
});
const RUN_SAVE_MS = 30000;

async function begin() {
  try { view = new WorldRenderer(map, cam, small); } catch {
    app.replaceChildren(h('p', { class: 'fatal' }, 'Weltenbau braucht WebGL 2. Schalte in den Einstellungen deines Browsers die Hardwarebeschleunigung ein oder nimm einen aktuellen Browser.'));
    return;
  }
  map.addEventListener('webglcontextrestored', () => location.reload());
  cam.ground = (d) => {
    const S = s.sphere, H = s.world.f.height, c = S.locate(...d);
    let sum = 0, all = 0;
    for (let q = S.off[c] - 1; q < S.off[c + 1]; q++) {
      const m = q < S.off[c] ? c : S.nb[q], w = 1 / (0.15 * S.spacingKm ** 2 / 4e7 + (d[0] - S.pos[m * 3]) ** 2 + (d[1] - S.pos[m * 3 + 1]) ** 2 + (d[2] - S.pos[m * 3 + 2]) ** 2);
      sum += w * H[m]; all += w;
    }
    return Math.max(sum / all, s.world.sea) / 6371000;
  };
  setStyle(styleIndex(setting('stil')));
  const seen = setting('ansicht') as Mode;
  cam.mode = MODES.some(([m]) => m === seen) ? seen : 'globus';
  swivel.hidden = cam.mode !== 'relief';
  layout();
  const saved = await loadSaved();
  let lost = false;
  if (saved) try { await s.open(saved); if (s.age) setEra('voelker'); layout(); return; } catch (e) { console.error(e); lost = true; await setAside(saved); }
  const d = defaults(small);
  turnToLand = true;
  s.create(d.name, d.seed, d.cells, d.params);
  if (lost) { say('Die gemerkte Welt ließ sich nicht öffnen. Hier entsteht eine neue. Hast du die alte als Datei gesichert, öffne sie im Menü.', 15000); return; }
  say('Ziehe, um die Welt zu drehen, und tippe auf einen Ort. Unten bei „Völker“ beginnt die Geschichte.', 9000);
}
void begin();
if (import.meta.env.DEV) Object.assign(window, { wb: { s, cam, st, town, get view() { return view; }, setLayer, overlayTip: () => overlay.tip({ plates: true, selected: st.selected, marker: null, brush: null }) } });
