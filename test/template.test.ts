import { describe, expect, it } from 'vitest';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { frame, guessLevel, guessSea, looksGrey, place, readPicture, sample, type Picture } from '../src/core/template';
import { fromLonLat } from '../src/core/vec';
import { decodeFile, encodeFile } from '../src/core/pack';
import type { Params } from '../src/core/world';

const S = buildSphere(12000), params: Params = { layout: 'vorlage', land: 0.3, plates: 10, mountains: 1, prehistory: 0 };
const paint = (w: number, h: number, f: (x: number, y: number) => number[]): Picture => {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgba.set([...f(x, y), 255].slice(0, 4), (y * w + x) * 4);
  return { w, h, rgba };
};
/** Zwei runde Länder im blauen Meer, mit schwarzer Schrift und Gradnetz */
const land = (x: number, y: number) => Math.hypot(x - 110, y - 90) < 45 || Math.hypot(x - 290, y - 110) < 30;
const drawn = paint(400, 200, (x, y) => x % 50 === 0 || y % 50 === 0 || (y === 90 && x > 95 && x < 125) ? [30, 30, 30] : land(x, y) ? [214, 196, 140] : [96 + (y % 7), 150, 190]);
const cone = paint(400, 200, (x, y) => { const g = Math.max(0, 255 - 4 * Math.hypot(x - 110, y - 90)); return [g, g, g]; });

describe('Eigene Karte als Vorlage', () => {
  it('erkennt Meer und Art des Bildes', () => {
    const sea = guessSea(drawn);
    expect(Math.abs(sea[0] - 99) + Math.abs(sea[1] - 150) + Math.abs(sea[2] - 190)).toBeLessThan(12);
    expect(looksGrey(drawn)).toBe(false); expect(looksGrey(cone)).toBe(true);
    expect(guessLevel(cone)).toBeLessThan(4);
  });
  it('macht aus einer gezeichneten Karte Land an der richtigen Stelle, ohne Linien und Schrift', () => {
    const T = readPicture(drawn, { kind: 'farben', sea: guessSea(drawn), wide: 14 }), W = createWorld(S, 'Probe', 'x', params, T);
    let wrong = 0, near = 0;
    for (let c = 0; c < S.n; c++) {
      const [x, y] = place(T, S.at(c)), px = x * 400, py = y * 200, d = Math.min(Math.abs(Math.hypot(px - 110, py - 90) - 45), Math.abs(Math.hypot(px - 290, py - 110) - 30));
      if (d < 3) { near++; continue; }
      if (W.f.height[c] > 0 !== land(px, py)) wrong++;
    }
    expect(wrong).toBe(0); expect(near).toBeLessThan(S.n * 0.1);
    expect(W.plates.length).toBe(10); expect([...W.f.plate].every((p) => p < 10)).toBe(true);
    expect(Math.max(...W.f.height)).toBeGreaterThan(400);
  });
  it('liest Höhen aus Graustufen', () => {
    const T = readPicture(cone, { kind: 'hoehen', level: 20, peak: 6000, deep: -4000 }), W = createWorld(S, 'Probe', 'x', params, T);
    const top = S.locate(...fromLonLat((110 / 400 - 0.5) * 2 * Math.PI, (0.5 - 90 / 200) * Math.PI));
    expect(W.f.height[top]).toBeGreaterThan(5000); expect(W.f.height[top]).toBeLessThan(6100);
    expect(W.f.height.some((h) => h < -3000)).toBe(true);
  });
  it('legt einen Ausschnitt unverzerrt auf die Kugel, ringsum ist Meer', () => {
    const T = readPicture(drawn, { kind: 'farben', sea: guessSea(drawn), wide: 14 }, { wide: 60, lat: 40 }), box = frame(T);
    expect(box.lat / box.lon / Math.cos(box.mid)).toBeCloseTo(0.5);
    expect(sample(T, fromLonLat(2, 0))).toBeLessThan(0);
    for (const lat of [-90, -60, 80]) for (const wide of [20, 200, 360]) { const b = frame({ ...T, part: { wide, lat } }); expect(Math.abs(b.mid) + b.lat / 2).toBeLessThan(Math.PI / 2); expect(b.lon).toBeLessThanOrEqual(2 * Math.PI); }
  });
  it('ein leeres Bild, reines Land und ein winziges Bild brechen nichts, und die Erde wandert weiter', async () => {
    for (const p of [paint(300, 100, () => [90, 140, 190]), paint(3, 2, () => [200, 180, 120]), paint(1, 1, () => [0, 0, 0])]) for (const T of [readPicture(p, { kind: 'farben', sea: [90, 140, 190], wide: 14 }), readPicture(p, { kind: 'hoehen', level: 100, peak: 5000, deep: -5000 })]) {
      const W = createWorld(S, 'Probe', 'x', params, T);
      driftStep(S, W, 5); expect(W.f.height.every(Number.isFinite)).toBe(true);
    }
    const W = createWorld(S, 'Probe', 'x', params, readPicture(drawn, { kind: 'farben', sea: guessSea(drawn), wide: 14 }));
    for (let i = 0; i < 5; i++) driftStep(S, W, 5);
    expect((await decodeFile(await encodeFile(W, []))).world.params.layout).toBe('vorlage');
  });
});
