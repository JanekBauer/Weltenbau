/** Taten rund um Lehen und Ämter: der Aufstieg vom Ritter zum Herzog und der Umgang mit den eigenen Lehnsleuten. Nur deeds.ts lädt diese Datei. */
import { calledAge, rankText, type DeedDef } from './deeds';
import { AREAS } from './acts';
import { household, noble } from './dynasty';
import { worthAll } from './estate';
import { bind, bondOf, bondWord, enfeoff, holdings, landPrice, lordsOf, lordTitle, menOf, rankOf, RANKS, worthy } from './fiefs';
import { km } from './ground';
import { POSTS, booksOf, coins, fame, favor, pay_, rest, tell, tired, unrest, wound, type Ctx } from './me';
import { CHARME, KAMPF, KLUG, LEIB, LIST, bonus, calledOf, grown, kin, mateOf, nameRef, person, rulerOf } from './persons';
import { addRealm, checkRealm, citiesOf, handOver, revolt, startWar, tie } from './politics';
import { townsOf } from './provinces';
import { paintOwners } from './settle';
import type { City } from './types';

const guest = (x: Ctx) => !x.R && !!x.H && grown(x.A, x.m), vassal = (x: Ctx) => !x.R && x.own.length > 0, crowned = (x: Ctx) => !!x.R;
const towns = (n: number) => (n === 1 ? 'eine Stadt' : `${n} Städte`);
const others = (x: Ctx) => (x.H ? lordsOf(x.A, x.H.id, x.m.id) : []);
/** Städte, die der Hof noch selbst verwaltet, die nächsten zu den eigenen zuerst */
function crownTowns(x: Ctx): City[] {
  const { A, G, own } = x, H = x.H!, near = (c: City) => (own.length ? Math.min(...own.map((o) => km(G.S, o.cell, c.cell) * (o.prov !== undefined && o.prov === c.prov ? 0.2 : 1))) : c.pop / 10);
  return citiesOf(A, H.id).filter((c) => c.lord === undefined && c.id !== H.capital).map((c) => ({ c, d: near(c) })).sort((a, b) => a.d - b.d).slice(0, 12).map(({ c }) => c);
}
const label = (x: Ctx, c: City) => `${c.name}, ${Math.round(c.pop).toLocaleString('de-DE')} Einwohner${c.prov !== undefined && x.own.some((o) => o.prov === c.prov) ? ', in deiner Provinz' : ''}`;
const boss = (x: Ctx) => { const k = x.H && rulerOf(x.A, x.H); return k ? nameRef(k) : 'Der Hof'; };
/** Gunst, die eine Stadt kostet: Wer schon viel hat, muss mehr bieten, und für große Städte erst recht. */
function asking(x: Ctx, c?: City): number {
  const all = citiesOf(x.A, x.H!.id), mean = worthAll(all) / all.length;
  return Math.min(10, 4 + Math.floor(x.own.length * 0.75) + (c ? Math.round(Math.max(0, Math.min(4, (worthAll([c]) / mean) * 2 - 0.6))) : 0));
}
/** Eine Stadt wechselt als Lehen zur gespielten Person. */
function gain(x: Ctx, c: City) { enfeoff([c], x.m); x.own.push(c); c.unrest *= 0.7; }
const rate = (a: number, b: number) => Math.round(Math.max(-6, Math.min(6, Math.log2((a + 5) / (b + 5)) * 3)));

export const FIEF_DEEDS: DeedDef[] = [
  { id: 'lehen', group: 'reich', name: 'Um eine Stadt als Lehen bitten', hint: 'Du verwaltest sie für den Hof und behältst den größten Teil der Einnahmen', will: 2, asks: [['city', 'Um welche?']], fits: guest,
    off: (x) => (x.H!.cities < 3 ? 'Dieses Reich ist zu klein, um etwas abzugeben. Vielleicht an einem größeren Hof?' : x.own.length >= Math.max(2, x.H!.cities * 0.4) ? 'Mehr Land gibt dir der Hof nicht. Sonst wärst du mächtiger als der Thron.' : tired(x, 'lehen') ? 'Man hat dir gerade erst etwas gegeben.' : x.P.favor < asking(x) ? `Dafür brauchst du mehr Gunst am Hof, mindestens ${asking(x)}.` : !crownTowns(x).length ? 'Alle Städte gehören schon anderen Lehnsleuten.' : undefined),
    options: (x) => crownTowns(x).map((c) => ({ c, n: asking(x, c) })).sort((a, b) => a.n - b.n).map(({ c, n }) => [c.id, `${label(x, c)}, ab ${n} Gunst`]),
    plan: (x, d) => ({ off: x.P.favor < asking(x, x.A.cities[d.city!]) ? `Für diese Stadt brauchst du ${asking(x, x.A.cities[d.city!])} Gunst, du hast ${Math.floor(x.P.favor)}` : undefined, stat: CHARME, dc: Math.round(17 - x.P.favor + Math.min(4, x.own.length / 2)), hint: 'Gelingt es, kostet dich das drei Punkte Gunst.', go: (ok, die) => {
      const c = x.A.cities[d.city!], H = x.H!;
      if (!ok) { rest(x, 'lehen', 1); favor(x, die === 1 ? -3 : -1); return 'Man lacht freundlich und wechselt das Thema.'; }
      gain(x, c); favor(x, -3); fame(x, 2); rest(x, 'lehen', 3);
      tell(x, 'reich', 1, `${nameRef(x.m)} erhält von {r:${H.id}} die Stadt {c:${c.id}} als Lehen.`);
      return `Du kniest nieder, legst die Hände in die von ${boss(x)} und stehst als ${RANKS[Math.max(1, rankOf(x.A, x.m.id))][x.m.sex]} auf. {c:${c.id}} gehört jetzt zu deinem Lehen.`;
    } }) },
  { id: 'kaufen', group: 'reich', name: 'Eine Stadt kaufen', hint: 'Vom Hof oder von einem Lehnsmann, der Geld braucht', will: 1, asks: [['city', 'Welche?']], fits: guest, off: (x) => (tired(x, 'kaufen') ? 'Gerade will niemand verkaufen.' : market(x).length ? undefined : 'Niemand verkauft dir etwas.'),
    options: (x) => market(x).map((c) => { const p = person(x.A, c.lord); return [c.id, `${label(x, c)}, ${coins(landPrice(x, c))}${p ? `, gehört ${calledOf(p)}` : ''}`]; }),
    plan: (x, d) => { const c = x.A.cities[d.city!], gold = landPrice(x, c), p = person(x.A, c.lord), have = booksOf(x.P).purse; return { stat: CHARME, dc: p ? Math.round(16 - bondOf(x, p.id) / 14) : Math.round(14 - x.P.favor * 0.6), off: have < gold ? `Das kostet ${coins(gold)}, du hast ${coins(Math.max(0, have))}` : undefined, hint: `Du zahlst nur, wenn der Kauf gelingt: ${coins(gold)}.`, go: (ok, die) => {
      rest(x, 'kaufen', 2);
      if (!ok) { if (p) bind(x, p.id, -4); return die === 1 ? 'Man hält dein Angebot für einen schlechten Witz und erzählt ihn überall weiter.' : 'Im letzten Augenblick überlegt man es sich anders.'; }
      pay_(x, gold); if (!p && x.H) x.H.gold += gold;
      gain(x, c); fame(x, 1);
      return `Du zählst ${coins(gold)} auf den Tisch. {c:${c.id}} gehört dir.`;
    } }; } },
  { id: 'hofamt', group: 'reich', name: 'Dich um ein Hofamt bewerben', hint: 'Bringt jedes Jahr Gehalt und Gunst', will: 1, asks: [['n', 'Welches Amt?']], fits: (x) => guest(x) && booksOf(x.P).post === undefined, off: (x) => (x.P.favor < 5 ? 'Dafür brauchst du mindestens 5 Gunst.' : tired(x, 'hofamt') ? 'Die Ämter sind gerade erst vergeben worden.' : undefined),
    options: (x) => POSTS.map((n, i): [number, string] => [i, n[x.m.sex]]),
    plan: (x, d) => ({ stat: d.n === LEIB ? KLUG : d.n!, dc: Math.round(16 - x.P.favor * 0.5), go: (ok) => {
      if (!ok) { rest(x, 'hofamt', 3); return 'Ein Vetter des Hofs bekommt die Stelle. Man klopft dir auf die Schulter.'; }
      booksOf(x.P).post = d.n; fame(x, 2); tell(x, 'familie', 1, `${nameRef(x.m)} dient am Hof von {r:${x.H!.id}} als ${POSTS[d.n!][x.m.sex]}.`);
      return `Ab heute bist du ${POSTS[d.n!][x.m.sex]}. Dein Schreibtisch steht direkt neben dem Thronsaal.`;
    } }) },
  { id: 'fehde', group: 'krieg', name: 'Einem Rivalen die Fehde erklären', hint: 'Deine Haustruppen gegen seine. Der Sieger nimmt sich eine Stadt', will: 2, asks: [['who', 'Gegen wen?']], fits: vassal, off: (x) => (tired(x, 'fehde') ? 'Deine Leute lecken noch ihre Wunden.' : !rivals(x).length ? 'Am Hof gibt es keinen Rivalen mit eigenem Land.' : booksOf(x.P).guard < 20 ? 'Du hast zu wenige Haustruppen.' : undefined),
    options: (x) => rivals(x).map(({ p, l }) => { const f = menOf(l) / (booksOf(x.P).guard + 1); return [p.id, `${lordTitle(x.A, p, l)}, ${calledOf(p)}, ${f > 1.6 ? 'viel stärker als du' : f > 1.1 ? 'stärker als du' : f > 0.8 ? 'etwa gleich stark' : 'schwächer als du'}`]; }),
    plan: (x, d) => { const B = booksOf(x.P), p = person(x.A, d.who)!, l = holdings(x.A, p.id), men = menOf(l), prize = close(x, l); return { stat: KAMPF, dc: Math.round(12 + Math.max(0, bonus(p.stats[KAMPF]))), plus: [['Haustruppen', rate(B.guard, men)]], hint: prize ? `Es geht um ${prize.name}. Der Hof sieht Fehden nicht gern.` : undefined, go: (ok, die) => {
      rest(x, 'fehde', 4); bind(x, p.id, -45); favor(x, -1.5);
      if (!prize) return 'Es gibt nichts mehr zu holen.';
      if (!ok) {
        B.guard *= die === 1 ? 0.35 : 0.6; if (die === 1) wound(x, 3);
        const lost = die <= 3 && x.own.length > 1 ? close(x, x.own, l) : undefined;
        if (lost) { enfeoff([lost], p); x.own = x.own.filter((c) => c !== lost); }
        return `Vor den Toren von {c:${prize.id}} wartet ${nameRef(p)} schon auf dich.${lost ? ` Am Ende verlierst du sogar {c:${lost.id}}.` : ' Du ziehst dich mit schweren Verlusten zurück.'}`;
      }
      B.guard *= 0.85; gain(x, prize); fame(x, 2); prize.unrest = Math.min(1, prize.unrest + 0.25);
      tell(x, 'krieg', 1, `${nameRef(x.m)} nimmt ${nameRef(p)} in einer Fehde die Stadt {c:${prize.id}} ab.`);
      if (l.length === 1) delete booksOf(x.P).bonds[p.id];
      return `Nach drei Wochen öffnet {c:${prize.id}} die Tore. ${nameRef(p)} schwört Rache, aber die Stadt gehört dir.`;
    } }; } },
  { id: 'verleumden', group: 'intrige', name: 'Einen Rivalen anschwärzen', hint: 'Glaubt man dir, verliert er eine Stadt an den Hof', will: 1, asks: [['who', 'Wen?']], fits: (x) => guest(x) && !!others(x).length, off: (x) => (tired(x, 'verleumden') ? 'Noch einmal so bald glaubt dir niemand.' : undefined),
    options: (x) => others(x).map(({ p, l }) => [p.id, `${lordTitle(x.A, p, l)}, ${calledOf(p)}`]),
    plan: (x, d) => { const p = person(x.A, d.who)!, l = holdings(x.A, p.id); return { stat: LIST, dc: Math.round(12 + Math.max(0, bonus(p.stats[LIST])) - x.P.favor * 0.3), go: (ok, die) => {
      rest(x, 'verleumden', 4);
      if (!ok) { bind(x, p.id, -30); favor(x, die === 1 ? -3 : -1); return die === 1 ? `${nameRef(p)} kann beweisen, dass du gelogen hast. Vor allen Leuten.` : 'Man hört dir zu und glaubt dir kein Wort.'; }
      const c = l.sort((a, b) => a.pop - b.pop)[0]; enfeoff([c], undefined); favor(x, die === 20 ? 2 : 1); if (die < 13) bind(x, p.id, -20);
      return `Ein paar Briefe tauchen auf, und niemand fragt, woher. ${nameRef(p)} verliert {c:${c.id}}. Die Stadt gehört wieder dem Hof, und der sucht jemanden, der sie verwaltet.`;
    } }; } },
  { id: 'umwerben', group: 'reich', name: 'Einen Lehnsmann für dich gewinnen', hint: 'Jagden, Geschenke und offene Ohren', will: 1, asks: [['who', 'Wen?']], fits: (x) => !!others(x).length, off: (x) => (others(x).some(({ p }) => bondOf(x, p.id) < 90) ? undefined : 'Alle stehen fest zu dir.'),
    options: (x) => others(x).filter(({ p }) => bondOf(x, p.id) < 90).sort((a, b) => bondOf(x, a.p.id) - bondOf(x, b.p.id)).map(({ p, l }) => [p.id, `${lordTitle(x.A, p, l)}, ${calledOf(p)}, ${bondWord(bondOf(x, p.id))}`]),
    plan: (x, d) => { const p = person(x.A, d.who)!; return { stat: CHARME, dc: Math.round(12 - (bondOf(x, p.id) - 50) / 15), cost: 0.35, go: (ok, die) => {
      bind(x, p.id, ok ? (die === 20 ? 35 : 18) : die === 1 ? -12 : 0);
      return ok ? `Ihr reitet zusammen aus und redet bis in die Nacht. ${nameRef(p)} ist jetzt ${bondWord(bondOf(x, p.id))}.` : die === 1 ? `Du verwechselst den Namen der Tochter von ${nameRef(p)}. Dreimal.` : `${nameRef(p)} nimmt dein Geschenk und bleibt höflich.`;
    } }; } },
  { id: 'lossagen', group: 'krieg', name: 'Dich vom Hof lossagen', hint: 'Deine Städte werden dein eigenes Reich. Das bedeutet meistens Krieg', will: 3, asks: [['n', 'Wie?']], fits: vassal, off: (x) => (tired(x, 'lossagen') ? 'Man beobachtet dich noch genau.' : undefined),
    options: () => [[0, 'Mit dem Schwert'], [1, 'Mit einem Vertrag']],
    plan: (x, d) => { const B = booksOf(x.P), H = x.H!, friends = others(x).filter(({ p }) => bondOf(x, p.id) > 68), sword = d.n === 0; return { stat: sword ? KAMPF : CHARME, dc: sword ? 11 : Math.round(23 - x.P.favor * 0.7 - rankOf(x.A, x.m.id) * 1.5), plus: [['Freunde unter den Großen', Math.min(4, friends.length)]], hint: sword ? `Du beginnst sofort einen Krieg gegen ${H.name}.` : 'Sagt der Hof nein, bist du in Ungnade.', go: (ok, die) => {
      const { A, T, G, m } = x, own = holdings(A, m.id), seat = own.reduce((a, b) => (b.pop > a.pop ? b : a));
      if (!sword && !ok) { rest(x, 'lossagen', 5); favor(x, -5); return `${boss(x)} hört dich an, steht auf und geht. Die Wachen begleiten dich hinaus.`; }
      const n = addRealm(A, T, seat, undefined, m); n.gov = H.gov === 0 ? 0 : 2; n.faith = H.faith;
      // Freunde schließen sich an, wenn der Wurf sehr gut war
      const joins = sword && die >= 16 ? friends.slice(0, 2) : [];
      for (const c of own) handOver(A, c, n.id);
      for (const { p, l } of joins) { for (const c of l) { handOver(A, c, n.id); c.lord = p.id; } p.at = n.id; }
      n.cities = own.length + joins.reduce((s, { l }) => s + l.length, 0); n.pop = citiesOf(A, n.id).reduce((s, c) => s + c.pop + c.rural, 0); n.army = B.guard * (ok ? 1.6 : 1) + n.pop * 0.004; n.gold = 100;
      checkRealm(A, T, H.id); paintOwners(A, G);
      tell({ ...x, R: n }, 'aufstand', 2, `${nameRef(m)} sagt sich mit ${towns(n.cities)} von {r:${H.id}} los und regiert als {r:${n.id}}.`, [H.id]);
      const t = tie(A, H.id, n.id); t.touch = A.year;
      if (sword) { const w = startWar(A, T, H.id, n.id, 'aufstand', `{r:${H.id}} will die abgefallenen Städte zurückholen.`, seat.id, false); x.P.cards = x.P.cards.filter((c) => c.war !== w.id); x.P.fronts[w.id] = { plan: 0, hit: 1, hold: 1 }; } else { t.mood = 10; t.truce = A.year + 12; }
      return sword ? `Du reißt das Wappen von {r:${H.id}} vom Tor und hängst dein eigenes auf. ${joins.length ? `${joins.length === 1 ? nameRef(joins[0].p) : 'Zwei Große des Reichs'} zieht mit dir. `.replace('Reichs zieht', 'Reichs ziehen') : ''}Jetzt musst du {r:${n.id}} nur noch verteidigen.` : `Niemand hätte es für möglich gehalten: Mit Siegel und Unterschrift entlässt dich {r:${H.id}}. {r:${n.id}} ist frei.`;
    } }; } },

  { id: 'belehnen', group: 'reich', name: 'Land als Lehen vergeben', hint: 'Entlastet deine Ämter und bindet jemanden an dich', will: 1, asks: [['who', 'An wen?'], ['city', 'Welche Stadt?'], ['n', 'Wie viel?']], fits: crowned, off: (x) => (x.own.length < 2 ? 'Du hast nur eine Stadt.' : undefined),
    options: (x, key, d) => key === 'who' ? [...(x.A.people ?? []).filter((p) => worthy(x, p) && p.id !== mateOf(x.A, x.m)?.id).map((p) => ({ p, v: (kin(p, x.m) ? 30 : 0) + bonus(p.stats[KLUG]) + bonus(p.stats[CHARME]) })).sort((a, b) => b.v - a.v).slice(0, 40).map(({ p }): [number, string] => [p.id, `${calledAge(x, p)}, ${rankText(x, p)}`]), [-1, 'Jemand Tüchtiges aus einem kleinen Haus']]
      : key === 'city' ? x.own.filter((c) => c.id !== x.R!.capital).map((c) => ({ c, d: km(x.G.S, x.A.cities[x.R!.capital].cell, c.cell) })).sort((a, b) => b.d - a.d).slice(0, 60).map(({ c }) => [c.id, `${c.name}${c.prov !== undefined ? `, ${x.A.provinces![c.prov].name}` : ''}`])
      : partOf(x, d.city).length > 1 ? [[1, `Die ganze Provinz, ${towns(partOf(x, d.city).length)}`], [0, 'Nur diese Stadt']] : [[0, 'Nur diese Stadt']],
    plan: (x, d) => { const l = d.n ? partOf(x, d.city) : [x.A.cities[d.city!]], known = person(x.A, d.who); return { hint: `Bisher bringen dir diese Städte rund ${coins(worthAll(l))} im Jahr, danach nur noch die Abgaben.`, go: () => {
      let p = known;
      if (!p) { p = noble(x.A, x.T, l[0].culture, x.R!.id); household(x.A, x.T, p); }
      enfeoff(l, p); x.own = x.own.filter((c) => !l.includes(c)); x.lent.push(...l);
      bind(x, p.id, 30); const B = booksOf(x.P); B.mood[0] = Math.min(100, B.mood[0] + 4);
      tell(x, 'reich', 1, `${nameRef(x.m)} belehnt ${nameRef(p)} mit ${l.length === 1 ? `{c:${l[0].id}}` : towns(l.length)}.`);
      return `${nameRef(p)} schwört dir die Treue und ist jetzt ${lordTitle(x.A, p)}.`;
    } }; } },
  { id: 'entziehen', group: 'reich', name: 'Ein Lehen zurückfordern', hint: 'Das Land gehört dann wieder dir. Die übrigen Großen sehen genau hin', will: 1, asks: [['who', 'Wem?'], ['n', 'Wie viel?']], fits: (x) => crowned(x) && !!others(x).length, off: (x) => (tired(x, 'entziehen') ? 'Die Großen sind noch aufgebracht vom letzten Mal.' : undefined),
    options: (x, key, d) => key === 'who' ? others(x).map(({ p, l }) => [p.id, `${lordTitle(x.A, p, l)}, ${calledOf(p)}, ${towns(l.length)}, ${bondWord(bondOf(x, p.id))}`]) : d.who !== undefined && holdings(x.A, d.who).length > 1 ? [[0, 'Eine Stadt'], [1, 'Alles']] : [[1, 'Alles']],
    plan: (x, d) => { const p = person(x.A, d.who)!, all = holdings(x.A, p.id), l = d.n ? all : [all.reduce((a, b) => (b.pop > a.pop ? b : a))], bond = bondOf(x, p.id); return { stat: KAMPF, dc: Math.round(8 + l.length * 1.2 + (d.n ? 1 : 0) - (bond < 25 ? 2 : 0)), hint: 'Misslingt es, kann daraus ein Aufstand werden.', go: (ok, die) => {
      rest(x, 'entziehen', 3); const B = booksOf(x.P);
      for (const { p: q } of others(x)) if (q !== p) bind(x, q.id, d.n ? -13 : -7);
      B.mood[0] = Math.max(0, B.mood[0] - (d.n ? 9 : 5));
      if (!ok) {
        bind(x, p.id, -45);
        if (die <= 4 && all.length) { const n = revolt(x.A, x.G, x.T, all[0], p); paintOwners(x.A, x.G); return `${nameRef(p)} lässt deinen Boten vor dem Tor stehen und zieht das eigene Banner auf. {r:${n.id}} gehört nicht mehr zu deinem Reich.`; }
        return `${nameRef(p)} beruft sich auf alte Urkunden, und die anderen Großen nicken dazu. Du musst nachgeben.`;
      }
      enfeoff(l, undefined); bind(x, p.id, -35); unrest(x, 0.08, l[0]);
      return `${l.length === 1 ? `{c:${l[0].id}} gehört` : `${towns(l.length)} gehören`} wieder dir. ${nameRef(p)} verlässt den Saal, ohne sich zu verbeugen.`;
    } }; } },
  { id: 'hoftag', group: 'reich', name: 'Einen Hoftag abhalten', hint: 'Alle Lehnsleute kommen, essen, streiten und schwören', will: 1, asks: [], fits: (x) => crowned(x) && others(x).length > 1, off: (x) => (tired(x, 'hoftag') ? 'Der letzte Hoftag ist noch nicht lange her.' : undefined),
    plan: (x) => ({ stat: CHARME, dc: 11, cost: 1.1, go: (ok, die) => {
      rest(x, 'hoftag', 4); const B = booksOf(x.P), l = others(x);
      for (const { p } of l) bind(x, p.id, ok ? (die === 20 ? 24 : 13) : die === 1 ? -10 : 2);
      if (ok) { B.mood[0] = Math.min(100, B.mood[0] + 7); fame(x, 1.5); }
      return ok ? 'Am letzten Abend stehen alle auf und trinken auf dich. Auch die, die sonst nie jemandem zutrinken.' : die === 1 ? 'Zwei Grafen ziehen im Thronsaal die Schwerter, und am Ende gibt jeder dir die Schuld.' : 'Es wird viel gegessen und wenig entschieden.';
    } }) },
  { id: 'gesetz', group: 'reich', name: 'Für dein Gesetz werben', hint: 'Macht den nächsten Wurf der Beratungen leichter', will: 1, asks: [], fits: (x) => crowned(x) && !!booksOf(x.P).bill, off: (x) => (booksOf(x.P).bill!.push > 5 ? 'Mehr lässt sich nicht herausholen.' : undefined),
    plan: (x) => { const b = booksOf(x.P).bill!; return { stat: CHARME, dc: 10, hint: `Es geht um „${AREAS[b.area].acts[b.to].name}“.`, go: (ok, die) => { b.push += ok ? (die === 20 ? 5 : 3) : die === 1 ? -2 : 0; return ok ? 'Du redest mit jedem Einzelnen, und viele versprechen dir ihre Stimme.' : die === 1 ? 'Ein unbedachter Satz von dir macht die Runde. Jetzt sind noch mehr dagegen.' : 'Alle hören zu, niemand verspricht etwas.'; } }; } },
];
const rivals = (x: Ctx) => others(x).filter(({ p }) => kin(p, x.m) !== 1);
/** Käuflich ist, was der Hof entbehren kann oder wer einem wohlgesonnen ist. */
function market(x: Ctx): City[] { return [...(x.P.favor >= 2 && x.own.length < x.H!.cities * 0.4 ? crownTowns(x) : []), ...others(x).filter(({ p }) => bondOf(x, p.id) > 45).flatMap(({ l }) => (l.length > 1 ? [l.reduce((a, b) => (b.pop < a.pop ? b : a))] : []))].slice(0, 16); }
/** Die Stadt aus `l`, die den eigenen (oder denen aus `to`) am nächsten liegt */
function close(x: Ctx, l: City[], to = x.own): City | undefined { let best: City | undefined, d = Infinity; for (const c of l) for (const o of to) { const e = km(x.G.S, c.cell, o.cell); if (e < d) { d = e; best = c; } } return best; }
/** Alle eigenen Städte derselben Provinz außer der Hauptstadt */
const partOf = (x: Ctx, id: number | undefined): City[] => { const c = id === undefined ? undefined : x.A.cities[id]; return !c ? [] : c.prov === undefined ? [c] : townsOf(x.A, c.prov).filter((t) => t.id !== x.R?.capital && x.own.includes(t)); };
