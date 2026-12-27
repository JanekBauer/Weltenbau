import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya/latin-500-italic.css';
import '@fontsource/alegreya/latin-700-italic.css';
import './style.css';
import { Session } from './app/session';
import { download, downloadWorld, fileName, loadSaved, readWorld, save, setting } from './app/storage';
import type { Brush } from './core/edit';
import { landSide, withVelocity } from './core/tectonics';
import { clamp, toLonLat, type Vec3 } from './core/vec';
import type { GeoEvent } from './core/world';
import { chartDialog } from './ui/charts';
import { choice, defaults, helpDialog, newWorldDialog, slider } from './ui/dialogs';
import { age, h, icon, nf, setIcon, type Icon } from './ui/dom';
import { BIOME_NAMES, ORE_NAMES } from './core/land';
import { LAYERS, layerNumber, legend, type Layer } from './ui/layers';
import { Input, type WheelMode } from './ui/input';
import { Overlay } from './ui/overlay';
import { Panel } from './ui/panel';
import { Camera, fromHeading, type Mode } from './view/camera';
import { WorldRenderer } from './view/renderer';

type Tool = 'ansehen' | 'heben' | 'senken' | 'glaetten' | 'natur' | 'platten';
const TOOLS: [Tool, Icon, string, string][] = [
  ['ansehen', 'ansehen', 'Ansehen', 'V'], ['heben', 'heben', 'Heben', 'H'], ['senken', 'senken', 'Senken', 'S'], ['glaetten', 'glaetten', 'Glätten', 'G'], ['natur', 'natur', 'Natur', 'N'], ['platten', 'platten', 'Platten', 'P'],
];
const app = document.getElementById('app')!;
const small = Math.min(screen.width, screen.height) < 700;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 760px) and (orientation: portrait), (max-width: 600px)');

const s = new Session(), cam = new Camera();
const st = {
  tool: 'ansehen' as Tool, layer: 'landschaft' as Layer, km: 450, strength: 4, paintPlate: false, selected: -1, stuff: 'b2',
  anchor: null as Vec3 | null, place: null as Vec3 | null, panel: !phone.matches,
  hover: null as { x: number; y: number } | null,
};

/* ---------- Aufbau der Oberfläche ---------- */

const map = h('canvas', { class: 'map', 'aria-hidden': 'true' }), over = h('canvas', { class: 'over', tabindex: 0, role: 'application', 'aria-label': 'Karte der Welt. Pfeiltasten schieben, Plus und Minus zoomen, Leertaste zeigt den Ort in der Bildmitte.' });
const overlay = new Overlay(over, cam, s);
let view: WorldRenderer;

const iconButton = (name: Icon, label: string, on: () => void) => h('button', { type: 'button', class: 'icon', 'aria-label': label, title: label, onclick: on }, icon(name));
const undo = iconButton('zurueck', 'Rückgängig', () => s.undo()), redo = iconButton('vor', 'Wiederherstellen', () => s.redo());
const panelBtn = iconButton('welt', 'Angaben zur Welt', () => { st.panel = !st.panel; layout(); });

const title = h('input', { class: 'title', type: 'text', maxlength: 40, 'aria-label': 'Name der Welt', autocomplete: 'off', spellcheck: 'false' });
title.addEventListener('change', () => { s.rename(title.value.trim()); refresh(); });
title.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === 'Escape') { if (e.key === 'Escape') title.value = s.world.name; title.blur(); } });

const MODES: [Mode, string][] = [['karte', 'Karte'], ['globus', 'Globus'], ['relief', 'Relief']];
const modes = MODES.map(([m, text]) => h('button', { type: 'button', 'aria-pressed': 'false', title: text, onclick: () => setMode(m) }, icon(m), h('span', {}, text)));
const turn = (yaw: number, tilt: number) => { cam.yaw += yaw; cam.tilt += tilt; cam.limit(); redraw(); };
const swivel = h('div', { class: 'swivel', role: 'group', 'aria-label': 'Blickwinkel', hidden: true },
  iconButton('linksrum', 'Nach links drehen (Q)', () => turn(-0.26, 0)), iconButton('rechtsrum', 'Nach rechts drehen (W)', () => turn(0.26, 0)),
  iconButton('steiler', 'Mehr von oben (Bild auf)', () => turn(0, -0.12)), iconButton('flacher', 'Flacher über das Land (Bild ab)', () => turn(0, 0.12)));

const wheel = choice<WheelMode>('Mausrad oder Touchpad', [['auto', 'Automatisch'], ['maus', 'Mausrad'], ['touchpad', 'Touchpad']], (setting('rad') as WheelMode) ?? 'auto', (v) => { input.wheel = v; setting('rad', v); });
const item = (text: string, on: () => void) => h('button', { type: 'button', onclick: () => { toggleMenu(false); on(); } }, text);
const menu = h('div', { class: 'menu', id: 'menu', hidden: true },
  item('Neue Welt', newWorld), item('Welt als Datei sichern', saveFile), item('Weltdatei öffnen', () => picker.click()), item('Diagramme', openCharts), item('Bild sichern', saveImage), item('Bedienung', helpDialog),
  wheel.el, h('p', { class: 'hint' }, 'Falls Zoomen und Schieben vertauscht sind, stell hier dein Gerät ein.'));
const menuBtn = h('button', { type: 'button', class: 'icon', 'aria-label': 'Menü', 'aria-expanded': 'false', 'aria-controls': 'menu', onclick: () => toggleMenu(!!menu.hidden) }, icon('menue'));
const picker = h('input', { type: 'file', hidden: true, 'aria-label': 'Weltdatei' });
picker.addEventListener('change', () => { const f = picker.files?.[0]; picker.value = ''; if (f) void openFile(f); });

const toolButtons = TOOLS.map(([t, ic, text, key]) => h('button', { type: 'button', 'aria-pressed': 'false', title: `${text} (${key})`, onclick: () => setTool(t) }, icon(ic), h('span', {}, text)));
const layerItems = LAYERS.map(([k, text]) => h('button', { type: 'button', role: 'menuitemradio', 'aria-checked': 'false', onclick: () => { setLayer(k); toggleLayers(false); layerBtn.focus(); } }, text));
const layerMenu = h('div', { class: 'menu layers', role: 'menu', id: 'ebenen', 'aria-label': 'Karte zeigt', hidden: true }, ...layerItems);
const layerBtn = h('button', { type: 'button', class: 'layer', 'aria-expanded': 'false', 'aria-controls': 'ebenen', title: 'Ebenen (E)', onclick: () => toggleLayers(!!layerMenu.hidden) }, icon('ebenen'), h('span', {}, 'Ebenen'));
const rail = h('nav', { class: 'tools', 'aria-label': 'Werkzeuge' }, ...toolButtons, layerBtn);
const legendBox = h('div', { class: 'legendbox', hidden: true });

const kmOf = (v: number) => Math.round((80 * 40 ** (v / 100)) / 10) * 10, vOf = (km: number) => (Math.log(km / 80) / Math.log(40)) * 100;
const size = slider('Pinselgröße', { min: 0, max: 100, value: vOf(st.km), text: (v) => `${nf.format(kmOf(v) * 2)} km`, input: (v) => { st.km = kmOf(v); showBrush(); } });
const strength = slider('Stärke', { min: 1, max: 10, value: st.strength, text: String, input: (v) => { st.strength = v; } });
const option = (kind: string) => (n: string, i: number) => h('option', { value: kind + i }, n);
const stuff = h('select', { 'aria-label': 'Was gemalt wird', onchange: () => { st.stuff = stuff.value; setLayer(st.stuff[0] === 'o' ? 'boden' : 'landschaft'); } },
  h('optgroup', { label: 'Landschaft' }, ...BIOME_NAMES.map(option('b')).filter((_, i) => i !== 1)), h('optgroup', { label: 'Bodenschatz' }, ...ORE_NAMES.map(option('o'))));
stuff.value = st.stuff;
const brushBar = h('div', { class: 'brush', role: 'group', 'aria-label': 'Pinsel' }, stuff, size.el, strength.el);

const play = h('button', { type: 'button', class: 'play', onclick: () => (s.busy === 'nein' ? s.run() : s.stop()) }, icon('start'), h('span', {}, 'Weiterlaufen'));
const clock = h('output', { class: 'clock' }), ticks = h('div', { class: 'ticks', 'aria-hidden': 'true' });
const time = h('input', { type: 'range', min: 0, max: 1, step: 5, value: 0, 'aria-label': 'Zeitleiste' });
time.addEventListener('input', () => { s.seek(+time.value); });
time.addEventListener('change', () => refresh());
const dock = h('div', { class: 'dock', role: 'group', 'aria-label': 'Zeit' }, play, clock, h('div', { class: 'track' }, ticks, time));

const panel = new Panel(s, {
  closePlace: () => { st.place = null; if (phone.matches && st.tool !== 'platten') st.panel = false; layout(); },
  showPlate: (id) => { const at = st.place; st.place = null; setTool('platten'); selectPlate(id, at); },
  setMotion: (deg, speed) => steer(deg, speed),
  commit: () => s.endEdit(),
  paintPlate: (on) => { st.paintPlate = on; if (on && phone.matches) st.panel = false; layout(); },
  sea: (m) => { s.beginEdit(); s.setSea(m); refresh(); },
  climate: (c) => { s.beginEdit(); s.setClimate(c); refresh(); },
  goTo,
  charts: openCharts,
});
const note = h('div', { class: 'note', role: 'status' });
let noteTimer = 0;
function say(text: string, ms = 5000) {
  note.textContent = text;
  note.classList.add('on');
  clearTimeout(noteTimer);
  noteTimer = window.setTimeout(() => note.classList.remove('on'), ms);
}

const top = h('header', { class: 'top' }, h('div', { class: 'name' }, menuBtn, title), h('div', { class: 'modes', role: 'group', 'aria-label': 'Ansicht' }, ...modes), h('div', { class: 'right' }, undo, redo, panelBtn));
const bottom = h('div', { class: 'bottom' }, swivel, legendBox, brushBar, dock);
app.append(map, over, top, menu, layerMenu, rail, bottom, panel.el, note, picker);

/* ---------- Zeichnen: nur, wenn sich etwas geändert hat ---------- */

let viewDirty = true, fieldsDirty = false, frame = 0, lastFrame = 0, slow = 0, idle = 0;
const target = { plates: 0, detail: 1, layer: 0 };
/** Eine frisch entstandene Welt dreht am Ende ihre Landseite nach vorn, außer man hat sie schon selbst gedreht. */
let turnToLand = false, glide: [number, number] | null = null;
function redraw() { viewDirty = true; if (!frame) frame = requestAnimationFrame(tick); }
function tick(now: number) {
  frame = 0;
  const gap = now - lastFrame;
  lastFrame = now;
  if (!view || !s.world) return;
  // Ruckelt es beim Bewegen, wird kurz gröber gezeichnet und danach wieder scharf.
  if (gap < 400) {
    slow = slow * 0.7 + gap * 0.3;
    if (slow > 45) view.quality = Math.max(0.35, view.quality * 0.8);
  } else slow = 16;
  clearTimeout(idle);
  if (view.quality < 1) idle = window.setTimeout(() => { view.quality = 1; lastFrame = 0; redraw(); }, 220);
  if (stroke) paintFrame(now);
  if (fieldsDirty) { view.setSphere(s.sphere); view.upload(s.world, s.nature, s.busy === 'nein'); fieldsDirty = false; }
  const step = calm.matches ? 1 : Math.min(gap, 50) / 350;
  let moving = !!stroke;
  if (glide) {
    const k = calm.matches ? 1 : 1 - Math.exp(-Math.min(gap, 50) / 180), dx = Math.atan2(Math.sin(glide[0] - cam.lon), Math.cos(glide[0] - cam.lon)), dy = glide[1] - cam.lat;
    cam.lon += dx * k; cam.lat += dy * k; cam.limit();
    if (Math.abs(dx) + Math.abs(dy) < 0.004 || cam.mode !== 'globus') glide = null; else moving = true;
  }
  // Ebenenwechsel: erst ausblenden, dann die neue Ebene einblenden
  // Landschaft folgt den Platten nicht schnell genug, solange sie wandern, zeigt die Karte deshalb das Gelände
  const layer = layerNumber(st.layer === 'landschaft' && (s.busy !== 'nein' || !s.nature) ? 'gelaende' : st.layer);
  if (view.layer !== layer && (view.layerMix <= 0 || layer > 0)) view.layer = layer || view.layer;
  target.layer = layer ? 1 : 0;
  for (const [key, goal] of [['layerMix', target.layer], ['plateMix', target.plates], ['detail', target.detail]] as const) {
    const d = goal - view[key];
    if (Math.abs(d) <= step || (key === 'detail' && goal === 0)) view[key] = goal;
    else { view[key] += Math.sign(d) * step; moving = true; }
  }
  view.selected = st.tool === 'platten' ? st.selected : -1;
  viewDirty = false;
  view.draw();
  overlay.draw({ plates: st.tool === 'platten', selected: st.selected, anchor: st.anchor, marker: st.place, wind: st.layer === 'regen', ores: st.layer === 'boden', brush: brushRing() });
  if (moving || viewDirty) redraw();
}

function brushRing() {
  if (!painting()) return null;
  const at = stroke ?? st.hover ?? (ringUntil > performance.now() ? { x: cam.cx, y: cam.cy } : null);
  return at && { x: at.x, y: at.y, km: st.km, value: '' };
}
let ringUntil = 0;
function showBrush() { ringUntil = performance.now() + 900; redraw(); setTimeout(redraw, 950); }

/* ---------- Anzeigen ---------- */

function refresh() {
  if (!s.world) return;
  if (st.selected >= 0 && !s.world.plates.some((p) => p.id === st.selected && p.alive)) st.selected = -1;
  if (st.selected >= 0 && (!st.anchor || s.world.f.plate[s.sphere.locate(...st.anchor)] !== st.selected)) st.anchor = overlay.centerOf(st.selected);
  const w = s.world, free = s.busy === 'nein';
  if (document.activeElement !== title) title.value = w.name;
  document.title = `${w.name} – Weltenbau`;
  undo.disabled = !s.canUndo; redo.disabled = !s.canRedo;
  setIcon(play, free ? 'start' : 'pause');
  const label = free ? 'Zeit laufen lassen' : 'Anhalten';
  play.lastChild!.textContent = label; play.setAttribute('aria-label', label);
  play.classList.toggle('running', !free);
  clock.textContent = s.busy === 'entsteht' ? `Die Welt entsteht, ${age(w.t)}` : age(w.t);
  const from = s.frames[0]?.t ?? 0, to = Math.max(s.end, from + 5);
  time.min = String(from); time.max = String(to); time.value = String(w.t);
  time.disabled = !free || s.frames.length < 2;
  time.setAttribute('aria-valuetext', age(w.t));
  time.style.setProperty('--at', `${((w.t - from) / (to - from)) * 100}%`);
  ticks.replaceChildren(...s.events.filter((e) => e.t >= from).map((e) => h('i', { class: e.kind, style: `left:${((e.t - from) / (to - from)) * 100}%` })));
  for (const [i, [t]] of TOOLS.entries()) {
    toolButtons[i].setAttribute('aria-pressed', String(t === st.tool));
    toolButtons[i].disabled = !free && t !== 'ansehen' && t !== 'platten';
  }
  for (const [i, [m]] of MODES.entries()) modes[i].setAttribute('aria-pressed', String(cam.mode === m));
  panelBtn.setAttribute('aria-pressed', String(st.panel));
  if (st.panel) panel.update({ place: st.place, plateTool: st.tool === 'platten', selected: st.selected, anchor: st.anchor, painting: st.paintPlate });
  target.plates = st.tool === 'platten' ? 1 : 0;
  target.detail = free ? 1 : 0;
  redraw();
}

function layout() {
  const isPhone = phone.matches;
  panel.el.hidden = !st.panel;
  brushBar.hidden = !painting();
  layerBtn.classList.toggle('on', st.layer !== 'landschaft');
  LAYERS.forEach(([k], i) => layerItems[i].setAttribute('aria-checked', String(k === st.layer)));
  strength.el.hidden = st.tool === 'platten' || st.tool === 'natur';
  stuff.hidden = st.tool !== 'natur';
  app.classList.toggle('phone', isPhone);
  const w = app.clientWidth, height = app.clientHeight, box = (e: HTMLElement) => e.getBoundingClientRect();
  if (!w || !height) return;
  cam.resize(w, height, isPhone
    ? { l: 0, r: 0, t: box(top).bottom, b: height - box(dock).top, cover: st.panel ? box(dock).top - box(panel.el).top : 0 }
    : { l: box(rail).right, r: st.panel ? w - box(panel.el).left : 0, t: box(top).bottom, b: height - box(dock).top });
  if (!brushBar.hidden) brushBar.style.marginLeft = isPhone ? '' : `${Math.max(0, cam.cx - box(bottom).left - box(brushBar).width / 2)}px`;
  note.style.left = `${cam.cx}px`;
  note.style.maxWidth = `${isPhone ? w - 20 : Math.min(440, w - 2 * Math.abs(w / 2 - cam.cx) - 180)}px`;
  refresh();
}
/** Das Blatt auf dem Handy soll den angetippten Ort nicht verdecken. */
function keepVisible(d: Vec3 | null) {
  const at = d && phone.matches && cam.toScreen(d), edge = panel.el.getBoundingClientRect().top - 70;
  if (at && at[1] > edge) { cam.panBy(0, edge - at[1]); redraw(); }
}

function toggleMenu(on: boolean) { menu.hidden = !on; menuBtn.setAttribute('aria-expanded', String(on)); }

/* ---------- Handlungen ---------- */

const painting = () => s.busy === 'nein' && (st.tool === 'heben' || st.tool === 'senken' || st.tool === 'glaetten' || st.tool === 'natur' || (st.tool === 'platten' && st.paintPlate && st.selected >= 0));

function setLayer(l: Layer) {
  st.layer = l;
  s.followNature = l !== 'gelaende' && l !== 'landschaft';
  const box = legend(l);
  legendBox.hidden = !box;
  legendBox.replaceChildren(...(box ? [box, iconButton('zu', 'Farberklärung schließen', () => { legendBox.hidden = true; layout(); })] : []));
  layout();
}
function toggleLayers(on: boolean) {
  layerMenu.hidden = !on;
  layerBtn.setAttribute('aria-expanded', String(on));
  if (!on) return;
  toggleMenu(false);
  const b = layerBtn.getBoundingClientRect(), up = phone.matches;
  layerMenu.style.left = up ? '' : `${b.right + 8}px`;
  layerMenu.style.top = up ? '' : `${Math.min(b.top, app.clientHeight - layerMenu.offsetHeight - 10)}px`;
  layerItems[LAYERS.findIndex(([k]) => k === st.layer)].focus();
}
function setMode(m: Mode) { cam.setMode(m); setting('ansicht', m); swivel.hidden = m !== 'relief'; refresh(); }
function setTool(t: Tool) {
  st.tool = t;
  st.paintPlate = false;
  if (t === 'platten') { if (!phone.matches) st.panel = true; else if (st.selected < 0) say('Tippe eine Platte an, um sie zu lenken.'); }
  else if (phone.matches && t !== 'ansehen') { st.panel = false; st.place = null; }
  if (t === 'natur') setLayer(st.stuff[0] === 'o' ? 'boden' : 'landschaft');
  layout();
}
function selectPlate(id: number, at: Vec3 | null) {
  st.selected = id;
  st.anchor = at ?? overlay.centerOf(id);
  st.panel = true;
  note.classList.remove('on');
  layout();
  keepVisible(st.anchor);
}
function showPlace(x: number, y: number) {
  const d = cam.toDir(x, y);
  if (!d || !s.world) return;
  st.place = d;
  st.panel = true;
  note.classList.remove('on');
  layout();
  panel.el.scrollTop = 0;
  keepVisible(d);
}
function steer(deg: number, speed: number) {
  const p = s.world.plates.find((q) => q.id === st.selected);
  if (!p || !st.anchor || s.busy !== 'nein') return;
  s.beginEdit();
  s.setMotion(p.id, withVelocity(p.w, st.anchor, fromHeading(st.anchor, deg, speed)));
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
    s.create(n.name, n.seed, n.cells, n.params);
    cam.reset();
    layout();
  });
}
function openCharts() { if (s.world) chartDialog(s, tell); }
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
    st.place = null; st.selected = -1;
    cam.reset();
    layout();
    say(`${s.world.name} ist geöffnet.`);
  } catch (e) { tell(e); }
}
function tell(e: unknown) {
  say(e instanceof Error ? e.message : 'Das hat nicht geklappt.', 8000);
}

/* ---------- Malen ---------- */

let stroke: { x: number; y: number; p: number; path: { x: number; y: number; p: number }[]; last: number } | null = null;
let dragging = false;

function paintAt(x: number, y: number, p: number) {
  const d = cam.toDir(x, y);
  if (!d) return;
  if (st.tool === 'natur') { s.dab(st.stuff[0] === 'o' ? 'ore' : 'biome', d, st.km, 1, +st.stuff.slice(1)); return; }
  const brush: Brush = st.tool === 'platten' ? 'platte' : (st.tool as Brush);
  s.dab(brush, d, st.km, brush === 'glaetten' ? 0.07 * st.strength * p : 28 * st.strength * p, st.selected);
}
/** Einmal je Bild: Abdrücke in gleichem Abstand entlang des Wegs, beim Stillhalten nach Zeit. */
function paintFrame(now: number) {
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

const input = new Input(over, {
  strokeStart(x, y, p) {
    if (!s.world) return false;
    toggleMenu(false);
    if (st.tool === 'platten' && !st.paintPlate) {
      const t = overlay.tip({ plates: true, selected: st.selected, anchor: st.anchor, marker: null, brush: null });
      dragging = !!t && s.busy === 'nein' && Math.hypot(t[0] - x, t[1] - y) < 30;
      return dragging;
    }
    if (!painting() || !cam.toDir(x, y)) return false;
    s.beginEdit();
    stroke = { x, y, p, path: [], last: performance.now() };
    paintAt(x, y, p);
    redraw();
    return true;
  },
  strokeMove(x, y, p) {
    if (dragging) { const m = overlay.motionTo(st.anchor!, x, y); if (m) steer(m.deg, m.speed); }
    else if (stroke) { stroke.path.push({ x, y, p }); redraw(); }
  },
  strokeEnd(cancelled) {
    if (stroke && !cancelled) paintFrame(stroke.last);
    stroke = null; dragging = false;
    if (cancelled) s.cancelEdit(); else s.endEdit();
  },
  pan(dx, dy) { turnToLand = false; glide = null; cam.panBy(dx, dy); redraw(); },
  zoom(x, y, f) { turnToLand = false; glide = null; cam.zoomAt(x, y, f); redraw(); },
  tap(x, y) {
    toggleMenu(false);
    if (st.tool !== 'platten') { showPlace(x, y); return; }
    const d = cam.toDir(x, y);
    if (d && s.world) selectPlate(s.world.f.plate[s.sphere.locate(...d)], d);
  },
  info: showPlace,
  hover(x, y, on) { st.hover = on ? { x, y } : null; if (painting()) redraw(); },
  undo: () => s.undo(),
  redo: () => s.redo(),
});
input.wheel = (setting('rad') as WheelMode) ?? 'auto';

window.addEventListener('keydown', (e) => {
  const at = e.target as HTMLElement;
  if (at.closest('dialog')) return;
  if (e.key === 'Escape') { if (!layerMenu.hidden) { toggleLayers(false); layerBtn.focus(); } else if (!menu.hidden) { toggleMenu(false); menuBtn.focus(); } else if (st.place) { st.place = null; layout(); } return; }
  if (at.matches('input[type=text]')) return;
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
  const tool = TOOLS.findIndex(([, , , k]) => k.toLowerCase() === e.key.toLowerCase());
  if (tool >= 0) { if (!toolButtons[tool].disabled) setTool(TOOLS[tool][0]); return; }
  switch (e.key) {
    case 'e': toggleLayers(!!layerMenu.hidden); break;
    case 'd': openCharts(); break;
    case '1': setMode('karte'); break;
    case '2': setMode('globus'); break;
    case '3': setMode('relief'); break;
    case 'q': case 'w': if (cam.mode === 'relief') turn(e.key === 'q' ? -0.13 : 0.13, 0); break;
    case 'PageUp': case 'PageDown': if (cam.mode === 'relief') turn(0, e.key === 'PageUp' ? -0.08 : 0.08); break;
    case '+': case '=': cam.zoomAt(cam.cx, cam.cy, 1.25); redraw(); break;
    case '-': cam.zoomAt(cam.cx, cam.cy, 0.8); redraw(); break;
    case 'k': case 'l': size.set(clamp(size.value + (e.key === 'l' ? 6 : -6), 0, 100)); st.km = kmOf(size.value); showBrush(); break;
    case 'Enter': if (at === over || at === document.body) play.click(); break;
    case ' ': if (at === over) showPlace(cam.cx, cam.cy); break;
  }
});
document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target as Node) && !menuBtn.contains(e.target as Node)) toggleMenu(false); if (!layerMenu.hidden && !layerMenu.contains(e.target as Node) && !layerBtn.contains(e.target as Node)) toggleLayers(false); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer?.files[0]; if (f) void openFile(f); });
new ResizeObserver(layout).observe(app);
phone.addEventListener('change', () => { st.panel = !phone.matches; layout(); });

/* ---------- Welt und Merken ---------- */

s.onFields = () => { overlay.forgetCenters(); fieldsDirty = true; redraw(); };
s.onNature = () => { fieldsDirty = true; refresh(); };
s.onChange = () => {
  if (turnToLand && s.busy === 'entsteht' && s.world.t === 0) cam.centerOn(landSide(s.sphere, s.world));
  if (turnToLand && s.busy === 'nein') { turnToLand = false; glide = toLonLat(landSide(s.sphere, s.world)); }
  refresh();
};
s.onError = (m) => say(m, 8000);
s.onFutureDropped = () => say('Ab hier entsteht eine neue Zukunft. Rückgängig holt die alte zurück.');

let saveTimer = 0, saving = Promise.resolve(), warned = false;
s.onCommit = () => {
  clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    saving = saving.then(async () => {
      const ok = await save(await s.encode());
      if (!ok && !warned) { warned = true; say('Dieser Browser merkt sich die Welt nicht. Sichere sie im Menü als Datei.', 9000); }
    });
  }, 1200);
};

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
  const seen = setting('ansicht') as Mode;
  cam.mode = MODES.some(([m]) => m === seen) ? seen : 'globus';
  swivel.hidden = cam.mode !== 'relief';
  layout();
  const saved = await loadSaved();
  if (saved) try { await s.open(saved); layout(); return; } catch { /* unlesbar: neue Welt */ }
  const d = defaults(small);
  turnToLand = true;
  s.create(d.name, d.seed, d.cells, d.params);
  say('Ziehe, um die Welt zu drehen. Tippe auf einen Ort und erfahre, wie er entstanden ist.', 9000);
}
void begin();
if (import.meta.env.DEV) Object.assign(window, { wb: { s, cam, st, overlayTip: () => overlay.tip({ plates: true, selected: st.selected, anchor: st.anchor, marker: null, brush: null }) } });
