/** Höhenkarte und Kartendaten für andere Programme sichern. */
import { placesOf } from './places';
import type { Session } from '../app/session';
import { download, fileName } from '../app/storage';
import { geoData, greyPng, heightRange, heightRow, realmTable, townTable } from '../core/export';
import { dialog } from './dialogs';
import { h, nf } from './dom';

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
  const text = (name: string, end: string, type: string, make: () => string) => async () => { const b = new Blob([make()], { type }); await download(fileName(`${w.name} ${name}`, end), b); return `Gesichert: ${name}, ${b.size > 1e6 ? `${nf.format(Math.round(b.size / 1e5) / 10)} MB` : `${nf.format(Math.max(1, Math.round(b.size / 1000)))} KB`}.`; };
  const d = dialog('Für andere Programme', h('div', { class: 'poster' },
    h('h3', {}, 'Höhenkarte'),
    h('p', {}, `Ein graues Bild der ganzen Welt, je heller, desto höher. Damit baust du die Welt in Blender, Unity oder Unreal nach. Schwarz sind ${nf.format(R.lo)} m, Weiß ${nf.format(R.hi)} m, der Meeresspiegel liegt bei ${nf.format(sea)} % Helligkeit.`),
    h('div', { class: 'field' }, h('label', { for: 'hk-breite' }, 'Größe'), size), act('Höhenkarte sichern', heights),
    h('h3', {}, 'Kartendaten'),
    h('p', {}, `Land${s.nature ? ', Flüsse' : ''}${A ? ', Reiche, Provinzen, Städte, Handelswege und Schlachten' : ''} und deine Notizen als GeoJSON, zum Beispiel für QGIS.${A ? '' : ' Reiche und Städte kommen dazu, wenn du die Völker zeigst.'}`),
    act('Kartendaten sichern', text('Kartendaten', window.claude ? '.json' : '.geojson', 'application/geo+json', () => JSON.stringify(geoData(s.sphere, w, A, s.nature ?? undefined, placesOf(s) ?? undefined)))),
    A && h('h3', {}, 'Tabellen'), A && h('p', {}, 'Für Excel, Numbers oder Google Tabellen, Stand des gezeigten Jahres.'),
    A && h('div', { class: 'row' }, act('Städte sichern', text('Städte', '.csv', 'text/csv', () => townTable(s.sphere, A))), act('Reiche sichern', text('Reiche', '.csv', 'text/csv', () => realmTable(A)))),
    info));
  d.addEventListener('close', () => { open = false; });
}
