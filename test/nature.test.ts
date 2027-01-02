import { describe, expect, it } from 'vitest';
import { dab } from '../src/core/edit';
import { Biome, Ore } from '../src/core/land';
import { buildNature } from '../src/core/nature';
import { RIVER, deltas, downstream } from '../src/core/rivers';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { Cause } from '../src/core/world';

const S = buildSphere(8000);
const W = createWorld(S, 'Test', 'natur', { layout: 'pangaea', land: 0.32, plates: 12, mountains: 1, prehistory: 0 });
for (let i = 0; i < 24; i++) driftStep(S, W);
const build = () => buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate });
const N = build(), land = (c: number) => W.f.height[c] > W.sea;

describe('Flüsse', () => {
  it('führen von jeder Landzelle ohne Kreis ans Wasser oder in eine Salzpfanne', () => {
    for (let c = 0; c < S.n; c++) {
      if (!land(c) && !N.rivers.lake[c]) { expect(N.rivers.to[c]).toBe(-1); continue; }
      const path = downstream(N.rivers, c), end = path[path.length - 1];
      expect(path.length).toBeLessThan(400);
      expect(land(end)).toBe(N.rivers.lake[end] === 3);
      if (land(end)) expect(N.climate.rain[end]).toBeLessThan(420);
    }
  });
  it('fließen durch Seen hindurch, wenn mehr hineinfließt, als verdunstet', () => {
    const { lake, to, flow } = N.rivers;
    let open = 0, closed = 0;
    for (let c = 0; c < S.n; c++) if (lake[c] === 1 || lake[c] === 2) {
      expect(land(c)).toBe(false);
      const path = downstream(N.rivers, c), end = path[path.length - 1];
      if (lake[c] === 1) { open++; expect(lake[end] === 2 || end !== c).toBe(true); if (land(to[c])) expect(flow[to[c]]).toBeGreaterThan(0); }
      else { closed++; expect(lake[end]).toBe(2); for (const x of path) expect(lake[x]).toBe(2); }
    }
    expect(open).toBeGreaterThan(0);
    expect(open + closed).toBeLessThan(S.n * 0.02);
  });
  it('fließen nie bergauf, nachdem sie ihr Tal gegraben haben, außer durch flache Senken', () => {
    let up = 0, all = 0;
    for (let c = 0; c < S.n; c++) if (land(c) && N.rivers.flow[c] > RIVER) {
      const d = N.rivers.to[c], h = (x: number) => W.f.height[x] + N.rivers.carve[x];
      all++;
      if (land(d) && h(d) > h(c) + 80) up++;
    }
    expect(all).toBeGreaterThan(50);
    expect(up / all).toBeLessThan(0.02);
  });
  it('bilden Deltas nur an offener, flacher Küste und nur, wenn sie viel Wasser führen', () => {
    const list = deltas(S, W.f.height, W.sea, N.rivers), big = N.rivers.order.filter((c) => N.rivers.flow[c] >= 1200 && N.rivers.to[c] >= 0 && land(c) && !land(N.rivers.to[c]) && !N.rivers.lake[N.rivers.to[c]]);
    expect(list.size).toBeGreaterThan(0);
    expect(list.size).toBeLessThan(big.length);
    for (const [c, size] of list) {
      expect(big.includes(c)).toBe(true);
      expect(W.f.height[c] - W.sea).toBeLessThan(351);
      expect(size > 0 && size <= 1).toBe(true);
    }
  });
  it('füllen Seen im Hochland, etwa so viele wie auf der Erde', () => {
    const { pool, flow, to } = N.rivers, big = Array.from(pool).filter((a) => a >= 500).length;
    // Auf der Erde gibt es rund 250 Seen über 500 km²
    expect(big).toBeGreaterThan(15); expect(big).toBeLessThan(400);
    for (let c = 0; c < S.n; c++) if (pool[c]) {
      expect(land(c) && (to[c] >= 0 || N.rivers.lake[c] === 3)).toBe(true);
      expect(pool[c]).toBeLessThanOrEqual(S.spacingKm ** 2 * 0.8);
      expect(flow[c]).toBeGreaterThan(0);
    }
  });
  it('graben, ohne Land unter den Meeresspiegel zu drücken', () => {
    for (let c = 0; c < S.n; c++) if (land(c)) expect(W.f.height[c] + N.rivers.carve[c]).toBeGreaterThan(W.sea);
  });
});

describe('Landschaft', () => {
  it('bedeckt genau das Land und ist verschieden', () => {
    const kinds = new Set<number>();
    for (let c = 0; c < S.n; c++) { expect(N.land.biome[c] === Biome.Meer).toBe(!land(c)); kinds.add(N.land.biome[c]); if (!land(c)) expect(N.land.ore[c]).toBe(0); }
    expect(kinds.size).toBeGreaterThan(7);
  });
  it('ist an Flüssen fruchtbarer', () => {
    let a = 0, an = 0, b = 0, bn = 0;
    for (let c = 0; c < S.n; c++) if (land(c)) { if (N.rivers.flow[c] > 5 * RIVER) { a += N.land.fertile[c]; an++; } else { b += N.land.fertile[c]; bn++; } }
    expect(a / an).toBeGreaterThan(b / bn);
  });
  it('hat Moore und Sümpfe in nassem Flachland, aber nicht überall', () => {
    let wet = 0, all = 0, dry = 0;
    for (let c = 0; c < S.n; c++) {
      if (!land(c)) continue;
      all++; if (N.land.biome[c] !== Biome.Sumpf) continue;
      wet++; if (N.climate.rain[c] < 400) dry++;
      expect(W.f.height[c] - W.sea).toBeLessThan(1000);
    }
    expect(wet / all).toBeGreaterThan(0.004); expect(wet / all).toBeLessThan(0.1); expect(dry).toBeLessThan(wet * 0.35);
  });
  it('lässt Berge bis zur Baumgrenze grün, und die liegt in den Tropen höher als in kühlen Breiten', () => {
    // Überall dasselbe Gebirge: eine Halbkugel Land, deren Höhe mit der Länge von 500 auf 5500 m steigt
    const height = Float32Array.from({ length: S.n }, (_, c) => (S.pos[c * 3] > 0 ? 3000 + 2500 * Math.sin(Math.atan2(S.pos[c * 3 + 2], S.pos[c * 3])) : -3000));
    const none = () => new Uint8Array(S.n), M = buildNature(S, { ...W, params: W.climate, sea: 0, f: { ...W.f, height, biome: none(), ore: none(), cause: none() } });
    const lowest = (a: number, b: number) => { let m = Infinity; for (let c = 0; c < S.n; c++) { const lat = (Math.asin(Math.abs(S.pos[c * 3 + 1])) * 180) / Math.PI; if (M.land.biome[c] === Biome.Fels && lat >= a && lat < b) m = Math.min(m, height[c]); } return m; };
    expect(lowest(0, 15)).toBeGreaterThan(3000); expect(lowest(0, 15)).toBeLessThan(5000);
    // Tief im Kontinent sind die Sommer warm, dort liegt sie höher als in den Alpen, im Tienschan bei rund 3000 m
    expect(lowest(40, 50)).toBeLessThan(lowest(0, 15) - 300);
  });
  it('setzt einzelne Vulkane auf Bögen und heiße Stellen, und ihre Asche macht den Boden fruchtbarer', () => {
    const v = N.land.volcano, at = [...v.keys()].filter((c) => v[c]);
    expect(at.length).toBeGreaterThan(5); expect(at.length).toBeLessThan(S.n * 0.02);
    for (const c of at) {
      expect([Cause.Vulkanbogen, Cause.Inselbogen, Cause.Hotspot]).toContain(W.f.cause[c]); expect(land(c)).toBe(true);
      for (let q = S.off[c]; q < S.off[c + 1]; q++) expect(v[S.nb[q]]).toBe(0);
    }
    // Dieselbe Welt, aber alle Vulkane sind seit Langem abgetragen
    const old = buildNature(S, { cells: S.n, seed: W.seed, f: { ...W.f, causeT: W.f.causeT.map((t, c) => (W.f.cause[c] === Cause.Ruecken ? t : -500)) }, sea: W.sea, params: W.climate });
    expect(old.land.volcano.some((x) => x > 0)).toBe(false);
    const sum = (L: typeof N.land) => at.reduce((a, c) => a + L.fertile[c], 0);
    expect(sum(N.land)).toBeGreaterThan(sum(old.land) * 1.05);
  });
  it('hat Fischgründe über dem Schelf und vor kalten Küsten, der offene Ozean ist fast leer', () => {
    const mean = (ok: (c: number, deep: number) => boolean) => { let s = 0, k = 0; for (let c = 0; c < S.n; c++) if (!land(c) && ok(c, W.sea - W.f.height[c])) { s += N.fish[c]; k++; } return s / k; };
    expect(mean((_, d) => d < 200)).toBeGreaterThan(5 * mean((_, d) => d > 3000));
    const shore = (c: number) => [...S.nb.subarray(S.off[c], S.off[c + 1])].some(land);
    expect(mean((c) => shore(c) && N.climate.current[c] < -4)).toBeGreaterThan(mean((c) => shore(c) && N.climate.current[c] > 0));
    for (let c = 0; c < S.n; c++) if (land(c) && !N.rivers.lake[c]) expect(N.fish[c]).toBe(0);
  });
  it('hat Korallenriffe nur in warmem Wasser und nicht vor den Mündungen großer Flüsse', () => {
    const { climate: k, reef } = N, at = [...reef.keys()].filter((c) => reef[c]);
    expect(at.length).toBeGreaterThan(20);
    for (const c of at) { expect(land(c)).toBe(false); expect(N.rivers.lake[c]).toBe(0); expect(k.sea[c] - k.swing[c]).toBeGreaterThan(18); }
    for (let c = 0; c < S.n; c++) if (land(c) && N.rivers.flow[c] > 4 * RIVER && !land(N.rivers.to[c] < 0 ? c : N.rivers.to[c])) expect(reef[N.rivers.to[c]]).toBe(0);
    // In einer kälteren Welt schrumpfen sie
    const cold = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: { ...W.climate, warm: -6 } });
    expect(cold.reef.filter((x) => x).length).toBeLessThan(at.length * 0.8);
  });
  it('legt Bodenschätze dorthin, wo sie entstehen: Kupfer an Vulkane, Kohle ins Flachland, Edelsteine nicht an junge Küsten', () => {
    // Eine Welt hat nur wenige Funde je Sorte, deshalb zählen mehrere Startwerte des Zufallsfelds zusammen
    const near = new Uint8Array(S.n); N.land.volcano.forEach((v, c) => { if (v) { near[c] = 1; for (let q = S.off[c]; q < S.off[c + 1]; q++) near[S.nb[q]] = 1; } });
    const share = (l: number[]) => l.filter((c) => near[c]).length / Math.max(1, l.length), all = [...near.keys()].filter(land), found: Record<number, number[]> = {};
    for (let i = 0; i < 12; i++) buildNature(S, { cells: S.n, seed: `erz${i}`, f: W.f, sea: W.sea, params: W.climate }).land.ore.forEach((o, c) => { if (o) (found[o] ??= []).push(c); });
    expect(share(found[Ore.Kupfer])).toBeGreaterThan(2.5 * share(all));
    for (const c of found[Ore.Kohle]) expect(W.f.height[c] - W.sea).toBeLessThan(700);
    for (const c of found[Ore.Edelsteine]) expect([Cause.Kollision, Cause.Kern]).toContain(W.f.cause[c]);
  });
  it('wiederholt sich bei gleichem Startwert', () => expect(build()).toEqual(N));
  it('übernimmt Gemaltes und lässt es wieder los', () => {
    let c = 0;
    while (!land(c) || N.land.biome[c] === Biome.Sumpf || N.land.ore[c]) c++;
    dab(S, W, 'biome', S.at(c), 50, 1, Biome.Sumpf);
    dab(S, W, 'ore', S.at(c), 50, 1, Ore.Gold);
    const M = build();
    expect(M.land.biome[c]).toBe(Biome.Sumpf);
    expect(M.land.ore[c]).toBe(Ore.Gold);
    dab(S, W, 'biome', S.at(c), 50, 1, Biome.Auto);
    dab(S, W, 'ore', S.at(c), 50, 1, Ore.Auto);
    expect(build()).toEqual(N);
  });
});
