/** Welche Tiere im Relief wo stehen. Es sind dieselben, die der Text an diesem Ort nennt, dazu Wale und Zugvögel auf ihren Wegen. */
import type { Session } from '../app/session';
import { Mover } from '../core/migrations';
import type { Nature } from '../core/nature';
import { mulberry32 } from '../core/random';
import { add, eastNorth, norm, scale, type Vec3 } from '../core/vec';
import { Build as B, Coat, type Herd } from '../view/beasts';
import { migrationsOf, moverName } from './movetexts';
import { lifeOf, wildAt } from './wildtexts';

const { Streifen, Flecken } = Coat;
/** Körperbau, Farbe und Muster. Wer hier fehlt, ist zu klein oder lebt zu versteckt und kommt nur im Text vor. */
export const LOOKS: Record<string, [build: number, color: number, coat?: number]> = {
  Rothirsche: [B.Hirsch, 0x9a5f38], Rehe: [B.Hirsch, 0xb07a48], Elche: [B.Hirsch, 0x5f4636], Saigaantilopen: [B.Hirsch, 0xd0ab78], Kropfgazellen: [B.Hirsch, 0xd6b384], Rentiere: [B.Hirsch, 0x8d7f70], Karibus: [B.Hirsch, 0x84705c], Steinböcke: [B.Hirsch, 0x8a745c], Gämsen: [B.Hirsch, 0x7c5a3c], Mufflons: [B.Hirsch, 0x8a5a3c],
  Sikahirsche: [B.Hirsch, 0xb0693a, Flecken], Gazellen: [B.Hirsch, 0xcf9a5e], Weißwedelhirsche: [B.Hirsch, 0xa87448], Maultierhirsche: [B.Hirsch, 0x97785a], Gabelböcke: [B.Hirsch, 0xc48a52], Dickhornschafe: [B.Hirsch, 0x93765a], Schneeziegen: [B.Hirsch, 0xf0ece0], Kudus: [B.Hirsch, 0x9c8068, Streifen], Oryxantilopen: [B.Hirsch, 0xc9b8a0], Mendesantilopen: [B.Hirsch, 0xe6ddca],
  Buntböcke: [B.Hirsch, 0x6e3f2c], Buschböcke: [B.Hirsch, 0x9a5c34], Bongos: [B.Hirsch, 0xa8502a, Streifen], Klippspringer: [B.Hirsch, 0xa89868], Sitatungas: [B.Hirsch, 0x7d5a40], Axishirsche: [B.Hirsch, 0xb8703c, Flecken], Schweinshirsche: [B.Hirsch, 0x8c6540], Hirschziegenantilopen: [B.Hirsch, 0x5a4030], 'Indische Gazellen': [B.Hirsch, 0xc99a66], Markhore: [B.Hirsch, 0xa8957a], Blauschafe: [B.Hirsch, 0x8b8f92], Pampashirsche: [B.Hirsch, 0xbf8a56], Andenhirsche: [B.Hirsch, 0x8c7458],
  Bisons: [B.Rind, 0x6b4a32], Moschusochsen: [B.Rind, 0x4a3a2e], Gnus: [B.Rind, 0x6e6a68], Gaure: [B.Rind, 0x45322a], Yaks: [B.Rind, 0x3e322c], Wasserbüffel: [B.Rind, 0x54504e], Takine: [B.Rind, 0xb08a50], Nilgauantilopen: [B.Rind, 0x7c8288],
  Wildpferde: [B.Pferd, 0xb8895a], Zebras: [B.Pferd, 0xf2eee4, Streifen], Wildesel: [B.Pferd, 0xb9a083], Okapis: [B.Pferd, 0x5c3628],
  Elefanten: [B.Elefant, 0x8c857e], Waldelefanten: [B.Elefant, 0x7d766e], 'Asiatische Elefanten': [B.Elefant, 0x857c78], Giraffen: [B.Giraffe, 0xe2b76e, Flecken],
  Trampeltiere: [B.Kamel, 0xa97b4c], Dromedare: [B.Kamel, 0xc99d66], Guanakos: [B.Pferd, 0xc08650], Vikunjas: [B.Pferd, 0xd09a5c],
  'Rote Riesenkängurus': [B.Kaenguru, 0xb5643a], 'Graue Riesenkängurus': [B.Kaenguru, 0x8f8880], Wüstenkängurus: [B.Kaenguru, 0xc08a58], Quokkas: [B.Kaenguru, 0x8d6d4c],
  Strauße: [B.Laufvogel, 0xcaa08c], Emus: [B.Laufvogel, 0x8a7258], Nandus: [B.Laufvogel, 0xa89a88], Kasuare: [B.Laufvogel, 0x3f6fa8], Großtrappen: [B.Laufvogel, 0xb07c4c], Trappen: [B.Laufvogel, 0xa8855c], Sekretärvögel: [B.Laufvogel, 0xb9bcc0], Kraniche: [B.Laufvogel, 0xaab0b6], Brolgakraniche: [B.Laufvogel, 0xb4b8ba], Silberreiher: [B.Laufvogel, 0xf4f4f0], Reiher: [B.Laufvogel, 0x9ba7b0],
  Braunbären: [B.Baer, 0x75502f], Schwarzbären: [B.Baer, 0x35302e], Grizzlybären: [B.Baer, 0x8a6238], Eisbären: [B.Baer, 0xf3efdf], Kragenbären: [B.Baer, 0x302c2c], Lippenbären: [B.Baer, 0x38302c], Brillenbären: [B.Baer, 0x3c322c], 'Große Pandas': [B.Baer, 0xf0ece4], Gorillas: [B.Baer, 0x3b393a], Wombats: [B.Baer, 0x86725e], Wildschweine: [B.Baer, 0x4f443a], Riesenwaldschweine: [B.Baer, 0x3a322e], Wasserschweine: [B.Baer, 0x9a6e42], 'Große Ameisenbären': [B.Baer, 0x6b6058],
  Löwen: [B.Katze, 0xd2a25c], Tiger: [B.Katze, 0xdc8236, Streifen], Leoparden: [B.Katze, 0xd9a552, Flecken], Jaguare: [B.Katze, 0xd09038, Flecken], Geparde: [B.Katze, 0xe0b468, Flecken], Schneeleoparden: [B.Katze, 0xcfcac0, Flecken], Pumas: [B.Katze, 0xb98a5c], Luchse: [B.Katze, 0xb08c62, Flecken], Tüpfelhyänen: [B.Katze, 0xa88c62, Flecken], Streifenhyänen: [B.Katze, 0xb0a08a, Streifen], Mähnenwölfe: [B.Katze, 0xbd6a34], Polarwölfe: [B.Katze, 0xeeeae0], Kojoten: [B.Katze, 0xa58c70], Dingos: [B.Katze, 0xc98a4c], Fossas: [B.Katze, 0x8a5a3a], 'Äthiopische Wölfe': [B.Katze, 0xb5592c], Goldschakale: [B.Katze, 0xb8925a],
  Königspinguine: [B.Pinguin, 0x3a4350], Kaiserpinguine: [B.Pinguin, 0x2c333d], Brillenpinguine: [B.Pinguin, 0x33363c], Magellanpinguine: [B.Pinguin, 0x35383e], Humboldtpinguine: [B.Pinguin, 0x3c3f45], Eselspinguine: [B.Pinguin, 0x2f343b],
  Walrosse: [B.Robbe, 0x9a6a50], Weddellrobben: [B.Robbe, 0x6f7377], Ringelrobben: [B.Robbe, 0x7c7f80], 'See-Elefanten': [B.Robbe, 0x86725f], Seebären: [B.Robbe, 0x574a40],
  Panzernashörner: [B.Nashorn, 0x85807c], Flusspferde: [B.Nashorn, 0x8a6f70],
  Nilkrokodile: [B.Echse, 0x8d8a58], Alligatoren: [B.Echse, 0x6c7052], Leistenkrokodile: [B.Echse, 0x8a8a60], Salzwasserkrokodile: [B.Echse, 0x868862], Gangesgaviale: [B.Echse, 0x9a9468], Kaimane: [B.Echse, 0x7a7a58],
  Riesenschildkröten: [B.Schildkroete, 0x5d5444], Strahlenschildkröten: [B.Schildkroete, 0x6a5a34, Flecken], Gopherschildkröten: [B.Schildkroete, 0x80684a], 'Griechische Landschildkröten': [B.Schildkroete, 0xa08a48, Flecken],
};
const SWIM = 0x3c4a58, FLY: Record<string, number> = { Kraniche: 0xb4babf, Gänse: 0x8c7c6a, Störche: 0xf2f0ea };
/** Feste Zahl von 0 bis 1 je Zelle, ohne Muster zwischen benachbarten Zellen */
const lot = (c: number) => mulberry32(c * 7919 + 17)();
/** Mittlere Fläche je Herde in km² */
const ROOM = 70000;

const made = new WeakMap<Nature, { sea: number; list: Herd[] }>();
/** Alle Herden der Welt. Mit `towns` fehlen die in den Feldern rund um Städte, dort zeichnet sie auch der Shader nicht. */
export function herdsOf(s: Session, towns?: number[]): Herd[] {
  const all = wildHerds(s);
  if (!towns?.length) return all;
  const S = s.sphere, tilled = new Set(towns.flatMap((c) => [c, ...S.nb.subarray(S.off[c], S.off[c + 1])]));
  return all.filter((h) => h.build === B.Wal || h.build === B.Vogel || !tilled.has(h.cell));
}
function wildHerds(s: Session): Herd[] {
  const N = s.nature, w = s.world, L = lifeOf(s);
  if (!N || !L) return [];
  const old = made.get(N);
  if (old?.sea === w.sea) return old.list;
  const S = s.sphere, H = w.f.height, list: Herd[] = [], share = Math.min(0.6, S.spacingKm ** 2 / ROOM);
  for (let c = 0; c < S.n; c++) {
    const dice = lot(c);
    if (dice > share || H[c] <= w.sea || N.rivers.lake[c]) continue;
    // Robben und Pinguine gibt es nur am Wasser. An der Küste rücken Herden ein Stück landeinwärts, sonst stünde die halbe Herde im Wasser. Auf winzigen Inseln ist kein Platz.
    const mid = S.at(c), dry: Vec3[] = []; let shore = false; for (let q = S.off[c]; q < S.off[c + 1]; q++) if (H[S.nb[q]] <= w.sea) shore = true; else dry.push(S.at(S.nb[q]));
    if (dry.length < 2) continue;
    const names = (wildAt(s, L, c)?.[1] ?? []).filter((n) => LOOKS[n] && (shore || (LOOKS[n][0] !== B.Pinguin && LOOKS[n][0] !== B.Robbe)));
    if (!names.length) continue;
    const own = (dice / share) * names.length, name = names[Math.floor(own)], [build, color, coat = Coat.Glatt] = LOOKS[name], turn = (own % 1) * 6.2832, [e, n] = eastNorth(mid), far = 0.25 * (S.spacingKm / 6371), in_ = norm(dry.reduce((a, b) => add(a, b))), at = shore ? norm(add(scale(mid, 0.55), scale(in_, 0.45))) : norm(add(mid, add(scale(e, far * Math.cos(turn)), scale(n, far * Math.sin(turn)))));
    // Die gezeichnete Küste weicht von den Zellen ab. Gezählt wird, was die Karte an dieser Stelle zeigt, und dessen Seite muss das Tier auch nennen.
    const cell = s.cellAt(at);
    if (H[cell] > w.sea && wildAt(s, L, cell)?.[1].includes(name)) list.push({ at, build, name, color, coat, dice: own % 1, cell });
  }
  for (const m of migrationsOf(s)) {
    if (m.kind !== Mover.Wal && m.kind !== Mover.Vogel) continue;
    const name = moverName(m), gap = Math.max(1, Math.round((m.at.length * 700) / m.km));
    for (let i = Math.min(2, m.at.length - 1); i < m.at.length; i += gap) { const at: Vec3 = m.at[i], cell = S.locate(...at); list.push({ at, build: m.kind === Mover.Wal ? B.Wal : B.Vogel, name, color: m.kind === Mover.Wal ? SWIM : FLY[name] ?? 0x9a9a98, coat: Coat.Glatt, dice: lot(cell + i), cell }); }
  }
  made.set(N, { sea: w.sea, list });
  return list;
}
