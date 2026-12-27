/** Fläche für Stammbäume jeder Art: anordnen, verbinden, schieben und zoomen. Die Ältesten stehen links, ihre Nachkommen rechts davon. */
import { h } from './dom';

/** Maße eines Kärtchens und die Abstände dazwischen */
export const CARD = { w: 212, h: 64, gapX: 40, gapY: 10 };
/** Mehr Kärtchen auf einmal machen kleine Geräte langsam */
const MOST = 500;
interface Item { id: number }
export interface Box<T> { p: T; x: number; y: number; /** Kinder, die noch eingeklappt sind */ more: number; kids: Box<T>[]; open: boolean }

/** Verteilt die Kärtchen: Jedes steht auf halber Höhe seiner Kinder. */
export function arrange<T extends Item>(roots: T[], open: ReadonlySet<number>, kidsOf: (p: T) => T[]): { boxes: Box<T>[]; width: number; height: number } {
  const boxes: Box<T>[] = [], seen = new Set<number>();
  let y = 0, deep = 0;
  const place = (p: T, level: number): Box<T> => {
    seen.add(p.id);
    const all = kidsOf(p).filter((c) => !seen.has(c.id)), show = open.has(p.id) && boxes.length < MOST, box: Box<T> = { p, x: level * (CARD.w + CARD.gapX), y, more: show ? 0 : all.length, kids: [], open: show && all.length > 0 };
    boxes.push(box); deep = Math.max(deep, level);
    // Alle Kinder sind schon vergeben, bevor es in die Tiefe geht. Sonst stünde ein Enkel von zwei Seiten beim falschen Paar.
    if (box.open) for (const c of all) seen.add(c.id);
    if (box.open) { box.kids = all.map((c) => place(c, level + 1)); box.y = (box.kids[0].y + box.kids.at(-1)!.y) / 2; } else y += CARD.h + CARD.gapY;
    return box;
  };
  for (const r of roots) if (!seen.has(r.id)) { place(r, 0); y += CARD.gapY * 2; }
  return { boxes, width: (deep + 1) * (CARD.w + CARD.gapX) - CARD.gapX, height: Math.max(CARD.h, y - CARD.gapY * 3) };
}

/** Lage und Größe eines Kärtchens, `color` ist der Streifen links */
export const cardStyle = (b: Box<unknown>, color: string) => `left:${b.x}px;top:${b.y}px;width:${CARD.w}px;height:${CARD.h}px;--house:${color}`;
/** Runder Knopf am Kärtchen, der die nächste Generation auf- und zuklappt */
export function foldButton(b: Box<unknown>, name: string, kids: string, toggle: () => void) {
  return (b.more > 0 || b.open) && h('button', { type: 'button', class: 'fold', title: b.open ? `${kids} einklappen` : `${kids} zeigen`, 'aria-label': b.open ? `${kids} von ${name} einklappen` : `${b.more} ${kids} von ${name} zeigen`, 'aria-expanded': String(b.open), onclick: toggle }, b.open ? '−' : `+${b.more}`);
}

export function treeView<T extends Item>(label: string, card: (b: Box<T>) => HTMLElement, kidsOf: (p: T) => T[]) {
  const stage = h('div', { class: 'treestage' }), frame = h('div', { class: 'treeframe', tabindex: 0, role: 'group', 'aria-label': `${label}, mit den Pfeiltasten schieben` }, stage), out = h('output', {}, '100 %');
  const size = { w: 0, h: 0 }, PAD = 26;
  let zoom = matchMedia('(max-width: 600px)').matches ? 0.85 : 1, placed: Box<T>[] = [];
  const fit = () => { stage.style.transform = `scale(${zoom})`; stage.style.width = `${size.w}px`; stage.style.height = `${size.h}px`; stage.style.marginRight = `${size.w * (zoom - 1)}px`; stage.style.marginBottom = `${size.h * (zoom - 1)}px`; out.textContent = `${Math.round(zoom * 100)} %`; };
  /** Zoomt um einen Punkt im Fenster, ohne Angabe um die Mitte */
  const setZoom = (z: number, cx = frame.clientWidth / 2, cy = frame.clientHeight / 2) => {
    const next = Math.min(1.6, Math.max(0.2, z)), x = (frame.scrollLeft + cx) / zoom, y = (frame.scrollTop + cy) / zoom;
    zoom = next; fit();
    frame.scrollLeft = x * zoom - cx; frame.scrollTop = y * zoom - cy;
  };
  const spot = (id: number) => placed.find((b) => b.p.id === id);
  /** `center` kommt in die Mitte, `keep` bleibt an seinem Platz */
  function draw(roots: T[], open: ReadonlySet<number>, at: { center?: T; keep?: T }) {
    const was = at.keep && spot(at.keep.id), old = was && [was.x * zoom - frame.scrollLeft, was.y * zoom - frame.scrollTop], a = arrange(roots, open, kidsOf);
    placed = a.boxes; size.w = a.width + PAD * 2; size.h = a.height + PAD * 2;
    const line = placed.flatMap((b) => b.kids.map((c) => { const x = b.x + CARD.w, y = b.y + CARD.h / 2, m = x + CARD.gapX / 2 + 4; return `M${x} ${y}H${m}V${c.y + CARD.h / 2}H${c.x}`; })).join('');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('class', 'treelines'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', `0 0 ${a.width} ${a.height + 1}`); svg.style.width = `${a.width}px`; svg.style.height = `${a.height + 1}px`;
    path.setAttribute('d', line); svg.append(path);
    stage.replaceChildren(h('div', { class: 'treein', style: `left:${PAD}px;top:${PAD}px` }, svg as unknown as HTMLElement, ...placed.map(card)));
    fit();
    const mid = at.center && spot(at.center.id), same = at.keep && spot(at.keep.id);
    if (mid) { frame.scrollLeft = (mid.x + PAD + CARD.w / 2) * zoom - frame.clientWidth / 2; frame.scrollTop = (mid.y + PAD + CARD.h / 2) * zoom - frame.clientHeight / 2; }
    else if (same && old) { frame.scrollLeft = same.x * zoom - old[0]; frame.scrollTop = same.y * zoom - old[1]; }
  }

  // Ziehen mit der Maus, Strg und Mausrad oder zwei Finger zum Zoomen. Schieben mit Finger und Touchpad kann der Browser selbst.
  let drag: [number, number, number] | undefined;
  frame.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' && e.button === 0 && !(e.target as HTMLElement).closest('button')) { drag = [e.clientX, e.clientY, e.pointerId]; frame.setPointerCapture(e.pointerId); } });
  frame.addEventListener('pointermove', (e) => { if (drag?.[2] === e.pointerId) { frame.scrollLeft -= e.clientX - drag[0]; frame.scrollTop -= e.clientY - drag[1]; drag = [e.clientX, e.clientY, e.pointerId]; } });
  for (const n of ['pointerup', 'pointercancel'] as const) frame.addEventListener(n, () => { drag = undefined; });
  const place = (x: number, y: number): [number, number] => { const r = frame.getBoundingClientRect(); return [x - r.left, y - r.top]; };
  frame.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setZoom(zoom * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 160), ...place(e.clientX, e.clientY)); }, { passive: false });
  let pinch: { d: number; z: number } | undefined;
  const two = (e: TouchEvent) => { const [a, b] = [e.touches[0], e.touches[1]]; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; };
  frame.addEventListener('touchstart', (e) => { pinch = e.touches.length === 2 ? { d: two(e).d, z: zoom } : undefined; }, { passive: true });
  frame.addEventListener('touchmove', (e) => { if (!pinch || e.touches.length !== 2) return; e.preventDefault(); const t = two(e); setZoom(pinch.z * t.d / Math.max(20, pinch.d), ...place(t.x, t.y)); }, { passive: false });

  const zoomer = h('span', { class: 'zoomer', role: 'group', 'aria-label': 'Größe' }, h('button', { type: 'button', class: 'icon', 'aria-label': 'Kleiner', onclick: () => setZoom(zoom / 1.25) }, '−'), out, h('button', { type: 'button', class: 'icon', 'aria-label': 'Größer', onclick: () => setZoom(zoom * 1.25) }, '+'));
  return { frame, zoomer, draw };
}
