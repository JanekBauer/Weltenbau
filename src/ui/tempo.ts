/** Regler in der Zeitleiste: wie weit die laufende Zeit je Bild springt, und wie weit ein Schritt von Hand geht. */
import type { Session, Speeds } from '../app/session';
import { h, nf } from './dom';

/** Stufen in Jahren bei den Völkern und in Mio. Jahren bei der Erde. Bei der Erde rechnet die Tektonik in Schritten von 5. */
export const LEVELS: Record<keyof Speeds, number[]> = { years: [1, 2, 3, 4, 5, 10, 25], stride: [1, 2, 3, 4, 5, 10, 25, 50, 100], drift: [5, 10, 15, 20, 25], leap: [5, 10, 25, 50, 100] };
export const speedKey = (people: boolean, hand: boolean): keyof Speeds => (people ? (hand ? 'stride' : 'years') : hand ? 'leap' : 'drift');
export const spanName = (n: number, people: boolean) => (people ? (n === 1 ? '1 Jahr' : `${nf.format(n)} Jahre`) : `${nf.format(n)} Mio. Jahre`);

/** Gemerkte Werte aus dem Browser. Was keine Stufe ist, fällt weg. */
export function readSpeeds(text: string | null): Partial<Speeds> {
  let x: unknown;
  try { x = JSON.parse(text ?? ''); } catch { return {}; }
  if (!x || typeof x !== 'object') return {};
  return Object.fromEntries(Object.entries(LEVELS).flatMap(([k, list]) => { const v = (x as Record<string, unknown>)[k]; return list.includes(v as number) ? [[k, v]] : []; }));
}

export function tempoSlider(s: Session, keep: () => void) {
  let key: keyof Speeds = 'drift';
  const word = h('span', {}), out = h('output', { for: 'tempo' }), input = h('input', { type: 'range', id: 'tempo', min: 0, step: 1 });
  const el = h('div', { class: 'tempo' }, h('label', { for: 'tempo' }, word, out), input);
  const show = () => { const n = s.speeds[key]; out.textContent = spanName(n, key === 'years' || key === 'stride'); input.setAttribute('aria-valuetext', out.textContent); };
  input.addEventListener('input', () => { s.setSpeed(key, LEVELS[key][+input.value]); show(); });
  input.addEventListener('change', keep);
  return { el, update(people: boolean, hand: boolean) {
    key = speedKey(people, hand);
    word.textContent = hand ? 'Schritt ' : 'Tempo ';
    el.title = hand ? 'So weit rückt die Zeit bei jedem Knopfdruck' : 'So viel Zeit vergeht von einem Bild zum nächsten';
    input.max = String(LEVELS[key].length - 1); input.value = String(LEVELS[key].indexOf(s.speeds[key]));
    show();
  } };
}
