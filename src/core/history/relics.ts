/** Berühmte Schätze: Waffen, Kronen, Bücher, Edelsteine und Reliquien. Sie entstehen selten, werden erbeutet, gestohlen, verschenkt, gehen verloren und tauchen wieder auf. */
import { km, type Ground } from './ground';
import { played } from './me';
import { nameRef, type Person } from './persons';
import { cityOf, warOf } from './politics';
import { phrase, type Teller } from './teller';
import { alive, type Age, type City, type Relic } from './types';

/** Arten, `Relic.kind` ist der Platz. Neue nur hinten anfügen. */
export const RELICS: { name: string; der: string; den: string; dem: string; icon: string }[] = [
  { name: 'Waffe', der: 'die Waffe', den: 'die Waffe', dem: 'der Waffe', icon: '#7d8894' }, { name: 'Krone', der: 'die Krone', den: 'die Krone', dem: 'der Krone', icon: '#d9a21b' },
  { name: 'Buch', der: 'das Buch', den: 'das Buch', dem: 'dem Buch', icon: '#8a5a34' }, { name: 'Edelstein', der: 'der Edelstein', den: 'den Edelstein', dem: 'dem Edelstein', icon: '#2f8fae' },
  { name: 'Reliquie', der: 'die Reliquie', den: 'die Reliquie', dem: 'der Reliquie', icon: '#8a63b8' },
];
export const WAFFE = 0, KRONE = 1, BUCH = 2, STEIN = 3, HEILIG = 4;
/** Womit die Rassen kämpfen */
const ARMS = ['Schwert', 'Bogen', 'Hammer', 'Axt', 'Dolch', 'Speer'];
const l = (s: string) => s.split(', ');
const NAMES: string[][] = [
  l('Sturmzahn, Nachtklinge, Frostbiss, Donnerschlag, Schattenlied, Flammenzorn, Wolfszahn, Knochenbrecher, Morgenstern, Witwenmacher, Drachenbeißer, Eisenherz, Rabenflug, Blutmond, Winterdorn, Riesentod, Abendrot, Graumähne, Funkenregen, Letzter Rat, Schildspalter, Nordwind, Heimweh, Kaltes Feuer'),
  l('Sternenreif, Sonnenkranz, Eisenreif, Dornenkranz, Mondreif, Löwenkranz, Flammenkranz, Silberreif, Frostreif, Rabenkranz, Eichenkranz, Wellenreif, Goldene Last, Hirschkrone, Perlenkranz, Schlangenreif'),
  l('Vom Lauf der Sterne, Tausend Wege, Gesänge der Tiefe, Die Kunst des Friedens, Spiegel der Könige, Kräuter der Witwe, Lieder ohne Ende, Von Bergen und Winden, Die sieben Fragen, Graue Blätter, Briefe an niemanden, Vom rechten Maß, Die Reise ans Ende der Karte, Namen aller Toten, Träume eines Steins, Alles über Brücken'),
  l('Auge des Berges, Träne des Nordens, Nachtfeuer, Blut der Erde, Gefrorenes Licht, Der Stumme, Herz des Meeres, Katzenauge, Der Zwilling, Grüner Schlaf, Funke der Tiefe, Hochmut, Der Mitternachtsstein, Sieben Seiten'),
  l('Der Kelch der Morgenröte, Schleier der Prophetin, Stab des Wanderers, Stein der Stille, Glocke des Erwachens, Die Lampe, Schädel des ersten Priesters, Sandalen des Boten, Mantel der Barmherzigen, Asche der Zeugen, Das unverbrannte Blatt, Schale der Tränen, Ring des Schweigens, Kette der Reue, Zahn des Heiligen, Die drei Nägel'),
];
export const lost = (x: Relic) => x.lost !== undefined;
/** Schätze, die gerade in dieser Stadt liegen */
export const relicsIn = (A: Age, city: number) => (A.relics ?? []).filter((x) => x.city === city && !lost(x));
export const relicsOf = (A: Age, realm: number) => (A.relics ?? []).filter((x) => !lost(x) && A.cities[x.city]?.realm === realm);
/** „das Schwert“, „die Krone“ mit Verweis */
const what = (x: Relic, how: 'der' | 'den' | 'dem' = 'der') => {
  if (x.kind !== WAFFE) return `${RELICS[x.kind][how]} {s:${x.id}}`;
  const art = x.arm === 'Schwert' ? { der: 'das', den: 'das', dem: 'dem' } : x.arm === 'Axt' ? { der: 'die', den: 'die', dem: 'der' } : { der: 'der', den: 'den', dem: 'dem' };
  return `${art[how]} ${x.arm} {s:${x.id}}`;
};
const MOST = 40;

/** Legt einen neuen Schatz an. Ohne freien Namen oder wenn die Welt schon genug hat, geschieht nichts. */
export function forge(A: Age, T: Teller, kind: number, c: City, by?: Person): Relic | undefined {
  const all = (A.relics ??= []), free = NAMES[kind].filter((n) => !all.some((x) => x.name === n));
  if (!free.length || all.length >= MOST) return undefined;
  const x: Relic = { id: all.length, kind, name: T.pick(free), made: A.year, born: c.id, city: c.id, realm: c.realm };
  if (kind === WAFFE) x.arm = ARMS[A.cultures[c.culture].race] ?? 'Schwert';
  if (kind === HEILIG) x.faith = c.faith;
  if (by) x.by = nameRef(by);
  all.push(x);
  return x;
}

/** Bringt einen Schatz in eine andere Stadt. */
function move(x: Relic, c: City) { x.city = c.id; x.realm = c.realm; if (x.due && x.due[0] === c.realm) x.due = undefined; }

export function relicYear(A: Age, G: Ground, T: Teller) {
  const { r } = T, all = (A.relics ??= []);
  // Neues: Kronen für alte große Reiche, Edelsteine aus den Gruben, Reliquien in heiligen Städten
  if (all.length < MOST) {
    for (const q of A.realms) if (alive(q) && q.cities >= 12 && A.year - q.founded > 90 && r() < 0.0012 && !all.some((x) => x.kind === KRONE && x.born === q.capital)) {
      const c = cityOf(A, q), x = forge(A, T, KRONE, c);
      if (x) T.tell('held', c.cell, 2, phrase(A, x.id, [`In {c:${c.id}} schmieden die besten Goldschmiede ${what(x, 'den')} für {r:${q.id}}.`, `{r:${q.id}} ist reich und stolz. In {c:${c.id}} entsteht dafür ${what(x)}.`]), [q.id]);
    }
    for (const c of A.cities) if (alive(c) && (c.made[10] ?? 0) > 20 && r() < 0.0006) { const x = forge(A, T, STEIN, c); if (x) T.tell('held', c.cell, 2, `In den Gruben von {c:${c.id}} kommt ${what(x)} ans Licht. So einen hat noch niemand gesehen.`, [c.realm]); }
    for (const f of A.faiths) if (f.gone === undefined && f.holy !== undefined && A.year - f.since > 40 && r() < 0.0011 && all.filter((x) => x.kind === HEILIG).length < 12 && all.filter((x) => x.faith === f.id).length < 2) {
      const c = A.cities[f.holy];
      if (!alive(c)) continue;
      const x = forge(A, T, HEILIG, c);
      if (x) { x.faith = f.id; T.tell('held', c.cell, 2, phrase(A, x.id, [`Pilger strömen nach {c:${c.id}}. Dort zeigt man jetzt ${what(x, 'den')}, heilig für alle, die an „{f:${f.id}}“ glauben.`, `Unter dem Tempel von {c:${c.id}} finden Priester ${what(x, 'den')}. Der Glaube „{f:${f.id}}“ hat ein Heiligtum mehr.`]), [c.realm]); }
    }
  }
  for (const x of all) {
    const c = A.cities[x.city];
    if (lost(x)) {
      // Schatzsucher, Hirten und Kinder finden, was lange weg war
      if (A.year - x.lost! < 25 || r() > 0.006) continue;
      const near = A.cities.filter(alive).map((q) => ({ q, d: km(G.S, q.cell, x.at ?? c.cell) })).filter((y) => y.d < 3000).sort((a, b) => a.d - b.d)[0]?.q;
      if (!near) continue;
      const years = A.year - x.lost!;
      x.lost = undefined; x.at = undefined; x.due = undefined; move(x, near);
      T.tell('held', near.cell, 2, phrase(A, x.id, [`Nach ${years} Jahren taucht ${what(x)} wieder auf. ${c.gone !== undefined && c.id !== near.id ? `Schatzsucher bergen das Stück in den Ruinen von {c:${c.id}} und bringen es nach {c:${near.id}}.` : `Ein Hirte bringt das Stück nach {c:${near.id}}.`}`, `${years} Jahre galt das Stück als verloren. Jetzt liegt ${what(x)} in {c:${near.id}}, und alle wollen es sehen.`]), [near.realm]);
      continue;
    }
    if (!alive(c)) { x.lost = A.year; x.at = c.cell; T.tell('held', c.cell, 2, `Mit {c:${c.id}} geht auch ${what(x)} verloren.`, [x.realm]); continue; }
    // Die Stadt hat den Herrn gewechselt
    if (c.realm !== x.realm) {
      const old = A.realms[x.realm], own = A.realms[c.realm], cap = cityOf(A, own), home = x.due?.[0] === own.id;
      x.realm = own.id;
      if (home) { x.due = undefined; T.tell('held', c.cell, 2, `{r:${own.id}} hat ${what(x, 'den')} zurück. In {c:${cap.id}} läuten alle Glocken.`, [own.id, old.id]); if (cap !== c && x.kind !== HEILIG) move(x, cap); continue; }
      // Heiliges bleibt, wo es verehrt wird. Kronen und Klingen nimmt der Sieger mit.
      if (cap === c || !alive(old) || r() < (x.kind === HEILIG ? 0.85 : 0.25)) continue;
      move(x, cap); x.due = [old.id, A.year];
      T.tell('held', cap.cell, 2, phrase(A, x.id, [`{r:${own.id}} führt ${what(x, 'den')} als Beute aus {c:${c.id}} nach {c:${cap.id}}.`, `Im Triumphzug durch {c:${cap.id}} zeigt {r:${own.id}} ${what(x, 'den')}, erbeutet in {c:${c.id}}.`]), [own.id, old.id]);
      continue;
    }
    const own = A.realms[c.realm];
    if (x.due && (A.year - x.due[1] > 90 || !alive(A.realms[x.due[0]]))) x.due = undefined;
    // Worauf eine Stadt stolz ist, das beruhigt sie. Zu Heiligem kommen Pilger und lassen Geld da.
    c.unrest = Math.max(0, c.unrest - 0.004);
    if (x.kind === HEILIG) c.wealth += c.pop * 0.002;
    const luck = r();
    if (luck < 0.0006) {
      const q = Object.entries(A.ties).filter(([k, t]) => t.mood < -10 && !t.pact && k.split('-').map(Number).includes(own.id)).map(([k]) => A.realms[k.split('-').map(Number).find((i) => i !== own.id)!]).filter((q) => alive(q) && !played(A, q)).sort((a, b) => b.pop - a.pop)[0];
      if (!q || played(A, own)) continue;
      const to = cityOf(A, q), t = A.ties[own.id < q.id ? `${own.id}-${q.id}` : `${q.id}-${own.id}`];
      const back = x.due?.[0] === q.id;
      move(x, to); x.due = back ? undefined : [own.id, A.year]; if (t) { t.mood = Math.max(-100, t.mood - 30); t.touch = A.year; }
      T.tell('held', c.cell, 2, back ? `Leute aus {r:${q.id}} holen ${what(x, 'den')} heimlich aus {c:${c.id}} zurück.` : phrase(A, x.id, [`Diebe stehlen ${what(x, 'den')} aus {c:${c.id}}. Bald darauf liegt das Stück in {c:${to.id}}, und {r:${own.id}} tobt.`, `Über Nacht ist ${what(x)} aus {c:${c.id}} verschwunden. Die Spur führt nach {r:${q.id}}.`, `Ein bestochener Wächter öffnet in {c:${c.id}} die falsche Tür. Seitdem gehört ${what(x)} zum Schatz von {r:${q.id}}.`, `Als fahrende Händler verkleidet, bringen Leute aus {r:${q.id}} ${what(x, 'den')} aus {c:${c.id}} nach {c:${to.id}}.`]), [own.id, q.id]);
    } else if (luck < 0.0013 && !warOf(A, own.id).length && x.kind !== HEILIG && !played(A, own)) {
      const friend = Object.entries(A.ties).filter(([k, t]) => t.pact === 'bund' && k.split('-').map(Number).includes(own.id)).map(([k, t]) => ({ q: A.realms[k.split('-').map(Number).find((i) => i !== own.id)!], t })).filter(({ q }) => alive(q))[0];
      if (!friend) continue;
      const to = cityOf(A, friend.q);
      move(x, to); x.due = undefined; friend.t.mood = Math.min(100, friend.t.mood + 20);
      T.tell('held', to.cell, 2, `{r:${own.id}} schenkt {r:${friend.q.id}} ${what(x, 'den')} als Zeichen der Freundschaft.`, [own.id, friend.q.id]);
    } else if (luck > 0.9994 && !played(A, own)) {
      x.lost = A.year; x.at = c.cell;
      T.tell('held', c.cell, 2, phrase(A, x.id, [`Ein Brand in {c:${c.id}}, und danach ist ${what(x)} nicht mehr zu finden.`, `Eines Morgens ist ${what(x)} aus {c:${c.id}} fort. Niemand hat etwas gesehen.`, `Auf einer Reise aus {c:${c.id}} geht ${what(x)} verloren. Man sucht monatelang vergeblich.`]), [own.id]);
    }
  }
}
