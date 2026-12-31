/** Die Welt oder ein Ausschnitt als großes Bild, wahlweise mit Spielraster für Rollenspielrunden. */
import type { Session } from '../app/session';
import { contourStep } from '../view/contours';
import { download, fileName, setting } from '../app/storage';
import type { Age } from '../core/history/types';
import { RADIUS_KM } from '../core/sphere';
import { Camera } from '../view/camera';
import { gridLines, sheet, type Cut, type Grid, type Sheet } from '../view/sheet';
import { STYLES } from '../view/styles';
import { WorldRenderer } from '../view/renderer';
import { PLAIN, blend, type Wish } from './blend';
import { Mixer } from './mixer';
import { quietSeam } from './atlas';
import { choice, dialog } from './dialogs';
import { h, nf } from './dom';
import { LAYERS, STORY_LAYERS, isStory, isTinted, layerNumber, type Layer, type StoryLayer } from './layers';
import { drawPin } from './notes';
import { drawKey, keyOf, paperText, type Key } from './mapkey';
import { ornament } from './ornament';
import { Overlay, ventsFor } from './overlay';
import { PlaceMap } from './placemap';
import { scapesOf } from './scapelist';
import { ventsOf } from './vents';
import { drainRows } from './basintexts';
import { wonderRows } from './wondertexts';
import { faunaRows } from './wildtexts';
import { placesOf } from './places';
import { StoryMap, paintNature, paintStory, townLights } from './storymap';

interface Order extends Cut { layer: Layer; wish: Wish; style: number; names: boolean; notes: boolean; frame: boolean; key: Key | null }
const TILE = 2048;
class Painter {
  private gl = document.createElement('canvas');
  private cam = new Camera();
  private view: WorldRenderer;
  readonly seam: number;
  private lit?: Age;
  constructor(private s: Session, small: boolean) {
    this.cam.mode = 'karte';
    this.seam = quietSeam(s);
    this.view = new WorldRenderer(this.gl, this.cam, small);
    this.view.setSphere(s.sphere); this.view.upload(s.world, s.nature, true);
  }
  /** Malt das Blatt in `out`. `part` unter 1 verkleinert es für die Vorschau. Liefert false, wenn abgebrochen wurde. */
  async paint(out: HTMLCanvasElement, o: Order, p: Sheet, part: number, A: Age | undefined, go: () => boolean, done: (share: number) => void): Promise<boolean> {
    const { s, cam, view } = this, k = p.zoom * part, W = Math.round(p.w * part), H = Math.round(p.h * part), g = out.getContext('2d')!;
    // Die Farberklärung steht unter der Karte, damit sie nichts verdeckt
    const band = o.key ? drawKey(g, o.key, W, H, STYLES[o.style], false) : 0;
    out.width = W; out.height = H + band;
    Object.assign(cam, { lon: p.lon, lat: p.lat, scale: p.scale / p.zoom, wide: p.w / p.zoom });
    const mix = blend(o.layer, A ? o.wish : PLAIN), story = !!mix.fill && isStory(mix.fill) && !!A, tinted = isTinted(o.layer) && !!s.nature;
    view.style = o.style; view.glyphs = setting('zeichen') !== 'aus';
    view.layer = layerNumber(mix.ground); view.layerMix = s.nature ? 1 : 0; view.paintMix = story || tinted ? 1 : 0; view.paintTint = mix.tint;
    const look = STYLES[o.style]; view.fields = A && o.layer === 'landschaft' && !look.drawn && look.key !== 'nacht' ? 1 : 0;
    if (view.fields && this.lit !== A) { this.lit = A; view.lights(townLights(s, A)); }
    view.contour = o.layer === 'gelaende' ? contourStep(6371 / p.scale * p.zoom) : 0;
    if (tinted) paintNature(view, s, o.layer, A, mix.bounds);
    if (story) paintStory(view, s, A, mix.fill as StoryLayer, -1, mix.bounds, mix.stripes);
    const vents = view.glyphs ? ventsFor(o.layer, o.style, cam) : 0;
    const formed = typeof vents === 'number' && vents > 0;
    view.vents = formed ? ventsOf(s) : []; view.scapes = formed ? scapesOf(s) : [];
    const across = Math.ceil(W / TILE), down = Math.ceil(H / TILE), size = part < 1 ? [W, H] : [TILE, TILE];
    for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
      if (!go()) return false;
      Object.assign(cam, { w: size[0] / k, h: size[1] / k, cx: (W / 2 - i * TILE) / k, cy: (H / 2 - j * TILE) / k });
      view.draw(k, true);
      // Sofort kopieren, nach diesem Schritt verwirft der Browser das Bild der Grafikkarte
      g.drawImage(this.gl, i * TILE, j * TILE);
      done((j * across + i + 1) / (across * down));
      if (across * down > 1) await new Promise((ok) => setTimeout(ok));
    }
    if (!go()) return false;
    Object.assign(cam, { w: W / k, h: H / k, cx: W / 2 / k, cy: H / 2 / k });
    if (o.grid !== 'keins') {
      g.setTransform(part, 0, 0, part, 0, 0);
      g.beginPath(); for (const [a, b, c, d] of gridLines(o.grid, o.cell, p.w, p.h)) { g.moveTo(a, b); g.lineTo(c, d); }
      g.strokeStyle = 'rgba(20,48,63,.5)'; g.lineWidth = Math.max(1.5, o.cell / 50, 0.6 / part); g.stroke();
    }
    g.setTransform(k, 0, 0, k, 0, 0);
    if (vents) new Overlay(out, cam, s).drawVents(vents);
    if (o.layer === 'stroemung') new Overlay(out, cam, s).drawStreams();
    if (o.layer === 'flussgebiete') new Overlay(out, cam, s).drawDivides();
    if (o.layer === 'wunder') new Overlay(out, cam, s).drawWonders(vents);
    if (o.layer === 'wanderungen') new Overlay(out, cam, s).drawHerds(null);
    if (o.layer === 'stuerme') new Overlay(out, cam, s).drawStorms();
    if (o.layer === 'regen') new Overlay(out, cam, s).drawWind();
    let taken: StoryMap['taken'] = [];
    if (A && o.names) { const M = new StoryMap(out, cam, { age: A, sphere: s.sphere, world: s.world } as unknown as Session); M.style = o.style; M.models = setting('zeichen') !== 'aus'; M.draw({ layer: mix.names === 'voelker' ? 'voelker' : o.layer, realms: mix.names === 'reiche', city: -1, realm: -1, keep: [], trip: null, from: -1, more: 3 }); taken = M.taken; }
    if (o.names) new PlaceMap(out, cam).draw(placesOf(s), { show: setting('naturnamen') === 'aus' ? 'nichts' : o.layer === 'landschaft' || o.layer === 'gelaende' ? 'alles' : 'wasser', style: o.style, taken, more: 3 });
    if (o.notes) for (const n of s.world.notes) {
      const q = cam.toScreen(n.at);
      if (!q || q[0] < 0 || q[1] < 0 || q[0] > cam.w || q[1] > cam.h) continue;
      drawPin(g, q[0], q[1], n.kind, false);
      g.font = '500 15px "Alegreya Sans", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      g.lineWidth = 3.5; g.strokeStyle = 'rgba(247,250,250,.9)'; g.strokeText(n.title, q[0], q[1] + 12); g.fillStyle = '#14303f'; g.fillText(n.title, q[0], q[1] + 12);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (o.frame) {
      const calm = (x: number, y: number, bw: number, bh: number) => { let sea = 0; for (let i = 0; i < 64; i++) { const d = cam.toDir((x + bw * ((i % 8) + 0.5) / 8) / k, (y + bh * ((i >> 3) + 0.5) / 8) / k); if (d && s.world.f.height[s.sphere.locate(...d)] < s.world.sea) sea++; } return sea / 64; };
      ornament(g, W, H, STYLES[o.style], { title: s.world.name, under: A ? `im Jahr ${nf.format(A.year)}` : 'Karte der Welt', lon: cam.lon, lat: cam.lat, scale: cam.scale * k }, calm);
    }
    if (o.key) drawKey(g, o.key, W, H, STYLES[o.style], true);
    return true;
  }
  dispose() { this.view.dispose(); }
}
const TOO_BIG = 'So ein großes Bild schafft dieses Gerät nicht. Wähle eine kleinere Größe.';

export function posterDialog(s: Session, view: Camera, now: Layer, small: boolean, story: boolean, styleNow: number, tell: (e: unknown) => void) {
  const A = story ? s.age : undefined, eye = Object.assign(new Camera(), view);
  let painter: Painter | null = null, round = 0, open = true, part: Order['part'] = 'welt', grid: Grid = 'keins', format: 'png' | 'jpg' = 'png', busy = false;
  const pick = (id: string, list: [string | number, string][], value: string | number) => { const x = h('select', { id, onchange: () => { x.blur(); void preview(); } }, ...list.map(([v, n]) => h('option', { value: v }, n))); x.value = String(value); return x; };
  const field = (x: HTMLElement, label: string) => h('div', { class: 'field' }, h('label', { for: x.id }, label), x);
  const check = (text: string, on: boolean) => { const box = h('input', { type: 'checkbox', checked: on, onchange: () => void preview() }); return { box, el: h('label', { class: 'check' }, box, h('span', {}, text)) }; };
  const shown = h('canvas', { class: 'film', role: 'img', 'aria-label': 'Vorschau des Bildes' }), info = h('p', { class: 'hint', 'aria-live': 'polite' });
  const layer = pick('bd-ebene', [...LAYERS.map(([k, n]): [string, string] => [k, n]), ...(A ? STORY_LAYERS.map(([k, n]): [string, string] => [k, n]) : [])], isStory(now) && !A ? 'landschaft' : now), width = pick('bd-breite', [[2048, 'Klein, 2048 breit'], [4096, 'Groß, 4096 breit'], [8192, 'Riesig, 8192 breit']], 4096);
  const style = pick('bd-stil', STYLES.map((x, i): [number, string] => [i, x.name]), styleNow);
  const cell = pick('bd-feld', [[50, '50 Bildpunkte'], [70, '70 Bildpunkte, üblich bei Roll20'], [100, '100 Bildpunkte, üblich bei Foundry'], [140, '140 Bildpunkte']], 100), cells = field(cell, 'Größe eines Felds');
  const mixer = new Mixer('bd-untergrund', () => void preview(), false);
  const names = check('Städte, Namen und Zeichen', true), notes = check('Meine Notizen', false), key = check('Farberklärung unter der Karte', false), frame = check('Zierrahmen mit Titel, Windrose und Maßstab', !!STYLES[styleNow].drawn);
  const go = h('button', { type: 'button', class: 'primary', onclick: () => void save() }, 'Bild sichern');
  // Was darüberliegt, trägt keine Namen und braucht die Erklärung am nötigsten
  const keyFor = (l: Layer) => keyOf((A && blend(l, mixer.wish).extra) || l, A, l === 'wunder' ? wonderRows(s) : l === 'flussgebiete' ? drainRows(s) : faunaRows(s));
  const order = (): Order => ({ part, layer: layer.value as Layer, wish: { ...mixer.wish }, style: +style.value, width: +width.value, grid, cell: +cell.value, names: names.box.checked, notes: notes.box.checked, frame: frame.box.checked, key: key.box.checked ? keyFor(layer.value as Layer) : null });
  const d = dialog('Karte als Bild', h('div', { class: 'poster' }, shown, info,
    choice<Order['part']>('Was soll aufs Bild?', [['welt', 'Ganze Welt'], ['ausschnitt', 'Gezeigter Ausschnitt']], part, (v) => { part = v; void preview(); }).el,
    h('div', { class: 'pick' }, field(layer, 'Karte zeigt'), field(style, 'Kartenstil'), field(width, 'Größe')), mixer.el,
    choice<Grid>('Spielraster', [['keins', 'Keins'], ['quadrate', 'Quadrate'], ['sechsecke', 'Sechsecke']], grid, (v) => { grid = v; void preview(); }).el, cells,
    h('div', {}, (A || !!placesOf(s)?.names.size) && names.el, s.world.notes.length > 0 && notes.el, key.el, frame.el),
    choice<'png' | 'jpg'>('Dateiart', [['png', 'PNG, beste Qualität'], ['jpg', 'JPEG, kleinere Datei']], format, (v) => { format = v; }).el), h('footer', {}, go));
  d.classList.add('wide');
  const make = () => (painter ??= new Painter(s, small));
  async function preview() {
    if (busy) return;
    const mine = ++round, o = order(), p = sheet(o, eye, make().seam);
    mixer.show(o.layer, !!A); cells.hidden = grid === 'keins'; key.el.hidden = !keyFor(o.layer);
    const km = (RADIUS_KM / p.scale) * o.cell, wide = km < 20 ? Math.round(km * 10) / 10 : km < 200 ? Math.round(km) : Math.round(km / 10) * 10;
    info.textContent = `${nf.format(p.w)} mal ${nf.format(p.h)} Bildpunkte. ${paperText(p.w, p.h)}${grid === 'keins' ? '' : ` Das sind ${p.w / o.cell} mal ${grid === 'quadrate' ? p.h / o.cell : Math.ceil(p.h / (o.cell * Math.sqrt(3) / 2))} Felder, eins ist in der Bildmitte etwa ${nf.format(wide)} km breit.`}`;
    try { await make().paint(shown, o, p, Math.min(1, 1000 / p.w), A, () => open && mine === round, () => {}); } catch (e) { tell(e); }
  }
  async function save() {
    if (busy) return;
    busy = true; go.disabled = true; round++;
    const out = document.createElement('canvas'), o = order(), kind = format, p = sheet(o, eye, make().seam);
    try {
      if (!(await make().paint(out, o, p, 1, A, () => open, (x) => { go.textContent = `Wird gezeichnet, ${Math.round(x * 100)} %`; }))) return;
      // Zu große Flächen lassen manche Geräte ohne Fehler leer
      if (out.getContext('2d')!.getImageData(p.w >> 1, p.h >> 1, 1, 1).data[3] === 0) throw new Error(TOO_BIG);
      const blob = await new Promise<Blob | null>((ok) => out.toBlob(ok, kind === 'png' ? 'image/png' : 'image/jpeg', 0.9));
      if (!blob) throw new Error(TOO_BIG);
      await download(fileName(`${s.world.name} Karte`, `.${kind}`), blob);
      info.textContent = `Gesichert: ${nf.format(out.width)} mal ${nf.format(out.height)} Bildpunkte, ${nf.format(Math.max(0.1, Math.round(blob.size / 1e5) / 10))} MB.${grid === 'keins' ? '' : ` Stell die Feldgröße in deinem Spieltisch auf ${o.cell} Bildpunkte.`}`;
    } catch (e) { tell(e); } finally { out.width = out.height = 0; busy = false; go.disabled = false; go.textContent = 'Bild sichern'; }
  }
  d.addEventListener('close', () => { open = false; painter?.dispose(); painter = null; });
  void document.fonts.ready.then(() => { if (open) void preview(); });
}
