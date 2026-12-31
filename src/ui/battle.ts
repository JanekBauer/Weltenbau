/** Schlacht nachspielen: ansehen, wie sie war, oder selbst Befehle geben */
import type { Session } from '../app/session';
import { ORDERS, answer, exchange, fallen, left, open, replay, wonBy, type Fight } from '../core/history/battle';
import { canRewrite, rewrite } from '../core/history/edit';
import { me } from '../core/history/me';
import { FIELDS, TROOPS, troopName } from '../core/history/troops';
import { type Age, type War } from '../core/history/types';
import { hashStr, mulberry32 } from '../core/random';
import { Field, sign } from '../view/field';
import { armyBar } from './army';
import { short } from './chart';
import { choice, dialog } from './dialogs';
import { h, nf } from './dom';
import type { StoryPanel } from './storypanel';
import { plain } from './storytext';
import { tollText, troopUse, whyWon } from './wartexts';

const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** Schlachten auf der Seite eines Kriegs, die jüngsten zuerst */
export function battleList(P: StoryPanel, A: Age, w: War): Node[] {
  const list = w.battles.map((b, i) => ({ b, i })).filter((x) => x.b.told).reverse();
  if (!list.length) return w.battles.length ? [h('p', { class: 'hint' }, 'Von diesen Schlachten sind keine Einzelheiten überliefert.')] : [];
  return [h('h3', {}, 'Schlachten nachspielen'), h('div', { class: 'list' }, ...list.slice(0, 30).map(({ b, i }) => {
    const win = A.realms[b.told!.who[wonBy(w, b)]];
    return h('button', { type: 'button', class: 'realmrow', disabled: P.s.busy !== 'nein', onclick: () => battleDialog(P.s, w.id, i, (t) => P.act.said?.(t)) }, h('i', { class: 'dot', style: `background:${win.color}` }), h('span', {}, `${A.cities[b.told!.city].name}, Jahr ${b.year}`), h('b', {}, `Sieg für ${win.name}`));
  }))];
}

export function battleDialog(s: Session, war: number, at: number, say: (t: string) => void) {
  const A = s.age!, w = A.wars[war], b = w.battles[at], t = b.told!, city = A.cities[t.city], realms = t.who.map((r) => A.realms[r]), won = wonBy(w, b), seed = hashStr(`${s.world.seed}/${war}/${at}`);
  const seat = A.play && me(A) ? A.play.seat ?? -1 : -1, part = t.who.indexOf(seat), real = part >= 0 && b.year === A.year && !t.led && canRewrite(A, war, at);
  // Gleiche Farben auf beiden Seiten ließen sich auf dem Feld nicht unterscheiden
  const near = (a: string, c: string) => [1, 3, 5].reduce((x, i) => x + Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(c.slice(i, i + 2), 16)), 0) < 130;
  const GRASS = '#b5c78a', first = near(realms[0].color, GRASS) ? '#1d6fb8' : realms[0].color;
  const colors: [string, string] = [first, near(first, realms[1].color) || near(realms[1].color, GRASS) ? (near(first, '#a3195b') ? '#f2a600' : '#a3195b') : realms[1].color];
  const canvas = h('canvas', { class: 'field', role: 'img', 'aria-label': `Schlachtfeld vor ${city.name}` }), field = new Field(canvas, colors, seed);
  const tale = h('p', { class: 'tale', 'aria-live': 'polite' }), sides = h('div', { class: 'armies' }), bar = h('div', { class: 'battlebar' });
  let F: Fight = replay(t, won, seed), step = -1, run = 0, side: 0 | 1 = part === 1 ? 1 : 0, r = mulberry32(seed), moving = false, tries = 0;

  const draw = () => {
    sides.replaceChildren(...[0, 1].map((i) => {
      const lost = F.rounds.slice(0, step + 1).reduce((a, x) => a + x.lost[i].reduce((p, q) => p + q, 0), 0), mood = step < 0 ? 1 : F.rounds[step].mood[i], over = F.winner !== undefined && step >= F.rounds.length - 1;
      return h('div', {}, h('p', {}, h('i', { class: 'dot', style: `background:${colors[i]}` }), h('b', {}, realms[i].name), h('span', { class: 'meta' }, i ? ' verteidigt' : ' greift an')),
        h('p', { class: 'num' }, `${short(Math.round(t.men[i] - lost))} von ${short(t.men[i])}`), h('div', { class: 'mood', role: 'img', 'aria-label': `Kampfmut ${Math.round(mood * 100)} Prozent` }, h('i', { style: `width:${mood * 100}%;background:${mood < 0.45 ? 'var(--mark)' : 'var(--blue)'}` })),
        h('p', { class: 'hint' }, over ? (F.winner === i ? 'Sieger' : 'Geschlagen') : mood > 0.75 ? 'Entschlossen' : mood > 0.45 ? 'Angeschlagen' : 'Wankt'));
    }));
  };
  const button = (text: string, act: () => void, o: { main?: boolean; off?: boolean } = {}) => h('button', { type: 'button', class: o.main ? 'primary' : 'toggle', disabled: !!o.off, onclick: act }, text);
  const go = async (n: number, move = true) => { step = n; moving = true; draw(); tale.textContent = n < 0 ? intro() : F.rounds[n].text; await field.show(F, n, move && !calm.matches); moving = false; };
  const intro = () => `Jahr ${b.year}. ${realms[0].name} steht vor ${city.name}. Das Feld: ${FIELDS[t.field]}${t.walls ? ', dahinter die Mauern der Stadt' : ', die Stadt hat keine Mauern'}.`;

  /* So war es */
  const watch = () => {
    F = replay(t, won, seed); field.muster(F); run++;
    void go(-1, false); watchBar();
  };
  const watchBar = (playing = false) => bar.replaceChildren(h('div', { class: 'buttons' },
    playing ? button('Anhalten', () => { run++; watchBar(); }, { main: true }) : button(step >= F.rounds.length - 1 ? 'Noch einmal ansehen' : 'Ansehen', () => void play(), { main: true }),
    button('Ein Schritt zurück', () => { run++; void go(step - 1, false); watchBar(); }, { off: step < 0 }), button('Ein Schritt weiter', () => { run++; void go(step + 1); watchBar(); }, { off: step >= F.rounds.length - 1 })),
    real ? h('p', { class: 'hint' }, 'Du kannst diese Schlacht selbst führen. Das geht nur einmal, und das Ergebnis zählt.') : h('p', { class: 'hint' }, 'Oder gib selbst die Befehle und finde heraus, ob es anders hätte kommen können.'),
    h('div', { class: 'buttons' }, button('Selbst führen', lead)));
  const play = async () => {
    const mine = ++run;
    if (step >= F.rounds.length - 1) await go(-1, false);
    watchBar(true);
    while (mine === run && step < F.rounds.length - 1) { await go(step + 1); if (mine === run && !calm.matches) await new Promise((ok) => setTimeout(ok, 1100)); else if (mine === run) await new Promise((ok) => setTimeout(ok, 1800)); }
    if (mine === run) watchBar();
  };

  /* Selbst führen */
  const lead = () => {
    run++; tries++; r = mulberry32(seed + tries * 7919); F = open(t); field.muster(F);
    void go(-1, false); leadBar();
  };
  const leadBar = () => {
    const first = !F.rounds.length, pick = first && part < 0 ? choice('Du führst', [['0', realms[0].name], ['1', realms[1].name]], String(side), (v) => { side = +v as 0 | 1; leadBar(); }) : null;
    const men = F.men[side], riders = men[3] > men.reduce((a, x) => a + x, 0) * 0.02;
    bar.replaceChildren(...[pick?.el, h('p', {}, first ? `Welchen Befehl gibst du ${side ? 'den Verteidigern' : 'den Angreifern'}?` : 'Und jetzt?'),
      h('div', { class: 'orders' }, ...ORDERS.map((o, i) => h('button', { type: 'button', class: 'order', disabled: i === 2 && !riders, onclick: () => void order(i) }, h('b', {}, o.name), h('small', {}, i === 2 && !riders ? 'Du hast keine Reiter.' : o.hint)))),
      h('div', { class: 'buttons' }, button('Zurück zum wahren Verlauf', watch))].filter((x) => !!x));
  };
  const order = async (i: number) => {
    if (moving || F.winner !== undefined) return;
    if (real && !F.rounds.length && tries === 1) s.editStory((B) => { B.wars[war].battles[at].told!.led = true; });
    const foe = answer(F, (1 - side) as 0 | 1, r);
    exchange(F, side ? [foe, i] : [i, foe], r);
    for (const x of bar.querySelectorAll('button')) x.disabled = true;
    canvas.scrollIntoView({ block: 'nearest' });
    await go(F.rounds.length - 1);
    if (!d.isConnected) return;
    if (F.winner === undefined) { leadBar(); bar.querySelector<HTMLElement>('.order')?.focus({ preventScroll: true }); } else end();
  };
  const end = () => {
    const mine = F.winner === side, lost = fallen(F), now = left(F), counts = real && tries === 1, may = !counts && part < 0 && canRewrite(s.age!, war, at);
    const adopt = () => { const winner = F.winner!; s.editStory((B) => rewrite(B, war, at, winner, lost)); };
    if (counts) adopt();
    bar.replaceChildren(h('h3', {}, mine ? 'Sieg!' : 'Niederlage'), h('p', {}, `${short(lost[side])} deiner Leute sind gefallen, ${short(now[side])} stehen noch. Beim Gegner fallen ${short(lost[1 - side])} Kämpfer. ${F.winner === won ? 'So ging die Schlacht auch wirklich aus' : 'In Wahrheit ging es anders aus'}${counts ? ', ab jetzt gilt dein Ergebnis' : `, damals fielen ${short(t.lost[side])} auf deiner und ${short(t.lost[1 - side])} auf der anderen Seite`}.`),
      h('div', { class: 'buttons' }, ...(may ? [button('So soll es gewesen sein', () => { adopt(); d.close(); say(`Die Schlacht um ${city.name} ging so aus, wie du sie geführt hast.`); }, { main: true })] : []), button('Noch einmal führen', lead, { main: !may && !counts }), button('Zurück zum wahren Verlauf', watch)),
      ...(may || counts ? [] : [h('p', { class: 'hint' }, 'Die Geschichte bleibt, wie sie war.')]));
  };

  const reasons = h('details', { class: 'edit' }, h('summary', {}, 'Warum es so ausging'), ...whyWon(w, b).map((x) => h('p', {}, plain(A, x))), h('p', { class: 'hint' }, tollText(w, b)));
  const legend = h('details', { class: 'edit' }, h('summary', {}, 'Die Heere im Einzelnen'), ...[0, 1].flatMap((i) => {
    const k = A.cultures[realms[i].culture], mix = t.mix[i].map((v) => v / 100);
    return [h('h3', {}, realms[i].name), armyBar(mix), h('dl', { class: 'facts troops' }, ...TROOPS.flatMap((_, j) => (mix[j] > 0 ? [h('dt', { title: TROOPS[j].hint }, sign(j), troopName(A, k, j)), h('dd', {}, `${short(Math.round(t.men[i] * mix[j]))} (${nf.format(t.mix[i][j])} %)`), h('dd', { class: 'use' }, troopUse(j))] : [])))];
  }));
  const d = dialog(`Schlacht um ${city.name}`, h('div', { class: 'battle' }, sides, canvas, tale, bar, reasons, legend));
  d.classList.add('tabletop', 'battlefield');
  const size = new ResizeObserver(() => { if (!moving) void field.show(F, step, false); });
  size.observe(canvas);
  d.addEventListener('close', () => { run++; field.stop(); size.disconnect(); });
  watch();
}
