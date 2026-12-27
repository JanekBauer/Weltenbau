import { nf } from './dom';

export interface Part { name: string; color?: string; value: number }
/** Eine Zahlentafel: heutiger Wert je Teil und, wo es ihn gibt, der Verlauf. */
export interface Table {
  title: string;
  unit: string;
  parts: Part[];
  /** Zeitpunkte; `lines[teil][i]` ist der Wert zum Zeitpunkt `times[i]` */
  times?: number[];
  lines?: number[][];
  timeText?: (t: number) => string;
  /** false, wenn die Teile keine Summe ergeben, die etwas bedeutet (zum Beispiel Preise) */
  whole?: boolean;
}
export type Kind = 'balken' | 'kreis' | 'linien' | 'anteile';
export const KINDS: [Kind, string][] = [['balken', 'Balken'], ['kreis', 'Kreis'], ['linien', 'Verlauf'], ['anteile', 'Anteile']];
export const fits = (k: Kind, t: Table) => (k === 'balken' ? true : k === 'kreis' ? t.whole !== false : (t.times?.length ?? 0) > 1 && (k === 'linien' || t.whole !== false));

/** Feste Reihenfolge, auch bei Farbenblindheit unterscheidbar. Die neunte Reihe wird „Übrige“. */
const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
const REST = '#8b9ba2', INK = '#14303f', SOFT = '#46606d', GRID = '#dbe5e8', AXIS = '#b9cdd3', PAPER = '#f7fafa';
const NS = 'http://www.w3.org/2000/svg';
const FONT = '"Alegreya Sans", "Segoe UI", sans-serif';

export const short = (v: number) => {
  const a = Math.abs(v);
  return a >= 1e9 ? `${nf.format(+(v / 1e9).toPrecision(3))} Mrd.` : a >= 1e6 ? `${nf.format(+(v / 1e6).toPrecision(3))} Mio.` : a >= 1e4 ? `${nf.format(Math.round(v / 1e3))} Tsd.` : a >= 100 ? nf.format(Math.round(v)) : nf.format(+v.toPrecision(2));
};
const withUnit = (v: number, unit: string) => (unit ? `${short(v)} ${unit}` : short(v));

function el(tag: string, at: Record<string, string | number>, text?: string): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v));
  if (text !== undefined) e.textContent = text;
  return e;
}
/** Behält die größten Teile, der Rest wird zusammengefasst. Die Farbe hängt am Teil, nicht an seinem Rang. */
export function fold(t: Table, most: number): Table {
  const parts = t.parts.map((p, i) => ({ ...p, color: p.color ?? COLORS[i] ?? REST, i }));
  const size = (i: number) => Math.max(t.parts[i].value, ...(t.lines?.[i] ?? []));
  const rank = parts.filter((p) => size(p.i) > 0).sort((a, b) => size(b.i) - size(a.i)), keep = rank.length > most ? rank.slice(0, most - 1) : rank, rest = rank.slice(keep.length);
  keep.sort((a, b) => b.value - a.value);
  const out: Table = { ...t, parts: keep.map(({ name, color, value }) => ({ name, color, value })), lines: t.lines && keep.map((p) => t.lines![p.i]) };
  if (rest.length && t.whole !== false) {
    out.parts.push({ name: 'Übrige', color: REST, value: rest.reduce((a, p) => a + p.value, 0) });
    out.lines?.push(t.times!.map((_, k) => rest.reduce((a, p) => a + t.lines![p.i][k], 0)));
  }
  return out;
}
/** Runde Schritte für die Achse */
function steps(max: number, count: number): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].find((m) => m * p >= raw)! * p, out = [];
  for (let v = 0; v < max + s * 0.999; v += s) out.push(v);
  return out;
}

export type Hover = (e: PointerEvent | null, lines: [string | undefined, string, string][], head?: string) => void;

/** Zeichnet die Tafel als SVG in der angegebenen Breite. */
export function chart(kind: Kind, full: Table, w: number, hover: Hover): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', full.title);
  const text = (x: number, y: number, s: string, at: Record<string, string | number> = {}) => el('text', { x, y, fill: INK, 'font-size': 16, 'font-family': FONT, stroke: 'none', ...at }, s);
  const size = (h: number) => { svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.setAttribute('width', String(w)); svg.setAttribute('height', String(h)); };
  const watch = (e: SVGElement, p: Part, sum: number) => {
    const show = (ev: PointerEvent) => hover(ev, [[p.color, p.name, withUnit(p.value, full.unit)], ...(sum ? [[undefined, 'Anteil', `${nf.format(+((p.value / sum) * 100).toFixed(1))} %`] as [undefined, string, string]] : [])]);
    e.addEventListener('pointermove', show as EventListener); e.addEventListener('pointerdown', show as EventListener); e.addEventListener('pointerleave', () => hover(null, []));
  };

  if (kind === 'balken') {
    const t = fold(full, 16), row = 34, left = Math.min(190, w * 0.36), max = Math.max(...t.parts.map((p) => p.value), 1e-9), sum = full.whole === false ? 0 : t.parts.reduce((a, p) => a + p.value, 0), room = w - left - 116;
    size(Math.max(60, t.parts.length * row + 8));
    t.parts.forEach((p, i) => {
      const y = i * row + 4, l = Math.max(1, (p.value / max) * room), r = Math.min(4, l / 2);
      const name = p.name.length * 8 > left - 14 ? p.name.slice(0, Math.floor((left - 14) / 8)) + '…' : p.name;
      svg.append(text(left - 10, y + 18, name, { 'text-anchor': 'end' }));
      svg.append(el('path', { d: `M${left} ${y + 3}h${l - r}a${r} ${r} 0 01${r} ${r}v${20 - 2 * r}a${r} ${r} 0 01${-r} ${r}h${-(l - r)}z`, fill: p.color!, stroke: 'none' }));
      svg.append(text(left + l + 8, y + 18, withUnit(p.value, full.unit), { fill: SOFT }));
      const hit = el('rect', { x: 0, y, width: w, height: row, fill: 'transparent', stroke: 'none' });
      watch(hit, p, sum); svg.append(hit);
    });
    return svg;
  }
  if (kind === 'kreis') {
    const t = fold(full, 8), sum = t.parts.reduce((a, p) => a + p.value, 0) || 1, wide = w > 520, R = Math.min(wide ? w * 0.24 : w * 0.38, 150), cx = wide ? R + 20 : w / 2, cy = R + 12;
    let a = -Math.PI / 2;
    for (const p of t.parts) {
      const b = a + (p.value / sum) * Math.PI * 2 * 0.99999, at = (x: number) => `${cx + R * Math.cos(x)} ${cy + R * Math.sin(x)}`;
      const slice = el('path', { d: `M${cx} ${cy}L${at(a)}A${R} ${R} 0 ${b - a > Math.PI ? 1 : 0} 1 ${at(b)}z`, fill: p.color!, stroke: PAPER, 'stroke-width': 2 });
      watch(slice, p, sum); svg.append(slice);
      a = b;
    }
    const x0 = wide ? cx + R + 40 : 12, y0 = wide ? Math.max(24, cy - t.parts.length * 14 + 6) : 2 * R + 46;
    t.parts.forEach((p, i) => {
      const y = y0 + i * 28;
      svg.append(el('rect', { x: x0, y: y - 12, width: 14, height: 14, rx: 2, fill: p.color!, stroke: 'none' }), text(x0 + 24, y, p.name), text(w - 8, y, `${nf.format(+((p.value / sum) * 100).toFixed(1))} %`, { 'text-anchor': 'end', 'font-weight': 500 }));
    });
    size(Math.max(2 * R + 24, y0 + t.parts.length * 28 - 6));
    return svg;
  }
  // Verlauf und Anteile
  const t = fold(full, 8), T = t.times!, L = t.lines!, h = Math.max(230, Math.min(330, w * 0.5)), left = 74, right = 14, top = 12, stacked = kind === 'anteile';
  const sums = T.map((_, i) => L.reduce((a, l) => a + l[i], 0) || 1), max = stacked ? 1 : Math.max(...L.flat(), 1e-9), ticks = stacked ? [0, 0.25, 0.5, 0.75, 1] : steps(max, 4), hi = ticks.at(-1)!;
  const X = (i: number) => left + ((T[i] - T[0]) / (T.at(-1)! - T[0] || 1)) * (w - left - right), Y = (v: number) => top + (1 - v / hi) * (h - top - 30);
  for (const v of ticks) svg.append(el('path', { d: `M${left} ${Y(v)}H${w - right}`, stroke: v ? GRID : AXIS, 'stroke-width': 1, fill: 'none' }), text(left - 8, Y(v) + 5, stacked ? `${v * 100} %` : short(v), { 'text-anchor': 'end', fill: SOFT, 'font-size': 15 }));
  const tt = t.timeText ?? String, span = T.at(-1)! - T[0], marks = w > 520 ? 5 : 2;
  for (let k = 0; k < marks; k++) {
    const v = T[0] + (span * k) / (marks - 1);
    svg.append(text(left + (k / (marks - 1)) * (w - left - right), h - 8, tt(Math.round(v)), { 'text-anchor': k === 0 ? 'start' : k === marks - 1 ? 'end' : 'middle', fill: SOFT, 'font-size': 15 }));
  }
  if (stacked) {
    const base = T.map(() => 0);
    L.forEach((l, p) => {
      const lower = T.map((_, i) => `${X(i)} ${Y(base[i])}`);
      T.forEach((_, i) => { base[i] += l[i] / sums[i]; });
      svg.append(el('path', { d: `M${T.map((_, i) => `${X(i)} ${Y(base[i])}`).join('L')}L${lower.reverse().join('L')}z`, fill: t.parts[p].color!, stroke: PAPER, 'stroke-width': 1.5 }));
    });
  } else L.forEach((l, p) => svg.append(el('path', { d: `M${l.map((v, i) => `${X(i)} ${Y(v)}`).join('L')}`, fill: 'none', stroke: t.parts[p].color!, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })));
  let y = h + 18, x = 12;
  t.parts.forEach((p) => {
    const l = 24 + p.name.length * 8.2 + 18;
    if (x + l > w && x > 12) { x = 12; y += 26; }
    svg.append(el('rect', { x, y: y - 11, width: 14, height: 14, rx: 2, fill: p.color!, stroke: 'none' }), text(x + 21, y + 1, p.name));
    x += l;
  });
  size(y + 12);
  const cross = el('path', { d: '', stroke: INK, 'stroke-width': 1, fill: 'none', opacity: 0.55 }), hit = el('rect', { x: left, y: 0, width: w - left - right, height: h - 26, fill: 'transparent', stroke: 'none' });
  const move = (ev: PointerEvent) => {
    const box = svg.getBoundingClientRect(), px = ((ev.clientX - box.left) / box.width) * w;
    let i = 0;
    for (let k = 1; k < T.length; k++) if (Math.abs(X(k) - px) < Math.abs(X(i) - px)) i = k;
    cross.setAttribute('d', `M${X(i)} ${top}V${h - 30}`);
    hover(ev, t.parts.map((p, k) => [p.color, p.name, stacked ? `${nf.format(+((L[k][i] / sums[i]) * 100).toFixed(1))} %` : withUnit(L[k][i], full.unit)]), tt(T[i]));
  };
  hit.addEventListener('pointermove', move as EventListener); hit.addEventListener('pointerdown', move as EventListener);
  hit.addEventListener('pointerleave', () => { cross.setAttribute('d', ''); hover(null, []); });
  svg.append(cross, hit);
  return svg;
}

/** Das Diagramm mit Titel als PNG in doppelter Größe */
export async function chartImage(svg: SVGSVGElement, title: string): Promise<Blob> {
  const w = +svg.getAttribute('width')!, h = +svg.getAttribute('height')!, img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await img.decode();
  const c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = (w + 40) * 2; c.height = (h + 76) * 2;
  g.scale(2, 2); g.fillStyle = PAPER; g.fillRect(0, 0, w + 40, h + 76);
  g.fillStyle = INK; g.font = `700 21px ${FONT}`; g.fillText(title, 20, 36);
  g.drawImage(img, 20, 56, w, h);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Das Bild konnte nicht erzeugt werden.'))), 'image/png'));
}
