/**
 * Lagerstätten zum Lesen: wie ein Bodenschatz an seinen Ort kam, woran man ihn früher erkannte und wie man ihn holte.
 * Die Art folgt aus Ursache, Alter, Gestein und Klima, sie ändert nichts an der Welt.
 */
import { Zone } from '../core/climate';
import { Biome, Ore } from '../core/land';
import type { Nature } from '../core/nature';
import { RIVER } from '../core/rivers';
import { Rock } from '../core/rocks';
import type { Sphere } from '../core/sphere';
import { Cause, type World } from '../core/world';

export interface Deposit { name: string; how: string; sign: string; dig: string; earth: string }
const d = (name: string, how: string, sign: string, dig: string, earth: string): Deposit => ({ name, how, sign, dig, earth });
export const DEPOSITS = {
  baender: d('Bändererz', 'Vor über zwei Milliarden Jahren enthielt das Meer viel gelöstes Eisen. Als die ersten Lebewesen Sauerstoff erzeugten, rostete es aus und sank Schicht um Schicht auf den Meeresgrund.', 'Roter Boden und rot-grau gestreifter Fels verraten es.', 'Das Erz liegt oft offen und lässt sich am Hang abbauen.', 'Die größten Eisengruben der Erde in Australien und Brasilien graben solches Erz ab.'),
  spat: d('Eisenerz in Gängen', 'Beim Auffalten des Gebirges drang heißes Wasser durch Risse im Gestein und ließ dort Eisen zurück.', 'Wo ein Gang an die Luft kommt, rostet er zu einer braunroten Kruste. Bergleute nennen sie Eiserner Hut.', 'Bergleute folgen dem Gang mit Stollen in den Berg.', 'So liegt es im Siegerland und am steirischen Erzberg.'),
  rasen: d('Raseneisenerz', 'Grundwasser löst Eisen aus dem Sand. Wo es in nassen Wiesen an die Luft kommt, rostet es zu festen Klumpen.', 'In Gräben schimmert das Wasser rostrot, und ein öliger Film liegt darauf.', 'Man sticht es mit dem Spaten dicht unter dem Gras. Nach einigen Jahrzehnten ist es nachgewachsen.', 'Kelten, Germanen und Wikinger schmolzen ihr Eisen vor allem daraus.'),
  sediment: d('Eisenstein', 'In einem flachen Meer oder Fluss setzten sich winzige Kugeln aus Rost ab und wurden mit der Zeit zu Stein.', 'Der Boden ist rostbraun, und einzelne Steine sind auffallend schwer.', 'Das Erz liegt flach in einer Schicht, die man in Gruben abräumt.', 'Lothringen lebte lange von solchem Erz.'),
  porphyr: d('Kupfer unter Vulkanen', 'Unter dem Vulkan erkaltete Schmelze. Heißes Wasser aus ihr presste sich durch zerbrochenes Gestein und ließ überall ein wenig Kupfer zurück.', 'Fels mit grünen und blauen Flecken ist verwittertes Kupfererz: Malachit und Azurit.', 'Zuerst gräbt man das reiche, bunte Erz an der Oberfläche. Darunter ist viel Gestein mit wenig Metall.', 'Die großen Gruben in Chile und Peru liegen auf solchen Vorkommen.'),
  schwarz: d('Kupfer vom Meeresgrund', 'An heißen Quellen am Grund eines alten Meeres wuchsen Schlote aus Erz. Später wurde dieser Meeresboden auf das Land geschoben.', 'Über dem Erz liegt eine rostige Kruste, und grüne Steine leuchten im Bach.', 'Man gräbt der Erzlinse in kurzen Schächten nach.', 'So entstand das Kupfer von Zypern.'),
  schiefer: d('Kupfer in Schichten', 'Salziges Wasser löste Kupfer aus rotem Sandstein. In einer dunklen Schicht voller Reste von Pflanzen und Tieren blieb es hängen.', 'Grüne Flecken sitzen immer in derselben dünnen Schicht.', 'Bergleute kriechen der flachen Schicht in niedrigen Strecken hinterher.', 'Im Mansfelder Land baute man solches Kupfer 800 Jahre lang ab.'),
  ader: d('Silber in Adern', 'Heißes Wasser stieg durch Spalten auf und kühlte ab. Dabei setzten sich Quarz, Blei und Silber an den Wänden ab.', 'Weiße Quarzbänder ziehen sich durch den Fels, daneben liegt schwerer, glänzender Bleiglanz.', 'Der Gang führt steil nach unten. Bald läuft die Grube voll Wasser, und ohne Pumpen ist Schluss.', 'Freiberg in Sachsen und Potosí in Bolivien wurden dadurch reich.'),
  blei: d('Silber im Bleierz', 'Warmes, salziges Wasser wanderte durch Kalkstein und ließ in Hohlräumen Bleierz zurück. Es enthält etwas Silber.', 'Schwere, graue Würfel liegen lose im Boden.', 'Das Erz wird geröstet und geschmolzen. Im Tiegel bleibt am Ende eine kleine Silberperle.', 'Mit dem Silber aus Laurion bezahlte Athen seine Kriegsflotte.'),
  goldvulkan: d('Gold am Vulkan', 'Heiße Quellen über der erkaltenden Schmelze trugen Gold bis dicht unter die Oberfläche.', 'Der Fels ist ausgebleicht, mürbe und voller Quarz.', 'Fels wird mit Feuer erhitzt, mit Wasser abgeschreckt, zerstoßen und gewaschen.', 'So entstand das Gold in Siebenbürgen, das schon die Römer holten.'),
  goldquarz: d('Gold im Quarz', 'Tief unter dem wachsenden Gebirge zog heißes Wasser durch Brüche und füllte sie mit Quarz und Gold. Erst als das Gebirge abgetragen war, kam es ans Licht.', 'Weißer Quarz mit rostigen Rissen lohnt einen zweiten Blick.', 'Bergleute brechen den Quarz und mahlen ihn zu Sand.', 'Die Hauptader in Kalifornien ist so entstanden.'),
  seife: d('Goldseife im Fluss', 'Der Fluss trägt Gold aus den Bergen herab. Weil es so schwer ist, bleibt es in Innenkurven und hinter großen Steinen liegen.', 'In der Waschpfanne bleiben zuletzt gelbe Körner zurück.', 'Ein Mensch mit einer Pfanne genügt. Darum ist ein Goldrausch schnell da und schnell vorbei.', 'Damit begann 1848 der Goldrausch in Kalifornien.'),
  steinkohle: d('Steinkohle', 'Am Fuß eines alten Gebirges wuchsen Sumpfwälder. Umgestürzte Bäume versanken ohne Luft, und unter immer neuen Schichten presste die Last sie zu Kohle.', 'An Talhängen tritt sie als schwarzes Band zutage.', 'Zuerst gräbt man am Hang. Später braucht man Schächte und Pumpen, und Grubengas wird gefährlich.', 'So liegt sie im Ruhrgebiet, in Wales und in Pennsylvania.'),
  braunkohle: d('Braunkohle und Torf', 'Abgestorbene Pflanzen verrotten im nassen Boden kaum. Aus Torf wird unter Sand und Ton in Millionen Jahren weiche Braunkohle.', 'Der Boden ist schwarz und federt unter den Füßen.', 'Man sticht sie in offenen Gruben und trocknet sie an der Luft. Sie wärmt nur etwa halb so gut wie Steinkohle.', 'So entstand die Braunkohle in der Lausitz und am Niederrhein.'),
  pfanne: d('Salz im Salzsee', 'Flüsse bringen winzige Mengen Salz mit. Der See hat keinen Abfluss, das Wasser verdunstet, und das Salz bleibt zurück.', 'Eine weiße Kruste bedeckt den Boden.', 'Man bricht die Kruste in Platten und lädt sie auf Lasttiere.', 'Aus der Danakil-Senke in Äthiopien ziehen bis heute Karawanen mit Salzplatten.'),
  steinsalz: d('Steinsalz', 'Ein Meeresarm wurde abgeschnitten und trocknete aus, oft viele Male nacheinander. Jüngere Schichten deckten das Salz zu und bewahrten es.', 'Quellen schmecken salzig, und Wildtiere lecken am Boden.', 'Salzwasser aus der Tiefe wird in Pfannen gesotten, bis nur Salz übrig ist. Dafür braucht man sehr viel Holz.', 'Auf solchem Salz stehen Hallstatt, Lüneburg und Wieliczka.'),
  kristall: d('Rubine und Saphire', 'Beim Zusammenstoß der Kontinente gerieten Kalk und Ton unter gewaltigen Druck. Im Marmor wuchsen dabei rote und blaue Kristalle.', 'In Bächen unterhalb der Berge liegen schwere, bunte Körner.', 'Sucher waschen den Kies der Täler durch Körbe.', 'Die berühmtesten Rubine kommen aus Mogok in Myanmar.'),
  diamant: d('Diamanten im Schlot', 'Mehr als 150 km tief wurde Kohlenstoff zu Diamant gepresst. Seltene, heftige Ausbrüche rissen ihn durch enge Schlote nach oben.', 'Im Boden zeigt sich ein runder Fleck aus gelblichem, tiefer unten blauem Ton.', 'Man gräbt den Schlot aus. Regen und Flüsse tragen die Steine auch weit ins Land.', 'Nach der Stadt Kimberley in Südafrika heißt dieses Gestein Kimberlit.'),
  sternglut: d('Sternerz aus der Tiefe', 'Eine heiße Stelle im Erdmantel trug es mit der Schmelze herauf. Woher es dort unten kommt, weiß niemand.', 'Nachts glimmen die Steine schwach blau.', 'Es sitzt in erkalteter Lava und ist härter als jeder Meißel aus Bronze.', 'Auf der Erde gibt es das nicht.'),
  sternfall: d('Sternerz vom Himmel', 'Die Hirten erzählen, es sei als Feuerkugel gefallen. Auf den höchsten Gipfeln blieb es im Eis liegen.', 'Dunkle, blau schimmernde Brocken liegen auf hellem Schnee.', 'Man sammelt es im kurzen Sommer auf, bevor der Pass wieder zuschneit.', 'Ähnlich findet man Meteoriten im Eis der Antarktis.'),
} satisfies Record<string, Deposit>;
export type DepositId = keyof typeof DEPOSITS;

export function depositOf(S: Sphere, w: World, N: Nature, c: number): DepositId | null {
  const L = N.land, K = w.f.cause[c], rock = L.rock[c], tall = w.f.height[c] - w.sea, arc = K === Cause.Vulkanbogen || K === Cause.Inselbogen, ring = S.nb.subarray(S.off[c], S.off[c + 1]);
  const fire = L.volcano[c] > 0 || ring.some((m) => L.volcano[m] > 0);
  switch (L.ore[c]) {
    case Ore.Eisen: return K === Cause.Kern && rock !== Rock.Locker ? 'baender' : K === Cause.Kollision || arc || fire ? 'spat' : tall < 300 && N.climate.rain[c] > 500 && N.climate.zone[c] >= Zone.Feucht ? 'rasen' : 'sediment';
    case Ore.Kupfer: return arc && w.f.crust[c] ? 'porphyr' : fire || arc || !w.f.crust[c] ? 'schwarz' : K === Cause.Kollision ? 'schwarz' : 'schiefer';
    case Ore.Silber: return !fire && !arc && rock === Rock.Kalk ? 'blei' : 'ader';
    case Ore.Gold: return arc || fire ? 'goldvulkan' : N.rivers.flow[c] >= RIVER || rock === Rock.Locker ? 'seife' : 'goldquarz';
    case Ore.Kohle: return L.biome[c] === Biome.Sumpf || rock === Rock.Locker ? 'braunkohle' : 'steinkohle';
    case Ore.Salz: return N.rivers.lake[c] === 3 || ring.some((m) => N.rivers.lake[m] === 3) ? 'pfanne' : 'steinsalz';
    case Ore.Edelsteine: return K === Cause.Kern ? 'diamant' : 'kristall';
    case Ore.Sternerz: return K === Cause.Hotspot || tall < 3000 ? 'sternglut' : 'sternfall';
    default: return null;
  }
}
