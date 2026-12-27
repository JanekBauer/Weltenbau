/** Stammbaum einer Familie oder eines ganzen Hauses */
import type { Annals } from '../core/history/annals';
import { fullName, living, type Person } from '../core/history/persons';
import { dialog } from './dialogs';
import { h } from './dom';
import { portrait } from './portrait';
import { alive, type Open } from './storytext';
import { cardStyle, foldButton, treeView, type Box } from './treeview';

/** Elternteil, über den die Linie weitergeht: aus demselben Haus, sonst der bekannte */
export const lineUp = (N: Annals, p: Person): Person | undefined => { const both = [N.get(p.dad), N.get(p.mom)].filter((x): x is Person => !!x); return both.find((x) => x.house === p.house) ?? both[0]; };

export function treeDialog(N: Annals, start: { person?: number; house?: number }, visit: Open) {
  const A = N.A, open = new Set<number>();
  let house = start.house, focus = N.get(start.person), roots: Person[] = [];
  const bar = h('div', { class: 'row treebar' });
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

  const card = (b: Box<Person>) => {
    const p = b.p, mate = N.get(p.mate), up = roots.includes(p) && house === undefined ? lineUp(N, p) : undefined;
    return h('div', { class: `card${p.sits?.length ? ' crowned' : ''}${living(p) ? '' : ' gone'}${p === focus ? ' here' : ''}`, style: cardStyle(b, A.houses?.[p.house]?.color ?? '#46606d') },
      h('button', { type: 'button', class: 'open', title: `${fullName(p)}: Seite öffnen`, ...(p === focus ? { 'aria-current': 'true' } : {}), onclick: () => { d.close(); visit({ kind: 'person', id: p.id }); } }, portrait(A, p, 44), h('span', {}, h('b', {}, fullName(p)), h('small', {}, p.died === undefined ? `geboren ${p.born < 1 ? 'vor Jahr 1' : p.born}` : `${p.born < 1 ? 'vor 1' : p.born} bis ${p.died}`))),
      mate && h('button', { type: 'button', class: 'mate', title: `Stammbaum von ${fullName(mate)}`, onclick: () => { around(mate); draw(true); } }, `⚭ ${fullName(mate)}`),
      up && h('button', { type: 'button', class: 'fold up', title: 'Eltern zeigen', 'aria-label': `Eltern von ${fullName(p)} zeigen`, onclick: () => { roots = [up]; open.add(up.id); draw(false, p); } }, '‹'),
      foldButton(b, fullName(p), 'Kinder', () => { if (b.open) open.delete(p.id); else open.add(p.id); draw(false, p); }));
  };
  const tree = treeView('Stammbaum', card, kidsOf);
  /** `center`: die gewählte Person in die Mitte holen, sonst bleibt `keep` an seinem Platz */
  function draw(center: boolean, keep?: Person) {
    tree.draw(roots, open, center ? { center: focus } : { keep });
    title.textContent = house === undefined ? `Familie von ${focus ? fullName(focus) : ''}` : `Haus ${A.houses![house].name}`;
    const own = focus && A.houses?.[focus.house];
    bar.replaceChildren(...(house === undefined ? [own && !own.low ? h('button', { type: 'button', class: 'toggle', onclick: () => { whole(own.id); draw(true); } }, `Ganzes Haus ${own.name}`) : ''] : [focus ? h('button', { type: 'button', class: 'toggle', onclick: () => { around(focus!); draw(true); } }, 'Nur nahe Familie') : '']),
      tree.zoomer);
  }

  if (house !== undefined) whole(house); else if (focus) around(focus);
  const d = dialog('Stammbaum', bar, tree.frame), title = d.querySelector('h2')!;
  d.classList.add('wide', 'tree');
  draw(true);
}
