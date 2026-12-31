import { describe, expect, it } from 'vitest';
import { FATES, REACH, foresee } from '../src/core/history/fate';
import type { Ground } from '../src/core/history/ground';
import type { Age } from '../src/core/history/types';
import { Biome as B } from '../src/core/land';
import { buildSphere } from '../src/core/sphere';
import { FATE_EARTH } from '../src/ui/fatetexts';
import { ideas } from '../src/ui/ideas';
import { diary, span, supplies, tripLike } from '../src/ui/triptexts';

describe('Reisetagebuch', () => {
  const biome = [B.Steppe, B.Steppe, B.Wueste, B.Steppe, B.Steppe, B.Auto, B.Auto, B.Laubwald], wet = [0, 0, 0, 0, 0, 1, 1, 0], G = { biome, wet } as unknown as Ground;
  it('fasst gleiche Landschaft zusammen und lässt keinen Tag aus', () => {
    const j = { cells: [0, 1, 2, 3, 4, 5, 6, 7], when: [0, 4, 4.3, 4.6, 9, 12, 18, 24] }, l = diary(G, j, (c) => (c === 1 || c === 4 ? [77] : []));
    expect(l.map((x) => x.kind)).toEqual([B.Steppe, B.Meer, B.Laubwald]);
    expect(l[0].from).toBe(0); expect(l.at(-1)!.to).toBe(24); for (let i = 1; i < l.length; i++) expect(l[i].from).toBe(l[i - 1].to);
    expect(l.flatMap((x) => x.seen)).toEqual([77]);
  });
  it('beschreibt dieselbe Landschaft beim zweiten Mal nur kurz', () => { const H = { biome: [B.Steppe, B.Wueste, B.Steppe], wet: [0, 0, 0] } as unknown as Ground; expect(diary(H, { cells: [0, 1, 2], when: [0, 6, 12] }).at(-1)!.text).toBe('Wieder Steppe.'); });
  it('kommt mit einem einzigen Schritt zurecht', () => { expect(diary(G, { cells: [0], when: [0] })).toHaveLength(1); expect(span(0, 0)).toBe('Tag 1'); expect(span(2.2, 5.5)).toBe('Tag 3 bis 6'); });
  it('rechnet Proviant für die längste Strecke ohne Stadt', () => {
    const at = (day: number, city?: number) => ({ day, what: 'stadt' as const, cell: 0, ...(city === undefined ? {} : { city }) });
    expect(supplies({ days: 20, stops: [{ ...at(0), what: 'start' }, at(2, 1), at(8), at(13, 2), { ...at(14), what: 'ziel' }] })).toContain('Ab Tag 3 kommt 11 Tage lang keine Stadt');
    expect(supplies({ days: 1, stops: [{ ...at(0), what: 'start' }, { ...at(1), what: 'ziel' }] })).toContain('kleiner Beutel');
    expect(tripLike(800)).toContain('Jakobsweg'); expect(tripLike(50)).toBe('');
  });
});
describe('Schicksal und Ideen', () => {
  it('nennen zu jedem Schicksal die Erde und sagen Folgen voraus, ohne etwas zu ändern', () => {
    for (const f of FATES) expect(FATE_EARTH[f.id].length).toBeGreaterThan(40);
    const S = buildSphere(2000), n = S.n, G = { S, wet: new Uint8Array(n), land: [...Array(n).keys()], volcano: new Uint8Array(n), biome: new Uint8Array(n).fill(B.Steppe) } as unknown as Ground;
    const A = { year: 5, dice: 3, pop: new Float32Array(n).fill(1000), owner: new Uint16Array(n).fill(65535), cities: [], realms: [], plagues: [], wars: [], nests: [] } as unknown as Age, before = JSON.stringify([...A.pop]);
    expect(foresee(A, G, 'vulkan', 10)).toMatch(/Im Umkreis leben .* Davon würden/); expect(foresee(A, G, 'ernte', 10)).not.toContain('sterben'); expect(foresee(A, G, 'seuche', 10)).toContain('keine Stadt');
    expect(A.dice).toBe(3); expect(JSON.stringify([...A.pop])).toBe(before); expect(Object.keys(REACH)).toHaveLength(4);
    const l = ideas(undefined, G, 10, ['Grauwald']); expect(l.length).toBeGreaterThan(3); expect(l.map((x) => x.text).join()).toContain('bei Grauwald'); expect(l.map((x) => x.text).join()).not.toContain('undefined');
  });
});
