/** Vorschau im Fenster „Neue Welt“ */
import { MINI_H, MINI_W, type PreviewAsk, type PreviewFacts, type PreviewReply } from '../core/preview';
import PreviewWorker from '../core/preview.worker?worker&inline';
import { h, nf } from './dom';

export function factsText(f: PreviewFacts): string {
  if (f.land < 0.002) return 'Kaum Land über dem Meer.';
  const lands = f.continents === 0 ? 'nur Inseln' : f.continents === 1 ? 'ein Kontinent' : `${f.continents} Kontinente`;
  return `${nf.format(Math.round(f.land * 100))} % Land, ${lands}, im Mittel ${nf.format(Math.round(f.mean))} °C. Am häufigsten: ${f.most}.${f.ice > 0.25 ? ` Eis bedeckt ${nf.format(Math.round(f.ice * 100))} % des Landes.` : ''}`;
}
/** `roll` würfelt einen anderen Startwert */
export function previewBox(roll: () => void) {
  const canvas = h('canvas', { width: MINI_W, height: MINI_H, role: 'img', 'aria-label': 'Vorschau der neuen Welt' }), g = canvas.getContext('2d')!, text = h('p', { class: 'hint', 'aria-live': 'polite' }, 'Die Vorschau entsteht.');
  const el = h('div', { class: 'preview' }, canvas, h('div', { class: 'row' }, text, h('button', { type: 'button', class: 'toggle', onclick: roll }, 'Andere würfeln')));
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
          g.putImageData(new ImageData(m.pixels, MINI_W, MINI_H), 0, 0);
          el.classList.toggle('busy', !m.facts);
          text.textContent = m.facts ? factsText(m.facts) : q.params.prehistory ? `Die Platten wandern: ${nf.format(m.t)} von ${nf.format(q.params.prehistory)} Mio. Jahren` : 'Die Vorschau entsteht.';
          if (m.facts) stop();
        };
        worker.onerror = () => { stop(); el.hidden = true; };
        worker.postMessage(q);
      }, 450);
    },
  };
}
