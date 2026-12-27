import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Normaler Build: Dateien für GitHub Pages (relative Pfade, läuft in jedem Unterordner).
// Modus „einzeldatei“: alles in einer einzigen HTML-Datei, zum Weitergeben und für die Vorschau.
export default defineConfig(({ mode }) =>
  mode === 'einzeldatei'
    ? { base: './', plugins: [viteSingleFile()], build: { outDir: 'dist-einzeldatei' } }
    : { base: './', build: { chunkSizeWarningLimit: 900 } },
);
