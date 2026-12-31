/** Zeichnet flache Weltkarten abseits des Bildschirms, für das Weltbuch und den Zeitraffer. */
import type { Session } from '../app/session';
import type { Age } from '../core/history/types';
import { toLonLat } from '../core/vec';
import { Camera } from '../view/camera';
import { WorldRenderer } from '../view/renderer';
import { layerNumber, type StoryLayer } from './layers';
import { PlaceMap } from './placemap';
import { placesOf } from './places';
import { StoryMap, paintStory } from './storymap';

/** Längengrad mit dem wenigsten Land. Dort wird die Kugel aufgeschnitten, damit kein Kontinent zerreißt. */
export function quietSeam(s: Session): number {
  const N = 72, land = new Float64Array(N), { pos, n } = s.sphere, { height } = s.world.f;
  // Dieselbe Zählung der Längengrade wie toLonLat, Zellen haben überall gleich viel Fläche
  for (let c = 0; c < n; c++) if (height[c] > s.world.sea) land[Math.floor(((toLonLat([pos[c * 3], pos[c * 3 + 1], pos[c * 3 + 2]])[0] / (2 * Math.PI) + 1) % 1) * N) % N]++;
  let best = 0, least = Infinity;
  for (let i = 0; i < N; i++) { const v = land[i] * 2 + land[(i + 1) % N] + land[(i + N - 1) % N]; if (v < least) { least = v; best = i; } }
  return ((best + 0.5) / N) * 2 * Math.PI;
}

export class Atlas {
  private gl = document.createElement('canvas');
  private over = document.createElement('canvas');
  private cam = new Camera();
  private view: WorldRenderer;
  private map: StoryMap;
  private nature: PlaceMap;
  /** Karten ohne Reiche tragen die Namen von Flüssen, Gebirgen und Meeren */
  wild = false;
  /** Der Kartenzeichner fragt immer nach dem gezeigten Stand, hier ist es der bestellte */
  private shown: { age?: Age; sphere: Session['sphere']; world: Session['world'] };

  /** Breite und Höhe in Bildpunkten. `zoom` macht Schrift und Linien größer. */
  constructor(private s: Session, readonly w: number, readonly h: number, private zoom = 1) {
    const { cam } = this, W = w / zoom, H = h / zoom;
    cam.mode = 'karte';
    cam.resize(W, H, { l: 0, r: 0, t: 0, b: 0 });
    cam.scale = Math.max(W / (2 * Math.PI), H / Math.PI);
    cam.lon = quietSeam(s) + Math.PI; cam.lat = 0; cam.limit();
    this.shown = { sphere: s.sphere, world: s.world };
    this.view = new WorldRenderer(this.gl, cam, true);
    this.map = new StoryMap(this.over, cam, this.shown as unknown as Session);
    this.nature = new PlaceMap(this.over, cam);
    this.over.width = w; this.over.height = h;
    this.view.setSphere(s.sphere);
    this.view.upload(s.world, s.nature, true);
    this.view.layer = layerNumber('landschaft'); this.view.layerMix = s.nature ? 1 : 0;
  }
  picture(A?: Age, layer: StoryLayer = 'reiche'): HTMLCanvasElement {
    const { s, view, over, zoom } = this, g = over.getContext('2d')!, out = document.createElement('canvas');
    out.width = this.w; out.height = this.h;
    this.shown.age = A; this.map.forget();
    view.paintMix = A ? 1 : 0;
    if (A) paintStory(view, s, A, layer);
    view.draw(zoom, true);
    const o = out.getContext('2d')!;
    // Sofort kopieren, nach diesem Schritt verwirft der Browser das Bild der Grafikkarte
    o.drawImage(this.gl, 0, 0, this.w, this.h);
    g.setTransform(zoom, 0, 0, zoom, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    if (A) this.map.draw({ layer, city: -1, realm: -1, keep: [], trip: null, from: -1 });
    else if (this.wild) this.nature.draw(placesOf(s), { show: 'alles', style: 0, taken: [] });
    o.drawImage(over, 0, 0);
    return out;
  }
  dispose() { this.view.dispose(); }
}
