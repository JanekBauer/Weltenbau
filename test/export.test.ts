import { describe, expect, it } from 'vitest';
import { geoData, greyPng, heightAt, heightRange, heightRow, outlines, readRange, realmTable, table, townTable, type Shape } from '../src/core/export';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { alive } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { readPicture } from '../src/core/template';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'ausfuhr', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }), G = buildGround(S, W, N), A = begin(G, W, defaultStart(S.n)).now, H = new Historian(A, G);
while (A.year < 400) H.year();
W.notes.push({ id: 0, at: [0, 1, 0], title: 'Pol "hier"', text: 'a;b', kind: 0 });

const size = (s: Shape) => s.reduce((sum, p) => sum + p.reduce((a, r) => a + r.slice(1).reduce((t, [x, y], i) => t + r[i][0] * y - x * r[i][1], 0) / 2, 0), 0);
const inside = (s: Shape, x: number, y: number) => s.some((p) => { let odd = false; for (const r of p) for (let i = 1; i < r.length; i++) { const [a, b] = r[i - 1], [c, d] = r[i]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) odd = !odd; } return odd; });

describe('Ausfuhr', () => {
  it('Umrisse decken ihre Fläche, haben Löcher und passen aneinander', () => {
    // Links Gebiet 1 mit einem Loch, darin Gebiet 3, rechts Gebiet 2
    const id = new Int32Array(80 * 40).fill(-1);
    for (let y = 5; y < 35; y++) for (let x = 5; x < 75; x++) id[y * 80 + x] = x < 40 ? 1 : 2;
    for (let y = 12; y < 24; y++) for (let x = 12; x < 24; x++) id[y * 80 + x] = 3;
    const o = outlines(id, 80, 40), k = (360 / 80) * (180 / 40);
    expect(size(o.get(1)!)).toBeCloseTo((35 * 30 - 144) * k); expect(size(o.get(2)!)).toBeCloseTo(35 * 30 * k); expect(size(o.get(3)!)).toBeCloseTo(144 * k);
    expect(o.get(1)![0]).toHaveLength(2); expect(o.get(3)![0]).toHaveLength(1);
    const all = new Int32Array(80 * 40).fill(7); expect(size(outlines(all, 80, 40).get(7)!)).toBeCloseTo(360 * 180);
  });
  it('Kartendaten: jedes Stück gültig, Städte liegen in ihrem Reich, nichts springt über die Karte', () => {
    const g = JSON.parse(JSON.stringify(geoData(S, W, A, N))) as ReturnType<typeof geoData>, of = (art: string) => g.features.filter((f) => f.properties.art === art);
    for (const art of ['Land', 'Fluss', 'Reich', 'Provinz', 'Stadt', 'Handelsweg', 'Notiz']) expect(of(art).length, art).toBeGreaterThan(0);
    expect(of('Reich').length).toBeGreaterThan(A.realms.filter((r) => alive(r)).length * 0.8);
    let hit = 0; const towns = of('Stadt');
    for (const t of towns) { const [x, y] = t.geometry.coordinates as [number, number], r = of('Reich').find((f) => f.properties.name === t.properties.reich); if (r && inside(r.geometry.coordinates as Shape, x, y)) hit++; }
    expect(hit / towns.length).toBeGreaterThan(0.85);
    const land = size(of('Land')[0].geometry.coordinates as Shape), realms = of('Reich').reduce((s, f) => s + size(f.geometry.coordinates as Shape), 0);
    expect(land).toBeGreaterThan(realms * 0.98); expect(land).toBeLessThan(360 * 180);
    for (const f of [...of('Fluss'), ...of('Handelsweg')]) for (const l of (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates) as [number, number][][]) for (let i = 1; i < l.length; i++) expect(Math.abs(l[i][0] - l[i - 1][0])).toBeLessThanOrEqual(180);
  });
  it('Höhenkarte ist ein gültiges PNG mit 16 Bit und lässt sich wieder als Vorlage nehmen', async () => {
    const R = heightRange(W), w = 512, h = 256, raw = new Uint8Array(h * (w * 2 + 1)), row = new Uint16Array(w), rgba = new Uint8ClampedArray(w * h * 4).fill(255);
    for (let y = 0; y < h; y++) { heightRow(S, W, R, y, w, row); for (let x = 0; x < w; x++) { raw[y * (w * 2 + 1) + 1 + x * 2] = row[x] >> 8; raw[y * (w * 2 + 1) + 2 + x * 2] = row[x] & 255; rgba.fill(row[x] >> 8, (y * w + x) * 4, (y * w + x) * 4 + 3); } }
    const png = new Uint8Array(await (await greyPng(raw, w, h, R)).arrayBuffer()), view = new DataView(png.buffer);
    expect(readRange(png)).toEqual(R); expect(view.getUint32(16)).toBe(w); expect([png[24], png[25]]).toEqual([16, 0]);
    const at = new TextDecoder('latin1').decode(png).indexOf('IDAT'), packed = new Blob([png.slice(at + 4, at + 4 + view.getUint32(at - 4))]).stream().pipeThrough(new DecompressionStream('deflate'));
    const plain = new Uint8Array(await new Response(packed).arrayBuffer()); expect(plain.length).toBe(raw.length); expect(plain.every((v, i) => v === raw[i])).toBe(true);
    const back = createWorld(S, 'Zurück', 'z', { ...W.params, layout: 'vorlage' }, readPicture({ w, h, rgba }, { kind: 'hoehen', level: (-R.lo / (R.hi - R.lo)) * 255, peak: R.hi, deep: R.lo }));
    let same = 0; for (let c = 0; c < S.n; c++) if (back.f.height[c] > 0 === heightAt(S, W, S.at(c)) > 0) same++;
    expect(same / S.n).toBeGreaterThan(0.97);
    expect(readRange(new Uint8Array(20))).toBeUndefined();
  });
  it('Tabellen öffnen sich in Excel mit einer Spalte je Angabe', () => {
    expect(table([{ a: 'x;y', b: 1.5, c: true, d: '=1+1', e: 'sagt "ja"' }])).toBe('\ufeffa;b;c;d;e\r\n"x;y";1,5;ja;\'=1+1;"sagt ""ja"""\r\n');
    const t = townTable(S, A).trim().split('\r\n'); expect(t.length).toBe(A.cities.filter((c) => alive(c)).length + 1); expect(new Set(t.map((l) => l.split(';').length)).size).toBe(1);
    expect(realmTable(A).split('\r\n').length).toBe(A.realms.filter((r) => alive(r)).length + 2); expect(table([])).toBe('\ufeff');
  });
});
