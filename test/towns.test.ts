import { expect, test } from 'vitest';
import type { City } from '../src/core/history/types';
import { townList } from '../src/ui/towns';

const city = (id: number, name: string, realm: number, pop: number, founded: number, gone?: number) => ({ id, name, realm, pop, founded, gone }) as City;
const all = [city(0, 'Khazdûm', 1, 500, 90), city(1, 'Aelond', 0, 9000, 20), city(2, 'Birdorf', 1, 3000, 5), city(3, 'Altstadt', 0, 1, 1, 50)], realm = (c: City) => ['Vaeoria', 'Dorgard'][c.realm];
const ids = (text: string, by: Parameters<typeof townList>[3]) => townList(all, realm, text, by).map((c) => c.id);

test('Die Städteliste sortiert, filtert nach Stadt oder Reich und lässt verlassene Städte weg', () => {
  expect(ids('', 'pop')).toEqual([1, 2, 0]);
  expect(ids('', 'name')).toEqual([1, 2, 0]);
  expect(ids('', 'realm')).toEqual([2, 0, 1]);
  expect(ids('', 'founded')).toEqual([2, 1, 0]);
  expect(ids('khazdum', 'pop')).toEqual([0]);
  expect(ids('dorgard', 'pop')).toEqual([2, 0]);
});
