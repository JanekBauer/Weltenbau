import { describe, expect, it } from 'vitest';
import { townsOf } from '../src/core/history/provinces';
import { decree, giveCity, moveCity, paintFolk, paintRealm, placeCity, removeCity, settleEdit } from '../src/core/history/edit';
import { citiesOf, grip } from '../src/core/history/politics';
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
import { KLUG, LEIB } from '../src/core/history/persons';
import { plain } from '../src/ui/storytext';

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
  it('lässt ein zu großes Reich unter einem schwachen Herrscher unruhig werden', () => {
    const unrest = (wise: number) => {
      const B = fresh(), r = B.realms.filter(alive).reduce((a, b) => (b.cities > a.cities ? b : a));
      for (const c of B.cities) if (alive(c) && c.id % 3) { c.realm = r.id; c.under = [[B.year, r.id]]; c.unrest = 0.3; }
      // Stirbt der Herrscher in diesem Jahr oder regiert jemand für ihn, zählen andere Werte
      const p = B.people!.find((q) => q.id === r.ruler.id)!; p.born = B.year - Math.round(B.races[B.cultures[p.folk].race].life * 0.4); p.stats[LEIB] = 1; p.stats[KLUG] = wise; r.tired = 0;
      r.ruler = { ...r.ruler, wise, born: p.born, regent: undefined };
      new Historian(B, G).year();
      const own = citiesOf(B, r.id);
      expect(own.length > grip(B, r)).toBe(true);
      return sum(own.map((c) => c.unrest)) / own.length;
    };
    expect(unrest(0)).toBeGreaterThan(unrest(1) + 0.01);
  });
  it('schreibt die Werte für Diagramme von Anfang an mit', () => {
    const s = story.series, n = 700 / STEP;
    for (const k of ['rasse.0', 'schicht.0', 'ware.0', 'preis.0', 'staedte', 'kriege']) expect((s[k].from + s[k].v.length) - 1).toBe(n);
    const all = (key: string) => sum(Object.entries(s).filter(([k]) => k.startsWith(key)).map(([, l]) => l.v.at(-1)!));
    expect(all('rasse.') / all('schicht.')).toBeCloseTo(1, 1);
  });
  it('verwendet in der Chronik nur gültige Verweise', () => {
    for (const e of story.log) {
      for (const [, k, id] of e.text.matchAll(/\{([rckfh]):(\d+)\}/g)) expect((k === 'r' ? A.realms : k === 'c' ? A.cities : k === 'k' ? A.cultures : k === 'h' ? A.houses! : A.faiths)[+id]).toBeDefined();
      for (const [, id, name] of e.text.matchAll(/\{p:(\d+)\|([^}]*)\}/g)) { expect(+id).toBeLessThan(A.next!); expect(name).toBeTruthy(); }
      expect(plain(A, e.text)).not.toMatch(/[{}|]|undefined|Unbekannt|\.\./);
    }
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
    // Ohne Kriege und Aufstände, sonst könnte die Stadt gleich wieder verloren gehen
    const H = new Historian(A, G, ['leute', 'staedte', 'wirtschaft']); H.year();
    expect(A.owner[cap.cell]).toBe(a.id);
    paintFolk(A, G, at, 500, 1);
    // Ein Volk, das es nach Rückgängig nicht mehr gibt, malt nichts
    const before = A.folk.slice(); paintFolk(A, G, at, 500, A.cultures.length + 3); expect(A.folk).toEqual(before);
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
  // Piraten brauchen eine Küste, alles andere geschieht überall
  const at = (A: Age, id?: string) => A.cities.filter((c) => alive(c) && (id !== 'piraten' || G.coast[c.cell]) && A.realms[c.realm].capital !== c.id && citiesOf(A, c.realm).length > 3)[0];
  it('lässt jedes Ereignis geschehen, wirken und weitererzählen', () => {
    for (const { id } of FATES) {
      const A = fresh(), c = at(A, id), before = { pop: sum(A.pop) + sum(A.cities.filter(alive).map((x) => x.pop)), tech: A.cultures[c.culture].tech, realm: c.realm };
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
    // Ferne Ziele quer durch die Welt und nahe im selben Reich, sonst hängt es am Zufall, ob ein Landweg dabei ist
    const near = towns.flatMap((t) => { const o = towns.find((c) => c.realm === t.realm && c.id !== t.id); return o ? [[t.cell, o.cell]] : []; }).slice(0, 6);
    for (const [a, b] of [...towns.slice(1, 14).map((t) => [towns[0].cell, t.cell]), ...near]) {
      const ship = travel(A, G, a, b, { ride: 0, ship: true }), dry = travel(A, G, a, b, { ride: 0, ship: false })!;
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

/** Regeln, die in jedem Stand gelten müssen, egal was vorher geschah */
function broken(A: Age): string[] {
  const o: string[] = [], C = A.cities, R = A.realms, cells = C.filter(alive).map((c) => c.cell), open = A.wars.filter((w) => w.end === undefined);
  if (C.some((c) => alive(c) && !(c.pop >= 0 && Number.isFinite(c.wealth + c.unrest + c.rural)))) o.push('Zahlen einer Stadt');
  if (C.some((c) => alive(c) && !(R[c.realm] && alive(R[c.realm])))) o.push('Stadt ohne Reich');
  if (R.some((r) => alive(r) && !(alive(C[r.capital]) && C[r.capital].realm === r.id))) o.push('Reich ohne Hauptstadt');
  if (R.some((r) => alive(r) && !Number.isFinite(r.pop + r.gold + r.army + r.tired))) o.push('Zahlen eines Reichs');
  if (new Set(cells).size !== cells.length) o.push('Zwei Städte an einem Ort');
  if (A.owner.some((r) => r !== NO_REALM && !alive(R[r]))) o.push('Land eines toten Reichs');
  if (A.home.some((c) => c !== NO_CITY && !alive(C[c]))) o.push('Umland einer toten Stadt');
  if (A.routes.some((r) => !alive(C[r.a]) || !alive(C[r.b]))) o.push('Weg zu einer toten Stadt');
  if (open.some((w) => w.sides[0].some((r) => w.sides[1].includes(r)))) o.push('Krieg gegen sich selbst');
  if (open.some((w) => w.sides[0].some((a) => w.sides[1].some((b) => A.ties[a < b ? `${a}-${b}` : `${b}-${a}`]?.pact === 'bund')))) o.push('Krieg unter Verbündeten');
  for (const p of A.provinces ?? []) if (alive(p)) {
    const seat = C[p.seat], own = townsOf(A, p.id);
    if (!own.includes(seat)) o.push('Provinz ohne Hauptort'); else if (own.some((c) => c.realm !== seat.realm)) o.push('Provinz in zwei Reichen');
  }
  if (C.some((c) => alive(c) && !(c.prov !== undefined && alive(A.provinces![c.prov])))) o.push('Stadt ohne Provinz');
  return o;
}
describe('Eingriffe hintereinander', () => {
  let r = 7;
  const dice = (n: number) => { r = (r * 1103515245 + 12345) % 2147483648; return Math.floor((r / 2147483648) * n); }, any = <T,>(a: T[]) => a[dice(a.length)];
  const town = (A: Age) => any(A.cities.filter(alive)), realm = (A: Age) => any(A.realms.filter(alive)), pair = (A: Age) => { const a = realm(A); return [a.id, any(A.realms.filter((x) => alive(x) && x !== a))?.id ?? -1]; };
  const free = (A: Age, g: typeof G) => any(Array.from(g.land).filter((c) => !A.cities.some((x) => alive(x) && x.cell === c)));
  const orders = (['krieg', 'frieden', 'bund', 'handel', 'trennen'] as const).map((what): [string, (A: Age, g: typeof G) => void] => [what, (A) => { const [a, b] = pair(A); if (b >= 0) decree(A, what, a, b); }]);
  const jobs: [string, (A: Age, g: typeof G) => void][] = [
    ['Reich malen', (A, g) => paintRealm(A, g, S.at(town(A).cell), 900, realm(A).id)], ['Land freigeben', (A, g) => paintRealm(A, g, S.at(town(A).cell), 900, NO_REALM)],
    ['Volk malen', (A, g) => paintFolk(A, g, S.at(town(A).cell), 900, dice(A.cultures.length))], ['Volk auslöschen', (A, g) => paintFolk(A, g, S.at(town(A).cell), 900, 255)],
    ['Gründen', (A, g) => { placeCity(A, g, free(A, g)); }], ['Versetzen', (A, g) => moveCity(A, g, town(A).id, free(A, g))], ['Entfernen', (A) => removeCity(A, town(A).id)],
    ['Verschenken', (A) => giveCity(A, town(A).id, realm(A).id)], ['Eigenes Reich', (A) => giveCity(A, town(A).id, -1)], ['Hauptstadt weg', (A) => removeCity(A, realm(A).capital)],
    ...orders, ...FATES.map((f): [string, (A: Age, g: typeof G) => void] => [f.name, (A, g) => { const c = town(A).cell; if (!whyNot(A, g, f.id, c)) fate(A, g, f.id, c); }]),
    ['Jahre', (A, g) => { const H = new Historian(A, g); for (let i = 0; i < 12; i++) H.year(); }],
  ];
  it('lassen in keiner Reihenfolge einen kaputten Stand zurück', () => {
    const wrong = new Set<string>();
    for (const [n1, a] of jobs) {
      const A = fresh();
      for (const [n2, b] of jobs) {
        for (const job of [a, b]) { job(A, G); settleEdit(A, G); }
        const now = broken(A);
        new Historian(A, G).year();
        for (const x of [...now, ...broken(A).map((t) => `${t} ein Jahr später`)]) wrong.add(`${n1}, ${n2}: ${x}`);
        if (!A.realms.some(alive)) break;
      }
    }
    expect([...wrong].slice(0, 12)).toEqual([]);
  }, 60000);
  it('überstehen auch, dass das Meer steigt und fällt', () => {
    const wrong = new Set<string>(), A = fresh();
    for (const [i, sea] of [120, 0, 400, -200, 60].entries()) {
      const g = buildGround(S, { ...W, sea: W.sea + sea }, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea + sea, params: W.climate }));
      for (const [n, job] of jobs) { if (!A.cities.some(alive)) break; job(A, g); settleEdit(A, g); new Historian(A, g).year(); for (const x of broken(A)) wrong.add(`Meer ${i}, ${n}: ${x}`); }
    }
    expect([...wrong].slice(0, 12)).toEqual([]);
  }, 60000);
});
