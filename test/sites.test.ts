import { beforeAll, describe, expect, it } from 'vitest';
import { placeCity, moveCity, settleEdit } from '../src/core/history/edit';
import { buildGround, km, type Ground } from '../src/core/history/ground';
import { BUSY, anchorsOf, harborNeeds, harborYear, landingYear, trafficOf } from '../src/core/history/harbors';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { digYear, findSites } from '../src/core/history/settle';
import { HAVEN, Trait, WHY, WHY_TEXTS, gradeOf, hasWater, lacks, merits, worth } from '../src/core/history/sites';
import { RIPE, villageYear, villagers } from '../src/core/history/villages';
import { packAge, ageHead, unpackAge } from '../src/core/history/pack';
import { villageHope, villageStory } from '../src/ui/villagepage';
import { Teller } from '../src/core/history/teller';
import { travel } from '../src/core/history/travel';
import { NO_FOLK, alive, type Age } from '../src/core/history/types';
import { Biome, Ore } from '../src/core/land';
import { buildNature } from '../src/core/nature';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { siteText } from '../src/ui/citytexts';

const S = buildSphere(8000);
let G: Ground, base: Age;
beforeAll(() => {
  const W = createWorld(S, 'Lage', 'lage', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
  for (let i = 0; i < 20; i++) driftStep(S, W);
  G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
  base = begin(G, W, defaultStart(S.n)).now;
  const H = new Historian(base, G);
  while (base.year < 700) H.year();
}, 120000);

/** Eine Zelle Wüste ohne alles, mit eigenen Feldern zum Verändern */
function desert() {
  const c = G.land.find((x) => !G.coast[x])!, g: Ground = { ...G, biome: G.biome.slice(), river: G.river.slice(), ore: G.ore.slice(), trait: G.trait.slice(), fertile: G.fertile.slice(), haven: G.haven.slice() };
  g.biome[c] = Biome.Wueste; g.river[c] = 0; g.ore[c] = Ore.Keins; g.trait[c] = 0; g.fertile[c] = 0.02;
  return { c, g };
}
describe('Lage der Städte', () => {
  it('in der Wüste braucht es Wasser und einen Grund', () => {
    const { c, g } = desert();
    expect(worth(g, c)).toBe(0); expect(lacks(g, c)).toContain('Trinkwasser');
    g.ore[c] = Ore.Eisen; expect(worth(g, c)).toBe(0); expect(lacks(g, c)).toContain('Eisen');
    g.ore[c] = Ore.Keins; g.trait[c] = Trait.See; expect(worth(g, c)).toBe(0);
    // Der einzige See der Wüste, und dort liegt Eisen
    g.ore[c] = Ore.Eisen; expect(worth(g, c)).toBeGreaterThan(0.85); expect(merits(g, c).map((m) => m.why)).toEqual([WHY.Erz, WHY.See]);
    expect(siteText(g, c)).toContain('Vorkommen von Eisen');
  });
  it('zieht Schürfer zum Erz am See, aber nicht ohne Wasser', () => {
    for (const lake of [true, false]) {
      const { c, g } = desert(), A = structuredClone(base), T = new Teller(A);
      g.land = Int32Array.of(c); g.ore[c] = Ore.Eisen; g.trait[c] = lake ? Trait.See : 0;
      A.folk[c] = NO_FOLK; A.pop[c] = 0; for (const k of A.cultures) k.tech = 1; A.cities.find(alive)!.cell = c;
      for (let i = 0; i < 400; i++) digYear(A, g, T);
      expect(A.folk[c] !== NO_FOLK).toBe(lake);
    }
  });
  it('gründet nur, wo etwas für den Ort spricht', () => {
    const towns = base.cities.filter(alive);
    expect(towns.length).toBeGreaterThan(20);
    for (const t of towns) { expect(t.why!.length).toBeGreaterThan(0); for (const w of t.why!) expect(WHY_TEXTS[w]).toBeTruthy(); expect(hasWater(G, t.cell)).toBe(true); }
    for (const c of findSites(base, G, towns.length * 3, 1e6)) expect(worth(G, c)).toBeGreaterThan(0);
    expect(gradeOf(0)).toBe(0); expect(gradeOf(5)).toBe(4);
  });
});
describe('Häfen', () => {
  it('liegen nur an geschützten Küsten großer Gewässer', () => {
    for (const c of G.land) { expect(G.haven[c] >= 0 && G.haven[c] <= 1).toBe(true); if (!G.coast[c]) expect(G.haven[c]).toBe(0); }
    const at = anchorsOf(G);
    for (const c of G.land) if (at[c] >= 0) { expect(G.coast[c]).toBe(1); expect(G.haven[at[c]]).toBeGreaterThanOrEqual(G.haven[c]); }
    for (const c of base.cities) if (c.port) expect(G.haven[c.cell]).toBeGreaterThan(0);
  });
  it('entstehen, wo oft Boote ablegen', () => {
    const A = structuredClone(base), towns = A.cities.filter(alive), spot = [...G.land].filter((c) => G.haven[c] > 0.6 && hasWater(G, c) && towns.every((t) => km(S, t.cell, c) > 700))[0];
    expect(spot).toBeDefined();
    const folk = A.cultures[0].id, near = [...G.land].filter((c) => G.coast[c] && km(S, c, spot) < 500);
    for (const c of near) { A.folk[c] = folk; A.pop[c] = 0; }
    const run = () => { let out: number[] = []; for (let i = 0; i < 40; i++) out = landingYear(A, G, trafficOf(A, G)); return out; }, here = (c: number) => km(S, c, spot) < 700;
    expect(run().filter(here)).toEqual([]);
    for (const c of near) A.pop[c] = 900000;
    expect(run().some(here)).toBe(true); expect(A.landings!.find((l) => here(l.cell))!.use).toBeGreaterThan(0); expect(A.landings!.some((l) => here(l.cell) && l.use >= BUSY)).toBe(true);
  });
  it('bauen Küstenstädte erst, wenn sie groß genug sind', () => {
    const A = structuredClone(base), c = A.cities.find((x) => alive(x) && x.port)!, k = A.cultures[c.culture], T = new Teller(A);
    c.port = false; delete c.fades; c.pop = harborNeeds(G, c, k.tech) * 0.9; harborYear(A, G, T); expect(c.port).toBe(false);
    c.pop *= 1.2; harborYear(A, G, T); expect(c.port).toBe(true);
    moveCity(A, G, c.id, G.land.find((x) => !G.coast[x])!); expect(c.port).toBe(false);
  });
  it('sind der einzige Ort, an dem Schiffe ablegen', () => {
    const towns = base.cities.filter(alive), ports = new Set(towns.filter((c) => c.port).map((c) => c.cell));
    let sea = 0;
    for (const a of towns.slice(0, 12)) for (const b of towns.slice(-6)) for (const s of travel(base, G, a.cell, b.cell, { ride: 0, ship: true })?.stops ?? []) if (s.what === 'ablegen') { sea++; expect(ports.has(s.cell)).toBe(true); }
    expect(sea).toBeGreaterThan(0);
    const none = structuredClone(base); for (const c of none.cities) c.port = false;
    for (const b of towns.slice(-6)) expect(travel(none, G, towns[0].cell, b.cell, { ride: 0, ship: true })?.seaKm ?? 0).toBe(0);
    settleEdit(none, G); expect(none.routes.some((r) => r.sea)).toBe(false);
  });
  it('lassen sich auch von Hand gründen', () => {
    const A = structuredClone(base), spot = [...G.land].find((c) => G.haven[c] >= HAVEN && A.folk[c] !== NO_FOLK && !A.cities.some((x) => x.cell === c))!;
    placeCity(A, G, spot); expect(A.cities.at(-1)!.port).toBe(true); expect(A.cities.at(-1)!.why).toContain(WHY.Hafen);
  });
});
describe('Dörfer', () => {
  it('stehen nur, wo Leute, Wasser und ein Grund zusammenkommen', () => {
    const list = base.villages!, towns = base.cities.filter(alive);
    expect(list.length).toBeGreaterThan(20);
    expect(new Set([...list, ...base.cities].map((x) => x.name)).size).toBe(list.length + base.cities.length);
    for (const v of list) {
      expect(hasWater(G, v.cell)).toBe(true); expect(v.why.length).toBeGreaterThan(0); expect(base.folk[v.cell]).not.toBe(NO_FOLK);
      expect(towns.some((t) => t.cell === v.cell)).toBe(false); expect(villagers(base, v)).toBeLessThanOrEqual(base.pop[v.cell]);
      expect(villageStory(base, G, v)).toContain(v.name); expect(villageHope(base, G, v)).toBeTruthy();
    }
  });
  it('werden zu Städten und vergeben ihren Namen dabei weiter', () => {
    expect(base.cities.filter((c) => c.hamlet !== undefined).length).toBeGreaterThan(base.cities.length * 0.6);
    for (const c of base.cities) if (c.hamlet !== undefined) expect(c.founded).toBeGreaterThanOrEqual(c.hamlet);
    const A = structuredClone(base), v = A.villages![0], c = placeCity(A, G, v.cell);
    expect(c.name).toBe(v.name); expect(c.hamlet).toBe(v.since); expect(A.villages!.some((x) => x.cell === v.cell)).toBe(false);
    for (const x of A.villages!) x.since = A.year - RIPE + 1;
    expect(findSites(A, G, 999, 1e8)).toEqual([]);
  });
  it('vergehen ohne Leute und entstehen in alten Dateien von selbst', () => {
    const A = structuredClone(base), v = A.villages![0];
    A.folk[v.cell] = NO_FOLK; A.pop[v.cell] = 0;
    villageYear(A, G, A.found, 1e8);
    expect(A.villages!.some((x) => x.cell === v.cell)).toBe(false);
    delete A.villages; villageYear(A, G, A.found, 1e8);
    expect(A.villages!.length).toBeGreaterThan(20);
  });
  it('bleiben beim Speichern erhalten, Unsinn fällt weg', () => {
    const head = JSON.parse(JSON.stringify(ageHead(base, true)));
    head.villages.push({ cell: -4 }, null);
    expect(unpackAge(head, packAge(base), 99).villages).toEqual(base.villages);
  });
});
