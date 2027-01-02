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
import { contourText, isStory, isTinted, layerNumber, legends, type Layer, type StoryLayer } from './ui/layers';
import { AREAS, HOME, areaOf, areaWithTool, areaWithView, toolInfo, type Era, type Tool } from './ui/areas';
import { CityView } from './ui/cityview';
import { Flight } from './ui/flight';
import { FATE_EARTH } from './ui/fatetexts';
import { JourneyPage, type Trip } from './ui/journey';
import { FATES, REACH, fate, foresee, whyNot, type Fate } from './core/history/fate';
import { NotePage } from './ui/notes';
import { branchDialog } from './ui/branches';
import { bookView } from './ui/book';
import { GOODS } from './core/history/trade';
import { epochAt, epochsOf } from './core/history/epochs';
import { contourStep } from './view/contours';
import { calendarDialog, eraText } from './ui/calendar';
import { moonsDialog } from './ui/moons';
import { exportDialog } from './ui/export';
import { posterDialog } from './ui/poster';
import { timelapseDialog } from './ui/timelapse';
import { kinDialog } from './ui/kin';
import { townsDialog } from './ui/towns';
import { relicPlace } from './ui/relics';
import { villageAt } from './core/history/villages';
import { searchDialog } from './ui/search';
import { peoplesDialog } from './ui/peoples';
import { PlaceKind, type Place } from './core/places';
import { RADIUS_KM } from './core/sphere';
import { PlaceMap, type Naming } from './ui/placemap';
import { eonAt } from './core/eons';
import { eonName, eonsOf } from './ui/eontexts';
import { placeUnder, type Areas } from './core/course';
import { drainRows } from './ui/basintexts';
import { wonderRows } from './ui/wondertexts';
import { faunaRows } from './ui/wildtexts';
import { PlacePage, placeAt, placesOf } from './ui/places';
import { ARTS } from './core/history/lore';
import { relicTrail } from './ui/relictexts';
import { wayOf } from './ui/ways';
import { StoryMap, roadLines, townLights, paintNature, paintStory } from './ui/storymap';
import { STYLES, styleIndex } from './view/styles';
import { HERD_SCALE } from './view/beasts';
import { StoryPanel } from './ui/storypanel';
import { DeskWindow } from './ui/desk';
import { heroDialog } from './ui/hero';
import { role } from './ui/play';
import { ROLEPLAY } from './core/features';
import { portrait } from './ui/portrait';
import { Stage, pips } from './ui/stage';
import { MOST_WILL, waiting } from './core/history/me';
import { plain, type Ref } from './ui/storytext';
import { Ticker } from './ui/ticker';
import { rulerOf } from './core/history/persons';
import { annals } from './core/history/annals';
import { closeProvince, countyOf, openProvince, paintProvince } from './core/history/provinces';
import { Teller } from './core/history/teller';
import { moveCity, paintFolk, paintRealm, placeCity, addFolk, settleFolk, MAX_FOLK } from './core/history/edit';
import { NO_FOLK, NO_PROV, NO_REALM, alive, type Age } from './core/history/types';
import { folkDialog } from './ui/hand';
import { readSpeeds, spanName, tempoSlider } from './ui/tempo';
import { Input, type WheelMode } from './ui/input';
import { Overlay, ventsFor, type Sight } from './ui/overlay';
import { scapesOf } from './ui/scapelist';
import { ventsOf } from './ui/vents';
import { herdsOf } from './ui/herds';
import { Panel } from './ui/panel';
import { cellsOf, chosenArea, isSign, marksWhere, type Mark } from './ui/focus';
import type { PlateDraft } from './ui/plates';
import { Drawer } from './ui/drawer';
import { PLAIN, blend } from './ui/blend';
import { Mixer } from './ui/mixer';
import { Camera, fromHeading, type Mode } from './view/camera';
import { Pace } from './view/pace';
import { WorldRenderer } from './view/renderer';

const app = document.getElementById('app')!;
const small = Math.min(screen.width, screen.height) < 700;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 760px) and (orientation: portrait), (max-width: 600px)');
/** So schmal, dass der Name der Welt oben nicht mehr lesbar ist. Er steht dann im Menü. */
const slim = matchMedia('(max-width: 520px)');

const s = new Session(), cam = new Camera();
const st = {
  tool: 'ansehen' as Tool, layer: 'landschaft' as Layer, km: 450, strength: 4, paintPlate: false, selected: -1, draft: null as PlateDraft | null, stuff: 2, ore: 2,
  place: null as Vec3 | null, /** Gewählte Stelle an einem Fluss */ pin: null as Vec3 | null, panel: false,
  /** Weltübersicht in der Seitenleiste, nur auf Wunsch */
  over: false,
  /** Bereich der linken Leiste, und ob sein Feld offen ist */
  area: HOME.erde, open: false, allTowns: false,
  era: 'erde' as Era, page: null as Ref | null, realm: -1, folk: -1, moving: -1,
  /** Werkzeug Provinz: Nummer, FRESH, NO_PROV oder UNDER */
  prov: -3,
  /** Werkzeug Ansiedeln: Nummer eines Volks oder `newOf(rasse)` */
  settler: -10,
  /** Der nächste Tipp auf die Karte setzt eine Notiz (-1) oder versetzt die mit dieser Nummer. */
  pinning: null as number | null,
  fate: 'vulkan' as Fate, trip: null as Trip | null,
  hover: null as { x: number; y: number } | null,
  /** In der Legende gewählter Eintrag, auf der Karte hervorgehoben */
  mark: null as Mark | null,
};

/* ---------- Aufbau der Oberfläche ---------- */

const map = h('canvas', { class: 'map', 'aria-hidden': 'true' }), over = h('canvas', { class: 'over', tabindex: 0, role: 'application', 'aria-label': 'Karte der Welt. Pfeiltasten schieben, Plus und Minus zoomen, Leertaste zeigt den Ort in der Bildmitte.' });
const overlay = new Overlay(over, cam, s);
const storyMap = new StoryMap(over, cam, s), placeMap = new PlaceMap(over, cam);
let view: WorldRenderer;

const iconButton = (name: Icon, label: string, on: () => void) => h('button', { type: 'button', class: 'icon', 'aria-label': label, title: label, onclick: on }, icon(name));
const undo = iconButton('zurueck', 'Rückgängig', () => s.undo()), redo = iconButton('vor', 'Wiederherstellen', () => s.redo());
const panelBtn = iconButton('welt', 'Übersicht der Welt', () => {
  if (!st.panel && !st.page && st.trip && st.trip.to >= 0) { openPage({ kind: 'reise', id: 0 }); return; }
  const on = !(st.panel && st.over && !st.page && !st.place);
  st.page = null; st.place = null; trail.length = 0;
  st.over = on;
  settle();
});

const title = h('input', { class: 'title', type: 'text', maxlength: 40, enterkeyhint: 'done', 'aria-label': 'Name der Welt', autocomplete: 'off', spellcheck: 'false' });
title.addEventListener('change', () => { s.rename(title.value.trim()); refresh(); });
title.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { if (e.key === 'Escape') title.value = s.world?.name ?? ''; title.blur(); } });

const MODES: [Mode, string][] = [['karte', 'Karte'], ['globus', 'Globus'], ['relief', 'Relief']];
const modes = MODES.map(([m, text]) => h('button', { type: 'button', 'aria-pressed': 'false', title: text, onclick: () => setMode(m) }, icon(m), h('span', {}, text)));
const turn = (yaw: number, tilt: number) => { cam.yaw += yaw; cam.tilt += tilt; cam.limit(); redraw(); };
const swivel = h('div', { class: 'swivel', role: 'group', 'aria-label': 'Blickwinkel', hidden: true },
  iconButton('linksrum', 'Nach links drehen (Q)', () => turn(-0.26, 0)), iconButton('rechtsrum', 'Nach rechts drehen (W)', () => turn(0.26, 0)),
  iconButton('steiler', 'Mehr von oben (Bild auf)', () => turn(0, -0.12)), iconButton('flacher', 'Flacher über das Land (Bild ab)', () => turn(0, 0.12)));
/** Tageszeit für Globus und Relief */
const HOURS: [string, Icon][] = [['Tag', 'klima'], ['Abend', 'abend'], ['Nacht', 'mond']];
const hourButton = iconButton('klima', 'Tageszeit: Tag. Weiter zu Abend', () => setHour((view.hour + 1) % 3));
swivel.append(hourButton);
function setHour(i: number) {
  view.hour = i; hours.set(String(i) as '0');
  const text = `Tageszeit: ${HOURS[i][0]}. Weiter zu ${HOURS[(i + 1) % 3][0]}`;
  hourButton.replaceChildren(icon(HOURS[i][1])); hourButton.setAttribute('aria-label', text); hourButton.title = text;
  redraw();
}
/** Natürliches Land in natürlichen Farben: Landschaft oder Gelände, nicht auf Papier und nicht im Nachtstil */
const natural = () => (st.layer === 'landschaft' || st.layer === 'gelaende') && !STYLES[view.style].drawn && STYLES[view.style].key !== 'nacht';
/** Abend und Nacht gibt es nur im Relief */
const hourly = () => cam.mode === 'relief' && natural();

const wheel = choice<WheelMode>('Mausrad oder Touchpad', [['auto', 'Automatisch'], ['maus', 'Mausrad'], ['touchpad', 'Touchpad']], (setting('rad') as WheelMode) ?? 'auto', (v) => { input.wheel = v; town.wheel(v); setting('rad', v); });
const item = (text: string, on: () => void) => h('button', { type: 'button', onclick: () => { toggleMenu(false); on(); } }, text);
const nameRow = h('label', { class: 'worldname' }, h('span', {}, 'Name der Welt'));
const look = h('select', { id: 'kartenstil', onchange: () => { setStyle(+look.value); setting('stil', STYLES[+look.value].key); } }, ...STYLES.map((x, i) => h('option', { value: i }, x.name)));
const drawnOn = h('input', { type: 'checkbox', checked: setting('zeichen') !== 'aus', onchange: () => { setting('zeichen', drawnOn.checked ? 'an' : 'aus'); view.glyphs = storyMap.models = drawnOn.checked; redraw(); } }), drawn = h('div', { class: 'skies' }, h('label', { class: 'check' }, drawnOn, h('span', {}, 'Bäume, Berge, Städte und Schiffe zeichnen')));
const cloudy = h('input', { type: 'checkbox', checked: setting('wolken') !== 'aus', onchange: () => { setting('wolken', cloudy.checked ? 'an' : 'aus'); redraw(); } }), hours = choice<'0' | '1' | '2'>('Sonne über dem Globus', [['0', 'Tag'], ['1', 'Abend'], ['2', 'Nacht']], '0', (v) => setHour(+v));
const skies = h('div', { class: 'skies', hidden: true }, h('label', { class: 'check' }, cloudy, h('span', {}, 'Wolken zeigen')), hours.el);
/** Untermenü. Es ist immer höchstens eines offen. */
const group = (title: string, ...kids: Node[]) => h('details', { name: 'menue', class: 'group' }, h('summary', {}, title), ...kids);
const menu = h('div', { class: 'menu', id: 'menu', hidden: true }, nameRow,
  item('Suchen', openSearch), item('Neue Welt', newWorld),
  group('Speichern und öffnen', item('Welt als Datei sichern', saveFile), item('Weltdatei öffnen', () => picker.click())),
  group('Bilder und Ausfuhr', item('Karte als Bild', openPoster), item('Ansicht als Bild', saveImage), item('Zeitraffer als Video', openLapse), item('Für andere Programme', openExport)),
  group('Nachschlagen', item('Alle Städte', openTowns), item('Stammbaum der Völker', openKin), item('Weltbuch', openBook), item('Diagramme', () => openCharts()), item('Kalender', openCalendar), item('Monde', openMoons)),
  group(ROLEPLAY ? 'Spielen und erzählen' : 'Erzählen', ...(ROLEPLAY ? [item('Herrscher spielen', () => openRole())] : []), item('Was wäre wenn', openBranches), item('Notiz setzen', () => pinNext(-1))),
  group('Einstellungen', h('div', { class: 'field' }, h('label', { for: 'kartenstil' }, 'Kartenstil'), look), skies, drawn,
    // Ohne Maus oder Touchpad gibt es hier nichts einzustellen
    h('div', { class: 'wheel' }, wheel.el, h('p', { class: 'hint' }, 'Falls Zoomen und Schieben vertauscht sind, stell hier dein Gerät ein.'))),
  item('Bedienung', helpDialog));
const menuBtn = h('button', { type: 'button', class: 'icon', 'aria-label': 'Menü', 'aria-expanded': 'false', 'aria-controls': 'menu', onclick: () => toggleMenu(!!menu.hidden) }, icon('menue'));
const picker = h('input', { type: 'file', hidden: true, 'aria-label': 'Weltdatei' });
picker.addEventListener('change', () => { const f = picker.files?.[0]; picker.value = ''; if (f) void openFile(f); });

const areaButtons = AREAS.map((a) => h('button', { type: 'button', 'aria-pressed': 'false', 'aria-controls': 'bereich', title: `${a.name} (${a.key})`, onclick: () => pickArea(a.id) }, icon(a.icon), h('span', {}, a.name)));
const rail = h('nav', { class: 'tools', 'aria-label': 'Bereiche' }, ...areaButtons);

const kmOf = (v: number) => Math.round((80 * 40 ** (v / 100)) / 10) * 10, vOf = (km: number) => (Math.log(km / 80) / Math.log(40)) * 100;
const size = slider('Pinselgröße', { min: 0, max: 100, value: vOf(st.km), text: (v) => `${nf.format(kmOf(v) * 2)} km`, input: (v) => { st.km = kmOf(v); showBrush(); } });
const strength = slider('Stärke', { min: 1, max: 10, value: st.strength, text: String, input: (v) => { st.strength = v; } });
const pickOf = (label: string, names: readonly string[], value: number, set: (v: number) => void) => { const p = h('select', { 'aria-label': label, onchange: () => { set(+p.value); p.blur(); } }, ...names.map((n, i) => h('option', { value: i }, n)).filter((_, i) => i !== 1)); p.value = String(value); return p; };
const stuff = pickOf('Landschaft', BIOME_NAMES, st.stuff, (v) => { st.stuff = v; }), ore = pickOf('Bodenschatz', ORE_NAMES, st.ore, (v) => { st.ore = v; });
const whose = h('select', { 'aria-label': 'Was gemalt wird', onchange: () => { const v = +whose.value; whose.blur(); if (st.tool === 'reich') st.realm = v; else if (st.tool === 'provinz') { st.prov = v; redraw(); } else if (v === FRESH) { fillWhose(); newFolk(); } else if (st.tool === 'siedeln') st.settler = v; else st.folk = v; } });
/** Eintrag in den Listen für ein Volk oder Reich, das es noch nicht gibt */
const FRESH = -2;
/** Provinz, in der der Strich beginnt */
const UNDER = -3;
/** Ein neues Volk dieser Rasse, mit jedem Tippen ein weiteres */
const newOf = (race: number) => -10 - race;
const omen = h('select', { 'aria-label': 'Was geschehen soll', onchange: () => { st.fate = omen.value as Fate; omen.blur(); layout(); } },
  ...[false, true].map((good) => h('optgroup', { label: good ? 'Glück' : 'Unglück' }, ...FATES.filter((f) => f.good === good).map((f) => h('option', { value: f.id }, f.name)))));
const omenText = h('p', { class: 'hint' }), omenEarth = h('p', { class: 'hint' }), omenHere = h('p', { class: 'omenhere', 'aria-live': 'polite' });
/** Unter der Maus steht, wen es dort träfe. Gerechnet wird höchstens alle 80 ms und nur in einer neuen Zelle. */
let omenAt = '', omenTimer = 0;
function showOmen() {
  clearTimeout(omenTimer);
  omenTimer = window.setTimeout(() => {
    const A = s.age, G = s.ground, d = st.tool === 'schicksal' && st.hover && cam.toDir(st.hover.x, st.hover.y), cell = d ? s.sphere.locate(...d) : -1, key = `${cell}/${st.fate}/${A?.year}`;
    if (key === omenAt) return;
    omenAt = key;
    omenHere.textContent = A && G && cell >= 0 && s.busy === 'nein' ? plain(A, foresee(A, G, st.fate, cell)) : '';
  }, 80);
}
const toolHint = h('p', { class: 'hint' });
const options = h('div', { class: 'brush' }, stuff, ore, whose, size.el, strength.el, omen, omenText, omenHere, omenEarth, toolHint, h('button', { type: 'button', class: 'toggle', onclick: () => setTool(areaOf(st.area).rest ?? 'ansehen') }, 'Fertig'));
const mixer = new Mixer('untergrund', () => { storyDirty = true; legendKey = ''; refresh(); });
/** Was die Karte gerade aus Land und Reichen mischt. Im Flug stören Grenzen den Blick. */
const mixed = () => { const l = paintedLayer(); return blend(l, st.era !== 'voelker' || !s.age || flight ? PLAIN : mixer.wish); };
/** Welches Land zu sehen ist, auch unter den Reichen. Auf schlichtem Grund die Ansicht selbst. */
const groundShown = (): Layer => { const m = mixed(); return m.tint < 1 && isStory(st.layer) ? m.ground : st.layer; };
const drawer = new Drawer({ view: (l) => setLayer(l), tool: (t) => setTool(t === st.tool ? 'ansehen' : t), close: () => { st.open = false; setTool('ansehen'); }, home: () => goHome(), unmark: () => { st.mark = null; showMark(); } }, options, mixer.el);

const play = h('button', { type: 'button', class: 'play', onclick: () => playOrStop() }, icon('start'), h('span', {}, 'Weiterlaufen'));
/** Im Herrscher-Modus: die eigene Figur, und weiter bis zur nächsten Entscheidung */
const hero = h('button', { type: 'button', class: 'myself', hidden: true, onclick: () => { if (waiting(s.age) && s.busy === 'nein') stage.open(); else if (st.page?.kind === 'spiel' && st.panel && phone.matches) closeSheet(); else openPage({ kind: 'spiel', id: 0 }); } });
const skip = h('button', { type: 'button', class: 'skip', hidden: true, 'aria-label': 'Weiter, bis etwas geschieht', title: 'Weiter, bis etwas geschieht', onclick: () => skipYears() }, icon('spulen'));
const clock = h('output', { class: 'clock' }), ticks = h('div', { class: 'ticks', 'aria-hidden': 'true' }), bands = h('div', { class: 'bands', 'aria-hidden': 'true' });
const time = h('input', { type: 'range', min: 0, max: 1, step: 5, value: 0, 'aria-label': 'Zeitleiste' });
time.addEventListener('input', () => { if (st.era === 'voelker') s.seekYear(+time.value); else s.seek(+time.value); });
time.addEventListener('change', () => refresh());
const ERAS: [Era, string][] = [['erde', 'Erde'], ['voelker', 'Völker']];
const eraButtons = ERAS.map(([e, text]) => h('button', { type: 'button', 'aria-pressed': 'false', title: `${text} (Z)`, onclick: () => setEra(e) }, text));
const eras = h('div', { class: 'eras', role: 'group', 'aria-label': 'Was du gestaltest' }, ...eraButtons);
const pace = h('select', { class: 'pace', 'aria-label': 'Wie die Zeit vergeht', onchange: () => { const v = pace.value; pace.blur(); byHand(v === 'hand'); } }, h('option', { value: 'auto' }, 'Von selbst'), h('option', { value: 'hand' }, 'Von Hand'));
Object.assign(s.speeds, readSpeeds(setting('tempo')));
const tempo = tempoSlider(s, () => { setting('tempo', JSON.stringify(s.speeds)); });
/** Schaltet zwischen Handbetrieb und selbst laufender Zeit um. */
function byHand(on: boolean) {
  if (!s.world || on === !!s.world.self) return;
  // Mitten in einem Schritt gilt die Wahl, sobald er fertig ist
  if (s.busy !== 'nein') { wanted = 0; switchTo = on; return; }
  s.setByHand(on);
  say(on ? 'Ab jetzt rückt die Zeit nur auf Knopfdruck weiter. Wie weit ein Schritt geht, stellst du mit dem Regler in der Zeitleiste ein.' : 'Ab jetzt läuft die Zeit wieder von selbst.', 8000);
}
const dock = h('div', { class: 'dock', role: 'group', 'aria-label': 'Zeit' }, eras, hero, pace, tempo.el, play, skip, clock, h('div', { class: 'track' }, ticks, time, bands));

/** Aufgeschlagene Seiten für den Weg zurück */
const trail: { page: Ref; top: number }[] = [];
const same = (a: Ref | null, b: Ref | null) => a?.kind === b?.kind && a?.id === b?.id;
function goBack() {
  const last = trail.pop();
  openPage(last?.page ?? null, false);
  if (last) panel.el.scrollTop = last.top;
}
function closeSheet() { panel.small(); st.over = false; st.page = null; st.place = null; trail.length = 0; st.panel = false; layout(); }
/** Die Seitenleiste bleibt nur stehen, solange sie etwas zu zeigen hat. */
function settle() { st.panel = !!st.page || !!st.place || st.over || (st.tool === 'platten' && st.selected >= 0 && !phone.matches); layout(); }
function openPage(r: Ref | null, keep = true) {
  if (!r) trail.length = 0;
  else if (keep && st.page && !same(st.page, r)) { trail.push({ page: st.page, top: panel.el.scrollTop }); if (trail.length > 30) trail.shift(); }
  // Wer die Übersicht selbst schließt, will sie auch später nicht wieder sehen
  if (!r && !st.page && !st.place) st.over = false;
  st.page = r; st.place = null; st.pin = null; naturePage.from = null; st.moving = -1; st.pinning = null;
  settle();
  panel.el.scrollTop = 0;
}
/** Maßstab, bei dem ein Ort der Natur die Karte gut füllt */
const scaleFor = (p: Place) => Math.min(3000, Math.max(cam.fit(), (Math.min(cam.freeW, cam.freeH) * 0.7 * RADIUS_KM) / Math.max(250, p.length, Math.sqrt(p.area))));
/** Aus Listen und Texten heraus: Seite aufschlagen und hinsehen */
function visit(r: Ref | null) {
  // Die Seite kann noch aus einem Jahr stammen, das gerade nicht mehr gezeigt wird
  if (r && !exists(r)) { lastPage = ''; refresh(); return; }
  openPage(r);
  const n = r?.kind === 'notiz' && s.world.notes.find((x) => x.id === r.id);
  if (n) { fly(n.at); return; }
  const spot = r?.kind === 'natur' ? placeAt(placesOf(s), r.id) : null;
  if (spot) { fly(spot.at, scaleFor(spot.p)); return; }
  const w = r?.kind === 'weg' && s.age ? wayOf(s.age, r.id) : undefined;
  if (w) { fly(s.sphere.at(w.cells[w.cells.length >> 1]), Math.min(3000, Math.max(cam.fit(), (Math.min(cam.freeW, cam.freeH) * 0.4 * RADIUS_KM) / Math.max(200, w.cells.length * s.sphere.spacingKm * 0.6)))); return; }
  const A = s.age, c = r && A && (r.kind === 'stadt' ? A.cities[r.id] : r.kind === 'reich' ? A.cities[A.realms[r.id].capital] : r.kind === 'nest' ? A.nests?.[r.id] ?? null : r.kind === 'dorf' ? { cell: r.id } : r.kind === 'glaube' ? A.cities[A.faiths[r.id].holy ?? -1] ?? null : r.kind === 'schatz' ? relicPlace(A, A.relics![r.id]) : r.kind === 'provinz' ? A.cities[A.provinces![r.id].seat] : r.kind === 'volk' ? A.cities.filter((x) => alive(x) && x.culture === r.id).sort((x, y) => y.pop - x.pop)[0] : null);
  if (c) { const p = cam.toScreen(s.sphere.at(c.cell)), m = 60; if (!p || p[0] < m || p[1] < m || p[0] > cam.w - (phone.matches ? m : 340) || p[1] > cam.h - (phone.matches ? cam.h * 0.66 : 90)) fly(s.sphere.at(c.cell)); }
  redraw();
}
/** Aus dem Spieltisch heraus einem Namen folgen */
const stage = new Stage(s, (r) => visit(r)), desk = new DeskWindow(s, stage, (r) => visit(r), () => nextYear());
const town = new CityView(s, tell, () => { layout(); });
const chapters = new StoryPanel(s, {
  plan: (id) => { toggleMenu(false); town.open(id); }, year: (y) => s.seekYear(y),
  open: visit, middle: () => s.sphere.locate(...(cam.toDir(cam.cx, cam.cy) ?? [0, 0, 1])), look: (at) => fly(at), back: () => (trail.length ? goBack : undefined), said: say, search: openSearch, whatIf: openBranches, book: openBook, lapse: openLapse, trip: (id) => { const c = s.age!.cities[id]; setTool('reise'); startTrip(c.cell); }, charts: (realm, key) => openCharts(realm === undefined ? { key: 'rasse' } : { key: key ?? 'schicht', kind: key ? 'anteile' : undefined, realm }), peoples: openPeoples,
  counties: () => (st.layer === 'provinzen' ? undefined : () => { setLayer('provinzen'); lastPage = ''; refresh(); }),
  ...(ROLEPLAY ? { begin: openRole, stage, next: nextYear, skip: skipYears, desk: openDesk } : {}),
  move: (id) => { st.moving = id; if (phone.matches) st.panel = false; layout(); say('Tippe auf die neue Stelle für die Stadt.', 8000); },
});
const journey = new JourneyPage(s, {
  open: visit, back: () => (trail.length ? goBack : undefined),
  close: () => { st.trip = null; if (phone.matches) closeSheet(); else openPage(null); },
  change: (t) => { st.trip = t; refresh(); },
  again: () => { st.trip = null; openPage(null); setTool('reise'); },
  fly: () => (flight ? land() : takeOff()), flying: () => !!flight,
});
const naturePage = new PlacePage(s, { open: visit, close: () => { if (trail.length) goBack(); else if (phone.matches) closeSheet(); else openPage(null); }, look: (p) => fly(p.at, scaleFor(p)), spot: (d) => { showDir(d); const at = cam.toScreen(d); if (!at || at[0] < 40 || at[1] < 70 || at[0] > cam.w - 40 || at[1] > cam.h - 70) fly(d); }, mark: (d) => { st.pin = d; redraw(); } });
const panel = new Panel(s, {
  goPlace: (d) => { showDir(d); fly(d); },
  closePlace: () => { st.place = null; settle(); },
  showPlate: (id) => { setEra('erde'); st.place = null; openArea('platten'); selectPlate(id); },
  setMotion: (deg, speed) => steer(deg, speed),
  commit: () => s.endEdit(),
  draft: (d) => {
    st.draft = d; st.paintPlate = false; st.selected = -1;
    settle();
    if (d?.way === 'setzen') showBrush();
  },
  renamePlate: (name) => { s.renamePlate(st.selected, name); refresh(); },
  dissolvePlate: () => { const p = s.world.plates.find((q) => q.id === st.selected); say(s.dissolvePlate(st.selected) ? `${p?.name} ist aufgelöst, die Nachbarn teilen sich die Fläche. Rückgängig holt sie zurück.` : 'Die letzte Platte lässt sich nicht auflösen.', 5000); refresh(); settle(); },
  paintPlate: (on) => { st.paintPlate = on; if (on && phone.matches) st.panel = false; layout(); },
  sea: (m) => { s.beginEdit(); s.setSea(m); refresh(); },
  climate: (c) => { s.beginEdit(); s.setClimate(c); refresh(); },
  goTo,
  charts: () => openCharts(),
  close: closeSheet, back: goBack, addNote, moons: openMoons,
}, chapters, visit, new NotePage(s, {
  close: () => { if (trail.length) goBack(); else if (phone.matches) closeSheet(); else openPage(null); }, look: (n) => fly(n.at), said: say,
  move: (id) => pinNext(id),
}), journey, naturePage);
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
const bottom = h('div', { class: 'bottom' }, swivel, dock);
/** Zwölf Abschnitte des Jahres auf der Nordhalbkugel, im Süden ist es umgekehrt */
const SEASONS = ['Tiefer Winter', 'Spätwinter', 'Vorfrühling', 'Frühling', 'Spätfrühling', 'Frühsommer', 'Hochsommer', 'Spätsommer', 'Frühherbst', 'Herbst', 'Spätherbst', 'Frühwinter'];
const season = slider('Jahreszeit im Norden', { min: 0, max: 12, value: 0, text: (v) => (v ? SEASONS[v - 1] : 'Ganzes Jahr'), input: (v) => { runYear(false); if (v) view.season = (v - 1) / 12; redraw(); } });
let yearRuns = false;
const yearRun = h('button', { type: 'button', class: 'toggle', 'aria-pressed': 'false', onclick: () => runYear(!yearRuns) }, 'Jahr ablaufen lassen');
function runYear(on: boolean) { if (on === yearRuns) return; yearRuns = on; yearRun.setAttribute('aria-pressed', String(on)); yearRun.textContent = on ? 'Jahr anhalten' : 'Jahr ablaufen lassen'; if (on && !season.value) { view.season = 0; season.set(1); } redraw(); }
drawer.extra.natur = drawer.extra.land = [season.el, yearRun];
drawer.extra.platten = [panel.plate.form];
drawer.extra.klima = [season.el, yearRun, panel.warm.el, panel.wet.el];
drawer.extra.gelaende = [panel.sea.el];
/** Namen von Flüssen, Gebirgen und Meeren auf der Karte, gemeinsam für alle Bereiche mit Landkarte */
const wildBoxes = ['natur', 'land', 'gelaende'].map((area) => {
  const box = h('input', { type: 'checkbox', checked: setting('naturnamen') !== 'aus', onchange: () => { setting('naturnamen', box.checked ? 'an' : 'aus'); for (const b of wildBoxes) b.checked = box.checked; redraw(); } });
  drawer.extra[area] = [...(drawer.extra[area] ?? []), h('label', { class: 'check' }, box, h('span', {}, 'Namen der Natur zeigen'))];
  return box;
});
const naming = (): Naming => (!wildBoxes[0].checked ? 'nichts' : st.layer === 'landschaft' || st.layer === 'gelaende' ? 'alles' : 'wasser');
const everyTown = h('input', { type: 'checkbox', onchange: () => { st.allTowns = everyTown.checked; redraw(); } });
drawer.extra.staedte = [h('button', { type: 'button', class: 'toggle', onclick: () => townsDialog(s, visit) }, 'Liste aller Städte'), h('label', { class: 'check' }, everyTown, h('span', {}, 'Alle auf der Karte zeigen'))];
app.append(map, over, top, menu, rail, drawer.el, drawer.legend, bottom, panel.el, note, ticker.el, picker, town.el);

/* ---------- Zeichnen: nur, wenn sich etwas geändert hat ---------- */

let viewDirty = true, fieldsDirty = false, storyDirty = false, frame = 0, lastFrame = 0;
/** Bis wann die Karte als bewegt gilt, und ob das vorige Bild neu gezeichnet wurde */
let movingUntil = 0, drew = false, lastAt = '';
const flow = new Pace();
/** Stand der Geschichte, dessen Städte nachts leuchten */
let litBy: Session['age'];
/** Wofür die Hervorhebung aus der Legende zuletzt gerechnet wurde */
let litKey = '', litAge: Session['age'];
const target = { focus: 0, paint: 0, tint: 1, plates: 0, detail: 1, layer: 0, sun: 0, cloud: 0, season: 0, eve: 0, dark: 0 };
/** Eine frisch entstandene Welt dreht am Ende ihre Landseite nach vorn, außer man hat sie schon selbst gedreht. */
let turnToLand = false, glide: { lon: number; lat: number; scale: number } | null = null;
/** Fährt sanft zu einem Ort. */
function fly(d: Vec3, scale = cam.scale) { const [lon, lat] = toLonLat(d); glide = { lon, lat, scale }; redraw(); }
/** Flug über einer Reise, und was danach wieder gelten soll */
let flight: Flight | null = null, before: { mode: Mode; layer: Layer; scale: number; yaw: number; tilt: number } | null = null;
function takeOff() {
  const j = journey.find(st.trip);
  if (!j || j.pts.length < 2) return;
  before = { mode: cam.mode, layer: st.layer, scale: cam.scale, yaw: cam.yaw, tilt: cam.tilt };
  turnToLand = false; glide = null;
  if (cam.mode !== 'relief') setMode('relief');
  if (s.nature) setLayer('landschaft');
  flight = new Flight(cam, j);
  if (phone.matches) { st.panel = st.open = false; layout(); }
  say('Tippe auf die Karte, um den Flug anzuhalten.');
  refresh(); redraw();
}
/** Ende des Flugs. Die Karte steht dann wieder so wie vorher, aber dort, wo der Reisende ist. */
function land() {
  if (!flight || !before) return;
  const at = flight.at, was = before;
  flight = before = null;
  // Das Blatt der Reise kommt auf dem Handy zurück, es war nur für den Flug beiseitegelegt
  if (phone.matches && st.page?.kind === 'reise') { st.panel = true; layout(); }
  if (st.layer === 'landschaft') setLayer(was.layer);
  if (cam.mode === 'relief') { cam.yaw = was.yaw; cam.tilt = was.tilt; if (was.mode !== 'relief') setMode(was.mode); cam.scale = was.scale; [cam.lon, cam.lat] = toLonLat(at); cam.limit(); }
  refresh(); redraw();
}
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
  const changed = fieldsDirty || storyDirty;
  const still = s.busy === 'nein' || s.busy === 'erzählt', A = st.era === 'voelker' ? s.age : undefined;
  if (fieldsDirty) { view.setSphere(s.sphere); view.upload(s.world, s.nature, still); fieldsDirty = false; storyDirty = true; }
  // Die Seite einer Erfindung färbt die Karte danach, wer sie kennt
  const art = A && st.page?.kind === 'kunst' ? st.page.id : -1, mix = mixed(), painted = mix.ground, key = [art, mix.fill, mix.bounds, mix.stripes].join();
  if (mix.fill && key !== paintedKey) { paintedKey = key; storyDirty = true; }
  const fill = mix.fill, tinted = !!fill && isTinted(fill) && !!s.nature && still, told = !!A && !!fill && isStory(fill);
  if (storyDirty && told) { paintStory(view, s, A!, fill as StoryLayer, art, mix.bounds, mix.stripes); storyDirty = false; }
  if (storyDirty && tinted) { paintNature(view, s, fill, A, mix.bounds); storyDirty = false; }
  target.paint = told || tinted ? 1 : 0;
  // Beim Ausblenden bleibt die Deckkraft, wie sie war, und wo noch nichts zu sehen ist, gilt sie sofort
  if (target.paint) { target.tint = mix.tint; if (view.paintMix <= 0) view.paintTint = mix.tint; }
  // Was angetippt ist, geht der Legende vor. Das Stück Landschaft um eine Stelle nur dort, wo die Karte die Natur selbst zeigt.
  const open = st.page?.kind === 'natur' ? placesOf(s)?.places.byId.get(st.page.id) : undefined, area = still && st.tool === 'ansehen' && !view.plateMix ? chosenArea(s, open, !st.page && wildAreas() ? st.place : null) : null;
  const lit = area?.key ?? (st.mark && still ? `${st.mark.layer}:${st.mark.id}` : '');
  if (lit && (lit !== litKey || litAge !== A || changed)) { if (area) view.focus(area.cells(), area.where); else view.focus(cellsOf(s, A, st.mark!) ?? new Uint8Array(s.world.cells), marksWhere(st.mark!.layer)); litKey = lit; litAge = A; }
  if (lit) view.focusDull = area ? 0.42 : 1;
  // Zeichen heben sich schon ab, wenn das Land darunter nur etwas matter wird
  target.focus = !lit ? 0 : area ? 1 : isSign(st.mark) ? 0.5 : 1;
  view.contour = st.layer === 'gelaende' && still && cam.mode !== 'relief' ? contourStep(cam.kmPerPx) : 0; document.querySelector('.hoehenlinien')?.replaceChildren(contourText(view.contour, cam.mode === 'relief'));
  view.fields = A && st.layer === 'landschaft' && natural() ? 1 : 0;
  if ((target.sun || target.dark || (view.fields && cam.scale > 1000)) && A !== litBy) { litBy = A; view.lights(townLights(s, A), roadLines(s, A)); }
  const step = calm.matches ? 1 : Math.min(gap, 50) / 350;
  let moving = !!stroke;
  if (flight) { if (st.trip && st.page?.kind === 'reise' && cam.mode === 'relief' && flight.step(Math.min(gap, 60))) moving = true; else land(); }
  if (glide) {
    const k = calm.matches ? 1 : 1 - Math.exp(-Math.min(gap, 50) / 180), dx = Math.atan2(Math.sin(glide.lon - cam.lon), Math.cos(glide.lon - cam.lon)), dy = glide.lat - cam.lat, dz = Math.log(glide.scale / cam.scale), was = [cam.lon, cam.lat, cam.scale];
    cam.lon += dx * k; cam.lat += dy * k; cam.scale *= Math.exp(dz * k); cam.limit();
    // Am Ziel oder am Anschlag ist die Fahrt zu Ende
    if ((Math.abs(dx) + Math.abs(dy)) * cam.scale < 1 && Math.abs(dz) < 0.004 || (was[0] === cam.lon && was[1] === cam.lat && was[2] === cam.scale)) glide = null; else moving = true;
  }
  // Ebenenwechsel: erst ausblenden, dann die neue Ebene einblenden
  // Landschaft folgt den Platten nicht schnell genug, solange sie wandern, zeigt die Karte deshalb das Gelände
  const layer = layerNumber((painted === 'landschaft' || isTinted(painted)) && (!still || !s.nature) ? 'gelaende' : painted);
  if (view.layer !== layer && (view.layerMix <= 0 || layer > 0)) view.layer = layer || view.layer;
  target.layer = layer ? 1 : 0;
  // Sonne, Nacht und Wolken gibt es nur beim bloßen Ansehen der Landschaft, sonst verdecken sie, worum es geht
  const space = STYLES[view.style].key === 'satellit' && st.tool === 'ansehen' && (st.layer === 'landschaft' || st.layer === 'gelaende');
  target.season = season.value && s.nature && still && (st.layer === 'landschaft' || st.layer === 'wanderungen' || st.layer === 'temperatur') ? 1 : 0;
  hourButton.hidden = !hourly(); target.eve = hourly() && view.hour === 1 ? 1 : 0; target.dark = hourly() && view.hour === 2 ? 1 : 0;
  target.sun = space ? 1 : 0; target.cloud = space && cloudy.checked && still && s.nature ? 1 : 0;
  for (const [key, goal] of [['focusMix', target.focus], ['paintMix', target.paint], ['paintTint', target.tint], ['layerMix', target.layer], ['plateMix', target.plates], ['detail', target.detail], ['sunMix', target.sun], ['cloudMix', target.cloud], ['seasonMix', target.season], ['eve', target.eve], ['dark', target.dark]] as const) {
    const d = goal - view[key];
    if (Math.abs(d) <= step || (key === 'detail' && goal === 0)) view[key] = goal;
    else { view[key] += Math.sign(d) * step; moving = true; }
  }
  if (yearRuns) {
    // Ein Jahr dauert zwölf Sekunden. Verschwindet der Regler, steht es still.
    if (!target.season || !yearRun.isConnected || drawer.el.hidden) runYear(false);
    else { view.season = (view.season + Math.min(gap, 100) / 12000) % 1; season.set(1 + Math.round(view.season * 12) % 12); moving = true; }
  }
  view.selected = st.tool === 'platten' ? st.selected : -1;
  viewDirty = false;
  // In Bewegung einfacher zeichnen, im Stand wieder ganz genau
  const at = [cam.mode, cam.lon, cam.lat, cam.scale, cam.yaw, cam.tilt, cam.cx, cam.cy].join();
  if (moving || (lastAt && at !== lastAt)) movingUntil = now + 220;
  else if (now >= movingUntil) { movingUntil = 0; flow.rest(); }
  lastAt = at;
  view.swift = drew = movingUntil > 0;
  view.quality = view.swift ? flow.quality : 1;
  const vents = drawnOn.checked ? ventsFor(st.layer, view.style, cam, view.dark > 0.5) : 0;
  const formed = typeof vents === 'number' && vents > 0;
  view.vents = formed ? ventsOf(s) : []; view.scapes = formed ? scapesOf(s) : [];
  view.herds = cam.mode === 'relief' && cam.scale >= HERD_SCALE && st.layer === 'landschaft' && view.glyphs && s.nature ? herdsOf(s, view.fields ? s.age?.cities.filter(alive).map((c) => c.cell) : undefined) : [];
  // Blick und Boden bleiben für das ganze Bild gleich
  cam.still(() => {
    view.draw();
    overlay.draw({ only: st.mark, vents, beasts: view.herdsShown ? view.herds : undefined, plates: st.tool === 'platten', selected: st.selected, marker: st.page?.kind === 'natur' ? st.pin : st.place, wind: groundShown() === 'regen', streams: groundShown() === 'stroemung', storms: st.layer === 'stuerme', wonders: st.layer === 'wunder', herds: st.layer === 'wanderungen' ? (target.season ? view.season : null) : undefined, divides: groundShown() === 'flussgebiete', ores: groundShown() === 'boden', note: st.page?.kind === 'notiz' ? st.page.id : -1, brush: brushRing() });
    storyMap.dark = view.dark > 0.5;
    const air = s.nature?.climate, tilt = -Math.cos(2 * Math.PI * view.season);
    storyMap.frost = air && view.seasonMix > 0.5 && natural() ? (c) => air.sea[c] - 0.006 * Math.max(0, s.world.f.height[c] - s.world.sea) + air.swing[c] * Math.max(-1, Math.min(1, s.sphere.pos[3 * c + 1] * 6)) * tilt < -1 : null;
    if (A) storyMap.draw({ war: st.page?.kind === 'krieg' ? st.page.id : undefined, layer: mix.names === 'voelker' ? 'voelker' : paintedLayer(), realms: mix.names === 'reiche', city: st.page?.kind === 'stadt' ? st.page.id : -1, village: st.page?.kind === 'dorf' ? st.page.id : -1, province: st.tool === 'provinz' ? strokeProv >= 0 ? strokeProv : st.prov : st.page?.kind === 'provinz' ? st.page.id : -1, realm: st.page?.kind === 'reich' ? st.page.id : st.page?.kind === 'spiel' ? A.play?.seat ?? -1 : -1, good: st.page?.kind === 'ware' ? st.page.id : -1, way: st.page?.kind === 'weg' ? st.page.id : undefined, stops: st.page?.kind === 'schatz' ? relicTrail(s.story!, A, st.page.id).map((t) => A.cities[t.city].cell) : undefined, all: st.allTowns, keep: overlay.noteBoxes, trip: journey.find(st.trip), rider: flight, from: st.trip?.from ?? -1 });
    placeMap.draw(st.tool === 'platten' ? null : placesOf(s), { show: naming(), style: view.style, dark: view.dark > 0.5, taken: [...(A ? storyMap.taken : []), ...overlay.noteBoxes], chosen: st.page?.kind === 'natur' ? st.page.id : undefined });
  });
  if (moving) viewDirty = true;
  if ((viewDirty || movingUntil) && !frame) frame = requestAnimationFrame(tick);
}

function brushRing() {
  const plate = placing();
  const reach = st.tool === 'schicksal' && s.age ? REACH[st.fate]?.[0] : undefined;
  if (!painting() && !plate && !(reach && st.hover)) return null;
  const at = stroke ?? st.hover ?? (ringUntil > performance.now() ? { x: cam.cx, y: cam.cy } : null);
  return at && { x: at.x, y: at.y, km: reach ?? plate?.km ?? st.km, value: '' };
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
  const mine = playing(), steps = mine || (!!w.self && (!people || !!A)), label = !free ? 'Anhalten' : mine ? 'Nächstes Jahr' : steps ? `${spanName(people ? s.speeds.stride : s.speeds.leap, people)} weiter` : !people ? 'Zeit laufen lassen' : A ? A.year === 1 ? 'Geschichte beginnen' : 'Geschichte weiter' : 'Völker erschaffen';
  setIcon(play, !free ? 'pause' : steps ? 'schritt' : 'start');
  play.classList.toggle('step', steps && free); play.dataset.kurz = mine ? '+1' : `+${people ? s.speeds.stride : s.speeds.leap}`;
  hero.hidden = skip.hidden = !mine; dock.classList.toggle('playing', mine); pace.hidden = mine; skip.disabled = !free;
  if (mine) drawHero(A!);
  play.disabled = people && free && !s.nature;
  if (document.activeElement !== pace) pace.value = w.self ? 'hand' : 'auto';
  pace.disabled = !free && !s.single;
  tempo.el.hidden = mine; tempo.update(people, !!w.self);
  play.lastChild!.textContent = label; play.setAttribute('aria-label', label);
  play.classList.toggle('running', !free);
  clock.textContent = s.busy === 'entsteht' ? `Die Welt entsteht, ${age(w.t)}` : !people ? age(w.t) : A ? `Jahr ${A.year}` : 'Noch keine Völker';
  const stands = people ? (A ? s.story!.frames : []).map((f) => f.year) : s.frames.map((f) => f.t), here = people ? A?.year ?? 0 : w.t;
  const from = stands[0] ?? 0, to = Math.max(people ? Math.max(here, stands.at(-1) ?? 0) : s.end, from + 5);
  time.min = String(from); time.max = String(to); time.step = people ? '1' : '5'; time.value = String(here);
  time.disabled = !free || stands.length < 2;
  const spans = people && A && free ? epochsOf(s.story!) : [], chapter = A && epochAt(spans, A.year);
  if (chapter) clock.append(h('small', {}, plain(A, chapter.name)));
  const eras = !people && free ? eonsOf(s) : [], era = eras.length > 1 ? eonAt(eras, w.t) : undefined;
  if (era) clock.append(h('small', {}, eonName(era)));
  clock.classList.toggle('told', (people && !!A) || !!era);
  // Farbige Streifen unter der Zeitleiste zeigen die Zeitalter, ein Klick springt an den Anfang
  bands.replaceChildren(...(A && spans.length > 1 ? spans.filter((e) => e.to > from && e.from < to).map((e) => h('i', { class: `${e.kind}${e === chapter ? ' now' : ''}`, title: `${plain(A, e.name)}, Jahr ${e.from} bis ${e.to}`, style: `left:${((Math.max(from, e.from) - from) / (to - from)) * 100}%;width:${((Math.min(to, e.to) - Math.max(from, e.from)) / (to - from)) * 100}%`, onclick: () => { if (s.busy === 'nein') s.seekYear(Math.max(from, e.from)); } })) : eras.length > 1 ? eras.map((e) => h('i', { class: `${e.kind}${e === era ? ' now' : ''}`, title: `${eonName(e)}, ${nf.format(e.from)} bis ${nf.format(e.to)} Mio. Jahre`, style: `left:${((e.from - from) / (to - from)) * 100}%;width:${((e.to - e.from) / (to - from)) * 100}%`, onclick: () => s.seek(e.from) })) : []));
  clock.title = people && A ? [chapter && plain(A, chapter.name), eraText(s, A.year)].filter(Boolean).join(', ') : era ? eonName(era) : '';
  time.setAttribute('aria-valuetext', people ? `Jahr ${here}` : age(w.t));
  time.style.setProperty('--at', `${((here - from) / (to - from)) * 100}%`);
  ticks.replaceChildren(...(people ? (A ? s.story!.log.filter((e, i, all) => e.weight === 3 && !all.slice(Math.max(0, i - 60), i).some((o) => o.weight === 3 && Math.floor((o.year / to) * 45) === Math.floor((e.year / to) * 45))).filter((e) => e.weight === 3 && e.year >= from && e.year <= to).map((e) => ({ kind: e.kind, t: e.year })) : []) : s.events.filter((e) => e.t >= from)).map((e) => h('i', { class: e.kind, style: `left:${((e.t - from) / (to - from)) * 100}%` })), ...(people && A && s.story!.origin !== undefined && s.story!.origin >= from && s.story!.origin <= to ? [h('i', { class: 'origin', title: `Ausgangspunkt, Jahr ${s.story!.origin}`, style: `left:${((s.story!.origin - from) / (to - from)) * 100}%` })] : []));
  const ready = free && (!people || (!!A && !!s.nature));
  AREAS.forEach((a, i) => {
    areaButtons[i].setAttribute('aria-pressed', String(a.id === st.area)); areaButtons[i].setAttribute('aria-expanded', String(a.id === st.area && st.open));
    areaButtons[i].disabled = !a.views.length && a.rest !== 'platten' && !ready;
  });
  mixer.show(st.layer, people && !!A?.realms.some(alive));
  drawer.update({ area: areaOf(st.area), layer: st.layer, tool: st.tool, ready });
  panel.knobs();
  for (const [i, [e]] of ERAS.entries()) eraButtons[i].setAttribute('aria-pressed', String(e === st.era));
  if (st.page && !exists(st.page)) st.page = null;
  // Nach Rückgängig kann das Gewählte fehlen
  if (!whose.hidden && document.activeElement !== whose) fillWhose();
  drawLegend();
  town.refresh();
  desk.update();
  ticker.update(A, s.story?.log ?? [], s.busy === 'erzählt', people && !st.panel);
  for (const [i, [m]] of MODES.entries()) modes[i].setAttribute('aria-pressed', String(cam.mode === m));
  panelBtn.setAttribute('aria-pressed', String(st.panel && st.over && !st.page && !st.place));
  // Solange im Blatt gedrückt oder mit der Tastatur gewählt wird, bleibt es stehen, sonst ginge der Klick ins Leere
  const still = s.busy === 'nein' || s.busy === 'erzählt', resting = s.busy === 'erzählt' && samePage();
  panel.canBack = !!st.page && trail.length > 0;
  if (st.panel && !resting) panel.update({ over: st.over, herds: st.layer === 'wanderungen', story: people, page: st.page, place: st.place, trip: st.trip, plateTool: st.tool === 'platten', selected: st.selected, anchor: overlay.centerOf(st.selected), painting: st.paintPlate });
  panel.plate.updateForm(st.draft, s.busy === 'nein');
  target.plates = st.tool === 'platten' ? 1 : 0;
  target.detail = still ? 1 : 0;
  redraw();
}

/** Gibt es die Seite im gezeigten Stand noch? */
function exists(r: Ref): boolean {
  if (r.kind === 'reise') return st.era === 'voelker' && !!s.age && !!st.trip && st.trip.to >= 0 && Math.max(st.trip.from, st.trip.to) < s.world.cells;
  if (r.kind === 'notiz') return s.world.notes.some((n) => n.id === r.id);
  if (r.kind === 'natur') return !!placeAt(placesOf(s), r.id);
  const A = st.era === 'voelker' ? s.age : undefined;
  if (r.kind === 'nest') return !!A?.nests?.[r.id];
  if (r.kind === 'dorf') return !!A && !!villageAt(A, r.id);
  if (r.kind === 'kunst') return !!A && !!ARTS[r.id];
  if (r.kind === 'weg') return !!A && !!wayOf(A, r.id);
  if (r.kind === 'ware') return !!A && !!GOODS[r.id];
  if (r.kind === 'glaube') return !!A?.faiths[r.id];
  if (r.kind === 'schatz') return !!A?.relics?.[r.id];
  if (r.kind === 'volk') return !!A?.cultures[r.id];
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
  const A = s.age, { extra } = mixed(), key = [st.layer, extra, groundShown(), st.area, st.open, (isStory(st.layer) || extra) && A && [A.year, A.realms.length, A.cultures.length].join(), A && [...A.realms, ...A.races, ...A.cultures, ...A.faiths].map((r) => r.name + r.color).join()].join('|');
  if (key === legendKey) return;
  legendKey = key;
  drawer.setLegend(!st.open || !areaOf(st.area).views.length || (isStory(st.layer) && !A) ? null : legends(st.layer, groundShown(), A, { open: visit, look: (c) => fly(s.sphere.at(c)), mark: markEntry, moons: openMoons }, st.layer === 'tierwelt' ? faunaRows(s, (c) => fly(s.sphere.at(c))) : st.layer === 'wunder' ? wonderRows(s, (c) => { const d = s.sphere.at(c); if (!phone.matches) showDir(d); fly(d); }) : groundShown() === 'flussgebiete' ? drainRows(s, (c) => fly(s.sphere.at(c))) : undefined, extra));
  if (!drawer.mark(st.mark && `${st.mark.layer}:${st.mark.id}`) && st.mark) { st.mark = null; redraw(); }
}
function showMark() { drawer.mark(st.mark && `${st.mark.layer}:${st.mark.id}`); drawer.fit(); redraw(); }
/** Ein Eintrag der Legende wurde angetippt. Liegt nichts davon im Bild, fährt die Karte zur nächsten Stelle. */
function markEntry(l: Layer, id: number, go?: () => void) {
  const same = st.mark?.layer === l && st.mark.id === id;
  st.mark = same && !go ? null : { layer: l, id };
  showMark();
  if (go) { go(); return; }
  if (!st.mark) return;
  const cells = cellsOf(s, st.era === 'voelker' ? s.age : undefined, st.mark), mid = cam.toDir(cam.cx, cam.cy) ?? s.sphere.at(0);
  if (!cells) return;
  let best = -1, near = -2;
  for (let c = 0; c < cells.length; c++) if (cells[c]) {
    const d = s.sphere.at(c), p = cam.toScreen(d);
    if (p && Math.abs(p[0] - cam.cx) < cam.freeW / 2 - 20 && Math.abs(p[1] - cam.cy) < cam.freeH / 2 - 20) return;
    const k = d[0] * mid[0] + d[1] * mid[1] + d[2] * mid[2]; if (k > near) { near = k; best = c; }
  }
  if (best >= 0) { turnToLand = false; fly(s.sphere.at(best)); } else say('Davon gibt es in dieser Welt gerade nichts.');
}
function fillWhose() {
  const A = s.age, entry = (value: number, text: string) => h('option', { value }, text);
  if (A && st.tool === 'provinz') {
    if (st.prov >= 0 && st.prov !== NO_PROV && !(A.provinces?.[st.prov] && alive(A.provinces[st.prov]))) st.prov = UNDER;
    const mine = st.prov === NO_PROV ? undefined : A.provinces?.[st.prov];
    whose.replaceChildren(entry(UNDER, 'Angetippte Provinz'), ...(mine ? [entry(mine.id, mine.name)] : []), entry(FRESH, 'Neue Provinz'), entry(NO_PROV, 'Gemaltes zurücknehmen'));
    whose.value = String(st.prov);
    toolHint.textContent = st.prov === FRESH ? 'Male das Land der neuen Provinz. Sie liegt immer in einem einzigen Reich.' : st.prov === NO_PROV ? 'Das Land gehört danach wieder zur Provinz seiner Stadt.' : mine ? `Erweitert ${mine.name}, aber nicht über das Reich hinaus.` : 'Beginne in einer Provinz und ziehe ihre Grenze nach außen.';
    return;
  }
  if (A && st.tool === 'siedeln') {
    const live = A.cultures.filter((k) => k.gone === undefined);
    if (st.settler >= 0 ? !A.cultures[st.settler] : !A.races[-10 - st.settler]) st.settler = newOf(A.races.find((r) => r.on)?.id ?? 0);
    whose.replaceChildren(h('optgroup', { label: 'Neues Volk' }, ...A.races.map((r) => entry(newOf(r.id), `Neues Volk: ${r.name}`)), entry(FRESH, 'Mit eigenem Namen …')), ...(live.length ? [h('optgroup', { label: 'Noch ein Siedlungsgebiet für' }, ...live.map((k) => entry(k.id, `${k.name} (${A.races[k.race].name})`)))] : []));
    whose.value = String(st.settler);
    return;
  }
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
  drawer.el.hidden = !st.open || (isPhone && st.panel);
  const fateful = st.tool === 'schicksal', info = toolInfo(st.tool);
  season.el.hidden = yearRun.hidden = st.layer !== 'landschaft' && st.layer !== 'wanderungen' && st.layer !== 'temperatur';
  options.hidden = !info && !platePaint();
  drawer.el.classList.toggle('editing', !options.hidden && st.tool !== 'reise');
  omen.hidden = omenText.hidden = omenEarth.hidden = omenHere.hidden = !fateful;
  omenEarth.textContent = FATE_EARTH[st.fate]; showOmen();
  omenText.textContent = FATES.find((f) => f.id === st.fate)!.hint;
  toolHint.textContent = info?.hint ?? ''; toolHint.hidden = !info?.hint;
  AREAS.forEach((a, i) => { areaButtons[i].hidden = a.era !== st.era; });
  size.el.hidden = !['land', 'meer', 'heben', 'senken', 'glaetten', 'natur', 'reich', 'provinz', 'volk'].includes(st.tool) && !platePaint();
  whose.hidden = !['reich', 'provinz', 'volk', 'siedeln'].includes(st.tool);
  if (!whose.hidden) fillWhose();
  if (st.tool === 'provinz') toolHint.hidden = false;
  strength.el.hidden = !['heben', 'senken', 'glaetten'].includes(st.tool);
  stuff.hidden = st.tool !== 'natur'; ore.hidden = st.tool !== 'schatz';
  app.classList.toggle('phone', isPhone);
  const home = slim.matches ? nameRow : nameBox;
  if (title.parentElement !== home) home.append(title);
  nameRow.hidden = !slim.matches;
  const inside = isPhone || app.clientWidth < 820;
  drawer.dock(inside); drawLegend();
  if (!inside) drawer.legend.hidden ||= drawer.el.hidden;
  drawer.fit();
  const w = app.clientWidth, height = app.clientHeight, box = (e: HTMLElement) => e.getBoundingClientRect();
  if (!w || !height) return;
  const field = box(isPhone || drawer.el.hidden ? rail : drawer.el).right, edge = inside || drawer.legend.hidden ? field : box(drawer.legend).right;
  // Bleibt neben der Legende zu wenig Platz, liegt sie über der Karte, statt deren Mitte zu verschieben
  const sideR = st.panel ? w - box(panel.el).left : 0;
  cam.resize(w, height, isPhone
    ? { l: 0, r: 0, t: box(top).bottom, b: height - box(dock).top, cover: st.panel ? Math.min(height * 0.42, box(dock).top - box(panel.el).top) : drawer.el.hidden ? 0 : Math.min(height * 0.42, box(dock).top - box(drawer.el).top) }
    : { l: w - edge - sideR > 460 ? edge : field, r: sideR, t: box(top).bottom, b: height - box(dock).top });
  // Was unten über der Zeitleiste liegt, bleibt zwischen den beiden Seitenleisten
  const left = Math.max(0, edge + 10 - box(bottom).left), free = (st.panel ? box(panel.el).left : w) - edge;
  bottom.style.setProperty('--links', isPhone ? '' : `${left}px`);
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

const painting = () => s.busy === 'nein' && (st.tool === 'land' || st.tool === 'meer' || st.tool === 'heben' || st.tool === 'senken' || st.tool === 'glaetten' || st.tool === 'natur' || ((st.tool === 'reich' || st.tool === 'provinz' || st.tool === 'volk') && !!s.age && !!s.nature) || platePaint());
/** Der Pinsel malt an einer Platte, die schon da ist oder mit dem ersten Strich entsteht */
const platePaint = () => st.tool === 'platten' && (st.draft?.way === 'malen' || (st.paintPlate && st.selected >= 0));
/** Eine neue Platte wartet darauf, eingesetzt zu werden */
const placing = () => st.tool === 'platten' && st.draft?.way === 'setzen' && s.busy === 'nein' ? st.draft : null;

/** Welche Ansicht in welchem Bereich zuletzt offen war */
const lastView: Record<string, Layer> = {};
let paintedKey = '';
/** Die Seiten von Erfindung, Glauben und Volk zeigen auf der Karte, wo es sie gibt, solange sie offen sind. */
const paintedLayer = (): Layer => { const k = st.era === 'voelker' && s.age ? st.page?.kind : undefined; return k === 'kunst' ? 'wissen' : k === 'glaube' && s.age!.faiths[st.page!.id] ? 'glaube' : k === 'volk' && st.layer !== 'rassen' ? 'voelker' : st.layer; };
function setLayer(l: Layer) {
  st.layer = l;
  // Wechselt die Ansicht von anderswo, folgt die Leiste. Bereiche ohne eigene Ansichten lassen jede zu.
  if (areaOf(st.area).views.length && !areaOf(st.area).views.includes(l)) { st.area = areaWithView(st.era, l)?.id ?? st.area; if (st.tool !== 'ansehen') st.tool = 'ansehen'; }
  if (areaOf(st.area).views.includes(l)) lastView[st.area] = l;
  s.followNature = l !== 'gelaende' && l !== 'landschaft';
  storyDirty = true; legendKey = '';
  drawLegend();
  layout();
}
/** Bereich öffnen. Er zeigt nur, gemalt wird erst mit einem eingeschalteten Werkzeug. */
function openArea(id: string) {
  const a = areaOf(id);
  // Was zum vorigen Bereich aufgeschlagen war, geht mit ihm. Auf dem Handy liegt es sonst vor dem Feld.
  if (phone.matches || id !== st.area) { st.over = false; st.page = null; st.place = null; trail.length = 0; }
  st.area = id; st.open = true;
  setLayer(lastView[id] ?? a.views[0] ?? a.base!);
  setTool(a.rest ?? 'ansehen');
}
/** Zurück zur Ansicht, mit der jede Welt beginnt: Landschaft bei der Erde, Reiche bei den Völkern */
function goHome() {
  const id = HOME[st.era];
  delete lastView[id];
  st.mark = null;
  openArea(id);
}
/** Noch einmal auf denselben Bereich getippt, schließt ihn. */
function pickArea(id: string) { if (id === st.area && st.open && !(phone.matches && st.panel)) { st.open = false; setTool('ansehen'); } else openArea(id); }
function setStyle(i: number) { view.style = storyMap.style = i; look.value = String(i); skies.hidden = STYLES[i].key !== 'satellit'; drawn.hidden = i > 0 && !STYLES[i].drawn && cam.mode !== 'relief'; view.glyphs = storyMap.models = drawnOn.checked; redraw(); }
function setMode(m: Mode) { glide = null; cam.setMode(m); setting('ansicht', m); swivel.hidden = m !== 'relief'; drawn.hidden = view.style > 0 && !STYLES[view.style].drawn && m !== 'relief'; refresh(); }
let otherKm = 160;
function setTool(t: Tool) {
  if (stroke) { stroke = null; s.endStory(); s.endEdit(); }
  const was = st.tool, home = t === 'ansehen' ? undefined : areaWithTool(st.era, t);
  st.tool = t;
  // Provinzen sind viel kleiner als Reiche und merken sich deshalb eine eigene Pinselgröße
  if ((was === 'provinz') !== (t === 'provinz')) { [st.km, otherKm] = [otherKm, st.km]; size.set(vOf(st.km)); }
  if (home) { if (home.id !== st.area) { st.area = home.id; setLayer(lastView[home.id] ?? home.views[0] ?? home.base!); } st.open = true; }
  if (t !== 'reise' && st.page?.kind !== 'reise' && !trail.some((x) => x.page.kind === 'reise')) st.trip = null;
  st.paintPlate = false; st.draft = null; st.moving = -1; st.pinning = null;
  if (t === 'reich') { if (st.page?.kind === 'reich') st.realm = st.page.id; setLayer('reiche'); }
  if (t === 'provinz') { st.prov = st.page?.kind === 'provinz' ? st.page.id : UNDER; setLayer('provinzen'); }
  if (t === 'volk' || t === 'siedeln') setLayer('voelker');
  if (t === 'reise') { st.trip = null; if (st.page?.kind === 'reise') st.page = null; }
  if (t === 'platten') { st.page = null; trail.length = 0; }
  else if (was === 'platten') st.selected = -1;
  if (phone.matches && t !== 'ansehen') { st.over = false; st.page = null; st.place = null; trail.length = 0; }
  if ((t === 'volk' || t === 'stadt') && s.age && !s.age.cultures.length) { note.classList.remove('on'); newFolk(); }
  settle();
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
function showPlace(x: number, y: number) { showDir(cam.toDir(x, y)); }
function showDir(d: Vec3 | null) {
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

/** Eine andere Welt beginnt in der Standardansicht, egal was vorher zu sehen war */
function startView() { const wide = st.open; for (const k of Object.keys(lastView)) delete lastView[k]; goHome(); st.open = wide && !phone.matches; layout(); }
function newWorld() {
  const w = s.world;
  newWorldDialog(w ? { ...defaults(small), cells: w.cells, params: { ...w.params } } : defaults(small), (n) => {
    st.place = null; st.selected = -1;
    turnToLand = true;
    wanted = 0; switchTo = null;
    setEra('erde');
    startView();
    st.trip = null;
    s.create(n.name, n.seed, n.cells, n.params, n.self, n.template, n.begin);
    cam.reset();
    layout();
    if (n.params.layout === 'leer') { fresh = true; turnToLand = false; }
  });
}
/** Auf einer leeren Welt liegt nach dem Entstehen gleich der Pinsel für Land bereit. */
let fresh = false;
function newFolk() {
  folkDialog(s, (id) => { st.folk = id; if (st.tool === 'siedeln') { st.settler = id; layout(); say(`Tippe jetzt dorthin, wo die ${s.age!.cultures[id].name} leben sollen.`, 8000); return; } if (st.tool !== 'stadt') setTool('volk'); else layout(); say(st.tool === 'stadt' ? 'Tippe jetzt auf Land, um die erste Stadt zu gründen.' : `Male jetzt, wo die ${s.age!.cultures[id].name} leben.`, 8000); }, say);
}
/** Im Handbetrieb: genau ein Schritt. Wer schneller tippt, als gerechnet wird, bekommt trotzdem jeden Schritt. */
let wanted = 0;
/** Handbetrieb an oder aus, gewählt, während noch ein Schritt lief */
let switchTo: boolean | null = null;
function stepOn() {
  if (playing() && s.busy === 'nein') { nextYear(); return; }
  if (s.busy !== 'nein') { wanted = Math.min(wanted + 1, 20); return; }
  if (st.era === 'voelker') s.tellYears(s.speeds.stride);
  else { if (s.age) say('Die Erde bewegt sich, damit endet die Geschichte der Völker. Rückgängig holt sie zurück.', 9000); s.leap(); }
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
    trail.length = 0; st.trip = null; setTool('ansehen'); setLayer('reiche');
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
  searchDialog(s, (r) => { if (r.kind !== 'notiz' && r.kind !== 'natur') setEra('voelker'); visit(r); }, (y) => { setEra('voelker'); s.seekYear(y); refresh(); });
}
function openTowns() { if (!s.age) { say('Städte gibt es erst, wenn Völker die Welt besiedeln.'); return; } setEra('voelker'); townsDialog(s, visit); }
function openBranches() {
  if (!s.age) { say('Erschaffe zuerst Völker. Danach kannst du ihre Geschichte ein zweites Mal erzählen.'); return; }
  if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; }
  setEra('voelker');
  branchDialog(s, say, () => { trail.length = 0; st.page = null; st.trip = null; }, openPage);
}
/** Buch und Film brauchen eine Geschichte, die gerade stillsteht. */
function toldStory(): boolean {
  if (!s.age || s.story!.frames.length < 2) { say('Dafür braucht es eine Geschichte. Erschaffe Völker und lass ein paar Jahrhunderte vergehen.', 7000); return false; }
  if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return false; }
  return true;
}
function openKin() { if (!s.age?.cultures.length) { say('Noch gibt es hier keine Völker. Erschaffe zuerst welche.'); return; } setEra('voelker'); kinDialog(s, visit); }
function openBook() { if (toldStory()) void bookView(s, small, tell).catch(tell); }
function openPoster() { if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; } posterDialog(s, cam, st.layer, small, st.era === 'voelker', view.style, tell); }
function showTides() { const a = areaWithView(st.era, 'gezeiten')!.id; if (st.area !== a || !st.open) openArea(a); setLayer('gezeiten'); }
function openMoons() { if (s.busy !== 'nein') { say('Halte zuerst die Zeit an.'); return; } moonsDialog(s, say, st.layer === 'gezeiten' ? undefined : showTides); }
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
/** Das Land ist leer, gleich werden die Völker von Hand angesiedelt. */
let settling = false;
function openPeoples() {
  if (s.busy !== 'nein' || !s.nature) return;
  peoplesDialog(s, (o) => { st.page = null; st.over = false; setLayer('reiche'); settle(); settling = !o.cultures; s.tellStory(o, settling ? 1 : undefined); });
}
function playOrStop() {
  note.classList.remove('on');
  if ((s.world?.self || playing()) && (s.busy === 'nein' || s.single) && (st.era === 'erde' || s.age)) { stepOn(); return; }
  if (s.busy !== 'nein') { s.stop(); return; }
  if (st.era === 'voelker') { if (s.age && !s.age.cultures.length) { setTool('siedeln'); say('Setze zuerst mindestens ein Volk auf die Karte.'); } else if (s.age) s.tellStory(); else openPeoples(); return; }
  if (s.age) say('Die Erde bewegt sich, damit endet die Geschichte der Völker. Rückgängig holt sie zurück.', 9000);
  s.run();
}
function setEra(e: Era) {
  if (e === st.era) return;
  // Wartende Schritte galten dem anderen Zeitalter
  wanted = 0;
  note.classList.remove('on');
  st.era = e; st.place = null; st.page = null; st.moving = -1; trail.length = 0;
  st.area = HOME[e];
  // Ohne Völker steht dort die Einladung, welche zu erschaffen
  st.over = e === 'voelker' && !s.age;
  setLayer(lastView[HOME[e]] ?? areaOf(HOME[e]).views[0]);
  setTool('ansehen');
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
    startView();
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
/** Setzt das gewählte Volk an diese Stelle, oder ein neues der gewählten Rasse. */
function settleAt(d: Vec3) {
  const G = s.ground, A = s.age, cell = s.sphere.locate(...d);
  if (!A) return;
  if (!G) { say('Einen Moment, das Land wird noch berechnet.'); return; }
  if (G.wet[cell]) { say('Völker siedeln an Land.'); return; }
  const fresh = st.settler < 0;
  if (fresh && A.cultures.length >= MAX_FOLK) { say(`Mehr als ${MAX_FOLK} Völker passen nicht in eine Welt.`); return; }
  let id = st.settler;
  s.editStory((B, g) => { if (fresh) id = addFolk(B, -10 - st.settler).id; return settleFolk(B, g, cell, id); });
  st.folk = id;
  const k = s.age!.cultures[id];
  say(fresh ? `Hier leben jetzt die ${k.name} (${A.races[k.race].name}).${A.year === 1 ? ' Setze weitere Völker oder lass die Geschichte beginnen.' : ''}` : `Die ${k.name} siedeln jetzt auch hier.`, 6000);
}
/** Provinz, die der laufende Strich malt, sonst -1. `strokeHits` zählt getroffenes Land. */
let strokeProv = -1, strokeHits = 0, strokeNew = false;
/** Entscheidet beim Ansetzen, welche Provinz gemalt wird. false: Hier geht es nicht. */
function beginProvince(d: Vec3): boolean {
  const A = s.age!, cell = s.sphere.locate(...d);
  fillWhose();
  strokeHits = 0; strokeNew = st.prov === FRESH; strokeProv = st.prov;
  if (st.prov !== FRESH && st.prov !== UNDER) return true;
  strokeProv = -1;
  if (s.world.f.height[cell] <= s.world.sea) return false;
  if (A.owner[cell] === NO_REALM) { say('Provinzen liegen in einem Reich. Hier herrscht noch niemand.'); return false; }
  if (st.prov === UNDER) { strokeProv = countyOf(A, cell); if (strokeProv < 0) say('Hier ist noch keine Provinz. Wähle „Neue Provinz“.'); return strokeProv >= 0; }
  s.editStory((B) => { strokeProv = openProvince(B, cell)?.id ?? -1; }, true);
  return strokeProv >= 0;
}
/** Ende des Strichs: Eine neue Provinz bekommt ihren Hauptort. */
function endProvince() {
  const id = strokeProv;
  if (strokeHits && id >= 0 && id !== NO_PROV) s.editStory((A, G) => { const T = new Teller(A); closeProvince(A, G, T, id); return T.log; }, true);
  if (!strokeHits) { s.cancelStory(); const p = s.age?.provinces?.[id]; if (p) say(`${p.name} kann nur innerhalb des eigenen Reichs wachsen.`); }
  s.endStory();
  const p = s.age?.provinces?.[id];
  if (strokeNew && strokeHits && p) { st.prov = id; say(`Neue Provinz ${p.name}, Hauptort ist ${s.age!.cities[p.seat].name}. Male weiter, um sie zu vergrößern.`, 7000); }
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
/** Ansichten, in denen die Karte die Natur selbst zeigt und ihre Flächen zum Antippen da sind */
const wildAreas = (): Areas => (st.layer === 'landschaft' || st.layer === 'gelaende' ? st.layer : false);
/** Fluss, See, Gebirge oder anderer Ort der Natur unter dem Finger. Flächen zählen nur dort, wo die Karte die Natur selbst zeigt. */
function natureUnder(x: number, y: number, touch: boolean, areas = wildAreas()): Place | null {
  const d = cam.toDir(x, y), L = d && s.nature ? placesOf(s) : null;
  return d && L ? placeUnder(L.places, s.sphere, s.nature!, d, cam.kmPerPx, touch ? 11 : 6, areas, s.cellAt(d)) : null;
}
/** Ansichten, in denen es um die Zeichen selbst geht: Dort gehen sie Städten und Namen vor */
const SIGNED: Layer[] = ['wunder', 'wanderungen', 'stuerme', 'boden'];
/** Schlägt auf, was ein Zeichen auf der Karte bedeutet */
function openSight(q: Sight) {
  const c = s.sphere.locate(...q.at), peak = q.kind === 'vulkan' && placesOf(s)?.places.of(c).find((p) => p.kind === PlaceKind.Vulkan);
  if (peak) { openPage({ kind: 'natur', id: peak.id }); keepVisible(q.at); } else showDir(q.at);
  // Wer eine Herde antippt, will über die Tiere lesen
  if (q.kind === 'tiere') requestAnimationFrame(() => [...document.querySelectorAll('.place h3, .place h4')].find((x) => x.textContent === 'Tiere dieser Gegend' || x.textContent === 'Tierwanderungen')?.scrollIntoView({ block: 'start' }));
}
/** Öffnet den Ort unter dem Finger. Wer in einem offenen Gebiet noch einmal tippt, meint die Stelle selbst. */
function tapNature(x: number, y: number, touch: boolean): boolean {
  const p = natureUnder(x, y, touch), d = cam.toDir(x, y);
  if (!p || !d || (st.page?.kind === 'natur' && st.page.id === p.id && p.kind !== PlaceKind.Fluss)) return false;
  openPage({ kind: 'natur', id: p.id }); naturePage.from = st.pin = d; refresh(); keepVisible(d);
  return true;
}
function tapStory(x: number, y: number, touch: boolean) {
  const A = s.age!, d = cam.toDir(x, y);
  if (!d) return;
  if (st.moving >= 0) { const id = st.moving; st.moving = -1; carry(id, d); return; }
  if (st.tool === 'siedeln' && s.busy === 'nein') { settleAt(d); return; }
  if (st.tool === 'schicksal' && s.busy === 'nein') { strike(s.sphere.locate(...d)); return; }
  const hit = storyMap.hit(x, y, touch ? 20 : 9);
  if (st.tool === 'reise') {
    const pin = overlay.noteAt(x, y, touch ? 10 : 2), note_ = s.world.notes.find((n) => n.id === pin), cell = hit?.kind === 'stadt' ? A.cities[hit.id].cell : s.sphere.locate(...(note_?.at ?? d));
    if (!s.ground) { say('Einen Moment, das Land wird noch berechnet.'); return; }
    if (s.ground.wet[cell]) { say('Eine Reise beginnt und endet an Land.'); return; }
    if (!st.trip || st.trip.to >= 0) startTrip(cell); else if (st.trip.from === cell) say('Tippe auf ein anderes Ziel.'); else endTrip(cell);
    return;
  }
  const sight = st.tool === 'ansehen' ? overlay.sightAt(x, y, touch ? 8 : 2) : null;
  if (sight && (!hit || SIGNED.includes(st.layer))) { openSight(sight); return; }
  const wild = !hit && st.tool === 'ansehen' ? placeMap.hit(x, y, touch ? 6 : 2) : -1;
  if (wild >= 0) { openPage({ kind: 'natur', id: wild }); keepVisible(d); return; }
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
  const way = st.layer === 'handel' && st.tool === 'ansehen' ? storyMap.wayAt(x, y, touch ? 12 : 6) : -1;
  if (way >= 0) { openPage({ kind: 'weg', id: way }); keepVisible(d); return; }
  if (st.tool === 'ansehen' && tapNature(x, y, touch)) return;
  const here = s.cellAt(d), r = A.owner[here];
  const prov = st.layer === 'provinzen' ? countyOf(A, here) : -1;
  if (prov >= 0) { openPage({ kind: 'provinz', id: prov }); keepVisible(d); return; }
  const folk = A.folk[here], lord = r === NO_REALM || st.layer !== 'haeuser' ? undefined : rulerOf(A, A.realms[r]);
  if (st.layer === 'glaube' && folk !== NO_FOLK) { const town = A.cities[A.home[here]]; openPage({ kind: 'glaube', id: (town ?? A.cultures[folk]).faith }); keepVisible(d); return; }
  if ((st.layer === 'voelker' || st.layer === 'wissen') && folk !== NO_FOLK) { openPage({ kind: 'volk', id: folk }); keepVisible(d); return; }
  if (lord) { openPage({ kind: 'haus', id: lord.house }); keepVisible(d); return; }
  if (r !== NO_REALM && isStory(st.layer)) { openPage({ kind: 'reich', id: r }); keepVisible(d); return; }
  showPlace(x, y);
}

function paintAt(x: number, y: number, p: number) {
  const d = cam.toDir(x, y);
  if (!d) return;
  if (st.tool === 'reich') { if (st.realm !== NO_REALM && st.realm !== FRESH && !(s.age?.realms[st.realm] && alive(s.age.realms[st.realm]))) fillWhose(); s.editStory((A, G) => paintRealm(A, G, d, st.km, st.realm), true); return; }
  if (st.tool === 'provinz') { s.editStory((A, G) => { strokeHits += paintProvince(A, G, d, st.km, strokeProv); }, true); return; }
  if (st.tool === 'volk') { if (st.folk !== NO_FOLK && !s.age?.cultures[st.folk]) fillWhose(); s.editStory((A, G) => paintFolk(A, G, d, st.km, st.folk), true); return; }
  s.beginEdit();
  if (st.tool === 'natur') { s.dab('biome', d, st.km, 1, st.stuff); return; }
  if (st.tool === 'land' || st.tool === 'meer') { s.dab(st.tool, d, st.km, 1, 0); return; }
  const brush: Brush = st.tool === 'platten' ? 'platte' : (st.tool as Brush);
  s.dab(brush, d, st.km, brush === 'glaetten' ? 0.07 * st.strength * p : 28 * st.strength * p, st.selected);
}
/** Ein Bodenschatz ist ein einzelner Punkt, ein Pinsel wäre dafür zu grob. */
function placeOre(d: Vec3) {
  if (s.world.f.height[s.sphere.locate(...d)] <= s.world.sea) { say('Bodenschätze brauchen festes Land.'); return; }
  s.beginEdit(); s.dab('ore', d, 0, 1, st.ore); s.endEdit();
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
    if (st.tool === 'provinz' && !beginProvince(cam.toDir(x, y)!)) return false;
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
    if (cancelled) { s.cancelStory(); s.cancelEdit(); if (st.tool === 'reich' && !s.age?.realms[st.realm] && st.realm !== NO_REALM) st.realm = FRESH; } else { if (st.tool === 'provinz' && strokeProv >= 0) endProvince(); s.endStory(); s.endEdit(); if (platePaint()) settle(); }
    strokeProv = -1;
    if (!whose.hidden) fillWhose();
  },
  pan(dx, dy) { land(); turnToLand = false; glide = null; cam.panBy(dx, dy); redraw(); },
  zoom(x, y, f) { land(); turnToLand = false; glide = null; cam.zoomAt(x, y, f); redraw(); },
  busy: () => !menu.hidden,
  twice(x, y) {
    if (st.tool !== 'ansehen' || st.pinning !== null || st.moving >= 0) return false;
    // Nach dem ersten Tippen kann das Blatt die Karte verschoben haben, gemeint ist der Ort von vorhin
    const d = tapped ?? cam.toDir(x, y);
    if (d) { turnToLand = false; fly(d, cam.scale * 2.2); }
    return true;
  },
  tap(x, y, touch) {
    if (flight) { land(); return; }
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
    if (!(st.era === 'voelker' && s.age) && st.tool === 'ansehen') { const q = overlay.sightAt(x, y, touch ? 8 : 2); if (q) { openSight(q); return; } const id = placeMap.hit(x, y, touch ? 6 : 2); if (id >= 0) { openPage({ kind: 'natur', id }); if (tapped) keepVisible(tapped); return; } }
    if (st.era === 'voelker' && s.age) { tapStory(x, y, touch); return; }
    if (st.tool === 'schatz' && tapped && s.busy === 'nein') { placeOre(tapped); return; }
    if (st.tool !== 'platten') {
      if (st.tool !== 'ansehen' || !tapNature(x, y, touch)) showPlace(x, y);
      return;
    }
    const d = cam.toDir(x, y);
    const plate = placing();
    if (d && plate) { dropPlate(d, plate); return; }
    if (d && s.world && !st.draft) selectPlate(s.world.f.plate[s.cellAt(d)]);
  },
  info(x, y) { const q = overlay.sightAt(x, y, 8); if (q) openSight(q); else showPlace(x, y); },
  hover(x, y, on) {
    st.hover = on ? { x, y } : null;
    const sight = on && st.tool === 'ansehen' ? overlay.sightAt(x, y, 2) : null;
    if (over.title !== (sight?.name ?? '')) over.title = sight?.name ?? '';
    over.style.cursor = sight || on && st.era === 'voelker' && s.age && st.tool === 'ansehen' && (storyMap.hit(x, y, 9) || (st.layer === 'handel' && storyMap.wayAt(x, y, 6) >= 0)) || on && st.tool === 'ansehen' && (overlay.noteAt(x, y, 2) >= 0 || placeMap.hit(x, y, 2) >= 0 || !!natureUnder(x, y, false, false)) ? 'pointer' : '';
    if (painting() || placing() || st.tool === 'schicksal') redraw();
    if (st.tool === 'schicksal') showOmen();
  },
  undo() { if (s.canUndo) { s.undo(); say('Rückgängig gemacht.', 1600); } },
  redo() { if (s.canRedo) { s.redo(); say('Wiederhergestellt.', 1600); } },
});
input.wheel = (setting('rad') as WheelMode) ?? 'auto';
town.wheel(input.wheel);

window.addEventListener('keydown', (e) => {
  const at = e.target as HTMLElement;
  if (at.closest('dialog') || town.isOpen) return;
  if (at.matches('input[type=text], input[type=search], textarea')) return;
  // Mitten im Strich oder beim Ziehen einer Stadt gelten keine Tasten
  if (stroke || dragging || carried >= 0) return;
  if (e.key === 'Escape') { if (flight) land(); else if (!menu.hidden) { toggleMenu(false); menuBtn.focus(); } else if (st.pinning !== null) { st.pinning = null; note.classList.remove('on'); } else if (st.moving >= 0) { st.moving = -1; note.classList.remove('on'); } else if (st.draft) { st.draft = null; settle(); } else if (st.place) { st.place = null; settle(); } else if (st.page) openPage(null); else if (toolInfo(st.tool)) setTool('ansehen'); else if (st.over) openPage(null); else if (st.open) pickArea(st.area); return; }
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
  const K = e.key.toUpperCase(), at_ = AREAS.findIndex((a) => a.era === st.era && a.key === K);
  if (at_ >= 0) { if (!areaButtons[at_].disabled) pickArea(AREAS[at_].id); return; }
  const tool = AREAS.filter((a) => a.era === st.era).flatMap((a) => a.tools).find((t) => toolInfo(t)?.key === K);
  if (tool) { if (s.busy === 'nein' && (st.era === 'erde' || (s.age && s.nature))) setTool(st.tool === tool ? 'ansehen' : tool); return; }
  switch (e.key.length === 1 ? e.key.toLowerCase() : e.key) {
    case 'z': setEra(st.era === 'erde' ? 'voelker' : 'erde'); break;
    case 'c': if (ROLEPLAY) openRole(); break;
    case 'm': if (ROLEPLAY) openDesk(); break;
    case 'v': setTool('ansehen'); break;
    case 'e': pickArea(st.area); break;
    case 'o': if (st.era === 'voelker' && s.age?.realms.some(alive)) say(mixer.flip(st.layer), 2500); break;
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
document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target as Node) && !menuBtn.contains(e.target as Node)) toggleMenu(false); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer?.files[0]; if (f) void openFile(f); });
new ResizeObserver(layout).observe(app);
phone.addEventListener('change', settle);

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
    if (fresh) { fresh = false; setTool('land'); say('Male jetzt Land auf den Ozean. Links wechselst du das Werkzeug und änderst die Pinselgröße.', 10000); }
    if (settling && s.age) { settling = false; setTool('siedeln'); say('Das Land ist leer. Wähle links ein Volk und tippe dorthin, wo es leben soll.', 10000); }
    if (switchTo !== null) { const on = switchTo; switchTo = null; byHand(on); }
    if (wanted > 0) { wanted--; queueMicrotask(stepOn); }
  }
};
s.onError = (m) => { wanted = 0; switchTo = null; fresh = false; settling = false; turnToLand = false; say(m, 8000); };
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
  setTimeout(() => view.warm(), 4000);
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
if (import.meta.env.DEV) Object.assign(window, { wb: { s, cam, st, town, overlay, get view() { return view; }, setLayer, overlayTip: () => overlay.tip({ plates: true, selected: st.selected, marker: null, brush: null }) } });
