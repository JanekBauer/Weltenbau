/** Die Monde der Welt: ansehen, ändern und sehen, wie hoch sie das Meer heben */
import type { Session } from '../app/session';
import { LUNA, MOON_LIMITS, cycle, distance, looks, makeMoons, moonsOf, neap, pull, readMoons, spring, tideOn, type Moon } from '../core/moons';
import { dialog } from './dialogs';
import { h, icon, nf } from './dom';
import { el, f1, figure, frame, swatch, word } from './groundviews';
import { beat, yearOfWorld } from './tidetexts';

const W = 320, TONES = ['#e9e4d2', '#d9b48f', '#b9c6d3', '#d7a5a0'], round = (v: number) => nf.format(+v.toPrecision(2));
/** Alle Monde nebeneinander, so groß, wie sie am Himmel stehen. Der gestrichelte Kreis ist unser Mond. */
function sky(moons: Moon[]): Element {
  const H = 132, svg = frame(H, moons.length ? `${moons.map((m) => m.name).join(', ')} am Himmel, der Größe nach verglichen mit unserem Mond` : 'Ein Himmel ohne Mond'), wide = moons.map((m) => Math.max(1, looks(m)) * 2), sum = wide.reduce((a, v) => a + v, 0), k = Math.min(27, (W - 24 - 16 * moons.length) / Math.max(1, sum), 44 / Math.max(1, ...moons.map(looks)));
  svg.append(el('rect', { width: W, height: H, fill: '#16283a' }));
  for (let i = 0; i < 46; i++) svg.append(el('circle', { cx: (i * 83) % W, cy: (i * 47 + ((i * i) % 13)) % H, r: i % 7 ? 0.6 : 1.1, fill: '#ffffff', opacity: 0.55 }));
  let x = (W - sum * k - 16 * Math.max(0, moons.length - 1)) / 2;
  moons.forEach((m, i) => {
    const R = Math.max(1.2, looks(m) * k), cx = x + (wide[i] * k) / 2, cy = 54, id = `mond${i}`, clip = el('clipPath', { id });
    clip.append(el('circle', { cx: f1(cx), cy, r: f1(R) })); svg.append(clip, el('circle', { cx: f1(cx), cy, r: f1(R), fill: TONES[i % TONES.length] }));
    const g = el('g', { 'clip-path': `url(#${id})`, fill: '#3b3a45', opacity: 0.2 });
    for (let q = 0; q < 9; q++) { const a = q * 2.4 + i, d = R * (0.2 + ((q * 37 + i * 11) % 60) / 80); g.append(el('circle', { cx: f1(cx + Math.cos(a) * d), cy: f1(cy + Math.sin(a) * d), r: f1(R * (0.08 + ((q * 13 + i * 5) % 9) / 38)) })); }
    svg.append(g, el('circle', { cx: f1(cx), cy, r: f1(k), fill: 'none', stroke: '#ffffff', 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: 0.65 }), word(+f1(cx), H - 12, m.name.length > 14 ? `${m.name.slice(0, 13)}…` : m.name, { fill: '#ffffff', 'text-anchor': 'middle' }));
    x += wide[i] * k + 16;
  });
  if (!moons.length) svg.append(word(W / 2, H / 2, 'kein Mond', { fill: '#ffffff', 'text-anchor': 'middle' }));
  return svg;
}
/** Wie hoch die Flut über drei Monate steigt */
function curve(moons: Moon[], year: number): Element {
  const H = 96, T = 10, B = 74, days = 90, top = Math.max(1, spring(moons)), svg = frame(H, 'Höhe der Flut über 90 Tage'), y = (v: number) => B - (v / top) * (B - T); let p = '';
  for (let d = 0; d <= days; d += 0.5) p += `${p ? 'L' : 'M'}${f1((d / days) * W)} ${f1(y(tideOn(moons, d, year)))}`;
  svg.append(el('rect', { width: W, height: B, fill: '#eaf2f5' }), el('path', { d: `${p}V${B}H0Z`, fill: '#66acc4' }), el('path', { d: p, fill: 'none', stroke: '#1f5f86', 'stroke-width': 1.6 }), el('path', { d: `M0 ${f1(y(1))}H${W}`, stroke: '#a3195b', 'stroke-width': 1.2, 'stroke-dasharray': '4 3' }));
  for (const d of [0, 30, 60, 90]) svg.append(word((d / days) * W, H - 6, `Tag ${d}`, { 'text-anchor': d ? (d === days ? 'end' : 'middle') : 'start' }));
  return svg;
}
/** Was die Zahlen bedeuten */
export function moonText(m: Moon, year: number): string {
  const p = pull(m), big = looks(m), turn = cycle(m, year);
  return `${m.name} ist ${round(distance(m))} km entfernt und steht ${big > 0.93 && big < 1.07 ? 'so groß am Himmel wie unser Mond' : big < 0.12 ? 'nur als heller Punkt am Himmel' : `${nf.format(+big.toFixed(1)) === '1' ? 'fast so breit' : `${nf.format(+big.toFixed(1))}-mal so breit`} am Himmel wie unser Mond`}. Von Neumond zu Neumond vergehen ${nf.format(+turn.toFixed(1))} Tage. ${p > 0.93 && p < 1.07 ? 'Er zieht so stark am Meer wie unserer.' : p < 0.01 ? 'Am Meer zieht er kaum.' : `Am Meer zieht er mit ${round(p * 100)} % der Kraft unseres Mondes.`}`;
}
export function tideSum(moons: Moon[], year: number): string {
  const hi = spring(moons), lo = neap(moons, year);
  if (!moons.length) return `Ohne Mond hebt nur die Sonne das Meer, auf ${round(hi * 100)} % der Flut auf der Erde. Spring- und Nippflut gibt es nicht. ${beat(moons, year)}`;
  return `Stehen alle in einer Linie mit der Sonne, gibt es Springflut, hier mit ${round(hi * 100)} % der Höhe auf der Erde. Heben sich die Kräfte auf, ist Nippflut mit ${round(lo * 100)} %. ${beat(moons, year)}`;
}
export function moonsDialog(s: Session, said: (t: string) => void, show?: () => void) {
  const free = s.busy === 'nein', year = yearOfWorld(s), L = MOON_LIMITS; let M: Moon[] = structuredClone(moonsOf(s.world));
  const view = h('div', { class: 'calview' }), body = h('div', { class: 'stack' });
  function paint() {
    const now = readMoons(M)!;
    view.replaceChildren(figure(sky(now), ...(now.length ? ['Gestrichelt: so groß steht unser Mond am Himmel.'] : [])), figure(curve(now, year), swatch('#66acc4', 'Höhe der Flut'), swatch('#a3195b', 'Springflut auf der Erde')), h('p', { 'aria-live': 'polite' }, tideSum(now, year)));
    body.querySelectorAll('.mondtext').forEach((x, i) => { if (now[i]) x.textContent = moonText(now[i], year); });
  }
  function draw() {
    const num = (id: string, label: string, value: number, [min, max]: readonly [number, number], step: number, on: (v: number) => void) => { const x = h('input', { id, type: 'number', min, max, step, value, inputmode: 'decimal', disabled: !free, onchange: () => { const v = Math.min(max, Math.max(min, +x.value || min)); x.value = String(v); on(v); paint(); } }); return h('div', { class: 'field' }, h('label', { for: id }, label), x); };
    body.replaceChildren(...M.map((m, i) => { const name = h('input', { id: `mond-name-${i}`, type: 'text', maxlength: L.text, value: m.name, autocomplete: 'off', disabled: !free, onchange: () => { m.name = name.value.trim(); paint(); } });
      return h('section', { class: 'mond' }, h('div', { class: 'row calrow' }, h('div', { class: 'field' }, h('label', { for: `mond-name-${i}` }, `${i + 1}. Mond`), name), h('button', { type: 'button', class: 'icon', 'aria-label': `${m.name} löschen`, title: `${m.name} löschen`, disabled: !free, onclick: () => { M.splice(i, 1); draw(); } }, icon('zu'))),
        h('div', { class: 'row calrow' }, num(`mond-size-${i}`, 'Durchmesser in km', m.size, L.size, 10, (v) => { m.size = v; }), num(`mond-tage-${i}`, 'Umlauf in Tagen', m.days, L.days, 0.1, (v) => { m.days = v; })), h('p', { class: 'hint mondtext' })); }),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'toggle', disabled: !free || M.length >= L.moons, onclick: () => { M.push(M.length ? { name: 'Neuer Mond', size: 900, days: 12 } : { name: 'Mond', size: LUNA.size, days: LUNA.days }); draw(); } }, 'Mond hinzufügen'),
        h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => { M = makeMoons(String(crypto.getRandomValues(new Uint32Array(1))[0])); draw(); } }, 'Würfeln')));
    paint();
  }
  draw();
  const keep = () => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); s.editMoons(readMoons(M)); d.close(); said('Die Monde sind geändert, und mit ihnen Ebbe und Flut an allen Küsten.'); };
  const d = dialog('Monde', h('div', { class: 'poster kalender' }, h('p', {}, 'Monde heben das Meer. Ein großer Mond hebt es höher, ein naher noch viel mehr.'), view, body),
    h('footer', { class: 'row' }, show && h('button', { type: 'button', class: 'toggle', onclick: () => { d.close(); show(); } }, 'Gezeiten auf der Karte'), h('button', { type: 'button', class: 'primary', disabled: !free, onclick: keep }, 'Übernehmen')));
}
/** Abschnitt im Weltbuch */
export function moonPart(s: Session): HTMLElement[] { const M = moonsOf(s.world), year = yearOfWorld(s); return [...M.map((m) => h('p', {}, moonText(m, year))), h('p', {}, tideSum(M, year))]; }
