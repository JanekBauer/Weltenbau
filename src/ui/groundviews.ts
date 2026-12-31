/** Zeichnungen auf den Seiten der Natur: Stockwerke eines Waldes, Dünen, Schnitt durch ein Moor und durch ein Meer */
import type { Session } from '../app/session';
import { Biome } from '../core/land';
import type { Place } from '../core/places';
import { mulberry32 } from '../core/random';
import { RADIUS_KM } from '../core/sphere';
import { dot, norm, type Vec3 } from '../core/vec';
import { h, nf } from './dom';
import { DUNE_NAMES, Dune, MARSH_NAMES, Marsh, WOODS, windWay, type Bog, type Waste } from './groundtexts';

const NS = 'http://www.w3.org/2000/svg', W = 320, INK = '#46606d', SANS = '"Alegreya Sans", sans-serif';
type Attrs = Record<string, string | number>;
export const el = (tag: string, a: Attrs, text?: string) => { const e = document.createElementNS(NS, tag); for (const n in a) e.setAttribute(n, String(a[n])); if (text) e.textContent = text; return e; };
export const word = (x: number, y: number, t: string, a: Attrs = {}) => el('text', { x, y, 'font-size': 13, fill: INK, 'font-family': SANS, ...a }, t);
export const frame = (H: number, label: string) => el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label });
export const figure = (svg: Element, ...under: (Node | string)[]) => h('figure', { class: 'section' }, svg as unknown as HTMLElement, ...(under.length ? [h('figcaption', { class: 'swatches' }, ...under)] : []));
export const swatch = (color: string, t: string) => h('span', {}, h('i', { style: `background:${color}` }), t);
export const f1 = (v: number) => v.toFixed(1);

/** Bäume in ihrer wahren Höhe, daneben ein Mensch zum Vergleich */
export function woodView(biome: number, seed: number): HTMLElement[] {
  const wood = WOODS[biome];
  if (!wood) return [];
  const H = 150, B = 134, r = mulberry32(seed), most = wood.top * 1.08, y = (m: number) => B - (m / most) * (B - 8), px = (B - 8) / most, svg = frame(H, `Schnitt durch den Wald, Kronen in etwa ${wood.roof} m Höhe`);
  svg.append(el('rect', { width: W, height: B, fill: '#dfecf1' }), el('rect', { y: B, width: W, height: H - B, fill: '#6b5138' }), el('rect', { y: B - 1, width: W, height: 4, fill: biome === Biome.Nadelwald ? '#7d8a4e' : '#5d7a3c' }));
  const pine = biome === Biome.Nadelwald, dry = biome === Biome.Trockenwald || biome === Biome.Hartlaub, rainy = biome === Biome.Regenwald;
  const tree = (x: number, m: number, fir: boolean, tone: string) => {
    const top = y(m), tall = B - top, g = el('g', {});
    if (fir) { const w = Math.min(12, tall * 0.16); g.append(el('path', { d: `M${f1(x)} ${B}V${f1(top + 4)}`, stroke: '#5a4331', 'stroke-width': 1.8 })); let d = ''; for (let i = 0; i < 5; i++) { const a = top + (tall * 0.84 * i) / 5, b = top + (tall * 0.84 * (i + 1.35)) / 5, k = w * (0.35 + i * 0.16); d += `M${f1(x)} ${f1(a)}L${f1(x + k)} ${f1(b)}L${f1(x - k)} ${f1(b)}Z`; } g.append(el('path', { d, fill: tone })); }
    else { const flat = rainy || dry, cw = tall * (dry ? 0.34 : rainy ? 0.2 : 0.23), ch = tall * (flat ? (dry ? 0.17 : 0.13) : 0.3), cy = top + ch; g.append(el('path', { d: `M${f1(x - tall * 0.018 - 0.6)} ${B}L${f1(x)} ${f1(cy)}L${f1(x + tall * 0.018 + 0.6)} ${B}Z`, fill: dry ? '#8a6a4b' : '#6a503c' })); for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28 + r(); g.append(el('ellipse', { cx: f1(x + Math.cos(a) * cw * 0.5), cy: f1(cy + Math.sin(a) * ch * 0.35), rx: f1(cw * (0.5 + r() * 0.14)), ry: f1(ch * (0.55 + r() * 0.15)), fill: tone })); } }
    return g;
  };
  const tones = pine ? ['#2f5b4a', '#3c6b52', '#264d41'] : dry ? ['#8d9a4b', '#a3a957', '#78883f'] : rainy ? ['#2c6b3a', '#3c7d3f', '#1f5a35'] : ['#5d8a3f', '#73994a', '#4b7739'], tone = () => tones[Math.floor(r() * 3)], fir = () => pine || (biome === Biome.Mischwald && r() < 0.45);
  // Hinten blass, dann Riesen, Kronendach, Unterholz
  const row = (n: number, low: number, high: number, fade: number) => { for (let i = 0; i < n; i++) { const g = tree(14 + ((i + 0.2 + r() * 0.6) / n) * (W - 60), low + r() * (high - low), fir(), tone()); if (fade < 1) g.setAttribute('opacity', String(fade)); svg.append(g); } };
  row(dry ? 9 : 17, wood.roof * 0.75, wood.roof, 0.4); row(rainy ? 2 : 1, wood.top * 0.94, wood.top, 1); row(dry ? 6 : 10, wood.roof * 0.8, wood.roof * 1.05, 1); row(rainy ? 12 : 7, wood.roof * 0.18, wood.roof * 0.42, 1);
  for (let i = 0; i < (rainy ? 34 : 22); i++) { const x = r() * (W - 34), t = 1 + r() * 2.2; svg.append(el('ellipse', { cx: f1(x), cy: f1(B - t * px * 0.4), rx: f1(1.5 + t * px * 0.8), ry: f1(Math.max(1, t * px * 0.55)), fill: tone() })); }
  svg.append(el('rect', { x: W - 34, width: 34, height: B, fill: '#dfecf1' }));
  const step = wood.top > 45 ? 20 : wood.top > 20 ? 10 : 5;
  for (let m = step; m <= wood.top; m += step) svg.append(el('path', { d: `M${W - 34} ${f1(y(m))}h5`, stroke: INK, 'stroke-width': 1 }), word(W - 2, y(m) + 4, `${m} m`, { 'text-anchor': 'end' }));
  const man = 1.75 * px, x = W - 42; svg.append(el('circle', { cx: x, cy: f1(B - man), r: f1(Math.max(1.3, man * 0.16)), fill: '#a3195b' }), el('path', { d: `M${x} ${B}V${f1(B - man * 0.8)}`, stroke: '#a3195b', 'stroke-width': f1(Math.max(1.6, man * 0.26)), 'stroke-linecap': 'round' }));
  return [figure(svg, swatch('#a3195b', 'Mensch zum Vergleich'))];
}

/** Dünen von oben, Wind wie auf der Karte, darunter woraus der Boden besteht */
export function wasteView(x: Waste, seed: number): HTMLElement[] {
  const H = 124, B = 92, r = mulberry32(seed), svg = frame(H, `${DUNE_NAMES[x.dune]} von oben, der Wind weht nach ${windWay(x)}`), id = `sand${seed}`, clip = el('clipPath', { id }), deg = (-x.wind * 180) / Math.PI;
  clip.append(el('rect', { width: W, height: B })); svg.append(clip, el('rect', { width: W, height: B, fill: x.dune === Dune.Sichel ? '#d3b78c' : '#e6c98f' }));
  const g = el('g', { 'clip-path': `url(#${id})` }), turn = el('g', { transform: `translate(${W / 2} ${B / 2}) rotate(${f1(deg)})` }), light = '#f4dfae', dark = '#b58a50';
  // Im gedrehten Bild weht der Wind immer nach rechts
  const R = 175;
  if (x.dune === Dune.Sichel) for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) { const a = i * 30 + (j % 2) * 15 + r() * 10, b = j * 30 + r() * 10, k = 6 + r() * 6; if (r() < 0.25) continue; turn.append(el('path', { d: `M${f1(a - k)} ${f1(b)}Q${f1(a - k * 0.7)} ${f1(b - k)} ${f1(a + k)} ${f1(b - k)}Q${f1(a)} ${f1(b - k * 0.4)} ${f1(a)} ${f1(b)}Q${f1(a)} ${f1(b + k * 0.4)} ${f1(a + k)} ${f1(b + k)}Q${f1(a - k * 0.7)} ${f1(b + k)} ${f1(a - k)} ${f1(b)}Z`, fill: light }), el('path', { d: `M${f1(a + k)} ${f1(b - k)}Q${f1(a)} ${f1(b - k * 0.4)} ${f1(a)} ${f1(b)}Q${f1(a)} ${f1(b + k * 0.4)} ${f1(a + k)} ${f1(b + k)}`, fill: dark, opacity: 0.75 })); }
  else if (x.dune === Dune.Stern) for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const a = i * 38 + (j % 2) * 19 + r() * 8, b = j * 34 + r() * 8, k = 15 + r() * 6, n = 3 + Math.floor(r() * 3), z = r() * 6.28; turn.append(el('circle', { cx: f1(a), cy: f1(b), r: f1(k * 0.62), fill: light, opacity: 0.7 })); for (let q = 0; q < n; q++) { const w = z + (q / n) * 6.28 + r() * 0.4, u = w + 0.5; turn.append(el('path', { d: `M${f1(a)} ${f1(b)}Q${f1(a + Math.cos(u) * k * 0.6)} ${f1(b + Math.sin(u) * k * 0.6)} ${f1(a + Math.cos(w) * k)} ${f1(b + Math.sin(w) * k)}`, fill: 'none', stroke: dark, 'stroke-width': 2.2, 'stroke-linecap': 'round' })); } }
  else { const along = x.dune === Dune.Laengs, gap = along ? 17 : 21; for (let i = -Math.ceil(R / gap); i <= R / gap; i++) { let up = '', back = ''; const p1 = r() * 6, p2 = r() * 6; for (let q = -R; q <= R; q += 6) { const v = i * gap + Math.sin(q / 23 + p1) * (along ? 1.6 : 4) + Math.sin(q / 9 + p2) * (along ? 0.6 : 1.6), t = along ? 4 : 6.5, P = (m: number) => (along ? `${q} ${f1(m)}` : `${f1(m)} ${q}`); up += `${up ? 'L' : 'M'}${P(v)}`; back = `L${P(v + t)}${back}`; } turn.append(el('path', { d: `${up}${back}Z`, fill: dark, opacity: 0.6 }), el('path', { d: up, fill: 'none', stroke: light, 'stroke-width': 2.4 })); } }
  g.append(turn); svg.append(g);
  const cx = W - 30, cy = 26; svg.append(el('circle', { cx, cy, r: 19, fill: '#f7fafb', opacity: 0.92 }), el('path', { d: 'M-12 0H8M2 -6L9 0L2 6', transform: `translate(${cx} ${cy}) rotate(${f1(deg)})`, fill: 'none', stroke: '#142f3f', 'stroke-width': 2.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), word(cx, cy + 33, 'Wind', { 'text-anchor': 'middle', fill: '#3d2a18', stroke: '#e6c98f', 'stroke-width': 3, 'paint-order': 'stroke' }));
  const parts: [string, number, string][] = [['Sand', x.sand, '#e6c98f'], ['Kies', x.gravel, '#b59f80'], ['Fels', x.stone, '#7d6a5a']]; let at = 0;
  for (const [, v, c] of parts) { svg.append(el('rect', { x: f1(at), y: B + 8, width: f1(v * W), height: 20, fill: c })); at += v * W; }
  return [figure(svg, ...parts.map(([t, , c]) => swatch(c, t)))];
}

/** Schnitt durch den Boden eines Moors: oben die Pflanzen von heute, unten die ältesten */
export function bogView(x: Bog, seed: number): HTMLElement[] {
  if (x.peat < 1) return [];
  const H = 140, T = 34, deep = 78, r = mulberry32(seed), svg = frame(H, `Schnitt durch ${MARSH_NAMES[x.kind]}, ${nf.format(+x.peat.toPrecision(2))} m Torf`), hump = x.kind === Marsh.Hochmoor ? 10 : 0, right = W - 90, up = (q: number) => T - Math.sin((q / right) * Math.PI) * hump;
  const line = (d: number) => { let p = ''; for (let q = 0; q <= right; q += 10) p += `${p ? 'L' : 'M'}${q} ${f1(up(q) + d + (d ? Math.sin(q / 31 + d) * 1.5 : 0))}`; return p; };
  svg.append(el('rect', { width: right, height: H, fill: '#dfecf1' }));
  ['#8a6a3d', '#73532f', '#5b4027', '#45301f', '#33241a'].forEach((c, i) => svg.append(el('path', { d: `${line((deep * i) / 5)}V${H}H0Z`, fill: c })));
  svg.append(el('path', { d: `M0 ${T + deep}H${right}V${H}H0Z`, fill: x.kind === Marsh.Frost ? '#b9cfd8' : '#a99a86' }), el('path', { d: line(1.5), fill: 'none', stroke: '#7c9a3e', 'stroke-width': 5 }));
  for (let i = 0; i < 6; i++) { const q = 20 + r() * (right - 50), d = T + 14 + r() * (deep - 26); svg.append(el('path', { d: `M${f1(q)} ${f1(d)}l${f1(10 + r() * 14)} ${f1(-3 + r() * 6)}`, stroke: '#a98558', 'stroke-width': 2.2, 'stroke-linecap': 'round' })); }
  for (const q of [0.3, 0.72]) { const c = q * right, v = up(c); svg.append(el('ellipse', { cx: f1(c), cy: f1(v + 1), rx: 15, ry: 3.4, fill: '#3f7391' })); }
  const wet = x.kind === Marsh.Sumpfwald || x.kind === Marsh.Mangrove;
  for (let i = 0; i < (wet ? 11 : 16); i++) { const q = 6 + r() * (right - 12), v = up(q); if (wet) svg.append(el('path', { d: `M${f1(q)} ${f1(v)}V${f1(v - 18)}M${f1(q - 4)} ${f1(v + 1)}Q${f1(q - 2)} ${f1(v - 7)} ${f1(q)} ${f1(v - 9)}Q${f1(q + 2)} ${f1(v - 7)} ${f1(q + 4)} ${f1(v + 1)}`, fill: 'none', stroke: '#5a4331', 'stroke-width': 1.3 }), el('ellipse', { cx: f1(q), cy: f1(v - 21), rx: 8, ry: 5, fill: '#3c7d3f' })); else svg.append(el('path', { d: `M${f1(q)} ${f1(v)}l-3 -9M${f1(q)} ${f1(v)}l0 -12M${f1(q)} ${f1(v)}l3 -8`, stroke: '#6f7f36', 'stroke-width': 1.3, 'stroke-linecap': 'round' })); }
  const mark = (y: number, a: string) => svg.append(el('path', { d: `M${right} ${y}h6`, stroke: INK }), word(right + 10, y + 4, a));
  mark(T, 'heute'); mark(T + deep / 2, `vor ${nf.format(x.age / 2)} J.`); mark(T + deep - 2, `vor ${nf.format(x.age)} J.`); svg.append(word(8, H - 9, x.kind === Marsh.Frost ? 'gefrorener Boden' : 'Lehm und Ton', { fill: '#2c241c' }));
  return [figure(svg)];
}

/** Tiefe quer durch das Meer, entlang seiner längsten Achse. Ein Zug darüber zeigt jede Stelle auf der Karte. */
export function seaProfile(s: Session, p: Place): { km: number; deep: number; at: Vec3 }[] {
  if (p.path.length < 2) return [];
  const S = s.sphere, H = s.world.f.height, sea = s.world.sea, step = Math.max(20, S.spacingKm * 0.5), out: { km: number; deep: number; at: Vec3 }[] = [];
  const read = (d: Vec3) => { const c = S.locate(...d), sharp = (RADIUS_KM / S.spacingKm) ** 2 * 1.5; let v = 0, w = 0; for (const m of [c, ...S.nb.subarray(S.off[c], S.off[c + 1])]) { const g = Math.exp((dot(S.at(m), d) - 1) * sharp); v += g * H[m]; w += g; } return sea - v / w; };
  const mix = (a: Vec3, b: Vec3, t: number) => norm([0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t) as Vec3), far = (a: Vec3, b: Vec3) => RADIUS_KM * Math.acos(Math.min(1, dot(a, b)));
  // Über beide Enden hinaus, bis Land kommt
  const reach = (a: Vec3, b: Vec3) => { const ext: Vec3[] = [], k = step / Math.max(1, far(a, b)); for (let i = 1; i < 60; i++) { const d = mix(b, [2 * b[0] - a[0], 2 * b[1] - a[1], 2 * b[2] - a[2]], i * k); ext.push(d); if (read(d) < 0) break; } return ext.length < 59 ? ext : []; };
  const n = p.path.length, line = [...reach(p.path[1], p.path[0]).reverse(), ...p.path, ...reach(p.path[n - 2], p.path[n - 1])];
  let km = 0;
  for (let i = 0; i < line.length; i++) { if (i) { const long = far(line[i - 1], line[i]), parts = Math.max(1, Math.round(long / step)); for (let q = 1; q < parts; q++) { const at = mix(line[i - 1], line[i], q / parts); out.push({ km: km + (long * q) / parts, deep: read(at), at }); } km += long; } out.push({ km, deep: read(line[i]), at: line[i] }); }
  return out;
}
export function seaView(s: Session, p: Place, mark: (d: Vec3) => void): HTMLElement[] {
  const run = seaProfile(s, p), long = run[run.length - 1]?.km ?? 0, most = Math.max(...run.map((q) => q.deep));
  if (run.length < 5 || most < 20) return [];
  const H = 128, T = 16, B = 108, svg = frame(H, `Schnitt durch das Meer, bis ${nf.format(Math.round(most / 10) * 10)} m tief`), x = (km: number) => (km / long) * W, y = (d: number) => T + Math.max(-0.12, d / most) * (B - T), id = `tief${p.id}`, fade = el('linearGradient', { id, x1: 0, x2: 0, y1: 0, y2: 1 });
  fade.append(el('stop', { offset: 0, 'stop-color': '#7dbbd6' }), el('stop', { offset: Math.min(0.9, 1000 / most), 'stop-color': '#2f6f9c' }), el('stop', { offset: 1, 'stop-color': '#143a5c' })); svg.append(fade, el('rect', { width: W, height: T, fill: '#eaf2f5' }), el('rect', { y: T, width: W, height: B - T + 4, fill: `url(#${id})` }));
  svg.append(el('path', { d: `M0 ${H}${run.map((q) => `L${f1(x(q.km))} ${f1(y(q.deep))}`).join('')}V${H}Z`, fill: '#8b7a68', stroke: '#4b4038', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }));
  const step = [50, 100, 200, 500, 1000, 2000, 3000].find((v) => most / v < 4.5) ?? 3000;
  for (let d = step; d < most; d += step) svg.append(el('path', { d: `M0 ${f1(y(d))}H${W}`, stroke: '#ffffff', 'stroke-width': 0.6, opacity: 0.35 }), word(3, y(d) - 2, `${nf.format(d)} m`, { fill: '#ffffff', 'font-size': 11, stroke: '#1d3f58', 'stroke-width': 2, 'paint-order': 'stroke' }));
  const pin = el('path', { stroke: '#a3195b', 'stroke-width': 2 }), slide = h('input', { type: 'range', min: 0, max: run.length - 1, value: run.reduce((a, q, i) => (q.deep > run[a].deep ? i : a), 0), 'aria-label': 'Stelle im Meer' }) as HTMLInputElement, say = h('p', { class: 'reading', 'aria-live': 'polite' });
  svg.append(pin);
  const show = (move: boolean) => { const q = run[+slide.value]; pin.setAttribute('d', `M${f1(x(q.km))} ${T - 8}V${f1(Math.max(T, y(q.deep)))}`); say.replaceChildren(h('strong', {}, q.deep < 0 ? `Kilometer ${nf.format(Math.round(q.km))}: Land` : `Kilometer ${nf.format(Math.round(q.km))}: ${nf.format(Math.round(q.deep / 10) * 10)} m tief`), h('span', {}, q.deep < 0 ? 'Hier ragt eine Insel oder die Küste auf.' : q.deep < 200 ? 'Schelf: Das Sonnenlicht reicht oft bis zum Grund.' : q.deep < 1000 ? 'Dämmerzone: Nur noch ein blauer Schimmer kommt an.' : q.deep < 6000 ? `Völlig dunkel, am Grund drücken ${nf.format(Math.round(q.deep / 100) * 10)} bar.` : `Tiefseegraben, am Grund drücken ${nf.format(Math.round(q.deep / 100) * 10)} bar.`)); if (move) mark(q.at); };
  slide.addEventListener('input', () => show(true));
  const pull = (e: PointerEvent) => { const b = svg.getBoundingClientRect(), km = ((e.clientX - b.left) / b.width) * long; slide.value = String(run.reduce((a, q, i) => (Math.abs(q.km - km) < Math.abs(run[a].km - km) ? i : a), 0)); show(true); };
  svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture((e as PointerEvent).pointerId); pull(e as PointerEvent); }); svg.addEventListener('pointermove', (e) => { if ((e as PointerEvent).buttons) pull(e as PointerEvent); });
  show(false);
  return [h('h3', {}, run[0].deep < 0 && run[run.length - 1].deep < 0 ? 'Von Küste zu Küste' : 'Quer durch das Meer'), h('div', { class: 'course' }, say, figure(svg), slide)];
}
