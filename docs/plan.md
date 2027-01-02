# Plan: wie es weitergeht

Stand: 02.01.2027, `main` bis PR 197. „Vorschlag“ heißt: Janek hat noch nicht entschieden. Was schon geht, steht in der [README](../README.md), die Regeln in [regeln.md](regeln.md).

## Ziel

Ein eigener Weltenbauer im Browser: Welten nach echten Regeln, alles auch von Hand änderbar, mit Völkern, Reichen und Jahrhunderten an Geschichte, als Datei zum Mitnehmen. Zurzeit zählt der Tab „Welt“, er ist die Grundlage für alles Weitere.

## Als Nächstes, Tab „Welt“ (Vorschlag, in dieser Reihenfolge)

| Nr. | Paket | Was fehlt | Modell |
| --- | --- | --- | --- |
| 1 | Klima mit neuen Regeln | Teheran, Miami und Dallas liegen in der falschen Klimazone. Etwas wenig Wüste und Steppe (26,6 statt 30 %, gemessen vor PR 197). Gebirge wie Himalaya, Anden und Alpen sind zu trocken. Reines Zahlendrehen bringt nichts mehr. | Opus |
| 2 | Gebirge | Zu viel Gebirge in den Tropen, verteilt auf zu viele kleine Gürtel. | Opus |
| 3 | Flüsse, Feinschliff | Mehr scharfe Knicke als früher (gemessen vor PR 197), winzige Zacken an Zusammenflüssen. | Opus |
| 4 | Tiere, Pflanzen, Naturwunder | Texte und Fakten vertiefen, Tiere auch im Relief zeigen. | Sonnet für Texte, Opus fürs Zeichnen |
| 5 | Kleiner Fehler | Einzelne Hochlandseen lassen sich nicht antippen (rund 3 % der Zellen, `unbend` in `strands.ts`). | Opus |

## Wartet auf Janek

- Urteil zu fast allem, was seit dem Neuaufbau gebaut wurde, zuletzt Flüsse, Relief, Gebirge und Anklicken.
- Alte Branches: Seit „Automatically delete head branches“ an ist, räumt GitHub selbst auf. Ältere gemergte `fix/…`, `neu/…` und `umbau/…` liegen noch da und müssen von Hand weg.
- Lizenz für das Repo: noch keine festgelegt.

## Zurückgestellt

- **Völker:** Balance (Zwerge leicht schwach, große Schwankungen, vor Änderungen an 16 bis 24 Welten messen), Lesbarkeit der Ansichten zu Reichen, Völkern, Glauben und Handel.
- **Handy:** Test auf echtem Gerät, Safari und Firefox, Geschwindigkeit messen. Lange Legenden muss man dort schieben.
- **Dynastien und Herrscher-Modus:** abgeschaltet oder ruhend, Janek will später weitermachen. Wunsch bleibt: wie Crusader Kings mit Würfeln und etwas Strategie, klein anfangen und aufsteigen.

## Nur gemerkt, nicht bauen

- Sonnensystem mit mehreren bewohnten Welten, Monde besiedeln, später eine Galaxie.

## Ideen ohne Auftrag

- Gefrorene und trockene Flüsse anders zeichnen.
- Schlachten als Film.

## Kleine Zeichenfehler, Stand 28.12., nicht neu geprüft

- Dunkle Punkte in manchen Seen, bläulicher Schleier an Flüssen, zu dicke Küstenlinie an den Polen, gezeichnete Bäume auf Straßen im Kartenbild.
- Sonnenglanz im Stil „Aus dem All“ etwas grau.
- Pergament und Tusche: Meereis fehlt, Salzpfannen ohne Umriss.

## So läuft ein Paket

1. Gegen den Code prüfen, ob der Punkt noch offen ist.
2. Vorher messen und Bilder machen (Werkzeuge liegen in den Projektdateien unter `messwerkzeuge/`).
3. Bauen, betroffene Tests, am Ende alle.
4. Pull Request, mergen, diesen Plan nachführen.
