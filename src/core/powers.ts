/** Was im Handbetrieb trotzdem von selbst geschehen darf. Die Kürzel stehen in Weltdateien. */
export type Power = 'platten' | 'wetter' | 'leute' | 'staedte' | 'wirtschaft' | 'herrscher' | 'politik' | 'kriege' | 'glaube' | 'sprachen' | 'schatten' | 'unglueck' | 'familien' | 'intrigen' | 'helden' | 'provinzen';

export const POWERS: { id: Power; earth: boolean; name: string; hint: string }[] = [
  { id: 'platten', earth: true, name: 'Platten lenken sich selbst', hint: 'Sie ziehen und bremsen einander, brechen und verwachsen. Sonst behalten sie die Richtung, die du ihnen gibst.' },
  { id: 'wetter', earth: true, name: 'Wind und Wasser formen das Land', hint: 'Gebirge tragen sich ab, Buchten verlanden, neue Vulkane und Binnenmeere entstehen.' },
  { id: 'leute', earth: false, name: 'Menschen vermehren sich und wandern', hint: 'Land und Städte füllen sich, Siedler ziehen in leere Gegenden.' },
  { id: 'staedte', earth: false, name: 'Städte entstehen und verfallen', hint: 'Auch Mauern und Wunderwerke werden von selbst gebaut.' },
  { id: 'wirtschaft', earth: false, name: 'Steuern, Heere und Reichtum', hint: 'Staatsschatz, Heer und Schichten richten sich nach Volk und Handel.' },
  { id: 'herrscher', earth: false, name: 'Herrscher sterben und werden ersetzt', hint: 'Dabei kann sich auch die Regierungsform ändern.' },
  { id: 'familien', earth: false, name: 'Familien wachsen', hint: 'An den Höfen wird geheiratet, geboren und gestorben. Sonst bestimmst du das im Stammbaum.' },
  { id: 'intrigen', earth: false, name: 'Höfe spinnen Intrigen', hint: 'Morde, Umstürze und Skandale geschehen auch ohne dich.' },
  { id: 'helden', earth: false, name: 'Große Leute treten auf', hint: 'Feldherren, Gelehrte und Ungeheuertöter machen sich einen Namen. Berühmte Schätze entstehen, werden geraubt und wiedergefunden.' },
  { id: 'provinzen', earth: false, name: 'Reiche ordnen ihre Provinzen', hint: 'Neue und eroberte Städte kommen zur nächsten Provinz. Sonst teilst du sie auf der Seite der Stadt zu.' },
  { id: 'politik', earth: false, name: 'Reiche handeln selbst', hint: 'Sie schließen Verträge, erklären Kriege, vereinen sich, und unruhige Städte fallen ab.' },
  { id: 'kriege', earth: false, name: 'Erklärte Kriege werden ausgefochten', hint: 'Sonst entscheidest du auf der Seite des Kriegs, wer siegt.' },
  { id: 'glaube', earth: false, name: 'Glaube und Wissen breiten sich aus', hint: 'Neue Lehren und Erfindungen entstehen.' },
  { id: 'sprachen', earth: false, name: 'Völker spalten sich auf', hint: 'Wer lange getrennt lebt, bildet eine eigene Sprache. Kleine Völker gehen in ihren Nachbarn auf.' },
  { id: 'schatten', earth: false, name: 'Piraten und Spione', hint: 'Piraten lauern Handelsschiffen auf, Reiche schicken einander Spione.' },
  { id: 'unglueck', earth: false, name: 'Seuchen, Dürren, Vulkane und kalte Zeiten', hint: 'Sonst geschieht nur, was du mit dem Werkzeug Schicksal auslöst.' },
];
const KNOWN = new Set<string>(POWERS.map((p) => p.id));
/** Liste aus einer Datei: Unbekanntes fällt weg */
export const readPowers = (x: unknown): Power[] | undefined => (Array.isArray(x) ? x.filter((p): p is Power => KNOWN.has(p)) : undefined);

/** Ohne Liste läuft alles von selbst, mit Liste nur, was darin steht. */
export type Runs = (p: Power) => boolean;
export const runs = (self?: readonly Power[]): Runs => (p) => !self || self.includes(p);
