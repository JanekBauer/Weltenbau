import { CHARGES, SPLITS, makeArms, type Arms } from '../core/history/arms';
import { dialog } from './dialogs';
import { h } from './dom';

/** Alle Formen liegen in einem Feld von 100 mal 120 Punkten. */
const SHIELD = 'M6 6H94V60C94 90 72 107 50 115C28 107 6 90 6 60Z';
const PARTS: string[] = [
  '', 'M50 0H100V120H50Z', 'M0 58H100V120H0Z', 'M50 0H100V58H50ZM0 58H50V120H0Z', 'M100 0V120H0Z', 'M50 34L100 84V120L50 70L0 120V84Z', 'M0 0H100V32H0Z', 'M33 0H67V120H33Z', 'M0 40H100V76H0Z',
  'M0 0H100V120H0ZM17 17V60C17 82 34 95 50 102C66 95 83 82 83 60V17Z',
  Array.from({ length: 30 }, (_, i) => [i % 5, Math.floor(i / 5)]).filter(([x, y]) => (x + y) % 2).map(([x, y]) => `M${x * 20} ${y * 20}h20v20h-20Z`).join(''),
];
const star = (n: number, R: number, r: number) => 'M' + Array.from({ length: 2 * n }, (_, i) => { const a = (i * Math.PI) / n - Math.PI / 2, k = i % 2 ? r : R; return `${(50 + k * Math.cos(a)).toFixed(1)} ${(50 + k * Math.sin(a)).toFixed(1)}`; }).join('L') + 'Z';
/** Zeichen in einem Feld von 100 mal 100 Punkten, in der Reihenfolge von `CHARGES` */
const SIGNS: string[] = [
  '', star(5, 48, 19), star(12, 48, 28), 'M66 10A42 42 0 1 0 66 90A34 34 0 1 1 66 10Z',
  'M22 10H35V20H43V10H57V20H65V10H78V36H71V92H59V70A9 9 0 0 0 41 70V92H29V36H22Z', 'M50 2L57 13V62H74V71H57V84A7 7 0 1 1 43 84V71H26V62H43V13Z',
  'M46 6H54V96H46ZM54 16C70 8 86 18 92 34C82 40 82 48 86 58C72 62 60 56 54 46ZM46 16C30 8 14 18 8 34C18 40 18 48 14 58C28 62 40 56 46 46Z',
  'M44 96V72C28 78 10 66 17 48C6 36 18 18 33 22C39 4 63 4 67 22C83 18 94 36 83 48C90 66 72 78 56 72V96Z', 'M14 76L6 28L29 50L50 14L71 50L94 28L86 76ZM14 82H86V92H14Z',
  'M2 88L34 22L49 52L64 32L98 88Z', 'M8 62H92C88 82 78 90 66 90H34C22 90 12 82 8 62ZM47 6H53V58H47ZM57 12C76 20 82 38 80 55H57ZM43 18C30 27 24 40 22 55H43Z',
  'M4 50C22 22 56 20 74 44L96 26V74L74 56C56 80 22 78 4 50ZM24 42a5 5 0 1 0 .1 0Z',
  'M50 4C64 22 66 36 57 52H63C61 38 73 29 84 38C96 48 86 65 71 61C76 56 75 50 71 50C67 50 65 56 65 61H58C58 72 63 84 50 97C37 84 42 72 42 61H35C35 56 33 50 29 50C25 50 24 56 29 61C14 65 4 48 16 38C27 29 39 38 37 52H43C34 36 36 22 50 4Z',
  'M44 42H56V96H44ZM16 10H76L88 26L76 42H16Z', 'M50 2C82 24 86 58 54 78V98H46V78C14 58 18 24 50 2Z', 'M54 2C58 26 84 38 80 66C78 86 64 96 50 96C34 96 20 84 20 66C20 52 31 46 33 30C42 37 45 44 45 52C54 42 58 22 54 2Z',
  'M50 4A19 19 0 0 1 56 41V96H44V41A19 19 0 0 1 50 4ZM50 14a9 9 0 1 0 .1 0ZM56 68H73V77H56ZM56 84H69V93H56Z',
  'M50 6C78 6 90 25 88 46C87 58 80 63 73 67V88H27V67C20 63 13 58 12 46C10 25 22 6 50 6ZM33 36a10 10 0 1 0 .1 0ZM67 36a10 10 0 1 0 .1 0ZM50 56L43 68H57Z',
];
const BOX = { x: 25, y: 28, k: 0.5 };

/** Wappen als Bild für Listen und Seiten */
export function armsSvg(o: Arms, size: number, label = ''): SVGSVGElement {
  const el = (n: string, a: Record<string, string>) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const svg = el('svg', { viewBox: '0 0 100 120', class: 'arms', ...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' }) }) as SVGSVGElement, id = `w${armsId++}`, clip = el('clipPath', { id }), g = el('g', { 'clip-path': `url(#${id})`, stroke: 'none' });
  svg.style.width = `${size}px`; svg.style.height = `${size * 1.2}px`;
  clip.append(el('path', { d: SHIELD }));
  g.append(el('path', { d: SHIELD, fill: o.a }));
  if (PARTS[o.split]) g.append(el('path', { d: PARTS[o.split], fill: o.b, 'fill-rule': 'evenodd' }));
  if (SIGNS[o.charge]) g.append(el('path', { d: SIGNS[o.charge], fill: o.c, 'fill-rule': 'evenodd', transform: `translate(${BOX.x} ${BOX.y}) scale(${BOX.k})`, stroke: edge(o), 'stroke-width': '3', 'paint-order': 'stroke' }));
  // Leichte Wölbung, nur wo man sie auch sieht
  if (size >= 44) g.append(el('path', { d: 'M50 0H100V120H50Z', fill: '#14303f', opacity: '.13' }), el('path', { d: 'M0 0H100V14C60 12 30 20 16 70L0 80Z', fill: '#fff', opacity: '.17' }));
  svg.append(clip, g, el('path', { d: SHIELD, fill: 'none', stroke: '#14303f', 'stroke-width': size < 30 ? '7' : '4' }));
  return svg;
}
let armsId = 0;
/** Feine Kontur, damit ein Zeichen auch über zwei Farben lesbar bleibt */
const edge = (o: Arms) => { const n = parseInt(o.c.slice(1), 16); return (n >> 16) + ((n >> 8) & 255) + (n & 255) > 420 ? '#14303f' : '#f7fafa'; };
const paths = new Map<string, Path2D>(), path = (d: string) => paths.get(d) ?? (paths.set(d, new Path2D(d)), paths.get(d)!);
/** Dasselbe auf eine Zeichenfläche, `x` und `y` sind die Mitte. */
export function drawArms(g: CanvasRenderingContext2D, o: Arms, x: number, y: number, size: number) {
  g.save();
  g.translate(x - size / 2, y - size * 0.6); g.scale(size / 100, size / 100); g.lineJoin = 'round';
  g.lineWidth = 11; g.strokeStyle = '#14303f'; g.stroke(path(SHIELD));
  g.save(); g.clip(path(SHIELD));
  g.fillStyle = o.a; g.fill(path(SHIELD));
  if (PARTS[o.split]) { g.fillStyle = o.b; g.fill(path(PARTS[o.split]), 'evenodd'); }
  if (SIGNS[o.charge]) { g.translate(BOX.x, BOX.y); g.scale(BOX.k, BOX.k); g.lineWidth = 6; g.strokeStyle = edge(o); g.stroke(path(SIGNS[o.charge])); g.fillStyle = o.c; g.fill(path(SIGNS[o.charge]), 'evenodd'); }
  g.restore(); g.restore();
}

/** Wappen eines Reichs ändern */
export function armsDialog(name: string, now: Arms, race: number, save: (a: Arms | null) => void) {
  let o = { ...now };
  const view = h('div', { class: 'armsview' }), pickers = h('div', { class: 'stack' });
  const grid = (label: string, list: readonly string[], key: 'split' | 'charge') => h('fieldset', { class: 'choice' }, h('legend', {}, label), h('div', { class: 'armsgrid' }, ...list.map((n, i) =>
    h('button', { type: 'button', title: n, 'aria-label': n, 'aria-pressed': String(o[key] === i), onclick: () => { o[key] = i; show(); } }, armsSvg(key === 'split' ? { ...o, split: i, charge: 0 } : { ...o, split: 0, charge: i, c: o.c.toLowerCase() === o.a.toLowerCase() ? o.b : o.c }, 34)))));
  const color = (label: string, key: 'a' | 'b' | 'c') => { const i = h('input', { type: 'color', value: o[key], 'aria-label': label, onchange: () => { o[key] = i.value; show(); } }); return h('label', { class: 'between' }, label, i); };
  const show = () => { const top = d?.scrollTop ?? 0; view.replaceChildren(armsSvg(o, 120, `Wappen von ${name}`)); pickers.replaceChildren(h('div', { class: 'armscolors' }, color('Grund', 'a'), color('Teilung', 'b'), color('Zeichen', 'c')), grid('Teilung', SPLITS, 'split'), grid('Zeichen', CHARGES, 'charge')); if (d) d.scrollTop = top; };
  const form = h('form', { method: 'dialog' }, h('div', { class: 'armstop' }, view, h('div', { class: 'stack' },
    h('button', { type: 'button', class: 'toggle', onclick: () => { o = makeArms(String(Math.random()), o.a, race); show(); } }, 'Neu würfeln'),
    h('button', { type: 'button', class: 'link', onclick: () => { d!.close(); save(null); } }, 'Ursprüngliches Wappen'))), pickers,
    h('footer', {}, h('button', { type: 'submit', class: 'primary' }, 'Übernehmen')));
  let d: HTMLDialogElement | undefined;
  show();
  d = dialog(`Wappen von ${name}`, form);
  form.addEventListener('submit', (e) => { e.preventDefault(); d!.close(); save(o); });
}
