import { describe, expect, it } from 'vitest';
import { fate, whyNot } from '../src/core/history/fate';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { knows } from '../src/core/history/lore';
import { motives, tie } from '../src/core/history/politics';
import { MISSIONS, addNest, dismiss, noMission, sendSpy, shadowYear } from '../src/core/history/shadow';
import { spread } from '../src/core/history/settle';
import { Teller } from '../src/core/history/teller';
import { alive, type Age } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { POWERS } from '../src/core/powers';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'schatten', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
const { now: A, log } = begin(G, W, defaultStart(S.n)), H = new Historian(A, G);
while (A.year < 900) log.push(...H.year());
const fresh = () => structuredClone(A);
const pair = (B: Age): [number, number] => { const [k] = Object.entries(B.ties).filter(([k, t]) => B.year - t.touch < 5 && k.split('-').every((i) => alive(B.realms[+i])))[0]; return k.split('-').map(Number) as [number, number]; };

describe('Piraten', () => {
  it('tauchen von selbst auf, sitzen an der Küste und haben eigene Namen', () => {
    const N = A.nests ?? [];
    expect(N.length).toBeGreaterThan(0);
    expect(new Set(N.map((n) => n.name)).size).toBe(N.length);
    for (const n of N) { expect(G.coast[n.cell]).toBeTruthy(); expect(Number.isFinite(n.ships + n.loot)).toBe(true); }
    expect(log.some((e) => e.kind === 'pirat')).toBe(true);
  });
  it('nehmen Seewegen Wert ab, außer denen ihres Auftraggebers', () => {
    const prey = (boss: boolean) => {
      const B = fresh(), way = B.routes.filter((r) => r.sea).sort((a, b) => b.worth - a.worth)[0], home = B.cities[way.a];
      B.nests = [];
      const n = addNest(B, new Teller(B), home.cell, 40), was = way.worth;
      if (boss) n.boss = home.realm;
      shadowYear(B, G, new Teller(B));
      return [was - way.worth, n.loot];
    };
    expect(prey(false)[0]).toBeGreaterThan(0); expect(prey(false)[1]).toBeGreaterThan(0);
    expect(prey(true)[0]).toBe(0);
  });
  it('finden auch dann Beute, wenn die Handelswege im selben Jahr neu gelegt wurden', () => {
    const B = fresh(), sum = () => B.routes.reduce((s, r) => s + r.worth, 0), was = sum();
    spread(B, G);
    expect(was).toBeGreaterThan(0); expect(sum()).toBeGreaterThan(was * 0.8);
  });
  it('lassen sich herbeirufen und ausräuchern', () => {
    const B = fresh(), c = B.cities.find((x) => alive(x) && x.port)!;
    B.nests = [];
    expect(whyNot(B, G, 'piraten', c.cell)).toBeUndefined();
    fate(B, G, 'piraten', c.cell);
    expect(whyNot(B, G, 'piraten', c.cell)).toMatch(/schon/);
    expect(dismiss(B, 0)).toHaveLength(1); expect(B.nests[0].gone).toBe(B.year); expect(dismiss(B, 0)).toHaveLength(0);
  });
});

describe('Spione', () => {
  it('führen jeden Auftrag aus und werden manchmal gefasst', () => {
    const got = new Set<string>();
    const city = (r: number) => A.cities[A.realms[r].capital];
    let caught = 0;
    for (let i = 0; i < 160; i++) {
      const B = fresh(), [a, b] = pair(B), what = MISSIONS[i % 4].id;
      B.dice = i * 977;
      if (what === 'kaperbrief') addNest(B, new Teller(B), [...G.land].find((c) => G.coast[c])!, 20);
      if (what === 'geheimnis') { B.cultures.forEach((k, j) => { k.arts = j === B.realms[b].culture ? { 0: 1 } : {}; }); if (B.realms[a].culture === B.realms[b].culture) continue; }
      if (noMission(B, what, a, b)) continue;
      const army = B.realms[b].army, out = sendSpy(B, what, a, b);
      expect(out.log.length).toBeGreaterThan(0);
      if (out.done) { got.add(what); if (what === 'sabotage') expect(B.realms[b].army).toBeLessThan(army); if (what === 'geheimnis') expect(knows(B.cultures[B.realms[a].culture], 0)).toBe(true); if (what === 'kaperbrief') expect(B.nests!.some((n) => n.boss === a)).toBe(true); }
      if (out.caught) { caught++; expect(tie(B, a, b).spy).toEqual([a, B.year]); expect(motives(B, B.realms[b], B.realms[a], [[city(b), city(a)]], 0, tie(B, a, b)).some((m) => m.reason === 'spion')).toBe(true); }
    }
    expect(caught).toBeGreaterThan(0); expect([...got]).toEqual(expect.arrayContaining(['sabotage', 'kaperbrief']));
  });
  it('schweigen, wenn die Regel aus ist', () => {
    const B = fresh(), K = new Historian(B, G, POWERS.map((x) => x.id).filter((x) => x !== 'schatten'));
    B.nests = [];
    const L = []; for (let i = 0; i < 60; i++) L.push(...K.year());
    expect(L.some((e) => e.kind === 'pirat' || e.kind === 'spion')).toBe(false);
  });
});
