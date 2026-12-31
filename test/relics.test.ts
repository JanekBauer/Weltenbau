import { describe, expect, it } from 'vitest';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { KRONE, RELICS, forge, lost, relicYear, relicsIn, relicsOf } from '../src/core/history/relics';
import { Teller } from '../src/core/history/teller';
import { alive, type Age } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { relicDoes, relicLook, relicTrail } from '../src/ui/relictexts';
import { plain } from '../src/ui/storytext';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'schatz', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
const tell = (years: number) => { const { now: A, log } = begin(G, W, defaultStart(S.n)), H = new Historian(A, G); while (A.year < years) log.push(...H.year()); return { A, log }; };
const world = tell(700), copy = (): Age => structuredClone(world.A);

describe('Berühmte Schätze', () => {
  it('entstehen selten, heißen verschieden und liegen an Orten, die es gibt', () => {
    const { A, log } = world, all = A.relics!;
    expect(all.length).toBeGreaterThan(2); expect(all.length).toBeLessThanOrEqual(40);
    expect(new Set(all.map((x) => x.name)).size).toBe(all.length);
    all.forEach((x, i) => { expect(x.id).toBe(i); expect(RELICS[x.kind]).toBeTruthy(); if (!lost(x)) { const c = A.cities[x.city]; expect(alive(c)).toBe(true); expect(relicsIn(A, c.id)).toContain(x); expect(relicsOf(A, c.realm)).toContain(x); } });
    for (const e of log.filter((e) => e.text.includes('{s:'))) expect(plain(A, e.text)).not.toMatch(/undefined|Unbekannt|\{/);
    for (const x of all) expect(log.some((e) => e.text.includes(`{s:${x.id}}`))).toBe(true);
  });
  it('fallen dem Eroberer zu und kommen mit der Stadt wieder heim', () => {
    const A = copy(), R = A.realms.filter((r) => alive(r) && r.cities > 1), a = R[0], b = R[1], c = A.cities.find((x) => alive(x) && x.realm === a.id && x.id !== a.capital)!;
    A.relics = []; A.ties = {};
    const T = new Teller(A), x = forge(A, T, KRONE, c)!;
    c.realm = b.id;
    // Ein Viertel der Beute bleibt liegen. Der Besitzer wechselt trotzdem.
    relicYear(A, G, T); expect(x.realm).toBe(b.id); expect([c.id, b.capital]).toContain(x.city);
    x.due = [a.id, A.year]; A.cities[x.city].realm = a.id;
    relicYear(A, G, T); expect(x.realm).toBe(a.id); expect(x.due).toBeUndefined();
  });
  it('gehen mit ihrer Stadt unter und werden irgendwann wiedergefunden', () => {
    const A = copy(), c = A.cities.find((x) => alive(x) && A.realms[x.realm].capital !== x.id)!; A.relics = []; A.ties = {};
    const T = new Teller(A), x = forge(A, T, KRONE, c)!;
    c.gone = A.year; relicYear(A, G, T); expect(x.lost).toBe(A.year); expect(x.at).toBe(c.cell);
    for (let i = 0; i < 3000 && lost(x); i++) { A.year++; relicYear(A, G, T); }
    expect(lost(x)).toBe(false); expect(alive(A.cities[x.city])).toBe(true);
  });
  it('haben ein festes Aussehen und eine Spur durch die Städte, in denen sie lagen', () => {
    const A = copy();
    for (const x of A.relics!) { expect(relicLook(x)).toBe(relicLook(structuredClone(x))); expect(relicLook(x) + relicDoes(A, x)).not.toMatch(/undefined/); }
    const x = A.relics![0], other = A.cities.find((c) => c.id !== x.born && alive(c))!, early = structuredClone(A); early.year -= 50; Object.assign(early.relics![0], { city: x.born, lost: undefined }); x.city = other.id; x.lost = undefined;
    expect(relicTrail({ frames: [early], log: [] }, A, 0).map((t) => t.city)).toEqual([x.born, other.id]);
  });
  it('legt sie auch in Welten aus älteren Dateien an', () => { const A = copy(); delete A.relics; relicYear(A, G, new Teller(A)); expect(Array.isArray(A.relics)).toBe(true); });
});
