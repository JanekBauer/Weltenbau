import { describe, expect, it } from 'vitest';
import { Annals } from '../src/core/history/annals';
import { LAWS, TRAITS, type Person } from '../src/core/history/persons';
import type { Age, Series } from '../src/core/history/types';
import { LAW_TEXTS, houseRise, inLaws, lifeStory, mottoOf, traitText } from '../src/ui/lifetexts';

const who = (o: Partial<Person>) => ({ name: `P${o.id}`, sex: 0, house: 0, folk: 0, born: 100, kids: 0, at: 0, stats: [], traits: [], look: 0, ...o }) as Person;
const people = [who({ id: 1, born: 60, died: 130, sits: [[0, 90, 130]] }), who({ id: 2, dad: 1, mate: 3, wed: 125, died: 160, end: 'an Fieber', sits: [[0, 130, 160]] }), who({ id: 3, sex: 1, house: 1 }), who({ id: 4, dad: 2, born: 128, sits: [[0, 160]] })];
const A = { year: 180, people, cultures: [], realms: [], wars: [{ sides: [[0], [1]], start: 140 }, { sides: [[1], [0]], start: 150 }, { sides: [[0], [1]], start: 170 }] } as unknown as Age;
const series = { 'r0.leute': { from: 0, v: Array.from({ length: 40 }, (_, i) => 1000 + i * 100) }, 'r0.staedte': { from: 0, v: Array.from({ length: 40 }, (_, i) => 2 + Math.floor(i / 10)) } } as unknown as Series;
describe('Lebensläufe', () => {
  const N = new Annals(A);
  it('erzählen Geburt, Ehe, Herrschaft und Tod aus dem, was die Welt weiß', () => {
    const t = lifeStory(A, N, series, people[1]).join(' ');
    for (const s of ['im Jahr 100 zur Welt', 'als einziges bekanntes Kind von {p:1|P1}', 'Mit 25 Jahren heiratet er {p:3|P3} aus dem Haus {h:1}, ein Kind ist bekannt', 'Mit 30 Jahren kommt er im Jahr 130', 'als Kind von {p:1|P1}', 'zwei Kriege, einen davon beginnt er selbst', 'Auf ihn folgt {p:4|P4}', 'stirbt im Jahr 160 mit 60 Jahren an Fieber']) expect(t).toContain(s);
    expect(lifeStory(A, N, series, people[3]).join(' ')).not.toContain('stirbt');
  });
  it('zeigen Aufstieg und Ehen eines Hauses', () => {
    const l = houseRise(A, N, series, 0);
    expect(l[0]).toEqual([90, 2800]); expect(l.at(-1)![0]).toBe(180); expect(inLaws(N, 0)).toEqual([[1, 1]]); expect(houseRise(A, N, series, 1)).toEqual([]);
    expect(mottoOf({ id: 3, name: 'x' }, 's')).toBe(mottoOf({ id: 3, name: 'y' }, 's'));
  });
  it('erklären jedes Erbrecht und jeden Wesenszug', () => { expect(LAW_TEXTS.length).toBe(LAWS.length); TRAITS.forEach((_, i) => expect(traitText(i)).toMatch(/[+−]\d/)); });
});
