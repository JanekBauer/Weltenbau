/** Kräfte der Simulation. Neue Regeln brauchen eine, damit Tests sie einzeln laufen lassen können. Die Kürzel stehen in Weltdateien. */
export type Power = 'platten' | 'wetter' | 'leute' | 'staedte' | 'wirtschaft' | 'herrscher' | 'familien' | 'intrigen' | 'helden' | 'provinzen' | 'politik' | 'kriege' | 'glaube' | 'sprachen' | 'schatten' | 'unglueck';

export const POWERS: { id: Power; earth: boolean }[] = [
  /** Platten lenken sich selbst */ { id: 'platten', earth: true },
  /** Wind und Wasser formen das Land */ { id: 'wetter', earth: true },
  /** Menschen vermehren sich und wandern */ { id: 'leute', earth: false },
  /** Städte entstehen und verfallen */ { id: 'staedte', earth: false },
  /** Steuern, Heere und Reichtum */ { id: 'wirtschaft', earth: false },
  /** Herrscher sterben und werden ersetzt */ { id: 'herrscher', earth: false },
  /** Familien wachsen */ { id: 'familien', earth: false },
  /** Höfe spinnen Intrigen */ { id: 'intrigen', earth: false },
  /** Große Leute treten auf */ { id: 'helden', earth: false },
  /** Reiche ordnen ihre Provinzen */ { id: 'provinzen', earth: false },
  /** Reiche handeln selbst */ { id: 'politik', earth: false },
  /** Erklärte Kriege werden ausgefochten */ { id: 'kriege', earth: false },
  /** Glaube und Wissen breiten sich aus */ { id: 'glaube', earth: false },
  /** Völker spalten sich auf */ { id: 'sprachen', earth: false },
  /** Piraten und Spione */ { id: 'schatten', earth: false },
  /** Seuchen, Dürren, Vulkane und kalte Zeiten */ { id: 'unglueck', earth: false },
];
/** Handbetrieb: Nur die Zeit wartet auf den Knopf, alle Kräfte wirken. */
export const everything = (): Power[] => POWERS.map((p) => p.id);
/** Handbetrieb aus einer Datei. Ältere Dateien nennen nur einen Teil der Kräfte, seit dem Ende der Häkchen gelten immer alle. */
export const readPowers = (x: unknown): Power[] | undefined => (Array.isArray(x) ? everything() : undefined);

/** Ohne Liste läuft alles, mit Liste nur, was darin steht. */
export type Runs = (p: Power) => boolean;
export const runs = (self?: readonly Power[]): Runs => (p) => !self || self.includes(p);
