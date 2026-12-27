/** Stammbaum zum Schieben, Zoomen und Aufklappen. Die Ältesten stehen links, ihre Nachkommen rechts davon. */
import type { Annals } from '../core/history/annals';
import { fullName, living, type Person } from '../core/history/persons';
import { dialog } from './dialogs';
import { h } from './dom';
import { portrait } from './portrait';
import { alive, type Open } from './storytext';

/** Maße eines Kärtchens und die Abstände dazwischen */
export const CARD = { w: 212, h: 64, gapX: 40, gapY: 10 };
/** Mehr Kärtchen auf einmal machen kleine Geräte langsam */
const MOST = 500;
export interface Box { p: Person; x: number; y: number; /** Kinder, die noch eingeklappt sind */ more: number; kids: Box[]; open: boolean }

/** Verteilt die Kärtchen: Jede Person steht auf halber Höhe ihrer Kinder. */
export function arrange(roots: Person[], open: ReadonlySet<number>, kidsOf: (p: Person) => Person[]): { boxes: Box[]; width: number; height: number } {
  const boxes: Box[] = [], seen = new Set<number>();
  let y = 0, deep = 0;
  const place = (p: Person, level: number): Box => {
    seen.add(p.id);
    const all = kidsOf(p).filter((c) => !seen.has(c.id)), show = open.has(p.id) && boxes.length < MOST, box: Box = { p, x: level * (CARD.w + CARD.gapX), y, more: show ? 0 : all.length, kids: [], open: show && all.length > 0 };
    boxes.push(box); deep = Math.max(deep, level);
    // Alle Kinder sind schon vergeben, bevor es in die Tiefe geht. Sonst stünde ein Enkel von zwei Seiten beim falschen Paar.
    if (box.open) for (const c of all) seen.add(c.id);
    if (box.open) { box.kids = all.map((c) => place(c, level + 1)); box.y = (box.kids[0].y + box.kids.at(-1)!.y) / 2; } else y += CARD.h + CARD.gapY;
    return box;
  };
  for (const r of roots) if (!seen.has(r.id)) { place(r, 0); y += CARD.gapY * 2; }
  return { boxes, width: (deep + 1) * (CARD.w + CARD.gapX) - CARD.gapX, height: Math.max(CARD.h, y - CARD.gapY * 3) };
}

/** Elternteil, über den die Linie weitergeht: aus demselben Haus, sonst der bekannte */
export const lineUp = (N: Annals, p: Person): Person | undefined => { const both = [N.get(p.dad), N.get(p.mom)].filter((x): x is Person => !!x); return both.find((x) => x.house === p.house) ?? both[0]; };

export function treeDialog(N: Annals, start: { person?: number; house?: number }, visit: Open) {
  const A = N.A, open = new Set<number>();
  let house = start.house, focus = N.get(start.person), roots: Person[] = [], zoom = 1;
  const stage = h('div', { class: 'treestage' }), frame = h('div', { class: 'treeframe', tabindex: 0, role: 'group', 'aria-label': 'Stammbaum, mit den Pfeiltasten schieben' }, stage), bar = h('div', { class: 'row treebar' }), out = h('output', {}, '100 %');
  const kidsOf = (p: Person) => (house === undefined ? N.kidsOf(p) : N.kidsOf(p).filter((c) => c.house === house));

  /** Rund um eine Person: zwei Generationen zurück, eine voraus */
  const around = (p: Person) => {
    house = undefined; focus = p; open.clear(); open.add(p.id);
    let top = p;
    for (let i = 0; i < 2; i++) { const up = lineUp(N, top); if (!up) break; top = up; open.add(up.id); }
    roots = [top];
  };
  /** Das ganze Haus, aufgeklappt überall dort, wo es zu einem Thron führt */
  const whole = (id: number) => {
    house = id; open.clear();
    const all = N.members(id), mine = new Set(all.map((p) => p.id)), starts = all.filter((p) => !(p.dad !== undefined && mine.has(p.dad)) && !(p.mom !== undefined && mine.has(p.mom)));
    const has = new Map<number, boolean>(), leads = (p: Person): boolean => { const known = has.get(p.id); if (known !== undefined) return known; has.set(p.id, false); let any = false; for (const c of kidsOf(p)) if (leads(c)) any = true; if (any) open.add(p.id); const v = any || !!p.sits?.length; has.set(p.id, v); return v; };
    for (const p of starts) leads(p);
    const major = starts.filter((p) => kidsOf(p).length || p.sits?.length || p === focus);
    roots = (major.length ? major : starts).slice(0, 60);
    if (!all.some((p) => p.sits?.length)) for (const p of roots) open.add(p.id);
    if (focus?.house !== id) focus = N.thronesOf(id).filter((t) => t.to === undefined && living(t.p) && alive(A.realms[t.realm])).at(-1)?.p ?? N.thronesOf(id).at(-1)?.p ?? roots[0];
    // Die gezeigte Person soll auch zu sehen sein, wenn sie abseits der Thronfolge steht
    for (let p = focus && lineUp(N, focus); p && p.house === id; p = lineUp(N, p)) open.add(p.id);
  };

  const card = (b: Box) => {
    const p = b.p, mate = N.get(p.mate), up = roots.includes(p) && house === undefined ? lineUp(N, p) : undefined;
    return h('div', { class: `card${p.sits?.length ? ' crowned' : ''}${living(p) ? '' : ' gone'}${p === focus ? ' here' : ''}`, style: `left:${b.x}px;top:${b.y}px;width:${CARD.w}px;height:${CARD.h}px;--house:${A.houses?.[p.house]?.color ?? '#46606d'}` },
      h('button', { type: 'button', class: 'open', title: `${fullName(p)}: Seite öffnen`, ...(p === focus ? { 'aria-current': 'true' } : {}), onclick: () => { d.close(); visit({ kind: 'person', id: p.id }); } }, portrait(A, p, 44), h('span', {}, h('b', {}, fullName(p)), h('small', {}, p.died === undefined ? `geboren ${p.born < 1 ? 'vor Jahr 1' : p.born}` : `${p.born < 1 ? 'vor 1' : p.born} bis ${p.died}`))),
      mate && h('button', { type: 'button', class: 'mate', title: `Stammbaum von ${fullName(mate)}`, onclick: () => { around(mate); draw(true); } }, `⚭ ${fullName(mate)}`),
      up && h('button', { type: 'button', class: 'fold up', title: 'Eltern zeigen', 'aria-label': `Eltern von ${fullName(p)} zeigen`, onclick: () => { roots = [up]; open.add(up.id); draw(false, p); } }, '‹'),
      (b.more > 0 || b.open) && h('button', { type: 'button', class: 'fold', title: b.open ? 'Kinder einklappen' : 'Kinder zeigen', 'aria-label': b.open ? `Kinder von ${fullName(p)} einklappen` : `${b.more} Kinder von ${fullName(p)} zeigen`, 'aria-expanded': String(b.open), onclick: () => { if (b.open) open.delete(p.id); else open.add(p.id); draw(false, p); } }, b.open ? '−' : `+${b.more}`));
  };
  const size = { w: 0, h: 0 }, PAD = 26;
  const fit = () => { stage.style.transform = `scale(${zoom})`; stage.style.width = `${size.w}px`; stage.style.height = `${size.h}px`; stage.style.marginRight = `${size.w * (zoom - 1)}px`; stage.style.marginBottom = `${size.h * (zoom - 1)}px`; out.textContent = `${Math.round(zoom * 100)} %`; };
  /** Zoomt um einen Punkt im Fenster, ohne Angabe um die Mitte */
  const setZoom = (z: number, cx = frame.clientWidth / 2, cy = frame.clientHeight / 2) => {
    const next = Math.min(1.6, Math.max(0.2, z)), x = (frame.scrollLeft + cx) / zoom, y = (frame.scrollTop + cy) / zoom;
    zoom = next; fit();
    frame.scrollLeft = x * zoom - cx; frame.scrollTop = y * zoom - cy;
  };
  let placed: Box[] = [];
  const spot = (p: Person) => placed.find((b) => b.p === p);
  /** `center`: die gewählte Person in die Mitte holen, sonst bleibt `keep` an seinem Platz */
  function draw(center: boolean, keep?: Person) {
    const was = keep && spot(keep), at = was && [was.x * zoom - frame.scrollLeft, was.y * zoom - frame.scrollTop], a = arrange(roots, open, kidsOf);
    placed = a.boxes; size.w = a.width + PAD * 2; size.h = a.height + PAD * 2;
    const line = placed.flatMap((b) => b.kids.map((c) => { const x = b.x + CARD.w, y = b.y + CARD.h / 2, m = x + CARD.gapX / 2 + 4; return `M${x} ${y}H${m}V${c.y + CARD.h / 2}H${c.x}`; })).join('');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.setAttribute('class', 'treelines'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('viewBox', `0 0 ${a.width} ${a.height + 1}`); svg.style.width = `${a.width}px`; svg.style.height = `${a.height + 1}px`;
    path.setAttribute('d', line); svg.append(path);
    stage.replaceChildren(h('div', { class: 'treein', style: `left:${PAD}px;top:${PAD}px` }, svg as unknown as HTMLElement, ...placed.map(card)));
    title.textContent = house === undefined ? `Familie von ${focus ? fullName(focus) : ''}` : `Haus ${A.houses![house].name}`;
    const own = focus && A.houses?.[focus.house];
    bar.replaceChildren(...(house === undefined ? [own && !own.low ? h('button', { type: 'button', class: 'toggle', onclick: () => { whole(own.id); draw(true); } }, `Ganzes Haus ${own.name}`) : ''] : [focus ? h('button', { type: 'button', class: 'toggle', onclick: () => { around(focus!); draw(true); } }, 'Nur nahe Familie') : '']),
      h('span', { class: 'zoomer', role: 'group', 'aria-label': 'Größe' }, h('button', { type: 'button', class: 'icon', 'aria-label': 'Kleiner', onclick: () => setZoom(zoom / 1.25) }, '−'), out, h('button', { type: 'button', class: 'icon', 'aria-label': 'Größer', onclick: () => setZoom(zoom * 1.25) }, '+')));
    fit();
    const b = center && focus ? spot(focus) : keep && spot(keep);
    if (b && center) { frame.scrollLeft = (b.x + PAD + CARD.w / 2) * zoom - frame.clientWidth / 2; frame.scrollTop = (b.y + PAD + CARD.h / 2) * zoom - frame.clientHeight / 2; }
    else if (b && at) { frame.scrollLeft = b.x * zoom - at[0]; frame.scrollTop = b.y * zoom - at[1]; }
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

  if (house !== undefined) whole(house); else if (focus) around(focus);
  const d = dialog('Stammbaum', bar, frame), title = d.querySelector('h2')!;
  d.classList.add('wide', 'tree');
  if (matchMedia('(max-width: 600px)').matches) zoom = 0.85;
  draw(true);
}
