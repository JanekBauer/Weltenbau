/** Kleine Bildnisse aus den Erbanlagen einer Person. Kinder sehen ihren Eltern deshalb ähnlich. */
import { ageOf, grown, inherits, lifeOf, living, seatOf, type Person } from '../core/history/persons';
import type { Age } from '../core/history/types';

const MENSCH = 0, ELF = 1, ZWERG = 2, ORK = 3, HALBLING = 4, ECHSE = 5;
/** Hauttöne je Rasse, von hell nach dunkel */
const SKIN = [['#f3d3bb', '#e6b592', '#c98d62', '#9a6440', '#6b4129'], ['#f7e3d3', '#efd2b4', '#d8b48f', '#b58a68', '#8a6450'], ['#efc7a6', '#e0a782', '#c48461', '#a56a4a', '#7e4c36'], ['#a9b56c', '#8b9d58', '#6f8a55', '#5d7a63', '#4e6650'], ['#f6d2b0', '#ebb88d', '#d29b6c', '#b17a50', '#8a5a3a'], ['#8fc0a3', '#6fa88b', '#5b9a9b', '#a3a25e', '#4f7f6a']];
const HAIR = ['#1f1a1c', '#3a2820', '#5d3a24', '#8a552c', '#b9803c', '#dcb566', '#a8432a', '#6e2a20'], ELFHAIR = ['#2a2430', '#6b4a2c', '#b98d4e', '#e6cf92', '#f1ead9', '#9a4a2c'], ORKHAIR = ['#17181a', '#26282a', '#3b2b24', '#4c4a45'];
const EYES = ['#3b2a1e', '#5a3d24', '#4a6b46', '#3f6d8c', '#6f8791', '#7a5a9a'];
const at = <T>(l: readonly T[], g: number): T => l[Math.min(l.length - 1, Math.floor((g / 100) * l.length))];
const mix = (a: string, b: string, t: number) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), c = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t); return `#${((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1)}`; };

/** Zeichnet das Bild als Inhalt eines SVG im Feld 100 mal 100. */
export function face(A: Age, p: Person): string {
  const kind = Math.min(A.cultures[p.folk].race, 6), race = kind > ECHSE ? MENSCH : kind, own = kind > ECHSE ? A.races[A.cultures[p.folk].race].color : '';
  const gene = (i: number) => Math.floor(p.look / 100 ** i) % 100, [g0, g1, g2, g3] = [gene(0), gene(1), gene(2), gene(3)];
  const old = ageOf(A, p) / lifeOf(A, p), child = !grown(A, p), small = old < 0.12, she = p.sex === 1, throne = p.sits?.length;
  let skin = at(SKIN[race], g0);
  if (own) skin = mix(skin, own, 0.25);
  const shade = mix(skin, '#3a1f2a', 0.22), gray = Math.max(0, Math.min(1, (old - 0.55) / 0.35));
  const hair = mix(at(race === ELF ? ELFHAIR : race === ORK ? ORKHAIR : HAIR, g1), '#e3e3df', race === ELF ? gray * 0.5 : gray), iris = race === ECHSE ? '#d8b13a' : race === ORK ? '#b8752a' : at(EYES, g2);
  const coat = A.houses?.[p.house]?.color ?? '#46606d', cloth = mix(coat, '#14303f', 0.35), back = mix(coat, '#f7fafa', 0.72);
  // Kopfform aus der vierten Anlage, Zwerge und Orks sind breiter, Elfen schmaler
  const w = (race === ZWERG || race === ORK ? 23.5 : race === ELF ? 18.5 : race === HALBLING ? 22 : 20.5) + (g3 % 10) * 0.35 - (she ? 1.2 : 0), hh = (race === ELF ? 27 : race === ZWERG || race === HALBLING ? 23.5 : 25.5) - (child ? 2.5 : 0) + (g3 % 7) * 0.3, cy = child ? 50 : 47;
  const P = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`, E = (x: number, y: number, rx: number, ry: number, fill: string, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`, both = (f: (s: 1 | -1) => string) => f(-1) + f(1);
  const line = (d: string, c: string, sw: number) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linecap="round"/>`;
  const out: string[] = [`<rect width="100" height="100" fill="${back}"/>`];
  const style = Math.floor(g3 / 25), top = cy - hh, bald = !she && old > 0.45 && g1 % 3 === 0 && race !== ELF, scaly = race === ECHSE, long = !scaly && (she || race === ELF || (race === ORK && style > 1));
  if (long) out.push(P(`M${50 - w - 6} ${cy - 4}C${50 - w - 8} ${top - 9} ${50 + w + 8} ${top - 9} ${50 + w + 6} ${cy - 4}L${50 + w + (style % 2 ? 9 : 5)} ${child ? 78 : 90}H${50 - w - (style % 2 ? 9 : 5)}Z`, mix(hair, '#14101a', 0.18)));
  // Schultern und Kragen
  const sh = child ? 26 : she ? 31 : race === ZWERG || race === ORK ? 42 : 37;
  out.push(P(`M${50 - sh} 100C${50 - sh} 84 ${50 - 14} 82 ${50 - 9} 78H${50 + 9}C${50 + 14} 82 ${50 + sh} 84 ${50 + sh} 100Z`, cloth), P(`M41 ${cy + hh - 8}H59V80C59 87 41 87 41 80Z`, shade), P('M36 82L50 97L64 82L69 86L50 104L31 86Z', coat));
  // Ohren
  if (race === ELF) out.push(both((s) => P(`M${50 + s * (w - 2)} ${cy + 4}L${50 + s * (w + 13)} ${cy - 15}L${50 + s * (w - 1)} ${cy - 8}Z`, skin)));
  else if (race === ORK) out.push(both((s) => P(`M${50 + s * (w - 2)} ${cy + 5}L${50 + s * (w + 9)} ${cy - 9}L${50 + s * (w - 1)} ${cy - 6}Z`, skin)));
  else if (!scaly) out.push(both((s) => E(50 + s * w, cy + 1, race === ZWERG || race === HALBLING ? 5 : 4, 6, skin)));
  if (scaly) out.push(both((s) => P(`M${50 + s * (w - 4)} ${cy - 14}L${50 + s * (w + 11)} ${cy - 18}L${50 + s * (w + 5)} ${cy - 4}L${50 + s * (w + 10)} ${cy + 6}L${50 + s * (w - 3)} ${cy + 10}Z`, mix(skin, '#a3195b', 0.4))));
  // Kopf, bei Männern und Orks mit kräftigerem Kinn
  const jaw = (she || race === ELF ? 0.5 : race === ORK || race === ZWERG ? 0.86 : 0.68) + (g3 % 5) * 0.02;
  out.push(P(`M${50 - w} ${cy - 3}C${50 - w} ${top - 2} ${50 + w} ${top - 2} ${50 + w} ${cy - 3}C${50 + w} ${cy + 12} ${50 + w * jaw} ${cy + hh} 50 ${cy + hh}C${50 - w * jaw} ${cy + hh} ${50 - w} ${cy + 12} ${50 - w} ${cy - 3}Z`, skin));
  // Augen, Brauen, Nase, Mund
  const ey = cy + 1, ex = w * 0.44, er = child ? 3.6 : 2.9, brow = mix(scaly ? shade : hair, '#14101a', 0.25), stern = p.traits.includes(4) || p.traits.includes(17), kind_ = p.traits.includes(5) || p.traits.includes(15);
  out.push(both((s) => E(50 + s * ex, ey, er + 1.6, er, '#fbfaf5') + (scaly ? E(50 + s * ex, ey, 2.6, er, iris) + E(50 + s * ex, ey, 0.8, er, '#14101a') : E(50 + s * ex, ey + 0.2, er * 0.72, er * 0.86, iris) + E(50 + s * ex, ey + 0.2, 1.1, 1.3, '#14101a')) + (small ? '' : line(`M${50 + s * (ex - 5)} ${ey - 6 + (stern ? 2 : 0)}Q${50 + s * ex} ${ey - 8.5} ${50 + s * (ex + 5.5)} ${ey - 5.5 - (stern ? 1.5 : 0)}`, brow, she || child ? 1.5 : 2.4))));
  if (scaly) out.push(both((s) => E(50 + s * 2.6, cy + 10, 1, 1.4, shade)), line(`M${50 - 9} ${cy + 16}Q50 ${cy + 19} ${50 + 9} ${cy + 16}`, shade, 1.8), both((s) => E(50 + s * w * 0.7, cy + 8, 2.2, 1.6, shade, 'opacity=".5"') + E(50 + s * w * 0.55, cy - 12, 2, 1.5, shade, 'opacity=".5"')));
  else {
    const n = 6 + (g2 % 6) * 0.7 + (race === ZWERG ? 2 : 0) - (child ? 2.5 : 0);
    out.push(line(`M50.5 ${ey + 2}L${52.5 + (g2 % 3) * 0.6} ${ey + n}Q50 ${ey + n + 2} 48.5 ${ey + n}`, shade, 1.7), line(`M${50 - 6} ${cy + 15.5}Q50 ${cy + 15.5 + (kind_ || child ? 3.6 : stern ? -1.6 : 1.4)} ${50 + 6} ${cy + 15.5}`, she ? mix(skin, '#a3193b', 0.5) : mix(skin, '#50202a', 0.5), she ? 2.4 : 2));
    if (race === ORK && !small) out.push(both((s) => P(`M${50 + s * 5.4} ${cy + 16}L${50 + s * 6.8} ${cy + 9}L${50 + s * 8.6} ${cy + 15.4}Z`, '#f4efdc')));
  }
  if (old > 0.62 && !scaly) out.push(both((s) => line(`M${50 + s * (ex - 3.5)} ${ey + 5.4}q${s * 3.4} 1.8 ${s * 7} 0`, shade, 1)), line(`M${50 - 7} ${cy - 11}q7 -1.8 14 0`, shade, 1));
  // Bart: Zwerge immer, sonst nach Anlage
  const beard = !she && !child && old > 0.3 && !scaly && race !== ELF && race !== HALBLING && (race === ZWERG || g2 % 5 < 2);
  if (beard) {
    const len = race === ZWERG ? 24 + (g3 % 9) : g3 % 2 ? 9 : 4, inner = `M${50 - 8.5} ${cy + 13}Q50 ${cy + 7.5} ${50 + 8.5} ${cy + 13}Q50 ${cy + 21} ${50 - 8.5} ${cy + 13}Z`;
    out.push(P(`M${50 - w} ${cy + 2}C${50 - w + 5} ${cy + 9} ${50 - 10} ${cy + 8} 50 ${cy + 9}C${50 + 10} ${cy + 8} ${50 + w - 5} ${cy + 9} ${50 + w} ${cy + 2}C${50 + w + 1} ${cy + 18} ${50 + w * 0.7} ${cy + hh + len * 0.7} 50 ${cy + hh + len}C${50 - w * 0.7} ${cy + hh + len * 0.7} ${50 - w - 1} ${cy + 18} ${50 - w} ${cy + 2}Z${inner}`, hair, 'fill-rule="evenodd"'));
  }
  // Haar über der Stirn
  if (scaly) out.push(P(`M${50 - 7} ${top + 3}L50 ${top - 12}L${50 + 7} ${top + 3}Z`, mix(skin, '#a3195b', 0.4)));
  else if (small) out.push(P(`M${50 - w} ${cy - 8}C${50 - w} ${top - 5} ${50 + w} ${top - 5} ${50 + w} ${cy - 8}C${50 + 9} ${top + 7} ${50 - 9} ${top + 7} ${50 - w} ${cy - 8}Z`, hair));
  else if (bald) out.push(both((s) => P(`M${50 + s * w} ${cy + 2}C${50 + s * (w + 4)} ${cy - 10} ${50 + s * (w + 1)} ${cy - 16} ${50 + s * (w - 3)} ${cy - 17}L${50 + s * (w - 3)} ${cy - 3}Z`, hair)));
  else if (race === ORK && style < 2 && !she) out.push(P(`M44 ${top + 6}C42 ${top - 14} 58 ${top - 14} 56 ${top + 6}Z`, hair));
  else {
    const part = [50, 40, 60, 46][style], fringe = [9, 13, 13, 8][style];
    out.push(P(`M${50 - w - 2} ${cy + (long ? 8 : -2)}C${50 - w - 6} ${top - 9} ${50 + w + 6} ${top - 9} ${50 + w + 2} ${cy + (long ? 8 : -2)}C${50 + w - 1} ${cy - 6} ${50 + w - 5} ${top + fringe + 2} ${part} ${top + (style ? 5 : 8)}C${50 - w + 5} ${top + fringe + 2} ${50 - w + 1} ${cy - 6} ${50 - w - 2} ${cy + (long ? 8 : -2)}Z`, hair));
  }
  // Wer erblich herrscht oder herrschte, trägt eine Krone
  if (throne && p.sits!.some(([r]) => inherits(A.realms[r]?.gov ?? 3))) {
    const y = top + (child ? 5 : 4), gold = '#e6bf4a';
    out.push(P(`M${50 - 18} ${y + 3}L${50 - 20} ${y - 13}L${50 - 10} ${y - 6}L50 ${y - 17}L${50 + 10} ${y - 6}L${50 + 20} ${y - 13}L${50 + 18} ${y + 3}Q50 ${y - 1.5} ${50 - 18} ${y + 3}Z`, gold, 'stroke="#8a6414" stroke-width="1.6" stroke-linejoin="round"'), E(50, y - 5, 2.4, 2.4, '#a3195b'));
  }
  return out.join('');
}
/** Bild einer Person. Verstorbene erscheinen blass. */
export function portrait(A: Age, p: Person, size: number): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 100 100'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', `portrait${living(p) ? '' : ' late'}${seatOf(A, p) ? ' ruling' : ''}`);
  s.style.width = s.style.height = `${size}px`;
  s.innerHTML = face(A, p);
  return s;
}
