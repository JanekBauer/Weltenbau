/** Höhenkarte und Kartendaten für andere Programme sichern. */
import { placesOf } from './places';
import type { Session } from '../app/session';
import { download, fileName } from '../app/storage';
import { chronicleTable, geoData, greyPng, heightRange, heightRow, natureTable, realmTable, townTable, warTable } from '../core/export';
import { dialog } from './dialogs';
import { h, nf } from './dom';
import { plain } from './storytext';

export function exportDialog(s: Session, story: boolean, tell: (e: unknown) => void) {
  const A = story ? s.age : undefined, w = s.world, R = heightRange(w), sea = Math.round((-R.lo / (R.hi - R.lo)) * 1000) / 10;
  let open = true, busy = false;
  const info = h('p', { class: 'hint', 'aria-live': 'polite' }), size = h('select', { id: 'hk-breite' }, ...[2048, 4096, 8192].map((v) => h('option', { value: v }, `${nf.format(v)} mal ${nf.format(v / 2)} Bildpunkte`)));
  size.value = '4096';
  const buttons: HTMLButtonElement[] = [];
  /** Führt eine Sicherung nach der anderen aus und sagt, was gerade geschieht. */
  const act = (text: string, job: () => Promise<string>) => {
    const b = h('button', { type: 'button', class: 'toggle', onclick: async () => {
      if (busy) return;
      busy = true; for (const x of buttons) x.disabled = true;
      info.textContent = 'Wird berechnet …'; await new Promise((ok) => setTimeout(ok, 30));
      try { const done = await job(); if (open) info.textContent = done; } catch (e) { info.textContent = ''; if (open) tell(e); }
      busy = false; for (const x of buttons) x.disabled = false;
    } }, text);
    buttons.push(b); return b;
  };
  const heights = async () => {
    const W = +size.value, H = W / 2, raw = new Uint8Array(H * (W * 2 + 1)), row = new Uint16Array(W);
    let last = performance.now();
    for (let y = 0; y < H; y++) {
      heightRow(s.sphere, w, R, y, W, row);
      const at = y * (W * 2 + 1) + 1;
      for (let x = 0; x < W; x++) { raw[at + x * 2] = row[x] >> 8; raw[at + x * 2 + 1] = row[x] & 255; }
      if (performance.now() - last > 60) { info.textContent = `Höhenkarte: ${Math.round((y / H) * 100)} %`; await new Promise((ok) => setTimeout(ok)); last = performance.now(); if (!open) return ''; }
    }
    const png = await greyPng(raw, W, H, R);
    if (!open) return '';
    await download(fileName(`${w.name} Höhen`, '.png'), png);
    return `Gesichert: ${nf.format(W)} mal ${nf.format(H)} Bildpunkte, 16 Bit.`;
  };
  /** Unity liest keine PNG-Dateien als Gelände, sondern rohe Zahlen auf einem Quadrat mit einer Zweierpotenz und eins dazu */
  const rawHeights = async () => {
    const W = 4097, out = new Uint16Array(W * W), row = new Uint16Array(W);
    let last = performance.now();
    for (let y = 0; y < W; y++) {
      heightRow(s.sphere, w, R, y, W, row, W); out.set(row, y * W);
      if (performance.now() - last > 60) { info.textContent = `Höhenkarte: ${Math.round((y / W) * 100)} %`; await new Promise((ok) => setTimeout(ok)); last = performance.now(); if (!open) return ''; }
    }
    await download(fileName(`${w.name} Höhen`, '.raw'), new Blob([out], { type: 'application/octet-stream' }));
    return `Gesichert: ${nf.format(W)} mal ${nf.format(W)} Werte, 16 Bit, Byte Order „Windows“.`;
  };
  const guide = (...list: [string, string][]) => h('details', {}, h('summary', {}, 'So geht es im anderen Programm'), h('dl', { class: 'keys' }, ...list.flatMap(([a, b]) => [h('dt', {}, a), h('dd', {}, b)])));
  const L = placesOf(s), log = A ? s.story!.log.filter((e) => e.year <= A.year) : [];
  const text = (name: string, end: string, type: string, make: () => string) => async () => { const b = new Blob([make()], { type }); await download(fileName(`${w.name} ${name}`, end), b); return `Gesichert: ${name}, ${b.size > 1e6 ? `${nf.format(Math.round(b.size / 1e5) / 10)} MB` : `${nf.format(Math.max(1, Math.round(b.size / 1000)))} KB`}.`; };
  const d = dialog('Für andere Programme', h('div', { class: 'poster' },
    h('h3', {}, 'Höhenkarte'),
    h('p', {}, `Ein graues Bild der ganzen Welt, je heller, desto höher. Damit baust du die Welt in Blender, Unreal oder Unity nach. Schwarz sind ${nf.format(R.lo)} m, Weiß ${nf.format(R.hi)} m, der Meeresspiegel liegt bei ${nf.format(sea)} % Helligkeit.`),
    h('div', { class: 'field' }, h('label', { for: 'hk-breite' }, 'Größe'), size), act('Höhenkarte sichern', heights), act('Für Unity sichern (RAW)', rawHeights),
    guide(['Blender', 'Lege das Bild als Textur auf eine fein unterteilte Kugel oder Fläche und gib es, Farbraum „Non-Color“, dem Modifikator „Displace“. Die Karte passt ohne Rand um eine Kugel.'],
      ['Unreal', `Im Landscape Mode unter „Import from File“ das PNG wählen. Es hat 16 Bit, so wie Unreal es braucht. Für Höhen in echten Metern gehört in „Scale Z“ der Wert ${nf.format(Math.round((R.hi - R.lo) * 0.1953125 * 10) / 10)}, meist sieht weniger besser aus.`],
      ['Unity', 'Nimm die RAW-Datei. Beim Terrain das Zahnrad öffnen, dann „Import Raw“ mit Tiefe „Bit 16“ und 4097 mal 4097. Stell die Breite doppelt so groß ein wie die Länge, denn die Datei ist auf ein Quadrat gestaucht.']),
    h('h3', {}, 'Kartendaten'),
    h('p', {}, `Land${s.nature ? ', Flüsse' : ''}${A ? ', Reiche, Provinzen, Städte, Handelswege und Schlachten' : ''} und deine Notizen als GeoJSON, zum Beispiel für QGIS.${A ? '' : ' Reiche und Städte kommen dazu, wenn du die Völker zeigst.'}`),
    act('Kartendaten sichern', text('Kartendaten', window.claude ? '.json' : '.geojson', 'application/geo+json', () => JSON.stringify(geoData(s.sphere, w, A, s.nature ?? undefined, L ?? undefined, A && ((t) => plain(A, t)))))),
    guide(['QGIS', 'Zieh die Datei auf die Karte. Unter „Symbolisierung“ färbst du mit „Kategorisiert“ nach dem Feld „art“ oder „name“. Das Feld „farbe“ enthält die Farben der Reiche.'], ['Webseite', 'Leaflet, MapLibre und D3 lesen die Datei direkt.']),
    (A || L) && h('h3', {}, 'Tabellen'), (A || L) && h('p', {}, `Für Excel, Numbers oder Google Tabellen${A ? ', Stand des gezeigten Jahres' : ''}.`),
    (A || L) && h('div', { class: 'groups' }, L && act('Natur sichern', text('Natur', '.csv', 'text/csv', () => natureTable(s.sphere, L))), ...(A ? [ act('Städte sichern', text('Städte', '.csv', 'text/csv', () => townTable(s.sphere, A))), act('Reiche sichern', text('Reiche', '.csv', 'text/csv', () => realmTable(A))), act('Kriege sichern', text('Kriege', '.csv', 'text/csv', () => warTable(A, (t) => plain(A, t)))), act('Chronik sichern', text('Chronik', '.csv', 'text/csv', () => chronicleTable(log, (t) => plain(A, t))))] : [])),
    info));
  d.addEventListener('close', () => { open = false; });
}
