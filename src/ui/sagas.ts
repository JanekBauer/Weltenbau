/** Namen und Sagen der Völker zu den Naturwundern ihres Lands. Folgt aus Ort und Volk, wird nie gespeichert. */
import type { Session } from '../app/session';
import { wildName } from '../core/history/peoples';
import { NO_FOLK, type Age, type Culture } from '../core/history/types';
import { nearestFolk } from '../core/placenames';
import { hashStr, mulberry32 } from '../core/random';
import { dot } from '../core/vec';
import type { Wonder } from '../core/wonders';
import { wondersOf } from './wondertexts';

/** Endungen der Namen, Sagen und Glauben, für die der Ort heilig ist. Reihenfolge wie `WonderKind` */
const TALES: { ends: string[]; tales: string[]; holy: string[]; earth?: string }[] = [
  { ends: ['fälle', 'sturz'], holy: ['der Quelle', 'der Stürme'], tales: ['Hinter dem Wasser wohnt eine Frau, die alle Lieder kennt. Wer ein neues lernen will, setzt sich eine Nacht in die Gischt.', 'Ein Flussgeist wollte nicht ins Meer und klammerte sich an den Fels. Sein Schimpfen hört man bis heute.', 'Zwei Verliebte sprangen gemeinsam, um einem Krieg ihrer Familien zu entgehen. Der Regenbogen über der Gischt ist ihr Versprechen.'] },
  { ends: ['schlucht', 'klamm'], holy: ['der Erde', 'der Waage'], tales: ['Ein Riese war zwischen zwei Bergen gefangen und stemmte sie auseinander. In der Tiefe sieht man noch die Abdrücke seiner Füße.', 'Die Erde riss auf, damit ein flüchtendes Volk seinen Verfolgern entkam. Einmal im Jahr wirft man zum Dank Brot hinein.', 'Ein Drache wälzte sich im Sterben durch das Land. Sein Blut färbte die Wände.'], earth: 'Auf den Philippinen erzählt man von Bernardo Carpio, der zwei Berge auseinanderdrückte und so die Schlucht von Montalban schuf.' },
  { ends: ['kessel', 'quellen'], holy: ['der Flamme', 'der Schmiede'], tales: ['Unter dem Boden kocht eine alte Riesin ihre Suppe. Läuft sie über, sollte niemand zu nahe stehen.', 'Hier atmet ein schlafender Drache. Wer seine Atemzüge zählt und sich nicht verzählt, darf sich etwas wünschen.', 'Eine Schmiedin der Götter kühlt hier ihre Klingen. Junge Handwerker tauchen ihr erstes Werkzeug in die heißen Quellen.'] },
  { ends: ['höhle', 'hallen'], holy: ['der Schatten', 'der Ahnen', 'der Tiefe'], tales: ['Aus dieser Höhle kamen einst die ersten Menschen ans Licht. Die letzten schlafen noch unten.', 'In der tiefsten Halle sitzt ein König mit seinem Heer am steinernen Tisch und wartet, bis man ihn wieder braucht.', 'Die Säulen sind Wächter, die sich seit hundert Jahren nicht bewegt haben. Wer hier flucht, wird einer von ihnen.'] },
  { ends: ['tafel', 'stein'], holy: ['der Stürme', 'der Sterne'], tales: ['Kinder flohen vor einem Untier auf einen Stein, und er wuchs mit ihnen bis zu den Wolken. Die Furchen in der Wand sind die Spuren der Krallen.', 'Hier stand der Tisch, an dem die Götter das Land verteilten. Danach vergaßen sie, ihn abzuräumen.', 'Oben lebt alles weiter, was unten längst ausgestorben ist. Niemand steigt hinauf, um nachzusehen.'], earth: 'Vom Devils Tower in Wyoming erzählen die Kiowa, dass der Fels Kinder vor Bären rettete, deren Krallen die Wände zerfurchten.' },
  { ends: ['spiegel', 'pfanne'], holy: ['der Sterne', 'des Mondes'], tales: ['Eine Bergriesin weinte um ihr geraubtes Kind, bis das Tal voll Tränen stand. Geblieben ist das Salz.', 'Hier fiel ein Stück Himmel herunter. Nach dem Regen sieht man, dass es noch leuchtet.', 'Ein geiziger König ließ alles Salz der Welt auf einen Haufen tragen. Der Wind verteilte es über sein Reich, bis nichts mehr wuchs.'], earth: 'Vom Salar de Uyuni erzählen die Aymara, dass der Vulkan Tunupa um ihren geraubten Sohn weinte und Tränen und Milch zur Salzebene wurden.' },
  { ends: ['bogen', 'tor'], holy: ['der Waage', 'der Sonne'], tales: ['Durch dieses Tor ging der Sommer in die Welt. Brautpaare schreiten hindurch, damit ihr Glück ihn findet.', 'Zwei Brüder reichten sich nach langem Streit die Hand und wurden zu Stein, bevor einer es sich anders überlegte.', 'Nachts führt das Tor anderswohin. Hirten zählen ihre Tiere deshalb immer auf beiden Seiten.'] },
  { ends: ['dünen', 'sande'], holy: ['der Sonne', 'des Schweigens'], tales: ['Unter dem Sand liegt eine Stadt, deren Bewohner keinem Fremden Wasser gaben. Wenn die Dünen brummen, läuten dort die Glocken.', 'Der Wind zählt hier die Sandkörner. Ist er fertig, endet die Welt, deshalb wirft jeder Reisende eine Handvoll dazu.', 'Ein Gott leerte hier seine Schuhe aus. Darum zieht man vor dem ersten Schritt die eigenen aus.'] },
  { ends: ['hain', 'riesen'], holy: ['der Eiche', 'der Ahnen'], tales: ['Für jeden Toten, an den noch jemand denkt, steht hier ein Baum. Fällt einer, fragt man im Dorf, wen man vergessen hat.', 'Die Bäume waren Riesen, die sich nur kurz ausruhen wollten. Bei Sturm hört man, wie sie sich strecken.', 'Die Bäume halten den Himmel. Eine Axt darf der Wald nie sehen, man trägt sie eingewickelt.'] },
  { ends: ['gletscher', 'eis'], holy: ['des Schweigens', 'des Mondes'], tales: ['Im Eis geht ein Heer, das im Winter aufbrach und nie ankam. Jedes Jahr kommt es ein paar Schritte weiter.', 'Eine alte Frau schüttelt oben ihre Betten und hat vergessen, damit aufzuhören.', 'Das Eis frisst Lügner. Wer eine Schuld bestreitet, muss bis zur ersten Spalte gehen und es dort noch einmal sagen.'] },
  { ends: ['säulen', 'treppe'], holy: ['der Schmiede', 'der Tiefe'], tales: ['Ein Riese baute einen Weg über das Meer, um sich mit einem anderen zu prügeln. Als er ihn sah, lief er heim und ließ die Steine liegen.', 'Hier steht das Orgelwerk des Meeres. Bei Sturm spielt es, und die Fischer erkennen am Ton, ob sie ausfahren dürfen.', 'Das Meervolk stieg früher über diese Treppe an Land, um zu tauschen. Man lässt heute noch Brot auf der untersten Stufe.'] },
  { ends: ['gebeine', 'grab'], holy: ['der Ahnen', 'der Schatten'], tales: ['Hier kämpften die ersten Drachen um das Land. Die Knochen darf man ansehen, aber nie nachts.', 'Ein Greif bewachte hier sein Gold. Das Gold fand man nie, seinen Schnabel schon.', 'Das sind die Tiere, für die im neuen Land kein Platz mehr war. Hirten entschuldigen sich im Vorbeigehen.'] },
];
/** So weit darf ein Volk entfernt leben, um von einem Wunder zu erzählen, in km */
const HEARD = 1000;
export interface Told { wonder: Wonder; name: string; folk: Culture; saga: string; holy: boolean; earth?: string }
const known = new WeakMap<Age, Uint8Array>();
const nearest = (s: Session, A: Age) => { let f = known.get(A); if (!f) known.set(A, (f = nearestFolk(s.sphere, A))); return f; };
/** Name aus der Sprache derer, die zuerst da waren, wie bei Bergen und Flüssen */
export function wonderName(s: Session, w: Wonder): string {
  const first = s.story?.frames.find((f) => f.cultures.length && f.folk.some((x) => x !== NO_FOLK)) ?? s.age;
  const k = first?.cultures[nearest(s, first)[w.cell]];
  if (!k) return '';
  const r = mulberry32(hashStr(`${s.world.seed}/wunder/${w.cell}`)), e = TALES[w.kind].ends;
  return (wildName(r, k.speech) + e[Math.floor(r() * e.length)]).replace(/(.)\1\1+/g, '$1$1');
}
/** Was das Volk erzählt, das dem Wunder am nächsten lebt. `null`, solange dort niemand wohnt. */
export function told(s: Session, w: Wonder): Told | null {
  const A = s.age;
  if (!A?.cultures.length) return null;
  const k = A.cultures[nearest(s, A)[w.cell]], name = wonderName(s, w), t = TALES[w.kind];
  if (!k || !name) return null;
  const at = s.sphere.at(w.cell), near = Math.cos(HEARD / 6371);
  if (!A.folk.some((f, c) => f === k.id && dot(at, s.sphere.at(c)) > near)) return null;
  const faith = A.faiths[k.faith]?.name ?? '';
  return { wonder: w, name, folk: k, saga: t.tales[(k.id * 5 + w.cell) % t.tales.length], holy: t.holy.some((g) => faith.endsWith(g)), earth: t.earth };
}
/** Die Sage als Absätze */
export const sagaText = (t: Told): string[] => [`Die ${t.folk.name} nennen den Ort ${t.name} und erzählen: ${t.saga}${t.holy ? ' Für ihren Glauben ist er heilig, viele pilgern einmal im Leben hierher.' : ''}`, ...(t.earth ? [t.earth] : [])];
/** Wunder, von denen dieses Volk erzählt */
export const toldBy = (s: Session, folk: number): Told[] => wondersOf(s).flatMap((w) => { const t = told(s, w); return t?.folk.id === folk ? [t] : []; });
