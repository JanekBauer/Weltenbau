import { expect, test } from 'vitest';
import { AREAS, TOOLS, areaWithTool, type Era } from '../src/ui/areas';
import { LAYERS, STORY_LAYERS } from '../src/ui/layers';

/** Tasten, die überall etwas anderes tun */
const TAKEN = 'ZCMEDFQWKLV123'.split('');

for (const era of ['erde', 'voelker'] as Era[]) test(`Die Leiste ist im Zeitalter ${era} vollständig und eindeutig`, () => {
  const mine = AREAS.filter((a) => a.era === era), views = mine.flatMap((a) => a.views), tools = mine.flatMap((a) => a.tools);
  expect(new Set(views).size).toBe(views.length);
  for (const [k] of era === 'erde' ? LAYERS : [...LAYERS, ...STORY_LAYERS]) expect(views).toContain(k);
  const keys = [...mine.map((a) => a.key), ...tools.map((t) => TOOLS[t as keyof typeof TOOLS].key)];
  expect(new Set(keys).size).toBe(keys.length);
  expect(keys.filter((k) => TAKEN.includes(k))).toEqual([]);
});
test('Beim Öffnen eines Bereichs malt nichts', () => {
  for (const a of AREAS) expect(['platten', 'reise', undefined]).toContain(a.rest);
  for (const t of Object.keys(TOOLS)) expect(areaWithTool('erde', t as never) ?? areaWithTool('voelker', t as never)).toBeTruthy();
});
