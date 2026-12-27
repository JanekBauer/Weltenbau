import { describe, expect, it } from 'vitest';
import { decree, giveCity, moveCity, paintFolk, paintRealm, placeCity, removeCity, settleEdit } from '../src/core/history/edit';
import { citiesOf } from '../src/core/history/politics';
import { FATES, fate, whyNot } from '../src/core/history/fate';
import { travel } from '../src/core/history/travel';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart, recordTo } from '../src/core/history/history';
import { addAge, rewind } from '../src/core/history/pack';
import { NO_CITY, NO_REALM, STEP, alive, type Age, type Happening, type Series, type Story } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { addFrame, decodeFile, encodeFile } from '../src/core/pack';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'volk', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const N = buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }), G = buildGround(S, W, N);
const tell = (years: number): Story => {
  const b = begin(G, W, defaultStart(S.n)), H = new Historian(b.now, G), series: Series = {}, log: Happening[] = [...b.log];
  let frames: Age[] = [structuredClone(b.now)];
  recordTo(series, b.now);
  while (b.now.year < years) { log.push(...H.year()); if (b.now.year % STEP === 0) recordTo(series, b.now); if (b.now.year % 50 === 0) frames = addAge(frames, structuredClone(b.now)); }
  return { t: W.t, now: b.now, log, series, frames };
};
const story = tell(700), fresh = () => structuredClone(story.now);
const sum = (a: ArrayLike<number>) => Array.from(a).reduce((x, y) => x + y, 0);

describe('Geschichte', () => {
  const A = story.now;
  it('verläuft mit demselben Startwert gleich', () => {
    const [a, b] = [tell(150), tell(150)];
    expect(a.log).toEqual(b.log);
    expect(a.now).toEqual(b.now);
  });
  it('lässt Städte, Reiche, Handel und Kriege entstehen', () => {
    expect(A.cities.filter(alive).length).toBeGreaterThan(40);
    expect(A.realms.filter(alive).length).toBeGreaterThan(5);
    expect(A.routes.some((r) => r.worth > 1)).toBe(true);
    expect(A.routes.some((r) => r.sea)).toBe(true);
    expect(A.wars.length).toBeGreaterThan(5);
  });
  it('gibt jedem Krieg einen Grund und jedem beendeten ein Ergebnis', () => {
    for (const w of A.wars) { expect(w.why.length).toBeGreaterThan(20); if (w.end !== undefined) expect(w.result).toBeTruthy(); }
  });
  it('hält alles stimmig: keine negativen Zahlen, Besitz nur bei lebenden Reichen und Städten', () => {
    for (let c = 0; c < S.n; c++) {
      expect(A.pop[c] >= 0 && Number.isFinite(A.pop[c])).toBe(true);
      if (A.home[c] !== NO_CITY) expect(alive(A.cities[A.home[c]])).toBe(true);
      if (A.owner[c] !== NO_REALM) expect(alive(A.realms[A.owner[c]])).toBe(true);
      if (G.wet[c]) expect(A.owner[c]).toBe(NO_REALM);
    }
    for (const c of A.cities.filter(alive)) { expect(c.pop).toBeGreaterThan(0); expect(alive(A.realms[c.realm])).toBe(true); expect(c.price.every((p) => p > 0 && Number.isFinite(p))).toBe(true); }
    for (const r of A.realms.filter(alive)) { expect(sum(r.strata)).toBeCloseTo(1, 5); expect(A.cities[r.capital].realm).toBe(r.id); }
  });
  it('schreibt die Werte für Diagramme von Anfang an mit', () => {
    const s = story.series, n = 700 / STEP;
    for (const k of ['rasse.0', 'schicht.0', 'ware.0', 'preis.0', 'staedte', 'kriege']) expect((s[k].from + s[k].v.length) - 1).toBe(n);
    const all = (key: string) => sum(Object.entries(s).filter(([k]) => k.startsWith(key)).map(([, l]) => l.v.at(-1)!));
    expect(all('rasse.') / all('schicht.')).toBeCloseTo(1, 1);
  });
  it('verwendet in der Chronik nur gültige Verweise', () => {
    for (const e of story.log) for (const [, k, id] of e.text.matchAll(/\{(\w):(\d+)\}/g)) expect((k === 'r' ? A.realms : k === 'c' ? A.cities : k === 'k' ? A.cultures : A.faiths)[+id]).toBeDefined();
  });
  it('kommt mit einer Welt ohne Land und ohne Rassen zurecht', () => {
    const o = defaultStart(S.n); o.races.forEach((r) => { r.on = false; });
    const b = begin(G, W, o), H = new Historian(b.now, G);
    for (let i = 0; i < 20; i++) H.year();
    expect(b.now.cities).toHaveLength(0);
  });
});

describe('Geschichte in der Datei', () => {
  it('übersteht Sichern und Öffnen samt Zeitleiste', async () => {
    const back = (await decodeFile(await encodeFile(W, addFrame([], W), story))).story!;
    expect(back.log).toEqual(story.log);
    expect(back.now.year).toBe(700);
    expect(back.now.owner).toEqual(story.now.owner);
    expect(back.now.home).toEqual(story.now.home);
    expect(sum(back.now.pop) / sum(story.now.pop)).toBeCloseTo(1, 2);
    expect(back.now.cities.length).toBe(story.now.cities.length);
    expect(back.frames.map((f) => f.year)).toEqual(story.frames.map((f) => f.year));
    const H = new Historian(back.now, G);
    for (let i = 0; i < 10; i++) H.year();
    expect(back.now.year).toBe(710);
  });
  it('schneidet beim Zurückspulen die spätere Zeit ab', () => {
    const past = rewind({ ...story, now: story.frames[4] }, STEP), y = past.now.year;
    expect(past.log.every((e) => e.year <= y)).toBe(true);
    expect(past.frames.every((f) => f.year <= y)).toBe(true);
    for (const l of Object.values(past.series)) expect((l.from + l.v.length - 1) * STEP).toBeLessThanOrEqual(y);
  });
});

describe('Von Hand', () => {
  it('malt Reiche und Völker, und das Gemalte bleibt', () => {
    const A = fresh(), [a, b] = A.realms.filter(alive), cap = A.cities[b.capital], at = S.at(cap.cell);
    paintRealm(A, G, at, 600, a.id); settleEdit(A, G);
    expect(A.owner[cap.cell]).toBe(a.id);
    expect(A.cities[cap.id].realm).toBe(a.id);
    const H = new Historian(A, G); H.year();
    expect(A.owner[cap.cell]).toBe(a.id);
    paintFolk(A, G, at, 500, 1);
    expect(A.folk[cap.cell]).toBe(1);
    expect(cap.culture).toBe(1);
  });
  it('setzt, versetzt, verschenkt und entfernt Städte', () => {
    const A = fresh(), cell = Array.from(G.land).find((c) => A.cities.every((t) => t.cell !== c) && A.owner[c] !== NO_REALM)!;
    const c = placeCity(A, G, cell); settleEdit(A, G);
    expect(A.home[cell]).toBe(c.id);
    const other = Array.from(G.land).find((x) => A.cities.every((t) => t.cell !== x))!;
    moveCity(A, G, c.id, other); settleEdit(A, G);
    expect(A.home[other]).toBe(c.id);
    giveCity(A, c.id, -1); settleEdit(A, G);
    expect(A.realms.at(-1)!.capital).toBe(c.id);
    removeCity(A, c.id); settleEdit(A, G);
    expect(alive(A.realms.at(-1)!)).toBe(false);
    const H = new Historian(A, G);
    for (let i = 0; i < 30; i++) H.year();
  });
  it('erklärt Krieg und schließt Frieden und Verträge', () => {
    const A = fresh(), [a, b] = A.realms.filter(alive), wars = A.wars.length;
    decree(A, 'frieden', a.id, b.id);
    expect(decree(A, 'krieg', a.id, b.id).length).toBeGreaterThan(0);
    expect(A.wars.length).toBe(wars + 1);
    expect(A.wars.at(-1)!.why).toContain('Weltenbauer');
    decree(A, 'frieden', a.id, b.id);
    expect(A.wars.at(-1)!.end).toBe(A.year);
    decree(A, 'bund', a.id, b.id);
    expect(Object.values(A.ties).some((t) => t.pact === 'bund' && t.since === A.year)).toBe(true);
  });
});

describe('Schicksal', () => {
  const at = (A: Age) => A.cities.filter((c) => alive(c) && A.realms[c.realm].capital !== c.id && citiesOf(A, c.realm).length > 3)[0];
  it('lässt jedes Ereignis geschehen, wirken und weitererzählen', () => {
    for (const { id } of FATES) {
      const A = fresh(), c = at(A), before = { pop: sum(A.pop) + sum(A.cities.filter(alive).map((x) => x.pop)), tech: A.cultures[c.culture].tech, realm: c.realm };
      expect(whyNot(A, G, id, c.cell), id).toBeUndefined();
      const log = fate(A, G, id, c.cell), after = sum(A.pop) + sum(A.cities.filter(alive).map((x) => x.pop));
      expect(log.length, id).toBeGreaterThan(0);
      if (['vulkan', 'beben', 'duerre'].includes(id)) expect(after, id).toBeLessThan(before.pop);
      if (id === 'vulkan') { expect(alive(A.cities[c.id])).toBe(false); expect(A.home.includes(c.id)).toBe(false); }
      if (id === 'ernte') expect(after).toBeGreaterThan(before.pop);
      if (id === 'erfindung') expect(A.cultures[c.culture].tech).toBeGreaterThan(before.tech);
      if (id === 'aufstand') expect(A.cities[c.id].realm).not.toBe(before.realm);
      if (id === 'eroberer') expect(A.realms[before.realm].ruler.war).toBe(1);
      const H = new Historian(A, G);
      for (let i = 0; i < 15; i++) H.year();
      expect(A.cities.every((x) => Number.isFinite(x.pop)), id).toBe(true);
    }
  });
  it('sagt, warum es nicht geht', () => {
    const A = fresh();
    expect(whyNot(A, G, 'vulkan', G.wet.indexOf(1))).toMatch(/Land/);
  });
});

describe('Reise', () => {
  const A = story.now, towns = A.cities.filter(alive);
  it('findet zusammenhängende Wege, mit Schiff nie langsamer als ohne', () => {
    let land = 0, sea = 0;
    for (let i = 1; i < 14; i++) {
      const [a, b] = [towns[0].cell, towns[i].cell], ship = travel(A, G, a, b, { ride: 0, ship: true }), dry = travel(A, G, a, b, { ride: 0, ship: false })!;
      expect(ship).toBeTruthy();
      const j = ship!;
      expect([j.cells[0], j.cells.at(-1)]).toEqual([a, b]);
      for (let k = 1; k < j.cells.length; k++) expect(S.nb.slice(S.off[j.cells[k - 1]], S.off[j.cells[k - 1] + 1])).toContain(j.cells[k]);
      expect(j.stops.map((x) => x.day)).toEqual(j.stops.map((x) => x.day).sort((x, y) => x - y));
      if (dry) { land++; expect(dry.cells.some((c) => G.wet[c])).toBe(false); expect(j.days).toBeLessThanOrEqual(dry.days + 1e-6); expect(travel(A, G, a, b, { ride: 1, ship: false })!.days).toBeLessThan(dry.days); }
      if (j.seaKm > 0) { sea++; expect(j.stops.filter((x) => x.what === 'ablegen').length).toBe(j.stops.filter((x) => x.what === 'landen').length); }
    }
    expect(land).toBeGreaterThan(0); expect(sea).toBeGreaterThan(0);
  });
});

describe('Alte Fallen', () => {
  it('übersteht Eingriffe, während Städte unter Wasser liegen', () => {
    const A = fresh(), port = A.cities.filter((c) => alive(c) && c.port).slice(0, 6), wet = G.wet.slice();
    for (const c of port) wet[c.cell] = 1;
    settleEdit(A, { ...G, wet, land: G.land.filter((c) => !wet[c]) });
    expect(A.routes.every((r) => r.cells.length < S.n)).toBe(true);
    expect(port.some((c) => A.home.includes(c.id))).toBe(false);
  });
  it('malt kein Land für ein untergegangenes Reich', () => {
    const A = fresh(), dead = A.realms.find((r) => !alive(r))!, c = A.cities.find(alive)!, was = c.realm;
    paintRealm(A, G, S.at(c.cell), 500, dead.id);
    expect(c.realm).toBe(was);
  });
});
