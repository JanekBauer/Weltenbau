import { describe, expect, it } from 'vitest';
import { annals } from '../src/core/history/annals';
import { bury, courtYear, ensure, fits, kill, mourn, succeed } from '../src/core/history/dynasty';
import { bear, crownPerson, endLife, foundHouse, marry, shape } from '../src/core/history/edit';
import { buildGround } from '../src/core/history/ground';
import { Historian, begin, defaultStart } from '../src/core/history/history';
import { addAge, rewind } from '../src/core/history/pack';
import { AELTESTE, TEILUNG, TRAITS, WAHL, addPerson, addTrait, ageOf, bonus, calledOf, dropTrait, grown, heirs, inherits, kin, kinWord, lifeOf, living, mateOf, person, rulerOf, score, seatOf, type Person } from '../src/core/history/persons';
import { citiesOf } from '../src/core/history/politics';
import { Teller } from '../src/core/history/teller';
import { STEP, alive, type Age, type Happening, type Story } from '../src/core/history/types';
import { buildNature } from '../src/core/nature';
import { addFrame, decodeFile, encodeFile } from '../src/core/pack';
import { buildSphere } from '../src/core/sphere';
import { createWorld, driftStep } from '../src/core/tectonics';
import { plain, renameIn } from '../src/ui/storytext';
import { CARD, arrange } from '../src/ui/treeview';

const S = buildSphere(8000), W = createWorld(S, 'Probe', 'haus', { layout: 'pangaea', land: 0.34, plates: 10, mountains: 1, prehistory: 0 });
for (let i = 0; i < 20; i++) driftStep(S, W);
const G = buildGround(S, W, buildNature(S, { cells: S.n, seed: W.seed, f: W.f, sea: W.sea, params: W.climate }));
const tell = (years: number): Story => {
  const b = begin(G, W, defaultStart(S.n)), H = new Historian(b.now, G), log: Happening[] = [...b.log], dead: Person[] = [];
  let frames: Age[] = [structuredClone(b.now)];
  while (b.now.year < years) { log.push(...H.year()); if (b.now.year % 25 === 0) { dead.push(...bury(b.now)); frames = addAge(frames, structuredClone(b.now)); } }
  return { t: W.t, now: b.now, log, dead, series: {}, frames };
};
const story = tell(600), fresh = () => structuredClone(story.now);
const thrones = (A: Age) => A.realms.filter((r) => alive(r) && inherits(r.gov)).sort((a, b) => b.cities - a.cities);

describe('Herrscherhäuser', () => {
  const A = story.now, N = annals(story, A);
  it('setzen auf jeden Thron genau eine lebende Person', () => {
    const seats = A.realms.filter(alive).map((r) => { const p = rulerOf(A, r)!; expect(living(p)).toBe(true); expect(seatOf(A, p)).toBe(r); expect(p.at).toBe(r.id); expect(r.ruler.name).toBe(calledOf(p)); expect(r.ruler.house).toBe(A.houses![p.house].name); return p.id; });
    expect(new Set(seats).size).toBe(seats.length);
    for (const p of A.people!) if (seatOf(A, p)) expect(seats).toContain(p.id);
    // Fällt ein Regent erst nach dem Hofjahr in einer Schlacht, rückt im nächsten Hofjahr der nächste nach
    const B = fresh();
    B.year++; courtYear(B, G, new Teller(B));
    for (const r of B.realms.filter(alive)) if (!grown(B, rulerOf(B, r)!)) expect(living(person(B, r.ruler.regent))).toBe(true);
  });
  it('kennen für jeden Thron die Reihe der Herrscher', () => {
    for (const r of A.realms) {
      const list = N.reigns(r.id);
      expect(list.length).toBeGreaterThan(0);
      // Lücken gibt es nur, wo ein Reich unterging und später wiederkam
      for (let i = 1; i < list.length; i++) {
        const end = list[i - 1].to ?? A.year, gap = list[i].from - end;
        expect(gap).toBeGreaterThanOrEqual(0);
        if (gap > 1) expect(story.log.some((e) => e.year === end && e.realms.includes(r.id) && new RegExp(`\\{r:${r.id}\\} (geht (nach|in)|schließt sich|nach .* Das Land gehört|bestanden|verschwindet)`).test(e.text))).toBe(true);
      }
      if (alive(r)) expect(list.at(-1)!.p.id).toBe(r.ruler.id);
    }
  });
  it('halten Verwandtschaft und Ehen stimmig', () => {
    for (const p of N.all.values()) {
      for (const x of [N.get(p.dad), N.get(p.mom)]) if (x) { expect(p.born - x.born).toBeGreaterThan(lifeOf(A, x) * 0.2); if (x.died !== undefined) expect(p.born).toBeLessThanOrEqual(x.died + 1); }
      const m = N.get(p.mate);
      if (m) { expect(kin(p, m)).toBe(0); if (living(p) && living(m)) expect(m.mate).toBe(p.id); }
      expect(p.stats.every((v) => v >= 0 && v <= 1)).toBe(true);
      for (const i of p.traits) expect(p.traits).not.toContain(TRAITS[i].not);
    }
    expect(A.people!.every(living)).toBe(true);
    expect(story.dead!.every((p) => p.died! <= A.year)).toBe(true);
  });
  it('bleiben überschaubar und erzählen von Hochzeiten, Erben, Intrigen und Helden', () => {
    expect(A.people!.length).toBeLessThan(600);
    const kinds = (k: string) => story.log.filter((e) => e.kind === k).length;
    for (const k of ['familie', 'intrige', 'held', 'herrscher']) expect(kinds(k)).toBeGreaterThan(10);
    expect(story.log.some((e) => e.text.includes('heiratet'))).toBe(true);
  });
  it('vererben die Krone nach dem Recht des Reichs', () => {
    const B = fresh(), r = thrones(B).find((x) => B.people!.filter((p) => kin(p, rulerOf(B, x)!) === 1).length > 1)!, king = rulerOf(B, r)!, kids = B.people!.filter((p) => kin(p, king) === 1 && !p.bast).sort((a, b) => a.born - b.born);
    Object.assign(r, { law: 0, line: 0 });
    expect(heirs(B, r, king)[0].born).toBe(kids[0].born);
    r.line = 2;
    const girl = kids.find((p) => p.sex === 1);
    if (girl) expect(heirs(B, r, king)[0].id).toBe(girl.id);
    r.law = AELTESTE;
    const old = heirs(B, r, king)[0], own = B.people!.filter((p) => living(p) && p !== king && p.house === king.house && grown(B, p) && kin(p, king));
    if (own.length) expect(old.born).toBe(Math.min(...own.map((p) => p.born)));
    r.law = WAHL;
    expect(heirs(B, r, king).length).toBeGreaterThan(1);
  });
  it('teilen ein Reich unter den Kindern, wenn das Recht es so will', () => {
    let split = 0;
    for (let i = 0; i < 12 && !split; i++) {
      const B = fresh(), T = new Teller(B), r = thrones(B)[0], king = rulerOf(B, r)!;
      r.law = TEILUNG; r.gov = 2; B.dice += i * 977;
      for (let k = 0; k < 2; k++) addPerson(B, T, { folk: king.folk, house: king.house, born: Math.round(B.year - lifeOf(B, king) * 0.3), at: r.id, [king.sex ? 'mom' : 'dad']: king });
      const n = B.realms.length, cities = citiesOf(B, r.id).length;
      kill(B, king, 'im Test'); succeed(B, G, T, r);
      if (B.realms.length > n && T.log.some((e) => e.text.includes('geteilt'))) { split++; const q = B.realms[n]; expect(citiesOf(B, q.id).length + citiesOf(B, r.id).length).toBeLessThanOrEqual(cities); expect(rulerOf(B, q)!.house).toBe(king.house); expect(rulerOf(B, q)).not.toBe(rulerOf(B, r)); }
    }
    expect(split).toBe(1);
  });
  it('besetzen den Thron auch dann neu, wenn die ganze Familie stirbt', () => {
    const B = fresh(), T = new Teller(B), r = thrones(B)[0], was = rulerOf(B, r)!.house;
    for (const p of B.people!) if (p.house === was || kin(p, rulerOf(B, r)!)) kill(B, p, 'im Test');
    mourn(B, G, T);
    for (const q of B.realms.filter(alive)) expect(living(rulerOf(B, q))).toBe(true);
    expect(rulerOf(B, r)!.house).not.toBe(was);
    const H = new Historian(B, G);
    for (let i = 0; i < 20; i++) H.year();
  });
});

describe('Herrscherhäuser in der Datei', () => {
  it('überstehen Sichern und Öffnen samt den Verstorbenen', async () => {
    const back = (await decodeFile(await encodeFile(W, addFrame([], W), story))).story!;
    expect(back.dead!.map((p) => [p.id, p.name, p.died])).toEqual(story.dead!.map((p) => [p.id, p.name, p.died]));
    expect(back.now.houses).toHaveLength(story.now.houses!.length);
    expect(back.now.people!.map((p) => p.id)).toEqual(story.now.people!.map((p) => p.id));
  });
  it('vergessen beim Zurückspulen alle, die erst später sterben', () => {
    const now = story.frames[6], past = rewind({ ...story, now }, STEP), M = annals(past, now);
    expect(past.dead!.length).toBeGreaterThan(0);
    expect(past.dead!.every((p) => p.died! <= now.year)).toBe(true);
    for (const r of now.realms.filter(alive)) expect(M.reigns(r.id).at(-1)!.p.id).toBe(r.ruler.id);
  });
  it('entstehen in Welten aus der Zeit davor von selbst', () => {
    const B = fresh();
    delete B.people; delete B.houses; delete B.next;
    for (const r of B.realms) { delete r.ruler.id; delete r.ruler.regent; delete r.ruler.got; delete r.names; }
    const names = B.realms.filter(alive).map((r) => [r.ruler.name.replace(/ [IVXL]+\.$/, ''), r.ruler.house, r.ruler.born, r.ruler.since]);
    for (const r of B.realms) r.ruler.name = r.ruler.name.replace(/ [IVXL]+\.$/, '');
    ensure(B);
    expect(B.realms.filter(alive).map((r) => [r.ruler.name, r.ruler.house, r.ruler.born, r.ruler.since])).toEqual(names);
    const H = new Historian(B, G);
    for (let i = 0; i < 30; i++) H.year();
    for (const r of B.realms.filter(alive)) expect(living(rulerOf(B, r))).toBe(true);
  });
});

describe('Herrscherhäuser von Hand', () => {
  const adult = (B: Age, test: (p: Person) => boolean) => B.people!.find((p) => living(p) && grown(B, p) && test(p))!;
  it('verheiraten, Kinder bekommen und ein eigenes Haus gründen', () => {
    const B = fresh(), p = adult(B, (x) => !mateOf(B, x) && !seatOf(B, x) && x.at >= 0), q = B.people!.find((x) => fits(B, p, x));
    marry(B, p.id, q?.id);
    expect(mateOf(B, p)).toBeDefined();
    expect(mateOf(B, mateOf(B, p)!)).toBe(p);
    const n = p.kids; bear(B, p.id);
    expect(p.kids).toBe(n + 1);
    const c = B.people!.at(-1)!;
    expect(kinWord(c, p)).toMatch(/Sohn|Tochter/);
    foundHouse(B, p.id, 'Neuanfang');
    expect(B.houses!.at(-1)!.name).toBe('Neuanfang');
    expect([p.house, c.house]).toEqual([B.houses!.length - 1, B.houses!.length - 1]);
  });
  it('setzen auf den Thron und lassen sterben, der Thron bleibt nie leer', () => {
    const B = fresh(), free = (id: number) => adult(B, (x) => !seatOf(B, x) && x.at === id), r = thrones(B).find((q) => free(q.id))!, r2 = thrones(B).find((q) => q !== r)!, p = free(r.id);
    crownPerson(B, r.id, p.id);
    expect(rulerOf(B, r)).toBe(p);
    // Wer von einem Thron auf einen anderen wechselt, lässt den ersten nicht verwaist zurück
    crownPerson(B, r2.id, p.id);
    expect(rulerOf(B, r2)).toBe(p);
    expect(living(rulerOf(B, r))).toBe(true);
    expect(rulerOf(B, r)).not.toBe(p);
    const log = endLife(B, G, p.id);
    expect(living(p)).toBe(false);
    // Erbt ein anderer Herrscher, gehen die Reiche ineinander auf
    if (alive(r2)) expect(living(rulerOf(B, r2))).toBe(true);
    expect(log[0].text).toContain('stirbt');
  });
  it('übernehmen geänderte Werte ins Amt und lassen sich umbenennen', () => {
    const B = fresh(), r = thrones(B).find((x) => grown(B, rulerOf(B, x)!))!, p = rulerOf(B, r)!;
    shape(B, p.id, (x) => { x.stats[0] = 1; x.name = 'Testerich'; });
    expect(r.ruler.war).toBe(1);
    expect(r.ruler.name).toContain('Testerich');
    const old = { text: `{p:${p.id}|Alt II.} lebt. {p:${p.id + 1}|Alt II.}.` }, log = [old];
    renameIn(log, p.id, 'Neu $& II.');
    expect(old.text).toContain('|Alt II.} lebt');
    expect(plain(B, log[0].text)).toBe('Neu $& II. lebt. Alt II.');
  });
  it('rechnen Werte in Zuschläge um, und Wesenszüge heben sich auf', () => {
    expect([0, 0.5, 1].map(score)).toEqual([3, 11, 18]);
    expect([0, 0.5, 1].map(bonus)).toEqual([-4, 0, 4]);
    const p = structuredClone(story.now.people![0]); p.traits = []; p.stats = p.stats.map(() => 0.5);
    addTrait(p, 0); addTrait(p, 1);
    expect(p.traits).toEqual([1]);
    dropTrait(p, 1);
    p.stats.forEach((v) => expect(v).toBeCloseTo(0.5, 9));
  });
  it('ruhen im Handbetrieb, solange nichts angehakt ist', () => {
    const B = fresh(), was = JSON.stringify(B.people);
    courtYear(B, G, new Teller(B), () => false);
    expect(JSON.stringify(B.people)).toBe(was);
  });
});

describe('Stammbaum', () => {
  it('zeigt jede Person einmal, ohne Überlappung, Eltern auf halber Höhe ihrer Kinder', () => {
    const N = annals(story, story.now), big = story.now.houses!.map((h) => h.id).sort((a, b) => N.members(b).length - N.members(a).length)[0], all = N.members(big);
    const roots = all.filter((p) => N.get(p.dad)?.house !== big && N.get(p.mom)?.house !== big), a = arrange(roots, new Set(all.map((p) => p.id)), (p) => N.kidsOf(p));
    expect(new Set(a.boxes.map((b) => b.p.id)).size).toBe(a.boxes.length);
    expect(a.boxes.length).toBeGreaterThan(20);
    const cols = new Map<number, number[]>();
    for (const b of a.boxes) { cols.set(b.x, [...(cols.get(b.x) ?? []), b.y]); if (b.kids.length) expect(b.y).toBeCloseTo((b.kids[0].y + b.kids.at(-1)!.y) / 2, 6); expect(b.x + CARD.w).toBeLessThanOrEqual(a.width); expect(b.y + CARD.h).toBeLessThanOrEqual(a.height + 0.01); }
    for (const ys of cols.values()) { ys.sort((x, y) => x - y); for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(CARD.h); }
    const shut = arrange(roots, new Set(), (p) => N.kidsOf(p));
    expect(shut.boxes.reduce((n, b) => n + b.more, 0)).toBeGreaterThan(0);
  });
  it('kennt das Alter von Lebenden und Toten', () => {
    const p = story.dead![0];
    expect(ageOf(story.now, p)).toBe(p.died! - p.born);
  });
});
