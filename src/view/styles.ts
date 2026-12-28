/** Kartenstile. Die Nummer geht an den Shader (`uStyle`), der Rest an Namen und Zeichen auf der Karte. */
export interface MapStyle { key: string; name: string; ink: string; paper: string; mark: string; /** Farbe des Saums um Namen, ohne Deckkraft */ halo: string; /** Berge und Bäume als gezeichnete Zeichen, siehe `glyphs.ts` */ drawn?: boolean }
export const STYLES: MapStyle[] = [
  { key: 'atlas', name: 'Atlas', ink: '#14303f', paper: '#f7fafa', mark: '#a3195b', halo: '247,250,250' },
  { key: 'pergament', name: 'Altes Pergament', ink: '#3b2412', paper: '#f4e6c3', mark: '#a11d1d', halo: '244,230,195', drawn: true },
  { key: 'tusche', name: 'Tuschezeichnung', ink: '#17191b', paper: '#ffffff', mark: '#b3122d', halo: '255,255,255', drawn: true },
  { key: 'satellit', name: 'Aus dem All', ink: '#0d2230', paper: '#f7fafa', mark: '#c21d66', halo: '247,250,250' },
  { key: 'nacht', name: 'Nachtkarte', ink: '#f0f5f6', paper: '#0f2230', mark: '#ff7db4', halo: '10,24,35' },
];
export const styleIndex = (key: string | null | undefined) => Math.max(0, STYLES.findIndex((s) => s.key === key));
