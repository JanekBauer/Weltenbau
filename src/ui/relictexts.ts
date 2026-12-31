/** Wie ein berühmter Schatz aussieht und was man sich über ihn erzählt. Alles folgt fest aus Name und Herkunft, gespeichert wird nichts. */
import { BUCH, HEILIG, KRONE, STEIN, WAFFE, lost } from '../core/history/relics';
import type { Age, Relic, Story } from '../core/history/types';
import { hashStr, mulberry32 } from '../core/random';

const l = (s: string) => s.split('; ');
/** Der Schaft, die Klinge: je Rasse passend zu ihrer Waffe */
const ARMS: Record<string, string[]> = {
  Schwert: l('Die Klinge ist aus vielen Lagen Stahl geschmiedet, das Muster darin sieht aus wie fließendes Wasser; Die Klinge ist breit und dunkel, und in der Rinne steht der Name des Schmieds; Die Klinge ist schlank und biegt sich weit, ohne zu brechen'),
  Bogen: l('Der Bogen ist aus einem einzigen Stück Eibe geschnitten, außen weiches, innen hartes Holz; Der Bogen ist aus Holz, Horn und Sehnen verleimt und kürzer, als man denkt; Der Bogen ist so hoch wie sein Schütze, und in das Holz sind Blätter geritzt'),
  Hammer: l('Der Kopf ist aus einem Stück geschmiedet, und auf jeder Seite steht eine andere Rune; Der Kopf läuft hinten in einen Dorn aus, mit dem man Rüstungen durchschlägt; Der Kopf ist aus dunklem Eisen, das angeblich vom Himmel fiel'),
  Axt: l('Das Blatt ist schwer und so oft geschliffen, dass es schmal geworden ist; Das Blatt trägt für jeden besiegten Gegner eine Kerbe; Das Blatt ist aus altem Eisen, nur die Schneide ist aus gutem Stahl'),
  Dolch: l('Die Klinge ist kaum länger als eine Hand und noch immer scharf; Die Klinge passt in einen Stiefel, und niemand sieht sie kommen; Die Klinge ist schwarz geätzt, damit sie im Dunkeln nicht blinkt'),
  Speer: l('Die Spitze ist aus schwarzem Vulkanglas, schärfer als jeder Stahl, aber spröde; Die Spitze hat Widerhaken und ist mit Zeichen des Wassers bedeckt; Die Spitze sitzt auf einem Schaft aus rotem Holz, der sich nie verzogen hat'),
};
const GRIP = l('Am Griff glänzt eine Stelle, an der ihn viele Hände gehalten haben; Der Griff ist mit Silberdraht umwickelt; Der Griff ist aus Horn und mehrmals ersetzt worden; Am Griff hängt ein Band, dessen Farbe niemand mehr erkennt');
const CROWN = l('Acht Goldplatten sind mit Scharnieren zu einem Ring verbunden; Ein breiter Reif trägt zwölf Zacken, und keine gleicht der anderen; Dünne Goldblätter liegen übereinander wie echtes Laub; Der Reif ist schlicht, nur vorn sitzt ein einzelner großer Stein');
const CROWN2 = l('Die Steine sind rund geschliffen und so gefasst, dass Licht von hinten durchscheint; Sie ist so schwer, dass man sie nur an Festtagen trägt; Innen steht ein Satz, den nur liest, wer sie trägt; Zwei Perlen fehlen, und jeder erzählt eine andere Geschichte dazu');
const BOOK = l('Die Seiten sind aus Pergament, und für das ganze Buch brauchte man die Häute einer Herde; Der Einband ist aus Holz, mit Leder bezogen und mit Schließen aus Messing; Es ist klein genug für eine Tasche und bis an den Rand beschrieben; Die Anfangsbuchstaben sind mit Blattgold und blauer Farbe gemalt');
const BOOK2 = l('Am Rand stehen Notizen von mindestens fünf Lesern; Eine Seite wurde herausgeschnitten; Auf der letzten Seite bittet der Schreiber um Nachsicht für seine kalten Finger; Es gibt Abschriften, aber keine stimmt ganz mit dem Original überein');
const GEM = l('Er ist tiefblau, und im Kerzenlicht scheint er grün; Er ist blutrot und so groß wie ein Taubenei; Er ist klar, doch in der Mitte liegt ein feiner Schleier; Er ist violett und im Sonnenlicht fast schwarz; Er ist honigfarben, und ein heller Strich wandert mit dem Licht darüber');
const GEM2 = l('Er wurde nie geschliffen, weil sich niemand traute; Er wurde einmal gespalten, die andere Hälfte ist verschollen; Drei Meister haben ihn geschliffen, jeder ein Stück weiter; Er sitzt in einer Fassung, die älter wirkt als er selbst');
const HOLY = l('Es liegt in einem Kästchen aus Silber mit einem Fenster aus Bergkristall; Es ist unscheinbar, und Pilger sind oft enttäuscht, bevor sie still werden; Es wird nur an einem Tag im Jahr gezeigt; Es ist in kostbaren Stoff gehüllt, den jede Generation erneuert');
const HOLY2 = l('Mehrere Orte behaupten, ein Stück davon zu haben; Wer es berührt, spricht danach drei Tage kein Wort; Der Boden davor ist von Knien glatt geschliffen; Ein Priester schläft jede Nacht daneben');
const LORE: string[][] = [
  l('Man sagt, wer damit lügt, verliert den nächsten Kampf; Man sagt, es bringe dem Träger Sieg und seinen Kindern Streit; Man sagt, vor einer Schlacht werde es kalt'),
  l('Man sagt, wer sie zu Unrecht trägt, schläft nie wieder gut; Man sagt, solange sie im Land bleibt, gehe das Reich nicht unter; Man sagt, sie passe nur denen, die sie nicht haben wollten'),
  l('Man sagt, wer es ganz liest, bereut eine Sache weniger; Man sagt, die Schlüsse darin seien falsch, aber die Fragen richtig; Man sagt, es habe mehr Kriege verhindert als mancher König'),
  l('Man sagt, er bringe Glück, solange man ihn nicht verkauft; Man sagt, er sei schon einmal für eine ganze Stadt getauscht worden; Man sagt, jeder Besitzer habe ihn zweimal gesehen: beim Bekommen und beim Verlieren'),
  l('Man sagt, in seiner Nähe werde nicht gelogen; Man sagt, es habe eine Seuche aufgehalten; Man sagt, wer davor bete, finde Verlorenes wieder'),
];
export function relicLook(x: Relic): string {
  const r = mulberry32(hashStr(`${x.kind}/${x.made}/${x.born}/${x.id}`)), pick = (a: string[]) => a[Math.floor(r() * a.length)];
  const [a, b] = x.kind === WAFFE ? [ARMS[x.arm ?? 'Schwert'] ?? ARMS.Schwert, GRIP] : x.kind === KRONE ? [CROWN, CROWN2] : x.kind === BUCH ? [BOOK, BOOK2] : x.kind === STEIN ? [GEM, GEM2] : [HOLY, HOLY2];
  return `${pick(a)}. ${pick(b)}. ${pick(LORE[x.kind] ?? LORE[4])}.`;
}
/** Was der Schatz in der Simulation bewirkt */
export function relicDoes(A: Age, x: Relic): string {
  if (lost(x)) return 'Solange er verschollen ist, bewirkt er nichts. Schatzsucher finden manches erst nach Jahrzehnten wieder.';
  return `${A.cities[x.city].name} ist stolz darauf und deshalb etwas ruhiger.${x.kind === HEILIG ? ' Pilger kommen von weit her und lassen Geld in der Stadt.' : ''}${x.due ? ` ${A.realms[x.due[0]].name} will den Schatz zurück und könnte dafür Krieg führen.` : ' Fällt die Stadt, nimmt der Sieger ihn meist mit.'}`;
}
/** Städte, in denen der Schatz nacheinander lag, mit dem Jahr, seit dem er dort zu sehen war */
export function relicTrail({ frames, log }: Pick<Story, 'frames' | 'log'>, A: Age, id: number): { city: number; year: number }[] {
  const out: { city: number; year: number }[] = [], first = A.relics?.[id];
  if (!first) return out;
  out.push({ city: first.born, year: first.made });
  for (const f of [...frames.filter((f) => f.year < A.year), A]) { const x = f.relics?.[id]; if (x && x.made === first.made && !lost(x) && x.city !== out[out.length - 1].city) {
    // Die Stände liegen weit auseinander, das genaue Jahr steht in der Chronik
    const last = out[out.length - 1].year, told = log.filter((e) => e.year >= last && e.year <= f.year && e.text.includes(`{s:${id}}`) && e.text.includes(`{c:${x.city}}`))[0];
    out.push({ city: x.city, year: told?.year ?? f.year });
  } }
  return out;
}
