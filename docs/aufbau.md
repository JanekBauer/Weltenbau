# Aufbau

## Grundsätze

- **Eine Wahrheit.** Die Welt ist ein Netz gleich großer Zellen auf einer Kugel. Karte und Globus sind nur Blicke darauf. Zellen sind bei 60.000 Stück rund 92 km breit.
- **Gleicher Startwert, gleiche Welt.** Aller Zufall kommt aus `core/random.ts`. `Math.random` hat im Kern nichts zu suchen.
- **Gespeichertes bleibt lesbar.** Die Zahlen in `Cause` und das Format in `core/pack.ts` stehen in den Dateien der Nutzer. Nur hinten anfügen, bei einem Bruch `VERSION` erhöhen und alte Dateien umwandeln.
- **Nichts verlässt das Gerät.** Es gibt keinen Server und keine Auswertung.

## Ordner

| Ort | Aufgabe |
| --- | --- |
| `src/core` | Rechnet, kennt weder Browser noch Oberfläche und läuft in den Tests |
| `src/core/sphere.ts` | Kugelnetz: Zellmitten, Nachbarn, Dreiecke, Zelle zu einer Richtung |
| `src/core/tectonics.ts` | Ausgangslage und ein Zeitschritt der Plattentektonik (5 Mio. Jahre) |
| `src/core/climate.ts` | Temperatur, Wind, Regen und Klimazonen aus dem Gelände |
| `src/core/nature.ts` | alles, was sich aus dem Gelände ergibt; `nature.worker.ts` rechnet es im Hintergrund |
| `src/core/quakes.ts` | Erdbebengefahr |
| `src/core/coasts.ts` | Küstenart je Zelle, wird nie gespeichert. Für den Shader steckt sie im Regenwert (`+ 16384 × Art`) und landet in der Deckkraft der Plattentextur |
| `src/core/migrations.ts` | Wanderwege von Zugvögeln, Walen, Herden und Lachsen als günstigste Wege über die Zellen, wird nie gespeichert. `stage` sagt, wo die Tiere zu einer Jahreszeit sind, Texte und Zeichen stehen in `src/ui/movetexts.ts` |
| `src/core/wonders.ts` | Naturwunder, höchstens fünf je Art mit Abstand zueinander, wird nie gespeichert. Texte, Farben und Zeichen stehen in `src/ui/wondertexts.ts` in derselben Reihenfolge wie `WonderKind` |
| `src/ui/sagas.ts` | Namen und Sagen zu den Naturwundern. Namen kommen von denen, die zuerst da waren, Sagen von dem Volk, das heute am nächsten lebt. Wird nie gespeichert |
| `src/core/eons.ts` | Zeitalter der Erde aus dem Anteil der größten Landmasse je Stand der Zeitleiste, wird nie gespeichert. Texte in `src/ui/eontexts.ts` |
| `src/core/preview.ts`, `preview.worker.ts` | Vorschau im Fenster „Neue Welt“: rechnet dieselbe Welt mit denselben Zellen in einem eigenen Worker. Eine gröbere Welt liefe nach der Wanderung der Platten ganz anders aus. Zuletzt kommt das Bild noch einmal in dreifacher Feinheit (`paintFine`), damit die Lupe in `ui/preview.ts` etwas zu zeigen hat |
| `src/core/rims.ts` | Punkte und Zeichen an Plattenrändern, die Farbe der Linie rechnet der Shader selbst (`uRim`, `uPlateTurn`) |
| `src/core/storms.ts` | Bahnen und Häufigkeit tropischer Wirbelstürme, an der Erde geeicht (86 im Jahr), ohne Wirkung auf die Welt |
| `src/core/waters.ts` | Farbe des Flusswassers |
| `src/core/strands.ts` | Gezeichneter Lauf der Flüsse als Linie, gemeinsam für Karte, Hervorhebung und Antippen. Enthält `bend` aus dem Shader noch einmal in TypeScript: Wer eines ändert, ändert beide. `level` ist die Höhe des Wassers, sie fällt zur Mündung hin. Der Renderer malt sie in `uBed`, und `ground` im Shader legt das Ufer darauf. Ohne das liefe der Fluss über Kuppen, die nur gezeichnet sind. `inlets` verbinden Seen mit ihrem Abfluss. Nebenflüsse schwenken vor der Mündung flussabwärts ein (`merge`), Windungen liegen quer zum Lauf |
| `src/view/lines.ts` | Tabelle aller Flusslinien mit Raster, daraus rechnet der Shader aus der Nähe den genauen Fluss |
| `src/core/shown.ts` | Welche Zelle und welchen See die Karte an einer Stelle zeigt. Enthält `warp`, `lakeFrag` und die Uferlinie aus dem Shader noch einmal in TypeScript: Wer eines ändert, ändert beide. Was jemand antippt, läuft immer über `Session.cellAt`, nie über `Sphere.locate` |
| `src/core/flow.ts` | Meeresströmungen |
| `src/view/contours.ts` | Abstand der Höhenlinien je nach Zoom, gezeichnet werden sie im Shader (`uContour`), nur in der Ansicht „Höhen“ und nicht im Relief, dort flimmern sie in Bewegung |
| `src/core/moons.ts` | Monde aus dem Samenwort oder aus `World.moons`, Phasen, Spring- und Nippflut |
| `src/core/tides.ts` | Tidenhub je Meereszelle, wird nie gespeichert |
| `src/core/soils.ts` | Bodenarten |
| `src/core/patches.ts` | Glättet Karten aus Arten je Zelle, löst Splitter auf |
| `src/core/life.ts` | Tierreiche und Artenvielfalt |
| `src/core/shapes.ts` | Halbinseln, Buchten, Engen, Ebenen, Inselgruppen |
| `src/core/rocks.ts` | Gestein an der Oberfläche, Karst, Erdbebengefahr |
| `src/core/rivers.ts` | Flüsse und ihre Täler |
| `src/core/places.ts`, `placenames.ts` | Sucht benennbare Orte der Natur und gibt ihnen Namen |
| `src/core/land.ts` | Landschaften, Fruchtbarkeit und Bodenschätze |
| `src/core/history/` | Völker, Städte, Handel, Reiche und Kriege, ein Jahr je Schritt |
| `src/core/edit.ts` | Pinsel |
| `src/core/plates.ts` | Platten von Hand einsetzen, malen und auflösen, dazu die Stelle für Name und Pfeil |
| `src/core/pack.ts` | Zeitleiste und Weltdatei |
| `src/core/sim.worker.ts` | führt die Zeitschritte im Hintergrund aus |
| `src/view` | Kamera und Zeichnen mit WebGL 2 (`gl.ts` ist die eigene kleine Schicht darüber, keine 3D-Bibliothek) |
| `src/app` | offene Welt, Rückgängig, Merken im Browser, Downloads |
| `src/ui` | Eingabe, Leisten, Texte |
| `src/main.ts` | verbindet alles |

## Bedienung

Unter der Zeitleiste zeigen farbige Streifen die Zeitalter (`bands` in `main.ts`), die Farben sind dieselben wie in der Weltübersicht. Während die Geschichte läuft, ruhen sie.

Jeder Glaube (`faithPage` in `faiths.ts`) und jede Ware (`goods.ts`) hat eine eigene Seite. In Texten stehen sie als `{f:2}` und `{g:5}`. Die Zahlen einer Ware rechnet `marketOf` in `core/history/market.ts` aus dem Stand aus, ohne ihn zu ändern. Solange die Seite einer Ware offen ist, zeichnet `goodWays` in `storymap.ts` nur deren Wege, mit Pfeil in Fließrichtung.

Lange Seiten bekommen unter der Überschrift Sprungmarken (`StoryPanel.fill`), lange Listen zeigen erst fünf Zeilen und den Rest zum Aufklappen (`long`). Reine Texte ohne Oberfläche stehen in `storytext.ts`, damit Tests sie prüfen können.

Die linke Leiste besteht aus Bereichen, alle in `ui/areas.ts`. Ein Bereich nennt seine Ansichten der Karte und seine Werkzeuge, `ui/drawer.ts` zeichnet daraus das schmale Feld neben der Leiste.

- Ein Bereich zeigt beim Öffnen nur. Geändert wird erst mit einem eingeschalteten Werkzeug (`st.tool`), und beim Wechsel des Bereichs ist es wieder aus.
- Neues Werkzeug: Eintrag in `TOOLS`, Kürzel in `tools` des Bereichs. Was es an Einstellungen braucht, kommt in `options` in `main.ts` und wird in `layout()` ein- und ausgeblendet. Was ein Bereich immer zeigt, kommt in `drawer.extra`.
- Legenden und Einblendungen hängen an der Ansicht (`st.layer`). So verschwinden sie von selbst, wenn man den Bereich verlässt.
- Die Legende ist eine eigene Karte neben dem Feld (`drawer.legend`), auf schmalen Schirmen steht sie im Feld. `fit` gibt ihr zwei Spalten und engere Zeilen, wenn sie sonst nicht in die Höhe passt.
- Jeder Eintrag einer Legende hebt sich beim Antippen auf der Karte hervor. Er trägt dafür `data-mark="ansicht:nummer"` (viertes Feld von `Row`), und `ui/focus.ts` nennt in `entryOf` zu jeder Zelle dieselbe Nummer. Eine neue Ansicht mit Flächen braucht also einen Fall in `entryOf`, `test/focus.test.ts` wacht darüber. Nummern ab `SIGNS` meinen Zeichen und Linien, die `Overlay` selbst zeichnet und bei Bedarf blass macht. `Renderer.focus` nimmt die Zellen entgegen, der Shader dämpft den Rest und zieht den Rand nach.
- Jedes gezeichnete Zeichen trägt sich beim Zeichnen in `sights` ein (`ui/overlay.ts`). `sightAt` findet es beim Antippen und Überfahren wieder. Neue Zeichen nur dort eintragen, dann sind sie anklickbar.
- Karten übereinander mischt `ui/blend.ts`. `blend` sagt je Ansicht, was die Flächen färbt (`fill`), welches Land darunter liegt (`ground`), wie deckend die Farbe ist (`tint`), wessen Grenzen kräftig verlaufen (`bounds`), was als Streifen darüberliegt (`stripes`) und was die Farberklärung zusätzlich nennt (`extra`). `Mixer` (`ui/mixer.ts`) ist die Bedienung dazu, im Feld neben der Leiste und im Dialog „Karte als Bild“. Über Ansichten der Erde liegen Reiche, Völker, Rassen oder Glauben als Saum oder zarte Fläche. Über Reichen liegen Völker, Rassen oder Glauben als Streifen, und zwar nur dort, wo sie anders sind als bei den Herrschenden (`stripeColors`). Je Zelle gibt es eine Flächenfarbe, eine Gruppe für kräftige Grenzen (`kinOf`) und eine zweite Farbe für Streifen, alle drei nimmt `view.paint`. Eine Zelle mit Gruppe, aber ohne Farbe zeigt nur die Grenze. Ansichten der Erde mit eigener Flächenfarbe (`isTinted`, etwa Gestein) nehmen deshalb nur Grenzen an und stehen nicht unter „Untergrund“. Die Streifen hängen an Länge und Breite, damit sie beim Verschieben am Land bleiben.
- Jede neue Welt beginnt in der Standardansicht (`HOME`: Landschaft oder Reiche), ein Knopf im Feld neben der Leiste führt dorthin zurück (`goHome`).
- Auf dem Globus liegt Norden oben, nur nahe den Polen darf er gedreht stehen (`Camera.polar`). Sonst dreht sich dort beim Zoomen das ganze Bild.
- Neuer Menüpunkt: eine Zeile in der passenden `group` in `main.ts`.
- Die rechte Seitenleiste erscheint nur, wenn sie etwas zu zeigen hat (`settle`). Die Übersicht der Welt gibt es auf Knopfdruck (`st.over`).

Die Hintergrundrechnungen warten über `core/gate.ts` auf die Anzeige. Sonst stauen sich fertige Schritte, und „Anhalten“ wirkt erst, wenn sie abgespielt sind.

## Ausgangslage

Kontinente bestehen aus einigen alten Kernen in einer Reihe, Rauschen verbiegt nur ihre Ränder. Ihre Größen sind verteilt wie auf der Erde: zwei Riesen, einige mittlere, wenige kleine. Jeder liegt anfangs ganz auf seiner eigenen Platte.

Standard ist der Urkontinent: ein offener Bogen um eine große Bucht, wie Pangaea um die Tethys, mit alten Nahtgebirgen. Er reißt in den ersten 150 Mio. Jahren nacheinander auf (`RIFTS`), jeweils am größten Rest und an einer schmalen Stelle. Danach brechen Platten zufällig, und jeder spätere Urkontinent zerfällt über `disperse`: Liegen über 60 % der Kontinentkruste in einem Stück, reißt es im Mittel nach 110 Mio. Jahren an seiner größten Platte auf. Weitere Risse folgen im Abstand von rund 25 Mio. Jahren, und bis 100 Mio. Jahre nach einem Riss treiben alle Stücke von der gemeinsamen Mitte weg. Ohne diesen Zug blieben sie an den Enden der Risse verbunden, und es entstanden umschlossene Meere statt Ozeane. Gemessen an 16 Welten über 1200 Mio. Jahre: 100 Mio. Jahre nach einem Riss sind 88 % der Teile getrennt (vorher 59 %), ein Urkontinent aus über 70 % des Landes besteht 13 % der Zeit (vorher 36 %).

Im Inneren sinken Becken ein und halten 60 bis 140 Mio. Jahre (`sinkBasins`, Ursache `Senke`). Zielwert sind im Schnitt 20 bis 25 Binnenmeere.

Über 1500 bis 3000 m trägt das Wetter gut doppelt so schnell ab wie im Hügelland. So liegen wie auf der Erde nur 1 bis 1,5 % der Kugel über 3000 m.

Grabenbrüche wie in Ostafrika (`tear`, Ursache `Riss`) laufen 900 bis 3800 km durch einen Kontinent. Der Boden sinkt 30 Mio. Jahre lang ein, die Ränder heben sich, daneben brechen einzelne Vulkane aus. In den schmalen, tiefen Stücken stehen Ketten langer Seen (`pools`). Fast immer ist einer davon aktiv.

 Die Vergleichswerte stammen aus echten Küstendaten (Natural Earth) auf demselben Netz: rund 29 % Land, davon etwa 17 % der Zellen an der Küste.

## Ein Zeitschritt

1. Jede Platte dreht sich starr um ihre Achse, die Zellen werden neu verteilt.
2. Wo Platten auseinandergehen, entsteht junger Meeresboden. Er sinkt mit dem Alter ab.
3. Wo sie zusammenstoßen, taucht Meeresboden unter (Graben, Vulkanbogen, Inselbogen; zieht der Graben weiter, sinkt der erloschene Bogen ab) oder Kontinente falten sich auf.
   Gebirge wachsen in Ketten, die neben der Naht herlaufen (`chains`), davor drückt ihr Gewicht das Vorland zu Ebenen ein.
4. Heiße Stellen im Mantel setzen Vulkane auf die darüberziehende Platte.
5. Verwitterung trägt Gebirge ab, Küsten gleichen sich aus. Das Innere der Kontinente schwimmt auf, enge Buchten und abgeschnittene kleine Becken verlanden. Über heißem Mantel wölben sich weite Hochländer.
   Gestein wandert mit seiner Platte (`carryRock`). Das Mitteln zwischen den Zellen wird ausgeglichen, sonst wären alte Bergzüge nach 200 Mio. Jahren glatt: Mitten im Land ist der Höhenunterschied im Umkreis von 100 km wie auf der Erde rund 300 m.
   Land geht bei Zusammenstößen verloren und wächst an ruhigen Küsten nach. Fehlt viel, schwimmen die verdickten Kontinente höher auf, und die Küsten sinken langsamer ein. Liegt mehr Land trocken als eingestellt (`Params.land`), ruht das Verlanden der Buchten, und die Küsten werden abgetragen, Vorsprünge zuerst (`gnaw`). Ohne dieses Gegengewicht wuchsen die Kontinente immer weiter zu, auf feinem Netz stärker als auf grobem: aus 30 % wurden in 2000 Mio. Jahren bis zu 45 %, aus 50 % über 90 %. Jetzt bleibt der Anteil über Milliarden Jahre höchstens 5 Prozentpunkte neben der Einstellung. Gemessen wird über dem Nullpunkt, ein verstellter Meeresspiegel (`World.sea`) kommt also dazu. Wer Land malt oder wegnimmt, ändert damit den eingestellten Anteil (`keepPainted`).
   Vor ruhigen Küsten häuft sich Schutt zu Schelf, Kontinentalhang und Fächer (`marginDepth`), an Gräben und jungen Rissen nicht. Vorbild ist die Höhenverteilung der Erde: 4 % der Oberfläche liegen zwischen 0 und −200 m, 13 % zwischen −200 und −3000 m, 10 % zwischen 500 und 2000 m.
   Neuer Meeresboden (`fillGaps`) wächst in Abschnitten von rund 550 km Breite, auf Kreisen um den Drehpol der beiden Platten. Jeder Abschnitt baut für je 30 Mio. Jahre mal der einen, mal der anderen Seite mehr an. So bekommt der Rücken Stufen. An den Nähten entsteht Boden, der schon 26 Mio. Jahre alt zählt und deshalb tiefer liegt: die Bruchzonen, die quer über den Ozean mitwandern. Reißt ein Kontinent, dehnt sich seine Kruste erst 3 bis 24 Mio. Jahre lang. So lange liegt dort ein Graben mit Seen und einzelnen Meeresbecken, wie in Ostafrika und am Roten Meer. Vorher zog sich sofort ein gleich breiter Meeresarm durch den ganzen Kontinent.
   Alte Gebirge verschwinden nicht ganz: Ihre dicke Kruste hebt nach, was abgetragen wird. Narben früherer Zusammenstöße bleiben deshalb 250 bis 600 Mio. Jahre als Mittelgebirge stehen, wie Ural und Appalachen.
   Einzelne Zellen, die mitten im Hochgebirge weit unter ihren Nachbarn liegen, füllen sich am Ende jedes Schritts mit Schutt (`fillPits`). Meist waren es eingeschlossene Reste von Meeresboden, rund 10 je Welt.
   Steile Ränder trägt das Wetter schneller ab als das Innere eines Hochlands, und über der Schneegrenze hobeln Gletscher (`wear`). Ein Zusammenstoß hebt auf der unteren Platte ein schmales Gebirge und auf der oberen ein breites Hochland. Zusammen mit `plains` verteilen sich die Höhen wie auf der Erde: Mittel rund 650 bis 770 m, 4,5 bis 7,5 % des Landes über 2000 m (Erde ohne Antarktis: 670 m und 6 %).
   Wie hoch ein Gebirge wird, hängt von der Länge seiner Front ab (`frontLength`): Taucht ein Ozean auf Tausenden Kilometern ab, wachsen Anden, kurze Fronten tragen nur Vulkankegel. Tropischer Dauerregen trägt schneller ab. So hat eine Welt 11 bis 14 Gebirgsgürtel statt 20 (Erde 10), der größte fasst 31 bis 37 % des Hochlands (Erde 51 %), und in den Tropen liegen 6 bis 10 % des Landes über 1500 m statt 12 bis 16 % (Erde 4,5 %).
   Ab 400 km vom Meer steigt das Land zu Hügeln und flachen Becken an (`inland`, `hills`), und alte Gebirge bleiben dort höher stehen. Weiter als 1000 km vom Meer liegt die Mitte bei 530 bis 580 m (Erde 580 m). Hohes wächst schneller als sein Rand (`stack`), und trockene Hochländer trägt das Wetter langsam ab. So liegen 1 bis 2,2 % des Landes über 4000 m (Erde 1,7 %).
6. Abtauchender Boden zieht seine Platte schneller, Zusammenstöße bremsen. Lange aneinandergepresste Kontinente verwachsen, große Platten brechen.

Von Hand eingesetzte Platten (`plates.ts`) sind danach Platten wie alle anderen. `Plate.id` ist zugleich der Platz in `World.plates` und steht in einem Byte je Zelle, deshalb wird nie eine Nummer frei und bei 255 ist Schluss. Eine neue Platte bewegt sich zunächst wie ihre Umgebung. Name und Pfeil sitzen an der Stelle aus `plateHearts`: am Schwerpunkt, oder tief im Inneren der Platte, wenn der Schwerpunkt daneben fällt.

Jede Zelle merkt sich, welcher Vorgang sie zuletzt geformt hat (`cause`, `causeT`, `causeBy`). Daraus schreibt `ui/describe.ts` die Antwort auf „Warum ist das hier so?“.

Im Atlas-Stil stehen in der Ansicht Landschaft farbige Zeichen je Landschaft (`glyphVert`, Bogen aus `view/glyphs.ts` mit Mipmaps): Nadelbäume, Laubbäume, Urwald mit Palmen, Akazien, Dünen, Schilf, Grasbüschel. Berge zeigt dort die Schattierung. Abschaltbar mit demselben Haken wie auf den alten Karten.

## Klima

Das Klima folgt ganz aus Gelände, Meeresspiegel und zwei Reglern (`World.climate`). Gespeichert werden nur die Regler, der Rest wird nach jeder Änderung neu gerechnet.

1. Zwei Halbjahre: Die Windgürtel wandern mit der Sonne, über Land weiter als über Meer und am weitesten, wo Meer auf der Seite zum Äquator liegt (`south`, Monsun). Die Gürtel verlaufen leicht gewellt (`sway`).
2. Passat (`pool`): Auf dem langen Weg über den Ozean wird die Luft feucht und steigt leichter auf. Darum sind die Ostküsten der Subtropen grün (Florida, Südchina), und die Wüsten liegen an den Westküsten und reichen von dort auf das Meer hinaus.
3. Hochländer (`highWest`, `highEast`, `highPole`): Sie heizen sich im Sommer auf. Auf ihrer Ost- und Äquatorseite steigt Luft auf (Great Plains, Ganges), westlich davon sinkt sie ab und trocknet (Iran, Sahara, Kalifornien). Im Lee der Westwinde bleibt es trockener. Diese Felder rechnet `trace`: Jede Zelle fragt ihre Nachbarn in einer Richtung und gibt das Ergebnis weiter.
4. Meeresströmungen (`currents`) kühlen in den Subtropen die Westküsten und wärmen die Ostküsten, in hohen Breiten ist es umgekehrt. Über kaltem Wasser regnet es kaum. Hochebenen heizen sich in trockener Luft auf.
5. Der Wind trägt Meereseinfluss und Wasser ins Land. Je länger der Weg, desto härter der Winter und desto trockener die Luft. Steigt sie an einem Gebirge auf, regnet sie ab, dahinter liegt der Regenschatten.
6. Aus Temperatur, Schwankung, Regenmenge und Regenzeit ergeben sich die Klimazonen, vereinfacht nach Köppen.

Geeicht wurde an der ganzen Erde: Mit ihrem echten Relief auf demselben Netz (30000 Zellen) treffen 61 % der Landzellen die Klimazone der Karte von Köppen und Geiger genau und 27 % eine verwandte, vorher waren es 49 und 33 %. Regen ist mit den Messungen von GPCP verglichen. Wüsten bedecken 19 % des Landes, Steppen 11 % (Erde 19 und 13 %). Zu trocken bleiben Paraguay, der Süden Afrikas und Bengalen, zu nass Ostpatagonien.

## Flüsse und Landschaften

Auch sie werden immer neu gerechnet. Gespeichert wird nur, was jemand von Hand gemalt hat (`Fields.biome`, `Fields.ore`, 0 heißt automatisch).

1. Vom Meer aus wird das Land in der Reihenfolge seiner Höhe geflutet. So findet jede Zelle einen Weg zum Wasser, auch aus Senken. Eingeschlossene Wasserflächen unter 0,4 % der Kugel sind Seen (`Rivers.lake`): Fließt mehr hinein, als verdunstet, laufen sie an ihrer niedrigsten Stelle über, sonst sind sie Endseen. Senken in Trockengebieten, die tiefer als 220 m sind, bleiben Salzpfannen, in denen Flüsse versiegen. Dort liegt auch Salz.
2. Regen, der nicht verdunstet, sammelt sich entlang dieser Wege. Ab 220 m³/s gilt ein Lauf als Fluss, und er bleibt es bis zum Meer, See oder zur Salzpfanne, auch wenn er in der Wüste Wasser verliert. Endet er in einer Senke ohne Abfluss, steht dort ein Salzsee. Seen auf Meereshöhe zeichnet die Karte mindestens so tief, wie `lakeBed` sagt, sonst bliebe ein See aus einer einzigen flachen Zelle unsichtbar, und der Fluss endete scheinbar im Nichts.
3. Viel Wasser und Gefälle graben Täler (`Rivers.carve`). Das Tal liegt über der gespeicherten Höhe und verschwindet, wenn der Fluss verschwindet. Große Ströme an flachen, offenen Küsten bilden ein Delta (`deltas`). Arme und vorgeschobene Küste zeichnet nur die Ansicht. Seen oberhalb des Meeresspiegels stehen als Wasserfläche je Landzelle in `Rivers.pool`: in tiefen Senken und dort, wo in der Eiszeit Gletscher lagen. Bei 60.000 Zellen sind es je Welt rund 160 über 500 km² (Erde: rund 250).
4. Aus Klima, Höhe, Hang und Wasser folgt die Landschaft, daraus die Fruchtbarkeit. Sümpfe und Moore entstehen, wo mehr Regen fällt, als verdunstet, und das Land zu flach zum Ablaufen ist. Mit dem Relief der Erde liegen sie in Westsibirien, an der Hudson Bay, in Florida und Amazonien. Hochgebirge beginnt an der Baumgrenze: Die Wachstumszeit muss im Mittel 6,4 °C erreichen (Körner und Paulsen 2004), das ergibt rund 4000 m in den Tropen und 2000 m in den Alpen. Darunter bleiben Berghänge bewaldet. Einzelne Vulkane (`volcanoes.ts`) stehen auf den Gipfeln von Vulkanbögen und über heißen Stellen, mindestens 170 km auseinander. Nach 10 Mio. Jahren ohne Nachschub erlöschen sie, nach 45 sind sie abgetragen. Die Bauart (`coneOf`) folgt aus Ursache und Kruste: Schilde über heißen Stellen, Schichtvulkane über abtauchendem Boden, Calderen auf Kontinenten häufiger. Sie steht nicht in Weltdateien und braucht keine Würfel der Welt, die Texte dazu liegen in `ui/volcanotexts.ts`. Ihre Asche macht den Boden ringsum fruchtbar, und nur aktive brechen in der Geschichte aus. Fischgründe (`fish.ts`) liegen über dem Schelf, vor kalten Küsten mit aufsteigendem Tiefenwasser wie vor Peru und Namibia, in stürmischen Breiten und vor großen Flüssen. Korallenriffe (`nature.reef`) säumen warme Küsten, an denen auch der kälteste Monat über 18,5 °C bleibt. Sie fehlen an kalten Strömungen und in den Schlammfahnen großer Flüsse. Auf versunkenen Hotspot-Vulkanen stehen Atolle. Hafenstädte dort fangen mehr, der Durchschnitt aller Küsten bleibt gleich.
5. (Die Art der Lagerstätte leitet `depositOf` in `ui/oretexts.ts` nachträglich ab, die Zeichen malt `view/oremarks.ts`.) Bodenschätze liegen dort, wo ihre Entstehung passt: Kupfer und Silber an Vulkanen, Eisen in alten Kernen, Kohle im Vorland alter Gebirge, Gold in abgetragenen Gebirgen und an Vulkanen, Edelsteine bei Kollisionen und in den ältesten Kernen, Salz in Trockengebieten und Gräben.

Eichung mit dem Relief der Erde: Der größte Fluss mündet dort, wo der Amazonas liegt, mit 89.000 m³/s (echt: rund 200.000). In erzeugten Welten fließen 1,1 bis 1,8 Mio. m³/s ins Meer (Erde: rund 1,2 Mio.), 9 bis 14 % des Landes entwässern nicht ins Meer (Erde: rund 18 %).

### Namen der Natur

`places.ts` sucht bei jeder neuen Natur alle Orte, die einen Namen verdienen (`findPlaces`). Gespeichert wird davon nichts. Ein Fluss folgt von der Mündung aufwärts immer dem wasserreicheren Arm, der andere Arm ist ein eigener Nebenfluss. Weltmeere hängen meist zusammen, deshalb zählt jede weite, offene Mitte als eigenes Becken, ab 9 Mio. km² als Ozean. Sehr lange Gebirge und Wälder werden geteilt.

`placenames.ts` leitet die Namen aus Startwert, Ort und Sprache des nächsten Volks im frühesten Stand der Geschichte ab. Die Würfel der Geschichte sind nicht beteiligt, neue Orte oder Endungen ändern also keinen Verlauf. Ohne Völker sind die Namen vorläufig (`drafts`), sie kommen aus erdachten Sprachen und weichen, sobald Völker da sind. Selbst vergebene Namen stehen in `World.named` mit Art und Stelle und gelten für den Ort derselben Art, der die Stelle enthält. Die Nummern in `PlaceKind` stehen in Weltdateien: nur hinten anfügen.

`ui/placemap.ts` schreibt die Namen nach den Städten auf die Karte und weicht deren Flächen aus (`StoryMap.taken`). In Landschaft und Höhen stehen alle, in den übrigen Ansichten nur die Meere und Seen. `ui/places.ts` baut die Seiten (`Ref` mit `kind: 'natur'`).

`core/course.ts` gehört zum Antippen. `placeUnder` findet den Ort unter dem Finger: Seen und Flüsse in jeder Ansicht, Flächen nur in Landschaft und Höhen. In der Landschaft geht vor, was man an der Farbe sieht (Wald, Wüste, Sumpf), in den Höhen die Form (Gebirge, Ebene, Insel). Gewählte Flächen hebt der Shader hervor (`chosenArea` in `ui/focus.ts`, `Renderer.focus`), Seen im Hochland bekommen ihr gezeichnetes Ufer, Gipfel, Pässe und Vulkane einen Ring. Trägt ein Stück Land keinen Namen, wird die zusammenhängende Landschaft um die Stelle umrandet. Ein zweiter Tipp in dasselbe Gebiet öffnet die genaue Stelle. `courseOf` liefert den Lauf eines Flusses mit Kilometern ab der Mündung, Breite und Tiefe wachsen mit der Wassermenge hoch 0,5 und 0,39 (Leopold und Maddock 1953). Flüsse unter 350 km stehen in `findPlaces` ganz hinten, damit ältere Namen gleich bleiben. Eigene Notizen zu einem Ort stehen als `text` in `World.named`, der Name darf dann leer sein.

`core/seas.ts` teilt das Wasser in Meere. Barrieren sind Küsten und schmale Rücken, die auf beiden Seiten steil abfallen (`sills`), meist Inselbögen. Vom Ort mit dem größten Abstand zu ihnen wächst jedes Becken, bis zwei sich berühren. Ist das Tor dort breiter als 70 % des kleineren Beckens, sind beide ein Meer. Über 90 Mio. km² gilt eine mildere Schwelle, danach der Äquator. Geeicht am Relief der Erde: Nordatlantik, Südatlantik, Mittelmeer, Karibik, Golf von Mexiko, Beringmeer, Ochotskisches und Japanisches Meer werden eigene Meere. `seaBorders` liefert der Seite eines Meers den Grund jeder Grenze.

`core/basins.ts` teilt das Land in Flussgebiete, `ui/basintexts.ts` färbt sie nach dem Meer, in das sie fließen. Seen im Hochland haben kein eigenes Relief, ihre Tiefe schätzt `lakeOf` aus Fläche (Cael und andere 2017) und Art des Beckens.

`core/peaks.ts` findet Gipfel und Pässe: Das Land taucht von oben nach unten auf, und wo zwei Inseln zusammenwachsen, liegt die Scharte. Ein Gipfel braucht 350 m Schartenhöhe (`RISE`), der höchste Berg eines Gebirges nur 100 m. Benannt wird nur, was in einem Gebirge liegt. Beide stehen in `findPlaces` hinter den kurzen Flüssen, damit ältere Namen gleich bleiben. `ui/peaktexts.ts` schreibt die Seiten und zeichnet die Silhouette.

`ui/groundtexts.ts` beschreibt Wälder, Wüsten, Sümpfe und Meere aus Klima, Gestein und Gewässern, `ui/groundviews.ts` zeichnet sie. Alles sind Schätzungen aus vorhandenen Daten, die Simulation liest sie nicht. Baumzahlen folgen Crowther und andere 2015, Torf Hugelius und andere 2020. Das Salz eines Binnenmeers hängt an Regen, Flüssen und Verdunstung (`waterOf`), auch `depthText` nimmt diesen Wert.

`ui/openland.ts` macht dasselbe für Eis, Grasland, Tundra und Riffe (`PlaceKind` 20 bis 23). Sie stehen wie die Hartlaubwälder ganz am Ende von `findPlaces`, damit ältere Namen gleich bleiben. `isMark` nennt die Arten, die nur ein Zeichen und keine Fläche haben. Die Eisdicke folgt aus der Breite (Nye), der Dauerfrost aus der Mitteltemperatur mit 25 °C je Kilometer Tiefe.

Im Relief gelten eigene Regeln (`#define RELIEF` in `view/shaders.ts`): `ground` setzt über 650 m Grate und Gipfel auf, an steilen Wänden bleibt kein Schnee liegen, und `Camera.exaggeration` überhöht das Land, in jeder Vergrößerung und bis zum Horizont 15-fach. Berge behalten so beim Zoomen ihre Form. Breite Rücken tragen die Höhe, feine Grate gliedern nur die Flanken, sonst wirken Berge zerklüftet. Grate, die feiner sind als das Gitter (`gScale`), fallen weg, sonst flackern Berge in Bewegung. Über 250 m rechnet der Shader die Neigung auch in Bewegung (`uSwift`) genau. Aus Nachbarpunkten abgeleitet zerfallen Berge in Treppen. Flackern deshalb immer mit `view.swift = true` prüfen, ein Bild im Stand zeigt es nicht. Vulkane sind auf Karte, Globus und Relief Teil des Geländes: `view/cones.ts` gibt die 48 nächsten an den Shader, `coneAt` formt Kegel, Rinnen und Krater. Vulkane und Naturwunder haben feste Maße in km (`WIDE` in `cones.ts` und `scapes.ts`), nie in Bildpunkten, und `scapesOf` hält Wunder von Vulkanen fern. Bäume sind höchstens `TREE_KM` hoch. Salzebenen malt der Shader als Salzpfanne: kleine aus `drawLakes`, das Wunder in seiner genannten Fläche aus `saltAt`. `ui/vents.ts` sucht sie heraus, `fume` zeichnet nur Glut und Dampf darüber. Pergament und Tusche behalten ihre Federzeichnung.

Damit die Bewegung flüssig bleibt, wird nichts doppelt gerechnet: `Kit.lift` rechnet die Höhe jeder Gitterecke im Relief einmal und hebt sie auf, Tiefe und Bild holen sie nur ab. `Camera.still` hält Auge und Achsen für die Dauer eines Bilds fest, alles Zeichnen im Takt von `tick` läuft darin. `PlaceMap.measure` merkt sich Buchstabenbreiten, `fume` zeichnet Dampf und Glut aus fertigen Bildern. Neue Zeichen mit Farbverläufen oder vielen Pfaden ebenso einmal vorzeichnen und dann als Bild setzen.

## Geschichte

Eine Geschichte (`Story`) gehört zu genau einem Weltalter. Läuft die Erde weiter, endet sie. `Age` ist der Stand eines Jahres, `Historian.year()` rechnet das nächste:

1. `settle.ts`: Das Landvolk wächst bis zu dem, was Boden, Klima und Technik tragen, und wandert in leere Nachbarzellen. Das Tempo ist auf die Zellgröße umgerechnet: Im Jahr 500 sind mit 8000 wie mit 60000 Zellen rund 40 % des Landes bewohnt, deshalb gilt auch die Balance für jedes Netz. Neue Städte entstehen nur aus einem Grund, siehe „Wo Städte und Häfen entstehen“. Ihr Name passt zum Ort: „-hafen“ gibt es nur am Meer, „-furt“ nur am Fluss (`NEEDS` in `peoples.ts`). Jede Stadt versorgt das Land, das von ihr aus am schnellsten zu erreichen ist, dadurch folgen Grenzen den Gebirgen.
2. `trade.ts`: Jede Stadt erzeugt Waren aus ihrem Umland und verarbeitet sie. Der Preis ergibt sich aus Bedarf und Vorrat. Auf jedem Weg fließt eine Ware, wenn der Preisunterschied Fracht und Zoll übersteigt.
3. `politics.ts`: Steuern, Heer, Herrscher und Schichten. `motives` sammelt mögliche Kriegsgründe aus dem Zustand der Welt. Ein Krieg ohne Grund kann nicht entstehen. `grip` sagt, wie viele Städte ein Hof zusammenhält: mehr mit Technik und einem klugen Herrscher. Darüber wächst die Unruhe, so steigen und zerfallen Großreiche.
4. `history.ts`: Technik, Glauben und Seuchen, dazu die Reihen für die Diagramme alle fünf Jahre.

In Texten der Chronik stehen Verweise wie `{c:12}` statt Namen, damit Umbenennen überall wirkt. Alle Eingriffe von Hand stehen in `edit.ts`. Städte, Reiche und Völker werden nie aus ihren Listen gelöscht, ihre Nummern sind Adressen.

`seasons.ts` bringt die großen Rückschläge. Milde und kalte Zeiten (`Age.weather`) lösen einander alle 60 bis 220 Jahre ab. Sie verändern Ernten je nach Landschaft (`yieldOf`), am stärksten im Norden, im Gebirge und in der Steppe, und damit über den Brotpreis auch Unruhe und Kriege. Seuchen laufen die Handelswege entlang. Etwa jede dritte tötet wie die Pest 40 bis 60 % der Menschen in einer Stadt und kommt danach mehrmals schwächer wieder (`Age.echoes`). Kontrolle in vier Welten: Vom höchsten Stand gehen im schlimmsten Fall 9 bis 14 % der Weltbevölkerung verloren, die Bevölkerungsziele unter „Balance“ gelten weiter.

`ruins.ts` lässt Städte vergehen: Sieger brennen manche nieder (`razed`), anderen fehlt eines Tages die Grundlage (`City.fades`), und sie leeren sich über Jahrzehnte. Ruinen bleiben mit `gone`, `end` und `peak` in der Liste und stehen auf der Karte. Entsteht am selben Ort wieder eine Stadt eines verwandten Volks, heißt sie „Neu-…“.

`distinct.ts` sorgt dafür, dass man nichts verwechselt: Neue Reiche, Völker und Glauben bekommen die Farbe, die sich am deutlichsten von allen lebenden unterscheidet, Nachbarn zählen mehr. Namen, die einem lebenden Reich oder einer nahen Stadt zu ähnlich sind, werden neu gewürfelt. Kontrolle in vier Welten: 0,8 % der Reichspaare haben eine verwechselbare Farbe (vorher 4 %), 0,5 % einen verwechselbaren Namen (vorher 3 %).

Eingriffe wie Vulkan oder Seuche stehen in `core/history/fate.ts`. Sie ändern den Stand über dieselben Größen wie die Simulation (Einwohner, Unruhe, Herrscher), damit die Folgen von selbst weiterlaufen. `travel.ts` sucht Reisewege auf denselben Reisetagen (`Ground.days`), aus denen auch Umland und Handelswege entstehen.

Erfindungen haben eine Seite (`ui/arts.ts`, Verweis `kunst`, in der Chronik `{w:Nummer|Text}`). Solange sie offen ist, färbt die Karte die Völker danach, ob sie die Erfindung kennen. `ui/arttexts.ts` hat für jeden Eintrag in `ARTS` einen Text in derselben Reihenfolge.

Handelswege haben keine eigene Nummer in der Datei, weil die Liste mit jedem Umbau neu entsteht. Verweise nutzen beide Städte (`wayId` in `ui/ways.ts`), der Name folgt der wertvollsten Ladung. Aussehen und Spur eines Schatzes (`ui/relictexts.ts`) werden aus Herkunft, Ständen und Chronik abgeleitet und nicht gespeichert. Texte zu Waren stehen in `ui/goodtexts.ts`, in der Reihenfolge von `GOODS`.

### Wo Städte und Häfen entstehen

`sites.ts` beantwortet für jede Zelle drei Fragen, der Reihe nach:

1. Gibt es Trinkwasser (`hasWater`)? In der Wüste heißt das Fluss oder See. Ohne Wasser entsteht nie eine Stadt, auch nicht über einer Goldader.
2. Was spricht für den Ort (`merits`)? Fluss, Zusammenfluss, Mündung, Naturhafen, See, Erz, guter Boden, Pass und Handelsverkehr, jeder Grund mit einer Stärke. Findet sich keiner, bleibt der Ort leer.
3. Trägt der Grund auch in Wüste, Tundra und Hochgebirge (`isHarsh`)? Dort müssen mehrere Gründe zusammenkommen, und von einem davon muss man leben können (`EARNS`): der einzige See der Wüste mit Eisen daran ja, der See allein nein. Zu solchem Erz ziehen Schürfer (`digYear`), auch wenn weit und breit niemand wohnt.

`findSites` gewichtet das mit den Leuten, die dort leben. Gute Lagen dürfen dichter beieinander liegen als schwache. Die Gründe stehen in `City.why` (Plätze in `WHY`, nur hinten anfügen). Die Ansicht „Lagen für Städte“ zeigt die Bewertung aus dem Gelände schon im Zeitalter der Erde, noch ohne Handelsverkehr.

`harbors.ts` lässt Häfen wachsen. `Ground.haven` ist der Schutz einer Küste: Buchten und Mündungen sind gut, offene Kaps, Steilküsten und eisige Küsten schlecht, Gewässer unter 60.000 km² haben keinen Seehafen. Boote sammeln sich an der geschütztesten Stelle ihrer Küste. Wie viel dort los ist (`Age.landings`), ergibt sich aus Fischern, Fracht aus Städten ohne Hafen und vorbeifahrenden Schiffen. Ab `HAMLET` zeigt die Karte ein Fischerdorf (Anker), ab `BUSY` wird daraus eine Hafenstadt.

`villages.ts` lässt Dörfer nach denselben Regeln entstehen (`Age.villages`): Wasser, genug Landvolk und ein Grund aus `merits`. An Erz und an belebten Landeplätzen reichen wenige Leute. Zwischen Dörfern liegt knapp die Hälfte des üblichen Stadtabstands (`gapOf`), höchstens gibt es zweieinhalbmal so viele wie Städte, damit Weltdateien klein bleiben. Fehlen die Leute oder steigt das Meer, verschwindet das Dorf. Ihre Bewohner gehören zum Landvolk der Zelle, die Zahl auf der Seite ist nur eine Anzeige.

Städte wachsen aus Dörfern: `findSites` prüft nur Dörfer, die seit `RIPE` Jahren bestehen. Die Stadt behält den Namen, `City.hamlet` merkt sich das Alter des Dorfs. Namen von Dörfern kommen aus einem eigenen Zufall aus Ort und Jahr und verschieben die Würfel der Geschichte nicht. Verweise auf ein Dorf (`dorf`) nutzen seine Zelle.

`City.port` heißt „hat einen Hafen“ und nicht „liegt am Meer“, dafür gibt es `Ground.coast`. In guter Lage hat eine Stadt ihn von Anfang an, sonst baut sie ihn, sobald sie groß genug ist (`harborNeeds`). Schiffe, Siedler, Seehandel und Reisen legen nur dort ab. An Land gehen kann man überall, an offener Küste dauert es länger.

Kontrolle in 16 Welten mit 40000 Zellen: Im Jahr 1000 liegen rund 45 % der Städte an der Küste (vorher 25 %) und 85 % an einem Fluss (vorher 68 %). Je Welt entstehen in 1500 Jahren rund 40 Hafenstädte aus Landeplätzen. Der Abstand zur nächsten Stadt streut um 42 % statt 29 %, sie liegen also nicht mehr wie in einem Raster. Städte je Startvolk: 0,86 bis 1,16. Je 100 Jahre gibt es rund 20 Kriege, die Angreifer gewinnen 63 %.

Mit Dörfern (16 Welten, 40000 Zellen, 1500 Jahre): Im Jahr 500 gibt es rund 410 Dörfer und 130 Städte, ab dem Jahr 1000 die Höchstzahl von 650 und 260. Mindestens 96 % der Städte waren vorher ein Dorf. Städte je Startvolk: 0,88 bis 1,13, die Angreifer gewinnen 64 % der Kriege.

Vorbilder: Azgaars Fantasy Map Generator (MIT) bewertet Küsten ebenfalls nach Schutz und Flüsse nach Zusammenflüssen. Übernommen ist nur die Idee.

### Balance

Zielwerte, gemessen an 24 Welten mit 8000 Zellen über je 1500 Jahre. `test/balance.test.ts` prüft die wichtigsten davon in zwei kleineren Läufen. Wer an Kriegen, Waren, Truppen oder Rassen dreht, misst nach.

- Angreifer gewinnen 60 bis 70 % der Kriege, Verteidiger 20 bis 25 %. Ein Krieg dauert im Schnitt drei Jahre, je 100 Jahre gibt es etwa 27. Dafür sorgen drei Regeln in `politics.ts`: Im eigenen Land hilft die Landwehr (`defence`), gegen hoffnungslos Unterlegene zieht kaum jemand (`prize`), und wer mehr als `LOOMING` mal so stark ist wie das Opfer, bekommt es mit dessen Nachbarn zu tun (`counterweight`).
- Keine Rasse hält im Jahr 1000 je Startvolk weniger als 0,6 oder mehr als 1,3 mal so viele Städte wie der Durchschnitt. Kampflust wirkt deshalb schwächer auf Heer und Kriegslust, Handwerk stärker auf das Wissen. Auch nach 1500 Jahren gilt die Spanne noch, und je Startvolk leben von allen Rassen ähnlich viele Leute. Orks haben viele kleine Städte, Elfen wenige große. Gemessen an 16 Welten mit 40000 Zellen: 0,92 bis 1,09 Städte je Startvolk.
- Im Jahr 1000 gehört 20 bis 27 Prozent des fruchtbaren Lands noch niemandem, im Jahr 1500 etwa 10 bis 20 Prozent (vorher 30 bis 36 und 22 bis 28). `findSites` hält dafür gut ein Viertel der Plätze für herrenloses Land frei, und das Umland der Städte wächst mit dem Wissen.
- Getreide kostet meist 0,4 bis 0,9. Über `DEAR` wird Brot knapp, über `HUNGER` hungern die Leute. Das trifft zu jeder Zeit wenige Städte.
- Menschen und Städte folgen der Erde bei gleicher Technik: 200 bis 270 Mio. im Jahr 500, 800 bis 950 Mio. im Jahr 1000 (Zeit der Entdeckungen), 1,2 bis 1,4 Mrd. im Jahr 1500 (Zeit der Maschinen). 7 bis 14 % leben in Städten. Die größte Stadt ist im Jahr 1000 rund 20-mal so groß wie die hundertste (vor den Gründen für Städte 14- bis 18-mal, ganz früher 5- bis 8-mal). Trägt man Rang und Größe logarithmisch auf, ist die Steigung 0,75 bis 0,95. In echten Ländern liegt sie bei 0,8 bis 1,2, vor 1500 darunter. Dafür sorgen zwei Dinge in `cityYear`: Große Städte ziehen Leute aus ihren Nachbarn (`lure`), und Hauptstädte wachsen mit der Zahl der Städte ihres Reichs.
- Alte Reiche erstarren (`rust.ts`): Rund 60 Jahre nach der letzten Erneuerung (`Realm.order`) beginnt das Umland zu murren, und der Hof hält weniger Städte zusammen. Ein neues Haus, eine neue Regierungsform oder die Reform eines klugen Herrschers setzt das zurück. Junge Reiche verteidigen sich dafür besser (`dawn`). Vorbild ist die Messung an rund 300 echten Staaten, deren Risiko zwei Jahrhunderte lang steigt und dann gleich bleibt. Kontrolle: Große Reiche über 200 Jahre gehen mit etwa 0,4 % im Jahr unter (vorher 0,34 %). Orks halten seitdem und seit den neuen Bodenschätzen je Startvolk 1,24-mal so viele Städte wie der Durchschnitt, das ist am oberen Rand. Das gespielte Reich ist ausgenommen.
- Volle Kassen vergrößern das Heer, leere verkleinern es. `treasury.ts` führt die Kassen aller Reiche, die niemand spielt: Feldzüge und ein großer Hof kosten, über drei Jahreseinnahmen Schulden gibt es keinen Kredit mehr, dann folgt der Staatsbankrott. Kontrolle: Die Kassen halten meist 0 bis 7 Jahreseinnahmen, 5 bis 8 % der Reiche haben Schulden, ein Reich geht im Mittel alle 200 Jahre bankrott.
- Zu jeder Truppenart gibt es für denselben Sold eine bessere Mischung (`blend`).

Der Herrscher-Modus wurde mit rund 250 simulierten Leben über je 100 Jahre gemessen. Vom Ritter oder Baron zum Grafen dauert es im Mittel 6 bis 12 Jahre, zum Herzog 13 bis 20. Wer dann das eigene Land vom Hof löst, trägt im Mittel nach 15 bis 40 Jahren eine Krone. Wer sich mit einer einzigen Stadt lossagt, bleibt klein oder verliert alles. Ein Umsturz gelingt im Mittel nach 13 bis 16 Jahren und kann den Kopf kosten. Der Wurf hängt an der Größe des Reichs und am eigenen Rang.

### Reiche aus mehreren Völkern

Eine Eroberung ändert weder das Volk einer Stadt noch das ihres Umlands. So entstehen Reiche mit mehreren Völkern und Rassen von selbst. Städte gleichen sich erst nach 40 Jahren unter derselben Herrschaft langsam an, das Landvolk an der Sprachgrenze ebenso. `makeup.ts` zählt die Anteile (`makeupOf`), `record` trägt sie als `r{Reich}.rasse`, `.volk` und `.glaube` in die Reihen ein, `ui/mixture.ts` zeigt sie. Kontrolle in drei Welten mit 8000 Zellen: Im Jahr 900 stellt in etwa der Hälfte der Reiche ab drei Städten das herrschende Volk weniger als 90 % der Leute.

`envoys.ts` gibt diesen Völkern eine Stimme: Ab einem Zehntel der Bevölkerung (`VOICE`) will ein Volk ein Amt am Hof, höchstens drei Völker zugleich. Ob es eines bekommt, hängt von Klugheit, Charme und Wesen des Herrschers ab. Die Ämter sind die `POSTS` aus `me.ts`. In Städten eines Volks mit Stimme wächst die Unruhe langsamer, ohne Stimme schneller (`voice`). `Realm.envoys` fehlt in älteren Dateien und entsteht beim Weiterrechnen.

## Herrscherhäuser

`persons.ts` sagt, was eine Person und ein Haus sind, wie sie heißen und wer mit wem verwandt ist. `dynasty.ts` lässt daraus Jahr für Jahr etwas geschehen: Geburt, Hochzeit, Tod, Erbfolge, Intrigen, große Leute. `annals.ts` schlägt über Lebende und Tote hinweg nach (Kinder, frühere Herrscher, Mitglieder eines Hauses).

- `Realm.ruler` ist das Amt, die Person dahinter steht in `Age.people`. Name und Werte im Amt sind eine Abschrift: Wer die Person ändert, ruft danach `view` auf (in `edit.ts` macht das `shape`). Für ein Kind zählen die Werte des Regenten.
- Auf jedem Thron eines lebenden Reichs sitzt eine lebende Person. Wer jemanden sterben lässt, ruft danach `mourn` auf, das besetzt alle leeren Throne nach dem Erbrecht des Reichs (`LAWS`, `LINES`).
- Der Stand kennt nur Lebende, das hält ihn klein. `bury` räumt die Toten in `Story.dead`. Weil sie den Stand verlassen, steht der Name im Verweis der Chronik dabei: `{p:12|Alrich II.}`. Häuser bleiben wie Reiche in ihrer Liste, Verweis `{h:4}`.
- Lebenszeiten richten sich nach der Rasse. `slow` streckt alle Abstände, sonst hätten Elfen hundert Kinder.
- Werte liegen zwischen 0 und 1. Gezeigt werden sie als 3 bis 18 (`score`) mit einem Zuschlag von -4 bis +4 (`bonus`). `TRAITS`, `HEROES`, `LAWS` und `STATS` stehen in Weltdateien, neue nur hinten anfügen.
- `ui/portrait.ts` zeichnet Gesichter aus `Person.look`: vier Erbanlagen, von denen Kinder jede von einem Elternteil bekommen.
- Weltdateien aus der Zeit davor bekommen mit `ensure` Personen zu ihren Herrschern.

Kontrolle bei 25 Reichen und 1000 Jahren: rund 950 Herrschaften, im Mittel 17 bis 20 Jahre bei Menschen, 2,5 Kinder je Herrscher, 30 Häuser sterben auf dem Thron aus, 60 bis 90 Mordfälle, etwa 15 Kriege in 1500 Jahren gelten einem Thron. Zahl und Größe der Reiche sind gegenüber der Zeit ohne Familien gleich geblieben.

## Herrscher spielen

Zurzeit abgeschaltet: `ROLEPLAY` in `core/features.ts` steht auf `false`. Dann fehlen alle Einstiege (Menü, Tasten C und M, Übersicht, Seiten von Personen, Bedienung). Der Code bleibt, `test/play.test.ts` und `test/estate.test.ts` prüfen ihn mit eingeschaltetem Modus weiter. Neue Einstiege immer an `ROLEPLAY` hängen.

Hat eine Weltdatei eine Rolle, legt `readPlay` sie beim Öffnen als `Age.idle` still (`rest`), samt Büchern und Lehen. Für die Rechnung gibt es sie dann nicht. Steht `ROLEPLAY` wieder auf `true`, holt `wake` sie beim Öffnen zurück, notfalls mit einem Erben.

`Age.play` fehlt, solange niemand eine Rolle hat, und dann darf sich an der Rechnung nichts ändern. Der Kern liegt in vier Dateien: `me.ts` kennt die Regeln (Zuschläge, Würfe, Preise, Rat, Feldzugspläne), `deeds.ts` die Taten, `cards.ts` die Ereigniskarten, `play.ts` den Ablauf (Beginn, Wahl, Jahreswechsel, Ziele, Erbe).

- Ein Wurf ist W20 plus Zuschläge gegen eine Schwierigkeit, 1 misslingt und 20 gelingt immer. `boni` liefert die Zuschläge einzeln mit Namen, damit die Oberfläche sie zeigen kann. Kein Zuschlag ohne Namen.
- Gewürfelt wird mit den Würfeln des Stands (`Teller`). Rückgängig und dieselbe Wahl ergeben deshalb denselben Wurf. Neu würfeln kostet Glück (`settle`).
- Misslingt ein Wurf und ist Glück da, wartet er in `play.open`, bis entschieden ist. `waiting` sagt, ob etwas offen ist. Solange läuft kein Jahr.
- `scene`, `fits`, `off`, `options` und `plan` werden beim bloßen Ansehen aufgerufen. Sie dürfen weder würfeln noch den Stand ändern, nur `go` und die Folgen einer Wahl dürfen das. Ein Test prüft es.
- Karten und Taten stehen mit ihrem Kürzel (`id`) in Weltdateien. Kürzel nie umbenennen. Zahlen wie Räte und Pläne nur hinten anfügen.
- Jede Karte braucht eine Wahl, die nichts kostet und immer geht, sonst sitzt jemand fest.
- Was Geld kostet oder bringt, geht über `price` und wächst so mit dem Reich. Wohlstand einer Stadt nie wiederholt vervielfachen, sondern im Verhältnis zu ihren Einwohnern erhöhen: Er treibt ihr Wachstum, sonst wächst sie ins Unendliche.
- Stirbt die gespielte Person, sucht `tidy` den Erben. Wer von Hand in Personen eingreift, muss es danach aufrufen (`endStory` in der Sitzung macht das).
- `ui/stage.ts` zeigt Karten und Würfe, `ui/play.ts` die Seite der eigenen Figur, `ui/hero.ts` die Rollenwahl, `ui/dice.ts` den Würfel.

Erwachsen ist in jedem Volk, wer ein gutes Viertel der Lebenszeit hinter sich hat, aber nie unter 18 (`grownAt`). Vorher heiratet niemand.

Kontrolle mit zufälligen und klugen Mitspielern, je 150 Jahre und 24 Lebensläufe: etwa zwei Karten in drei Jahren, zwei Taten im Jahr. Die Ergebnisse gehen weit auseinander, wie es sein soll: Aus einer einzigen Stadt wurden 0 bis 50, und wer überlegt spielt, steht im Schnitt deutlich besser da als wer zufällig wählt.

### Verwalten und aufsteigen

Alles hängt an `Play.books` (`Books` in `me.ts`) und fehlt damit ohne Rolle. `readBooks` prüft, was aus einer Datei kommt. Listen wie `WORKS`, `AREAS`, `TAXES` oder `RANKS` stehen mit ihrem Platz in Weltdateien, neue Einträge also nur hinten anfügen.

- `works.ts` kennt die Gebäude (`City.works`, was es in einer Stadt gibt; `drill` hebt Truppenarten, `drillOf` rechnet das für das ganze Reich zusammen), `acts.ts` die Gesetze (`Realm.acts`), `estate.ts` den Haushalt: `ledger` rechnet Einnahmen und Ausgaben, `office` die Amtskraft, `feelings` und `backing` die Meinung der Stände, `estateYear` ein Jahr. Jede Zahl steht dort als Posten mit Namen, damit die Oberfläche sie erklären kann.
- `fiefs.ts` regelt Lehen. `City.lord` nennt die Person, der eine Stadt gehört, und Ränge ergeben sich nur daraus (`rankOf`). Wechselt eine Stadt friedlich das Reich, nimm `passOn`, dann bleibt der Lehnsmann. Nach einer Eroberung (`handOver`) ist er es nicht mehr. Endet die Rolle, räumt `clearFiefs` alle Lehen ab.
- `fiefdeeds.ts` und `fiefcards.ts` enthalten die Taten und Karten dazu.
- `manage.ts` ist der einzige Weg für die Oberfläche, etwas einzustellen (`manage` mit `set`), und liefert mit `counsel` die Hinweise unter „Worauf es ankommt“.
- Einstellungen verändern keine Würfel: Wer nur die Steuern ändert, bekommt im selben Jahr dieselben Karten.
- Reiche horten über Jahrhunderte. Wer einen Thron besteigt, findet deshalb höchstens vier und mindestens zweieinhalb Jahreseinnahmen vor, der Rest liegt im Kronschatz (`seal`) und kehrt am Ende der Rolle zurück. Fremde Schätze gehen über `plunder`.
- Das Fenster liegt in `ui/desk.ts` und den Dateien `desk…`. Es zeichnet sich nach jeder Änderung neu und findet das bediente Feld über `data-k` wieder, jedes Bedienelement braucht also ein eigenes `data-k`.

Kontrolle mit simulierten Mitspielern steht unter „Balance“.

## Abspaltung der Völker und Ausgangspunkt

`split.ts` prüft alle zehn Jahre, welcher Teil eines Volks lange genug für sich lebt: in einem eigenen Reich, auf einer anderen Landmasse oder weit weg von der größten Stadt. Er wird dann ein eigenes Volk (`Culture.from`, `since`) mit einer Tochtersprache: die meisten Silben bleiben, einige wechseln, dazu kommen Lautverschiebungen aus der Liste `SHIFTS` in `peoples.ts`. `Speech.shift` speichert Plätze in dieser Liste, neue also nur hinten anfügen. Zugleich leben höchstens etwa 40 Völker, damit die Karte lesbar bleibt. Kontrolle: rund 5 Abspaltungen in den ersten 1000 Jahren und 15 in 2000. Gemessen an zwei Welten mit 20000 Zellen.

`kin.ts` leitet daraus den Stammbaum ab und speichert nichts dazu: Wurzeln sind Rassen oder Ursprachen (`Speech.tongue`), darunter hängen die Völker nach `from`. Sprachnamen („Halmarisch“) entstehen aus dem Namen des Volks und folgen ihm bei jeder Umbenennung. `ui/treeview.ts` ist die gemeinsame Fläche zum Schieben und Zoomen, `ui/tree.ts` zeigt darauf Familien, `ui/kin.ts` Völker und Sprachen.

`faith.ts` regelt den Glauben. Jeder hat eine heilige Stadt (`Faith.holy`) und ein wichtigstes Gebot (`rule`, Platz in `RULES`, neue nur hinten anfügen), das Krieg, Wissen, Handel oder Ausbreitung beeinflusst. Große Glauben spalten sich in Reichen, die weit von der heiligen Stadt leben oder mit ihrem Besitzer verfeindet sind. Gehört die heilige Stadt Andersgläubigen, können ihre Gläubigen gemeinsam in den Krieg ziehen. Kontrolle bei 20000 Zellen über 2000 Jahre: 10 bis 17 Spaltungen, 12 bis 18 lebende Glauben, jeder fünfte bis sechste Krieg um den Glauben, 3 bis 9 davon um eine heilige Stadt.

`provinces.ts` fasst zwei bis fünf Städte eines Reichs zu einer Provinz zusammen (Regel `provinzen`). `City.prov` nennt die Provinz, Land gehört über `Age.home` dazu, und das Reich ergibt sich immer aus dem Hauptort (`realmOf`). `tidyProvinces` stellt nach jeder Eroberung sicher, dass das stimmt. Erloschene Provinzen bleiben mit `gone` in der Liste und kehren mit ihrem Hauptort zurück. Namen würfeln für sich, damit Provinzen den Lauf der Geschichte nicht ändern. Nur Aufstände achten auf sie: Unruhige Städte derselben Provinz gehen gemeinsam.

`layout.ts` teilt dafür die Städte jedes Reichs auf: zusammenhängend, ähnlich groß und rund. Alle 20 Jahre prüft `reform`, ob eine neue Aufteilung mindestens doppelt so gut wäre, sonst bleibt alles, damit Grenzen nicht ständig wandern. Neue Provinzen erben Namen und Nummer der alten. Von Hand geformte (`fixed`) und Reiche mit Lehen bleiben unberührt. Kontrolle bei 8000 Zellen in drei Welten: 12 bis 32 % der Provinzen haben nur eine Stadt (vorher 26 bis 33 %), die Flächen in einem Reich streuen um 0,3 bis 0,45 (vorher um 0,5).

Gemalte Provinzen stehen je Zelle in `Age.county` (fehlt, solange niemand malt, `NO_PROV` folgt der Stadt). Wer wissen will, zu welcher Provinz Land gehört, fragt immer `countyOf`. Vor dem ersten Strich hält `freeze` fest, welches Land die berührten Provinzen haben, deshalb wechselt nur, was unter dem Pinsel lag. Gemalt wird nur innerhalb eines Reichs. Eine neue Provinz ohne Stadt bekommt mit `closeProvince` am Ende des Strichs einen Hauptort. In der Datei steht `county` als Läufe im Kopf, ältere Fassungen überlesen das.

In `main.ts` entscheidet `beginProvince` beim Ansetzen, welche Provinz der Strich malt: die angetippte, eine neue oder eine gewählte. `endProvince` schließt ihn ab.

Völker lassen sich einzeln setzen (`settleFolk`, Werkzeug `siedeln`). Wer im Dialog „Ich setze sie selbst“ wählt, beginnt mit `cultures: 0` und `until: 1`, die Zeit steht dann im leeren Jahr 1. „Geschichte beginnen“ läuft danach bis zum gewählten Ausgangspunkt.

Auf der Karte gibt `countyColors` Nachbarprovinzen verschiedene Töne der Reichsfarbe und jedem Reich eine Gruppe (`kin`). Der Shader zeichnet Grenzen zwischen Gruppen breit und dunkel, Grenzen darin schmaler.

`relics.ts` führt berühmte Schätze (`Age.relics`, Arten in `RELICS`, neue nur hinten): Waffen von Ungeheuertötern, Bücher von Gelehrten und Dichtern, Kronen alter Reiche, Edelsteine aus Gruben, Reliquien heiliger Städte. Ein Schatz liegt immer in einer Stadt oder ist verschollen (`lost`, `at`). Eroberer nehmen ihn mit, Diebe tragen ihn zu verfeindeten Reichen, Verbündete schenken ihn weiter. `due` merkt sich, wer ihn zurückwill, das kann ein Kriegsgrund sein. In der Chronik steht `{s:3}`. Höchstens 40 je Welt, gehört im Handbetrieb zu „Große Leute“. Kontrolle nach 1500 Jahren: 28 bis 39 Schätze, 3 bis 11 Kriege um Schätze.

`troops.ts` teilt jedes Heer in Truppenarten auf (`TROOPS`, neue nur hinten). `Realm.army` bleibt die Kopfzahl, `Realm.troops` sind Anteile mit Summe 1. `goalOf` leitet die Aufstellung aus Rasse, Waren, Schatz und Wissen ab, `wish` ist der Wunsch von Hand, `drill` ein Vielfaches durch Gebäude. `edge` sagt, wie viel besser ein Heer für diesen Boden und diesen Gegner aufgestellt ist als ein gewöhnliches. Jede Schlacht merkt sich in `Battle.told`, was man zum Nachspielen braucht; `forget` streicht das nach 150 Jahren bis auf die 40 größten.

`battle.ts` spielt Schlachten nach und verändert dabei nichts. `replay` kennt Ausgang und Verluste und füllt nur den Verlauf, `exchange` rechnet einen Abschnitt mit echten Befehlen (`ORDERS`), `answer` wählt den Befehl des Gegners. `Told.odds` ist das Kräfteverhältnis aus `fight`. Erst `rewrite` in `edit.ts` schreibt ein anderes Ergebnis in die Welt, und nur solange `canRewrite` es erlaubt. Wer ein Reich spielt, darf eine Schlacht des laufenden Jahres genau einmal selbst führen (`Told.led`), dann zählt das Ergebnis. Gezeichnet wird das Feld in `view/field.ts`, Figuren und Landschaft kommen aus `view/tin.ts`, bedient in `ui/battle.ts`.

`shadow.ts` regelt Piraten und Spione (Regel `schatten`). Ein Nest (`Age.nests`, verschwundene bleiben mit `gone` in der Liste) nimmt Seewegen in 900 km Umkreis einen Teil ihres Werts, je nach eigener Flotte und Begleitschutz. Spione gehen zwischen Reichen, die Kontakt haben und sich nicht mögen. Ertappte stehen in `Tie.spy` und sind zwölf Jahre lang ein Kriegsgrund. Kontrolle bei 20000 Zellen über 2000 Jahre: 20 bis 35 Nester, meist 0 bis 3 zugleich, 150 bis 180 Spionagefälle, 5 bis 8 Kriege deswegen.

`lore.ts` enthält den Wissensbaum. `Culture.tech` bleibt der allgemeine Wissensstand von 0 bis 1,1, `Culture.arts` merkt sich dazu einzelne Erfindungen mit Jahr, als Platz in `ARTS` (neue nur hinten anfügen). Was sie bewirken, liefert `gifts(volk)` als Vielfache; `arts` immer ersetzen, nie verändern, weil das Ergebnis gemerkt wird. `Age.magic` sagt, wie viel Magie es gibt. Bei „Selten“ lernen sie nur Völker mit eigenem Sternerz, langem Leben oder Begabung. Kontrolle: Im Jahr 1000 kennen die Völker 12 bis 22 von 25 Erfindungen, etwa zwei Drittel beherrschen Magie. Oberhalb von 0,75 wird jeder Fortschritt mühsamer, sodass ein Volk 1,1 nie ganz erreicht. Leben in den Städten eines Volks weniger als zwei Fünftel so vieler Leute wie zu seiner besten Zeit (`Culture.high`), vergisst es das Schwierigste zuerst, außer ein Handelspartner kennt es noch. Kontrolle über 2000 Jahre: Dampfkraft um 1100 bis 1220, Eisenbahn um 1200 bis 1450, Telegraf um 1450 bis 1860, je Welt null bis drei vergessene Erfindungen.

`Story.origin` ist das feste Jahr, von dem alles weitergeht. Davor läuft die Zeit immer genau bis dorthin, danach beliebig weiter. Beim Ausdünnen der Zeitleiste bleibt dieser Stand erhalten. Mit Handbetrieb läuft die Vorgeschichte trotzdem von selbst.

## Handbetrieb

„Von Hand“ betrifft nur die Zeit: Sie rückt auf Knopfdruck einen Schritt weiter, und dabei geschieht dasselbe wie sonst auch. Häkchen für einzelne Kräfte gibt es auf Janeks Wunsch nicht mehr.

`World.self` fehlt, wenn die Zeit von selbst läuft. Steht dort eine Liste, ist der Handbetrieb an. Sie enthält immer alle Kräfte aus `core/powers.ts` (`everything`), auch wenn eine ältere Datei weniger nennt (`readPowers`). Tektonik und Geschichte fragen jede Kraft über `runs(self)` ab, damit Tests Kräfte einzeln laufen lassen können. Mit allen Kräften muss die Rechnung genau dasselbe ergeben wie ohne `self`. Neue Regeln der Simulation brauchen eine Kraft.

Wie schnell die Zeit vergeht, steht in `Session.speeds` und im Browser, nicht in der Welt. Der Regler in der Zeitleiste (`ui/tempo.ts`, Stufen in `LEVELS`) ändert je nach Zeitalter und Betrieb einen von vier Werten. Bei laufender Zeit heißt ein höherer Wert mehr Jahre je Bild, gerechnet wird immer Jahr für Jahr und bei der Erde in Schritten von 5 Mio. Jahren, der Verlauf bleibt also gleich.

Die Bäume im Relief (`view/woods.ts`) richten sich nach der Landschaft. In Wüste, Steppe, Savanne und Grasland säumen sie die Flüsse, in warmen Wüsten als Palmen, und an Mangrovenküsten (`core/coasts.ts`) stehen niedrige, dichte Bäume am Ufer.

Im Gebirge merkt sich `ground` in `gRidge`, ob ein Bildpunkt auf einem Grat oder im Tal liegt. Danach richten sich Fels, Matten, Bergwald und Gletscherzungen in `screenCode`, alles nur gezeichnet.

Riffe stehen im Deckkraft-Kanal von `lakeCube` (`reefFrag`): bis 0,5 Küstenriff, darüber der Abstand zur Mitte eines Atolls. Sandmeer, Kieswüste, Savanne und Steppe erkennt `screenCode` an der Farbe der Landschaft, deshalb dort die Farben aus `BIOME_COLORS` mitändern.

`core/quakes.ts` leitet die Erdbebengefahr aus Lage und Bewegung der Platten ab, sie ändert nichts an der Welt. Ansichten, die auch das Meer färben, stehen in `isSeaTinted`; `paintEdge` unter null lässt ihre Farben weich verlaufen.

`core/waters.ts` mischt flussabwärts, was der Boden jeder Zelle abgibt: Schlamm, Humus und Gletschermehl. Seen lassen es absetzen. Die Farbe liegt im blauen Kanal von `lakeCube`, gemalt als schmaler Streifen (`dyeFrag`), der größere Fluss zuletzt. Die Breite eines Flusses wird im Bild quer zum Lauf gemessen, sonst schwillt er an, wo die Verbiegung staucht. Nebenflüsse münden in den Bogen des wasserreichsten Zuflusses ein (`drawRivers`).

`core/tides.ts` rechnet den Tidenhub: Im großen, tiefen Ozean entsteht die Flut, von dort läuft sie als Welle ins Flache, staut sich in Buchten auf und verliert durch Reibung Kraft. Die Zahlen sind mit dem echten Relief an 34 Küsten der Erde geeicht (typischer Fehler etwa Faktor 2, die Bucht von Fundy bleibt mit 8 statt 16 m zu niedrig, weil eine Zelle rund 100 km misst). `tidesOf` nimmt das mal mit der Kraft der Monde (`spring` in `core/moons.ts`). Weder Monde noch Gezeiten wirken auf Klima oder Geschichte, nur die Küstenart Watt braucht mindestens 1,1 m Tidenhub. `World.moons` fehlt, solange niemand sie ändert, eine leere Liste heißt: kein Mond. Texte und Farben in `ui/tidetexts.ts`, das Fenster in `ui/moons.ts`, Voll- und Neumond stehen im Kalender.

`core/flow.ts` rechnet Meeresströmungen nach Stommel: Der Wind dreht das Wasser, die Kugelform drängt die Wirbel an ihren Westrand. Jede Landmasse hat ringsum einen gemeinsamen Wert der Stromfunktion, der sich einstellt, sonst könnte kein Strom um einen Kontinent am Pol kreisen. Das Klima benutzt weiter seine eigene, gröbere Näherung (`Climate.current`), damit sich an Wetter und Geschichte nichts ändert. `streams` in `ui/seatexts.ts` legt gleichmäßig verteilte Linien hinein, `Overlay.drawStreams` zeichnet sie.

`core/soils.ts` ordnet jeder Zelle eine Bodenart zu, aus Klima, Pflanzen, Gestein und Wasser. `SOIL_GROUPS` fasst sie für die Legende in sechs Gruppen, die beim Antippen aufklappen. Die Fruchtbarkeit rechnet weiter allein `land.ts`. `ui/climatetexts.ts` hält Texte und Farben der Böden, das Klimadiagramm nach Walter und Lieth (Monate aus Mittel, Schwankung und Sommeranteil), die Vergleichsstädte (`TOWNS`, gerundete Klimawerte), Tageslänge und Naturgefahren.

`core/life.ts` teilt das Land in Tierreiche. Landmassen, die in einer Eiszeit zusammenhingen, bilden eine Einheit. Große werden geteilt, wobei Wege über hohe Berge und Wüsten teurer sind, darum liegen die Grenzen dort. Ferne Inseln bekommen eigene Reiche. Jedes Reich folgt einem Vorbild der Erde (`Model`), `ui/wildtable.ts` nennt dazu je Landschaft Pflanzen und Tiere. `rich` ist die Artenvielfalt aus Wärme, Wasser, Relief und Inselgröße. Alles wird erst gerechnet, wenn eine Ansicht oder Seite danach fragt (`lifeOf` in `ui/wildtexts.ts`), und verändert nichts.

`core/shapes.ts` sucht Formen für `places.ts`. Halbinseln und Buchten sind, was beim Schrumpfen und Wachsen des Landes oder des Meeres um 430 oder 210 km verschwindet und nur an einer Stelle hängt. Hängt es an zwei Stellen, ist es eine Enge, und der breiteste Weg hindurch zeigt ihre schmalste Stelle. `Places.rim` liefert die gestrichelte Grenze eines gewählten Orts, Küsten lässt sie aus. Texte dazu stehen in `ui/shapetexts.ts`.

`core/patches.ts` beruhigt Gesteine und Böden (`calm` glättet Ränder, `absorb` löst Splitter auf), beides in km gerechnet und damit gleich für jedes Netz. Vulkane, Salzseen, Auen, Moore und Eis bleiben schmal.

`core/rocks.ts` leitet das Gestein aus Entstehung, Alter, Höhe und Wasser ab. Es verändert selbst nichts, weder Boden noch Schätze noch Geschichte. Maßstab sind die Anteile der Erde (GLiM, Hartmann und Moosdorf 2012), `test/rocks.test.ts` wacht darüber. `ui/rocktexts.ts` hält Farben, Texte und den Querschnitt (`section`, mit Breiten von 600 bis 12.000 km, Ablesen beim Zeigen und großer Fassung im Fenster): Höhen auf einem Großkreis von West nach Ost, darunter die Kruste, die unter Bergen dicker ist. Ansichten der Erde mit eigener Farbe je Zelle (`isTinted` in `ui/layers.ts`) malt `paintNature` in `ui/storymap.ts`.

`ui/earthtexts.ts` hält die Texte zur Erde. `borders` ordnet jeden Rand einer Platte ein (zusammen, auseinander, vorbei, gemischt, ruhig), gemittelt je Zelle, weil der Rand in Zacken verläuft. `MODELS` sind die Vorbilder im Dialog „Neue Welt“: Sie stellen nur Regler. Klima und Meeresspiegel eines Vorbilds setzt `Session.receive` erst am Ende der Vorgeschichte, damit die Tektonik dieselbe bleibt.

Die Verteilung `'leer'` beginnt als Ozean mit stehenden Platten. Land entsteht dann mit den Pinseln `land` und `meer` in `core/edit.ts`. Ob der Handbetrieb an ist, gehört zur Welt und zur Datei, aber nicht zum Rückgängigmachen.

## Stadtpläne

Wie eine Rasse baut, steht in `townstyle.ts`: Größe der Grundstücke, Gassen, Lücken, Grün, runde Hütten, Stufentempel und die Namen der Viertel. Lage und Art der Viertel sind für alle gleich, damit Änderungen von Hand in alten Dateien am richtigen Ort bleiben. Menschen und eigene Rassen bauen wie bisher.

`cityplan.ts` erzeugt den Plan jedes Mal neu aus dem, was die Welt über die Stadt weiß (`planInput` in `ui/cityview.ts`): Einwohner, Richtung von Küste, Fluss und Straßen, Mauer, Hauptstadt, Wunderwerk. Gespeichert werden nur Änderungen von Hand (`City.plan`). Die Punkte der Viertel hängen allein am Startwert, eine größere Stadt nimmt von innen nach außen mehr davon ein. Deshalb wächst derselbe Plan über die Jahrhunderte. Burg und Tempel meiden den Fluss, und liegt die Stadt an beiden Ufern, führt nahe am Markt eine Brücke hinüber. Die Nummern in `WARDS`, `WAYS` und `THINGS` stehen in Weltdateien.

`ui/mapkey.ts` baut die Farberklärung unter Kartenbildern aus derselben Legende wie links im Bereich, neue Ansichten bekommen sie also von selbst. `ui/whatiftexts.ts` vergleicht zwei Verläufe. Namen von Kriegen enthalten Platzhalter wie `{r:3}`: Beim Ausführen immer durch `plain` schicken.

`ui/charttexts.ts` liest jedes Diagramm in Worten vor und braucht dafür nur die `Table`, neue Themen in `tables.ts` bekommen den Text also von selbst. `almost` in `ui/search.ts` findet Namen mit ein oder zwei Tippfehlern, aber erst wenn es keinen genauen Treffer gibt.

`foresee` in `fate.ts` sagt, was ein Schicksal an einer Stelle anrichten würde, ohne zu würfeln. Reichweiten stehen für beide in `REACH`. `ui/triptexts.ts` liest das Reisetagebuch aus dem gefundenen Weg, `ui/ideas.ts` baut Aufhänger für Notizen aus Städten, Kriegen, Ruinen und Schätzen der Umgebung.

`ui/records.ts` sucht Rekorde aus Chronik, Reihen und gemerkten Ständen. Die Weltseite rechnet sie erst beim Aufklappen. Seuchen fehlen, weil `A.plagues` nur die laufenden kennt. Das Weltbuch nutzt dieselben Texte wie die Seiten (`lifeStory`, `warStory`, `creedOf`, `govText`).

`ui/wartexts.ts` erklärt Kriege. `tide` rechnet den Stand nach jeder Schlacht wie `fight` in `politics.ts` (Sieg im Angriff 1, abgewehrt 0,4), beide müssen zusammenpassen. Wer eine Schlacht gewann, sagt nur `wonBy` in `battle.ts`, weil untergegangene Verbündete aus `sides` verschwinden.

`ui/lifetexts.ts` schreibt Lebensläufe aus dem, was Personen, Kriege und Reihen (`Story.series`) schon wissen. Es kommt nichts Erfundenes dazu, nur der Wahlspruch eines Hauses hängt am Startwert. Texte zum Erbrecht folgen der Reihenfolge von `LAWS`.

`wordbook` (`peoples.ts`) leitet zwölf Wörter ohne Würfel aus den Lauten einer Sprache ab. Weil Tochtersprachen Silben behalten und Laute verschieben, sieht man die Verwandtschaft von selbst. Lehre und Fest eines Glaubens (`ui/faithtexts.ts`) hängen am Ende seines Namens, neue Einträge in `GODS` brauchen dort einen Text. Welche Ansicht die Karte bei offener Seite zeigt, entscheidet `paintedLayer` in `main.ts`.

Das Verhältnis zweier Reiche setzt sich aus den Posten in `tieParts` (`politics.ts`) zusammen. Die Seite eines Reichs nennt dieselben Posten als Gründe. Wer einen neuen Posten braucht, trägt ihn nur dort ein. Texte zu Regierungen und Vergleiche der Fläche stehen in `ui/realmtexts.ts`.

Texte zu Vierteln, Wunderwerken und zur Lage einer Stadt stehen in `ui/citytexts.ts`. `WARD_TEXTS` folgt der Reihenfolge von `WARDS`, `WONDER_TEXTS` den Namen der Wunderwerke in `politics.ts`. `cityStory` liest nur Werte, mit denen auch `cityYear` rechnet, damit die genannten Gründe stimmen.

Verschobene Ecken (`PlanEdit.corners`) heißen nach den drei Vierteln, die sich dort treffen, und gelten deshalb auch, wenn die Stadt wächst. Eine Ecke, die ein Viertel verknoten würde, wird übergangen (`canMove`). Eingebeulte Viertel zerlegt `convex` vor dem Bebauen, denn `cut`, `inset` und `split` brauchen Vielecke ohne Beulen. Gemalte Wege, gesetzte Bauwerke und Abgerissenes kommen erst nach dem Würfeln dazu. Ohne Änderungen von Hand muss jeder Plan genau gleich bleiben.

## Mehrere Verläufe

`Session.story` ist der gezeigte Verlauf, `Session.others` hält bis zu drei weitere zur selben Welt. Gemeinsame Stände vor der Trennung sind dieselben Objekte und stehen auch in der Datei nur einmal. Deshalb gilt überall: Ein Stand in `frames` wird nie verändert, wer eingreift, arbeitet auf einer Kopie. Dateien mit nur einem Verlauf tragen weiter die Version 3.

## Notizen und Wappen

Notizen gehören zur Welt (`World.notes`), nicht zur Geschichte. Sie bleiben beim Zurückspulen stehen, und die Zahl in `kind` ist der Platz in `NOTE_KINDS`: neue Arten nur hinten anfügen. Wappen (`core/history/arms.ts`) entstehen aus Startwert und Nummer des Reichs. In der Datei steht nur, was von Hand geändert wurde, deshalb dürfen `SPLITS` und `CHARGES` ebenfalls nur hinten wachsen.

## Zeichnen

Das Zellnetz wird auf die sechs Seiten eines Würfels gemalt. Danach berechnet jeder Bildpunkt selbst, auf welche Richtung der Kugel er blickt. Dadurch gibt es keine Naht und keine verzerrten Pole. Kleine Hügel und gewundene Küsten zwischen den Zellmitten sind nur gezeichnet und stehen nicht in den Daten.

Küsten bekommen beim Hineinzoomen immer kleinere Buchten (`warp`), je nach Gegend glatt oder zerklüftet, aber nur nahe am Meeresspiegel. Flüsse folgen allein der groben Stufe (`bend`), die feine zerrisse sie. Meereszellen an der Küste tragen Landschaft und Klimazone des Nachbarn an Land, sonst liefe dessen Farbe ins Blaue.

An steilen Hängen verwischt `ground` das Rauschen entlang der Fallrichtung (`findFall`). So entstehen Rinnen und Grate wie von Wasser geschnitten, ohne Abtragung zu rechnen. Die Idee, Erosion nur zu zeichnen, stammt von Rune Skovbo Johansens Erosionsfilter, der Code hier ist eigener.

Flüsse stehen im Würfel als Richtung zur Flussmitte, nicht als Entfernung (`riverFrag`). So bleiben auch dünne Läufe beim Hineinzoomen ganz. Den Lauf liefert `core/strands.ts` schon fertig. Der Shader darf ihn nicht mit `bend` verbiegen: Wo sich die Verbiegung überschlägt, zerfiele er in Ringe und lose Stücke. Schlingen im Flachland sind nur gezeichnet. Aus der Nähe (ab `uScale` 1500, voll ab 2600) gilt dieses Bild nicht mehr: `nearRiver` rechnet den genauen Abstand zur Flusslinie aus der Tabelle in `view/lines.ts`, sonst entstehen Zacken an Mündungen und Kehren. Die Tabelle entsteht erst beim Hineinzoomen. `ease` in `strands.ts` rundet Knicke über 25 Grad aus. Der Bildshader nutzt 15 von 16 Texturen, die jedes Gerät sicher bietet.

Seen über dem Meeresspiegel (`Rivers.pool`) stehen in einem eigenen Würfel als Entfernung zum Ufer (`lakeFrag`). Der Shader behandelt sie danach wie flaches Wasser, deshalb gilt jeder Kartenstil auch für sie.

Das Relief ist dieselbe Karte, Bildpunkt für Bildpunkt auf angehobenem Gelände: `screenCode` liefert beide Fassungen, `RELIEF` trennt sie. Jede Ebene und jeder Stil funktionieren deshalb dort ohne eigenen Code. Das Gitter ist ein Fächer vor dem Auge (`reliefVert`), nah dicht und fern weit, im Bild also überall gleich eng. Zuerst wird nur seine Tiefe gezeichnet, damit verdeckte Hänge nichts kosten. `Camera.toDir` und `toScreen` rechnen dieselbe Ansicht für Klicks und Beschriftungen nach.

In Bewegung zeichnet die Karte einfacher (`swift`: das Schräglicht entsteht aus Nachbarpunkten) und auf langsamen Geräten gröber (`view/pace.ts` misst den Bildabstand). 220 ms nach der letzten Bewegung kommt das genaue Bild. Ändert sich nichts, wird nicht gezeichnet: Wer den Inhalt der Karte ändert, muss `stamp` im Zeichner erhöhen.

Im Stil „Aus dem All“ kommen Sonne, Nachtseite, Lufthülle und Sterne dazu (`sunMix`), alles gerechnet je Bildpunkt. Die Sonne steht fest links über dem Betrachter, damit beim Drehen die Tagseite vorn bleibt. Die Wolken malt `cloudFrag` einmal je Klima auf einen eigenen Würfel (`cloudCube`), danach kosten sie nur zwei Blicke in eine Textur. Sie folgen dem Regen, Tiefs wickeln sie auf. Zu sehen sind sie nur beim Ansehen von Landschaft oder Höhen, nie mit einem Werkzeug oder unter Reichen, und beim Hineinzoomen lösen sie sich auf.

Nachts leuchten die Städte: `lights` malt sie als Lichtpunkte auf einen Würfel, neu nur, wenn sich das Jahr der Geschichte ändert.

Jahreszeiten (`season`, `seasonMix`) sind nur gezeichnet. Aus Jahresmittel und Schwankung folgt je Bildpunkt die Temperatur des Monats, daraus Schnee, Meereis, Herbstlaub und das Grün der Savannen. Ohne gewählte Jahreszeit zeigt die Karte das ganze Jahr wie bisher.

Auf Pergament und in Tusche stehen gezeichnete Berge, Hügel und Bäume (`glyphs.ts` malt die Vorlagen). Jede Nummer gehört zu einem festen Ort auf der Kugel, gleichmäßig verteilt und von Nord nach Süd gezählt, damit Südliches Nördliches verdeckt. `glyphVert` wählt das Zeichen erst auf der Grafikkarte nach Höhe, Rauheit und Landschaft. Beim Hineinzoomen wachsen die Zeichen, bis eine viermal so dichte Verteilung übernimmt. Auf hoher See stehen Wellen, selten ein Schiff oder ein Ungeheuer.

Ab `scale` 2400 stehen im Relief der Ansicht Landschaft auch Tiere (`view/beasts.ts`). `ui/herds.ts` verteilt Herden fest auf die Zellen und nimmt nur Arten, die `wildAt` auch im Text nennt. `LOOKS` gibt einer Art Körperbau, Farbe und Muster, wer dort fehlt, steht nur im Text. Wale und Zugvögel stehen auf ihren Wegen aus `core/migrations.ts`. `herdData` legt je Tier drei Texel in `uBeasts`, `beastFrag` tastet den Körper je Bildpunkt ab wie bei den Bäumen. Um jede Herde lassen die Bäume eine Lichtung (`uGlade`). Die Größen in `SHOWN` richten sich nach den gezeichneten Bäumen, in echter Größe wären Tiere unsichtbar. Jede Herde ist ein `Sight` und lässt sich antippen.

Zu jedem Namen in `ui/wildtable.ts` gehört ein kurzer Text in `beasttexts.ts` oder `planttexts.ts`, `test/life.test.ts` wacht darüber. `wonderlife.ts` erzählt, was an einem Naturwunder lebt und was Reisende erwartet.

Im Relief stehen in der Ansicht Landschaft ab `scale` 1100 farbige Bäume (`woods.ts`), nach demselben Muster aus festen Orten. Jeder ist ein Dreieck, auf dem `woodFrag` einen Körper je Bildpunkt abtastet (`crown`, `stem`), mit Licht- und Schattenseite. Die Ränder glättet die Mehrfachabtastung, Bäume von wenigen Bildpunkten entfallen. Der Fuß wird mit derselben Feinheit berechnet, die das Gitter dort hat, sonst schwebt er. Das Häkchen `zeichen` schaltet beides ab. Städte erscheinen im Relief ab 7 km je Bildpunkt und auf gezeichneten Karten ab 11 als kleine Modelle (`model.ts`), gezeichnet von `StoryMap` auf der Fläche darüber.

`ui/flight.ts` fliegt eine geplante Reise im Relief ab. Während des Flugs gehört die Kamera ihm; Tippen, Schieben, Zoomen und Escape beenden ihn über `land` in `main.ts`, das die vorige Ansicht zurückholt.
- Tageszeit im Relief: `eve` und `dark` in `renderer.ts` (je 0 bis 1) färben Himmel, Dunst, Land und Bäume (`uDusk`), `storymap.ts` setzt nachts Licht in die Stadtmodelle. Knopf bei den Blickwinkeln, nur über Landschaft und Gelände, gleiche Wahl wie beim Globus. Wolken am Himmel rechnet `skyFrag` als flache Schicht. Gezeichnete Stile und die Nachtkarte haben statt Himmel einen Grund in Papierfarbe (`BLANK`).
- Felder: `fields` in `renderer.ts` schaltet im Hauptshader Ackerflure rund um die Städte ein. Wo Städte liegen, steht in `lightCube` (dasselbe Bild wie für die Lichter der Nacht), dort wachsen im Relief auch keine Bäume. Der grüne Kanal hält die Landstraßen frei von Bäumen.
- Bäume und Kartenzeichen: `PLACE` in `shaders.ts` verteilt sie in Reihen gleicher Breite, der Vertexshader rechnet nur Reihen und Spalten im Blick. Wer die Verteilung ändert, muss auch das Fenster in `drawWoods` und `drawGlyphs` anpassen.
- Naturwunder gehören zum Gelände wie die Vulkane (`view/scapes.ts`): `scapeAt` formt je Art die Höhe, `scapeTint` die Farbe, beide in Koordinaten von −1 bis 1 mit y in Laufrichtung. Keine aufgesetzten Bilder, das will Janek nicht. Der Shader kennt höchstens `SCAPES` zugleich, eine neue Art braucht einen Zweig in beiden Funktionen und je einen Wert in `WIDE` und `SCAPE_HIGH`. `ui/scapelist.ts` legt Wasserfall und Schlucht genau auf den gezeichneten Fluss, die Schlucht folgt ihm über `uRiver`. Darüber gezeichnet wird nur der Dampf der Geysire.
- Nur in Pergament und Tusche malt `view/wondermodel.ts` Naturwunder mit der Feder, über `drawVents`. `shade` gibt die Dunkelheit vor, `WONDER_HIGH` die Höhe für Zeichen und Klickfläche.
- Vulkane zeichnet `drawVents` in `overlay.ts` aus `nature.land.volcano`, auch in Tusche und auf Pergament. Ob einer raucht oder nur ruht, würfelt `plume` in `model.ts`.
- Salzpfannen (`rivers.lake` = 3) stehen im grünen Kanal von `lakeCube`, Seen im roten. Packeis rechnet `floes` im Hauptshader. Auf Pergament und in Tusche liegt es als helles Papier mit Rissen (`rift`).
- Handelsschiffe und Heere im Relief kommen aus `fleet` und `fights` in `storymap.ts`, rein zur Zierde.

Den Stadtplan zeichnet `ui/cityview.ts` auf eine 2D-Fläche. Dächer, Schatten und Baumkronen rechnet `view/townart.ts` einmal je Plan aus und legt sie als fertige Pfade ab. Beim Schieben und Zoomen werden sie nur noch gefüllt, je Helligkeit ein Pfad für alle Häuser zusammen.

`view/town3d.ts` zeigt dieselbe Stadt in 3D. Der Plan ohne Häuser liegt als Bild auf dem Boden, darauf steht ein einziges Netz aus Häusern, Mauern und Bäumen. Licht und Farbe stecken schon in den Ecken, Fenster, Ziegel und Mauersteine malt der Shader. `project` und `ground` rechnen zwischen Bildpunkt und Plan um. Weil `toScreen` und `toPlan` der Stadtansicht sie benutzen, funktionieren Auswählen, Malen, Bauen und Abreißen in 3D ohne eigenen Code.

`ui/ornament.ts` schmückt die Karte als Bild mit Gradleiste, Titelschild, Windrose und Maßstab. Schild und Windrose wählen die Ecke mit dem meisten Meer.

`view/styles.ts` nennt die Kartenstile. Die Nummer geht als `uStyle` an den Shader, der Land, Meer, Küste und Flüsse umfärbt. `ui/storymap.ts` nimmt daraus Tinte und Papier für Namen und Zeichen. Der Stil gehört zum Gerät (`setting('stil')`), nicht zur Weltdatei.

`core/template.ts` liest ein eigenes Bild als Vorlage: Farben (Land oder Meer) oder Graustufen (Höhen in Metern). `createWorld` bekommt daraus je Zelle Landanteil und Höhe (`trace`), die Küste läuft dort, wo eine Zelle halb Land ist. Platten und Meeresboden würfelt sie wie sonst dazu, `params.layout` ist dann `vorlage`. Das Bild selbst steht nicht in der Weltdatei.

`core/calendar.ts` gehört als `World.calendar` zur Welt. Die Geschichte rechnet weiter nur in Jahren. `dayOf` verteilt die Ereignisse eines Jahres in ihrer Reihenfolge über die Tage, gespeichert wird davon nichts. Zeitalter zählen zusätzlich, die durchgehende Jahreszahl bleibt überall gleich.

`core/export.ts` rechnet Höhenkarte, GeoJSON und Tabellen. Umrisse entstehen auf einem Gitter aus 1440 mal 720 Punkten. Jede Grenze zwischen zwei Knoten wird nur einmal vereinfacht, darum passen Nachbarn ohne Lücke zusammen. Die Höhenkarte merkt sich in einem Textfeld, welche Höhen Schwarz und Weiß bedeuten, und lässt sich so genau wieder einlesen.

`ui/poster.ts` malt die Karte als großes Bild in Kacheln von 2048 Bildpunkten. Jede Kachel ist dieselbe Kamera mit verschobener Mitte, `Camera.wide` hält dabei die Streckung des ganzen Bildes fest. Mit Spielraster gehen Breite und Höhe in ganzen Feldern auf.

Häufige Meldungen der Chronik haben mehrere Wendungen. `phrase` in `teller.ts` wählt eine aus Jahr und Nummer, ohne zu würfeln, damit sich am Verlauf nichts ändert. Fällt eine Hauptstadt, hängt `checkRealm` die Flucht des Hofs an dieselbe Meldung. Kriege ab sieben Jahren heißen nach ihrer Dauer.

`core/history/epochs.ts` teilt die Geschichte im Nachhinein in benannte Zeitalter (Besiedlung, Sterben, Vormacht eines Reichs, Kriege, Aufruhr, Kälte, Friede, Blüte). Je Abschnitt von zehn Jahren bekommt jede Deutung Punkte aus Zahlenreihen und Chronik, gemessen an dem, was 250 Jahre davor und danach üblich war. Gewählt wird die beste Folge, jeder Wechsel kostet (`COST`). Nichts davon steht in der Datei oder wirkt auf die Simulation. Gemessen: 8 bis 10 Zeitalter in 1500 Jahren, 15 bis 60 ms. Weltübersicht, Tooltip der Jahreszahl und die Kapitel im Weltbuch nutzen sie.

`ui/atlas.ts` zeichnet flache Weltkarten abseits des Bildschirms, mit denselben Zeichnern wie die Hauptansicht. Weltbuch (`ui/book.ts`) und Zeitraffer (`ui/timelapse.ts`) benutzen ihn und müssen ihn mit `dispose` wieder freigeben, denn Browser erlauben nur wenige WebGL-Zeichner zugleich. Das Buch trägt sein eigenes Stilblatt (`book.css`), weil es auch als einzelne Datei lesbar sein muss.

## Diagramme

`ui/tables.ts` liefert je Thema eine Zahlentafel, `ui/chart.ts` zeichnet jede Tafel in jeder passenden Form. Ein neues Thema braucht nur einen Eintrag in `TOPICS`.

## Weltdatei

Gzip über: `WELTBAU1`, Länge des JSON-Kopfs (32 Bit), JSON-Kopf, dann je Zeitstand 12 Byte je Zelle. Dateien der Version 1 haben 10 Byte ohne Landschaft und Bodenschätze. Ab Version 3 steht im Kopf auch die Geschichte, ihre Zellwerte folgen hinter dem Gelände mit 9 Byte je Zelle und Stand.
