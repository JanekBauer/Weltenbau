/** Stammbaum der Völker und ihrer Sprachen */
import type { Session } from '../app/session';
import { below, headcount, kinTree, type KinNode, type KinView } from '../core/history/kin';
import { endingPairs, languageName, soundChanges, townEndings, type Race } from '../core/history/peoples';
import { alive } from '../core/history/types';
import { short } from './chart';
import { choice, dialog } from './dialogs';
import { h } from './dom';
import { names } from './storytext';
import { cardStyle, foldButton, treeView, type Box } from './treeview';

const HINTS: Record<KinView, string> = {
  voelker: 'Eine Rasse ist angeboren, zum Beispiel Elfen oder Zwerge. Ein Volk ist eine Gemeinschaft innerhalb einer Rasse, mit eigenem Namen und eigener Sprache.',
  sprachen: 'Wer lange getrennt lebt, versteht sich irgendwann nicht mehr. So werden aus einer Sprache mehrere, und mit jeder neuen Sprache entsteht ein neues Volk.',
};
const dash = (list: string[]) => names(list.map((x) => `-${x}`));

/** Was eine Rasse ausmacht, in einem Satz */
function nature(r: Race): string {
  const skills: [string, number][] = [['Vermehrung', r.growth], ['Kampf', r.war], ['Handwerk', r.craft], ['Handel', r.trade]], strong = skills.filter(([, v]) => v >= 1.15).map(([n]) => n), weak = skills.filter(([, v]) => v <= 0.85).map(([n]) => n);
  return `Lebenszeit etwa ${r.life} Jahre.${strong.length ? ` Stärken: ${names(strong)}.` : ''}${weak.length ? ` Schwächen: ${names(weak)}.` : ''}`;
}

/** `look` fährt die Karte zu einer Zelle */
export function kinDialog(s: Session, look: (cell: number) => void) {
  const A = s.age;
  if (!A || !A.cultures.length) return;
  const count = headcount(A), open = new Set<number>(), title = (x: KinNode) => (x.folk && view === 'sprachen' ? languageName(x.name) : x.name);
  let view: KinView = 'voelker', roots: KinNode[] = [], focus!: KinNode;

  const card = (b: Box<KinNode>) => {
    const x = b.p, k = x.folk, all = k ? [] : below(x), n = k ? count[k.id] : all.reduce((a, c) => a + count[c.id], 0);
    const first = k ? (k.gone !== undefined ? `${k.since ?? 1} bis ${k.gone}` : k.since === undefined ? 'seit Beginn' : `seit dem Jahr ${k.since}`) : `${view === 'voelker' ? 'Rasse' : 'Ursprache'}, ${all.length === 1 ? (view === 'voelker' ? 'ein Volk' : 'eine Sprache') : `${all.length} ${view === 'voelker' ? 'Völker' : 'Sprachen'}`}`;
    const color = k?.color ?? (view === 'voelker' ? A.races[x.root!].color : '#46606d');
    return h('div', { class: `card${k ? '' : ' kind'}${k?.gone !== undefined ? ' gone' : ''}${x === focus ? ' here' : ''}`, style: cardStyle(b, color) },
      h('button', { type: 'button', class: 'open', 'data-kin': x.id, ...(x === focus ? { 'aria-current': 'true' } : {}), onclick: () => { focus = x; draw(false); const b = frame.querySelector<HTMLElement>(`[data-kin="${x.id}"]`); b?.focus({ preventScroll: true }); b?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } },
        h('span', {}, h('b', {}, title(x)), h('small', {}, first), h('small', {}, k?.gone !== undefined ? 'erloschen' : `${short(Math.round(n))} ${view === 'voelker' ? 'Angehörige' : 'Sprecher'}`))),
      foldButton(b, title(x), view === 'voelker' ? 'Völker' : 'Sprachen', () => { if (b.open) open.delete(x.id); else open.add(x.id); draw(false, x); }));
  };

  const about = (x: KinNode): (Node | string)[] => {
    const k = x.folk;
    if (!k) {
      const all = below(x), n = all.length, here = all.filter((c) => c.gone === undefined).length, folk = view === 'voelker', lives = (m: number) => (folk ? (m === 1 ? 'lebt noch' : 'leben noch') : m === 1 ? 'wird noch gesprochen' : 'werden noch gesprochen');
      const sum = `${n === 1 ? (folk ? 'Ein Volk gehört' : 'Eine Sprache gehört') : `${n} ${folk ? 'Völker' : 'Sprachen'} gehören`} dazu${!here ? ', heute gibt es davon nichts mehr' : n === 1 ? ` und ${lives(1)}` : `, ${here === n ? 'alle' : `${here} davon`} ${lives(here)}`}.`;
      if (view === 'voelker') return [h('p', {}, `Rasse. ${nature(A.races[x.root!])}`), h('p', {}, sum)];
      return [h('p', {}, `Gemeinsamer Ursprung verwandter Sprachen, gesprochen von ${names([...new Set(all.map((c) => A.races[c.race].name))])}. Ortsnamen enden hier gern auf ${dash(townEndings(x.kids[0].folk!.speech))}.`), h('p', {}, sum)];
    }
    const up = k.from === undefined ? undefined : A.cultures[k.from], kids = x.kids.map((c) => title(c)), town = A.cities.filter((c) => alive(c) && c.culture === k.id).sort((a, b) => b.pop - a.pop)[0], cell = town?.cell ?? A.folk.indexOf(k.id);
    const changes = up ? soundChanges(k.speech, up.speech) : [], pairs = up ? endingPairs(k.speech, up.speech) : [];
    return [
      h('p', {}, `${view === 'voelker' ? `Volk der Rasse ${A.races[k.race].name}, Sprache: ${languageName(k.name)}.` : `Gesprochen vom Volk der ${k.name}, Rasse ${A.races[k.race].name}.`} ${up ? `Im Jahr ${k.since} aus dem Volk der ${up.name} hervorgegangen.` : k.since === undefined ? 'Seit Beginn der Geschichte da.' : `Im Jahr ${k.since} entstanden.`}${k.gone !== undefined ? ` Seit dem Jahr ${k.gone} spricht niemand mehr die Sprache.` : town ? ` Größte Stadt ist ${town.name}.` : ''}`),
      up && changes.length ? h('p', {}, `Unterschied zu ${languageName(up.name)}: ${names(changes)}.${pairs.length ? ` Ortsnamen auf ${dash(pairs.map(([a]) => a))} enden hier auf ${dash(pairs.map(([, b]) => b))}.` : ''}`) : '',
      kids.length ? h('p', {}, `Daraus hervorgegangen: ${names(kids)}.`) : '',
      cell >= 0 ? h('button', { type: 'button', class: 'toggle', onclick: () => { d.close(); look(cell); } }, 'Auf der Karte zeigen') : '',
    ];
  };

  const { frame, zoomer, draw: paint } = treeView('Stammbaum der Völker und Sprachen', card, (x) => x.kids);
  const hint = h('p', { class: 'hint' }), info = h('section', { class: 'kinfo', 'aria-live': 'polite' });
  function draw(center: boolean, keep: KinNode = focus) {
    // Zuerst der Text, denn seine Höhe bestimmt, wie viel vom Baum zu sehen ist
    info.replaceChildren(h('h3', {}, title(focus)), ...about(focus));
    paint(roots, open, center ? { center: focus } : { keep });
  }
  const show = (v: KinView) => {
    view = v; hint.textContent = HINTS[v]; roots = kinTree(A, v);
    const all = (list: KinNode[]): KinNode[] => list.flatMap((x) => [x, ...all(x.kids)]), nodes = all(roots), was = focus?.folk?.id;
    open.clear(); for (const x of nodes) open.add(x.id);
    // Dasselbe Volk bleibt gewählt, sonst beginnt es beim größten
    focus = nodes.find((x) => x.folk && x.folk.id === was) ?? nodes.filter((x) => x.folk).reduce((a, b) => (count[b.id] > count[a.id] ? b : a));
    draw(true);
  };
  const pick = choice<KinView>('Ansicht', [['voelker', 'Völker'], ['sprachen', 'Sprachen']], view, show);
  const d = dialog(`Stammbaum im Jahr ${A.year}`, h('div', { class: 'row treebar' }, pick.el, hint, zoomer), frame, info);
  d.classList.add('wide', 'tree', 'kin');
  show(view);
}
