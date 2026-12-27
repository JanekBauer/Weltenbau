/** Der zwanzigseitige Würfel: Er rollt aus und bleibt bei der Zahl liegen, die der Kern schon geworfen hat. */
import type { Roll } from '../core/history/me';
import { total } from '../core/history/me';
import { signed } from '../core/history/persons';
import { h } from './dom';

const ROLL_MS = 950;
/** Ecken des Würfels von vorn: außen sechs, innen das Dreieck mit der Zahl */
const O = [[50, 3], [91, 26.5], [91, 73.5], [50, 97], [9, 73.5], [9, 26.5]], I = [[50, 20], [78, 68], [22, 68]];
/** Flächen mit ihrer Helligkeit, damit der Würfel rund wirkt */
const FACES: [number[][], number][] = [[[I[0], I[1], I[2]], 0.1], [[O[0], O[1], I[0]], 0.32], [[O[0], I[0], O[5]], 0.4], [[I[0], O[1], I[1]], 0], [[I[0], I[2], O[5]], 0.2], [[O[1], O[2], I[1]], -0.12], [[O[5], I[2], O[4]], 0.04], [[I[1], O[2], O[3]], -0.28], [[I[1], O[3], I[2]], -0.18], [[I[2], O[3], O[4]], -0.1]];
const MARKUP = FACES.map(([p, l]) => `<path d="M${p.map((q) => q.join(' ')).join('L')}Z" fill="${l < 0 ? '#000' : '#fff'}" fill-opacity="${Math.abs(l)}"/>`).join('');

/** Ein liegender Würfel */
export function die(n: number | string, size: number): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', size < 50 ? 'die small' : 'die');
  s.style.width = s.style.height = `${size}px`;
  s.innerHTML = `<path class="body" d="M${O.map((p) => p.join(' ')).join('L')}Z"/><g stroke="rgb(255 255 255 / .28)" stroke-width="1">${MARKUP}</g><text x="50" y="53.5">${n}</text>`;
  return s;
}
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const verdict = (r: Roll) => (r.die === 20 ? 'Eine 20! Besser geht es nicht.' : r.die === 1 ? 'Eine 1. Das geht immer schief.' : r.ok ? 'Geschafft' : 'Misslungen');
const PLUS = (r: Roll) => { const t = total(r.plus); return t ? ` ${t < 0 ? '−' : '+'} ${Math.abs(t)}` : ''; };
/** Zuschläge und Abzüge als kleine Marken */
export const chips = (plus: [string, number][]) => h('span', { class: 'chips' }, ...plus.map(([n, v]) => h('span', { class: v < 0 ? 'low' : '' }, `${n} ${signed(v)}`)));

/** Ein Wurf mit Rechnung und Urteil. Mit `move` rollt der Würfel erst, `done` folgt, wenn er liegt. Ein Tipp kürzt ab. */
export function throwDie(r: Roll, move: boolean, done: () => void): HTMLElement {
  const svg = die(r.die, 112), num = svg.querySelector('text')!, sum = h('p', { class: 'sum' }, `${r.die}${PLUS(r)} = ${r.die + total(r.plus)}`, h('small', {}, `nötig waren ${r.dc}`)), word = h('p', { class: 'verdict' }, verdict(r));
  const el = h('div', { class: 'throw' }, svg, h('div', { role: 'status' }, word, sum, chips(r.plus)));
  let resting = false;
  const rest = () => {
    if (resting) return;
    resting = true;
    clearInterval(spin); clearTimeout(end); roll?.cancel();
    num.textContent = String(r.die);
    el.classList.remove('rolling'); el.classList.add(r.ok ? 'ok' : 'bad');
    if (move && !calm.matches) svg.animate([{ transform: 'scale(1.14)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
    done();
  };
  let spin = 0, end = 0, roll: Animation | undefined;
  if (!move || calm.matches) { queueMicrotask(rest); return el; }
  el.classList.add('rolling');
  let k = r.die;
  spin = window.setInterval(() => { k = (k * 7 + 5) % 20; num.textContent = String(k + 1); }, 75);
  roll = svg.animate([
    { transform: 'translate(-46px, -34px) rotate(-260deg) scale(.8)' }, { transform: 'translate(-8px, 10px) rotate(40deg) scale(1.06)', offset: 0.38 }, { transform: 'translate(10px, -16px) rotate(210deg) scale(1)', offset: 0.6 },
    { transform: 'translate(3px, 4px) rotate(318deg) scale(1.03)', offset: 0.82 }, { transform: 'translate(0, 0) rotate(360deg) scale(1)' }], { duration: ROLL_MS, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'backwards' });
  end = window.setTimeout(rest, ROLL_MS);
  el.addEventListener('click', rest, { once: true });
  return el;
}
