/** Eine Ware in der ganzen Welt: wer sie herstellt, wohin sie geht und was sie kostet. Rechnet nur, verändert nichts. */
import { GOODS, needOf } from './trade';
import { alive, type Age, type City } from './types';

export interface Market {
  /** hergestellt und verbraucht im Jahr */ made: number; need: number; /** Anteil, der über Handelswege geht */ traded: number;
  /** mittlerer Preis im Verhältnis zum üblichen, nach Bedarf gewichtet */ price: number;
  makers: { c: City; v: number }[]; /** Städte, in die das meiste geliefert wird */ takers: { c: City; v: number }[]; /** größter Mangel */ dear: { c: City; f: number }[];
  ways: { a: City; b: City; v: number }[];
}
export function marketOf(A: Age, good: number): Market {
  const towns = A.cities.filter(alive), base = GOODS[good].base, net = new Map<number, number>();
  const m: Market = { made: 0, need: 0, traded: 0, price: 0, makers: [], takers: [], dear: [], ways: [] };
  for (const w of A.routes) {
    const f = w.flow[good] ?? 0;
    if (!f || !alive(A.cities[w.a]) || !alive(A.cities[w.b])) continue;
    const [a, b] = f > 0 ? [w.a, w.b] : [w.b, w.a], v = Math.abs(f);
    m.traded += v; m.ways.push({ a: A.cities[a], b: A.cities[b], v });
    net.set(a, (net.get(a) ?? 0) - v); net.set(b, (net.get(b) ?? 0) + v);
  }
  for (const c of towns) {
    const v = Math.max(0, (c.made[good] ?? 0) + (c.extra?.[good] ?? 0)), n = needOf(c, good), f = (c.price[good] ?? base) / base;
    m.made += v; m.need += n; m.price += f * n;
    if (v > 0.05) m.makers.push({ c, v });
    if (f > 1.5) m.dear.push({ c, f });
    // Durchgangsstädte geben weiter, was sie bekommen. Erst was bleibt, zählt als Kauf.
    const got = net.get(c.id) ?? 0;
    if (got > 0.05) m.takers.push({ c, v: got });
  }
  m.price = m.need ? m.price / m.need : 1;
  m.makers.sort((a, b) => b.v - a.v); m.takers.sort((a, b) => b.v - a.v); m.ways.sort((a, b) => b.v - a.v);
  m.dear.sort((a, b) => b.f * Math.sqrt(b.c.pop) - a.f * Math.sqrt(a.c.pop));
  return m;
}
