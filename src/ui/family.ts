/** Seiten zu Personen und Häusern und der Hof auf der Seite eines Reichs */
import { annals, type Reign } from '../core/history/annals';
import { makeArms, type Arms } from '../core/history/arms';
import { view } from '../core/history/dynasty';
import { bear, crownPerson, endLife, foundHouse, marry, shape } from '../core/history/edit';
import { HEROES, LAWS, LINES, STATS, TRAITS, addTrait, ageOf, bonus, by, dropTrait, fullName, calledOf, grown, heirs, inherits, kinWord, lifeOf, living, mateOf, person, rulerOf, score, seatOf, signed, type House, type Person } from '../core/history/persons';
import type { Envoy } from '../core/history/envoys';
import { POSTS } from '../core/history/me';
import { holdings, lordTitle, lordsOf } from '../core/history/fiefs';
import { TITLES } from '../core/history/politics';
import { alive, type Age, type Realm } from '../core/history/types';
import { armsDialog, armsSvg } from './arms';
import { curve } from './citytexts';
import { h, nf } from './dom';
import { LAW_TEXTS, houseRise, inLaws, lifeStory, mottoOf, traitText } from './lifetexts';
import { portrait } from './portrait';
import { makeups, percent } from './mixture';
import type { StoryPanel } from './storypanel';
import { names, plain, renameIn, rich } from './storytext';
import { treeDialog } from './tree';

export const houseArms = (A: Age, x: House, seed: string): Arms => x.arms ?? makeArms(`${seed}:haus:${x.id}`, x.color, A.cultures[x.folk].race);
export const titleFor = (r: Realm, p: Pick<Person, 'sex'>) => TITLES[r.gov][p.sex];
const years = (n: number) => (n === 1 ? 'ein Jahr' : `${nf.format(n)} Jahre`);
/** „814 bis 857“ oder „43 Jahre“ */
export const span = (A: Age, p: Person) => (p.died === undefined ? years(ageOf(A, p)) : `${p.born < 1 ? 'vor Jahr 1' : p.born} bis ${p.died}`);
/** Was diese Person ist, in wenigen Worten */
export function station(A: Age, p: Person): string {
  const seat = seatOf(A, p), last = p.sits?.at(-1), R = last && A.realms[last[0]], court = p.at >= 0 ? A.realms[p.at] : undefined;
  if (seat) return `${titleFor(seat, p)} von ${seat.name}`;
  const fief = living(p) && court ? lordTitle(A, p) : undefined;
  if (fief) return `${fief}, ${court!.name}`;
  if (R && last) return `${titleFor(R, p)} von ${R.name}, ${last[1]} bis ${last[2]}`;
  if (living(p) && court?.ruler.regent === p.id) return `${by(p, 'Regent', 'Regentin')} von ${court.name}`;
  const post = living(p) && court ? envoyOf(court, p) : undefined;
  if (post) return `${officeName(A, post, p)} am Hof von ${court!.name}`;
  if (p.hero !== undefined) return `${HEROES[p.hero][p.sex]}${court ? ` aus ${court.name}` : ''}`;
  return court ? `Am Hof von ${court.name}` : living(p) ? 'Ohne Hof' : '';
}
const envoyOf = (r: Realm, p: Person) => r.envoys?.find((e) => e.who === p.id);
/** „Kanzlerin, spricht für die Calasi“ */
const officeName = (A: Age, e: Envoy, p: Person) => `${by(p, ...POSTS[e.post ?? 0])} und Stimme der ${A.cultures[e.folk].name}`;
/** Völker, die im Reich zahlreich sind: wer für sie am Hof spricht und welches Amt sie haben */
function voices(P: StoryPanel, A: Age, r: Realm): HTMLElement[] {
  const list = r.envoys ?? [], mix = makeups(A).get(r.id);
  if (!list.length) return [];
  const row = (e: Envoy) => {
    const p = person(A, e.who), k = A.cultures[e.folk], part = mix ? `${percent((mix.folk.get(e.folk) ?? 0) / mix.all)} im Reich` : '';
    if (living(p)) return personRow(P, A, p, `${by(p, ...POSTS[e.post ?? 0])} seit dem Jahr ${e.since}, spricht für die ${k.name} (${part})`);
    return h('button', { type: 'button', class: 'realmrow who', onclick: () => P.act.open({ kind: 'volk', id: k.id }) }, h('i', { style: `background:${k.color}` }), h('span', {}, k.name, h('small', {}, `${part}, ohne Stimme am Hof seit dem Jahr ${e.since}`)));
  };
  return [h('h3', {}, 'Völker am Hof'), h('p', { class: 'hint' }, 'Stellt ein Volk ein Zehntel des Reichs, verlangt es ein Amt am Hof. Bekommt es eines, bleiben seine Städte ruhiger. Kluge und gütige Herrscher stimmen eher zu.'), h('div', { class: 'list' }, ...list.map(row))];
}
/** Zeile mit Bild, die zur Person führt */
export function personRow(P: StoryPanel, A: Age, p: Person, info: string) {
  return h('button', { type: 'button', class: `realmrow who${living(p) ? '' : ' gone'}`, onclick: () => P.act.open({ kind: 'person', id: p.id }) }, portrait(A, p, 38), h('span', {}, fullName(p), h('small', {}, info)), h('b', {}, span(A, p)));
}
const rowsOf = (P: StoryPanel, A: Age, title: string, list: Person[], info: (p: Person) => string) => (list.length ? [h('h3', {}, title), h('div', { class: 'list' }, ...list.map((p) => personRow(P, A, p, info(p))))] : []);
/** Herrscher mit Jahren, in der Reihenfolge ihrer Zeit */
export function reignList(P: StoryPanel, list: Reign[], text: (x: Reign) => string) {
  return h('ol', { class: 'reigns' }, ...list.map((x) => h('li', {}, h('span', { class: 'when' }, `${x.from < 1 ? '' : x.from}${x.to === undefined ? ' bis heute' : `–${x.to}`}`), h('p', {}, P.ref('person', x.p.id, fullName(x.p)), text(x)))));
}
const open = (P: StoryPanel, A: Age, start: { person?: number; house?: number }) => treeDialog(annals(P.s.story, A), start, (r) => P.act.open(r));

/* ---------- Hof eines Reichs ---------- */

/** Die Herrscher eines untergegangenen Reichs */
export function past(P: StoryPanel, A: Age, r: Realm): HTMLElement[] {
  const all = annals(P.s.story, A).reigns(r.id);
  return all.length ? [h('section', {}, h('h2', {}, 'Herrscher'), reignList(P, [...all].reverse(), (x) => (inherits(r.gov) ? `, Haus ${A.houses![x.p.house].name}` : '')))] : [];
}

/** Herrscher, Erbfolge und alle, die am Hof etwas zählen */
export function court(P: StoryPanel, A: Age, r: Realm): HTMLElement[] {
  const king = rulerOf(A, r), N = annals(P.s.story, A), past = N.reigns(r.id);
  if (!king) return [];
  const law = r.law ?? 0, line = inherits(r.gov) ? heirs(A, r, king) : [], mate = mateOf(A, king), regent = person(A, r.ruler.regent), shown = new Set([king.id]), rows: HTMLElement[] = [];
  const row = (p: Person | undefined, info: string) => { if (!living(p) || shown.has(p.id)) return; shown.add(p.id); rows.push(personRow(P, A, p, info)); };
  if (r.ruler.regent !== undefined) row(regent, by(regent ?? king, 'regiert als Regent', 'regiert als Regentin'));
  row(mate, mate ? by(mate, 'Ehemann', 'Ehefrau') : '');
  const at = ['Erste', 'Zweite', 'Dritte', 'Vierte'];
  line.slice(0, 4).forEach((p, i) => { const w = kinWord(p, king), seat = seatOf(A, p); row(p, `${at[i]}${by(p, 'r', '')} der Erbfolge${w ? `, ${w}` : ''}${seat ? `, herrscht in ${seat.name}` : ''}`); });
  const lords = lordsOf(A, r.id);
  for (const p of A.people ?? []) if (p.at === r.id && p.hero !== undefined && living(p)) row(p, HEROES[p.hero][p.sex]);
  return [h('section', { class: 'court' }, h('div', { class: 'between' }, h('h2', {}, 'Am Hof'), h('button', { type: 'button', class: 'toggle', onclick: () => open(P, A, { person: king.id }) }, 'Stammbaum')),
    h('p', { class: 'hint' }, inherits(r.gov) ? `${LAWS[law]}${law === 0 || law === 3 ? `, ${LINES[r.line ?? 0]}` : ''}.${line.length ? '' : ' Es gibt niemanden, der erben könnte.'}` : `${r.gov === 3 ? 'Der Rat wählt, wer folgt.' : 'Die Priester wählen, wer folgt.'}`), inherits(r.gov) && LAW_TEXTS[law] ? h('p', { class: 'hint' }, LAW_TEXTS[law]) : '',
    h('div', { class: 'list' }, ...rows),
    ...voices(P, A, r),
    ...(lords.length ? [P.edit(`lehen${r.id}`, lords.length === 1 ? 'Ein Lehnsmann' : `${lords.length} Lehnsleute`, h('div', { class: 'list' }, ...lords.map(({ p, l }) => personRow(P, A, p, `${lordTitle(A, p, l)}, ${l.length === 1 ? 'eine Stadt' : `${l.length} Städte`}`))))] : []),
    ...(past.length > 1 ? [P.edit(`throne${r.id}`, `Alle ${past.length} Herrscher seit ${past[0].from < 1 ? 'Beginn' : `dem Jahr ${past[0].from}`}`, reignList(P, [...past].reverse(), (x) => (inherits(r.gov) || A.houses![x.p.house].fame > 5 ? `, Haus ${A.houses![x.p.house].name}` : '')))] : []),
    ...(inherits(r.gov) ? [P.edit(`erbe${r.id}`, 'Erbrecht ändern',
      P.pick('rc-erbe', 'Wer erbt?', LAWS.map((n, i) => [i, n]), law, (v) => P.s.editStory((B) => { B.realms[r.id].law = v; })),
      P.pick('rc-linie', 'Vorrang', LINES.map((n, i) => [i, n]), r.line ?? 0, (v) => P.s.editStory((B) => { B.realms[r.id].line = v; })))] : []))];
}

/* ---------- Eine Person ---------- */

/** Wer käme als Ehepartner infrage? Zuerst die Höfe, mit denen man sich versteht. */
function matches(A: Age, p: Person): Person[] {
  return (A.people ?? []).filter((q) => q !== p && living(q) && grown(A, q) && !mateOf(A, q) && !kinWord(p, q) && !kinWord(q, p) && Math.abs(ageOf(A, q) / lifeOf(A, q) - ageOf(A, p) / lifeOf(A, p)) < 0.4)
    .sort((a, b) => (a.sex === p.sex ? 1 : 0) - (b.sex === p.sex ? 1 : 0) || (A.houses![b.house].fame - A.houses![a.house].fame)).slice(0, 80);
}
export function values(p: Person) {
  return h('dl', { class: 'values' }, ...p.stats.flatMap((v, i) => { const b = bonus(v); return [h('dt', {}, STATS[i]), h('dd', {}, h('i', { style: `width:${((score(v) - 2) / 16) * 100}%`, class: b < 0 ? 'low' : '' })), h('dd', { class: 'num' }, String(score(v))), h('dd', { class: `num mod${b < 0 ? ' low' : ''}` }, signed(b))]; }));
}
export function personPage(P: StoryPanel, A: Age, p: Person): HTMLElement[] {
  const s = P.s, N = annals(s.story, A), free = s.busy === 'nein', live = p.died === undefined, x = A.houses![p.house], k = A.cultures[p.folk], seat = seatOf(A, p), mate = N.get(p.mate), court = p.at >= 0 ? A.realms[p.at] : undefined;
  const log = s.story!.log.filter((e) => e.year <= A.year && e.text.includes(`{p:${p.id}|`));
  const rename = P.name(p.name, 'Name', (v) => {
    const name = v.replace(/[{}|]/g, '');
    if (!name) return;
    s.editStory((B) => {
      if (live) shape(B, p.id, (q) => { q.name = name; }); else { const d = s.story!.dead!, i = d.findIndex((q) => q.id === p.id); if (i >= 0) d[i] = { ...d[i], name }; }
      renameIn(s.story!.log, p.id, calledOf({ name, nr: p.nr }));
    });
  });
  const kids = N.kidsOf(p), sibs = N.siblingsOf(p), folks = [N.get(p.dad), N.get(p.mom)].filter((q): q is Person => !!q), quirks = p.traits.map((i) => TRAITS[i].name);
  const meta = h('p', { class: 'meta' }), fiefs = live && !seat ? holdings(A, p.id).sort((a, b) => b.pop - a.pop) : [];
  if (seat) meta.append(`${titleFor(seat, p)} von `, P.ref('reich', seat.id, seat.name), ` seit dem Jahr ${p.sits!.at(-1)![1]}`);
  else if (live && court && fiefs.length) meta.append(`${lordTitle(A, p, fiefs)}, Lehen von `, P.ref('reich', court.id, court.name));
  else if (live && court) meta.append(court.ruler.regent === p.id ? `${by(p, 'Regent', 'Regentin')} von ` : envoyOf(court, p) ? `${officeName(A, envoyOf(court, p)!, p)} am Hof von ` : 'Am Hof von ', P.ref('reich', court.id, court.name));
  else meta.append(live ? 'Ohne Hof' : `Lebte ${span(A, p).includes('vor') ? '' : 'vom Jahr '}${p.born < 1 ? 'bis zum Jahr' : `${p.born} bis`} ${p.died}`);
  const reigns = (p.sits ?? []).filter((q) => q[2] !== undefined || q[0] !== seat?.id);
  const set = (job: (q: Person) => void) => s.editStory((B) => shape(B, p.id, job));
  return [
    h('section', { class: 'place' }, P.head(rename), meta,
      h('div', { class: 'withshield bust' }, portrait(A, p, 92), h('p', {}, ...(p.nick ? [h('b', {}, fullName(p)), h('br')] : []), `${live ? `${years(ageOf(A, p))} alt` : `Starb mit ${years(ageOf(A, p)).replace(/e$/, 'en')}${p.end ? ` ${plain(A, p.end)}` : ''}`}, Haus `, P.ref('haus', x.id, x.name), `. ${p.hero !== undefined ? `${HEROES[p.hero][p.sex]}. ` : ''}${quirks.length ? `${by(p, 'Er', 'Sie')} ${live ? 'ist' : 'war'} ${names(quirks)}.` : ''}`)),
      values(p),
      p.traits.length ? h('dl', { class: 'facts' }, ...p.traits.flatMap((i) => [h('dt', {}, TRAITS[i].name), h('dd', {}, traitText(i))])) : '',
      P.facts([['Volk', `${k.name} (${A.races[k.race].name})`], ['Geboren', p.born < 1 ? 'vor Jahr 1' : `Jahr ${p.born}`], ['Außer der Ehe geboren', p.bast ? 'ja' : null]]),
      h('div', { class: 'buttons' }, h('button', { type: 'button', class: 'primary', onclick: () => open(P, A, { person: p.id }) }, 'Stammbaum öffnen'),
        live && P.act.begin && (A.play?.who === p.id && !A.play.over ? h('button', { type: 'button', class: 'toggle', onclick: () => P.act.open({ kind: 'spiel', id: 0 }) }, 'Zu deiner Rolle') : h('button', { type: 'button', class: 'toggle', disabled: !free || !s.ground, onclick: () => P.act.begin!(p.id) }, 'Als diese Person spielen')))),
    h('section', {}, h('h2', {}, 'Lebenslauf'), ...lifeStory(A, N, s.story!.series, p).map((t) => h('p', {}, ...rich(A, t, P.act.open)))),
    ...(reigns.length ? [h('section', {}, h('h2', {}, live && seat ? 'Frühere Throne' : 'Throne'), h('div', { class: 'list' }, ...reigns.map(([realm, from, to]) => P.ref('reich', realm, `${titleFor(A.realms[realm], p)} von ${A.realms[realm].name}, Jahr ${from} bis ${to}`))))] : []),
    h('section', {}, h('h2', {}, 'Familie'),
      ...rowsOf(P, A, mate && !living(mate) && live ? 'Verwitwet' : 'Verheiratet', mate ? [mate] : [], (q) => `Haus ${A.houses![q.house].name}`),
      ...rowsOf(P, A, 'Kinder', kids, (q) => station(A, q)), ...rowsOf(P, A, 'Eltern', folks, (q) => station(A, q)), ...rowsOf(P, A, 'Geschwister', sibs, (q) => station(A, q)),
      ...(mate || kids.length || folks.length || sibs.length ? [] : [h('p', { class: 'hint' }, 'Über die Familie ist nichts bekannt.')])),
    ...(live ? [h('section', {}, h('h2', {}, 'Ändern'),
      ...(grown(A, p) ? [P.pick('pe-ehe', mateOf(A, p) ? 'Neu verheiraten mit' : 'Verheiraten mit', [[-2, 'Wählen'], [-1, 'jemandem aus einem kleinen Haus'], ...matches(A, p).map((q): [number, string] => [q.id, `${calledOf(q)}, ${ageOf(A, q)}, ${q.at >= 0 ? A.realms[q.at].name : `Haus ${A.houses![q.house].name}`}`])], -2, (v) => { if (v > -2) s.editStory((B) => marry(B, p.id, v < 0 ? undefined : v)); })] : []),
      P.pick('pe-thron', 'Auf den Thron setzen', [[-1, 'Reich wählen'], ...A.realms.filter((r) => alive(r) && r !== seat).sort((a, b) => a.name.localeCompare(b.name)).map((r): [number, string] => [r.id, r.name])], -1, (v) => { if (v >= 0) s.editStory((B) => crownPerson(B, v, p.id)); }),
      h('div', { class: 'buttons' }, ...(grown(A, p) ? [h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => s.editStory((B) => bear(B, p.id)) }, 'Kind bekommen'), h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => s.editStory((B) => foundHouse(B, p.id)) }, 'Eigenes Haus gründen')] : []),
        h('button', { type: 'button', class: 'toggle', disabled: !free, onclick: () => { s.editStory((B, G) => endLife(B, G, p.id)); P.act.said?.(`${fullName(p)} ist gestorben. Rückgängig macht es ungeschehen.`); } }, 'Sterben lassen')),
      P.edit('person', 'Werte und Wesen ändern',
        P.word('pe-bei', 'Beiname', p.nick ?? '', (v) => set((q) => { if (v) q.nick = v; else delete q.nick; }), true),
        P.years('Alter', ageOf(A, p), Math.round(lifeOf(A, p) * 1.15), (v) => set((q) => { q.born = A.year - v; })),
        ...p.stats.map((v, i) => P.points(STATS[i], score(v), (n) => set((q) => { q.stats[i] = (n - 3) / 15; }))),
        h('div', { class: 'traits' }, ...p.traits.map((i) => h('button', { type: 'button', class: 'toggle', disabled: !free, title: 'Entfernen', 'aria-label': `${TRAITS[i].name} entfernen`, onclick: () => set((q) => dropTrait(q, i)) }, `${TRAITS[i].name} ×`))),
        P.pick('pe-wesen', 'Wesenszug hinzufügen', [[-1, 'Wählen'], ...TRAITS.map((q, i): [number, string] => [i, q.name]).filter(([i]) => !p.traits.includes(i))], -1, (v) => { if (v >= 0) set((q) => addTrait(q, v)); }),
        P.pick('pe-ruf', 'Berühmt als', [[-1, 'niemand Besonderes'], ...HEROES.map((q, i): [number, string] => [i, q[p.sex]])], p.hero ?? -1, (v) => set((q) => { if (v < 0) delete q.hero; else q.hero = v; }))))] : []),
    h('section', {}, h('h2', {}, 'Chronik'), P.log(log, A, 'Keine Einträge.')),
  ];
}

/* ---------- Ein Haus ---------- */

export const fameWord = (f: number) => (f > 45 ? 'weltberühmt' : f > 22 ? 'mächtig' : f > 9 ? 'angesehen' : f > 3 ? 'bekannt' : 'unbedeutend');
export function housePage(P: StoryPanel, A: Age, x: House): HTMLElement[] {
  const s = P.s, N = annals(s.story, A), free = s.busy === 'nein', all = N.members(x.id), here = all.filter(living), thrones = N.thronesOf(x.id), now = thrones.filter((t) => t.to === undefined && living(t.p)), k = A.cultures[x.folk], arms = houseArms(A, x, s.world.seed);
  const ids = new Set(all.map((p) => p.id)), tag = `{h:${x.id}}`, log = s.story!.log.filter((e) => e.year <= A.year && (e.text.includes(tag) || (e.weight > 1 && [...e.text.matchAll(/\{p:(\d+)\|/g)].some((m) => ids.has(+m[1])))));
  const from = x.from !== undefined ? A.houses![x.from] : undefined, first = N.get(x.first), realms = new Set(thrones.map((t) => t.realm));
  const order = (p: Person) => (seatOf(A, p) ? 0 : p.at >= 0 && kinWord(p, rulerOf(A, A.realms[p.at]) ?? p) ? 1 : 2) * 1e4 + p.born;
  const color = h('input', { type: 'color', value: x.color, 'aria-label': 'Farbe des Hauses', disabled: !free, onchange: () => { color.blur(); s.editStory((B) => { B.houses![x.id].color = color.value; }); } });
  return [
    h('section', { class: 'place' }, P.head(P.name(x.name, 'Name des Hauses', (v) => s.editStory((B) => { B.houses![x.id].name = v; for (const r of B.realms) if (alive(r)) view(B, r); }))),
      h('p', { class: 'meta' }, `Haus der ${k.name} (${A.races[k.race].name}), ${x.since < 1 ? 'uralt' : `bekannt seit dem Jahr ${x.since}`}${x.gone !== undefined ? `, erloschen im Jahr ${x.gone}` : ''}`), h('p', { class: 'motto' }, `„${mottoOf(x, s.world.seed)}“`),
      h('div', { class: 'withshield' }, h('button', { type: 'button', class: 'shield', disabled: !free, title: 'Wappen ändern', 'aria-label': `Wappen des Hauses ${x.name} ändern`, onclick: () => armsDialog(`Haus ${x.name}`, arms, k.race, (a) => s.editStory((B) => { if (a) B.houses![x.id].arms = a; else delete B.houses![x.id].arms; })) }, armsSvg(arms, 64)),
        h('p', {}, now.length ? `Das Haus regiert ${names(now.map((t) => A.realms[t.realm].name))}. ` : x.gone !== undefined ? '' : 'Das Haus sitzt auf keinem Thron. ', ...(first ? ['Es beginnt mit ', P.ref('person', first.id, fullName(first)), '. '] : []), ...(from ? ['Es stammt vom Haus ', P.ref('haus', from.id, from.name), ' ab.'] : []))),
      P.facts([['Ansehen', x.gone === undefined ? fameWord(x.fame) : null], ['Lebende Mitglieder', nf.format(here.length)], ['Bekannte Mitglieder', nf.format(all.length)], ['Herrscher', thrones.length ? `${thrones.length} auf ${realms.size === 1 ? 'einem Thron' : `${realms.size} Thronen`}` : null]]),
      h('div', { class: 'between' }, h('span', {}, 'Farbe des Hauses'), color),
      h('button', { type: 'button', class: 'primary', disabled: !all.length, onclick: () => open(P, A, { house: x.id }) }, 'Stammbaum öffnen')),
    ...((C) => (C ? [h('section', {}, h('h2', {}, 'Aufstieg und Fall'), h('p', { class: 'hint' }, 'So viele Menschen lebten in den Reichen, die das Haus regierte.'), C)] : []))(curve(houseRise(A, N, s.story!.series, x.id))),
    ...((L) => (L.length ? [h('section', {}, h('h2', {}, 'Verschwägerte Häuser'), h('div', { class: 'list' }, ...L.map(([id, n]) => h('button', { type: 'button', class: 'realmrow', onclick: () => P.act.open({ kind: 'haus', id }) }, h('i', { style: `background:${A.houses![id].color}` }), h('span', {}, A.houses![id].name), h('b', {}, n === 1 ? 'eine Ehe' : `${n} Ehen`)))), h('p', { class: 'hint' }, 'Auch auf der Erde wurden Reiche oft geheiratet statt erobert. Die Habsburger kamen so an Burgund, Spanien, Böhmen und Ungarn.'))] : []))(inLaws(N, x.id).slice(0, 6)),
    ...(here.length ? [h('section', {}, h('h2', {}, 'Lebende Mitglieder'), h('div', { class: 'list' }, ...here.sort((a, b) => order(a) - order(b)).slice(0, 24).map((p) => personRow(P, A, p, station(A, p)))))] : []),
    ...(thrones.length ? [h('section', {}, h('h2', {}, 'Herrscher aus diesem Haus'), reignList(P, [...thrones].reverse().slice(0, 60), (t) => `, ${A.realms[t.realm].name}`))] : []),
    h('section', {}, h('h2', {}, 'Chronik'), P.log(log, A, 'Keine Einträge.')),
  ];
}
