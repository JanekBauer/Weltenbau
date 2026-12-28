/** Wie jede Rasse baut: Namen der Viertel, Dichte, Gassen, Grün und die Form der Häuser. Die Lage der Viertel bleibt für alle gleich. */

export interface TownStyle {
  /** Größe der Grundstücke */ lot: number;
  /** Wie krumm und schief */ chaos: number;
  /** Breite der Gassen */ lane: number;
  /** Zusätzlicher Anteil leerer Grundstücke */ gaps: number;
  /** Bäume auf leeren Grundstücken, 0 bis 1 */ green: number;
  /** Anteil runder Hütten in den einfachen Vierteln */ huts: number;
  /** Ein Satz, wie die Städte aussehen */ look: string;
  /** Tempel als Stufenbau */ steps?: boolean;
  /** Namen je Viertel, Schlüssel sind die Namen aus WARDS */
  names: Partial<Record<string, string[]>>;
}
const l = (s: string) => s.split(', ');
export const PLAIN: TownStyle = { lot: 1, chaos: 1, lane: 1, gaps: 0, green: 0, huts: 0, look: 'Ihre Städte wachsen dicht um Markt, Tempel und Burg, mit engen Gassen und roten Dächern.', names: {} };
/** Nach der Nummer der Rasse. Menschen und eigene Rassen bauen schlicht. */
export const STYLES: Record<number, TownStyle> = {
  1: { lot: 1.45, chaos: 0.8, lane: 1.3, gaps: 0.2, green: 0.85, huts: 0, look: 'Ihre Städte sind weit und grün, mit Bäumen zwischen den Häusern.', names: {
    Markt: l('Platz der Stimmen, Blütenmarkt, Mondmarkt, Silbermarkt'), Tempel: l('Sternenhain, Halle des Lichts, Quellhof, Stiller Hain'), Burg: l('Silberwarte'), Kaserne: l('Bogenhof, Wächterhain, Waldläuferhof'), Park: l('Lichtung, Mondgarten, Alter Hain'), Friedhof: l('Hain der Ahnen, Garten der Stille'),
    Adelsviertel: l('Hohe Zweige, Silberhain, Mondterrassen, Sternblick, Fliederhöfe, Quellterrassen, Schwanenteich'), Kaufleute: l('Seidengasse, Perlenhof, Haus der Düfte, Bernsteingang, Edelsteinhof, Tauschhallen, Honiggasse'),
    Handwerker: l('Harfenbauerhof, Bogenbauergasse, Webergarten, Silberschmiede, Glasgärten, Holzschnitzerhain, Lautenviertel, Kräuterhof, Färberteich, Kerzenzieherhof, Buchbinderhof, Runenschreiberhof, Laternenbauergasse'),
    Hafen: l('Schwanenhafen, Weiße Stege, Perlenkai, Nebelhafen, Segelmacherhain, Muschelkai, Silbersteg'), Gerber: l('Walkerteich, Mühlenwehr, Bleichwiesen'), Gelehrte: l('Hallen der Lieder, Sternwarte, Archivhain'),
    Wohnviertel: l('Buchenweg, Birkenhöfe, Efeugasse, Unter den Linden, Farnwinkel, Weidenufer, Mooshof, Lerchenhain, Tautropfen, Drosselweg, Ulmenring, Wildrosen, Glockenblumen, Abendlicht, Quellgasse, Haselhain, Sieben Eichen, Libellengrund, Blätterdach, Morgentau'),
    Armenviertel: l('Schattengrund, Welkes Laub, Dornenweg, Herbstwinkel, Nebelgrund, Rabengehölz, Moorrand, Wurzelgasse'), Vorstadt: l('Waldrand, Jägerlager, Beerengrund, Pilzgrund, Imkerei, Obstwiesen'),
  } },
  2: { lot: 0.9, chaos: 0.3, lane: 0.75, gaps: -0.05, green: 0, huts: 0, look: 'Ihre Städte stehen dicht und gerade, ein Haus Mauer an Mauer mit dem nächsten.', names: {
    Markt: l('Ambossplatz, Erzmarkt, Kettenplatz, Goldmarkt'), Tempel: l('Halle der Ahnen, Schrein des Steins, Ahnenschmiede, Runenhalle'), Burg: l('Königsfels'), Kaserne: l('Axthalle, Schildhof, Wachthalle'), Park: l('Kristallgarten, Pilzgarten, Steingarten'), Friedhof: l('Ahnengrüfte, Grabhallen'),
    Adelsviertel: l('Hohe Hallen, Goldbartviertel, Säulengang, Thaneshöfe, Marmorstufen, Ältestenrat, Kronstollen'), Kaufleute: l('Münze, Waaghaus, Edelsteinbörse, Barrenhof, Schatzgasse, Silberkontor, Zollhalle'),
    Handwerker: l('Große Esse, Hammergasse, Meißelgasse, Glockengießerei, Rüstungsschmiede, Steinmetzhallen, Kettenschmiede, Schmelzhütten, Bergmannszeile, Klingenhof, Zahnradviertel, Edelsteinschleifer, Kohlenmeiler'),
    Hafen: l('Erzkai, Kranviertel, Eisenmole, Lastkai, Ankerschmiede, Hebewerk, Frachthof'), Gerber: l('Schlackenhof, Hammermühle, Pochwerk'), Gelehrte: l('Runenarchiv, Baumeisterhalle, Vermessungsamt'),
    Wohnviertel: l('Untere Hallen, Obere Hallen, Stollenviertel, Fasshof, Brauhausgasse, Tiefe Treppe, Granitzeile, Sippenhöfe, Alter Schacht, Basaltgasse, Kupferdächer, Zwölf Säulen, Bierkeller, Schieferweg, Bartputzergasse, Lange Stiege, Laternenstollen, Steinbrücken, Breite Stufe, Fünf Kamine'),
    Armenviertel: l('Rußwinkel, Abraumhalde, Toter Stollen, Grubenrand, Taube Ader, Staubgasse, Geröllhang, Kalte Esse'), Vorstadt: l('Steinbruch, Fuhrhof, Haldenweg, Ziegenweide, Torwerk, Kalköfen'),
  } },
  3: { lot: 1.1, chaos: 1.6, lane: 1.35, gaps: 0.13, green: 0, huts: 0.65, look: 'Ihre Städte sind wild gewachsen, mit runden Hütten und breiten Lücken.', names: {
    Markt: l('Beutemarkt, Schädelplatz, Viehmarkt, Kampfplatz'), Tempel: l('Knochenaltar, Blutstein, Trommelhügel, Ahnenpfähle'), Burg: l('Häuptlingsfeste'), Kaserne: l('Kampfgrube, Kriegerlager, Wargzwinger'), Park: l('Heiliger Pfahl, Kampfwiese, Opferhain'), Friedhof: l('Knochenfeld, Schädelhügel'),
    Adelsviertel: l('Haus der Häuptlinge, Hauerhof, Trophäenhöfe, Narbenhügel, Wolfsbanner, Große Halle, Kriegsherrenhof'), Kaufleute: l('Plündererhallen, Tauschplatz, Fellhändler, Beutelager, Waffentausch, Salzhändler, Hehlergasse'),
    Handwerker: l('Schwarze Esse, Knochenschnitzer, Klingenplatz, Fellgerber, Trommelbauer, Schlachthof, Rauchzelte, Bogenmacher, Sattelhof, Keulenmacher, Räucherhütten, Schildmaler, Pechsieder'),
    Hafen: l('Raubschiffe, Drachenbootkai, Tranlager, Beutekai, Schwarzer Strand, Fischhaken, Lotsenfelsen'), Gerber: l('Stinkegrund, Häutegrube, Tranküche'), Gelehrte: l('Schamanenzelte, Geisterkreis, Zeichenhöhle'),
    Wohnviertel: l('Wolfsrotte, Eberrotte, Bärenrotte, Krähenrotte, Feuerkreis, Rauchwinkel, Zeltplatz, Große Feuer, Zahngasse, Rotes Lager, Sippenkreis, Breiter Pfad, Dornenzaun, Kesselplatz, Steinkreis, Warglager, Palisadenweg, Ringplatz, Alte Zelte, Langes Haus'),
    Armenviertel: l('Schlammloch, Rattengrube, Abfallgrund, Knochenreste, Goblinwinkel, Fliegenloch, Kaltes Feuer, Morastgasse'), Vorstadt: l('Schweinepferch, Wargweide, Galgenbaum, Jagdlager, Vor dem Pfahl, Viehdiebe'),
  } },
  4: { lot: 1.05, chaos: 1.1, lane: 1.1, gaps: 0.1, green: 0.6, huts: 0.45, look: 'Ihre Städte liegen zwischen Gärten, viele Häuser sind rund.', names: {
    Markt: l('Kuchenmarkt, Käsemarkt, Krautmarkt, Festwiese'), Tempel: l('Erntehaus, Haus der guten Gaben, Glockenhügel, Kornschrein'), Burg: l('Amtshügel'), Kaserne: l('Büttelhof, Schützenwiese, Feuerwache'), Park: l('Festgarten, Rosengarten, Apfelgarten'), Friedhof: l('Stiller Garten, Gedenkwiese'),
    Adelsviertel: l('Sonnenhügel, Bürgermeisterhöhe, Rosenhöhe, Großer Garten, Fässerhof, Dachsbau, Butterblumenhügel'), Kaufleute: l('Gewürzwinkel, Käsebörse, Teehandel, Pfeifenkrautgasse, Honighof, Wollmarkt, Kuchenzeile'),
    Handwerker: l('Bäckergasse, Brauhof, Korbflechter, Käserei, Töpferhügel, Mostkelter, Pfeifenmacher, Konditorgasse, Knopfmacher, Imkerhof, Schusterwinkel, Kerzenhof, Deckenweber'),
    Hafen: l('Entenkai, Fischbratereien, Bootsschuppen, Kleiner Hafen, Aalkai, Stegwiese, Fährhaus'), Gerber: l('Wassermühle, Walkbach, Waschplatz'), Gelehrte: l('Schulhügel, Kochbücherei, Stammbaumhaus'),
    Wohnviertel: l('Kaninchenhügel, Gemütliche Zeile, Runde Türen, Kürbisgasse, Gartenweg, Teekesselgasse, Butterweg, Kleeblatt, Igelwinkel, Hinterm Hügel, Sofaecke, Pflaumenhof, Pusteblume, Zwiebelgasse, Entenbrücke, Breite Bank, Kirschgarten, Himbeerweg, Suppengasse, Langschläferhang'),
    Armenviertel: l('Rübenkeller, Krümelgasse, Leerer Topf, Löcherdach, Maulwurfsgrund, Dünne Suppe, Zugige Ecke, Nasser Hang'), Vorstadt: l('Hopfengarten, Schafweide, Hühnerhof, Obstwiese, Zum Wanderstab, Heuschober'),
  } },
  5: { lot: 1.25, chaos: 0.35, lane: 1.25, gaps: 0.1, green: 0.4, huts: 0.2, steps: true, look: 'Ihre Städte sind gerade angelegt, in der Mitte steht ein Stufentempel.', names: {
    Markt: l('Platz der Sonne, Schuppenmarkt, Federmarkt, Jademarkt'), Tempel: l('Stufentempel, Schlangenschrein, Regenaltar, Haus der Sonne'), Burg: l('Jadepalast'), Kaserne: l('Speerhof, Tempelwache, Echsenreiter'), Park: l('Seerosenteich, Orchideengarten, Sonnensteine'), Friedhof: l('Knochenteich, Haus der Vorfahren'),
    Adelsviertel: l('Goldschuppen, Federhöfe, Sonnenterrassen, Jadestufen, Obsidianhof, Priesterhöhe, Türkishof'), Kaufleute: l('Kakaohandel, Federhändler, Jadegasse, Salzbecken, Obsidianmarkt, Haus der Waagen, Farbenhändler'),
    Handwerker: l('Steinschleifer, Federflechter, Obsidianwerkstatt, Mattenflechter, Giftmischer, Trommelhof, Korbgasse, Ziegelbrenner, Maskenschnitzer, Bootsbauer, Kautschukhof, Goldhämmerer, Färberbecken'),
    Hafen: l('Einbaumkai, Krokodilsteg, Schilfhafen, Lagunenkai, Muschelbank, Pfahlkai, Reusenplatz'), Gerber: l('Schlammbecken, Häutebecken, Laugenteich'), Gelehrte: l('Haus der Sterne, Knotenarchiv, Kalenderhof'),
    Wohnviertel: l('Warme Steine, Schilfviertel, Pfahlhäuser, Brutgärten, Palmenhof, Sumpfgasse, Nesthügel, Lotushof, Langer Schwanz, Farnhütten, Regenbecken, Froschteich, Sonnenbank, Mangrovengasse, Lianenweg, Stufenweg, Dampfende Quelle, Blaue Zunge, Zwei Teiche, Eidechsengasse'),
    Armenviertel: l('Morastwinkel, Blutegelteich, Faules Schilf, Mückengrund, Trübes Becken, Kaltes Wasser, Schlickgasse, Alte Haut'), Vorstadt: l('Reisfelder, Fischteiche, Dschungelrand, Eiersammler, Kanufähre, Tonscherben'),
  } },
};
export const styleOf = (race?: number): TownStyle => (race === undefined ? PLAIN : STYLES[race] ?? PLAIN);
