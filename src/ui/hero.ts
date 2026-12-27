/** Eine Rolle wählen: jemanden aus der Welt spielen oder eine eigene Figur erschaffen. */
import type { Session } from '../app/session';
import { givenName, houseName } from '../core/history/peoples';
import { STATS, TRAITS, ageOf, bonus, calledOf, fullName, inherits, living, person, score, signed, type Person, type Sex } from '../core/history/persons';
import { RANKS } from '../core/history/fiefs';
import { freeSites, smallTowns, startPlay, starts, type Begin, type Seat } from '../core/history/play';
import { alive, type Age } from '../core/history/types';
import { km } from '../core/history/ground';
import { mulberry32 } from '../core/random';
import { clamp } from '../core/vec';
import { choice, dialog } from './dialogs';
import { h, icon } from './dom';
import { station } from './family';
import { portrait } from './portrait';
import { gifts } from './stage';

const chance = () => mulberry32(crypto.getRandomValues(new Uint32Array(1))[0]);
/** Punkte, die sich auf die fünf Werte verteilen lassen, und die Grenzen je Wert */
const POINTS = 61, LOW = 5, HIGH = 16;
const COLORS = ['#a3195b', '#2f7396', '#4a7a3a', '#b9803c', '#6a4ce2', '#a8432a', '#3a6b6b', '#7a3a6b'];
const EASE = [['2', 'Leicht'], ['0', 'Normal'], ['-2', 'Hart']] as [string, string][];
const effect = (i: number) => TRAITS[i].add.flatMap((v, k) => { const n = Math.round(v * 15); return n ? [`${STATS[k]} ${signed(n)}`] : []; }).join(', ');

/** `who` beginnt gleich mit einer bestimmten Person. */
export function heroDialog(s: Session, done: (id: number) => void, who?: number) {
  const A = s.age, G = s.ground;
  if (!A || !G || s.busy !== 'nein') return;
  const begin = (o: Begin) => { d.close(); s.editStory((B, g) => startPlay(B, g, o)); const id = s.age?.play?.who; if (id !== undefined) done(id); };
  const ease = choice('Wie schwer soll es sein?', EASE, '0'), easeHint = h('p', { class: 'hint' }, 'Leicht gibt dir +2 auf jeden Wurf, hart nimmt dir 2 weg.');
  const fixed = living(person(A, who)) ? person(A, who) : undefined;
  const body = h('div', { class: 'hero' }), d = dialog(fixed ? `Als ${calledOf(fixed)} spielen` : 'Herrscher spielen', body);
  d.classList.add('tabletop');
  if (fixed) {
    const go = h('button', { type: 'button', class: 'primary', onclick: () => begin({ who: fixed.id, ease: +ease.value }) }, 'In diese Rolle schlüpfen');
    body.append(h('div', { class: 'meet' }, portrait(A, fixed, 92), h('p', {}, h('b', {}, `${fullName(fixed)}, ${ageOf(A, fixed)} Jahre`), h('small', {}, station(A, fixed)), h('small', {}, gifts(fixed)))),
      h('p', {}, 'Du entscheidest ab jetzt für diese Person. Stirbt sie, geht es mit ihren Erben weiter.'), ...(A.play && !A.play.over ? [h('p', { class: 'no' }, 'Deine bisherige Rolle endet damit.')] : []), ease.el, easeHint, h('footer', {}, go));
    go.focus({ preventScroll: true });
    return;
  }

  /* ---------- Jemand aus der Welt ---------- */
  let turn = 0;
  const list = h('div', { class: 'options' }), fill = () => {
    const all = starts(A, turn);
    list.replaceChildren(...all.map((o) => { const p = person(A, o.who)!; return h('button', { type: 'button', class: 'option pick', onclick: () => begin({ who: p.id, ...(o.city === undefined ? {} : { seat: { kind: 'lehen', city: o.city } }), ease: +ease.value }) }, portrait(A, p, 58), h('span', {}, h('small', { class: 'lead' }, o.title), h('b', {}, `${fullName(p)}, ${ageOf(A, p)}`), h('small', {}, o.hint))); }), ...(all.length ? [] : [h('p', { class: 'hint' }, 'In dieser Welt gibt es noch keine Herrscherhäuser. Erschaffe eine eigene Figur oder lass ein paar Jahre vergehen.')]));
  };
  fill();
  const known = h('div', { class: 'stack' }, h('p', {}, 'Tippe an, als wer du leben willst.'), list, h('button', { type: 'button', class: 'toggle', onclick: () => { turn++; fill(); d.scrollTop = 0; } }, 'Andere Vorschläge'),
    h('p', { class: 'hint' }, 'Du kannst auch auf der Seite jeder lebenden Person auf „Als diese Person spielen“ tippen.'));

  const own = creator(s, A, (hero, seat) => begin({ hero, seat, ease: +ease.value }));
  const how = choice<'welt' | 'eigen'>('Wen willst du spielen?', [['welt', 'Jemanden aus der Welt'], ['eigen', 'Eigene Figur']], list.querySelector('button') ? 'welt' : 'eigen', () => show());
  const show = () => { known.hidden = how.value !== 'welt'; own.hidden = !known.hidden; };
  body.append(how.el, ease.el, easeHint, known, own);
  show();
}

function creator(s: Session, A: Age, done: (hero: NonNullable<Begin['hero']>, seat: Seat) => void): HTMLElement {
  const G = s.ground!, folks = A.cultures.filter((k) => k.gone === undefined), realms = A.realms.filter(alive).sort((a, b) => b.pop - a.pop), big = realms[0] ? A.realms[realms[0].id].culture : folks[0]?.id;
  if (!folks.length) return h('p', {}, 'Dafür braucht die Welt zuerst ein Volk.');
  const base = STATS.map(() => 12), traits = [-1, -1];
  base[4] = 13;
  let look = Math.floor(chance()() * 1e8), budget = POINTS;
  const speech = () => A.cultures[+folk.value].speech, dice = (text: string, on: () => void) => h('button', { type: 'button', class: 'icon', 'aria-label': text, title: text, onclick: on }, icon('wuerfel'));
  const name = h('input', { type: 'text', id: 'hf-name', maxlength: 24, autocomplete: 'off', enterkeyhint: 'done' }), house = h('input', { type: 'text', id: 'hf-haus', maxlength: 24, autocomplete: 'off', enterkeyhint: 'done' });
  const color = h('input', { type: 'color', value: COLORS[Math.floor(chance()() * COLORS.length)], 'aria-label': 'Farbe deines Hauses', oninput: () => draw() });
  const sex = choice('Figur', [['1', 'Frau'], ['0', 'Mann']], chance()() < 0.5 ? '1' : '0', () => { newName(); draw(); });
  const folk = h('select', { id: 'hf-volk', onchange: () => { newName(); house.value = houseName(chance(), speech()); draw(); } }, ...folks.map((k) => h('option', { value: k.id }, `${k.name} (${A.races[k.race].name})`)));
  folk.value = String(folks.some((k) => k.id === big) ? big : folks[0].id);
  const newName = () => { name.value = givenName(chance(), speech(), +sex.value as Sex); };
  newName(); house.value = houseName(chance(), speech());

  /** Werte mit den Wesenszügen, wie sie später gelten */
  const real = () => traits.reduce((l, i) => (i < 0 ? l : l.map((v, k) => clamp(v + TRAITS[i].add[k], 0, 1))), base.map((v) => (v - 3) / 15));
  const face = h('div', { class: 'face' }), left = h('p', { class: 'left', role: 'status' }), rows = STATS.map((n, i) => {
    const out = h('output', {}), change = (by: number) => { base[i] += by; draw(); };
    const less = h('button', { type: 'button', class: 'icon', 'aria-label': `${n} senken`, onclick: () => change(-1) }, '−'), more = h('button', { type: 'button', class: 'icon', 'aria-label': `${n} erhöhen`, onclick: () => change(1) }, '+');
    return { el: h('div', { class: 'tune' }, h('span', {}, n), less, out, more), out, less, more, i };
  });
  const quirk = [0, 1].map((n) => { const p = h('select', { id: `hf-zug${n}`, onchange: () => { traits[n] = +p.value; draw(); } }, h('option', { value: -1 }, 'keiner'), ...TRAITS.map((t, i) => h('option', { value: i }, `${t.name} (${effect(i)})`))); return p; });
  function draw() {
    const v = real(), spent = base.reduce((a, b) => a + b, 0), free = budget - spent;
    for (const r of rows) { const b = bonus(v[r.i]); r.out.textContent = `${score(v[r.i])} (${signed(b)})`; r.out.className = b < 0 ? 'low' : ''; r.less.disabled = base[r.i] <= LOW; r.more.disabled = base[r.i] >= HIGH || free <= 0; }
    left.textContent = free > 0 ? `Noch ${free === 1 ? 'ein Punkt' : `${free} Punkte`} zu verteilen` : 'Alle Punkte verteilt. Senke einen Wert, um einen anderen zu heben.';
    // Zwei Züge, die sich ausschließen, oder zweimal derselbe gehen nicht
    quirk.forEach((q, n) => { const other = traits[1 - n]; for (const o of q.options) { const i = +o.value; o.disabled = i >= 0 && other >= 0 && (i === other || TRAITS[i].not === other || TRAITS[other].not === i); } });
    const B: Age = { ...A, houses: [...(A.houses ?? []), { color: color.value } as never] }, p = { id: -9, name: '', sex: +sex.value as Sex, house: B.houses!.length - 1, folk: +folk.value, look, born: A.year - Math.max(21, A.races[A.cultures[+folk.value].race].life * 0.3), kids: 0, at: -1, stats: v, traits: traits.filter((i) => i >= 0) } as Person;
    face.replaceChildren(portrait(B, p, 104));
  }
  const fate = () => {
    // Vier Würfel, der schlechteste zählt nicht. So entstehen Figuren mit Ecken und Kanten.
    const r = chance(), one = () => { const l = [0, 0, 0, 0].map(() => 1 + Math.floor(r() * 6)).sort((a, b) => b - a); return l[0] + l[1] + l[2]; };
    base.forEach((_, i) => { base[i] = clamp(one(), LOW, HIGH); });
    budget = Math.max(POINTS, base.reduce((a, b) => a + b, 0));
    draw();
  };

  /* ---------- Wo es beginnt ---------- */
  const towns = A.cities.filter((c) => alive(c) && A.realms[c.realm] && A.realms[c.realm].capital !== c.id).sort((a, b) => a.name.localeCompare(b.name)), sites = freeSites(A, G), thrones = realms.filter((r) => inherits(r.gov)), all = A.cities.filter(alive);
  const near = (cell: number) => { const t = all.length ? all.reduce((a, b) => (km(G.S, b.cell, cell) < km(G.S, a.cell, cell) ? b : a)) : undefined; return t ? `${Math.round(km(G.S, t.cell, cell) / 10) * 10} km von ${t.name}` : 'Unberührtes Land'; };
  const size = (n: number) => (n === 1 ? 'eine Stadt' : `${n} Städte`);
  const seats: [Seat['kind'], string, string, [number, string][]][] = [
    ['thron', 'Auf einem Thron', 'Du übernimmst ein bestehendes Reich. Das bisherige Herrscherhaus verlässt das Land.', thrones.map((r) => [r.id, `${r.name}, ${size(r.cities)}`])],
    ['stadt', 'In einer freien Stadt', 'Eine Stadt macht sich unabhängig und ruft dich an die Spitze. Fünfzehn Jahre lang herrscht Waffenruhe.', towns.map((c) => [c.id, `${c.name} (${A.realms[c.realm].name})`])],
    ['land', 'In der Wildnis', 'Mit einer Handvoll Getreuer gründest du eine neue Siedlung in leerem Land.', sites.map((c) => [c, `${near(c)}${G.coast[c] ? ', an der Küste' : G.river[c] ? ', an einem Fluss' : ''}`])],
    ['lehen', `Als ${RANKS[1][0]} mit einer kleinen Stadt`, 'Du verwaltest eine kleine Stadt für ein fremdes Reich. Vom Baron kannst du zum Grafen, zum Herzog und bis auf einen Thron aufsteigen.', smallTowns(A).slice(0, 60).map((c) => [c.id, `${c.name}, ${Math.round(c.pop).toLocaleString('de-DE')} Einwohner (${A.realms[c.realm].name})`])],
    ['hof', `Als ${RANKS[0][0]} ohne Land`, 'Du beginnst als Niemand an einem fremden Hof und musst dich hocharbeiten, durch Dienste, Heirat oder Verrat.', realms.map((r) => [r.id, `${r.name}, ${size(r.cities)}`])],
  ];
  const open = seats.filter(([, , , l]) => l.length), kind = h('select', { id: 'hf-start', onchange: () => place() }, ...open.map(([k, n]) => h('option', { value: k }, n))), spot = h('select', { id: 'hf-ort' }), about = h('p', { class: 'hint' });
  const place = () => { const x = open.find(([k]) => k === kind.value); if (!x) return; about.textContent = x[2]; spot.replaceChildren(...x[3].map(([v, n]) => h('option', { value: v }, n))); };
  if (open.some(([k]) => k === 'stadt')) kind.value = 'stadt';
  place();
  draw();
  const form = h('form', { method: 'dialog' },
    h('div', { class: 'meet' }, face, h('div', { class: 'stack' }, sex.el, h('button', { type: 'button', class: 'toggle', onclick: () => { look = Math.floor(chance()() * 1e8); draw(); } }, 'Anderes Gesicht'))),
    h('div', { class: 'field' }, h('label', { for: 'hf-name' }, 'Name'), h('div', { class: 'row' }, name, dice('Namen würfeln', newName))),
    h('div', { class: 'field' }, h('label', { for: 'hf-haus' }, 'Name deines Hauses'), h('div', { class: 'row' }, house, dice('Hausnamen würfeln', () => { house.value = houseName(chance(), speech()); }), color)),
    h('div', { class: 'field' }, h('label', { for: 'hf-volk' }, 'Volk'), folk),
    h('fieldset', { class: 'choice' }, h('legend', {}, 'Was du kannst'), ...rows.map((r) => r.el), left, h('button', { type: 'button', class: 'toggle', onclick: fate }, 'Werte auswürfeln')),
    ...quirk.map((q, n) => h('div', { class: 'field' }, h('label', { for: q.id }, n ? 'Zweiter Wesenszug' : 'Wesenszug'), q)),
    h('div', { class: 'field' }, h('label', { for: 'hf-start' }, 'Wo es beginnt'), kind), about, h('div', { class: 'field' }, h('label', { for: 'hf-ort' }, 'Welcher Ort?'), spot),
    h('footer', {}, h('button', { type: 'submit', class: 'primary' }, 'Dieses Leben beginnen')));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const k = kind.value as Seat['kind'], v = +spot.value, seat = (k === 'stadt' || k === 'lehen' ? { kind: k, city: v } : k === 'land' ? { kind: k, cell: v } : { kind: k, realm: v }) as Seat, clean = (t: string) => t.replace(/[{}|]/g, '').trim();
    done({ name: clean(name.value) || undefined, sex: +sex.value as Sex, folk: +folk.value, stats: base.map((x) => (x - 3) / 15), traits: traits.filter((i) => i >= 0), look, house: clean(house.value) || undefined, color: color.value }, seat);
  });
  return form;
}
