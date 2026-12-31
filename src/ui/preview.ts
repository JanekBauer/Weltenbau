/** Vorschau im Fenster „Neue Welt“ */
import { FINE, MINI_H, MINI_W, type PreviewAsk, type PreviewFacts, type PreviewReply } from '../core/preview';
import PreviewWorker from '../core/preview.worker?worker&inline';
import { h, nf } from './dom';

export function factsText(f: PreviewFacts): string {
  if (f.land < 0.002) return 'Kaum Land über dem Meer.';
  const lands = f.continents === 0 ? 'nur Inseln' : f.continents === 1 ? 'ein Kontinent' : `${f.continents} Kontinente`;
  return `${nf.format(Math.round(f.land * 100))} % Land, ${lands}, im Mittel ${nf.format(Math.round(f.mean))} °C. Am häufigsten: ${f.most}.${f.ice > 0.25 ? ` Eis bedeckt ${nf.format(Math.round(f.ice * 100))} % des Landes.` : ''}`;
}
const DEEPEST = 6;
/** Hineinzoomen mit Rad, Fingern oder Knöpfen, verschieben durch Ziehen. Nach links und rechts läuft die Welt rundherum. */
function zoomable(canvas: HTMLCanvasElement, g: CanvasRenderingContext2D) {
  const W = canvas.width, H = canvas.height, sheet = document.createElement('canvas'), fingers = new Map<number, [number, number]>();
  let z = 1, x = 0.5, y = 0.5;
  const draw = () => {
    y = Math.max(0.5 / z, Math.min(1 - 0.5 / z, y)); x = ((x % 1) + 1) % 1;
    g.imageSmoothingQuality = 'high';
    for (const k of [-1, 0, 1]) g.drawImage(sheet, (0.5 + (k - x) * z) * W, (0.5 - y * z) * H, W * z, H * z);
    plus.disabled = z >= DEEPEST; minus.disabled = z <= 1; canvas.classList.toggle('near', z > 1);
  };
  /** `u`, `v`: Stelle im Bild von 0 bis 1, die beim Zoomen stehen bleibt */
  const zoom = (f: number, u = 0.5, v = 0.5) => { const n = Math.max(1, Math.min(DEEPEST, z * f)); x += (u - 0.5) * (1 / z - 1 / n); y += (v - 0.5) * (1 / z - 1 / n); z = n; if (z === 1) x = 0.5; draw(); };
  const spot = (e: MouseEvent): [number, number] => { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  const plus = h('button', { type: 'button', class: 'icon', 'aria-label': 'Näher heran', onclick: () => zoom(1.6) }, '+'), minus = h('button', { type: 'button', class: 'icon', 'aria-label': 'Weiter weg', onclick: () => zoom(1 / 1.6) }, '−');
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.006), ...spot(e)); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => zoom(2, ...spot(e)));
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, spot(e)); });
  canvas.addEventListener('pointermove', (e) => {
    const was = fingers.get(e.pointerId), now = spot(e);
    if (!was) return;
    const other = [...fingers].find(([id]) => id !== e.pointerId)?.[1];
    fingers.set(e.pointerId, now);
    // Bildhöhe ist die halbe Breite, deshalb zählt der senkrechte Weg nur halb
    const far = (p: [number, number]) => Math.hypot(p[0] - other![0], (p[1] - other![1]) / 2);
    if (other) zoom(far(now) / Math.max(0.02, far(was)), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
    if (z > 1) { const share = other ? 0.5 : 1; x -= ((now[0] - was[0]) / z) * share; y -= ((now[1] - was[1]) / z) * share; draw(); }
  });
  for (const t of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(t, (e) => fingers.delete(e.pointerId));
  return { el: h('div', { class: 'lensbar' }, plus, minus), show(m: ImageData) { sheet.width = m.width; sheet.height = m.height; sheet.getContext('2d')!.putImageData(m, 0, 0); draw(); } };
}
/** `roll` würfelt einen anderen Startwert */
export function previewBox(roll: () => void) {
  const canvas = h('canvas', { width: MINI_W * FINE, height: MINI_H * FINE, role: 'img', 'aria-label': 'Vorschau der neuen Welt' }), g = canvas.getContext('2d')!, text = h('p', { class: 'hint', 'aria-live': 'polite' }, 'Die Vorschau entsteht.');
  const lens = zoomable(canvas, g);
  const el = h('div', { class: 'preview' }, h('div', { class: 'lens' }, canvas, lens.el), h('div', { class: 'row' }, text, h('button', { type: 'button', class: 'toggle', onclick: roll }, 'Andere würfeln')));
  let worker: Worker | undefined, timer = 0, last = '';
  const stop = () => { clearTimeout(timer); worker?.terminate(); worker = undefined; };
  return {
    el, stop,
    /** Rechnet neu, sobald kurz nichts mehr verstellt wird. `null` hält an. */
    ask(q: PreviewAsk | null) {
      const key = JSON.stringify(q); el.hidden = !q;
      if (key === last) return;
      last = key; stop();
      if (!q) return;
      el.classList.add('busy'); text.textContent = 'Die Vorschau entsteht.';
      timer = window.setTimeout(() => {
        worker = new PreviewWorker();
        worker.onmessage = (e: MessageEvent<PreviewReply>) => {
          const m = e.data;
          lens.show(new ImageData(m.pixels, m.width, m.width / 2));
          el.classList.toggle('busy', !m.facts);
          text.textContent = m.facts ? factsText(m.facts) : q.params.prehistory ? `Die Platten wandern: ${nf.format(m.t)} von ${nf.format(q.params.prehistory)} Mio. Jahren` : 'Die Vorschau entsteht.';
          if (m.width > MINI_W) stop();
        };
        worker.onerror = () => { stop(); el.hidden = true; };
        worker.postMessage(q);
      }, 450);
    },
  };
}
