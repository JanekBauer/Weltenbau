/** Abschnitt „Eigenes Bild“ im Dialog „Neue Welt“: Bild wählen, sagen, was Meer ist, und gleich sehen, was daraus wird. */
import { fromLonLat } from '../core/vec';
import { frame, guessLevel, guessSea, looksGrey, place, readPicture, sample, type Picture, type Reading, type Template } from '../core/template';
import { readRange } from '../core/export';
import { choice, slider } from './dialogs';
import { h, nf } from './dom';

const MAX = 1000, W = 720, H = 360;
export async function loadPicture(file: Blob): Promise<Picture> {
  const url = URL.createObjectURL(file), img = new Image();
  try {
    img.src = url; await img.decode();
    // Zeichnungen ohne feste Größe, zum Beispiel SVG, melden 0
    const iw = img.naturalWidth || MAX, ih = img.naturalHeight || MAX / 2, k = Math.min(1, MAX / Math.max(iw, ih));
    const c = h('canvas', { width: Math.max(1, Math.round(iw * k)), height: Math.max(1, Math.round(ih * k)) }), g = c.getContext('2d', { willReadFrequently: true })!;
    g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
    return { w: c.width, h: c.height, rgba: g.getImageData(0, 0, c.width, c.height).data };
  } finally { URL.revokeObjectURL(url); }
}
const hex = (c: readonly number[]) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) as [number, number, number];

export function templateSection(changed: () => void) {
  let deep = -5000, pic: Picture | null = null, made: Template | null = null, due = 0;
  const later = () => { if (!due) due = requestAnimationFrame(() => { due = 0; render(); }); };
  const file = h('input', { type: 'file', accept: 'image/*', id: 'vl-bild', class: 'unseen' });
  const pickText = h('span', {}, 'Bild wählen'), drop = h('label', { class: 'dropzone', for: 'vl-bild' }, file, pickText);
  const shown = h('canvas', { class: 'film', width: W, height: H, role: 'img', 'aria-label': 'Vorschau: So liegt das Land in deiner Welt' }), g = shown.getContext('2d')!;
  const info = h('p', { class: 'hint', 'aria-live': 'polite' }, 'Eine gezeichnete Karte, ein Bildschirmfoto oder eine Höhenkarte in Graustufen. Das Bild bleibt auf deinem Gerät.');
  const kind = choice<Reading['kind']>('Das Bild ist', [['farben', 'Gezeichnete Karte'], ['hoehen', 'Höhenkarte']], 'farben', () => { show(); later(); });
  const color = h('input', { type: 'color', id: 'vl-meer', oninput: later }), wide = slider('Was noch als Meer gilt', { min: 1, max: 60, value: 14, text: (v) => (v < 9 ? 'nur sehr ähnliche Farben' : v < 24 ? 'ähnliche Farben' : 'auch entfernte Farben'), input: later });
  const level = slider('Meeresspiegel', { min: 0, max: 250, value: 90, text: (v) => `${Math.round((v / 255) * 100)} % Helligkeit`, input: later });
  const peak = slider('Höchster Berg', { min: 500, max: 12000, step: 100, value: 6000, text: (v) => `${nf.format(v)} m`, input: later });
  const what = choice<'welt' | 'teil'>('Es zeigt', [['welt', 'Die ganze Welt'], ['teil', 'Einen Teil der Welt']], 'welt', () => { show(); later(); });
  const size = slider('Breite des Bildes', { min: 1000, max: 30000, step: 250, value: 8000, text: (v) => `${nf.format(v)} km`, input: later });
  const lat = slider('Lage', { min: -75, max: 75, value: 40, text: (v) => (v ? `${Math.abs(v)}° ${v > 0 ? 'Nord' : 'Süd'}` : 'am Äquator'), input: later });
  const drawn = h('div', { class: 'stack' }, h('div', { class: 'field meer' }, h('label', { for: 'vl-meer' }, 'Farbe des Meeres'), color), h('p', { class: 'hint' }, 'Oder tippe in der Vorschau auf das Meer.'), wide.el);
  const grey = h('div', { class: 'stack' }, level.el, peak.el), part = h('div', { class: 'stack' }, size.el, lat.el, h('p', { class: 'hint' }, 'Rundherum ist Meer. Die Lage bestimmt das Klima.'));
  const rest = h('div', { class: 'stack' }, shown, kind.el, drawn, grey, what.el, part);
  const el = h('div', { class: 'stack' }, drop, info, rest);
  const show = () => { rest.hidden = !pic; drawn.hidden = kind.value !== 'farben'; grey.hidden = kind.value !== 'hoehen'; part.hidden = what.value !== 'teil'; };
  const spot = () => (what.value === 'teil' ? { wide: size.value / 111.2, lat: lat.value } : undefined);

  /** Ausschnitt der Vorschau: die ganze Welt oder der Teil mit etwas Meer darum */
  const eye = { span: 2 * Math.PI, mid: 0 };
  const under = (x: number, y: number) => fromLonLat((x - 0.5) * eye.span, eye.mid + ((0.5 - y) * eye.span) / 2);
  function render() {
    if (!pic || !el.isConnected) return;
    made = readPicture(pic, kind.value === 'farben' ? { kind: 'farben', sea: unhex(color.value), wide: wide.value } : { kind: 'hoehen', level: level.value, peak: peak.value, deep }, spot());
    const box = frame(made), spanNow = made.part ? Math.min(2 * Math.PI, Math.max(box.lon, box.lat * 2) * 1.35) : 2 * Math.PI, room = Math.PI / 2 - spanNow / 4;
    eye.span = spanNow; eye.mid = Math.min(room, Math.max(-room, box.mid));
    const out = g.createImageData(W, H), dry = new Uint8Array(W * H); let land = 0;
    for (let y = 0; y < H; y++) {
      const cos = Math.cos(eye.mid + ((0.5 - (y + 0.5) / H) * eye.span) / 2);
      for (let x = 0; x < W; x++) {
        const d = under((x + 0.5) / W, (y + 0.5) / H), i = y * W + x, v = sample(made, d);
        dry[i] = v > 0 ? 1 : 0; land += dry[i] * cos;
        const [px, py] = place(made, d), inside = px >= 0 && px < 1 && py >= 0 && py < 1;
        const q = inside ? (Math.floor(py * pic.h) * pic.w + Math.floor(px * pic.w)) * 4 : -1, t = dry[i] ? 0.12 : 0.62, to = dry[i] ? [225, 214, 170] : [45, 110, 142];
        const edge = (x && dry[i - 1] !== dry[i]) || (y && dry[i - W] !== dry[i]);
        for (let k = 0; k < 3; k++) out.data[i * 4 + k] = edge ? [20, 48, 63][k] : q < 0 ? to[k] : pic.rgba[q + k] * (1 - t) + to[k] * t;
        out.data[i * 4 + 3] = 255;
      }
    }
    g.putImageData(out, 0, 0);
    if (made.part) { const k = W / eye.span; g.strokeStyle = 'rgba(247,250,250,.9)'; g.lineWidth = 2; g.setLineDash([8, 6]); g.strokeRect(W / 2 - (box.lon * k) / 2, H / 2 - (box.mid - eye.mid + box.lat / 2) * k, box.lon * k, box.lat * k); g.setLineDash([]); }
    const share = Math.round(((land * (eye.span / W) ** 2) / (4 * Math.PI)) * 100);
    info.textContent = land === 0 ? 'So gibt es kein Land. Tippe in der Vorschau auf das Meer oder verschiebe die Regler.' : share > 85 ? `${share} % der Welt sind Land. Stimmt die Farbe des Meeres?` : `${share < 1 ? 'Weniger als 1' : share} % der Welt sind Land, auf der Erde sind es 29 %.`;
    changed();
  }
  shown.addEventListener('click', (e) => {
    if (!pic || !made || kind.value !== 'farben') return;
    const r = shown.getBoundingClientRect(), [x, y] = place(made, under((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height));
    if (x < 0 || x >= 1 || y < 0 || y >= 1) return;
    // Mittel aus der Umgebung, damit ein einzelner Bildpunkt nicht täuscht
    const cx = Math.floor(x * pic.w), cy = Math.floor(y * pic.h), sum = [0, 0, 0]; let n = 0;
    for (let b = cy - 2; b <= cy + 2; b++) for (let a = cx - 2; a <= cx + 2; a++) if (a >= 0 && b >= 0 && a < pic.w && b < pic.h) { n++; for (let k = 0; k < 3; k++) sum[k] += pic.rgba[(b * pic.w + a) * 4 + k]; }
    color.value = hex(sum.map((v) => Math.round(v / n))); later();
  });
  async function take(f: File | undefined) {
    if (!f) return;
    try {
      pic = await loadPicture(f);
      pickText.textContent = 'Anderes Bild wählen';
      const known = readRange(new Uint8Array(await f.slice(0, 400).arrayBuffer())), flat = !!known || looksGrey(pic), ratio = pic.w / pic.h;
      kind.set(flat ? 'hoehen' : 'farben'); what.set(ratio > 1.75 && ratio < 2.3 ? 'welt' : 'teil');
      color.value = hex(guessSea(pic)); level.set(guessLevel(pic)); wide.set(14); deep = -5000;
      // Eine hier gesicherte Höhenkarte weiß selbst, wo das Meer beginnt und wie hoch die Berge sind
      if (known) { level.set(Math.round((-known.lo / (known.hi - known.lo)) * 255)); peak.set(known.hi); deep = known.lo; }
      show(); render();
    } catch { info.textContent = 'Dieses Bild lässt sich nicht öffnen. Nimm eine Datei im Format PNG, JPEG oder WebP.'; }
  }
  file.addEventListener('change', () => { void take(file.files?.[0]); file.value = ''; });
  drop.addEventListener('dragover', (e) => e.preventDefault());
  drop.addEventListener('drop', (e) => { e.preventDefault(); void take(e.dataTransfer?.files[0]); });
  show();
  return { el, get rough() { return kind.value === 'farben'; }, get ready() { return !!pic; }, take, template() { if (due) { cancelAnimationFrame(due); due = 0; render(); } return made; } };
}
