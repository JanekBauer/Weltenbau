import { describe, expect, it } from 'vitest';
import { cellsAround, dab } from '../src/core/edit';
import { addFrame, decodeFile, encodeFile, packFields, restoreSnapshot, takeSnapshot, unpackFields, type Snapshot } from '../src/core/pack';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { Cause, cloneWorld } from '../src/core/world';

const S = buildSphere(4000);
const start = createWorld(S, 'Äther & Öde', 'x1', { layout: 'erde', land: 0.3, plates: 8, mountains: 1, prehistory: 0 });
for (let i = 0; i < 12; i++) driftStep(S, start);
const fresh = () => cloneWorld(start);

describe('Weltdatei', () => {
  it('öffnet Dateien der Version 1 ohne Landschaft und Bodenschätze', async () => {
    const w = fresh(), n = w.cells, raw = new Uint8Array(await new Response(new Blob([await encodeFile(w, []) as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const jl = new DataView(raw.buffer).getUint32(8, true), json = JSON.parse(new TextDecoder().decode(raw.subarray(12, 12 + jl)));
    json.version = 1; delete json.now.climate;
    const head = new TextEncoder().encode(JSON.stringify(json)), old = new Uint8Array(12 + head.length + n * 10);
    old.set(raw.subarray(0, 8)); new DataView(old.buffer).setUint32(8, head.length, true); old.set(head, 12); old.set(raw.subarray(12 + jl, 12 + jl + n * 10), 12 + head.length);
    const back = await decodeFile(new Uint8Array(await new Response(new Blob([old as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()));
    expect(packFields(back.world.f)).toEqual(packFields(w.f));
  });
  it('merkt sich Diagramme', async () => {
    const w = fresh();
    w.charts = [{ key: 'landschaft', kind: 'kreis' }];
    expect((await decodeFile(await encodeFile(w, []))).world.charts).toEqual(w.charts);
  });
  it('merkt sich die Klimaregler und öffnet Dateien, die noch keine haben', async () => {
    const w = fresh();
    w.climate = { warm: -4, wet: 1.5 };
    expect((await decodeFile(await encodeFile(w, []))).world.climate).toEqual({ warm: -4, wet: 1.5 });
    const old = takeSnapshot(w);
    delete old.climate;
    expect(restoreSnapshot(w, old).climate).toEqual({ warm: 0, wet: 1 });
  });
  it('kommt samt Zeitleiste unverändert zurück', async () => {
    const w = fresh();
    let frames: Snapshot[] = [];
    for (let i = 0; i < 4; i++) { driftStep(S, w); frames = addFrame(frames, w); }
    const back = await decodeFile(await encodeFile(w, frames));
    expect(back.world.name).toBe('Äther & Öde');
    expect(back.world.t).toBe(w.t);
    expect(back.world.plates).toEqual(w.plates);
    expect(back.world.events).toEqual(w.events);
    expect(back.world.contact).toEqual(w.contact);
    expect(packFields(back.world.f)).toEqual(packFields(w.f));
    expect(back.frames).toEqual(frames.map((f) => ({ ...f, events: w.events.filter((e) => e.t <= f.t) })));
    driftStep(S, back.world); // läuft nach dem Öffnen weiter
  });
  it('verliert keine späteren Ereignisse, wenn zurückgespult gesichert wird', async () => {
    const w = fresh();
    const early = takeSnapshot(w);
    w.t += 50;
    w.events.push({ t: w.t, kind: 'bruch', a: 0, b: 1, cell: 3 });
    const frames = [early, takeSnapshot(w)];
    const back = await decodeFile(await encodeFile(restoreSnapshot(w, early), frames));
    expect(back.world.events).toEqual(early.events);
    expect(back.frames[1].events.at(-1)?.kind).toBe('bruch');
  });
  it('rundet Höhen höchstens um einen halben Meter, auch bei großen Sprüngen', () => {
    const w = fresh();
    w.f.height[0] = 9000; w.f.height[1] = -11000; w.f.height[2] = 9000;
    const f = unpackFields(packFields(w.f), S.n);
    for (let i = 0; i < S.n; i++) expect(Math.abs(f.height[i] - w.f.height[i])).toBeLessThanOrEqual(0.5);
  });
  it('lehnt fremde, abgeschnittene und neuere Dateien mit verständlicher Meldung ab', async () => {
    const ok = await encodeFile(fresh(), []);
    await expect(decodeFile(new TextEncoder().encode('hallo'))).rejects.toThrow('keine Weltenbau-Datei');
    await expect(decodeFile(new Uint8Array())).rejects.toThrow('keine Weltenbau-Datei');
    await expect(decodeFile(ok.slice(0, ok.length / 2))).rejects.toThrow('keine Weltenbau-Datei');
    const raw = new Uint8Array(await new Response(new Blob([ok as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
    const mark = [...new TextEncoder().encode('"version":3')];
    const at = raw.findIndex((_, i) => mark.every((x, k) => raw[i + k] === x));
    raw[at + mark.length - 1] = '9'.charCodeAt(0);
    const gz = new Uint8Array(await new Response(new Blob([raw as BlobPart]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    await expect(decodeFile(gz)).rejects.toThrow('neueren Version');
  });
});

describe('Zeitleiste', () => {
  it('behält höchstens 40 Stände, darunter den ersten und den neuesten', () => {
    const w = fresh();
    let frames: Snapshot[] = [];
    for (let i = 0; i < 100; i++) { w.t = i * 10; frames = addFrame(frames, w); }
    expect(frames.length).toBeLessThanOrEqual(40);
    expect(frames[0].t).toBe(0);
    expect(frames.at(-1)!.t).toBe(990);
  });
  it('nach dem Zurückspulen ersetzt die neue Zukunft die alte', () => {
    const w = fresh();
    let frames: Snapshot[] = [];
    for (const t of [10, 20, 30]) { w.t = t; frames = addFrame(frames, w); }
    w.t = 15;
    expect(addFrame(frames, w).map((f) => f.t)).toEqual([10, 15]);
  });
});

describe('Pinsel', () => {
  it('hebt Land aus dem Meer, und es übersteht die Drift', () => {
    const w = fresh();
    const c = w.f.height.findIndex((h) => h < -4000);
    for (let i = 0; i < 12; i++) dab(S, w, 'heben', S.at(c), 900, 800, 0);
    expect(w.f.height[c]).toBeGreaterThan(1000);
    expect(w.f.crust[c]).toBe(1);
    expect(w.f.cause[c]).toBe(Cause.Hand);
    const land = () => w.f.cause.reduce((s, x, i) => s + (x === Cause.Hand && w.f.height[i] > 0 ? 1 : 0), 0);
    const before = land();
    driftStep(S, w);
    expect(land()).toBeGreaterThan(before * 0.5);
  });
  it('trifft auch mit winzigem Radius eine Zelle und bleibt an den Polen lokal', () => {
    expect(cellsAround(S, [0, 1, 0], 1).length).toBeGreaterThan(0);
    expect(cellsAround(S, [0, 1, 0], 800).length).toBeLessThan(60);
  });
  it('Rückgängig stellt den Stand vor dem Strich her', () => {
    const w = fresh(), s = takeSnapshot(w);
    dab(S, w, 'senken', S.at(10), 2000, 3000, 0);
    expect(packFields(restoreSnapshot(w, s).f)).toEqual(s.data);
  });
});
