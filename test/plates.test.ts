import { describe, expect, it } from 'vitest';
import { dab } from '../src/core/edit';
import { addPlate, dissolvePlate, placePlate, plateHearts, settlePlates } from '../src/core/plates';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { fromLonLat, len } from '../src/core/vec';
import type { Layout, World } from '../src/core/world';

const S = buildSphere(12000);
const make = (layout: Layout = 'erde') => createWorld(S, 'Test', 'eigene', { layout, land: 0.3, plates: 10, mountains: 1, prehistory: 0 });
const cellsOf = (w: World, id: number) => { const l: number[] = []; w.f.plate.forEach((p, c) => { if (p === id) l.push(c); }); return l; };
const pieces = (cells: number[]) => {
  const left = new Set(cells); let k = 0;
  while (left.size) { k++; const q = [left.values().next().value!]; left.delete(q[0]); for (const c of q) for (let i = S.off[c]; i < S.off[c + 1]; i++) if (left.delete(S.nb[i])) q.push(S.nb[i]); }
  return k;
};

describe('Eigene Platten', () => {
  it.each([600, 1500, 5000])('setzt bei %i km Umkreis ein zusammenhängendes Stück ein und lässt das Gelände, wie es ist', (km) => {
    const w = make(), before = w.f.height.slice(), id = placePlate(S, w, fromLonLat(20, 10), km, 'gleich'), mine = cellsOf(w, id);
    expect(id).toBe(10);
    expect(w.plates[id].id).toBe(id);
    expect(pieces(mine)).toBe(1);
    const share = (1 - Math.cos(km / 6371)) / 2;
    expect(mine.length / S.n).toBeGreaterThan(share * 0.4);
    expect(mine.length / S.n).toBeLessThan(share * 1.9);
    expect(w.f.height).toEqual(before);
    expect(new Set(w.plates.map((p) => p.name)).size).toBe(w.plates.length);
  });
  it('bringt auf Wunsch einen Kontinent mit oder nur Meeresboden', () => {
    const w = make('leer'), id = placePlate(S, w, fromLonLat(0, 0), 2500, 'kontinent'), mine = cellsOf(w, id);
    const dry = () => mine.filter((c) => w.f.height[c] > w.sea).length / mine.length;
    expect(dry()).toBeGreaterThan(0.4);
    expect(dry()).toBeLessThan(0.95);
    placePlate(S, w, fromLonLat(0, 0), 5000, 'meer');
    expect(dry()).toBeLessThan(0.1);
  });
  it('überlebt die nächsten Zeitschritte und trägt ihren Kontinent mit', () => {
    const w = make(), id = placePlate(S, w, fromLonLat(-60, 20), 1800, 'kontinent');
    for (let i = 0; i < 4; i++) driftStep(S, w);
    expect(w.plates[id].alive).toBe(true);
    expect(cellsOf(w, id).length).toBeGreaterThan(60);
  });
  it('eine gemalte Platte beginnt mit der Bewegung ihres Orts', () => {
    const w = make(), d = fromLonLat(50, 0), host = w.f.plate[S.locate(...d)], id = addPlate(S, w, d);
    expect(w.plates[id].w).toEqual(w.plates[host].w);
    expect(w.plates[id].w).not.toBe(w.plates[host].w);
    dab(S, w, 'platte', d, 1200, 0, id); settlePlates(w);
    expect(w.plates[id].alive).toBe(true);
    expect(cellsOf(w, id).length).toBeGreaterThan(20);
  });
  it('auflösen gibt jede Zelle an eine Nachbarplatte, ohne ein Abtauchen zu melden', () => {
    const w = make(), id = placePlate(S, w, fromLonLat(0, 0), 2000, 'gleich');
    w.contact[`0-${id}`] = 5;
    expect(dissolvePlate(S, w, id)).toBe(true);
    expect(cellsOf(w, id)).toEqual([]);
    expect(w.plates[id].alive).toBe(false);
    expect(w.contact).toEqual({});
    driftStep(S, w);
    expect(w.events.some((e) => e.a === id)).toBe(false);
  });
  it('die letzte Platte lässt sich nicht auflösen, und bei 255 ist Schluss', () => {
    const w = make(); w.f.plate.fill(3);
    expect(dissolvePlate(S, w, 3)).toBe(false);
    while (w.plates.length < 255) expect(addPlate(S, w, [1, 0, 0])).toBe(w.plates.length - 1);
    expect(placePlate(S, w, [1, 0, 0], 1000, 'gleich')).toBe(-1);
  });
  it('Name und Pfeil sitzen auf der eigenen Platte, auch wenn mitten darin eine andere liegt', () => {
    const w = make(); w.f.plate.fill(0);
    const d = fromLonLat(0, 0), ring = placePlate(S, w, d, 4000, 'gleich'), core = placePlate(S, w, d, 1500, 'gleich'), hearts = plateHearts(S, w.f.plate);
    for (const id of [0, ring, core]) expect(w.f.plate[S.locate(...hearts.get(id)!.c)]).toBe(id);
    for (const { c } of hearts.values()) expect(len(c)).toBeCloseTo(1, 5);
  });
});
