# Weltenbau

Browser-basiertes Fantasy-Weltenbau-Werkzeug, inspiriert von Azgaars Fantasy Map Generator.
Bedienbar mit Apple Pencil, Touch und Maus (iPad und Desktop).

## Funktionen

- 2D-Karte und 3D-Globus
- 2.5D-Reliefansicht mit Kamerasteuerung
- Plattentektonik, hydraulische Erosion, Wind- und Regensimulation
- Kontinentaldrift mit Superkontinent (Pangäa), Rifts, Subduktion und Kollisionsgebirgen
- Info-Karten für Gebiete, Orte, Flüsse, Straßen und Seen


## Starten

Die Datei `index.html` direkt im Browser öffnen. Die Ordner `css/` und `js/` sowie `drift.js` müssen daneben liegen.
Es gibt keine Abhängigkeiten außer Google Fonts.

## Dateien

Kein Build, keine ES-Module: `index.html` bindet normale Skripte nacheinander ein. Sie teilen sich den globalen Gültigkeitsbereich, deshalb ist die **Reihenfolge wichtig**.

- `index.html`: HTML-Gerüst, lädt Stil und Skripte
- `css/style.css`: gesamtes Aussehen
- `js/01-grundlagen.js`: Konstanten, Hilfsfunktionen, Daten, Namen
- `js/02-karte.js`: Klima, Rasterkarte, Undo/Redo
- `js/03-generator.js`: Weltgenerator (Tektonik, Erosion, Klima, Flüsse, Reiche)
- `js/04-ansichten.js`: Projektion, WebGL-Globus, 2,5D-Relief
- `js/05-zeichnen.js`: Vektor-Ebenen, Haupt-Renderschleife
- `js/06-eingabe.js`: Pinsel, Stift, Finger, Maus
- `js/07-objekte.js`: Dialoge, Seen, Landmassen, Bearbeitungsmodus
- `js/08-infokarten.js`: Info-Karten, Lexikon, KI-Schreibhilfe
- `js/09-oberflaeche.js`: Bedienoberfläche, Schnellleiste, Kontextmenü
- `js/10-tektonik-raster.js`: Tektonik-Editor, Zellauswahl
- `js/11-speichern-start.js`: Statuszeile, Speichern/Laden/Export, Verdrahtung, Start
- `drift.js`: Kontinentaldrift (lädt zuletzt)

## Lizenz

Noch nicht festgelegt.
