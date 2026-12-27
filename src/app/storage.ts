/** Merkt sich die offene Welt im Browser und gibt Dateien heraus. Nichts davon verlässt das Gerät. */

const DB = 'weltenbau', STORE = 'welten', KEY = 'offen';

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}
async function use<T>(mode: IDBTransactionMode, job: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, no) => {
      const tx = db.transaction(STORE, mode), r = job(tx.objectStore(STORE));
      tx.oncomplete = () => ok(r.result);
      tx.onerror = tx.onabort = () => no(tx.error);
    });
  } finally { db.close(); }
}

export async function loadSaved(): Promise<Uint8Array | null> {
  try { return (await use('readonly', (s) => s.get(KEY) as IDBRequest<Uint8Array | undefined>)) ?? null; } catch { return null; }
}
/** Legt eine Welt beiseite, die sich nicht öffnen lässt. Sonst würde die nächste sie überschreiben. */
export async function setAside(bytes: Uint8Array): Promise<void> {
  try { await use('readwrite', (s) => s.put(bytes, 'unlesbar')); } catch { /* dann bleibt nur die Meldung */ }
}
/** Gibt false zurück, wenn der Browser nichts speichern darf (privates Fenster, voller Speicher). */
export async function save(bytes: Uint8Array): Promise<boolean> {
  try { await use('readwrite', (s) => s.put(bytes, KEY)); return true; } catch { return false; }
}

export function setting(key: string, value?: string): string | null {
  try {
    if (value !== undefined) localStorage.setItem('weltenbau.' + key, value);
    return localStorage.getItem('weltenbau.' + key);
  } catch { return value ?? null; }
}

interface Downloads { save(f: { filename: string; data: Blob }): Promise<unknown> }
declare global { interface Window { claude?: { use(name: 'downloads'): Promise<Downloads | null> } } }
// In der Vorschau auf claude.ai laufen Downloads über deren Schnittstelle, sonst über einen normalen Link.
const downloads: Promise<Downloads | null> = window.claude?.use('downloads').catch(() => null) ?? Promise.resolve(null);

export async function download(filename: string, data: Blob): Promise<void> {
  if (window.claude) {
    const d = await downloads;
    if (!d) throw new Error('In dieser Ansicht sind Downloads gesperrt. Öffne Weltenbau in einem eigenen Browserfenster.');
    try { await d.save({ filename, data }); } catch (e) {
      if ((e as { code?: string }).code === 'declined') return;
      throw new Error('Das Sichern hat hier nicht geklappt. Öffne Weltenbau in einem Browser am Computer und versuche es noch einmal.');
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(data);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

export const fileName = (name: string, ext: string) => (name.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'Welt') + ext;

/** claude.ai lässt nur bekannte Dateiendungen zu. Dort steckt die Weltdatei in einem JSON-Umschlag, `readWorld` öffnet beides. */
export async function downloadWorld(name: string, bytes: Uint8Array): Promise<void> {
  if (!window.claude) return download(fileName(name, '.welt'), new Blob([bytes as BlobPart], { type: 'application/octet-stream' }));
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return download(fileName(name, '.welt.json'), new Blob([JSON.stringify({ weltenbau: btoa(text) })], { type: 'application/json' }));
}
export async function readWorld(file: Blob): Promise<Uint8Array> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] !== 123 /* { */) return bytes;
  try { return Uint8Array.from(atob(JSON.parse(new TextDecoder().decode(bytes)).weltenbau), (c) => c.charCodeAt(0)); } catch { return new Uint8Array(); }
}
