import type { Rand } from '../random';
import { toLonLat, type Vec3 } from '../vec';

/**
 * Vorlieben je Landschaft in der Reihenfolge von `Biome`:
 * –, –, Regenwald, Trockenwald, Savanne, Wüste, Steppe, Hartlaubwald, Laubwald, Mischwald, Nadelwald, Tundra, Eis, Hochgebirge, Sumpf, Grasland
 */
export interface Race {
  id: number;
  name: string;
  color: string;
  /** Vielfaches des menschlichen Werts */
  growth: number; war: number; craft: number; trade: number;
  /** übliche Lebenszeit eines Herrschers in Jahren */
  life: number;
  likes: number[];
  tongues: number[];
  on: boolean;
}

export const RACES: Race[] = [
  { id: 0, name: 'Menschen', color: '#c9822f', growth: 1.03, war: 1, craft: 1, trade: 1.1, life: 62, on: true, tongues: [0, 4, 7],
    likes: [0, 0, 0.5, 0.8, 0.8, 0.6, 0.9, 1.1, 1.1, 1, 0.7, 0.3, 0, 0.4, 0.5, 1.1] },
  { id: 1, name: 'Elfen', color: '#3f9d63', growth: 0.84, war: 0.85, craft: 1.2, trade: 0.9, life: 240, on: true, tongues: [1],
    likes: [0, 0, 1.2, 1.12, 0.6, 0.1, 0.5, 0.9, 1.28, 1.28, 1.02, 0.3, 0, 0.3, 0.6, 0.7] },
  { id: 2, name: 'Zwerge', color: '#7a6bb0', growth: 0.88, war: 1.1, craft: 1.45, trade: 1, life: 150, on: true, tongues: [2],
    likes: [0, 0, 0.1, 0.3, 0.3, 0.4, 0.75, 0.7, 0.88, 1.1, 1.2, 0.8, 0.1, 2.6, 0.1, 0.85] },
  { id: 3, name: 'Orks', color: '#b0413e', growth: 1.02, war: 1.32, craft: 0.7, trade: 0.65, life: 45, on: true, tongues: [3],
    likes: [0, 0, 0.6, 0.8, 0.98, 0.78, 1.14, 0.7, 0.68, 0.68, 0.6, 0.6, 0.1, 0.7, 0.8, 0.98] },
  { id: 4, name: 'Halblinge', color: '#d8b13a', growth: 1.09, war: 0.68, craft: 1, trade: 1.25, life: 80, on: true, tongues: [5],
    likes: [0, 0, 0.3, 0.5, 0.5, 0.1, 0.6, 1.1, 1.2, 0.9, 0.4, 0.1, 0, 0.1, 0.4, 1.4] },
  { id: 5, name: 'Echsenvolk', color: '#2f97a3', growth: 0.92, war: 1.1, craft: 0.8, trade: 0.8, life: 90, on: true, tongues: [6],
    likes: [0, 0, 1.5, 1.18, 1.02, 0.7, 0.5, 0.6, 0.3, 0.1, 0, 0, 0, 0.1, 1.9, 0.56] },
];

interface Tongue { on: string[]; mid: string[]; end: string[]; city: string[]; land: string[]; who: string[] }
const w = (s: string) => s.split(' ');
/** Lautbausteine: Silbenanfänge, Mitten, Schlüsse, dazu Endungen für Städte, Länder und Vornamen */
const TONGUES: Tongue[] = [
  { on: w('Al Ber Bran Dar Ed Fal Gar Hal Har Kon Lan Mar Nor Ost Rad Ros Sig Tor Ul Wal Wen Wil'), mid: w('a e i o er en ar ing el'), end: w('d n r s l m rn ld'), city: w('burg stadt heim furt hafen dorf berg hall brück wald'), land: w('land mark reich au ien ingen'), who: w('win mund hard bert ric old fried gard hild runa a') },
  { on: w('Ae Aer Cael El Eli Fae Fin Gal Il Ithi La Lae Lor Mi Na Nim Sil Tha Vae Yl'), mid: w('la ra ri lo the ni sa wen lia ne dri'), end: w('n l th r s'), city: w('dor lond thil nor wyn mir sel riel'), land: w('ien oria elin anor wen aril'), who: w('iel as wen ion ir ael eth ia or') },
  { on: w('Az Bal Bor Brom Dor Dur Gim Glor Grun Kar Khaz Kil Mor Nor Orm Thor Thrain Um Zir'), mid: w('a u o ur ag in or'), end: w('m n k r z d g'), city: w('dûm grund stein hall fels gard tiefen schacht'), land: w('heim gar dor rak bar und'), who: w('in ur ik li rund grim da ra or') },
  { on: w('Azg Brog Dro Gash Ghor Gnar Grom Hruk Karg Kro Lug Mog Nag Rok Skar Thrak Ugl Urz Vrag Zog'), mid: w('a u o ash ur ag uk'), end: w('k g sh r z gh'), city: w('gor nak dush rak mok zar grat kala'), land: w('ush ar goth ak umar uk'), who: w('ash ug gar nak uk a sha og') },
  { on: w('Al Ama Bel Cal Cas Cor Dom Flo Gio Leo Lu Mar Mon Pal Por Ra Sal San Se Ter Val Ve Vi'), mid: w('a i o e ri lo na te ra si'), end: w('n r l s nt'), city: w('ona ella ano eto ara ento issa ora'), land: w('ia ania esia enza orra ura'), who: w('o ano ius ella ina a io andro') },
  { on: w('Ap Bar Beu Bir Blu Butter Dach Erl Fel Hasel Hol Kor Lin Mai Moos Nus Quel Rohr Tau Wies'), mid: w('en er el le chen'), end: w('n l r ch s'), city: w('bühl hof winkel dorf grund heck garten bach'), land: w('gau tal auen ried wiesen garten'), who: w('bo do lind chen a ine wich fred') },
  { on: w('Chi Hsa Issi Ka Ksa Kua Ozi Qua Sha Ssa Ssi Tla Tzi Uxa Xil Xo Ya Zha Zi'), mid: w('ka la xi za ta tli ssa qua'), end: w('l k x tl ss n'), city: w('tlan xal kesh zeth tepek issa kan'), land: w('atl issk oztl ua ezza ikal'), who: w('ix tli zek a otl isha uk') },
  { on: w('Ab Ak Al Ba Das Er Fa Ha Ib Ja Ka Kha Mir Na Or Qa Ra Sa Shi Ta Tem Ul Za'), mid: w('ra ha ma ba li da sha ri an ur'), end: w('n r d m sh b'), city: w('abad kand shar mera qala tash dan'), land: w('istan ar iran esh un aq'), who: w('ir an a im eh ush id ya') },
];

/** Jede Kultur nutzt nur einen Teil der Laute ihrer Sprache, deshalb klingen ihre Namen verwandt. */
export interface Speech { tongue: number; on: number[]; mid: number[]; /** Lautwandel gegenüber der Muttersprache, Plätze in `SHIFTS` */ shift?: number[] }
const pick = <T>(r: Rand, a: readonly T[]): T => a[Math.floor(r() * a.length)];
const some = (r: Rand, n: number, k: number) => Array.from({ length: n }, (_, i) => i).sort(() => r() - 0.5).slice(0, k);

export function newSpeech(r: Rand, race: Race): Speech {
  const tongue = pick(r, race.tongues), t = TONGUES[tongue];
  return { tongue, on: some(r, t.on.length, 11), mid: some(r, t.mid.length, 5) };
}
/** Wandel, wie er auch echte Sprachen getrennt hat, etwa p zu f oder t zu z */
const SHIFTS: [RegExp, string][] = [
  [/p+(?!h)/g, 'f'], [/t+(?!h)/g, 'z'], [/k+(?!h)/g, 'ch'], [/b+/g, 'p'], [/d+/g, 't'], [/g+(?!h)/g, 'k'], [/v+/g, 'f'], [/w+/g, 'v'], [/th/g, 'd'], [/kh/g, 'h'], [/sh/g, 's'], [/gh/g, 'g'],
  [/au/g, 'o'], [/ae/g, 'e'], [/ei/g, 'e'], [/a/g, 'o'], [/o/g, 'u'], [/u/g, 'ü'], [/r+/g, 'l'], [/m+/g, 'n'], [/z+/g, 's'], [/h(?=[aeiou])/g, ''], [/s(?=[aeiou])/g, 'sch'],
];
/** Die Tochtersprache behält die meisten Laute, verschiebt einige und tauscht ein paar Silben aus. */
export function daughterSpeech(r: Rand, s: Speech): Speech {
  const t = TONGUES[s.tongue], swap = (have: number[], all: number, n: number) => {
    const free = some(r, all, all).filter((i) => !have.includes(i)), out = [...have];
    for (let i = 0; i < n && free.length; i++) out[Math.floor(r() * out.length)] = free.pop()!;
    return out;
  };
  const words = [...s.on.map((i) => t.on[i]), ...s.mid.map((i) => t.mid[i]), ...t.city, ...t.land].map((x) => sound(x.toLowerCase(), s));
  // Nur ein Wandel, der in dieser Sprache auch zu hören ist
  const fit = some(r, SHIFTS.length, SHIFTS.length).filter((i) => !s.shift?.includes(i) && words.filter((x) => x.search(SHIFTS[i][0]) >= 0).length >= 3);
  return { tongue: s.tongue, on: swap(s.on, t.on.length, 3), mid: swap(s.mid, t.mid.length, 1), shift: [...(s.shift ?? []), ...fit.slice(0, 2)].slice(-6) };
}
const sound = (x: string, s: Speech) => (s.shift ?? []).reduce((y, i) => (SHIFTS[i] ? y.replace(SHIFTS[i][0], SHIFTS[i][1]) : y), x);
/** Namen der Ursprachen, in der Reihenfolge von TONGUES. Alle Sprachen mit denselben Lautbausteinen gehen darauf zurück. */
const ORIGINS = ['Urhaldisch', 'Uraelisch', 'Urkhazisch', 'Urgromisch', 'Urvalisch', 'Urhaselisch', 'Urxalisch', 'Urtashisch'];
export const originName = (tongue: number) => ORIGINS[tongue] ?? 'Ursprache';
/** „Halmarisch“ aus „Halmarer“ */
export function languageName(folk: string): string {
  const stem = folk.trim().replace(/(?:er|en|ar|[aeiou])$/, '');
  return stem.length < 2 || /\s/.test(stem) ? `Sprache der ${folk}` : `${stem}isch`;
}
/** Womit Ortsnamen dieser Sprache gern enden */
export const townEndings = (s: Speech, most = 3) => TONGUES[s.tongue].city.slice(0, most).map((x) => sound(x, s));
/** Was sich gegenüber der Muttersprache an den Lauten geändert hat, etwa „aus p wird f“ */
export const soundChanges = (s: Speech, mother: Speech) => (s.shift ?? []).filter((i) => SHIFTS[i] && !mother.shift?.includes(i)).map((i) => {
  const was = SHIFTS[i][0].source.replace(/\+|\(\?.*\)/g, '');
  return SHIFTS[i][1] ? `aus ${was} wird ${SHIFTS[i][1]}` : `${was} fällt weg`;
});
/** Endungen von Ortsnamen, die in beiden Sprachen verschieden klingen: erst die der Mutter, dann die der Tochter */
export const endingPairs = (s: Speech, mother: Speech, most = 3): [string, string][] => (s.tongue !== mother.tongue ? [] : TONGUES[s.tongue].city.map((x): [string, string] => [sound(x, mother), sound(x, s)]).filter(([a, b]) => a !== b).slice(0, most));
const COMPASS = ['Nord', 'Ost', 'Süd', 'West'];
/** „Nordhalmarer“: der alte Name mit der Richtung, in der die Abgespaltenen leben. Leer, wenn schon eine Richtung darin steckt. */
export function compassName(name: string, from: Vec3, to: Vec3): string {
  if (COMPASS.some((c) => name.startsWith(c)) || name.startsWith('Über')) return '';
  const [a, b] = toLonLat(from), [c, d] = toLonLat(to), x = Math.atan2(Math.sin(c - a), Math.cos(c - a)) * Math.cos((b + d) / 2), y = d - b;
  return COMPASS[Math.abs(y) > Math.abs(x) ? (y > 0 ? 0 : 2) : x > 0 ? 1 : 3] + name.toLowerCase();
}
function tidy(x: string, s: Speech): string {
  let t = sound(x.toLowerCase(), s).replace(/(.)\1\1+/g, '$1$1').replace(/([aeiou])([aeiou])[aeiou]+/g, '$1$2').replace(/(sh|ch|th|kh|gh)\1/g, '$1');
  // Wo zwei Silben mit demselben Vokal aneinanderstoßen, verschmelzen sie. Nur eine Sprache kennt das lange a.
  t = t.replace(/([aeiu])\1/g, (all, v: string) => (s.tongue === 7 && v === 'a' ? all : v));
  if (t.length < 3) t += /[aeiou]$/.test(t) ? 'r' : 'a';
  // Zu bekannte Namen klingen besser etwas anders
  if (/^(mordor|gondor|gimli|elrond|arwen|sauron)/.test(t)) t = t.replace(/o(?=[^o]*$)|i$|e(?=[^e]*$)/, 'a');
  return t[0].toUpperCase() + t.slice(1);
}
const stem = (r: Rand, s: Speech) => TONGUES[s.tongue].on[pick(r, s.on)];
const middle = (r: Rand, s: Speech) => TONGUES[s.tongue].mid[pick(r, s.mid)];

/** Was es an einem Ort gibt. Danach richten sich Endungen, die etwas bedeuten. */
export interface Place { coast?: boolean; river?: boolean; hill?: boolean; wood?: boolean }
const NEEDS: Record<string, keyof Place> = { hafen: 'coast', furt: 'river', brück: 'river', bach: 'river', berg: 'hill', bühl: 'hill', fels: 'hill', tiefen: 'hill', schacht: 'hill', wald: 'wood' };
export function cityName(r: Rand, s: Speech, at?: Place): string {
  const ends = TONGUES[s.tongue].city, name = stem(r, s) + (r() < 0.45 ? middle(r, s) : '');
  let i = Math.floor(r() * ends.length);
  // Kein „-hafen“ im Binnenland: Passt die Endung nicht zum Ort, gilt die nächste, die passt
  if (at) for (let k = 0; k < ends.length && NEEDS[ends[i]] && !at[NEEDS[ends[i]]]; k++) i = (i + 1) % ends.length;
  return tidy(name + ends[i], s);
}
export const landName = (r: Rand, s: Speech) => tidy(stem(r, s) + (r() < 0.5 ? middle(r, s) + (r() < 0.4 ? pick(r, TONGUES[s.tongue].end) : '') : '') + pick(r, TONGUES[s.tongue].land), s);
export const personName = (r: Rand, s: Speech) => tidy(stem(r, s) + (r() < 0.25 ? middle(r, s) : '') + pick(r, TONGUES[s.tongue].who), s);
export const folkName = (r: Rand, s: Speech) => tidy(stem(r, s) + middle(r, s) + pick(r, TONGUES[s.tongue].end), s) + pick(r, ['er', 'en', 'ar', 'i']);

const GODS = ['der Sonne', 'des Mondes', 'der Flamme', 'der Tiefe', 'der Ahnen', 'der Sterne', 'der Erde', 'der Stürme', 'der Schatten', 'der Quelle', 'der Schmiede', 'der Eiche', 'des Schweigens', 'der Waage'];
/** Name nach einer Spaltung: „Reiner Kult der Sonne“ aus „Glaube der Sonne“ */
export function schismName(r: Rand, name: string, taken: string[]): string {
  const m = name.match(/(Kult|Glaube|Orden|Weg) (.+)$/), base = m ? m[2] : `von ${name}`;
  for (let i = 0; i < 20; i++) { const n = `${pick(r, ['Reiner', 'Alter', 'Neuer', 'Freier', 'Strenger', 'Wahrer', 'Stiller'])} ${m && r() < 0.5 ? m[1] : pick(r, ['Kult', 'Glaube', 'Orden', 'Weg'])} ${base}`; if (!taken.includes(n)) return n; }
  return `${name} (${taken.length})`;
}
export const faithName = (r: Rand, taken: string[]) => {
  const free = GODS.filter((g) => !taken.some((t) => t.endsWith(g))), g = pick(r, free.length ? free : GODS);
  const name = `${pick(r, ['Kult', 'Glaube', 'Orden', 'Weg'])} ${g}`;
  return taken.includes(name) ? schismName(r, name, taken) : name;
};

/** Endungen für Söhne, Töchter und Häuser, in der Reihenfolge von TONGUES */
const KIN: { he: string[]; she: string[]; house: string[] }[] = [
  { he: w('win mund hard bert ric old fried mar wig'), she: w('a gard hild runa lind trud e burga'), house: w('stein fels eck horst wart berg tal') },
  { he: w('iel ion ir or ael las dir'), she: w('wen ia eth wyn riel ane iel'), house: w('dael lass thir anor mere lith') },
  { he: w('in ur ik li rund grim or'), she: w('da ra is hild una dis a'), house: w('hammer axt bart stein faust amboss') },
  { he: w('ash ug gar nak uk og mok'), she: w('a sha ka ga isha ura'), house: w('zahn schlund faust blut klaue bein') },
  { he: w('o ano ius io andro ero'), she: w('a ella ina ana essa ia'), house: w('vento monte ferro ardi elli aldi') },
  { he: w('bo do fred wich bert rich'), she: w('lind chen a ine mina rosa'), house: w('halm apfel kraut busch fuß beutel') },
  { he: w('ix tli zek otl ak'), she: w('a isha ila uxa itli'), house: w('xochi tlan zin kesh ital') },
  { he: w('ir an im ud eh ar'), she: w('a ush ine isa ira ya'), house: w('iden ani zad shahi oglu') },
];
export const givenName = (r: Rand, s: Speech, sex: 0 | 1) => tidy(stem(r, s) + (r() < 0.22 ? middle(r, s) : '') + pick(r, sex ? KIN[s.tongue].she : KIN[s.tongue].he), s);
export const houseName = (r: Rand, s: Speech) => tidy(stem(r, s) + (r() < 0.35 ? middle(r, s) : '') + pick(r, KIN[s.tongue].house), s);

/** Endungen von Flussnamen, in der Reihenfolge von TONGUES. Flussnamen sind oft die ältesten Wörter einer Gegend, wie „-ach“ und „-a“ in Rhein und Donau, Fulda und Salzach. */
const WATERS = [w('ach a er au el itz'), w('lin ril nen sir wae ion'), w('un az urd ak om'), w('ugl okh ur azh'), w('aro enza ona isa ello'), w('bach au el lauf ling'), w('atl oa ixa apan'), w('rud ab arya anda')];
export const riverName = (r: Rand, s: Speech) => tidy(stem(r, s) + (r() < 0.35 ? middle(r, s) : '') + pick(r, WATERS[s.tongue]), s);
/** Bloßer Name ohne Endung, die etwas bedeutet, für Berge, Meere und Wälder */
export const wildName = (r: Rand, s: Speech) => tidy(stem(r, s) + middle(r, s) + (r() < 0.55 ? pick(r, TONGUES[s.tongue].end) : ''), s);

/** Zwölf Wörter, die jede Sprache hat. Sie zeigen Verwandtschaft: Tochtersprachen behalten die meisten und verschieben ihre Laute. */
export const MEANINGS = ['Wasser', 'Sonne', 'Mutter', 'Berg', 'Brot', 'Feuer', 'Freund', 'Nacht', 'Haus', 'Herz', 'Weg', 'Lied'];
/** Kleines Wörterbuch, ganz aus den Lauten der Sprache abgeleitet. Hier wird nicht gewürfelt, sonst änderte sich die Geschichte. */
export const wordbook = (s: Speech): string[] => MEANINGS.map((_, i) => {
  const t = TONGUES[s.tongue], x = t.on[s.on[(i * 7 + 2) % s.on.length]] + t.mid[s.mid[(i * 3 + (i >= s.on.length ? 1 : 0)) % s.mid.length]] + (i % 3 ? '' : t.end[(i * 5 + s.tongue) % t.end.length]);
  return tidy(x, s).toLowerCase();
});
