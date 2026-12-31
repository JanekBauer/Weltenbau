/** Das Weltbuch: die ganze Geschichte zum Lesen, Drucken und Weitergeben. */
import type { Session } from '../app/session';
import { download, fileName } from '../app/storage';
import { annals } from '../core/history/annals';
import { epochs } from '../core/history/epochs';
import { RULES } from '../core/history/faith';
import { armsOf } from '../core/history/arms';
import { ageName } from '../core/history/history';
import { provincesOf } from '../core/history/provinces';
import { HEROES, fullName, living, rulerOf } from '../core/history/persons';
import { TITLES, citiesOf, reasonName } from '../core/history/politics';
import { NO_FOLK, STEP, alive, type Age, type Happening, type Realm, type Story } from '../core/history/types';
import { landShare } from '../core/tectonics';
import { armsSvg } from './arms';
import { Atlas } from './atlas';
import { short } from './chart';
import { coords } from './describe';
import { placeLines, placesOf, titleOf } from './places';
import { PLACE_WORDS } from '../core/places';
import { relicWhere, relicWord } from './relics';
import { h, icon, nf } from './dom';
import { houseArms, titleFor } from './family';
import { toFaith } from './faiths';
import { NOTE_KINDS } from './notes';
import { govName, line, names, plain, stateOf } from './storytext';
import { likeOnEarth } from './citytexts';
import { creedOf } from './faithtexts';
import { lifeStory, mottoOf } from './lifetexts';
import { govText } from './realmtexts';
import { EPOCH_EARTH, records } from './records';
import { warStory } from './wartexts';
import { calendarPart, when } from './calendar';
import { moonPart } from './moons';
import { chapters, rulersOf, spread } from './retell';
import css from './book.css?inline';

const epoch = (tech: number) => { const n = ageName(tech); return n === 'Mittelalter' ? 'im Mittelalter' : `in der ${n}`; };
const people = (n: number) => `${short(Math.round(n))} Menschen`;
const sum = (S: Story, key: string, year: number) => line(S.series, key, Math.floor(year / STEP), Math.floor(year / STEP))[0];

const p = (...x: (Node | string)[]) => h('p', {}, ...x);
const events = (s: Session, A: Age, list: Happening[]) => h('ol', { class: 'log' }, ...list.map((e) => h('li', { class: e.weight >= 3 ? 'big' : '' }, h('b', {}, String(e.year)), h('span', {}, s.world.calendar ? h('i', { class: 'day' }, `${when(s, e)}: `) : '', plain(A, e.text)))));
const facts = (list: [string, string][]) => h('dl', {}, ...list.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]));

function realmPart(s: Session, A: Age, r: Realm, frames: Age[], log: Happening[]): HTMLElement {
  const k = A.cultures[r.culture], own = citiesOf(A, r.id).sort((a, b) => b.pop - a.pop), reigns = annals(s.story, A).reigns(r.id), kings = reigns.length > 1 ? reigns.map((x) => ({ name: fullName(x.p), house: A.houses![x.p.house].name, since: x.from })) : rulersOf(frames, r.id), mine = log.filter((e) => e.weight >= 2 && e.realms.includes(r.id)), wars = A.wars.filter((w) => w.sides.flat().includes(r.id));
  const live = alive(r), king = rulerOf(A, r), title = TITLES[r.gov][king?.sex ?? 0];
  return h('section', { class: 'realm' }, h('header', {}, armsSvg(armsOf(A, r, s.world.seed), 62), h('div', {}, h('h3', {}, r.name), h('p', { class: 'sub' }, live ? `${govName(r)} der ${k.name}, gegründet im Jahr ${r.founded}` : `Gegründet im Jahr ${r.founded}, untergegangen im Jahr ${r.gone}`))),
    live ? p(`${people(r.pop)} leben in ${r.cities === 1 ? 'einer Stadt' : `${nf.format(r.cities)} Städten`} und auf dem Land, auf ${short(r.cells * 510.07e6 / A.pop.length)} km². Hauptstadt ist ${A.cities[r.capital].name}${own.length > 1 ? `, weitere große Städte sind ${names(own.filter((c) => c.id !== r.capital).slice(0, 3).map((c) => c.name))}` : ''}. ${title} ist ${king ? fullName(king) : r.ruler.name}${r.gov === 3 ? '' : ` aus dem Haus ${r.ruler.house}`}.${wars.length ? ` Das Reich führte ${wars.length === 1 ? 'einen Krieg' : `${wars.length} Kriege`}.` : ''}`)
      : p(`Das Reich der ${k.name} bestand ${r.gone! - r.founded} Jahre.${wars.length ? ` In dieser Zeit führte es ${wars.length === 1 ? 'einen Krieg' : `${wars.length} Kriege`}.` : ''}`),
    live && provincesOf(A, r.id).length > 1 ? p(h('b', {}, 'Provinzen: '), provincesOf(A, r.id).map((x) => `${x.name} (${A.cities[x.seat].name})`).join(', '), '.') : '',
    kings.length > 1 ? p(h('b', {}, 'Bekannte Herrscher: '), spread(kings, 9).map((x) => `${x.name}${r.gov === 3 ? '' : ` (${x.house})`} ab ${x.since}`).join(', '), '.') : '',
    mine.length ? events(s, A, spread(mine, 5)) : '');
}

/** Ein Herrscherhaus mit seinen bekanntesten Köpfen */
function housePart(s: Session, A: Age, id: number): HTMLElement {
  const N = annals(s.story, A), x = A.houses![id], all = N.thronesOf(id), first = all[0], now = all.filter((t) => t.to === undefined && living(t.p)), lands = [...new Set(all.map((t) => t.realm))], known = [...new Map(all.filter((t) => t.p.nick).map((t) => [t.p.id, t])).values()], long = all.reduce((a, b) => ((b.to ?? A.year) - b.from > (a.to ?? A.year) - a.from ? b : a));
  return h('section', { class: 'realm' }, h('header', {}, armsSvg(houseArms(A, x, s.world.seed), 50), h('div', {}, h('h3', {}, `Haus ${x.name}`), h('p', { class: 'sub' }, `${all.length} Herrscher vom Jahr ${first.from} bis ${now.length ? 'heute' : Math.max(...all.map((t) => t.to ?? A.year))}`))),
    p(`${fullName(first.p)} war die erste Person des Hauses auf einem Thron, in ${A.realms[first.realm].name}. ${lands.length > 1 ? `Später herrschte die Familie auch in ${names(spread(lands.filter((q) => q !== first.realm), 5).map((q) => A.realms[q].name))}. ` : ''}${now.length ? `Heute regiert sie ${names(now.map((t) => A.realms[t.realm].name))}. ` : x.gone !== undefined ? `Im Jahr ${x.gone} ist das Haus erloschen. ` : 'Heute sitzt sie auf keinem Thron. '}Am längsten herrschte ${fullName(long.p)}, ${(long.to ?? A.year) - long.from} Jahre. Der Wahlspruch lautet „${mottoOf(x, s.world.seed)}“.${known.length ? ` In Erinnerung bleiben ${names(spread(known, 5).map((t) => `${fullName(t.p)} (${titleFor(A.realms[t.realm], t.p)} von ${A.realms[t.realm].name})`))}.` : ''}`));
}

/** Baut den Inhalt. `map` liefert eine Karte als Bildadresse, `tick` lässt dem Browser zwischendurch Luft. */
export async function writeBook(s: Session, map: (A: Age | undefined) => string, tick: (text: string) => Promise<boolean>): Promise<HTMLElement | null> {
  const S = s.story!, A = s.age!, w = s.world, until = A.year, log = S.log.filter((e) => e.year <= until), frames = [...S.frames.filter((f) => f.year < until), A], eras = epochs(S, A, until), parts = chapters(S, until, 6, eras);
  const picture = (a: Age | undefined, text: string) => h('figure', {}, h('img', { src: map(a), alt: text }), h('figcaption', {}, text));
  const living = A.realms.filter(alive).sort((a, b) => b.pop - a.pop), towns = A.cities.filter(alive).sort((a, b) => b.pop - a.pop), wars = [...A.wars].sort((a, b) => b.dead - a.dead).slice(0, 12).sort((a, b) => a.start - b.start);
  const everyone = sum(S, 'landvolk', until) + sum(S, 'stadtvolk', until) || A.pop.reduce((a, b) => a + b, 0);
  const peak = (r: Realm) => Math.max(0, ...(S.series[`r${r.id}.leute`]?.v ?? []));
  const fallen = A.realms.filter((r) => !alive(r) && r.gone! - r.founded > 40).sort((a, b) => peak(b) - peak(a)).slice(0, 6);
  const top = Math.max(...w.f.height) - w.sea;
  const L = placesOf(s), book = h('article', { class: 'book', lang: 'de' });

  if (!(await tick('Die Weltkarte wird gezeichnet.'))) return null;
  book.append(h('header', { class: 'cover' }, h('h1', {}, w.name), h('p', { class: 'sub' }, `Die Geschichte der Welt bis zum Jahr ${until}${S.name ? `, erzählt in „${S.name}“` : ''}`), picture(A, `Die Reiche im Jahr ${until}`)));

  const folk = A.cultures.map((k) => ({ k, n: 0 }));
  A.pop.forEach((n, c) => { if (A.folk[c] !== NO_FOLK) folk[A.folk[c]].n += n; });
  for (const c of towns) folk[c.culture].n += c.pop;
  const kinds = folk.filter((x) => x.n > 100).sort((a, b) => b.n - a.n);
  const contents: [string, HTMLElement][] = [];
  const add = (title: string, ...kids: (Node | string)[]) => { const e = h('section', { class: 'part' }, h('h2', { id: `teil-${contents.length + 1}` }, title), ...kids); contents.push([title, e]); };

  if (!(await tick('Die Welt wird beschrieben.'))) return null;
  add('Die Welt', p(`${w.name} ist zu ${Math.round(landShare(w) * 100)} Prozent von Land bedeckt. Der höchste Berg ragt ${nf.format(Math.round(top / 10) * 10)} Meter über das Meer. ${w.climate.warm > 1.5 ? 'Es ist eine warme Welt.' : w.climate.warm < -1.5 ? 'Es ist eine kalte Welt.' : 'Das Klima ist mild wie auf der Erde.'} Im Jahr ${until} leben hier ${people(everyone)} in ${nf.format(towns.length)} Städten und ${nf.format(living.length)} Reichen.`), ...(L?.names.size ? [p(placeLines(L, (c) => w.f.height[c]).join(' '))] : []), picture(undefined, 'Das Land ohne Grenzen'));
  add('Die Völker', p(`${kinds.length === 1 ? 'Ein Volk bewohnt' : `${nf.format(kinds.length)} Völker bewohnen`} die Welt. Jedes spricht seine eigene Sprache.`), h('div', { class: 'cols' }, ...kinds.map(({ k, n }) => {
    const home = towns.filter((c) => c.culture === k.id)[0];
    return h('section', { class: 'folk' }, h('h3', {}, h('i', { style: `background:${k.color}` }), k.name), p(`${A.races[k.race].name}, ${short(Math.round(n))} Angehörige. ${home ? `Ihre größte Stadt ist ${home.name}. ` : 'Sie haben keine eigenen Städte mehr. '}${k.from !== undefined ? `Im Jahr ${k.since} haben sie sich von den ${A.cultures[k.from].name} gelöst, ihre Sprachen sind verwandt. ` : ''}Sie folgen ${toFaith(A.faiths[k.faith].name)} und leben ${epoch(k.tech)}.`));
  })));
  const creeds = A.faiths.filter((f) => f.gone === undefined).map((f) => ({ f, C: towns.filter((c) => c.faith === f.id) })).filter((x) => x.C.length).sort((a, b) => b.C.length - a.C.length);
  if (creeds.length) add('Die Glauben', h('div', { class: 'cols' }, ...creeds.map(({ f, C }) => h('section', { class: 'folk' }, h('h3', {}, h('i', { style: `background:${f.color}` }), f.name),
    creedOf(f.name) ? p(creedOf(f.name)!.text) : '', p(`${f.from !== undefined ? `Im Jahr ${f.since} von „${A.faiths[f.from].name}“ abgespalten. ` : f.since > 1 ? `Seit dem Jahr ${f.since} verkündet. ` : ''}${C.length === 1 ? 'Eine Stadt folgt' : `${nf.format(C.length)} Städte folgen`} ihm.${f.holy !== undefined && alive(A.cities[f.holy]) ? ` Seine heilige Stadt ist ${A.cities[f.holy].name}, sie gehört zu ${A.realms[A.cities[f.holy].realm].name}.` : ''}${f.rule !== undefined ? ` Sein wichtigstes Gebot ist ${{ Kampf: 'der Kampf', Frieden: 'der Frieden' }[RULES[f.rule]?.name] ?? `die ${RULES[f.rule]?.name}`}.` : ''}`)))));
  add('Die Monde', ...moonPart(s));
  if (w.calendar) add('Der Kalender', ...calendarPart(w.calendar));
  for (const [i, c] of parts.entries()) {
    if (!(await tick(`Kapitel ${i + 1} von ${parts.length} wird geschrieben.`))) return null;
    const now = c.age.realms.filter(alive), lead = [...now].sort((a, b) => b.pop - a.pop)[0], was = c.age.cultures.reduce((a, k) => Math.max(a, k.tech), 0), fights = A.wars.filter((x) => x.start >= c.from && x.start < c.to).length, born = A.realms.filter((r) => r.founded >= c.from && r.founded < c.to).length, gone = A.realms.filter((r) => r.gone !== undefined && r.gone >= c.from && r.gone < c.to).length;
    const count = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`), deeds = [born && count(born, 'ein neues Reich', 'neue Reiche'), fights && count(fights, 'ein Krieg', 'Kriege'), gone && count(gone, 'ein untergegangenes Reich', 'untergegangene Reiche')].filter((x): x is string => !!x);
    add(c.epoch ? `${plain(A, c.epoch.name)}, Jahr ${c.from} bis ${c.to}` : `Jahr ${c.from} bis ${c.to}`, c.epoch ? p(plain(A, c.epoch.text)) : '', c.epoch ? h('p', { class: 'sub' }, EPOCH_EARTH[c.epoch.kind]) : '', p(`${deeds.length ? `Diese Zeit bringt ${names(deeds)}. ` : 'Es ist eine ruhige Zeit. '}Am Ende leben ${people(sum(S, 'landvolk', c.age.year) + sum(S, 'stadtvolk', c.age.year))} auf der Welt, die fortschrittlichsten Völker ${epoch(was)}.${lead ? ` Das größte Reich ist ${plain(A, `{r:${lead.id}}`)} mit ${people(lead.pop)}.` : ''}`), picture(c.age, `Die Reiche im Jahr ${c.age.year}`), events(s, A, c.events));
  }
  if (!(await tick('Reiche, Kriege und Städte werden eingetragen.'))) return null;
  if (living.length) add(`Die Reiche im Jahr ${until}`, ...[...new Set(living.map((r) => r.gov))].sort((a, b) => a - b).map((g) => living.find((r) => r.gov === g)!).map((r) => p(h('b', {}, `${govName(r)}: `), govText(r).text)), ...living.slice(0, 14).map((r) => realmPart(s, A, r, frames, log)), living.length > 14 ? p(`Daneben bestehen ${names(living.slice(14).map((r) => r.name))}.`) : '');
  if (fallen.length) add('Untergegangene Reiche', ...fallen.map((r) => realmPart(s, A, r, frames, log)));
  const great = (A.houses ?? []).map((x) => ({ id: x.id, n: annals(S, A).thronesOf(x.id).reduce((a, t) => a + (t.to ?? A.year) - t.from, 0) })).filter((x) => x.n > 60).sort((a, b) => b.n - a.n).slice(0, 8);
  if (great.length) add('Die großen Häuser', p('Diese Familien saßen am längsten auf den Thronen der Welt.'), ...great.map((x) => housePart(s, A, x.id)));
  const N = annals(S, A), lives = [...N.all.values()].filter((q) => (q.sits?.length ?? 0) > 0 && q.died !== undefined && q.dad !== undefined).map((q) => ({ q, v: (q.nick ? 25 : 0) + (q.hero !== undefined ? 40 : 0) + q.sits!.reduce((a, x) => a + Math.min(40, (x[2] ?? until) - x[1]), 0) + 15 * (q.sits!.length - 1) })).sort((a, b) => b.v - a.v || a.q.id - b.q.id).filter((x, i, all) => all.slice(0, i).filter((y) => Math.floor((y.q.died! * 4) / (until + 1)) === Math.floor((x.q.died! * 4) / (until + 1))).length < 2).sort((a, b) => a.q.born - b.q.born);
  // Je Viertel der Geschichte zwei, sonst stünden hier nur die langen Leben der Frühzeit
  if (lives.length) add('Berühmte Leben', ...lives.map(({ q }) => h('section', { class: 'war' }, h('h3', {}, fullName(q)), h('p', { class: 'sub' }, `${q.born < 1 ? `Bis ${q.died}` : `${q.born} bis ${q.died}`}, Haus ${A.houses![q.house].name}${q.hero !== undefined ? `, ${HEROES[q.hero][q.sex]}` : ''}`), p(lifeStory(A, N, S.series, q).map((t) => plain(A, t)).join(' ')))));
  if (wars.length) add('Die großen Kriege', ...wars.map((x) => h('section', { class: 'war' }, h('h3', {}, plain(A, x.name)), h('p', { class: 'sub' }, `${x.end === undefined ? `Seit dem Jahr ${x.start}` : x.end === x.start ? `Jahr ${x.start}` : `Jahr ${x.start} bis ${x.end}`}${plain(A, x.name).startsWith(reasonName(x.reason)) ? '' : `, ${reasonName(x.reason)}`}`), p(`${plain(A, x.why)} ${x.battles.length ? `In ${x.battles.length === 1 ? 'einer Schlacht' : `${x.battles.length} Schlachten`} sterben ${people(x.dead)}.` : 'Es kommt zu keiner Schlacht.'}${x.battles.length > 1 ? ` ${warStory(A, x).map((t) => plain(A, t)).join(' ')}` : ''} ${x.result ? plain(A, x.result) : x.end === undefined ? 'Ein Ende ist nicht in Sicht.' : ''}`))));
  if (towns.length) add('Die größten Städte', h('div', { class: 'cols' }, ...towns.slice(0, 16).map((c) => h('section', { class: 'folk' }, h('h3', {}, c.name), p(`${stateOf(c)} in ${A.realms[c.realm].name}, gegründet im Jahr ${c.founded}, ${short(Math.round(c.pop))} Einwohner.${c.port ? ' Sie hat einen Hafen.' : ''}${c.walls !== undefined ? ` Ihre Mauern stehen seit dem Jahr ${c.walls}.` : ''}${c.wonder ? ` Berühmt für: ${c.wonder}.` : ''} ${likeOnEarth(c.pop)}`)))));
  if (A.relics?.length) add('Schätze und Reliquien', p('Von diesen Dingen erzählt man sich in jedem Wirtshaus.'), h('div', { class: 'cols' }, ...A.relics.map((x) => h('section', { class: 'folk' }, h('h3', {}, x.name), h('p', { class: 'sub' }, `${relicWord(x)}, seit dem Jahr ${x.made}, ${relicWhere(A, x)}`), p(log.filter((e) => e.text.includes(`{s:${x.id}}`)).slice(0, 5).map((e) => `Jahr ${e.year}: ${plain(A, e.text)}`).join(' '))))));
  if (w.notes.length) add('Notizen', ...w.notes.map((n) => h('section', { class: 'folk' }, h('h3', {}, n.title), h('p', { class: 'sub' }, `${NOTE_KINDS[n.kind]?.[0] ?? 'Ort'}, ${coords(n.at)}`), n.text ? h('p', { class: 'free' }, n.text) : '')));
  const L_ = placesOf(s), told = L_ ? [...L_.own].filter(([, x]) => x.text) : [];
  if (told.length) add('Notizen zu Orten der Natur', ...told.map(([id, x]) => h('section', { class: 'folk' }, h('h3', {}, titleOf(L_!, L_!.places.byId.get(id)!)), h('p', { class: 'sub' }, `${PLACE_WORDS[x.kind]}, ${coords(x.at)}`), h('p', { class: 'free' }, x.text!))));
  const big = log.filter((e) => e.weight >= 3);
  if (big.length > 20) add('Zeittafel', events(s, A, spread(big, 90)));
  const best = records(S, A, annals(S, A));
  if (best.length) add('Rekorde', h('div', { class: 'cols' }, ...best.map((x) => h('section', { class: 'folk' }, h('h3', {}, x.title), p(plain(A, x.text))))));
  add('In Zahlen', facts([['Bevölkerung', people(everyone)], ['Städte', nf.format(towns.length)], ['Reiche heute', nf.format(living.length)], ['Reiche insgesamt', nf.format(A.realms.length)], ['Kriege', nf.format(A.wars.length)], ['Kriegstote', short(A.wars.reduce((a, x) => a + x.dead, 0))], ['Einträge in der Chronik', nf.format(log.length)], ['Startwert der Welt', w.seed]]));
  book.append(h('nav', { class: 'toc' }, h('h2', {}, 'Inhalt'), h('ol', {}, ...contents.map(([t], i) => h('li', {}, h('a', { href: `#teil-${i + 1}` }, t))))), ...contents.map(([, e]) => e));
  return book;
}

/** Schlägt das Buch über der ganzen Seite auf. */
export async function bookView(s: Session, small: boolean, tell: (e: unknown) => void): Promise<void> {
  const W = small ? 1000 : 1500, status = h('p', { class: 'writing', role: 'status' }, 'Das Weltbuch wird geschrieben.');
  let open = true, book: HTMLElement | null = null;
  const btn = (t: string, on: () => void, main = false) => h('button', { type: 'button', class: main ? 'primary' : 'toggle', disabled: true, onclick: on }, t);
  const title = `${s.world.name} Weltbuch`;
  const print = btn('Als PDF sichern', () => { const old = document.title; document.title = title; window.print(); document.title = old; }, true);
  const file = btn('Als Datei sichern', () => {
    const html = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title></title><style>body{margin:0;background:#e4edef}${css}</style></head><body></body></html>`;
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.title = title; doc.body.append(doc.importNode(book!, true));
    download(fileName(title, '.html'), new Blob(['<!DOCTYPE html>\n' + doc.documentElement.outerHTML], { type: 'text/html' })).catch(tell);
  });
  const page = h('div', { class: 'reader', tabindex: '-1' }, h('style', {}, css), status);
  const view = h('dialog', { class: 'library', 'aria-label': title }, h('div', { class: 'shelf' }, h('button', { type: 'button', class: 'icon', 'aria-label': 'Buch schließen', onclick: () => view.close() }, icon('zu')), print, file), page);
  view.addEventListener('close', () => { open = false; view.remove(); document.documentElement.classList.remove('reading'); });
  page.addEventListener('click', (e) => { const a = (e.target as HTMLElement).closest('a'); if (a) { e.preventDefault(); page.querySelector(a.getAttribute('href')!)?.scrollIntoView(); } });
  document.body.append(view); view.showModal(); document.documentElement.classList.add('reading');
  await document.fonts.ready;
  let atlas: Atlas | undefined;
  try {
    atlas = new Atlas(s, W, W / 2, small ? 1.1 : 1.3); atlas.wild = true;
    const maker = atlas;
    book = await writeBook(s, (A) => maker.picture(A).toDataURL('image/jpeg', 0.86), (t) => { status.textContent = t; return new Promise((ok) => setTimeout(() => ok(open), 0)); });
  } catch (e) { view.close(); throw e; } finally { atlas?.dispose(); }
  if (!book || !open) return;
  status.replaceWith(book);
  print.disabled = file.disabled = false;
  page.focus();
}
