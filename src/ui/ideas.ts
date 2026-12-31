/** Ideen für Notizen: kleine Aufhänger für Geschichten, gebaut aus dem, was es an diesem Ort wirklich gibt. */
import { km, type Ground } from '../core/history/ground';
import { calledOf, rulerOf } from '../core/history/persons';
import { NO_REALM, alive, type Age } from '../core/history/types';
import { BIOME_NAMES } from '../core/land';
import { plain } from './storytext';

export interface Idea { title: string; text: string; kind: number }
/** `named`: Namen der Natur an dieser Stelle, die kleinste zuerst. `cell` ist die Zelle der Notiz. */
export function ideas(A: Age | undefined, G: Ground, cell: number, named: string[] = []): Idea[] {
  const out: Idea[] = [], add = (kind: number, title: string, text: string) => out.push({ kind, title, text }), far = (c: number) => km(G.S, c, cell), place = named[0];
  const near = A?.cities.filter(alive).map((c) => ({ c, d: far(c.cell) })).sort((a, b) => a.d - b.d)[0], town = near && near.d < 900 ? near.c.name : undefined, realm = A && A.owner[cell] !== NO_REALM && alive(A.realms[A.owner[cell]]) ? A.realms[A.owner[cell]] : undefined, king = A && realm && rulerOf(A, realm), who = king ? calledOf(king) : undefined;
  const at = town ? `bei ${town}` : place ? `bei ${place}` : 'in dieser Gegend';
  if (A) {
    const war = A.wars.find((w) => w.end === undefined && w.battles.some((b) => far(b.cell) < 400)), old = A.wars.filter((w) => w.end !== undefined && w.battles.some((b) => far(b.cell) < 150)).at(-1);
    if (war) add(3, 'Verlorener Trupp', `Seit der Schlacht im Krieg „${plain(A, war.name)}“ fehlt von zwanzig Kämpfern jede Spur. Hirten sagen, sie hätten sich hier niedergelassen und wollten nicht mehr zurück.`);
    if (old) add(4, 'Das alte Schlachtfeld', `Hier wurde im ${/krieg|aufstand/i.test(plain(A, old.name)) ? `„${plain(A, old.name)}“` : 'Krieg'} gekämpft. Einmal im Jahr stehen am Morgen frische Blumen auf dem Hügel, und niemand weiß, wer sie bringt.`);
    const lost = A.relics?.filter((x) => x.lost !== undefined && x.at !== undefined && far(x.at) < 700)[0];
    if (lost) add(2, `Spur zu ${lost.name}`, `„${lost.name}“ ging im Jahr ${lost.lost} hier in der Nähe verloren. Ein Händler verkauft Karten zum Versteck. Alle Karten zeigen verschiedene Orte, nur ein Bach ist auf jeder gleich.`);
    const ruin = A.cities.filter((c) => !alive(c) && far(c.cell) < 300).sort((a, b) => far(a.cell) - far(b.cell))[0];
    if (ruin) add(1, `Die Keller von ${ruin.name}`, `${ruin.name} wurde im Jahr ${ruin.gone} aufgegeben. Unter dem Rathaus liegen Keller, deren Türen von innen verriegelt sind.`);
    const nest = A.nests?.find((n) => n.gone === undefined && far(n.cell) < 900);
    if (nest) add(5, 'Ein leiser Auftrag', `${nest.captain} von „${nest.name}“ sucht jemanden, der einen Brief ${town ? `nach ${town}` : 'an Land'} bringt. Der Lohn ist zu hoch für einen Brief.`);
    if (near && A.plagues.some((p) => p.now.includes(near.c.id))) add(5, 'Die Heilerin', `In ${near.c.name} wütet eine Seuche. Eine Heilerin braucht eine Pflanze, die nur hier wächst, und sie braucht sie vor dem nächsten Vollmond.`);
  }
  if (G.volcano[cell]) add(3, 'Der Berg wird warm', 'In diesem Winter blieb auf dem Vulkan kein Schnee liegen. Die Alten packen, die Jungen lachen darüber.');
  if (who && realm) add(5, `Bote für ${who}`, `Ein Bote mit dem Siegel von ${who} liegt verletzt am Weg. Er sagt nur, die Nachricht müsse vor dem Neumond in der Hauptstadt von ${realm.name} sein.`);
  add(0, town ? `Gasthaus vor ${town}` : 'Einsames Gasthaus', `Das Gasthaus ${at} hat sieben Zimmer, aber acht Schlüssel. Wer nach dem achten fragt, bekommt sein Essen umsonst und keine Antwort.`);
  add(4, 'Der stumme Stein', `Ein mannshoher Stein ${place ? `bei ${place}` : at} trägt Zeichen, die niemand lesen kann. ${town ? `Die Kinder aus ${town} kennen trotzdem ein Lied dazu.` : 'Im Moos daneben liegen frische Münzen.'}`);
  add(2, 'Vergrabene Kasse', `Ein Steuereintreiber${realm ? ` aus ${realm.name}` : ''} vergrub hier seine Kasse, bevor er verschwand. Seitdem hat das Dorf nebenan auffällig neue Dächer.`);
  add(3, G.wet[cell] ? 'Nebelbank' : 'Der falsche Weg', G.wet[cell] ? 'Diese Nebelbank steht seit Wochen an derselben Stelle. Fischer hören darin eine Glocke.' : `${BIOME_NAMES[G.biome[cell]] ? `Hier ist ${BIOME_NAMES[G.biome[cell]]}. ` : ''}Jemand stellt nachts die Wegweiser um. Wer ihnen folgt, landet immer vor derselben Hütte.`);
  return out;
}
