# Regeln für die Arbeit

Stand: 02.01.2027. Hier steht, wie Claude im Chat, im Projekt und im Repo arbeitet. Gilt eine neue Regel von Janek, ersetzt sie die alte und wird hier nachgetragen.

Technische Regeln zum Code stehen in [aufbau.md](aufbau.md), die Branch-Regel in [CLAUDE.md](../CLAUDE.md). Was gebaut werden soll, steht in [plan.md](plan.md).

## Im Chat

- Deutsch und einfache Worte.
- Ist eine Aufgabe für das laufende Modell zu schwer, sagt Claude das und schlägt ein stärkeres vor. Reicht ein günstigeres, schlägt Claude das vor.
- Die Aufteilung bleibt: Im Projekt-Chat wird geplant und berichtet, gearbeitet wird in Threads.
- „Pause“ heißt: fertig machen, was Janek nennt, und nichts Neues anfangen, bis Janek wieder startet.
- Ideen, die Janek nur zum Merken nennt, werden nicht gebaut.
- Alte Listen mit offenen Punkten werden gegen den Code geprüft, bevor Claude sie weitergibt.

## Im Projekt

- Je Paket ein neuer Thread mit 2 bis 3 verwandten Themen, möglichst ein Pull Request.
- Sparsam mit Tokens: nur nötige Notizen lesen, unterwegs nur betroffene Tests, am Ende einmal alle, wenige Bilder.
- Modell nach Aufgabe: Sonnet für Texte und kleine Fehler, Opus für Grafik, Simulation und schwierige Fehler.
- Läuft eine Schleife, geht sie ohne Rückfrage je Paket weiter, bis Janek sie stoppt.
- Kein Rat aus mehreren Prüf-Bots (Council, Arbiter), vorerst.

## Vorrang, zurzeit

- Nur der Tab „Welt“. An den Völkern wird vorerst nicht gearbeitet. (Ersetzt „Völker nicht vernachlässigen“ vom 31.12.)
- Handy-Themen ruhen.
- Einzelne Personen bleiben außen vor.
- Der Herrscher-Modus ist abgeschaltet, nicht gelöscht. Neue Einstiege hängen an `ROLEPLAY` in `src/core/features.ts`.

## Im Repo

- Branches heißen `art/bereich-was-passiert`, siehe [CLAUDE.md](../CLAUDE.md). Gemergte Branches löscht GitHub selbst.
- Je Thema ein Branch und ein Pull Request von `main` aus.
- Claude darf eigene Pull Requests selbst mergen, wenn die Prüfung grün ist.
- Nach jeder Änderung prüfen, dass die alten Funktionen noch gehen.
- Das Repo ist öffentlich: keine Nutzerdaten und nichts Privates hinein.
- Fremden Code nur mit passender Lizenz. Azgaar (MIT) geht. Nicht als Quelle: Watabou (GPL), map-generator von khalidibnwalid (keine Lizenz), Erosionsfilter von Rune Skovbo Johansen (MPL). Texte selbst schreiben, Quellen nur für Fakten.
- Weltdateien bleiben lesbar (Einzelheiten in [aufbau.md](aufbau.md)).

## Janeks Regeln für das Tool

Welt:

- Die Welt folgt den Regeln einer echten Welt. Alles lässt sich auch von Hand ändern.
- Der Landanteil liegt höchstens 5 Punkte neben der Einstellung, auch nach Milliarden Jahren.
- Kontinente sind erdähnlich und nicht zerstückelt. Standard ist ein Urkontinent, der zerbricht.
- Flüsse fließen nie bergauf, enden nicht im Nichts, machen keine Kringel. Hervorhebung genau auf dem Fluss.
- Jede Stadt und jedes Dorf braucht einen triftigen Grund für ihren Ort. Schiffe legen nur ab, wo eine Stadt am Meer liegt. Wo oft abgelegt wird, entsteht ein Hafen.
- „Von Hand“ heißt nur, dass Janek die Zeit selbst steuert. Platten, Wind und Wasser laufen dabei mit. Keine Häkchen dafür.

Bild:

- Berge, Vulkane und Naturwunder behalten beim Zoomen ihre Größe im echten Maßstab (15-fach überhöht).
- Naturzeichen sind Teil des Geländes, keine aufgesetzten Comic-Bilder.
- Berge sind erkennbar und nicht zerklüftet. Wälder sehen nach dichtem Wald aus, ohne Gebirge zu verdecken.
- Das Relief immer auch aus der Ferne und in Bewegung prüfen.
- Ansicht Reiche: ruhiger Untergrund, kräftige Farben, deutliche Provinzgrenzen.

Bedienung:

- Ein Bereich zeigt beim Öffnen nur. Bearbeiten wird extra eingeschaltet.
- Legende schmal links, ohne Scrollen. Ein Tipp auf einen Eintrag hebt ihn auf der Karte hervor.
- Möglichst alles anklickbar, besonders die Natur, auch in selbst gemalten Welten.
- Umrandungen liegen genau auf dem Bild.
- Reiche, Völker und Glauben lassen sich über die Ansichten der Welt legen.
- So bleiben: Trennung von Erde und Geschichte an der Zeitleiste und der Klick auf Reiche und Wappen.
- Keine Offline-App.
